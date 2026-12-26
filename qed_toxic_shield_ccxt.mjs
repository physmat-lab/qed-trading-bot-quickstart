#!/usr/bin/env node
/**
 * QED Toxic-Flow Shield — Zero-Dependency CCXT / Market Maker Guardrail (Pure Node ESM)
 *
 * Supported Public Black-Box Endpoints:
 *   - GET /qed/v1/shield/preview                  ($0 free preview)
 *   - GET /qed/v1/trial/claim?wallet=0x...        (20 free real-time calls for active EVM wallets)
 *   - GET /qed/v1/shield/live                     (Base USDC x402 pay-per-call, X-Trial-Token, or X-Api-Key)
 *   - GET /qed/v1/pro/activate?tx=0x...           ($39/mo unlimited Pro API key activation on Base USDC)
 *
 * 3-Line Integration Example:
 *   import { createQedShieldClient, evaluateMakerQuoteGuard } from "./qed_toxic_shield_ccxt.mjs";
 *   const shield = createQedShieldClient({ mode: "preview" }); // or mode: "live" with trialToken / apiKey / xPayment
 *   const guard = evaluateMakerQuoteGuard(await shield.getSymbolShield("BTC"), { bidPx: 94995, askPx: 95005, baseSpreadBp: 1.0 });
 */

import assert from "node:assert/strict";
import path from "node:path";
import { fileURLToPath } from "node:url";

const DEFAULT_BASE_URL = "https://api.physmatlab.com/qed";
const DEFAULT_SYMBOLS = ["BTC", "ETH", "SOL", "XRP"];

function trimEndSlashes(raw) {
  let out = String(raw || "").trim();
  while (out.endsWith("/")) out = out.slice(0, -1);
  return out;
}

function normalizeLevel(raw) {
  const up = String(raw || "GREEN").toUpperCase();
  if (up === "RED" || up === "HIGH" || up === "CRITICAL") return "RED";
  if (up === "AMBER" || up === "YELLOW" || up === "MEDIUM" || up === "ELEVATED") return "AMBER";
  return "GREEN";
}

function inferDirectionBias(rawEntry) {
  const rawDir = String(rawEntry.toxic_direction || rawEntry.adverse_side || rawEntry.dir || rawEntry.bias || "").toUpperCase();
  if (rawDir === "DOWN" || rawDir === "SHORT" || rawDir === "SELL" || rawDir === "BID_TOXIC") return "DOWN";
  if (rawDir === "UP" || rawDir === "LONG" || rawDir === "BUY" || rawDir === "ASK_TOXIC") return "UP";
  const action = String(rawEntry.recommended_maker_action || "").toUpperCase();
  if (action === "CANCEL_BID_NOW") return "DOWN";
  if (action === "CANCEL_ASK_NOW") return "UP";
  return "NEUTRAL";
}

