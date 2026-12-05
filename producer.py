"""
Binance Public WebSocket -> Kafka (Redpanda) Producer
Zero-Overhead, 16 GB RAM kisitli host icin NIHAI surum. Python 3.10+.
"""

import os
import sys
import time
import signal
import asyncio
import logging
import random
from datetime import datetime, timezone

import orjson
import websockets
from aiohttp import web
from pydantic import BaseModel, Field, ValidationError
from confluent_kafka import Producer, KafkaException
from prometheus_client import start_http_server, Counter, Histogram, Gauge

logging.basicConfig(
    level=os.getenv("LOG_LEVEL", "INFO").upper(),
    format="%(asctime)s [%(levelname)s] %(name)s - %(message)s",
)
log = logging.getLogger("binance.producer")

_last_delivery_err_log = 0.0
DELIVERY_ERR_LOG_INTERVAL = 5.0


def _log_delivery_err(msg: str) -> None:
    global _last_delivery_err_log
    now = time.monotonic()
    if now - _last_delivery_err_log >= DELIVERY_ERR_LOG_INTERVAL:
        log.error(msg)
        _last_delivery_err_log = now

KAFKA_BROKER = os.getenv("KAFKA_BROKER", "kafka-lab:29092")
MAIN_TOPIC = os.getenv("MAIN_TOPIC", "market.trades.live")
DLQ_TOPIC = os.getenv("DLQ_TOPIC", "market.trades.dlq")
METRICS_PORT = int(os.getenv("METRICS_PORT", "8000"))
HEALTH_PORT = int(os.getenv("HEALTH_PORT", "8080"))
MAX_STALE_SECONDS = float(os.getenv("MAX_STALE_SECONDS", "90.0"))
STALL_SECONDS = float(os.getenv("STALL_SECONDS", "120.0"))

WS_STREAMS = os.getenv(
    "WS_STREAMS",
    "btcusdt@trade/ethusdt@trade/usdttry@trade/paxgtry@trade",
)
WS_URL = f"wss://stream.binance.com:9443/stream?streams={WS_STREAMS}"
ALLOWED_SYMBOLS = {s.split("@")[0].upper() for s in WS_STREAMS.split("/")}

FLUSH_TIMEOUT = 10.0
HEALTH_CLEANUP_TIMEOUT = 3.0


MESSAGES_TOTAL = Counter(
    "market_messages_total", "Islenen mesajlar", ["status"],
)
DATA_LAG = Histogram(
    "market_data_freshness_seconds",
    "event_time ile ingest_time gecikmesi",
    buckets=(0.05, 0.1, 0.2, 0.3, 0.5, 0.75, 1.0, 2.0, 5.0, 15.0, 60.0),
)
PROCESS_LATENCY = Histogram(
    "market_process_seconds",
    "parse + validate + produce enqueue suresi",
    buckets=(0.0001, 0.0005, 0.001, 0.005, 0.01, 0.05, 0.1),
)
KAFKA_ACK_LATENCY = Histogram(
    "kafka_ack_latency_seconds",
    "produce cagrisindan delivery callback'ine kadar gecen sure",
    buckets=(0.001, 0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1.0, 2.5),
)
DLQ_TOTAL = Counter(
    "market_dlq_total", "DLQ'ya yonlendirilen mesajlar", ["reason"],
)
BUFFER_ERRORS = Counter(
    "kafka_producer_buffer_errors_total", "Producer buffer dolu hatasi",
)
DROPPED = Counter(
    "market_dropped_total", "Uretilemeyen mesajlar", ["reason"],
)
TRADE_GAPS = Counter(
    "market_trade_gaps_total", "Trade ID bosluklari", ["symbol"],
)
WS_RECONNECTS = Counter("ws_reconnect_total", "Yeniden baglanti sayisi")
WS_CONNECTED = Gauge("ws_connected", "WebSocket aktif mi (1/0)")
WS_RATE_LIMITED = Counter(
    "ws_rate_limited_total", "429/418/403/451 alinan baglanti denemeleri",
)
MARKET_LAST_EVENT = Gauge(
    "market_last_event_timestamp_seconds",
    "Sembol basina son event_time (unix sn)",
    ["symbol"],
)
FATAL = Gauge("producer_fatal", "Fatal producer hatasi olustu mu (1/0)")


def _init_metrics() -> None:
    """Counter child'lari ilk inc()'te olusur; increase() ilk artisi
    kacirmasin diye bilinen tum label degerlerini onceden olustur."""
    for status in ("enqueued", "delivered", "delivery_failed"):
        MESSAGES_TOTAL.labels(status=status)
    for reason in ("JSONDecodeError", "ValidationError",
                   "ValueError", "ParseError"):
        DLQ_TOTAL.labels(reason=reason)
    for reason in ("buffer_full", "kafka_exception", "dlq_rate_limited"):
        DROPPED.labels(reason=reason)
    for symbol in ALLOWED_SYMBOLS:
        TRADE_GAPS.labels(symbol=symbol)
    FATAL.set(0)
    WS_CONNECTED.set(0)


