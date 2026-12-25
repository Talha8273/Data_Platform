from types import SimpleNamespace

import psycopg
import pytest
from market_consumer import sink as sink_module
from market_consumer.dlq import DeadLetterQueue
from market_consumer.sink import FlushError, SinkConsumer
from market_consumer.storage import PostgresStore


class Message:
    def __init__(self, offset, trade_id=1, value=None):
        self._offset = offset
        self._value = value or (
            b'{"symbol":"BTCUSDT","trade_id":%d,"price":10,"quantity":1,'
            b'"event_time":1700000000000,"ingest_time":1700000000000}' % trade_id)

    def topic(self):
        return "t"

    def partition(self):
        return 0

    def offset(self):
        return self._offset

    def value(self):
        return self._value


@pytest.fixture
def sink(monkeypatch, tmp_path):
    monkeypatch.setattr(sink_module.config, "HEALTH_FILE", str(tmp_path / "alive"))
    monkeypatch.setattr(sink_module.shutdown, "sleep", lambda _seconds: None)
    sink = SinkConsumer()
    sink.calls = []
    sink.rejected = []
    monkeypatch.setattr(sink.postgres, "write", lambda rows: sink.calls.append("postgres") or rows)
    monkeypatch.setattr(sink.redis, "write", lambda rows: sink.calls.append("redis"))
    monkeypatch.setattr(sink.dlq, "send", lambda reason, *_: sink.rejected.append(reason))
    monkeypatch.setattr(sink, "_commit", lambda: sink.calls.append(dict(sink.offsets)) or True)
    return sink


def test_offset_is_committed_after_both_stores(sink):
    sink._ingest(Message(4))
    sink._ingest(Message(5, trade_id=2))
    sink.flush(1)
    assert sink.calls == ["postgres", "redis", {("t", 0): 6}]
    assert sink.count == 0


def test_invalid_message_goes_to_dlq_and_is_committed(sink):
    sink._ingest(Message(9, value=b"bozuk"))
    sink.flush(1)
    assert sink.rejected == ["JSONDecodeError"]
    assert sink.calls == [{("t", 0): 10}]


def test_redis_retry_does_not_write_postgres_again(sink, monkeypatch):
    attempts = []

    def fail_once(_rows):
        attempts.append(1)
        if len(attempts) == 1:
            raise ConnectionError

    monkeypatch.setattr(sink.redis, "write", fail_once)
    sink._ingest(Message(1))
    sink.flush(10)
    assert len(attempts) == 2
    assert sink.calls == ["postgres", {("t", 0): 2}]


def test_failed_write_is_not_committed(sink, monkeypatch):
    def fail(_rows):
        raise ConnectionError

    monkeypatch.setattr(sink.postgres, "write", fail)
    sink._ingest(Message(1))
    with pytest.raises(FlushError):
        sink.flush(0)
    assert sink.calls == []


def test_rejected_row_does_not_lose_valid_rows(monkeypatch):
    rejected = []
    store = PostgresStore(on_reject=lambda row, _error: rejected.append(row))

    def insert(_connection, rows):
        if "kotu" in rows:
            raise psycopg.DataError
        return len(rows)

    monkeypatch.setattr(store, "_insert", insert)
    assert store._insert_valid(None, ["a", "b", "kotu", "c", "d"]) == (4, ["a", "b", "c", "d"])
    assert rejected == ["kotu"]


class FakeProducer:
    def __init__(self, error=None, stuck=0, full=0):
        self.error = error
        self.stuck = stuck
        self.full = full
        self.waiting = []

    def produce(self, _topic, value, headers, on_delivery):
        if self.full:
            self.full -= 1
            raise BufferError
        self.waiting.append((headers, on_delivery))

    def poll(self, _timeout):
        return 0

    def flush(self, _timeout):
        if self.stuck:
            self.stuck -= 1
            return len(self.waiting)
        for headers, on_delivery in self.waiting:
            on_delivery(self.error, SimpleNamespace(headers=lambda headers=headers: headers))
        self.waiting = []
        return 0


@pytest.fixture
def dlq_sink(sink, monkeypatch):
    def attach(producer):
        dlq = DeadLetterQueue()
        dlq._producer = producer
        monkeypatch.setattr(sink, "dlq", dlq)
        sink._ingest(Message(9, value=b"bozuk"))
        return sink
    return attach


@pytest.mark.parametrize("producer", [FakeProducer(), FakeProducer(stuck=2), FakeProducer(full=1)])
def test_offset_is_committed_once_dlq_accepts(dlq_sink, producer):
    sink = dlq_sink(producer)
    sink.flush(10)
    assert sink.calls == [{("t", 0): 10}]


@pytest.mark.parametrize("producer, budget", [
    (FakeProducer(error="hata"), 10), (FakeProducer(stuck=99), 0), (FakeProducer(full=2), 10),
])
def test_offset_is_not_committed_when_dlq_fails(dlq_sink, producer, budget):
    sink = dlq_sink(producer)
    with pytest.raises(FlushError):
        sink.flush(budget)
    assert sink.calls == []