export function normalizeShieldSnapshot(payload, meta = {}) {
  if (!payload || typeof payload !== "object") {
    return {
      ok: false,
      source_endpoint: meta.source_endpoint || "fail_safe",
      fallback_used: Boolean(meta.fallback_used),
      btc_quorum_match: false,
      symbols: {},
    };
  }

  // Fallback mapper for coarse /v1/sample/tomo responses when /v1/shield/preview returns 404
  if (payload.macro_bot_composition_rounded_5pct || payload.macro_regime_buckets) {
    const comp = payload.macro_bot_composition_rounded_5pct || {};
    const buckets = payload.macro_regime_buckets || {};
    const toxicPct = Number.isFinite(Number(comp.adverse_toxic_flow_pct)) ? Number(comp.adverse_toxic_flow_pct) : 10;
    const advBucket = String(buckets.adverse_toxicity || "LOW").toUpperCase();
    const crowding = String(buckets.bot_crowding || "MEDIUM").toUpperCase();
    const level = advBucket === "HIGH" || toxicPct >= 30
      ? "RED"
      : ((advBucket === "MEDIUM" || toxicPct >= 15 || crowding === "HIGH") ? "AMBER" : "GREEN");

    const symbols = {};
    for (const sym of DEFAULT_SYMBOLS) {
      const symLevel = sym === "BTC" && advBucket === "LOW" && toxicPct <= 10 ? "GREEN" : level;
      const action = symLevel === "RED"
        ? "CANCEL_BID_NOW"
        : (symLevel === "AMBER" ? "WIDEN_SPREAD_2X" : "NORMAL_QUOTE");
      symbols[sym] = {
        symbol: sym,
        level: symLevel,
        recommended_maker_action: action,
        expected_adverse_move_bp: Number(((toxicPct / 10) * 1.5).toFixed(2)),
        adverse_toxic_share_pct: toxicPct,
        toxic_direction: symLevel === "RED" ? "DOWN" : "NEUTRAL",
        btc_quorum_match: null,
        source_endpoint: meta.source_endpoint || "/v1/sample/tomo",
        fallback_used: true,
      };
    }
    return {
      ok: true,
      source_endpoint: meta.source_endpoint || "/v1/sample/tomo",
      fallback_used: true,
      btc_quorum_match: null,
      symbols,
    };
  }

  const rawList = payload.symbols || payload.assets || payload.shields || payload.coins || {};
  const symbols = {};
  const ingest = (symKey, entry) => {
    const sym = String(entry.symbol || entry.sym || symKey || "").toUpperCase();
    if (!sym) return;
    const lvl = normalizeLevel(entry.level || entry.shield_level || entry.status);
    const dir = inferDirectionBias(entry);
    const defaultAction = lvl === "RED"
      ? (dir === "UP" ? "CANCEL_ASK_NOW" : (dir === "DOWN" ? "CANCEL_BID_NOW" : "WIDEN_SPREAD_2X"))
      : (lvl === "AMBER" ? "WIDEN_SPREAD_2X" : "NORMAL_QUOTE");
    symbols[sym] = {
      symbol: sym,
      level: lvl,
      recommended_maker_action: String(entry.recommended_maker_action || defaultAction).toUpperCase(),
      expected_adverse_move_bp: Number.isFinite(Number(entry.expected_adverse_move_bp)) ? Number(entry.expected_adverse_move_bp) : 0,
      adverse_toxic_share_pct: Number.isFinite(Number(entry.adverse_toxic_share_pct)) ? Number(entry.adverse_toxic_share_pct) : null,
      toxic_direction: dir,
      btc_quorum_match: payload.btc_quorum_match !== undefined ? Boolean(payload.btc_quorum_match) : null,
      source_endpoint: meta.source_endpoint || "/v1/shield/preview",
      fallback_used: Boolean(meta.fallback_used),
    };
  };

  if (Array.isArray(rawList)) {
    for (const item of rawList) ingest(item.symbol || item.sym, item);
  } else if (rawList && typeof rawList === "object") {
    for (const [k, v] of Object.entries(rawList)) {
      if (v && typeof v === "object") ingest(k, v);
    }
  } else if (payload.sym || payload.symbol) {
    ingest(payload.sym || payload.symbol, payload);
  }

  return {
    ok: Object.keys(symbols).length > 0,
    source_endpoint: meta.source_endpoint || "/v1/shield/preview",
    fallback_used: Boolean(meta.fallback_used),
    btc_quorum_match: payload.btc_quorum_match !== undefined ? Boolean(payload.btc_quorum_match) : null,
    merkle_root_30d: payload.merkle_root_30d || null,
    symbols,
  };
}

