"""Hatalı mesajların DLQ topic'ine yazılması."""
from datetime import datetime, timezone

import orjson
from confluent_kafka import Producer

from . import config, metrics
from .runtime import log, log_throttled


class DeadLetterQueue:
    def __init__(self) -> None:
        self._producer: Producer | None = None
        self._pending = False

    def _get_producer(self) -> Producer:
        if self._producer is None:
            self._producer = Producer({
                "bootstrap.servers": config.KAFKA_BROKER,
                "client.id": "market-trades-sink-dlq",
                "acks": "all",
                "enable.idempotence": True,
                "linger.ms": 5,
                "queue.buffering.max.messages": 1000,
                "queue.buffering.max.kbytes": 4096,
                "socket.keepalive.enable": True,
            })
        return self._producer

    @staticmethod
    def _on_delivery(error, message) -> None:
        if error is not None:
            metrics.DROPPED.labels(reason="dlq_delivery_failed").inc()
            log_throttled("dlq_delivery", f"DLQ teslim hatası: {error}")
            return
        try:
            reason = dict(message.headers() or []).get("error_reason", b"unknown")
            if isinstance(reason, (bytes, bytearray)):
                reason = reason.decode("utf-8", "replace")
            if reason not in metrics.DLQ_REASONS:
                reason = "unknown"
            metrics.DLQ_TOTAL.labels(reason=reason).inc()
        except Exception:
            metrics.DLQ_TOTAL.labels(reason="unknown").inc()

    def send(self, reason: str, detail: str, raw: str,
             topic: str = "", partition: int = -1, offset: int = -1) -> None:
        payload = orjson.dumps({
            "raw_payload": raw[:4096],
            "error_reason": reason,
            "error_detail": detail[:500],
            "source_topic": topic,
            "source_partition": partition,
            "source_offset": offset,
            "failed_at": datetime.now(timezone.utc).isoformat(),
        })
        headers = [("error_reason", reason.encode("utf-8")), ("source", b"market_consumer")]
        try:
            producer = self._get_producer()
            try:
                producer.produce(config.CONSUMER_DLQ_TOPIC, value=payload, headers=headers,
                                 on_delivery=self._on_delivery)
            except BufferError:
                producer.poll(0)
                metrics.DROPPED.labels(reason="dlq_buffer_full").inc()
                return
            self._pending = True
            producer.poll(0)
        except Exception as e:
            metrics.DROPPED.labels(reason="dlq_error").inc()
            log_throttled("dlq_err", f"DLQ'ya yazılamadı: {e}")

    def flush(self, timeout: float = 5.0, final: bool = False) -> None:
        if self._producer is None or not self._pending:
            return
        try:
            remaining = self._producer.flush(timeout)
            if remaining == 0:
                self._pending = False
            elif final:
                metrics.DROPPED.labels(reason="dlq_delivery_failed").inc(remaining)
                log.error("DLQ kapanışta boşaltılamadı (kalan=%d).", remaining)
                self._pending = False
            else:
                log.warning("DLQ kısmen boşaltıldı (kalan=%d); sonraki kayıtta yeniden denenecek.", remaining)
        except Exception as e:
            log.error("DLQ boşaltma hatası: %s", e)
