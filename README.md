# QED Verified Orderflow Toxicity Shield & Pareto RFQ — Trading Bot Quickstart

> **Stop getting picked off by toxic orderflow.** Cryptographically pre-committed microstructure telemetry anchored to live Bitcoin & Ethereum mainnet blocks, built for market makers, arbitrage bots, and autonomous AI trading agents.

- **Interactive Dashboard & 1-Click Free Trial**: https://api.physmatlab.com/qed/
- **Live Unforgeable Track Record (JSON)**: https://api.physmatlab.com/qed/v1/track-record
- **x402 Bazaar Discovery Manifest**: https://api.physmatlab.com/.well-known/x402.json
- **Open-Core Quant & Physics WASM32 Sandboxes**: https://physmatlab.com/tools.html

---

## Why Market Makers & Trading Bots Use QED (Verify Before Paying $0.01)

Every 5-second window is cryptographically blind-locked (`SHA256(prev | code_hash | ts | btc_eth_block | signal | nonce)`) **before** price movement occurs, and revealed **after** the window closes. Anyone can independently verify the live scorecard right now:

```bash
curl -s https://api.physmatlab.com/qed/v1/track-record
```

### Live BTC-Anchored Scorecard (Continuously Updated)
- **BTC 5s Move Hit Rate**: ~**60–61%** across thousands of live BTC-anchored commit-reveal rounds (`+0.26 to +0.31 bps` raw / `+0.17 to +0.20 bps` net after $10k slippage)
- **ETH 5s Move Hit Rate**: ~**59–61%** (`+0.28 to +0.31 bps` raw / `+0.04 bps` net after $10k slippage)
- **Economic ROI for Passive Makers**: On **$1M/hour** of BTC/ETH maker volume, avoiding ~`0.28 bps` of adverse selection saves **~$670/day** — compared to **$39/month** for an unlimited zero-signing Pro API Key (or **$0.05/call** via x402 Base USDC).
- **Live Real-Money Proof**: Public read-only zkLighter `0.00 bps` Post-Only dollar-neutral magnet account (`#787405`, `$44` hard kill-floor) is linked directly inside `/v1/track-record`.

---

## 30-Second Zero-Dependency Quickstart (Node 18+)

```bash
git clone https://github.com/physmat-lab/qed-trading-bot-quickstart.git
cd qed-trading-bot-quickstart

# 1. Verify live BTC-anchored hit rate & open Pareto RFQ intents (100% free)
node quickstart.mjs --verify-only

# 2. Claim 20 FREE real-time calls with any active EVM wallet (>=3 Base txs or >=0.001 Base ETH)
node quickstart.mjs --wallet 0xYOUR_ACTIVE_EVM_ADDRESS

# 3. High-frequency zero-signing mode ($39/mo unlimited Pro Key)
node quickstart.mjs --api-key pmk_YOUR_PRO_KEY
```

---

## 3 Frictionless Access Tiers (Built for Bots & Desks)

| Tier | Cost | Latency / Friction | How to Use |
|---|---|---|---|
| **1. Active-Wallet Free Trial** | **$0** (20 real-time calls) | Instant on-chain anti-Sybil check (no email/KYC) | `GET https://api.physmatlab.com/qed/v1/trial/claim?wallet=0xYOUR_ADDR` → pass `X-Trial-Token` or `?trial=` |
| **2. Autonomous Agent x402** | **$0.05–$0.25 USDC** / call | Standard HTTP 402 EIP-3009 gasless Base USDC | `npx x402-fetch https://api.physmatlab.com/qed/v1/tomo/regime` |
| **3. High-Frequency Pro Key** | **$39 / 30 days** (unlimited) | **`<5ms` RTT · Zero per-call signing latency** | Send `39 USDC` on Base (`0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913`) to `0x7dF40EBE039ceE520ee17061c8d3DD4c80DC774a` → `GET /qed/v1/pro/activate?tx=0xTX_HASH` → pass `X-API-Key: pmk_...` |

---

## Python 15-Line Example (Copy-Paste Ready)

```python
import urllib.request, json

BASE = "https://api.physmatlab.com/qed"

# 1) Claim 20 free real-time calls with an active EVM wallet
claim = json.loads(urllib.request.urlopen(f"{BASE}/v1/trial/claim?wallet=0xYOUR_ACTIVE_WALLET").read())
tok = claim["trial_token"]

# 2) Fetch live 4-class orderflow tomography & toxic-flow regime
req = urllib.request.Request(f"{BASE}/v1/tomo/regime", headers={"X-Trial-Token": tok})
regime = json.loads(urllib.request.urlopen(req).read())
print("Live w_magnet & toxic shield:", regime)
```

---

## Endpoints Overview

| Route | Auth / Price | What It Returns |
|---|---|---|
| `GET /qed/v1/track-record` | Free | Live BTC/ETH block anchor, last ~2,000 blind-commit realized hit rate (BTC/ETH), live Lighter `#787405` proof |
| `GET /qed/v1/qed/verify` | Free | Full SHA-256 hash chain, 5/5 1-bit tamper red-team gate, $10k/$100k/$1M L2 slippage table |
| `GET /qed/v1/rfq/open` & `POST /qed/v1/rfq/bid` | Free | Open Pareto Magnet RFQ rebalancing intents for external solvers & arbitrageurs |
| `GET /qed/v1/tomo/regime` | Trial / Pro Key / `$0.05` | Real-time 4-class bot tomography (`A_Arb`, `B_Copy`, `C_Toxic`, `D_Maker`) + toxic shield |
| `GET /qed/v1/flow/magnet` | Trial / Pro Key / `$0.10` | Real-time volume-clock Pareto quote magnet & cross-venue slippage routing |
| `GET /qed/v1/funding/safe` | Trial / Pro Key / `$0.05` | Quad-breaker cross-venue funding carry radar (basis-decouple traps filtered) |
| `GET /qed/v1/sports/maker` | Trial / Pro Key / `$0.05` | Prediction-market sports maker spread edge radar |
| `GET /qed/v1/security/deep` | Trial / Pro Key / `$0.25` | High-value ZK / VM / L1-L2 public security bounty radar |

---

## Companion Open-Core Zero-Import WASM32 Kernels (MIT)

- **[exact-quant-wasm](https://github.com/physmat-lab/exact-quant-wasm)** (`7.2 KB`, 0 imports): 106-bit Double-Double variance & exact Black-Scholes Greeks / IV inversion
- **[pixel-aces-wasm](https://github.com/physmat-lab/pixel-aces-wasm)** (`7.4 KB`, 0 imports): Filmic ACES + OKLab + WCAG 3.0 APCA + White-Furnace GGX
- **[physdata-lint](https://github.com/physmat-lab/physdata-lint)** (`2.1 KB`, 0 imports): Physical AI 4-modality conservation auditor (Stokes, 8–14 μm Planck LWIR, Beer-Lambert)

Need custom low-latency execution, GPU kernel sprints (`$1,500`), or enterprise data feeds? Contact `licensing@physmatlab.com` or book a 30-min engineering call at https://physmatlab.com/enterprise.html.