export function createQedShieldClient(options = {}) {
  const baseUrl = trimEndSlashes(options.baseUrl || DEFAULT_BASE_URL);
  const mode = String(options.mode || "preview").toLowerCase() === "live" ? "live" : "preview";
  const timeoutMs = Number(options.timeoutMs) > 0 ? Number(options.timeoutMs) : 5000;
  const fetchImpl = options.fetchImpl || fetch;

  function buildHeaders() {
    const h = { Accept: "application/json" };
    if (options.trialToken) h["X-Trial-Token"] = String(options.trialToken);
    if (options.apiKey) h["X-Api-Key"] = String(options.apiKey);
    if (options.xPayment) h["X-PAYMENT"] = String(options.xPayment);
    return h;
  }

  async function fetchShieldSnapshot() {
    const primaryPath = mode === "live" ? "/v1/shield/live" : "/v1/shield/preview";
    const headers = buildHeaders();
    try {
      const r = await fetchImpl(`${baseUrl}${primaryPath}`, {
        method: "GET",
        headers,
        signal: AbortSignal.timeout(timeoutMs),
      });
      if (r.ok) {
        const data = await r.json();
        return normalizeShieldSnapshot(data, { source_endpoint: primaryPath, fallback_used: false });
      }
      if (r.status === 404 && mode === "preview") {
        const r2 = await fetchImpl(`${baseUrl}/v1/sample/tomo`, {
          method: "GET",
          headers,
          signal: AbortSignal.timeout(timeoutMs),
        });
        if (r2.ok) {
          const data2 = await r2.json();
          return normalizeShieldSnapshot(data2, { source_endpoint: "/v1/sample/tomo", fallback_used: true });
        }
      }
      return {
        ok: false,
        http_status: r.status,
        source_endpoint: primaryPath,
        fallback_used: false,
        btc_quorum_match: false,
        symbols: {},
      };
    } catch (err) {
      return {
        ok: false,
        error: String(err?.message || err),
        source_endpoint: primaryPath,
        fallback_used: false,
        btc_quorum_match: false,
        symbols: {},
      };
    }
  }

  async function getSymbolShield(symbol = "BTC") {
    const sym = String(symbol || "BTC").toUpperCase();
    const snap = await fetchShieldSnapshot();
    const entry = snap.symbols[sym] || null;
    if (!entry) {
      return {
        ok: false,
        symbol: sym,
        level: "AMBER",
        recommended_maker_action: "WIDEN_SPREAD_2X",
        expected_adverse_move_bp: 0,
        toxic_direction: "NEUTRAL",
        btc_quorum_match: false,
        source_endpoint: snap.source_endpoint,
        fallback_used: snap.fallback_used,
        fail_safe: true,
        error: snap.error || (snap.http_status ? `http_${snap.http_status}` : "symbol_unavailable"),
      };
    }
    return { ok: true, ...entry };
  }

  async function claimFreeTrial(walletAddress) {
    const wallet = String(walletAddress || "").trim();
    if (!wallet) return { ok: false, error: "missing_wallet_address" };
    try {
      const r = await fetchImpl(`${baseUrl}/v1/trial/claim?wallet=${encodeURIComponent(wallet)}`, {
        method: "GET",
        headers: { Accept: "application/json" },
        signal: AbortSignal.timeout(timeoutMs),
      });
      const data = await r.json().catch(() => ({}));
      return { ok: r.ok && Boolean(data && data.trial_token), http_status: r.status, ...data };
    } catch (err) {
      return { ok: false, error: String((err && err.message) || err) };
    }
  }

  async function activateProKey(baseUsdcTxHash) {
    const tx = String(baseUsdcTxHash || "").trim();
    if (!tx) return { ok: false, error: "missing_tx_hash" };
    try {
      const r = await fetchImpl(`${baseUrl}/v1/pro/activate?tx=${encodeURIComponent(tx)}`, {
        method: "GET",
        headers: { Accept: "application/json" },
        signal: AbortSignal.timeout(timeoutMs),
      });
      const data = await r.json().catch(() => ({}));
      return { ok: r.ok && Boolean(data && (data.api_key || data.ok)), http_status: r.status, ...data };
    } catch (err) {
      return { ok: false, error: String((err && err.message) || err) };
    }
  }

  return { mode, baseUrl, fetchShieldSnapshot, getSymbolShield, claimFreeTrial, activateProKey };
}

