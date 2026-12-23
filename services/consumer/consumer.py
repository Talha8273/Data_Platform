import math
import os
import signal
import sys
import time
import logging
from datetime import datetime, timezone
from decimal import Decimal
from pathlib import Path
from typing import NamedTuple

import orjson
import psycopg
import redis
from confluent_kafka import (
    Consumer, KafkaError, KafkaException, Producer, TopicPartition,
)
from prometheus_client import Counter, Gauge, Histogram, start_http_server
from psycopg import sql
from psycopg.conninfo import make_conninfo

logging.basicConfig(
    level=os.getenv("LOG_LEVEL", "INFO").upper(),
    format="%(asctime)s [%(levelname)s] %(name)s - %(message)s",
)
log = logging.getLogger("market.consumer")

_throttle_last: dict[str, float] = {}


def _log_throttled(key: str, msg: str, interval: float = 5.0,
                   level: int = logging.ERROR) -> None:
    now = time.monotonic()
    if now - _throttle_last.get(key, 0.0) >= interval:
        _throttle_last[key] = now
        log.log(level, msg)


KAFKA_BROKER = os.getenv("KAFKA_BROKER", "kafka:29092")
MAIN_TOPIC = os.getenv("MAIN_TOPIC", "market.trades.live")
CONSUMER_DLQ_TOPIC = os.getenv("CONSUMER_DLQ_TOPIC", "market.trades.consumer.dlq")
GROUP_ID = os.getenv("CONSUMER_GROUP_ID", "market-trades-sink")
AUTO_OFFSET_RESET = os.getenv("AUTO_OFFSET_RESET", "earliest")

BATCH_SIZE = int(os.getenv("BATCH_SIZE", "1000"))
BATCH_TIMEOUT_SECONDS = float(os.getenv("BATCH_TIMEOUT_SECONDS", "1.0"))
CONSUME_SLICE_SECONDS = float(os.getenv("CONSUME_SLICE_SECONDS", "0.2"))
MAX_FLUSH_RETRY_SECONDS = float(os.getenv("MAX_FLUSH_RETRY_SECONDS", "120"))
FINAL_FLUSH_SECONDS = float(os.getenv("FINAL_FLUSH_SECONDS", "8"))
STARTUP_TIMEOUT_SECONDS = float(os.getenv("STARTUP_TIMEOUT_SECONDS", "60"))

PG_SCHEMA = os.getenv("POSTGRES_SCHEMA", "public")
PG_TABLE = os.getenv("POSTGRES_TABLE", "stock_ticks")
AUTO_CREATE_SCHEMA = os.getenv("AUTO_CREATE_SCHEMA", "true").lower() in (
    "1", "true", "yes",
)
STATEMENT_TIMEOUT_MS = int(os.getenv("STATEMENT_TIMEOUT_MS", "8000"))

REDIS_URL = os.getenv("REDIS_URL", "redis://redis:6379/0")
REDIS_PRICES_KEY = os.getenv("REDIS_PRICES_KEY", "market:latest:prices")
REDIS_EVENT_TIME_KEY = os.getenv("REDIS_EVENT_TIME_KEY", "market:latest:event_time_ms")

METRICS_PORT = int(os.getenv("METRICS_PORT", "8001"))
HEALTH_FILE = os.getenv("HEALTH_FILE", "/tmp/consumer.alive")

_MAX_PRICE = 1e12
_MAX_QTY = 1e15
_MAX_TS_MS = 4102444800000

_PG_NET_OPTS = dict(
    keepalives=1,
    keepalives_idle=30,
    keepalives_interval=10,
    keepalives_count=3,
    tcp_user_timeout=15000,
)


def _password(name: str) -> str | None:
    # Docker secret dosyasi (<name>_FILE) tercih edilir; yoksa env.
    path = os.getenv(f"{name}_FILE")
    if path:
        return Path(path).read_text().strip()
    return os.getenv(name) or None