shutdown_event: asyncio.Event | None = None
_main_loop: asyncio.AbstractEventLoop | None = None
_fatal_flag: bool = False
_ws_connected_flag: bool = False
_last_any_event_monotonic: float = 0.0
_last_delivery_ok: float = 0.0


def _trigger_shutdown_threadsafe(reason: str) -> None:
    log.info("Kapanis tetiklendi (%s).", reason)
    if _main_loop is not None and shutdown_event is not None:
        _main_loop.call_soon_threadsafe(shutdown_event.set)


class TradeTick(BaseModel):
    symbol: str = Field(min_length=1, max_length=32)
    price: float = Field(gt=0, lt=1e12)
    quantity: float = Field(gt=0, lt=1e15)
    trade_id: int = Field(ge=0)
    event_time: int = Field(gt=0)
    ingest_time: int = Field(gt=0)


def _kafka_error_cb(err) -> None:
    global _fatal_flag
    if err.fatal():
        log.critical("Kafka FATAL error: %s", err)
        _fatal_flag = True
        FATAL.set(1)
        _trigger_shutdown_threadsafe("kafka_fatal_error")
    else:
        log.warning("Kafka uyarisi: %s", err)


def _delivery_cb(err, msg) -> None:
    global _last_delivery_ok
    if err is not None:
        MESSAGES_TOTAL.labels(status="delivery_failed").inc()
        _log_delivery_err(f"Kafka delivery hatasi: {err}")
        return
    MESSAGES_TOTAL.labels(status="delivered").inc()
    _last_delivery_ok = time.monotonic()
    latency = msg.latency()
    if latency is not None and latency >= 0:
        KAFKA_ACK_LATENCY.observe(latency)


def create_producer() -> Producer:
    return Producer({
        "bootstrap.servers": KAFKA_BROKER,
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
        "error_cb": _kafka_error_cb,
    })


async def produce_safe_async(
    producer: Producer,
    topic: str,
    value: bytes,
    key: bytes | None = None,
    headers: list[tuple[str, bytes]] | None = None,
) -> bool:
    global _fatal_flag
    for _ in range(3):
        try:
            producer.produce(
                topic, value=value, key=key, headers=headers,
                on_delivery=_delivery_cb,
            )
            return True
        except BufferError:
            BUFFER_ERRORS.inc()
            producer.poll(0)
            await asyncio.sleep(0.005)
        except KafkaException as e:
            err = e.args[0]
            log.error("Kafka produce istisnasi: %s", err)
            if hasattr(err, "fatal") and err.fatal():
                _fatal_flag = True
                FATAL.set(1)
                _trigger_shutdown_threadsafe("produce_fatal_exception")
            DROPPED.labels(reason="kafka_exception").inc()
            return False
    DROPPED.labels(reason="buffer_full").inc()
    return False


class TokenBucket:
    def __init__(self, rate_per_sec: float, capacity: int):
        self.rate = rate_per_sec
        self.capacity = capacity
        self.tokens = float(capacity)
        self.last = time.monotonic()

    def consume(self, n: int = 1) -> bool:
        now = time.monotonic()
        self.tokens = min(
            self.capacity, self.tokens + (now - self.last) * self.rate,
        )
        self.last = now
        if self.tokens >= n:
            self.tokens -= n
            return True
        return False


DLQ_BUCKET = TokenBucket(rate_per_sec=50.0, capacity=100)


async def send_to_dlq(
    producer: Producer, raw, reason: str, detail: str = "",
) -> None:
    if not DLQ_BUCKET.consume():
        DROPPED.labels(reason="dlq_rate_limited").inc()
        return
    raw_str = (
        raw.decode("utf-8", "replace") if isinstance(raw, bytes) else str(raw)
    )
    payload = orjson.dumps({
        "raw_payload": raw_str[:4096],
        "error_reason": reason,
        "error_detail": detail[:500],
        "failed_at": datetime.now(timezone.utc).isoformat(),
    })
    headers = [
        ("error_reason", reason.encode("utf-8")),
        ("source", b"binance_ws"),
    ]
    ok = await produce_safe_async(
        producer, DLQ_TOPIC, value=payload, key=None, headers=headers,
    )
    if ok:
        DLQ_TOTAL.labels(reason=reason).inc()


_last_trade_id: dict[str, int] = {}


