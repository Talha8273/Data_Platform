"""Binance mesajlarının doğrulanması."""
import time

import orjson
from pydantic import BaseModel, Field

from .config import ALLOWED_SYMBOLS


class TradeTick(BaseModel):
    symbol: str = Field(min_length=1, max_length=32)
    price: float = Field(gt=0, lt=1e12)
    quantity: float = Field(gt=0, lt=1e15)
    trade_id: int = Field(ge=0)
    event_time: int = Field(gt=0)
    ingest_time: int = Field(gt=0)


def parse_tick(raw: str | bytes) -> TradeTick:
    data = orjson.loads(raw).get("data")
    if not isinstance(data, dict):
        raise ValueError("missing_or_invalid_data_dict")
    symbol = data.get("s")
    if not symbol or symbol.upper() not in ALLOWED_SYMBOLS:
        raise ValueError(f"unknown_symbol:{symbol}")
    return TradeTick(
        symbol=symbol.upper(),
        price=float(data.get("p", 0)),
        quantity=float(data.get("q", 0)),
        trade_id=int(data.get("t", -1)),
        event_time=int(data.get("T", 0)),
        ingest_time=int(time.time() * 1000),
    )


class GapDetector:
    """İşlem numaraları ardışık olduğundan atlanan numara kaçırılan işlem demektir."""

    def __init__(self) -> None:
        self._last: dict[str, int] = {}

    def missing_before(self, tick: TradeTick) -> int:
        previous = self._last.get(tick.symbol)
        if previous is not None and tick.trade_id <= previous:
            return 0
        self._last[tick.symbol] = tick.trade_id
        return 0 if previous is None else tick.trade_id - previous - 1