export function evaluateMakerQuoteGuard(shieldSignal, quoteConfig = {}) {
  const bidPx = Number(quoteConfig.bidPx || 0);
  const askPx = Number(quoteConfig.askPx || 0);
  const midPx = bidPx > 0 && askPx > 0 ? (bidPx + askPx) / 2 : Number(quoteConfig.midPx || 0);
  const baseSpreadBp = Number(quoteConfig.baseSpreadBp) > 0 ? Number(quoteConfig.baseSpreadBp) : 2.0;

  // Fail-safe: missing or unreachable telemetry never encourages aggressive quoting
  if (!shieldSignal || shieldSignal.fail_safe) {
    const spreadBp = baseSpreadBp * 2;
    const halfOffset = midPx > 0 ? (midPx * spreadBp) / 20000 : 0;
    return {
      action: "WIDEN_SPREAD_2X",
      level: "AMBER",
      cancel_bid: false,
      cancel_ask: false,
      spread_multiplier: 2,
      recommended_bid_px: midPx > 0 ? Number((midPx - halfOffset).toFixed(4)) : bidPx,
      recommended_ask_px: midPx > 0 ? Number((midPx + halfOffset).toFixed(4)) : askPx,
      btc_quorum_ok: false,
      reason: "fail_safe_telemetry_unavailable",
    };
  }

  const level = normalizeLevel(shieldSignal.level);
  const explicitAction = String(shieldSignal.recommended_maker_action || "").toUpperCase();
  const dir = inferDirectionBias(shieldSignal);
  const quorumOk = shieldSignal.btc_quorum_match !== false;

  let action = "NORMAL_QUOTE";
  if (explicitAction === "CANCEL_BID_NOW" || explicitAction === "CANCEL_ASK_NOW" || explicitAction === "WIDEN_SPREAD_2X" || explicitAction === "NORMAL_QUOTE") {
    action = explicitAction;
  } else if (level === "RED") {
    action = dir === "UP" ? "CANCEL_ASK_NOW" : (dir === "DOWN" ? "CANCEL_BID_NOW" : "WIDEN_SPREAD_2X");
  } else if (level === "AMBER") {
    action = "WIDEN_SPREAD_2X";
  }

  // Upgrade to WIDEN_SPREAD_2X if Bitcoin quorum check explicitly degraded while level was GREEN
  if (!quorumOk && action === "NORMAL_QUOTE") {
    action = "WIDEN_SPREAD_2X";
  }

  const cancelBid = action === "CANCEL_BID_NOW";
  const cancelAsk = action === "CANCEL_ASK_NOW";
  const spreadMult = action === "WIDEN_SPREAD_2X" ? 2 : 1;
  const effSpreadBp = baseSpreadBp * spreadMult + (action === "WIDEN_SPREAD_2X" ? Math.max(0, Number(shieldSignal.expected_adverse_move_bp || 0) * 0.5) : 0);
  const halfOffset = midPx > 0 ? (midPx * effSpreadBp) / 20000 : 0;

  return {
    action,
    level,
    cancel_bid: cancelBid,
    cancel_ask: cancelAsk,
    spread_multiplier: spreadMult,
    recommended_bid_px: cancelBid ? null : (midPx > 0 ? Number((midPx - halfOffset).toFixed(4)) : bidPx),
    recommended_ask_px: cancelAsk ? null : (midPx > 0 ? Number((midPx + halfOffset).toFixed(4)) : askPx),
    expected_adverse_move_bp: Number(shieldSignal.expected_adverse_move_bp || 0),
    btc_quorum_ok: quorumOk,
    reason: `shield_${level.toLowerCase()}_${action.toLowerCase()}`,
  };
}

