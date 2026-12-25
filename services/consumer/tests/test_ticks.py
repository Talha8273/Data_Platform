import json
from datetime import datetime, timezone
from decimal import Decimal

import pytest
from market_consumer.ticks import format_price, parse_tick


def message(**changes):
    return json.dumps({
        "symbol": "BTCUSDT", "trade_id": 7, "price": 0.1, "quantity": 2,
        "event_time": 1700000000123, "ingest_time": 1700000000456, **changes,
    }).encode()


def test_valid_message():
    tick = parse_tick(message(symbol="btcusdt"))
    assert tick.symbol == "BTCUSDT"
    assert tick.price == Decimal("0.1")
    assert tick.event_dt == datetime(2023, 11, 14, 22, 13, 20, 123000, tzinfo=timezone.utc)


@pytest.mark.parametrize("raw", [
    b"bozuk",
    b"[]",
    message(symbol=""),
    message(symbol="A\x00"),
    message(symbol="A" * 33),
    message(trade_id=-1),
    message(trade_id=True),
    message(trade_id="7"),
    message(price=0),
    message(price="1"),
    message(price=1e12),
    message(quantity=-1),
    message(event_time=0),
    message(ingest_time=4102444800000),
])
def test_invalid_message_is_rejected(raw):
    with pytest.raises(ValueError):
        parse_tick(raw)


@pytest.mark.parametrize("price, expected", [("10.500", "10.5"), ("100", "100"), ("1E-7", "0.0000001"), ("0.0", "0")])
def test_format_price(price, expected):
    assert format_price(Decimal(price)) == expected
