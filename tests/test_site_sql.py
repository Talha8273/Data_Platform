"""Sitenin veri sorgularını PG_TEST_DSN ile verilen PostgreSQL üzerinde geçici tablolarla sınar."""
import ast
import math
import os
from pathlib import Path

import pytest

psycopg = pytest.importorskip("psycopg")
DSN = os.getenv("PG_TEST_DSN")
pytestmark = pytest.mark.skipif(not DSN, reason="PG_TEST_DSN tanımlı değil")

ROOT = Path(__file__).resolve().parent.parent
CREATE_SQL = next(n.value.value for n in ast.parse((ROOT / "dags" / "common" / "candles.py").read_text()).body
                  if isinstance(n, ast.Assign) and n.targets[0].id == "CREATE_SQL")


@pytest.fixture
def db():
    with psycopg.connect(DSN) as conn:
        conn.execute("CREATE TEMP TABLE stock_ticks (symbol text, trade_id bigint, price numeric, quantity numeric, "
                     "event_time timestamptz, ingest_time timestamptz, consumed_at timestamptz)")
        conn.execute(CREATE_SQL.replace("CREATE TABLE", "CREATE TEMP TABLE"))
        yield conn
        conn.rollback()


def run(db, name):
    for statement in (ROOT / "site" / "sql" / name).read_text().split(";"):
        if statement.strip():
            cursor = db.execute(statement)
    return cursor.fetchone()[0]


def candles(db, symbol, closes):
    for minute, close in closes.items():
        db.execute("INSERT INTO candles_1m VALUES (%s, '2026-01-01 00:00+00'::timestamptz + %s * interval '1 minute', "
                   "%s, %s, %s, %s, 1, 1)", (symbol, minute, close, close, close, close))


def volatility(rows):
    return sum(row[7] for row in rows) / 1e8, sum(row[8] for row in rows)


def test_empty_tables_give_valid_json(db):
    market = run(db, "ozet.sql")
    assert (market["acik"], market["semboller"], market["bosluklar"], market["islem_sayisi"]) == ([], {}, [], 0)
    assert run(db, "hiz.sql")["islem_sayisi"] == 0


def test_quiet_minutes_count_towards_volatility(db):
    candles(db, "BTCUSDT", dict.fromkeys(range(41), 100))
    candles(db, "PAXGTRY", {0: 100, 10: 101, 40: 99})
    squares, minutes = volatility(run(db, "ozet.sql")["semboller"]["PAXGTRY"])
    assert minutes == 40
    assert squares == pytest.approx(math.log(1.01) ** 2 + math.log(99 / 101) ** 2, rel=1e-4)


def test_price_jump_across_downtime_is_ignored(db):
    candles(db, "BTCUSDT", {**dict.fromkeys(range(10), 100), **dict.fromkeys(range(30, 40), 200)})
    market = run(db, "ozet.sql")
    assert volatility(market["semboller"]["BTCUSDT"]) == (0, 18)
    assert len(market["bosluklar"]) == 1


def test_speed_percentiles_and_distribution(db):
    db.execute("INSERT INTO stock_ticks SELECT 'BTCUSDT', i, 1, 1, t, t + interval '50 ms', t + i * interval '20 ms' "
               "FROM (SELECT i, '2026-01-01 00:00+00'::timestamptz + i * interval '1 second' AS t "
               "FROM generate_series(1, 100) i) s")
    speed = run(db, "hiz.sql")
    assert (speed["ortanca"]["toplam"], speed["p95"]["toplam"], speed["ortanca"]["varis"]) == (1000, 1900, 50)
    assert sum(row[2] for row in speed["dagilim"]) == speed["islem_sayisi"] == 100


def test_speed_ignores_trades_recorded_with_a_late_clock(db):
    db.execute("INSERT INTO stock_ticks SELECT 'BTCUSDT', i, 1, 1, t, t + late, t + late + interval '500 ms' "
               "FROM (SELECT i, '2026-01-01 00:00+00'::timestamptz + i * interval '1 second' AS t, "
               "CASE WHEN i > 60 THEN interval '-47 minutes' ELSE interval '100 ms' END AS late "
               "FROM generate_series(1, 100) i) s")
    speed = run(db, "hiz.sql")
    assert speed["islem_sayisi"] == 60
    assert (speed["ortanca"]["toplam"], speed["p95"]["toplam"]) == (600, 600)
