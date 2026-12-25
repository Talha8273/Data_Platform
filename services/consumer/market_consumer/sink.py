"""Kafka'dan okuma, toplu kayıt ve onay döngüsü."""
import logging
import time
from pathlib import Path

import orjson
from confluent_kafka import Consumer, KafkaError, KafkaException, TopicPartition

from . import config, metrics
from .dlq import DeadLetterQueue
from .runtime import log, log_throttled, shutdown
from .storage import PostgresStore, RedisStore
from .ticks import Tick, parse_tick


class FlushError(Exception):
    pass


class SinkConsumer:
    def __init__(self) -> None:
        self.fatal = False
        self.dlq = DeadLetterQueue()
        self._reset_batch()

        self.postgres = PostgresStore(on_reject=self._on_row_rejected)
        self.redis = RedisStore()

        self._last_heartbeat = 0.0
        self._last_lag = 0.0
        self._last_stats = time.monotonic()
        self._stat_valid = 0
        self._stat_invalid = 0
        self._stat_batches = 0

        self.consumer = Consumer({
            "bootstrap.servers": config.KAFKA_BROKER,
            "group.id": config.GROUP_ID,
            "client.id": "market-trades-sink",
            "enable.auto.commit": False,
            "enable.auto.offset.store": True,
            "auto.offset.reset": config.AUTO_OFFSET_RESET,
            "enable.partition.eof": False,
            "session.timeout.ms": 30000,
            "heartbeat.interval.ms": 3000,
            "max.poll.interval.ms": 300000,
            "socket.timeout.ms": 10000,
            "metadata.request.timeout.ms": 10000,
            "fetch.min.bytes": 1,
            "fetch.wait.max.ms": 100,
            "fetch.max.bytes": 4194304,
            "max.partition.fetch.bytes": 1048576,
            "queued.min.messages": 5000,
            "queued.max.messages.kbytes": 8192,
            "socket.keepalive.enable": True,
            "error_cb": self._on_kafka_error,
        })

    def _on_kafka_error(self, error) -> None:
        if error.fatal():
            log.critical("Kafka onarılamaz hata verdi: %s", error)
            self.fatal = True
            shutdown.set()
        else:
            log_throttled("kafka_err", f"Kafka uyarısı: {error}", level=logging.WARNING)

    def _on_assign(self, _consumer, partitions) -> None:
        log.info("Bölümler atandı: %s", [p.partition for p in partitions])

    def _on_revoke(self, _consumer, partitions) -> None:
        log.info("Bölümler geri alındı: %s", [p.partition for p in partitions])
        try:
            self.flush(config.FINAL_FLUSH_SECONDS)
        except FlushError as e:
            log.error("Bölümler geri alınırken kayıt yazılamadı; onaylanmayan mesajlar yeniden gelecek: %s", e)
            self._reset_batch()
        except Exception as e:
            log.error("Bölümler geri alınırken beklenmeyen hata: %s", e)
            self._reset_batch()
        self._remove_lag_labels(partitions)

    def _on_lost(self, _consumer, partitions) -> None:
        log.warning("Bölümler kaybedildi: %s; onaylanmayan mesajlar yeniden gelecek.",
                    [p.partition for p in partitions])
        self._reset_batch()
        self._remove_lag_labels(partitions)

    @staticmethod
    def _remove_lag_labels(partitions) -> None:
        for partition in partitions:
            try:
                metrics.LAG.remove(str(partition.partition))
            except KeyError:
                pass

    def _on_row_rejected(self, tick: Tick, error: Exception) -> None:
        row = {"symbol": tick.symbol, "trade_id": tick.trade_id,
               "price": str(tick.price), "quantity": str(tick.quantity)}
        self.dlq.send("DBRejected", str(error), orjson.dumps(row).decode())
        log_throttled(
            "db_reject",
            f"Satır veritabanı tarafından reddedildi: symbol={tick.symbol} trade_id={tick.trade_id} ({error})",
            interval=1.0,
        )

    def _check_dlq_topic(self) -> None:
        name = config.CONSUMER_DLQ_TOPIC
        try:
            topic = self.consumer.list_topics(name, timeout=5).topics.get(name)
            if topic is None or topic.error is not None:
                log.warning("DLQ topic'i kullanılamıyor: %s (%s). Hatalı mesajlar kaydedilemez.",
                            name, topic.error if topic else "yok")
        except Exception as e:
            log.warning("DLQ topic'i denetlenemedi: %s", e)

    def _close_stores(self) -> None:
        self.postgres.close()
        self.redis.close()

    def startup(self) -> bool:
        deadline = time.monotonic() + config.STARTUP_TIMEOUT_SECONDS
        while not shutdown.is_set():
            self.heartbeat(force=True)
            try:
                self.postgres.prepare()
                self.redis.prepare()
                log.info("PostgreSQL ve Redis hazır.")
                self._check_dlq_topic()
                return True
            except Exception as e:
                log.error("Başlangıç denetimi başarısız: %s", e)
                self._close_stores()
                if time.monotonic() >= deadline:
                    raise
                shutdown.sleep(2.0)
        return False

    def _reset_batch(self) -> None:
        self.rows: list[Tick] = []
        self.offsets: dict[tuple[str, int], int] = {}
        self.count = 0
        self.batch_started = 0.0
        self.pg_done = False
        self.redis_done = False
        self.dlq.failed = False

    def _track_offset(self, message) -> None:
        offset = message.offset()
        if offset is None or offset < 0:
            return
        key = (message.topic(), message.partition())
        self.offsets[key] = max(offset + 1, self.offsets.get(key, 0))
        if self.count == 0:
            self.batch_started = time.monotonic()
        self.count += 1

    def _skip_unreadable(self, message) -> None:
        try:
            self._track_offset(message)
        except Exception:
            pass

    def _ingest(self, message) -> None:
        self._track_offset(message)
        raw = message.value()
        try:
            if raw is None:
                raise ValueError("empty_payload")
            tick = parse_tick(raw)
        except orjson.JSONDecodeError as e:
            self._reject_message(message, raw, "JSONDecodeError", str(e))
        except ValueError as e:
            self._reject_message(message, raw, "ValidationError", str(e))
        except Exception as e:
            self._reject_message(message, raw, "ParseError", repr(e))
        else:
            self.rows.append(tick)
            metrics.MESSAGES.labels(status="valid").inc()
            self._stat_valid += 1

    def _reject_message(self, message, raw, reason: str, detail: str) -> None:
        metrics.MESSAGES.labels(status="invalid").inc()
        self._stat_invalid += 1
        text = raw.decode("utf-8", "replace") if isinstance(raw, (bytes, bytearray)) else str(raw)
        self.dlq.send(reason, detail, text, message.topic(), message.partition(), message.offset())

    def _commit(self) -> bool:
        if not self.offsets:
            return True
        partitions = [TopicPartition(topic, partition, offset)
                      for (topic, partition), offset in self.offsets.items()]
        started = time.perf_counter()
        succeeded = True
        try:
            for result in self.consumer.commit(offsets=partitions, asynchronous=False) or []:
                if result.error is not None:
                    metrics.COMMIT_FAILURES.inc()
                    succeeded = False
                    log.error("Bölüm %d onaylanamadı: %s", result.partition, result.error)
        except KafkaException as e:
            error = e.args[0]
            if hasattr(error, "fatal") and error.fatal():
                raise
            metrics.COMMIT_FAILURES.inc()
            succeeded = False
            log.error("Kafka onayı başarısız: %s", error)
        metrics.COMMIT_SECONDS.observe(time.perf_counter() - started)
        return succeeded

    def _write_stores(self, budget: float) -> None:
        deadline = time.monotonic() + budget
        backoff = 0.5
        while True:
            stage, store = "pg", self.postgres
            try:
                if self.rows and not self.pg_done:
                    self.rows = self.postgres.write(self.rows)
                    self.pg_done = True
                stage, store = "redis", self.redis
                if self.rows and not self.redis_done:
                    self.redis.write(self.rows)
                    self.redis_done = True
                return
            except Exception as e:
                metrics.FLUSH_RETRIES.labels(stage=stage).inc()
                log.error("Kayıt yazılamadı (aşama=%s, satır=%d): %s", stage, len(self.rows), e)
                store.close()
                now = time.monotonic()
                if shutdown.is_set():
                    deadline = min(deadline, now + config.FINAL_FLUSH_SECONDS)
                if now + backoff >= deadline:
                    raise FlushError(f"kayıt yazılamadı (aşama={stage}): {e}") from e
                shutdown.sleep(backoff)
                backoff = min(backoff * 2, 8.0)
                self.heartbeat(force=True)

    def _deliver_rejected(self, budget: float) -> None:
        deadline = time.monotonic() + budget
        while not self.dlq.flush():
            now = time.monotonic()
            if shutdown.is_set():
                deadline = min(deadline, now + config.FINAL_FLUSH_SECONDS)
            if self.dlq.failed or now >= deadline:
                raise FlushError("hatalı mesajlar DLQ'ya teslim edilemedi")
            self.heartbeat(force=True)

    def flush(self, budget: float) -> None:
        """Biriken satırları yazar; Kafka konumunu ancak yazım ve DLQ teslimi tamamlanınca onaylar."""
        if self.count == 0:
            return
        self._write_stores(budget)
        self._deliver_rejected(budget)
        if self._commit():
            metrics.LAST_COMMIT.set(time.time())
            metrics.BATCHES.inc()
            self._stat_batches += 1
        else:
            log.warning("Kayıt yazıldı ancak onaylanamadı; mesajlar yeniden gelebilir.")

        now_ms = time.time() * 1000.0
        for tick in self.rows:
            metrics.E2E_LATENCY.observe(max(0.0, (now_ms - tick.ingest_ms) / 1000.0))
        metrics.BATCH_SIZE.observe(self.count)
        self._reset_batch()

    def heartbeat(self, force: bool = False) -> None:
        now = time.monotonic()
        if not force and now - self._last_heartbeat < 1.0:
            return
        self._last_heartbeat = now
        try:
            Path(config.HEALTH_FILE).touch()
        except Exception:
            log_throttled("health_file", f"Sağlık dosyası yazılamadı: {config.HEALTH_FILE}",
                          300, level=logging.WARNING)

    def _update_lag(self) -> None:
        now = time.monotonic()
        if now - self._last_lag < 10.0:
            return
        self._last_lag = now
        try:
            assignment = self.consumer.assignment()
            if not assignment:
                return
            for position in self.consumer.position(assignment):
                if position.offset < 0:
                    continue
                _low, high = self.consumer.get_watermark_offsets(
                    TopicPartition(position.topic, position.partition), cached=True,
                )
                if high >= 0:
                    metrics.LAG.labels(partition=str(position.partition)).set(max(0, high - position.offset))
        except Exception as e:
            log_throttled("lag_err", f"Bekleyen mesaj sayısı hesaplanamadı: {e}", 300, level=logging.WARNING)

    def _log_stats(self) -> None:
        now = time.monotonic()
        if now - self._last_stats < 60.0:
            return
        log.info("Son 60 sn: geçerli=%d hatalı=%d kayıt=%d",
                 self._stat_valid, self._stat_invalid, self._stat_batches)
        self._stat_valid = self._stat_invalid = self._stat_batches = 0
        self._last_stats = now

    def _next_timeout(self) -> float:
        if self.count == 0:
            return config.CONSUME_SLICE_SECONDS
        remaining = config.BATCH_TIMEOUT_SECONDS - (time.monotonic() - self.batch_started)
        return min(config.CONSUME_SLICE_SECONDS, max(0.01, remaining))

    def _batch_due(self) -> bool:
        if self.count == 0:
            return False
        if self.count >= config.BATCH_SIZE:
            return True
        return (time.monotonic() - self.batch_started) >= config.BATCH_TIMEOUT_SECONDS

    def _handle(self, message) -> None:
        error = message.error()
        if error is None:
            self._ingest(message)
            return
        if error.fatal():
            raise KafkaException(error)
        if error.code() == KafkaError._PARTITION_EOF:
            return
        self._skip_unreadable(message)
        metrics.MESSAGES.labels(status="consume_error").inc()
        log_throttled("msg_err", f"Mesaj okunamadı ve atlandı: {error}")

    def run(self) -> None:
        self.consumer.subscribe(
            [config.MAIN_TOPIC],
            on_assign=self._on_assign,
            on_revoke=self._on_revoke,
            on_lost=self._on_lost,
        )
        log.info("Consumer başladı: topic=%s grup=%s kayıt=%d/%.1f sn",
                 config.MAIN_TOPIC, config.GROUP_ID, config.BATCH_SIZE, config.BATCH_TIMEOUT_SECONDS)
        metrics.LAST_COMMIT.set(time.time())

        while not shutdown.is_set():
            self.heartbeat()
            messages = self.consumer.consume(
                num_messages=max(1, config.BATCH_SIZE - self.count),
                timeout=self._next_timeout(),
            )
            for message in messages:
                self._handle(message)
            if self._batch_due():
                self.flush(config.MAX_FLUSH_RETRY_SECONDS)
            self._update_lag()
            self._log_stats()

        if self.count:
            log.info("Kapanış: bekleyen %d mesaj yazılıyor.", self.count)
            try:
                self.flush(config.FINAL_FLUSH_SECONDS)
            except FlushError as e:
                log.error("Kapanışta kayıt yazılamadı; onaylanmayan mesajlar yeniden gelecek: %s", e)
                self._reset_batch()

    def close(self, failed: bool) -> None:
        if failed:
            self._reset_batch()
        try:
            self.consumer.close()
        except Exception as e:
            log.warning("Kafka bağlantısı kapatılamadı: %s", e)
        if not self.dlq.flush(3.0):
            log.warning("DLQ kapanışta boşaltılamadı; onaylanmayan mesajlar yeniden gelecek.")
        self._close_stores()
