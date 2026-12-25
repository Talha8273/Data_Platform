"""Docker sağlık kontrolünün okuduğu /health adresi."""
import time

from aiohttp import web

from . import config
from .state import State, log


def health_problem(state: State) -> str | None:
    if state.fatal:
        return "fatal_kafka_error"
    if not state.connected:
        return "ws_disconnected"
    now = time.monotonic()
    event_age = now - state.last_event
    if event_age > config.MAX_STALE_SECONDS:
        return f"stale_stream:{event_age:.1f}s"
    ack_age = now - state.last_ack
    if ack_age > config.MAX_STALE_SECONDS:
        return f"kafka_no_acks:{ack_age:.1f}s"
    return None


async def start_health_server(state: State) -> web.AppRunner:
    async def handler(_request: web.Request) -> web.Response:
        problem = health_problem(state)
        return web.Response(status=503 if problem else 200, text=problem or "ok")

    app = web.Application()
    app.router.add_get("/health", handler)
    runner = web.AppRunner(app, access_log=None)
    await runner.setup()
    await web.TCPSite(runner, "0.0.0.0", config.HEALTH_PORT).start()
    log.info("Sağlık kontrolü %d portunda.", config.HEALTH_PORT)
    return runner