def _build_conninfo() -> str:
    options = (
        f"-c statement_timeout={STATEMENT_TIMEOUT_MS} "
        f"-c idle_in_transaction_session_timeout=30000"
    )
    dsn = os.getenv("POSTGRES_DSN")
    if dsn:
        return make_conninfo(
            dsn, connect_timeout=5,
            application_name="dp-consumer", options=options,
            **_PG_NET_OPTS,
        )
    return make_conninfo(
        host=os.getenv("POSTGRES_HOST", "postgres"),
        port=int(os.getenv("POSTGRES_PORT", "5432")),
        dbname=os.getenv("POSTGRES_DB", "market"),
        user=os.getenv("POSTGRES_USER", "postgres"),
        password=_password("POSTGRES_PASSWORD"),
        connect_timeout=5,
        application_name="dp-consumer",
        options=options,
        **_PG_NET_OPTS,
    )


MESSAGES = Counter(
    "consumer_messages_total", "Tuketilen mesajlar", ["status"],
)

BATCHES = Counter(
    "consumer_batches_total",
    "Basariyla yazilan VE commit edilen batch sayisi",
)
BATCH_SIZE_H = Histogram(
    "consumer_batch_size", "Batch basina mesaj sayisi",
    buckets=(1, 10, 50, 100, 250, 500, 1000, 2000),
)
PG_INSERT_SECONDS = Histogram(
    "consumer_pg_insert_seconds", "PostgreSQL batch insert suresi",
    buckets=(0.001, 0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1, 2.5, 8),
)
REDIS_WRITE_SECONDS = Histogram(
    "consumer_redis_write_seconds", "Redis pipeline suresi",
    buckets=(0.0005, 0.001, 0.005, 0.01, 0.025, 0.05, 0.1, 0.5, 2, 5),
)
COMMIT_SECONDS = Histogram(
    "consumer_commit_seconds", "Kafka senkron commit suresi",
    buckets=(0.001, 0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1, 5),
)
E2E_LATENCY = Histogram(
    "consumer_e2e_latency_seconds",
    "Producer ingest_time -> PG+Redis+commit sonrasi gecikme",
    buckets=(0.05, 0.1, 0.25, 0.5, 1, 2, 5, 10, 30, 60, 300),
)
ROWS_INSERTED = Counter("consumer_rows_inserted_total", "PostgreSQL'e yazilan satirlar")
ROWS_DUPLICATE = Counter(
    "consumer_rows_duplicate_total", "ON CONFLICT ile atlanan satirlar",
)
FLUSH_RETRIES = Counter(
    "consumer_flush_retries_total", "Batch yazim yeniden denemeleri", ["stage"],
)
COMMIT_FAILURES = Counter("consumer_commit_failures_total", "Basarisiz offset commit sayisi")
BISECT_STEPS = Counter(
    "consumer_bisect_steps_total", "DB reddi sonrasi bisect bolme adimlari",
)
DLQ_TOTAL = Counter("consumer_dlq_total", "DLQ'ya TESLIM edilen mesajlar", ["reason"])
DROPPED = Counter("consumer_dropped_total", "DLQ'ya da yazilamayan mesajlar", ["reason"])
LAG = Gauge("consumer_lag_messages", "Partition basina tahmini lag", ["partition"])
LAST_COMMIT = Gauge(
    "consumer_last_commit_timestamp_seconds", "Son BASARILI commit (unix sn)",
)

_KNOWN_DLQ_REASONS = (
    "JSONDecodeError", "ValidationError", "ParseError",
    "DBRejected", "unknown",
)


def _init_metrics() -> None:
    for s in ("valid", "invalid", "consume_error"):
        MESSAGES.labels(status=s)
    for s in ("pg", "redis"):
        FLUSH_RETRIES.labels(stage=s)
    for r in _KNOWN_DLQ_REASONS:
        DLQ_TOTAL.labels(reason=r)
    for r in ("dlq_buffer_full", "dlq_delivery_failed", "dlq_error"):
        DROPPED.labels(reason=r)


