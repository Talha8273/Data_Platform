import json

import pytest
from market_ingestor.ticks import GapDetector, TradeTick, parse_tick


def message(**changes):
    return json.dumps({"data": {"s": "BTCUSDT", "p": "10.5", "q": "2", "t": 7, "T": 1700000000000, **changes}})


def test_valid_message():
    tick = parse_tick(message(s="btcusdt"))
    assert (tick.symbol, tick.price, tick.quantity, tick.trade_id) == ("BTCUSDT", 10.5, 2.0, 7)
    assert tick.event_time == 1700000000000


@pytest.mark.parametrize("raw", [
    "bozuk",
    '{"data": null}',
    message(s="DOGEUSDT"),
    message(p="0"),
    message(p="nan"),
    message(q="-1"),
    message(t=-1),
    message(T=0),
])
def test_invalid_message_is_rejected(raw):
    with pytest.raises(ValueError):
        parse_tick(raw)


def test_gap_detector_counts_missing_trades_per_symbol():
    gaps = GapDetector()

    def missing(symbol, trade_id):
        return gaps.missing_before(
            TradeTick(symbol=symbol, price=1, quantity=1, trade_id=trade_id, event_time=1, ingest_time=1))

    assert [missing("A", n) for n in (5, 6, 9, 8, 9, 10)] == [0, 0, 2, 0, 0, 0]
    assert missing("B", 100) == 0
