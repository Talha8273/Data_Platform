"""Ortam değişkenlerinden okunan ayarlar."""
import os
from pathlib import Path

from psycopg.conninfo import make_conninfo

LOG_LEVEL = os.getenv("LOG_LEVEL", "INFO").upper()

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
AUTO_CREATE_SCHEMA = os.getenv("AUTO_CREATE_SCHEMA", "true").lower() in ("1", "true", "yes")
STATEMENT_TIMEOUT_MS = int(os.getenv("STATEMENT_TIMEOUT_MS", "8000"))

REDIS_URL = os.getenv("REDIS_URL", "redis://redis:6379/0")
REDIS_PRICES_KEY = os.getenv("REDIS_PRICES_KEY", "market:latest:prices")
REDIS_EVENT_TIME_KEY = os.getenv("REDIS_EVENT_TIME_KEY", "market:latest:event_time_ms")

METRICS_PORT = int(os.getenv("METRICS_PORT", "8001"))
HEALTH_FILE = os.getenv("HEALTH_FILE", "/tmp/consumer.alive")

CONNECTION_OPTIONS = {
    "connect_timeout": 5,
    "application_name": "dp-consumer",
    "options": f"-c statement_timeout={STATEMENT_TIMEOUT_MS} -c idle_in_transaction_session_timeout=30000",
    "keepalives": 1,
    "keepalives_idle": 30,
    "keepalives_interval": 10,
    "keepalives_count": 3,
    "tcp_user_timeout": 15000,
}


def read_password(name: str) -> str | None:
    path = os.getenv(f"{name}_FILE")
    if path:
        return Path(path).read_text().strip()
    return os.getenv(name) or None


def postgres_conninfo() -> str:
    dsn = os.getenv("POSTGRES_DSN")
    if dsn:
        return make_conninfo(dsn, **CONNECTION_OPTIONS)
    return make_conninfo(
        host=os.getenv("POSTGRES_HOST", "postgres"),
        port=int(os.getenv("POSTGRES_PORT", "5432")),
        dbname=os.getenv("POSTGRES_DB", "market"),
        user=os.getenv("POSTGRES_USER", "postgres"),
        password=read_password("POSTGRES_PASSWORD"),
        **CONNECTION_OPTIONS,
    )
