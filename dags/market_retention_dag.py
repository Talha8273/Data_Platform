"""stock_ticks tablosunda ve Airflow günlüklerinde 7 günlük saklama süresini uygular."""
import logging
from datetime import datetime, timedelta

from airflow.providers.standard.operators.bash import BashOperator
from airflow.providers.standard.operators.python import PythonOperator
from airflow.sdk import DAG

from common.database import connect, table_exists

log = logging.getLogger(__name__)

RETENTION_DAYS = 7
BATCH_SIZE = 50_000
INDEX_NAME = "ix_stock_ticks_event_time"

INVALID_INDEX_SQL = """
SELECT 1
FROM pg_index i
JOIN pg_class c ON c.oid = i.indexrelid
WHERE c.relname = %s AND NOT i.indisvalid
"""

DELETE_SQL = """
DELETE FROM stock_ticks
WHERE ctid = ANY(ARRAY(
    SELECT ctid
    FROM stock_ticks
    WHERE event_time < LEAST(now(), (SELECT max(event_time) FROM stock_ticks)) - %s * interval '1 day'
    LIMIT %s
))
"""


def ensure_index(cursor):
    cursor.execute(INVALID_INDEX_SQL, (INDEX_NAME,))
    if cursor.fetchone():
        cursor.execute(f"DROP INDEX CONCURRENTLY {INDEX_NAME}")
    cursor.execute(f"CREATE INDEX CONCURRENTLY IF NOT EXISTS {INDEX_NAME} ON stock_ticks (event_time)")


def purge_old_ticks():
    with connect(autocommit=True) as conn, conn.cursor() as cursor:
        if not table_exists(cursor, "stock_ticks"):
            return
        ensure_index(cursor)

        deleted = 0
        while True:
            cursor.execute(DELETE_SQL, (RETENTION_DAYS, BATCH_SIZE))
            deleted += cursor.rowcount
            if cursor.rowcount < BATCH_SIZE:
                break
        log.info("stock_ticks: %d eski satır silindi.", deleted)


with DAG(
    dag_id="market_retention",
    description="Saklama süresi dolan işlemleri ve günlükleri siler",
    schedule="@daily",
    start_date=datetime(2026, 1, 1),
    catchup=False,
    max_active_runs=1,
    default_args={
        "owner": "data_engineer",
        "retries": 2,
        "retry_delay": timedelta(minutes=5),
    },
) as dag:
    PythonOperator(task_id="purge_old_ticks", python_callable=purge_old_ticks)
    BashOperator(
        task_id="purge_old_airflow_logs",
        bash_command=(
            f"find /opt/airflow/logs -type f -mtime +{RETENTION_DAYS} -delete && "
            f"find /opt/airflow/logs -mindepth 1 -type d -empty -mtime +{RETENTION_DAYS} -delete"
        ),
    )
