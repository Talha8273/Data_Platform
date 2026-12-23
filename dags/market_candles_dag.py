"""stock_ticks -> candles_1m: ham islemlerden 1 dakikalik OHLCV mumlari uretir.

Her 5 dakikada, her sembolu son mumundan 15 dakika geriden baslayarak yeniden hesaplar
(UPSERT). Tekrar calismak mumlari bozmaz; kesinti sonrasi bosluklar kendiliginden dolar.
"""
import logging
import os
from datetime import datetime, timedelta

import psycopg2
from airflow import DAG
from airflow.operators.python import PythonOperator

DB_HOST = os.getenv("DB_HOST", "postgres")
DB_NAME = os.getenv("DB_NAME", "postgres")
DB_USER = os.getenv("DB_USER", "market_app")
SECRET_FILE = os.getenv("DB_PASSWORD_FILE", "/run/secrets/market_db_password")

CREATE_SQL = """
CREATE TABLE IF NOT EXISTS candles_1m (
    symbol TEXT NOT NULL,
    bucket TIMESTAMPTZ NOT NULL,
    open NUMERIC NOT NULL,
    high NUMERIC NOT NULL,
    low NUMERIC NOT NULL,
    close NUMERIC NOT NULL,
    volume NUMERIC NOT NULL,
    trades INTEGER NOT NULL,
    PRIMARY KEY (symbol, bucket)
)
"""

UPSERT_SQL = """
WITH RECURSIVE symbols AS (  -- indeksle atlayarak: tum tabloyu taramadan sembol listesi
    (SELECT symbol FROM stock_ticks ORDER BY symbol LIMIT 1)
    UNION ALL
    SELECT (SELECT t.symbol FROM stock_ticks t WHERE t.symbol > s.symbol ORDER BY t.symbol LIMIT 1)
    FROM symbols s WHERE s.symbol IS NOT NULL
)
INSERT INTO candles_1m (symbol, bucket, open, high, low, close, volume, trades)
SELECT s.symbol, c.*
FROM symbols s
CROSS JOIN LATERAL (
    -- Sembolun son mumundan 15 dk geriden basla: Airflow kapali kaldiysa bosluk da dolar.
    -- En fazla 6 gun: 7 gunluk silme sinirindaki yarim dakikalar tam mumu ezmesin.
    SELECT GREATEST((SELECT max(bucket) FROM candles_1m WHERE symbol = s.symbol) - interval '15 minutes',
                    date_trunc('minute', now()) - interval '6 days') AS start
) w
CROSS JOIN LATERAL (
    SELECT date_trunc('minute', event_time) AS bucket,
           (array_agg(price ORDER BY event_time, trade_id))[1],
           max(price),
           min(price),
           (array_agg(price ORDER BY event_time DESC, trade_id DESC))[1],
           sum(quantity),
           count(*)
    FROM stock_ticks
    WHERE symbol = s.symbol
      AND event_time >= w.start
      AND event_time < date_trunc('minute', now())  -- icinde bulunulan yarim dakika yazilmaz
    GROUP BY 1
) c
ON CONFLICT (symbol, bucket) DO UPDATE SET
    open = EXCLUDED.open, high = EXCLUDED.high, low = EXCLUDED.low,
    close = EXCLUDED.close, volume = EXCLUDED.volume, trades = EXCLUDED.trades
"""


def build_candles():
    with open(SECRET_FILE) as f:
        password = f.read().strip()
    conn = psycopg2.connect(host=DB_HOST, dbname=DB_NAME, user=DB_USER,
                            password=password, connect_timeout=10)
    try:
        with conn, conn.cursor() as cur:
            cur.execute("SELECT to_regclass('public.stock_ticks')")
            if cur.fetchone()[0] is None:
                logging.warning("stock_ticks henuz yok (consumer calismadi?); atlaniyor.")
                return
            cur.execute(CREATE_SQL)
            cur.execute(UPSERT_SQL)
            logging.info("candles_1m: %d mum yazildi/guncellendi.", cur.rowcount)
    finally:
        conn.close()


with DAG(
    "market_candles_1m",
    default_args={"owner": "data_engineer", "retries": 2,
                  "retry_delay": timedelta(minutes=1)},
    description="stock_ticks tablosundan 1 dakikalik OHLCV mumlari",
    start_date=datetime(2026, 1, 1),
    schedule_interval=timedelta(minutes=5),
    catchup=False,
    max_active_runs=1,
) as dag:
    PythonOperator(task_id="build_candles_1m", python_callable=build_candles)
