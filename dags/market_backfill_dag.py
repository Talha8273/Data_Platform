"""Sunucu kapalıyken oluşan mum boşluklarını Binance'in geçmiş kaydından tamamlar.

Boşluk, hiçbir sembolün mumu olmayan dakikalardır. Boşluğun iki ucundaki yarım
kalmış dakikalar da yenilenir. history_days verilirse ilk mumdan önceki günler
de indirilir.
"""
import json
import logging
import os
import time
from datetime import datetime, timedelta
from urllib.parse import urlencode
from urllib.request import urlopen

from airflow.providers.standard.operators.python import PythonOperator
from airflow.sdk import DAG, Param

from common.candles import ensure_table
from common.database import connect, table_exists

API_URL = os.getenv("BINANCE_API_URL", "https://api.binance.com")
MINUTE = 60
WINDOW_MINUTES = 1000
REQUEST_PAUSE_SECONDS = 0.2
REQUEST_TIMEOUT_SECONDS = 20

log = logging.getLogger(__name__)

GAPS_SQL = """
SELECT extract(epoch FROM previous)::bigint, extract(epoch FROM bucket)::bigint
FROM (
    SELECT bucket, lag(bucket) OVER (ORDER BY bucket) AS previous
    FROM (SELECT DISTINCT bucket FROM candles_1m) minutes
) steps
WHERE bucket - previous > interval '1 minute'
ORDER BY bucket
"""

HISTORY_SQL = """
SELECT extract(epoch FROM date_trunc('minute', now()) - %s * interval '1 day')::bigint,
       extract(epoch FROM min(bucket))::bigint
FROM candles_1m
"""

UPSERT_SQL = """
INSERT INTO candles_1m (symbol, bucket, open, high, low, close, volume, trades, source)
SELECT symbol, to_timestamp(opened), open, high, low, close, volume, trades, 'binance'
FROM json_to_recordset(%s::json) AS k(
    symbol text, opened bigint, open numeric, high numeric, low numeric, close numeric,
    volume numeric, trades integer)
ON CONFLICT (symbol, bucket) DO UPDATE SET
    open = EXCLUDED.open, high = EXCLUDED.high, low = EXCLUDED.low, close = EXCLUDED.close,
    volume = EXCLUDED.volume, trades = EXCLUDED.trades, source = EXCLUDED.source
"""


def fetch_candles(symbol, first, last):
    query = urlencode({"symbol": symbol, "interval": "1m", "limit": WINDOW_MINUTES,
                       "startTime": first * 1000, "endTime": last * 1000})
    with urlopen(f"{API_URL}/api/v3/klines?{query}", timeout=REQUEST_TIMEOUT_SECONDS) as response:
        rows = json.load(response)
    return [
        {"symbol": symbol, "opened": row[0] // 1000, "open": row[1], "high": row[2], "low": row[3],
         "close": row[4], "volume": row[5], "trades": row[8]}
        for row in rows if row[8] > 0 and first <= row[0] // 1000 <= last
    ]


def find_ranges(cursor, history_days):
    cursor.execute(GAPS_SQL)
    ranges = list(cursor.fetchall())
    if history_days:
        cursor.execute(HISTORY_SQL, (history_days,))
        first, last = cursor.fetchone()
        if last is not None and first < last:
            ranges.insert(0, (first, last))
    return ranges


def split_windows(ranges):
    for first, last in ranges:
        for start in range(first, last + 1, WINDOW_MINUTES * MINUTE):
            yield start, min(start + (WINDOW_MINUTES - 1) * MINUTE, last)


def fill_gaps(params):
    with connect() as conn, conn.cursor() as cursor:
        if not table_exists(cursor, "candles_1m"):
            return
        ensure_table(cursor)
        ranges = find_ranges(cursor, params["history_days"])
        cursor.execute("SELECT DISTINCT symbol FROM candles_1m ORDER BY 1")
        symbols = [row[0] for row in cursor.fetchall()]

    written = 0
    for first, last in split_windows(ranges):
        candles = []
        for symbol in symbols:
            candles += fetch_candles(symbol, first, last)
            time.sleep(REQUEST_PAUSE_SECONDS)
        with connect() as conn, conn.cursor() as cursor:
            cursor.execute(UPSERT_SQL, (json.dumps(candles),))
        written += len(candles)
    log.info("%d aralık için %d mum tamamlandı.", len(ranges), written)


with DAG(
    dag_id="market_backfill",
    description="Eksik mumları Binance'in geçmiş kaydından tamamlar",
    schedule=timedelta(minutes=30),
    start_date=datetime(2026, 1, 1),
    catchup=False,
    max_active_runs=1,
    params={"history_days": Param(0, type="integer", minimum=0, maximum=365)},
    default_args={
        "owner": "data_engineer",
        "retries": 1,
        "retry_delay": timedelta(minutes=10),
    },
) as dag:
    PythonOperator(task_id="fill_gaps", python_callable=fill_gaps)
