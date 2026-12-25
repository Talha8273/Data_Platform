"""Kafka'ya ve DLQ topic'ine yazım."""
import asyncio
import time
from datetime import datetime, timezone

import orjson
from confluent_kafka import KafkaException, Producer

from . import config, metrics
from .state import State, log

DELIVERY_LOG_INTERVAL = 5.0
PRODUCE_ATTEMPTS = 3


class TokenBucket:
    def __init__(self, rate: float, capacity: int) -> None:
        self._rate = rate
        self._capacity = capacity
        self._tokens = float(capacity)
        self._updated = time.monotonic()

    def consume(self) -> bool:
        now = time.monotonic()
        self._tokens = min(self._capacity, self._tokens + (now - self._updated) * self._rate)
        self._updated = now
        if self._tokens < 1:
            return False
        self._tokens -= 1
        return True


class Publisher:
    def __init__(self, state: State) -> None:
        self._state = state
        self._last_delivery_log = 0.0
        self._dlq_limit = TokenBucket(rate=50.0, capacity=100)
        self._producer = Producer({
            "bootstrap.servers": config.KAFKA_BROKER,
            "client.id": "binance-trade-producer",
            "acks": "all",
            "enable.idempotence": True,
            "max.in.flight.requests.per.connection": 5,
            "compression.type": "lz4",
            "linger.ms": 20,
            "batch.size": 32768,
            "delivery.timeout.ms": 30000,
            "request.timeout.ms": 10000,
            "queue.buffering.max.messages": 50000,
            "queue.buffering.max.kbytes": 32768,
            "socket.keepalive.enable": True,
            "error_cb": self._on_kafka_error,
        })

    def _on_kafka_error(self, error) -> None:
        if error.fatal():
            log.critical("Kafka onarılamaz hata verdi: %s", error)
            self._state.fail("kafka_fatal_error")
        else:
            log.warning("Kafka uyarısı: %s", error)

    def _on_delivery(self, error, message) -> None:
        if error is not None:
            metrics.MESSAGES.labels(status="delivery_failed").inc()
            metrics.DROPPED.labels(reason="delivery_failed").inc()
            now = time.monotonic()
            if now - self._last_delivery_log >= DELIVERY_LOG_INTERVAL:
                self._last_delivery_log = now
                log.error("Kafka teslim hatası: %s", error)
            return
        metrics.MESSAGES.labels(status="delivered").inc()
        self._state.last_ack = time.monotonic()
        latency = message.latency()
        if latency is not None and latency >= 0:
            metrics.KAFKA_ACK_LATENCY.observe(latency)

    def poll(self) -> None:
        self._producer.poll(0)

    def flush(self) -> int:
        return self._producer.flush(timeout=config.FLUSH_TIMEOUT)

    async def _produce(self, topic: str, value: bytes, key: bytes | None = None,
                       headers: list[tuple[str, bytes]] | None = None) -> bool:
        for _ in range(PRODUCE_ATTEMPTS):
            try:
                self._producer.produce(topic, value=value, key=key, headers=headers,
                                       on_delivery=self._on_delivery)
                return True
            except BufferError:
                metrics.BUFFER_ERRORS.inc()
                self.poll()
                await asyncio.sleep(0.005)
            except KafkaException as e:
                error = e.args[0]
                log.error("Kafka'ya yazılamadı: %s", error)
                if hasattr(error, "fatal") and error.fatal():
                    self._state.fail("produce_fatal_exception")
                metrics.DROPPED.labels(reason="kafka_exception").inc()
                return False
        metrics.DROPPED.labels(reason="buffer_full").inc()
        return False

    async def send(self, tick) -> None:
        if await self._produce(config.MAIN_TOPIC, value=orjson.dumps(tick.model_dump()),
                               key=tick.symbol.encode("utf-8")):
            metrics.MESSAGES.labels(status="enqueued").inc()

    async def send_to_dlq(self, raw: str | bytes, reason: str, detail: str) -> None:
        if not self._dlq_limit.consume():
            metrics.DROPPED.labels(reason="dlq_rate_limited").inc()
            return
        text = raw.decode("utf-8", "replace") if isinstance(raw, bytes) else str(raw)
        payload = orjson.dumps({
            "raw_payload": text[:4096],
            "error_reason": reason,
            "error_detail": detail[:500],
            "failed_at": datetime.now(timezone.utc).isoformat(),
        })
        headers = [("error_reason", reason.encode("utf-8")), ("source", b"binance_ws")]
        if await self._produce(config.DLQ_TOPIC, value=payload, headers=headers):
            metrics.DLQ_TOTAL.labels(reason=reason).inc()