class _Shutdown:
    def __init__(self) -> None:
        self._flag = False

    def set(self) -> None:
        self._flag = True

    def is_set(self) -> bool:
        return self._flag

    def wait(self, timeout: float) -> bool:
        end = time.monotonic() + timeout
        while not self._flag:
            remaining = end - time.monotonic()
            if remaining <= 0:
                break
            time.sleep(min(0.1, remaining))
        return self._flag


shutdown = _Shutdown()


def _on_signal(signum, _frame) -> None:
    log.info("Sinyal alindi: %s -> graceful shutdown.",
             signal.Signals(signum).name)
    shutdown.set()


def _sleep(seconds: float) -> None:
    if shutdown.is_set():
        time.sleep(min(seconds, 1.0))
    else:
        shutdown.wait(seconds)


class FlushError(Exception):
    pass


class Tick(NamedTuple):
    symbol: str
    trade_id: int
    price: Decimal
    quantity: Decimal
    event_dt: datetime
    ingest_dt: datetime
    event_ms: int
    ingest_ms: int


def _req_int(obj: dict, key: str) -> int:
    v = obj.get(key)
    if isinstance(v, bool) or not isinstance(v, int):
        raise ValueError(f"invalid_{key}")
    return v


def _req_pos_num(obj: dict, key: str, upper: float) -> Decimal:
    v = obj.get(key)
    if isinstance(v, bool) or not isinstance(v, (int, float)):
        raise ValueError(f"invalid_{key}")
    f = float(v)
    if not math.isfinite(f) or f <= 0 or f >= upper:
        raise ValueError(f"out_of_range_{key}")
    return Decimal(repr(f))


def _ms_to_dt(ms: int, key: str) -> datetime:
    if not (0 < ms < _MAX_TS_MS):
        raise ValueError(f"out_of_range_{key}")
    return datetime.fromtimestamp(ms // 1000, tz=timezone.utc).replace(
        microsecond=(ms % 1000) * 1000,
    )


def _fmt_price(d: Decimal) -> str:
    s = format(d, "f")
    if "." in s:
        s = s.rstrip("0").rstrip(".")
    return s or "0"


def parse_tick(raw: bytes) -> Tick:
    obj = orjson.loads(raw)
    if not isinstance(obj, dict):
        raise ValueError("payload_not_object")
    symbol = obj.get("symbol")
    if not isinstance(symbol, str) or not (0 < len(symbol) <= 32) or "\x00" in symbol:
        raise ValueError("invalid_symbol")
    trade_id = _req_int(obj, "trade_id")
    if trade_id < 0:
        raise ValueError("invalid_trade_id")
    event_ms = _req_int(obj, "event_time")
    ingest_ms = _req_int(obj, "ingest_time")
    return Tick(
        symbol=symbol.upper(),
        trade_id=trade_id,
        price=_req_pos_num(obj, "price", _MAX_PRICE),
        quantity=_req_pos_num(obj, "quantity", _MAX_QTY),
        event_dt=_ms_to_dt(event_ms, "event_time"),
        ingest_dt=_ms_to_dt(ingest_ms, "ingest_time"),
        event_ms=event_ms,
        ingest_ms=ingest_ms,
    )


