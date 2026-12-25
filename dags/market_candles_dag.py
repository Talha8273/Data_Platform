"""stock_ticks tablosundaki işlemlerden 1 dakikalık OHLCV mumları üretir.

Her sembol, son mumundan 15 dakika geriden başlanarak yeniden hesaplanır. Görev
tekrar çalıştırılabilir ve kesintiler sonrasındaki boşlukları doldurur.
"""
import logging
from datetime import datetime, timedelta

from airflow.providers.standard.operators.python import PythonOperator
from airflow.sdk import DAG

from common.database import connect, table_exists

log = logging.getLogger(__name__)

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
WITH RECURSIVE symbols AS (
    (SELECT symbol FROM stock_ticks ORDER BY symbol LIMIT 1)
    UNION ALL
    SELECT (SELECT t.symbol FROM stock_ticks t WHERE t.symbol > s.symbol ORDER BY t.symbol LIMIT 1)
    FROM symbols s
    WHERE s.symbol IS NOT NULL
)
INSERT INTO candles_1m (symbol, bucket, open, high, low, close, volume, trades)
SELECT s.symbol, c.*
FROM symbols s
CROSS JOIN LATERAL (
    SELECT GREATEST(
        (SELECT max(bucket) FROM candles_1m WHERE symbol = s.symbol) - interval '15 minutes',
        date_trunc('minute', now()) - interval '6 days'
    ) AS start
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
      AND event_time < date_trunc('minute', now())
    GROUP BY 1
) c
WHERE s.symbol IS NOT NULL
ON CONFLICT (symbol, bucket) DO UPDATE SET
    open = EXCLUDED.open, high = EXCLUDED.high, low = EXCLUDED.low,
    close = EXCLUDED.close, volume = EXCLUDED.volume, trades = EXCLUDED.trades
"""


def build_candles():
    with connect() as conn, conn.cursor() as cursor:
        if not table_exists(cursor, "stock_ticks"):
            return
        cursor.execute(CREATE_SQL)
        cursor.execute(UPSERT_SQL)
        log.info("candles_1m: %d mum yazıldı.", cursor.rowcount)


with DAG(
    dag_id="market_candles_1m",
    description="İşlemlerden 1 dakikalık OHLCV mumları üretir",
    schedule=timedelta(minutes=5),
    start_date=datetime(2026, 1, 1),
    catchup=False,
    max_active_runs=1,
    default_args={
        "owner": "data_engineer",
        "retries": 2,
        "retry_delay": timedelta(minutes=1),
    },
) as dag:
    PythonOperator(task_id="build_candles_1m", python_callable=build_candles)
