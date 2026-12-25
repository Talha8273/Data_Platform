"""Prometheus ölçümleri. Adlar alarm kurallarında ve Grafana panosunda kullanılır."""
from prometheus_client import Counter, Gauge, Histogram

from .config import ALLOWED_SYMBOLS

MESSAGES = Counter("market_messages_total", "İşlenen mesajlar", ["status"])
DATA_LAG = Histogram(
    "market_data_freshness_seconds", "İşlemin Binance'te gerçekleşmesinden alınmasına kadar geçen süre",
    buckets=(0.05, 0.1, 0.2, 0.3, 0.5, 0.75, 1.0, 2.0, 5.0, 15.0, 60.0),
)
PROCESS_LATENCY = Histogram(
    "market_process_seconds", "Bir mesajın doğrulanıp Kafka kuyruğuna eklenme süresi",
    buckets=(0.0001, 0.0005, 0.001, 0.005, 0.01, 0.05, 0.1),
)
KAFKA_ACK_LATENCY = Histogram(
    "kafka_ack_latency_seconds", "Kafka'nın mesajı onaylama süresi",
    buckets=(0.001, 0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1.0, 2.5),
)
DLQ_TOTAL = Counter("market_dlq_total", "DLQ'ya yönlendirilen mesajlar", ["reason"])
BUFFER_ERRORS = Counter("kafka_producer_buffer_errors_total", "Kafka kuyruğunun dolduğu denemeler")
DROPPED = Counter("market_dropped_total", "Kafka'ya yazılamayan mesajlar", ["reason"])
TRADE_GAPS = Counter("market_trade_gaps_total", "Atlanan işlem numaraları", ["symbol"])
WS_RECONNECTS = Counter("ws_reconnect_total", "Yeniden bağlanma sayısı")
WS_CONNECTED = Gauge("ws_connected", "Binance bağlantısı açık mı (1/0)")
WS_RATE_LIMITED = Counter("ws_rate_limited_total", "Binance'in reddettiği bağlantı denemeleri (429/418/403/451)")
LAST_EVENT = Gauge("market_last_event_timestamp_seconds", "Sembolün son işlem zamanı", ["symbol"])
FATAL = Gauge("producer_fatal", "Onarılamaz Kafka hatası oluştu mu (1/0)")


def init_metrics() -> None:
    """Etiketleri sıfır değerle oluşturur; increase() ilk artışı ancak böyle görür."""
    for status in ("enqueued", "delivered", "delivery_failed"):
        MESSAGES.labels(status=status)
    for reason in ("JSONDecodeError", "ValidationError", "ValueError", "ParseError"):
        DLQ_TOTAL.labels(reason=reason)
    for reason in ("buffer_full", "kafka_exception", "delivery_failed", "dlq_rate_limited"):
        DROPPED.labels(reason=reason)
    for symbol in ALLOWED_SYMBOLS:
        TRADE_GAPS.labels(symbol=symbol)
    FATAL.set(0)
    WS_CONNECTED.set(0)
