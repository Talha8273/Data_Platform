"""Binance WebSocket bağlantısı ve yeniden bağlanma."""
import asyncio
import random
import time

import orjson
import websockets
from pydantic import ValidationError

from . import config, metrics
from .publisher import Publisher
from .state import State, log
from .ticks import GapDetector, parse_tick

INITIAL_BACKOFF = 1.0
MAX_BACKOFF = 60.0
STABLE_SECONDS = 30.0
BLOCK_WAITS = {429: 60.0, 418: 120.0, 403: 300.0, 451: 300.0}
MIN_BLOCK_WAIT = 30.0


def block_wait_seconds(error: Exception) -> float | None:
    """Binance bağlantıyı engellediyse beklenecek süreyi, engellemediyse None döndürür."""
    response = getattr(error, "response", None)
    status = getattr(response, "status_code", None) or getattr(error, "status_code", None)
    if status not in BLOCK_WAITS:
        return None
    headers = getattr(response, "headers", None) or getattr(error, "headers", None) or {}
    try:
        return max(float(headers.get("Retry-After") or headers.get("retry-after")), MIN_BLOCK_WAIT)
    except (AttributeError, TypeError, ValueError):
        return BLOCK_WAITS[status]


class TradeStream:
    def __init__(self, state: State, publisher: Publisher) -> None:
        self._state = state
        self._publisher = publisher
        self._gaps = GapDetector()

    async def _handle(self, raw: str | bytes) -> None:
        try:
            tick = parse_tick(raw)
        except Exception as e:
            await self._reject(raw, e)
            return

        metrics.DATA_LAG.observe(max(0.0, (tick.ingest_time - tick.event_time) / 1000.0))
        metrics.LAST_EVENT.labels(symbol=tick.symbol).set(tick.event_time / 1000.0)
        self._state.last_event = time.monotonic()

        missing = self._gaps.missing_before(tick)
        if missing:
            metrics.TRADE_GAPS.labels(symbol=tick.symbol).inc(missing)
            log.warning("%s: %d numaralı işlemden önce %d işlem eksik.", tick.symbol, tick.trade_id, missing)
        await self._publisher.send(tick)

    async def _reject(self, raw: str | bytes, error: Exception) -> None:
        for kind in (orjson.JSONDecodeError, ValidationError, ValueError):
            if isinstance(error, kind):
                await self._publisher.send_to_dlq(raw, kind.__name__, str(error))
                return
        await self._publisher.send_to_dlq(raw, "ParseError", repr(error))

    async def _receive(self, connection) -> None:
        while not self._state.shutdown.is_set():
            if time.monotonic() - self._state.last_event > config.STALL_SECONDS:
                log.error("%.0f saniyedir geçerli veri gelmiyor; yeniden bağlanılıyor.", config.STALL_SECONDS)
                return
            try:
                raw = await asyncio.wait_for(connection.recv(), timeout=1.0)
            except asyncio.TimeoutError:
                self._publisher.poll()
                continue
            with metrics.PROCESS_LATENCY.time():
                await self._handle(raw)
            self._publisher.poll()

    async def _connect_once(self) -> tuple[bool, float | None]:
        """Bağlantı kopana kadar okur; bağlantının kararlı olup olmadığını ve engel süresini döndürür."""
        connected_at = None
        block_wait = None
        try:
            log.info("Bağlanılıyor: %s", config.WS_URL)
            async with websockets.connect(
                config.WS_URL,
                open_timeout=5,
                ping_interval=20,
                ping_timeout=10,
                close_timeout=5,
                max_queue=32,
                max_size=65536,
            ) as connection:
                connected_at = self._state.last_event = time.monotonic()
                self._state.set_connected(True)
                log.info("Binance'e bağlanıldı; veri akışı başladı.")
                await self._receive(connection)
        except websockets.exceptions.ConnectionClosedOK:
            log.info("Binance bağlantısı kapandı.")
        except websockets.exceptions.ConnectionClosedError as e:
            log.warning("Binance bağlantısı koptu: %s", e)
        except Exception as e:
            block_wait = block_wait_seconds(e)
            if block_wait is None:
                log.exception("Beklenmeyen bağlantı hatası: %s", e)
        finally:
            self._state.set_connected(False)
        stable = connected_at is not None and time.monotonic() - connected_at > STABLE_SECONDS
        return stable, block_wait

    async def run(self) -> None:
        backoff = INITIAL_BACKOFF
        while not self._state.shutdown.is_set():
            stable, block_wait = await self._connect_once()
            if stable:
                backoff = INITIAL_BACKOFF

            if block_wait is not None:
                metrics.WS_RATE_LIMITED.inc()
                log.error("Binance bağlantıyı reddetti; %.0f saniye bekleniyor.", block_wait)
                await self._state.wait_for_shutdown(block_wait)
                continue
            if self._state.shutdown.is_set():
                return

            metrics.WS_RECONNECTS.inc()
            wait = min(backoff + random.uniform(0, backoff * 0.2), MAX_BACKOFF)
            log.info("%.1f saniye sonra yeniden bağlanılacak.", wait)
            await self._state.wait_for_shutdown(wait)
            backoff = min(backoff * 2, MAX_BACKOFF)
