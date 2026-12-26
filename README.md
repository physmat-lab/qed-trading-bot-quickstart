# QED Toxic-Flow Shield — Zero-Dependency Trading Bot Quickstart (CCXT, Hummingbot v2 & Freqtrade)

> **Protect passive market-making quotes and directional entries from sudden informed-orderflow sweeps ("toxic flow").** Cryptographically pre-committed microstructure telemetry (`GREEN` / `AMBER` / `RED` + explicit maker action) anchored to live Bitcoin & Ethereum mainnet blocks.

- **Live Terminal & Interactive Sandbox ($0 Preview):** https://physmatlab.com/agent.html
- **x402 Machine Discovery Manifest:** https://api.physmatlab.com/.well-known/x402.json
- **Independent Timechain & 1-Bit Tamper Verification (Free):** https://api.physmatlab.com/qed/v1/qed/verify
- **Live Realized Scorecard (Free JSON):** https://api.physmatlab.com/qed/v1/track-record
- **20 Free Real-Time Calls (Active EVM Wallet):** `GET https://api.physmatlab.com/qed/v1/trial/claim?wallet=0xYOUR_BASE_OR_ETH_ADDRESS`

---

## 1. Honest Latency Assumptions & Operational Scope

Before wiring any external telemetry into a live execution engine, align expectations with network physics:

| Parameter | Realistic Measurement / Bound | Operational Implication |
| :--- | :--- | :--- |
| **HTTP Edge RTT** | ~80–250 ms (Cloudflare Edge to origin) | Designed for **5s, 30s, 3m, and 15m** quote management, spread widening, and directional entry gating — **NOT** sub-millisecond co-located HFT. |
| **Polling Cadence** | 2–5 seconds (async background loop) | Never block the orderbook WebSocket event loop on synchronous HTTP calls. Cache the latest shield snapshot in memory and degrade to `WIDEN_SPREAD_2X` if stale (>15s). |
| **Fail-Safe Behavior** | Conservative spread widening on error/timeout | Network blips or HTTP 402/5xx degrade to `WIDEN_SPREAD_2X` rather than uncapped aggressive quoting. |
| **Zero-Hindsight Audit** | Bitcoin mainnet block height + SHA-256 commit-reveal | Every live daemon round is pre-committed prior to price realization (`GET /qed/v1/qed/verify` + `GET /qed/v1/track-record`). |

---

## 2. Transparent Access Tiers (Start at $0 — Zero Subscriptions Required)

| Tier | Cost | Endpoint / Auth | Best For |
| :--- | :--- | :--- | :--- |
| **1. Public Shield Preview** | **$0** (no auth) | `GET https://api.physmatlab.com/qed/v1/shield/preview` (auto-falls back to `/qed/v1/sample/tomo`) | Zero-friction integration testing, schema validation & delayed preview |
| **2. Active-Wallet Free Trial** | **$0** (20 real-time calls) | `GET https://api.physmatlab.com/qed/v1/trial/claim?wallet=0xYOUR_ADDR` → pass `-H "X-Trial-Token: <token>"` to `GET /qed/v1/shield/live` | Live real-time evaluation (`>= 3` Base txs, or `>= 5` ETH txs, or `>= 0.001` Base ETH; zero signing) |
| **3. Autonomous Agent x402** | **$0.05 USDC / call** | `GET https://api.physmatlab.com/qed/v1/shield/live` with standard HTTP 402 `X-PAYMENT` header (Base mainnet USDC via PayAI EIP-3009 facilitator, `50000` units) | Event-driven bots & autonomous AI agents paying strictly per query |
| **4. Unlimited 30-Day Pro Key** | **$39 / 30 days** (Base USDC) | Send `39 USDC` on Base (`0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913`) to `0x7dF40EBE039ceE520ee17061c8d3DD4c80DC774a` → `GET /qed/v1/pro/activate?tx=0xTX_HASH` → pass `-H "X-Api-Key: pmk_..."` | Continuous 2–5s passive market-making with zero per-request signing latency |

---

## 3. 3-Line CCXT / Node.js Integration (Zero Dependencies, Node 18+)

This repository ships [`qed_toxic_shield_ccxt.mjs`](./qed_toxic_shield_ccxt.mjs) with zero npm dependencies and deterministic offline unit tests:

```bash
git clone https://github.com/physmat-lab/qed-trading-bot-quickstart.git
cd qed-trading-bot-quickstart

# Verify all 8 deterministic guard & onboarding checks offline (0 network calls)
node qed_toxic_shield_ccxt.mjs --self-test
```

Wire the black-box shield directly into your CCXT / exchange quote loop:

```js
import { createQedShieldClient, evaluateMakerQuoteGuard } from "./qed_toxic_shield_ccxt.mjs";

// Start with { mode: "preview" } ($0), or switch to { mode: "live", trialToken / apiKey / xPayment }
const shield = createQedShieldClient({
  mode: "live",
  trialToken: process.env.QED_TRIAL_TOKEN, // or apiKey: process.env.QED_API_KEY
});

const signal = await shield.getSymbolShield("BTC");
const guard = evaluateMakerQuoteGuard(signal, {
  bidPx: 94995,
  askPx: 95005,
  baseSpreadBp: 1.5,
});

if (guard.cancel_bid) await exchange.cancelAllOrders("BTC/USDT:USDT", { side: "buy" });
if (guard.cancel_ask) await exchange.cancelAllOrders("BTC/USDT:USDT", { side: "sell" });
// Otherwise requote using guard.recommended_bid_px / guard.recommended_ask_px
```

Programmatic onboarding helpers are also included on the client:

```js
// Claim 20 free real-time calls with an active EVM wallet
const trial = await shield.claimFreeTrial("0xYOUR_ACTIVE_WALLET");

// Activate a $39/mo unlimited Pro key after sending 39 USDC on Base
const pro = await shield.activateProKey("0xYOUR_BASE_39USDC_TX_HASH");
```

---

## 4. Hummingbot v2 Controller Integration (`MarketMakingControllerBase`)

Refresh the shield snapshot asynchronously inside `update_processed_data()` so orderbook callbacks stay non-blocking, then adjust spreads or suppress the exposed quote side inside `get_price_and_amount()` / `create_actions_proposal()`:

```python
import time
import aiohttp
from decimal import Decimal

class QedShieldMixin:
    QED_URL = "https://api.physmatlab.com/qed/v1/shield/live"

    async def poll_qed_shield(self, api_key: str = "", trial_token: str = "") -> dict:
        headers = {"Accept": "application/json"}
        if api_key:
            headers["X-Api-Key"] = api_key
        elif trial_token:
            headers["X-Trial-Token"] = trial_token
        timeout = aiohttp.ClientTimeout(total=3.0)
        try:
            async with aiohttp.ClientSession(timeout=timeout) as session:
                async with session.get(self.QED_URL, headers=headers) as resp:
                    if resp.status == 200:
                        data = await resp.json()
                        self._qed_cache = {"ts": time.time(), "data": data}
                        return data
        except Exception:
            pass
        # Conservative fail-safe if stale (>15s) or unreachable
        return {"level": "AMBER", "recommended_maker_action": "WIDEN_SPREAD_2X", "fail_safe": True}

    def apply_qed_spread_guard(self, base_spread: Decimal, action: str) -> tuple[Decimal, bool, bool]:
        if action == "CANCEL_BID_NOW":
            return base_spread, False, True   # disable bids, keep asks
        if action == "CANCEL_ASK_NOW":
            return base_spread, True, False   # keep bids, disable asks
        if action == "WIDEN_SPREAD_2X":
            return base_spread * Decimal("2.0"), True, True
        return base_spread, True, True
```

**Recommended Hummingbot v2 Defaults:**
- `order_refresh_time: 10` to `30` seconds (aligned with 30s / 3m horizons).
- `post_only: true` (Maker ALO orders to avoid taker fee drag).
- Poll QED every 5 seconds on one shared coroutine across `BTC`, `ETH`, `SOL`, and `XRP`.

---

## 5. Freqtrade Integration (`confirm_trade_entry` Toxic-Flow Filter)

Block directional entries from stepping directly into an opposing adverse-selection sweep:

