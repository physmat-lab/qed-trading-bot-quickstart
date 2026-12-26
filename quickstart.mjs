#!/usr/bin/env node
/**
 * QED Verified Orderflow Toxicity Shield & Pareto RFQ — Zero-Dependency Quickstart (Node 18+)
 *
 * Usage:
 *   1) Verify live BTC-anchored hit rate & real-money account proof (free):
 *        node quickstart.mjs --verify-only
 *   2) Claim 20 FREE real-time calls with an active EVM wallet & run toxic-flow quote skew:
 *        node quickstart.mjs --wallet 0xYOUR_ACTIVE_EVM_ADDRESS
 *   3) Run with a $39/mo zero-signing unlimited Pro Key:
 *        node quickstart.mjs --api-key pmk_YOUR_PRO_KEY
 */

const BASE = (process.env.QED_BASE_URL || "https://api.physmatlab.com/qed").replace(/\/+$/, "");

function argValue(flag) {
  const idx = process.argv.indexOf(flag);
  return idx >= 0 && idx + 1 < process.argv.length ? process.argv[idx + 1].trim() : "";
}

async function fetchJson(url, headers = {}) {
  const res = await fetch(url, { headers });
  const text = await res.text();
  let data = null;
  try {
    data = JSON.parse(text);
  } catch {
    data = { raw: text.slice(0, 300) };
  }
  return { status: res.status, data };
}

/**
 * Deterministic passive quote skew rule using live QED tomography telemetry.
 * Pulls or widens passive quotes when C_Toxic adverse-selection share spikes.
 */
function computeDefensiveQuoteSkewBps(tomoPayload, baseHalfSpreadBps = 1.5) {
  const exec = tomoPayload?.data?.volume_clock_executive_summary || tomoPayload?.volume_clock_executive_summary || {};
  const smooth = exec?.smooth_weights_1h || {};
  const wMagnet = Number(smooth.current_w_magnet_global ?? tomoPayload?.w_magnet ?? 0.25);
  const byCls = exec?.cum_bot_volume_usd_1h?.taker_initiated_by_class_usd || {};
  const tot = Math.max(1, Number(exec?.cum_bot_volume_usd_1h?.total_stream_volume_usd || 1));
  const toxicShare = Number(byCls.C_Toxic || 0) / tot;
  const arbShare = Number(byCls.A_Arb || 0) / tot;

  if (toxicShare >= 0.35) {
    return { action: "PULL_QUOTES_TOXIC_SURGE", halfSpreadBps: null, toxicShare, arbShare, wMagnet };
  }
  const skewBps = Number((baseHalfSpreadBps + toxicShare * 4.0 - Math.min(0.4, arbShare * 0.5)).toFixed(3));
  return {
    action: arbShare > toxicShare ? "PARETO_MAGNET_POST_ONLY" : "DEFENSIVE_PASSIVE_QUOTE",
    halfSpreadBps: Math.max(0.8, skewBps),
    toxicShare: Number((toxicShare * 100).toFixed(2)),
    arbShare: Number((arbShare * 100).toFixed(2)),
    wMagnet: Number(wMagnet.toFixed(4)),
  };
}

async function main() {
  const wallet = argValue("--wallet");
  const apiKey = argValue("--api-key") || process.env.QED_API_KEY || "";
  const verifyOnly = process.argv.includes("--verify-only");

  console.log(`\n=== 1. Live BTC-Anchored Track Record (${BASE}/v1/track-record) ===`);
  const tr = await fetchJson(`${BASE}/v1/track-record`);
  if (tr.status !== 200) {
    console.error("Failed to fetch track-record:", tr.status, tr.data);
    process.exit(1);
  }
  const btc = tr.data?.bitcoin_eth_timechain_anchor || {};
  const sc = tr.data?.realized_commit_reveal_scorecard || {};
  const lt = tr.data?.live_real_money_magnet_account || {};
  console.log(`BTC Block Anchor : #${btc.btc_height} (${btc.rounds_committed} blind-commit rounds)`);
  if (sc.available) {
    console.log(
      `BTC Realized Hit : ${sc.btc.hit_rate_on_move_pct}% over ${sc.btc.moved_samples} live moves | raw +${sc.btc.avg_raw_bp} bps | net($10k) +${sc.btc.avg_net_10k_bp} bps`,
    );
    console.log(
      `ETH Realized Hit : ${sc.eth.hit_rate_on_move_pct}% over ${sc.eth.moved_samples} live moves | raw +${sc.eth.avg_raw_bp} bps | net($10k) +${sc.eth.avg_net_10k_bp} bps`,
    );
  }
  console.log(
    `Live 0bp Account : Lighter #${lt.account_index} | Collateral $${lt.collateral_usd} | Active Legs: ${lt.active_positions_count} | Kill Floor $${lt.hard_kill_floor_usd}`,
  );

  console.log(`\n=== 2. Open Pareto Magnet RFQ Intents (${BASE}/v1/rfq/open) ===`);
  const rfq = await fetchJson(`${BASE}/v1/rfq/open`);
  const intents = rfq.data?.intents || [];
  console.log(`Open Intents: ${intents.length}`);
  for (const it of intents.slice(0, 4)) {
    console.log(`  - ${it.intent_id} | ${it.side} ${it.symbol} $${it.notional_usd} | min_edge=${it.min_edge_bps}bp`);
  }

  if (verifyOnly && !wallet && !apiKey) {
    console.log("\nNext step: pass --wallet 0xYOUR_ACTIVE_EVM_ADDRESS to claim 20 FREE real-time calls.");
    return;
  }

  const headers = {};
  if (apiKey) {
    headers["X-API-Key"] = apiKey;
    console.log("\n=== 3. Using $39/mo Unlimited Pro Key (0 Per-Call Signing Latency) ===");
  } else if (wallet) {
    console.log(`\n=== 3. Claiming 20 FREE Real-Time Calls for Active Wallet ${wallet} ===`);
    const cl = await fetchJson(`${BASE}/v1/trial/claim?wallet=${encodeURIComponent(wallet)}`);
    if (cl.status !== 200 || !cl.data?.trial_token) {
      console.error(`Trial claim returned HTTP ${cl.status}:`, cl.data);
      process.exit(1);
    }
    headers["X-Trial-Token"] = cl.data.trial_token;
    console.log(`Granted Token: ${cl.data.trial_token} (remaining: ${cl.data.calls_remaining})`);
  } else {
    console.log("\n=== 3. Fetching Free 5m Delayed Preview (/v1/sample/tomo) ===");
    const sm = await fetchJson(`${BASE}/v1/sample/tomo`);
    console.log(JSON.stringify(sm.data, null, 2).slice(0, 700));
    console.log("\nTip: pass --wallet 0xYOUR_ACTIVE_EVM_ADDRESS for 20 FREE real-time calls, or --api-key pmk_...");
    return;
  }

  console.log(`\n=== 4. Live Real-Time Orderflow Tomography & Defensive Quote Decision ===`);
  const live = await fetchJson(`${BASE}/v1/tomo/regime`, headers);
  if (live.status !== 200) {
    console.error(`Live call returned HTTP ${live.status}:`, live.data);
    process.exit(1);
  }
  const decision = computeDefensiveQuoteSkewBps(live.data);
  console.log("Quote Engine Decision:", decision);
  if (live.data?.trial_mode) {
    console.log(`Trial calls remaining: ${live.data.trial_remaining}`);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
