"""Drop-in QED Toxic-Flow Maker Shield for Hummingbot V2 / Pure Market Making.

Usage:
  1. Claim 100 FREE zero-wallet real-time calls (7-day TTL, no Base gas needed):
       curl "https://api.physmatlab.com/qed/v1/trial/dev?email=you@domain.com&source=hummingbot"
     Or unlock $39/mo zero-signing unlimited Pro Key (Card/PayPal or Base USDC):
       https://physmatlab.com/pricing.html#sec-pricing
  2. Export QED_API_KEY="QED-DEV-..." (or "PML-PRO-..." / "pmk_...")
  3. Import QedToxicFlowShield in your Hummingbot ScriptStrategyBase.on_tick().
"""

from __future__ import annotations

import os
import time
from dataclasses import dataclass
from typing import Dict, Optional

import requests

DEFAULT_LIVE_URL = "https://api.physmatlab.com/qed/v1/shield/live"


@dataclass
class ShieldDecision:
    sym: str
    level: str  # GREEN | AMBER | RED | FAIL_OPEN
    action: str  # NORMAL_QUOTE | WIDEN_SPREAD_2X | CANCEL_BID_NOW | CANCEL_ASK_NOW
    spread_mult: float
    direction: int
    high_conviction: bool
    btc_height: str
    stale: bool = False


class QedToxicFlowShield:
    """Persistent keep-alive HTTP client with sub-second cache and fail-open safety."""

    def __init__(
        self,
        api_key: Optional[str] = None,
        endpoint: str = DEFAULT_LIVE_URL,
        poll_ttl_sec: float = 2.0,
        timeout_sec: float = 1.5,
    ) -> None:
        self.api_key = (api_key or os.environ.get("QED_API_KEY") or "").strip()
        if not self.api_key:
            raise ValueError(
                "QED_API_KEY required. Claim 100 free calls: "
                "https://api.physmatlab.com/qed/v1/trial/dev?email=you@domain.com"
            )
        self.endpoint = endpoint
        self.poll_ttl_sec = max(0.5, float(poll_ttl_sec))
        self.timeout_sec = max(0.3, float(timeout_sec))
        self._session = requests.Session()
        self._session.headers.update({"X-API-Key": self.api_key, "Accept": "application/json"})
        self._last_fetch_ts = 0.0
        self._cache: Dict[str, ShieldDecision] = {}

    def refresh(self) -> Dict[str, ShieldDecision]:
        now = time.monotonic()
        if self._cache and (now - self._last_fetch_ts) < self.poll_ttl_sec:
            return self._cache
        try:
            resp = self._session.get(self.endpoint, timeout=self.timeout_sec)
            if resp.status_code != 200:
                return self._cache
            data = resp.json()
            btc_h = str(data.get("btc_height") or "")
            out: Dict[str, ShieldDecision] = {}
            for row in data.get("assets") or []:
                sym = str(row.get("sym") or "").upper()
                if not sym:
                    continue
                out[sym] = ShieldDecision(
                    sym=sym,
                    level=str(row.get("level") or "GREEN").upper(),
                    action=str(row.get("recommended_maker_action") or "NORMAL_QUOTE").upper(),
                    spread_mult=float(row.get("spread_mult") or 1.0),
                    direction=int(row.get("dir") or 0),
                    high_conviction=bool(row.get("high_conviction", False)),
                    btc_height=btc_h,
                    stale=False,
                )
            if out:
                self._cache = out
                self._last_fetch_ts = now
        except Exception:
            for d in self._cache.values():
                d.stale = True
        return self._cache

    def check(self, trading_pair: str) -> ShieldDecision:
        """Pass Hummingbot pair like 'BTC-USDT' or 'ETH-USD' -> returns ShieldDecision."""
        sym = trading_pair.split("-")[0].split("/")[0].upper()
        table = self.refresh()
        if sym in table:
            return table[sym]
        return ShieldDecision(sym=sym, level="FAIL_OPEN", action="NORMAL_QUOTE", spread_mult=1.0, direction=0, high_conviction=False, btc_height="", stale=True)

    def apply_to_spreads(self, trading_pair: str, base_bid_spread: float, base_ask_spread: float) -> tuple[bool, bool, float, float]:
        """Returns (allow_bid, allow_ask, adj_bid_spread, adj_ask_spread)."""
        d = self.check(trading_pair)
        allow_bid = d.action != "CANCEL_BID_NOW"
        allow_ask = d.action != "CANCEL_ASK_NOW"
        mult = max(1.0, min(4.0, d.spread_mult)) if d.level in ("AMBER", "RED") else 1.0
        return allow_bid, allow_ask, base_bid_spread * mult, base_ask_spread * mult


if __name__ == "__main__":
    shield = QedToxicFlowShield()
    for pair in ("BTC-USDT", "ETH-USDT", "SOL-USDT", "XRP-USDT"):
        dec = shield.check(pair)
        print(f"{pair:10s} | level={dec.level:5s} | action={dec.action:16s} | spread_mult={dec.spread_mult:.2f} | btc=#{dec.btc_height}")
