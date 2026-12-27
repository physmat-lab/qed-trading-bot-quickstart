"""Drop-in QED Toxic-Flow Entry Veto for Freqtrade Strategies.

Drop into your strategy's `confirm_trade_entry()` to block entries straight into
adverse toxic orderflow sweeps (BTC / ETH / SOL / XRP).

Free 100-call zero-wallet key:
  curl "https://api.physmatlab.com/qed/v1/trial/dev?email=you@domain.com&source=freqtrade"
"""

from __future__ import annotations

import os
import time
from typing import Dict, Optional

import requests

LIVE_URL = "https://api.physmatlab.com/qed/v1/shield/live"


class FreqtradeQedVeto:
    def __init__(self, api_key: Optional[str] = None, cache_sec: float = 3.0) -> None:
        self.api_key = (api_key or os.environ.get("QED_API_KEY") or "").strip()
        self.cache_sec = max(1.0, float(cache_sec))
        self._sess = requests.Session()
        if self.api_key:
            self._sess.headers.update({"X-API-Key": self.api_key, "Accept": "application/json"})
        self._ts = 0.0
        self._assets: Dict[str, dict] = {}

    def _fetch(self) -> Dict[str, dict]:
        now = time.monotonic()
        if self._assets and (now - self._ts) < self.cache_sec:
            return self._assets
        if not self.api_key:
            return {}
        try:
            r = self._sess.get(LIVE_URL, timeout=1.5)
            if r.status_code == 200:
                payload = r.json()
                self._assets = {str(a.get("sym", "")).upper(): a for a in payload.get("assets") or []}
                self._ts = now
        except Exception:
            pass
        return self._assets

    def allow_entry(self, pair: str, side: str) -> bool:
        """Return False to veto entry when QED flags RED toxic sweep against `side` ('long'/'short')."""
        sym = pair.split("/")[0].split(":")[0].upper()
        a = self._fetch().get(sym)
        if not a:
            return True  # fail-open for uncovered symbols
        level = str(a.get("level") or "GREEN").upper()
        action = str(a.get("recommended_maker_action") or "").upper()
        direction = int(a.get("dir") or 0)
        if side.lower() == "long" and (action == "CANCEL_BID_NOW" or (level == "RED" and direction == -1)):
            return False
        if side.lower() == "short" and (action == "CANCEL_ASK_NOW" or (level == "RED" and direction == 1)):
            return False
        return True
