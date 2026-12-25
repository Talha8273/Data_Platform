import asyncio
import time
from types import SimpleNamespace

import pytest
from market_ingestor import health, publisher
from market_ingestor.stream import TradeStream, block_wait_seconds


@pytest.mark.parametrize("status, headers, expected", [
    (500, {}, None),
    (429, {}, 60.0),
    (451, {}, 300.0),
    (429, {"Retry-After": "90"}, 90.0),
    (429, {"Retry-After": "5"}, 30.0),
    (429, {"Retry-After": "yarın"}, 60.0),
])
def test_block_wait(status, headers, expected):
    error = Exception()
    error.status_code = status
    error.headers = headers
    assert block_wait_seconds(error) == expected


def test_block_wait_ignores_other_errors():
    assert block_wait_seconds(OSError()) is None


class FakePublisher:
    def __init__(self):
        self.sent = []
        self.rejected = []

    async def send(self, tick):
        self.sent.append(tick.trade_id)

    async def send_to_dlq(self, _raw, reason, _detail):
        self.rejected.append(reason)


def test_messages_go_to_kafka_or_dlq():
    fake = FakePublisher()
    stream = TradeStream(SimpleNamespace(last_event=0.0), fake)
    trade = '{"data": {"s": "BTCUSDT", "p": "%s", "q": "1", "t": 1, "T": 1700000000000}}'
    for raw in (trade % "10", "bozuk", trade % "-1", '{"data": 1}', "[]"):
        asyncio.run(stream._handle(raw))
    assert fake.sent == [1]
    assert fake.rejected == ["JSONDecodeError", "ValidationError", "ValueError", "ParseError"]


@pytest.mark.parametrize("changes, expected", [
    ({}, None),
    ({"fatal": True}, "fatal_kafka_error"),
    ({"connected": False}, "ws_disconnected"),
    ({"last_event": -1000}, "stale_stream"),
    ({"last_ack": -1000}, "kafka_no_acks"),
])
def test_health(changes, expected):
    now = time.monotonic()
    state = SimpleNamespace(fatal=False, connected=True, last_event=now, last_ack=now)
    for key, value in changes.items():
        setattr(state, key, now + value if key.startswith("last") else value)
    problem = health.health_problem(state)
    assert problem is None if expected is None else problem.startswith(expected)


def test_dlq_rate_limit():
    bucket = publisher.TokenBucket(rate=0.0, capacity=2)
    assert [bucket.consume() for _ in range(3)] == [True, True, False]