```python
import time
import requests

class QedProtectedStrategy(IStrategy):
    _qed_state = {"ts": 0.0, "symbols": {}}

    def _get_qed_symbol(self, base_coin: str) -> dict:
        now = time.time()
        if now - self._qed_state["ts"] > 5.0:
            try:
                r = requests.get(
                    "https://api.physmatlab.com/qed/v1/shield/preview",
                    timeout=2.5,
                )
                if r.status_code == 200:
                    payload = r.json()
                    raw = payload.get("symbols") or payload.get("assets") or {}
                    if isinstance(raw, list):
                        raw = {str(x.get("symbol", "")).upper(): x for x in raw if isinstance(x, dict)}
                    self._qed_state = {"ts": now, "symbols": raw}
            except requests.RequestException:
                pass
        return self._qed_state["symbols"].get(
            base_coin.upper(),
            {"level": "GREEN", "recommended_maker_action": "NORMAL_QUOTE"},
        )

    def confirm_trade_entry(self, pair: str, order_type: str, amount: float, rate: float,
                            time_in_force: str, current_time, entry_tag, side: str, **kwargs) -> bool:
        base_coin = pair.split("/")[0].upper()
        sig = self._get_qed_symbol(base_coin)
        action = sig.get("recommended_maker_action", "NORMAL_QUOTE")
        if side == "long" and action == "CANCEL_BID_NOW":
            return False  # Block long entry during RED downward toxic sweep
        if side == "short" and action == "CANCEL_ASK_NOW":
            return False  # Block short entry during RED upward toxic sweep
        return True
```

---

## 6. Public Black-Box Endpoints Overview

| Route | Auth / Cost | Purpose |
| :--- | :--- | :--- |
| `GET /qed/v1/shield/preview` | Free ($0) | Public status preview (`GREEN`/`AMBER`/`RED` + maker action across `BTC`/`ETH`/`SOL`/`XRP`) |
| `GET /qed/v1/trial/claim?wallet=0x...` | Free ($0) | Issue `X-Trial-Token` for 20 real-time calls (active EVM wallet anti-Sybil check, zero signing) |
| `GET /qed/v1/shield/live` | Trial / x402 `$0.05` / Pro Key | Real-time maker shield with `X-Trial-Token`, Base USDC `X-PAYMENT`, or `X-Api-Key` |
| `GET /qed/v1/pro/activate?tx=0x...` | `$39` Base USDC / 30d | Verify Base USDC tx and activate an unlimited zero-signing `pmk_...` Pro API key |
| `GET /qed/v1/qed/verify` | Free ($0) | Full SHA-256 commit-reveal hash chain, Bitcoin mainnet anchor, and 1-bit tamper red-team self-test |
| `GET /qed/v1/track-record` | Free ($0) | Continuously updated realized commit-reveal scorecard (`BTC` / `ETH`) |

---

## 7. Independent Zero-Trust Verification

Run anytime to confirm the live daemon's SHA-256 hash chain, Bitcoin mainnet block anchor, and 1-bit tamper red-team self-test:

```bash
curl -sS https://api.physmatlab.com/qed/v1/qed/verify | jq '{rounds, code_hash, dual_mainnet_anchor, tamper_redteam_1bit}'
```

---

## Companion Open-Core Zero-Import WASM32 Kernels (MIT)

- **[exact-quant-wasm](https://github.com/physmat-lab/exact-quant-wasm)** (`7.2 KB`, 0 imports): 106-bit Double-Double variance & exact Black-Scholes Greeks / IV inversion
- **[pixel-aces-wasm](https://github.com/physmat-lab/pixel-aces-wasm)** (`7.4 KB`, 0 imports): Filmic ACES + OKLab + WCAG 3.0 APCA + White-Furnace GGX
- **[physdata-lint](https://github.com/physmat-lab/physdata-lint)** (`2.1 KB`, 0 imports): Physical AI 4-modality conservation auditor (Visible RGB, 8–14 μm calibrated thermal LWIR, spectral absorption, polarization)

For custom execution telemetry, GPU roofline audits, or enterprise feeds, visit https://physmatlab.com/enterprise.html or contact `licensing@physmatlab.com`.

*Disclaimer: QED provides real-time market microstructure telemetry and cryptographic commit-reveal logs for technical research and execution tooling. Nothing in this repository constitutes investment advice or a guarantee of trading performance.*