async function runSelfTest() {
  const baseQuote = { bidPx: 99990, askPx: 100010, baseSpreadBp: 2.0 };

  // 1. GREEN -> NORMAL_QUOTE
  const gNormal = evaluateMakerQuoteGuard(
    { symbol: "BTC", level: "GREEN", recommended_maker_action: "NORMAL_QUOTE", expected_adverse_move_bp: 0.4, btc_quorum_match: true },
    baseQuote,
  );
  assert.equal(gNormal.action, "NORMAL_QUOTE");
  assert.equal(gNormal.cancel_bid, false);
  assert.equal(gNormal.cancel_ask, false);
  assert.equal(gNormal.spread_multiplier, 1);

  // 2. AMBER -> WIDEN_SPREAD_2X
  const gAmber = evaluateMakerQuoteGuard(
    { symbol: "ETH", level: "AMBER", recommended_maker_action: "WIDEN_SPREAD_2X", expected_adverse_move_bp: 2.0, btc_quorum_match: true },
    baseQuote,
  );
  assert.equal(gAmber.action, "WIDEN_SPREAD_2X");
  assert.equal(gAmber.spread_multiplier, 2);
  assert.ok(gAmber.recommended_bid_px < baseQuote.bidPx);
  assert.ok(gAmber.recommended_ask_px > baseQuote.askPx);

  // 3. RED + DOWN -> CANCEL_BID_NOW
  const gRedBid = evaluateMakerQuoteGuard(
    { symbol: "SOL", level: "RED", toxic_direction: "DOWN", expected_adverse_move_bp: 5.5, btc_quorum_match: true },
    baseQuote,
  );
  assert.equal(gRedBid.action, "CANCEL_BID_NOW");
  assert.equal(gRedBid.cancel_bid, true);
  assert.equal(gRedBid.recommended_bid_px, null);
  assert.equal(gRedBid.cancel_ask, false);

  // 4. RED + UP -> CANCEL_ASK_NOW
  const gRedAsk = evaluateMakerQuoteGuard(
    { symbol: "XRP", level: "RED", toxic_direction: "UP", expected_adverse_move_bp: 4.8, btc_quorum_match: true },
    baseQuote,
  );
  assert.equal(gRedAsk.action, "CANCEL_ASK_NOW");
  assert.equal(gRedAsk.cancel_ask, true);
  assert.equal(gRedAsk.recommended_ask_px, null);
  assert.equal(gRedAsk.cancel_bid, false);

  // 5. Client live mode passes X-Trial-Token & parses /v1/shield/live
  let capturedHeaders = null;
  let capturedUrl = "";
  const liveClient = createQedShieldClient({
    mode: "live",
    trialToken: "TRIAL-TEST-001",
    fetchImpl: async (url, init) => {
      capturedUrl = String(url);
      capturedHeaders = init.headers;
      return new Response(JSON.stringify({
        ok: true,
        btc_quorum_match: true,
        symbols: [{ symbol: "BTC", level: "RED", recommended_maker_action: "CANCEL_BID_NOW", expected_adverse_move_bp: 6.1 }],
      }), { status: 200, headers: { "Content-Type": "application/json" } });
    },
  });
  const liveBtc = await liveClient.getSymbolShield("BTC");
  assert.ok(capturedUrl.endsWith("/v1/shield/live"));
  assert.equal(capturedHeaders["X-Trial-Token"], "TRIAL-TEST-001");
  assert.equal(liveBtc.action || liveBtc.recommended_maker_action, "CANCEL_BID_NOW");

  // 6. Client preview mode falls back cleanly from 404 /v1/shield/preview -> /v1/sample/tomo
  const previewClient = createQedShieldClient({
    mode: "preview",
    fetchImpl: async (url) => {
      if (String(url).endsWith("/v1/shield/preview")) {
        return new Response(JSON.stringify({ error: "route_not_found" }), { status: 404 });
      }
      return new Response(JSON.stringify({
        macro_bot_composition_rounded_5pct: { adverse_toxic_flow_pct: 10 },
        macro_regime_buckets: { bot_crowding: "HIGH", adverse_toxicity: "LOW" },
      }), { status: 200 });
    },
  });
  const fbEth = await previewClient.getSymbolShield("ETH");
  assert.equal(fbEth.ok, true);
  assert.equal(fbEth.fallback_used, true);
  assert.equal(fbEth.level, "AMBER");

  // 7. Network outage triggers conservative fail-safe WIDEN_SPREAD_2X
  const brokenClient = createQedShieldClient({
    mode: "live",
    fetchImpl: async () => { throw new Error("network_timeout"); },
  });
  const failSig = await brokenClient.getSymbolShield("BTC");
  const failGuard = evaluateMakerQuoteGuard(failSig, baseQuote);
  assert.equal(failGuard.action, "WIDEN_SPREAD_2X");
  assert.equal(failGuard.btc_quorum_ok, false);

  // 8. Trial claim (/v1/trial/claim) & Pro activation (/v1/pro/activate) black-box endpoints
  const seenUrls = [];
  const onboardClient = createQedShieldClient({
    mode: "live",
    fetchImpl: async (url) => {
      seenUrls.push(String(url));
      if (String(url).includes("/v1/trial/claim")) {
        return new Response(JSON.stringify({ ok: true, trial_token: "TRIAL-MOCK-20", calls_remaining: 20 }), { status: 200 });
      }
      return new Response(JSON.stringify({ ok: true, api_key: "pmk_mock_pro_30d", tier: "pro_39_usd_30d" }), { status: 200 });
    },
  });
  const claimRes = await onboardClient.claimFreeTrial("0x000000000000000000000000000000000000dEaD");
  assert.equal(claimRes.ok, true);
  assert.equal(claimRes.calls_remaining, 20);
  const proRes = await onboardClient.activateProKey("0x" + "a".repeat(64));
  assert.equal(proRes.ok, true);
  assert.ok(seenUrls[0].includes("/v1/trial/claim?wallet="));
  assert.ok(seenUrls[1].includes("/v1/pro/activate?tx="));

  console.log(JSON.stringify({
    ok: true,
    mode: "self-test",
    checks_passed: 8,
    actions_verified: ["NORMAL_QUOTE", "WIDEN_SPREAD_2X", "CANCEL_BID_NOW", "CANCEL_ASK_NOW"],
  }, null, 2));
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain && process.argv.includes("--self-test")) {
  runSelfTest().catch((err) => {
    console.error(`[qed_toxic_shield_ccxt] ERROR: ${err.message}`);
    process.exit(1);
  });
}
