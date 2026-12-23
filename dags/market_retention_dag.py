"""stock_ticks icin 7 gunluk saklama: gunde bir kez eski ham islemleri siler.

candles_1m tablosuna dokunmaz; uzun vadeli veri mumlarda kalir.
"""
import logging
import os
from datetime import datetime, timedelta

import psycopg2
from airflow import DAG
from airflow.operators.bash import BashOperator
from airflow.operators.python import PythonOperator

DB_HOST = os.getenv("DB_HOST", "postgres")
DB_NAME = os.getenv("DB_NAME", "postgres")
DB_USER = os.getenv("DB_USER", "market_app")
SECRET_FILE = os.getenv("DB_PASSWORD_FILE", "/run/secrets/market_db_password")
RETENTION = "7 days"
BATCH = 50_000
DELETE_SQL = f"""
DELETE FROM stock_ticks WHERE ctid = ANY(ARRAY(
    SELECT ctid FROM stock_ticks
    -- LEAST: sunucu saati yanlislikla ileri giderse canli veri silinmesin
    WHERE event_time < LEAST(now(), (SELECT max(event_time) FROM stock_ticks)) - interval '{RETENTION}'
    LIMIT {BATCH}))
"""

# CONCURRENTLY: dolu tabloda yazmalari kilitlemez (consumer durmaz).
INDEX_SQL = "CREATE INDEX CONCURRENTLY IF NOT EXISTS ix_stock_ticks_event_time ON stock_ticks (event_time)"
# Yarim kalmis CONCURRENTLY denemesi gecersiz indeks birakir; IF NOT EXISTS onu atlar, o yuzden sil.
INVALID_SQL = """
SELECT 1 FROM pg_index i JOIN pg_class c ON c.oid = i.indexrelid
WHERE c.relname = 'ix_stock_ticks_event_time' AND NOT i.indisvalid
"""


def purge_old_ticks():
    with open(SECRET_FILE) as f:
        password = f.read().strip()
    conn = psycopg2.connect(host=DB_HOST, dbname=DB_NAME, user=DB_USER,
                            password=password, connect_timeout=10)
    conn.autocommit = True  # CREATE INDEX CONCURRENTLY transaction icinde calismaz
    try:
        with conn.cursor() as cur:
            cur.execute("SELECT to_regclass('public.stock_ticks')")
            if cur.fetchone()[0] is None:
                logging.warning("stock_ticks henuz yok (consumer calismadi?); atlaniyor.")
                return
            cur.execute(INVALID_SQL)
            if cur.fetchone():
                cur.execute("DROP INDEX CONCURRENTLY ix_stock_ticks_event_time")
            cur.execute(INDEX_SQL)
            # Gunde ~4 milyon satir: kucuk partiler halinde, her parti ayri transaction (autocommit).
            total = 0
            while True:
                cur.execute(DELETE_SQL)
                total += cur.rowcount
                if cur.rowcount < BATCH:
                    break
            logging.info("stock_ticks: %d eski satir silindi.", total)
    finally:
        conn.close()


with DAG(
    "market_retention",
    default_args={"owner": "data_engineer", "retries": 2,
                  "retry_delay": timedelta(minutes=5)},
    description=f"stock_ticks: {RETENTION} oncesi ham islemleri siler",
    start_date=datetime(2026, 1, 1),
    schedule_interval="@daily",
    catchup=False,
    max_active_runs=1,
) as dag:
    PythonOperator(task_id="purge_old_ticks", python_callable=purge_old_ticks)
    BashOperator(task_id="purge_old_airflow_logs",
                 bash_command="find /opt/airflow/logs -type f -mtime +7 -delete && "
                              "find /opt/airflow/logs -mindepth 1 -type d -empty -mtime +7 -delete")