class SinkConsumer:
    def __init__(self) -> None:
        self.rows: list[Tick] = []
        self.offsets: dict[tuple[str, int], int] = {}
        self.count = 0
        self.batch_started = 0.0
        self.pg_done = False
        self.redis_done = False

        self.fatal = False
        self._pg_conn: psycopg.Connection | None = None
        self._redis: redis.Redis | None = None
        self._dlq: Producer | None = None
        self._dlq_dirty = False

        self._last_heartbeat = 0.0
        self._last_lag = 0.0
        self._last_stats = time.monotonic()
        self._stat_valid = 0
        self._stat_invalid = 0
        self._stat_batches = 0

        self._table = sql.Identifier(PG_SCHEMA, PG_TABLE)
        self._insert_sql = sql.SQL(
            "INSERT INTO {t} (symbol, trade_id, price, quantity, event_time, ingest_time) "
            "SELECT * FROM unnest(%s::text[], %s::bigint[], %s::numeric[], "
            "%s::numeric[], %s::timestamptz[], %s::timestamptz[]) "
            "ON CONFLICT (symbol, trade_id) DO NOTHING"
        ).format(t=self._table)
        self._conninfo = _build_conninfo()

        self.consumer = Consumer({
            "bootstrap.servers": KAFKA_BROKER,
            "group.id": GROUP_ID,
            "client.id": "market-trades-sink",
            "enable.auto.commit": False,
            "enable.auto.offset.store": True,
            "auto.offset.reset": AUTO_OFFSET_RESET,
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
            "error_cb": self._kafka_error_cb,
        })

    def _kafka_error_cb(self, err) -> None:
        if err.fatal():
            log.critical("Kafka FATAL error: %s", err)
            self.fatal = True
            shutdown.set()
        else:
            _log_throttled("kafka_err", f"Kafka uyarisi: {err}",
                           level=logging.WARNING)

    def _on_assign(self, _consumer, partitions) -> None:
        log.info("Partition atandi: %s", [p.partition for p in partitions])

    def _remove_lag_labels(self, partitions) -> None:
        for p in partitions:
            try:
                LAG.remove(str(p.partition))
            except KeyError:
                pass

    def _on_revoke(self, _consumer, partitions) -> None:
        log.info("Partition geri alindi: %s", [p.partition for p in partitions])
        try:
            self.flush(FINAL_FLUSH_SECONDS)
        except FlushError as e:
            log.error("Revoke sirasinda flush basarisiz; batch atiliyor, "
                      "offset commit edilmedi (idempotent yeniden teslim): %s", e)
            self._reset_batch()
        except Exception as e:
            log.error("Revoke sirasinda beklenmeyen hata: %s", e)
            self._reset_batch()
        self._remove_lag_labels(partitions)

    def _on_lost(self, _consumer, partitions) -> None:
        log.warning("Partition KAYBEDILDI: %s; batch atiliyor (idempotent "
                    "yeniden teslim).", [p.partition for p in partitions])
        self._reset_batch()
        self._remove_lag_labels(partitions)

    def _pg(self) -> psycopg.Connection:
        if self._pg_conn is None or self._pg_conn.closed:
            self._pg_conn = psycopg.connect(self._conninfo, autocommit=True)
        return self._pg_conn

    def _redis_client(self) -> redis.Redis:
        if self._redis is None:
            self._redis = redis.Redis.from_url(
                REDIS_URL,
                password=_password("REDIS_PASSWORD"),
                socket_timeout=5,
                socket_connect_timeout=5,
                socket_keepalive=True,
                health_check_interval=30,
            )
        return self._redis

    def _drop_connection(self, stage: str) -> None:
        try:
            if stage == "pg" and self._pg_conn is not None:
                self._pg_conn.close()
            elif stage == "redis" and self._redis is not None:
                self._redis.close()
        except Exception:
            pass
        if stage == "pg":
            self._pg_conn = None
        elif stage == "redis":
            self._redis = None

    def _ensure_schema(self, conn: psycopg.Connection) -> None:
        with conn.transaction():
            conn.execute(sql.SQL(
                "CREATE TABLE IF NOT EXISTS {t} ("
                "symbol TEXT NOT NULL, "
                "trade_id BIGINT NOT NULL, "
                "price NUMERIC NOT NULL, "
                "quantity NUMERIC NOT NULL, "
                "event_time TIMESTAMPTZ NOT NULL, "
                "ingest_time TIMESTAMPTZ NOT NULL, "
                "consumed_at TIMESTAMPTZ NOT NULL DEFAULT now())"
            ).format(t=self._table))
            conn.execute(sql.SQL(
                "CREATE UNIQUE INDEX IF NOT EXISTS {idx} ON {t} (symbol, trade_id)"
            ).format(idx=sql.Identifier(f"ux_{PG_TABLE}_symbol_trade_id"),
                     t=self._table))
            conn.execute(sql.SQL(
                "CREATE INDEX IF NOT EXISTS {idx} ON {t} (symbol, event_time DESC)"
            ).format(idx=sql.Identifier(f"ix_{PG_TABLE}_symbol_event_time"),
                     t=self._table))

    def _check_dlq_topic(self) -> None:
        try:
            md = self.consumer.list_topics(CONSUMER_DLQ_TOPIC, timeout=5)
            t = md.topics.get(CONSUMER_DLQ_TOPIC)
            if t is None or t.error is not None:
                log.warning(
                    "Consumer DLQ topic'i bulunamadi/hatali: %s (%s). "
                    "Olusturulmazsa gecersiz mesajlar DLQ'ya yazilamaz "
                    "(consumer_dropped_total artar).",
                    CONSUMER_DLQ_TOPIC, t.error if t else "yok",
                )
        except Exception as e:
            log.warning("DLQ topic kontrolu yapilamadi: %s", e)

    def startup(self) -> bool:
        deadline = time.monotonic() + STARTUP_TIMEOUT_SECONDS
        while not shutdown.is_set():
            self._heartbeat(force=True)
            try:
                conn = self._pg()
                if AUTO_CREATE_SCHEMA:
                    self._ensure_schema(conn)
                self._redis_client().ping()
                log.info("PostgreSQL ve Redis hazir.")
                self._check_dlq_topic()
                return True
            except Exception as e:
                log.error("Baslangic kontrolu basarisiz: %s", e)
                self._drop_connection("pg")
                self._drop_connection("redis")
                if time.monotonic() >= deadline:
                    raise
                _sleep(2.0)
        return False

    def _dlq_producer(self) -> Producer:
        if self._dlq is None:
            self._dlq = Producer({
                "bootstrap.servers": KAFKA_BROKER,
                "client.id": "market-trades-sink-dlq",
                "acks": "all",
                "enable.idempotence": True,
                "linger.ms": 5,
                "queue.buffering.max.messages": 1000,
                "queue.buffering.max.kbytes": 4096,
                "socket.keepalive.enable": True,
            })
        return self._dlq

    def _dlq_cb(self, err, msg) -> None:
        if err is not None:
            DROPPED.labels(reason="dlq_delivery_failed").inc()
            _log_throttled("dlq_delivery",
                           f"Consumer DLQ delivery hatasi: {err}")
            return
        try:
            reason_b = dict(msg.headers() or []).get("error_reason", b"unknown")
            reason = (reason_b.decode("utf-8", "replace")
                      if isinstance(reason_b, (bytes, bytearray))
                      else str(reason_b))
            if reason not in _KNOWN_DLQ_REASONS:
                reason = "unknown"
            DLQ_TOTAL.labels(reason=reason).inc()
        except Exception:
            DLQ_TOTAL.labels(reason="unknown").inc()

    def _dlq_emit(self, reason: str, detail: str, raw: str,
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
        headers = [
            ("error_reason", reason.encode("utf-8")),
            ("source", b"market_consumer"),
        ]
        try:
            p = self._dlq_producer()
            try:
                p.produce(CONSUMER_DLQ_TOPIC, value=payload, headers=headers,
                          on_delivery=self._dlq_cb)
            except BufferError:
                p.poll(0)
                DROPPED.labels(reason="dlq_buffer_full").inc()
                return
            self._dlq_dirty = True
            p.poll(0)
        except Exception as e:
            DROPPED.labels(reason="dlq_error").inc()
            _log_throttled("dlq_err", f"DLQ produce hatasi: {e}")

    def _flush_dlq(self, timeout: float = 5.0, final: bool = False) -> None:
        if self._dlq is None or not self._dlq_dirty:
            return
        try:
            remaining = self._dlq.flush(timeout)
            if remaining == 0:
                self._dlq_dirty = False
            elif final:
                DROPPED.labels(reason="dlq_delivery_failed").inc(remaining)
                log.error("DLQ son flush tamamlanamadi (remaining=%d).", remaining)
                self._dlq_dirty = False
            else:
                log.warning("DLQ kismi flush (remaining=%d), sonraki batch'te "
                            "tekrar denenecek.", remaining)
        except Exception as e:
            log.error("DLQ flush hatasi: %s", e)

    def _reset_batch(self) -> None:
        self.rows = []
        self.offsets = {}
        self.count = 0
        self.batch_started = 0.0
        self.pg_done = False
        self.redis_done = False

    def _track_offset(self, m) -> None:
        off = m.offset()
        if off is None or off < 0:
            return
        tp = (m.topic(), m.partition())
        new_off = off + 1
        if tp not in self.offsets or new_off > self.offsets[tp]:
            self.offsets[tp] = new_off
        if self.count == 0:
            self.batch_started = time.monotonic()
        self.count += 1

    def _skip_unreadable(self, m) -> None:
        try:
            self._track_offset(m)
        except Exception:
            pass

    def _ingest(self, m) -> None:
        self._track_offset(m)

        raw = m.value()
        try:
            if raw is None:
                raise ValueError("empty_payload")
            tick = parse_tick(raw)
        except orjson.JSONDecodeError as e:
            self._invalid(m, raw, "JSONDecodeError", str(e))
        except ValueError as e:
            self._invalid(m, raw, "ValidationError", str(e))
        except Exception as e:
            self._invalid(m, raw, "ParseError", repr(e))
        else:
            self.rows.append(tick)
            MESSAGES.labels(status="valid").inc()
            self._stat_valid += 1

    def _invalid(self, m, raw, reason: str, detail: str) -> None:
        MESSAGES.labels(status="invalid").inc()
        self._stat_invalid += 1
        raw_str = (
            raw.decode("utf-8", "replace") if isinstance(raw, (bytes, bytearray))
            else str(raw)
        )
        self._dlq_emit(reason, detail, raw_str, m.topic(), m.partition(), m.offset())

    @staticmethod
    def _columns(rows: list[Tick]):
        return (
            [t.symbol for t in rows],
            [t.trade_id for t in rows],
            [t.price for t in rows],
            [t.quantity for t in rows],
            [t.event_dt for t in rows],
            [t.ingest_dt for t in rows],
        )

    def _insert_rows(self, conn: psycopg.Connection, rows: list[Tick]) -> int:
        with conn.transaction():
            cur = conn.execute(self._insert_sql, self._columns(rows))
            return cur.rowcount

    def _insert_bisect(self, conn: psycopg.Connection,
                       rows: list[Tick]) -> tuple[int, list[Tick]]:
        try:
            return self._insert_rows(conn, rows), list(rows)
        except (psycopg.DataError, psycopg.IntegrityError) as e:
            if len(rows) == 1:
                t = rows[0]
                self._dlq_emit(
                    "DBRejected", str(e),
                    orjson.dumps({"symbol": t.symbol, "trade_id": t.trade_id,
                                  "price": str(t.price),
                                  "quantity": str(t.quantity)}).decode(),
                )
                _log_throttled(
                    "db_reject",
                    f"Satir DB tarafindan reddedildi: symbol={t.symbol} "
                    f"trade_id={t.trade_id} ({e})", interval=1.0,
                )
                return 0, []
            BISECT_STEPS.inc()
            mid = len(rows) // 2
            left_ins, left_good = self._insert_bisect(conn, rows[:mid])
            right_ins, right_good = self._insert_bisect(conn, rows[mid:])
            return left_ins + right_ins, left_good + right_good

    def _write_pg(self) -> None:
        conn = self._pg()
        t0 = time.perf_counter()
        inserted, good = self._insert_bisect(conn, self.rows)
        self.rows = good
        n = len(good)
        PG_INSERT_SECONDS.observe(time.perf_counter() - t0)
        ROWS_INSERTED.inc(max(inserted, 0))
        ROWS_DUPLICATE.inc(max(n - inserted, 0))

    def _write_redis(self) -> None:
        latest: dict[str, Tick] = {}
        for t in self.rows:
            cur = latest.get(t.symbol)
            if cur is None or (t.event_ms, t.trade_id) >= (cur.event_ms, cur.trade_id):
                latest[t.symbol] = t
        if not latest:
            return
        t0 = time.perf_counter()
        pipe = self._redis_client().pipeline(transaction=False)
        pipe.hset(REDIS_PRICES_KEY,
                  mapping={s: _fmt_price(t.price) for s, t in latest.items()})
        pipe.hset(REDIS_EVENT_TIME_KEY,
                  mapping={s: str(t.event_ms) for s, t in latest.items()})
        pipe.execute()
        REDIS_WRITE_SECONDS.observe(time.perf_counter() - t0)

    def _commit(self) -> bool:
        if not self.offsets:
            return True
        tps = [TopicPartition(t, p, off) for (t, p), off in self.offsets.items()]
        t0 = time.perf_counter()
        ok = True
        try:
            result = self.consumer.commit(offsets=tps, asynchronous=False)
            for tp in result or []:
                if tp.error is not None:
                    COMMIT_FAILURES.inc()
                    ok = False
                    log.error("Commit hatasi partition=%d: %s",
                              tp.partition, tp.error)
        except KafkaException as e:
            err = e.args[0]
            if hasattr(err, "fatal") and err.fatal():
                raise
            COMMIT_FAILURES.inc()
            ok = False
            log.error("Offset commit basarisiz (veri yazildi, idempotent "
                      "yeniden teslim olabilir): %s", err)
        COMMIT_SECONDS.observe(time.perf_counter() - t0)
        return ok

    def flush(self, budget: float) -> None:
        if self.count == 0:
            return
        deadline = time.monotonic() + budget
        backoff = 0.5
        while True:
            stage = "pg"
            try:
                if self.rows and not self.pg_done:
                    self._write_pg()
                    self.pg_done = True
                stage = "redis"
                if self.rows and not self.redis_done:
                    self._write_redis()
                    self.redis_done = True
                break
            except Exception as e:
                FLUSH_RETRIES.labels(stage=stage).inc()
                log.error("Batch yazimi basarisiz (stage=%s, satir=%d): %s",
                          stage, len(self.rows), e)
                self._drop_connection(stage)
                now = time.monotonic()
                if shutdown.is_set():
                    deadline = min(deadline, now + FINAL_FLUSH_SECONDS)
                if now + backoff >= deadline:
                    raise FlushError(
                        f"batch yazilamadi (stage={stage}): {e}") from e
                _sleep(backoff)
                backoff = min(backoff * 2, 8.0)
                self._heartbeat(force=True)

        self._flush_dlq(timeout=5.0, final=False)
        commit_ok = self._commit()
        if commit_ok:
            LAST_COMMIT.set(time.time())
            BATCHES.inc()
            self._stat_batches += 1
        else:
            log.warning("Batch yazildi (PG+Redis OK) fakat offset commit "
                        "basarisiz; restart'ta idempotent replay olabilir.")

        now_ms = time.time() * 1000.0
        for t in self.rows:
            E2E_LATENCY.observe(max(0.0, (now_ms - t.ingest_ms) / 1000.0))
        BATCH_SIZE_H.observe(self.count)
        self._reset_batch()

    def _heartbeat(self, force: bool = False) -> None:
        now = time.monotonic()
        if not force and now - self._last_heartbeat < 1.0:
            return
        self._last_heartbeat = now
        try:
            Path(HEALTH_FILE).touch()
        except Exception:
            _log_throttled("health_file",
                           f"Health dosyasi yazilamadi: {HEALTH_FILE}",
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
            for tp in self.consumer.position(assignment):
                if tp.offset < 0:
                    continue
                _lo, hi = self.consumer.get_watermark_offsets(
                    TopicPartition(tp.topic, tp.partition), cached=True,
                )
                if hi >= 0:
                    LAG.labels(partition=str(tp.partition)).set(max(0, hi - tp.offset))
        except Exception as e:
            _log_throttled("lag_err", f"Lag hesaplanamadi: {e}", 300,
                           level=logging.WARNING)

    def _log_stats(self) -> None:
        now = time.monotonic()
        if now - self._last_stats < 60.0:
            return
        log.info("Son 60 sn: valid=%d invalid=%d batch=%d",
                 self._stat_valid, self._stat_invalid, self._stat_batches)
        self._stat_valid = self._stat_invalid = self._stat_batches = 0
        self._last_stats = now

    def _next_timeout(self) -> float:
        if self.count == 0:
            return CONSUME_SLICE_SECONDS
        remaining = BATCH_TIMEOUT_SECONDS - (time.monotonic() - self.batch_started)
        return min(CONSUME_SLICE_SECONDS, max(0.01, remaining))

    def _batch_due(self) -> bool:
        if self.count == 0:
            return False
        if self.count >= BATCH_SIZE:
            return True
        return (time.monotonic() - self.batch_started) >= BATCH_TIMEOUT_SECONDS

    def run(self) -> None:
        self.consumer.subscribe(
            [MAIN_TOPIC],
            on_assign=self._on_assign,
            on_revoke=self._on_revoke,
            on_lost=self._on_lost,
        )
        log.info("Consumer basladi: topic=%s group=%s batch=%d/%.1fs",
                 MAIN_TOPIC, GROUP_ID, BATCH_SIZE, BATCH_TIMEOUT_SECONDS)
        LAST_COMMIT.set(time.time())

        while not shutdown.is_set():
            self._heartbeat()
            msgs = self.consumer.consume(
                num_messages=max(1, BATCH_SIZE - self.count),
                timeout=self._next_timeout(),
            )
            for m in msgs:
                err = m.error()
                if err is not None:
                    if err.fatal():
                        raise KafkaException(err)
                    if err.code() == KafkaError._PARTITION_EOF:
                        continue
                    self._skip_unreadable(m)
                    MESSAGES.labels(status="consume_error").inc()
                    _log_throttled("msg_err",
                                   f"Kafka consume hatasi (offset ilerletildi): {err}")
                    continue
                self._ingest(m)

            if self._batch_due():
                self.flush(MAX_FLUSH_RETRY_SECONDS)
            self._update_lag()
            self._log_stats()

        if self.count:
            log.info("Kapanis: bekleyen %d mesaj yaziliyor...", self.count)
            try:
                self.flush(FINAL_FLUSH_SECONDS)
            except FlushError as e:
                log.error("Kapanis flush basarisiz (offset commit edilmedi, "
                          "restart'ta idempotent replay): %s", e)
                self._reset_batch()

    def close(self, failed: bool) -> None:
        if failed:
            self._reset_batch()
        try:
            self.consumer.close()
        except Exception as e:
            log.warning("consumer.close hatasi: %s", e)
        self._flush_dlq(timeout=3.0, final=True)
        for stage in ("pg", "redis"):
            self._drop_connection(stage)


def main() -> int:
    signal.signal(signal.SIGTERM, _on_signal)
    signal.signal(signal.SIGINT, _on_signal)

    _init_metrics()
    start_http_server(METRICS_PORT)
    log.info("Prometheus metrik sunucusu %d portunda.", METRICS_PORT)

    app = SinkConsumer()
    failed = False
    try:
        if app.startup():
            app._heartbeat(force=True)
            app.run()
            if not app.fatal:
                log.info("Temiz cikis.")
    except Exception as e:
        failed = True
        log.exception("Consumer beklenmedik sekilde sonlandi: %s", e)
    finally:
        app.close(failed=failed or app.fatal)

    if failed or app.fatal:
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
