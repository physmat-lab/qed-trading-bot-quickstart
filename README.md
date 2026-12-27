# QED Toxic-Flow Maker Shield · Bot Quickstart (Hummingbot / Freqtrade / CCXT)

Real-time **BTC / ETH / SOL / XRP** adversarial orderflow shield with **Bitcoin-anchored commit-reveal audit proof** (`SHA-256` pre-committed every round before price reveal).

Built for market makers and quant bots that lose PnL to toxic sweeps and adverse selection.

## 1. Zero-Wallet Free Trial (100 Live Calls · 1 Second · Zero Gas)

No Base wallet or crypto needed to test live data:

```bash
curl "https://api.physmatlab.com/qed/v1/trial/dev?email=you@domain.com&source=hummingbot"
```

You immediately receive a `QED-DEV-...` key (100 real-time calls, 7-day TTL).

## 2. Drop Into Hummingbot (`hummingbot_qed_shield.py`)

```python
from hummingbot_qed_shield import QedToxicFlowShield

shield = QedToxicFlowShield()  # reads QED_API_KEY env var
allow_bid, allow_ask, bid_sp, ask_sp = shield.apply_to_spreads("BTC-USDT", 0.0008, 0.0008)
```

- **`RED` + `CANCEL_BID_NOW` / `CANCEL_ASK_NOW`** -> Pull endangered side immediately before sweep hits.
- **`AMBER` + `WIDEN_SPREAD_2X`** -> Multiply quote spread dynamically by `spread_mult`.
- **`GREEN` + `NORMAL_QUOTE`** -> Quote tight with normal inventory skew.

## 3. Drop Into Freqtrade (`freqtrade_qed_shield.py`)

```python
from freqtrade_qed_shield import FreqtradeQedVeto

veto = FreqtradeQedVeto()  # reads QED_API_KEY env var
# Inside Strategy.confirm_trade_entry():
if not veto.allow_entry(pair, side):
    return False
```

## 4. Production Pricing (Zero Per-Call Signing Overhead)

| Tier | Auth Header | Price | Best For |
| :--- | :--- | :--- | :--- |
| **Zero-Wallet Dev Trial** | `X-API-Key: QED-DEV-...` | **Free (100 calls / 7d)** | Local backtest & live paper integration |
| **Pro Unlimited Key** | `X-API-Key: PML-PRO-...` or `pmk_...` | **`$39/mo`** (Credit Card/PayPal via [Creem](https://physmatlab.com/pricing.html#sec-pricing) or Base USDC) | **Hummingbot / Freqtrade / CEX-DEX Makers** (zero x402 signing latency) |
| **x402 Agent Micro-Pay** | `X-PAYMENT` (Base USDC) | **`$0.05/call`** | Low-frequency autonomous AI agents (`/.well-known/x402.json`) |
| **48h Done-For-You Integration** | Custom SLA | **`$1,500+`** | Prop desks & bespoke exchange connectors |

## 5. Independent Bitcoin-Anchored Audit Proof

- Live Audit Scorecard: `https://api.physmatlab.com/qed/v1/track-record`
- Cryptographic Verification: `https://api.physmatlab.com/qed/v1/qed/verify`
- Full Web Quickstart: `https://physmatlab.com/quickstart.html#sec-qed-bot`
