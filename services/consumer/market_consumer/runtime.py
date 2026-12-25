"""Kapanış sinyali, bekleme ve sınırlı günlük yazımı."""
import logging
import signal
import time

log = logging.getLogger("market.consumer")

_last_logged: dict[str, float] = {}


def log_throttled(key: str, message: str, interval: float = 5.0, level: int = logging.ERROR) -> None:
    now = time.monotonic()
    if now - _last_logged.get(key, 0.0) >= interval:
        _last_logged[key] = now
        log.log(level, message)


class Shutdown:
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

    def sleep(self, seconds: float) -> None:
        """Kapanış başladıysa en çok 1 saniye bekler; böylece son yazma denemeleri sürer."""
        if self._flag:
            time.sleep(min(seconds, 1.0))
        else:
            self.wait(seconds)


shutdown = Shutdown()


def on_signal(signum, _frame) -> None:
    log.info("%s sinyali alındı; kapanıyor.", signal.Signals(signum).name)
    shutdown.set()
