"""Mum sorgusunu PG_TEST_DSN ile verilen PostgreSQL üzerinde geçici tablolarla sınar."""
import ast
import os
from pathlib import Path

import pytest

psycopg = pytest.importorskip("psycopg")
DSN = os.getenv("PG_TEST_DSN")
pytestmark = pytest.mark.skipif(not DSN, reason="PG_TEST_DSN tanımlı değil")

DAGS = Path(__file__).resolve().parent.parent / "dags"
SQL = {n.targets[0].id: n.value.value
       for name in ("common/candles.py", "market_candles_dag.py") for n in ast.parse((DAGS / name).read_text()).body
       if isinstance(n, ast.Assign) and n.targets[0].id.endswith("_SQL")}


@pytest.fixture
def db():
    with psycopg.connect(DSN) as conn:
        conn.execute("CREATE TEMP TABLE stock_ticks (symbol text, trade_id bigint, price numeric, "
                     "quantity numeric, event_time timestamptz)")
        conn.execute(SQL["CREATE_SQL"].replace("CREATE TABLE", "CREATE TEMP TABLE"))
        yield conn
        conn.rollback()


def ticks(db, symbol, first_min_ago, minutes, per_min=6):
    """first_min_ago dakika öncesinden başlayan her dakikaya per_min işlem ekler."""
    db.execute("INSERT INTO stock_ticks SELECT %s, m * 1000 + i, 100 + i, 1, date_trunc('minute', now()) "
               "- %s * interval '1 minute' + m * interval '1 minute' + i * interval '1 second' "
               "FROM generate_series(0, %s) m, generate_series(0, %s) i",
               (symbol, first_min_ago, minutes - 1, per_min - 1))


def candles(db, symbol):
    return db.execute("SELECT trades FROM candles_1m WHERE symbol = %s ORDER BY bucket", (symbol,)).fetchall()


def test_downtime_gap_is_filled_per_symbol(db):
    ticks(db, "BTC", 180, 180)
    ticks(db, "ETH", 180, 180)
    db.execute("INSERT INTO candles_1m VALUES ('BTC', date_trunc('minute', now()) - interval '1 minute', 1,1,1,1,1,1),"
               "('ETH', date_trunc('minute', now()) - interval '170 minutes', 1,1,1,1,1,1)")
    db.execute(SQL["UPSERT_SQL"])
    assert len(candles(db, "ETH")) == 180


def test_current_incomplete_minute_is_not_written(db):
    ticks(db, "BTC", 5, 6)
    db.execute(SQL["UPSERT_SQL"])
    assert candles(db, "BTC") == [(6,)] * 5


def test_rerun_keeps_full_candles(db):
    ticks(db, "BTC", 60, 60)
    db.execute(SQL["UPSERT_SQL"])
    db.execute(SQL["UPSERT_SQL"])
    assert candles(db, "BTC") == [(6,)] * 60


def test_half_purged_minute_does_not_overwrite_candle(db):
    db.execute("INSERT INTO candles_1m SELECT 'OLD', date_trunc('minute', now()) - interval '7 days', 1,1,1,1,60,60")
    ticks(db, "OLD", 7 * 1440, 1, per_min=2)
    db.execute(SQL["UPSERT_SQL"])
    assert candles(db, "OLD") == [(60,)]


def test_minutes_filled_from_history_are_kept(db):
    ticks(db, "BTC", 10, 10)
    db.execute("INSERT INTO candles_1m VALUES ('BTC', date_trunc('minute', now()) - interval '5 minutes', "
               "1, 1, 1, 1, 1, 42, 'binance')")
    db.execute(SQL["UPSERT_SQL"])
    assert candles(db, "BTC") == [(6,)] * 5 + [(42,)] + [(6,)] * 4
