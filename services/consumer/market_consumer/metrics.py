"""Prometheus ölçümleri. Adlar alarm kurallarında ve Grafana panosunda kullanılır."""
from prometheus_client import Counter, Gauge, Histogram

MESSAGES = Counter("consumer_messages_total", "Tüketilen mesajlar", ["status"])
BATCHES = Counter("consumer_batches_total", "Yazılan ve onaylanan toplu kayıtlar")
BATCH_SIZE = Histogram(
    "consumer_batch_size", "Toplu kayıt başına mesaj sayısı",
    buckets=(1, 10, 50, 100, 250, 500, 1000, 2000),
)
PG_INSERT_SECONDS = Histogram(
    "consumer_pg_insert_seconds", "PostgreSQL toplu kayıt süresi",
    buckets=(0.001, 0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1, 2.5, 8),
)
REDIS_WRITE_SECONDS = Histogram(
    "consumer_redis_write_seconds", "Redis yazma süresi",
    buckets=(0.0005, 0.001, 0.005, 0.01, 0.025, 0.05, 0.1, 0.5, 2, 5),
)
COMMIT_SECONDS = Histogram(
    "consumer_commit_seconds", "Kafka onay süresi",
    buckets=(0.001, 0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1, 5),
)
E2E_LATENCY = Histogram(
    "consumer_e2e_latency_seconds", "Ingestor'dan kaydın onaylanmasına kadar geçen süre",
    buckets=(0.05, 0.1, 0.25, 0.5, 1, 2, 5, 10, 30, 60, 300),
)
ROWS_INSERTED = Counter("consumer_rows_inserted_total", "PostgreSQL'e yazılan satırlar")
ROWS_DUPLICATE = Counter("consumer_rows_duplicate_total", "Daha önce kaydedildiği için atlanan satırlar")
FLUSH_RETRIES = Counter("consumer_flush_retries_total", "Yazma denemesi tekrarları", ["stage"])
COMMIT_FAILURES = Counter("consumer_commit_failures_total", "Başarısız Kafka onayları")
BISECT_STEPS = Counter("consumer_bisect_steps_total", "Hatalı satırı ayıklamak için yapılan bölmeler")
DLQ_TOTAL = Counter("consumer_dlq_total", "DLQ'ya teslim edilen mesajlar", ["reason"])
DROPPED = Counter("consumer_dropped_total", "DLQ'ya da yazılamayan mesajlar", ["reason"])
LAG = Gauge("consumer_lag_messages", "Bölüm başına bekleyen mesaj sayısı", ["partition"])
LAST_COMMIT = Gauge("consumer_last_commit_timestamp_seconds", "Son başarılı onayın zamanı")

DLQ_REASONS = ("JSONDecodeError", "ValidationError", "ParseError", "DBRejected", "unknown")


def init_metrics() -> None:
    """Etiketleri sıfır değerle oluşturur; increase() ilk artışı ancak böyle görür."""
    for status in ("valid", "invalid", "consume_error"):
        MESSAGES.labels(status=status)
    for stage in ("pg", "redis"):
        FLUSH_RETRIES.labels(stage=stage)
    for reason in DLQ_REASONS:
        DLQ_TOTAL.labels(reason=reason)
    for reason in ("dlq_buffer_full", "dlq_delivery_failed", "dlq_error"):
        DROPPED.labels(reason=reason)
