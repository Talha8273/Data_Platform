import asyncio
import logging
import signal
import sys

from prometheus_client import start_http_server

from . import config
from .health import start_health_server
from .metrics import init_metrics
from .publisher import Publisher
from .state import State, log
from .stream import TradeStream


async def run() -> int:
    state = State()
    for sig in (signal.SIGINT, signal.SIGTERM):
        state.loop.add_signal_handler(sig, state.request_shutdown, sig.name)

    init_metrics()
    start_http_server(config.METRICS_PORT)
    log.info("Prometheus ölçümleri %d portunda.", config.METRICS_PORT)
    health_runner = await start_health_server(state)
    publisher = Publisher(state)
    exit_code = 0

    try:
        await TradeStream(state, publisher).run()
    except Exception as e:
        log.exception("Veri akışı beklenmedik biçimde sonlandı: %s", e)
        exit_code = 1
    finally:
        try:
            remaining = publisher.flush()
        except Exception as e:
            log.error("Kafka kuyruğu boşaltılamadı: %s", e)
            remaining = -1
        if remaining != 0:
            log.error("Kafka'ya teslim edilemeyen mesaj kaldı (kalan=%d).", remaining)
            exit_code = 1
        try:
            await asyncio.wait_for(health_runner.cleanup(), timeout=config.HEALTH_CLEANUP_TIMEOUT)
        except Exception as e:
            log.warning("Sağlık sunucusu kapatılamadı: %s", e)

    if state.fatal:
        log.error("Onarılamaz Kafka hatası nedeniyle çıkılıyor.")
        return 1
    if exit_code == 0:
        log.info("Tüm mesajlar teslim edildi; kapanış tamamlandı.")
    return exit_code


def main() -> int:
    logging.basicConfig(level=config.LOG_LEVEL, format="%(asctime)s [%(levelname)s] %(name)s - %(message)s")
    return asyncio.run(run())


if __name__ == "__main__":
    sys.exit(main())