def _parse_and_validate(raw_msg: str | bytes) -> TradeTick:
    obj = orjson.loads(raw_msg)
    data = obj.get("data")
    if not isinstance(data, dict):
        raise ValueError("missing_or_invalid_data_dict")
    symbol = data.get("s")
    if not symbol or symbol.upper() not in ALLOWED_SYMBOLS:
        raise ValueError(f"unknown_symbol:{symbol}")
    now_ms = int(time.time() * 1000)
    return TradeTick(
        symbol=symbol.upper(),
        price=float(data.get("p", 0)),
        quantity=float(data.get("q", 0)),
        trade_id=int(data.get("t", -1)),
        event_time=int(data.get("T", 0)),
        ingest_time=now_ms,
    )


def _check_gap(tick: TradeTick) -> None:
    prev = _last_trade_id.get(tick.symbol)
    if prev is not None and tick.trade_id > prev + 1:
        gap = tick.trade_id - prev - 1
        TRADE_GAPS.labels(symbol=tick.symbol).inc(gap)
        log.warning(
            "Trade gap: symbol=%s prev=%d curr=%d eksik=%d",
            tick.symbol, prev, tick.trade_id, gap,
        )
    if prev is None or tick.trade_id > prev:
        _last_trade_id[tick.symbol] = tick.trade_id


_BLOCK_DEFAULTS = {429: 60.0, 418: 120.0, 403: 300.0, 451: 300.0}
_MIN_BLOCK_WAIT = 30.0


def _extract_retry_after_seconds(exc: Exception) -> float | None:
    resp = getattr(exc, "response", None)
    status = getattr(resp, "status_code", None) or getattr(
        exc, "status_code", None,
    )
    headers = getattr(resp, "headers", None) or getattr(exc, "headers", None)
    if status not in _BLOCK_DEFAULTS:
        return None
    if headers:
        try:
            retry_after = headers.get("Retry-After") or headers.get(
                "retry-after",
            )
        except AttributeError:
            retry_after = None
        if retry_after is not None:
            try:
                return max(float(retry_after), _MIN_BLOCK_WAIT)
            except (TypeError, ValueError):
                pass
    return _BLOCK_DEFAULTS[status]


async def stream(producer: Producer) -> None:
    global _ws_connected_flag, _last_any_event_monotonic
    assert shutdown_event is not None
    backoff, max_backoff = 1.0, 60.0
    stable_threshold = 30.0

    while not shutdown_event.is_set():
        connected_at = 0.0
        try:
            log.info("WS baglaniliyor: %s", WS_URL)
            async with websockets.connect(
                WS_URL,
                open_timeout=5,
                ping_interval=20,
                ping_timeout=10,
                close_timeout=5,
                max_queue=32,
                max_size=65536,
            ) as ws:
                _ws_connected_flag = True
                WS_CONNECTED.set(1)
                connected_at = time.monotonic()
                _last_any_event_monotonic = connected_at
                log.info("WS bagli. Canli akis basladi.")

                while not shutdown_event.is_set():

                    if time.monotonic() - _last_any_event_monotonic > STALL_SECONDS:
                        log.error(
                            "Gecerli veri %.0fs'dir gelmiyor; yeniden "
                            "baglaniliyor.", STALL_SECONDS,
                        )
                        break

                    try:
                        raw_msg = await asyncio.wait_for(
                            ws.recv(), timeout=1.0,
                        )
                    except asyncio.TimeoutError:
                        producer.poll(0)
                        continue

                    with PROCESS_LATENCY.time():
                        try:
                            tick = _parse_and_validate(raw_msg)
                        except orjson.JSONDecodeError as e:
                            await send_to_dlq(
                                producer, raw_msg, "JSONDecodeError", str(e),
                            )
                            producer.poll(0)
                            continue
                        except ValidationError as e:
                            await send_to_dlq(
                                producer, raw_msg, "ValidationError", str(e),
                            )
                            producer.poll(0)
                            continue
                        except ValueError as e:
                            await send_to_dlq(
                                producer, raw_msg, "ValueError", str(e),
                            )
                            producer.poll(0)
                            continue
                        except Exception as e:
                            await send_to_dlq(
                                producer, raw_msg, "ParseError", repr(e),
                            )
                            producer.poll(0)
                            continue

                        lag = (tick.ingest_time - tick.event_time) / 1000.0
                        DATA_LAG.observe(max(0.0, lag))

                        _last_any_event_monotonic = time.monotonic()
                        MARKET_LAST_EVENT.labels(symbol=tick.symbol).set(
                            tick.event_time / 1000.0,
                        )
                        _check_gap(tick)

                        ok = await produce_safe_async(
                            producer,
                            MAIN_TOPIC,
                            value=orjson.dumps(tick.model_dump()),
                            key=tick.symbol.encode("utf-8"),
                        )
                        if ok:
                            MESSAGES_TOTAL.labels(status="enqueued").inc()

                    producer.poll(0)

        except websockets.exceptions.ConnectionClosedOK:
            log.info("WS normal kapatildi.")
        except websockets.exceptions.ConnectionClosedError as e:
            log.warning("WS koptu: %s", e)
        except Exception as e:
            retry_after = _extract_retry_after_seconds(e)
            if retry_after is not None:
                WS_RATE_LIMITED.inc()
                log.error(
                    "Binance engeli (429/418/403/451). %.1fs bekleniyor.",
                    retry_after,
                )
                try:
                    await asyncio.wait_for(
                        shutdown_event.wait(), timeout=retry_after,
                    )
                    break
                except asyncio.TimeoutError:
                    pass
                continue
            log.exception("WS beklenmeyen hata: %s", e)
        finally:
            _ws_connected_flag = False
            WS_CONNECTED.set(0)
            if connected_at and (
                time.monotonic() - connected_at
            ) > stable_threshold:
                backoff = 1.0

        if shutdown_event.is_set():
            break

        WS_RECONNECTS.inc()
        wait = min(backoff + random.uniform(0, backoff * 0.2), max_backoff)
        log.info("Yeniden baglanti %.1fs sonra (backoff=%.1fs).", wait, backoff)
        try:
            await asyncio.wait_for(shutdown_event.wait(), timeout=wait)
            break
        except asyncio.TimeoutError:
            pass
        backoff = min(backoff * 2, max_backoff)


