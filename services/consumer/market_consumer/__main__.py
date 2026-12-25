import logging
import signal
import sys

from prometheus_client import start_http_server

from . import config
from .metrics import init_metrics
from .runtime import log, on_signal
from .sink import SinkConsumer


def main() -> int:
    logging.basicConfig(level=config.LOG_LEVEL, format="%(asctime)s [%(levelname)s] %(name)s - %(message)s")
    signal.signal(signal.SIGTERM, on_signal)
    signal.signal(signal.SIGINT, on_signal)

    init_metrics()
    start_http_server(config.METRICS_PORT)
    log.info("Prometheus ölçümleri %d portunda.", config.METRICS_PORT)

    sink = SinkConsumer()
    failed = False
    try:
        if sink.startup():
            sink.heartbeat(force=True)
            sink.run()
            if not sink.fatal:
                log.info("Kapanış tamamlandı.")
    except Exception as e:
        failed = True
        log.exception("Consumer beklenmedik biçimde sonlandı: %s", e)
    finally:
        sink.close(failed=failed or sink.fatal)
    return 1 if failed or sink.fatal else 0


if __name__ == "__main__":
    sys.exit(main())
