"""Kafka mesajlarının doğrulanması."""
import math
from datetime import datetime, timezone
from decimal import Decimal
from typing import NamedTuple

import orjson

MAX_PRICE = 1e12
MAX_QUANTITY = 1e15
MAX_TIMESTAMP_MS = 4102444800000


class Tick(NamedTuple):
    symbol: str
    trade_id: int
    price: Decimal
    quantity: Decimal
    event_dt: datetime
    ingest_dt: datetime
    event_ms: int
    ingest_ms: int


def _integer(obj: dict, key: str) -> int:
    value = obj.get(key)
    if isinstance(value, bool) or not isinstance(value, int):
        raise ValueError(f"invalid_{key}")
    return value


def _positive_number(obj: dict, key: str, upper: float) -> Decimal:
    value = obj.get(key)
    if isinstance(value, bool) or not isinstance(value, (int, float)):
        raise ValueError(f"invalid_{key}")
    number = float(value)
    if not math.isfinite(number) or number <= 0 or number >= upper:
        raise ValueError(f"out_of_range_{key}")
    return Decimal(repr(number))


def _to_datetime(ms: int, key: str) -> datetime:
    if not (0 < ms < MAX_TIMESTAMP_MS):
        raise ValueError(f"out_of_range_{key}")
    return datetime.fromtimestamp(ms // 1000, tz=timezone.utc).replace(microsecond=(ms % 1000) * 1000)


def format_price(price: Decimal) -> str:
    text = format(price, "f")
    if "." in text:
        text = text.rstrip("0").rstrip(".")
    return text or "0"


def parse_tick(raw: bytes) -> Tick:
    obj = orjson.loads(raw)
    if not isinstance(obj, dict):
        raise ValueError("payload_not_object")
    symbol = obj.get("symbol")
    if not isinstance(symbol, str) or not (0 < len(symbol) <= 32) or "\x00" in symbol:
        raise ValueError("invalid_symbol")
    trade_id = _integer(obj, "trade_id")
    if trade_id < 0:
        raise ValueError("invalid_trade_id")
    event_ms = _integer(obj, "event_time")
    ingest_ms = _integer(obj, "ingest_time")
    return Tick(
        symbol=symbol.upper(),
        trade_id=trade_id,
        price=_positive_number(obj, "price", MAX_PRICE),
        quantity=_positive_number(obj, "quantity", MAX_QUANTITY),
        event_dt=_to_datetime(event_ms, "event_time"),
        ingest_dt=_to_datetime(ingest_ms, "ingest_time"),
        event_ms=event_ms,
        ingest_ms=ingest_ms,
    )