async def start_health_server() -> web.AppRunner:
    async def health_handler(request: web.Request) -> web.Response:
        if _fatal_flag:
            return web.Response(status=503, text="fatal_kafka_error")
        if not _ws_connected_flag:
            return web.Response(status=503, text="ws_disconnected")
        now = time.monotonic()
        if _last_any_event_monotonic <= 0:
            return web.Response(status=503, text="no_data_yet")
        age = now - _last_any_event_monotonic
        if age > MAX_STALE_SECONDS:
            return web.Response(status=503, text=f"stale_stream:{age:.1f}s")
        ack_age = now - _last_delivery_ok
        if ack_age > MAX_STALE_SECONDS:
            return web.Response(status=503, text=f"kafka_no_acks:{ack_age:.1f}s")
        return web.Response(status=200, text="ok")

    app = web.Application()
    app.router.add_get("/health", health_handler)
    runner = web.AppRunner(app, access_log=None)
    await runner.setup()
    site = web.TCPSite(runner, "0.0.0.0", HEALTH_PORT)
    await site.start()
    log.info("Health sunucusu %d portunda.", HEALTH_PORT)
    return runner


async def main() -> int:
    global shutdown_event, _main_loop, _last_delivery_ok
    _main_loop = asyncio.get_running_loop()
    shutdown_event = asyncio.Event()

    for sig in (signal.SIGINT, signal.SIGTERM):
        _main_loop.add_signal_handler(sig, _trigger_shutdown_threadsafe, sig.name)

    _init_metrics()
    _last_delivery_ok = time.monotonic()

    start_http_server(METRICS_PORT)
    log.info("Prometheus metrik sunucusu %d portunda.", METRICS_PORT)
    health_runner = await start_health_server()
    producer = create_producer()
    exit_code = 0

    try:
        await stream(producer)
    except asyncio.CancelledError:
        log.info("Main cancelled (SIGTERM).")
    except Exception as e:
        log.exception("stream() beklenmedik hata: %s", e)
        exit_code = 1
    finally:
        log.info("Kafka flush (timeout=%.0fs)...", FLUSH_TIMEOUT)
        try:
            remaining = producer.flush(timeout=FLUSH_TIMEOUT)
        except Exception as e:
            log.error("producer.flush hatasi: %s", e)
            remaining = -1
        if remaining != 0:
            log.error("Flush tamamlanamadi (remaining=%d)!", remaining)
            exit_code = 1

        try:
            await asyncio.wait_for(
                health_runner.cleanup(), timeout=HEALTH_CLEANUP_TIMEOUT,
            )
        except Exception as e:
            log.warning("health_runner.cleanup hatasi: %s", e)

        if _fatal_flag:
            log.error("Fatal Kafka hatasi nedeniyle cikis 1.")
            exit_code = 1
        if exit_code == 0:
            log.info("Tum mesajlar teslim edildi. Temiz cikis.")

    return exit_code


if __name__ == "__main__":
    try:
        sys.exit(asyncio.run(main()))
    except KeyboardInterrupt:
        sys.exit(130)
