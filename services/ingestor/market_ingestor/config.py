"""Ortam değişkenlerinden okunan ayarlar."""
import os

LOG_LEVEL = os.getenv("LOG_LEVEL", "INFO").upper()

KAFKA_BROKER = os.getenv("KAFKA_BROKER", "kafka:29092")
MAIN_TOPIC = os.getenv("MAIN_TOPIC", "market.trades.live")
DLQ_TOPIC = os.getenv("DLQ_TOPIC", "market.trades.dlq")

METRICS_PORT = int(os.getenv("METRICS_PORT", "8000"))
HEALTH_PORT = int(os.getenv("HEALTH_PORT", "8080"))
MAX_STALE_SECONDS = float(os.getenv("MAX_STALE_SECONDS", "90.0"))
STALL_SECONDS = float(os.getenv("STALL_SECONDS", "120.0"))

WS_STREAMS = os.getenv("WS_STREAMS", "btcusdt@trade/ethusdt@trade/usdttry@trade/paxgtry@trade")
WS_URL = f"wss://stream.binance.com:9443/stream?streams={WS_STREAMS}"
ALLOWED_SYMBOLS = {stream.split("@")[0].upper() for stream in WS_STREAMS.split("/")}

FLUSH_TIMEOUT = 10.0
HEALTH_CLEANUP_TIMEOUT = 3.0
