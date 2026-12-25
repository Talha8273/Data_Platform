"""Bağlantı, Kafka ve sağlık kontrolünün paylaştığı durum."""
import asyncio
import logging
import time

from . import metrics

log = logging.getLogger("market.ingestor")


class State:
    def __init__(self) -> None:
        self.loop = asyncio.get_running_loop()
        self.shutdown = asyncio.Event()
        self.fatal = False
        self.connected = False
        self.last_event = 0.0
        self.last_ack = time.monotonic()

    def set_connected(self, connected: bool) -> None:
        self.connected = connected
        metrics.WS_CONNECTED.set(1 if connected else 0)

    def request_shutdown(self, reason: str) -> None:
        """Kafka'nın kendi iş parçacığından da çağrılabilir."""
        log.info("Kapanış başladı (%s).", reason)
        self.loop.call_soon_threadsafe(self.shutdown.set)

    def fail(self, reason: str) -> None:
        self.fatal = True
        metrics.FATAL.set(1)
        self.request_shutdown(reason)

    async def wait_for_shutdown(self, timeout: float) -> bool:
        try:
            await asyncio.wait_for(self.shutdown.wait(), timeout=timeout)
            return True
        except asyncio.TimeoutError:
            return False
