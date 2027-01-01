"""Boşluk tamamlama görevini sahte Binance yanıtları ve PG_TEST_DSN ile verilen PostgreSQL üzerinde sınar."""
import importlib
import io
import json
import os
import sys
from contextlib import contextmanager
from pathlib import Path
from unittest.mock import MagicMock
from urllib.parse import parse_qs, urlsplit

import pytest

psycopg = pytest.importorskip("psycopg")
DSN = os.getenv("PG_TEST_DSN")
pytestmark = pytest.mark.skipif(not DSN, reason="PG_TEST_DSN tanımlı değil")

DAGS = Path(__file__).resolve().parent.parent / "dags"
OPERATORS = "airflow.providers.standard.operators"
STUBS = ("airflow", "airflow.sdk", "airflow.providers", "airflow.providers.standard", OPERATORS,
         f"{OPERATORS}.python", "psycopg2")
START = 1767225600


class Binance:
    def __init__(self):
        self.requests = []
        self.quiet = {}
        self.fail_after = None

    def __call__(self, url, timeout):
        query = {name: values[0] for name, values in parse_qs(urlsplit(url).query).items()}
        if self.fail_after is not None and len(self.requests) >= self.fail_after:
            raise OSError("bağlantı kesildi")
        self.requests.append(query)
        first, last = int(query["startTime"]), int(query["endTime"])
        assert (last - first) // 60000 < int(query["limit"]) == 1000
        rows = [[opened, "5", "9", "4", "7", "2.5", opened + 59999, "0",
                 0 if opened // 1000 in self.quiet.get(query["symbol"], ()) else 42, "0", "0", "0"]
                for opened in range(first, last + 1, 60000)]
        return io.BytesIO(json.dumps(rows).encode())


@pytest.fixture
def db():
    with psycopg.connect(DSN, autocommit=True) as connection:
        connection.execute("DROP SCHEMA IF EXISTS test_backfill CASCADE")
        connection.execute("CREATE SCHEMA test_backfill")
        connection.execute("SET search_path TO test_backfill")
        yield connection
        connection.execute("DROP SCHEMA test_backfill CASCADE")


@pytest.fixture
def backfill(db, monkeypatch):
    for name in STUBS:
        monkeypatch.setitem(sys.modules, name, MagicMock())
    monkeypatch.syspath_prepend(str(DAGS))
    for name in ("common", "common.candles", "common.database", "market_backfill_dag"):
        monkeypatch.delitem(sys.modules, name, raising=False)
    module = importlib.import_module("market_backfill_dag")

    @contextmanager
    def connect():
        with db.transaction():
            yield db

    module.binance = Binance()
    monkeypatch.setattr(module, "connect", connect)
    monkeypatch.setattr(module, "table_exists", lambda cursor, table: True)
    monkeypatch.setattr(module, "urlopen", module.binance)
    monkeypatch.setattr(module, "REQUEST_PAUSE_SECONDS", 0)
    with db.cursor() as cursor:
        sys.modules["common.candles"].ensure_table(cursor)
    yield module
    for name in ("common", "common.candles", "common.database", "market_backfill_dag"):
        sys.modules.pop(name, None)


def add(db, symbol, *minutes):
    for minute in minutes:
        db.execute("INSERT INTO candles_1m VALUES (%s, to_timestamp(%s), 1, 1, 1, 1, 1, 1)",
                   (symbol, START + minute * 60))


def rows(db, symbol):
    found = db.execute("SELECT (extract(epoch FROM bucket)::bigint - %s) / 60, source, trades FROM candles_1m "
                       "WHERE symbol = %s ORDER BY 1", (START, symbol)).fetchall()
    return {int(minute): (source, trades) for minute, source, trades in found}


def test_gap_is_filled_for_every_symbol_with_its_edges(db, backfill):
    add(db, "BTC", 0, 1, 10, 11)
    add(db, "PAXG", 0)
    backfill.fill_gaps({"history_days": 0})
    btc = rows(db, "BTC")
    assert sorted(btc) == list(range(12))
    assert btc[0] == btc[11] == ("live", 1)
    assert {btc[minute] for minute in range(1, 11)} == {("binance", 42)}
    assert sorted(rows(db, "PAXG")) == list(range(11))


def test_filled_table_needs_no_more_requests(db, backfill):
    add(db, "BTC", 0, 5)
    backfill.fill_gaps({"history_days": 0})
    sent = len(backfill.binance.requests)
    backfill.fill_gaps({"history_days": 0})
    assert len(backfill.binance.requests) == sent == 1


def test_minute_without_trades_is_not_written(db, backfill):
    add(db, "BTC", 0, 1, 2, 5)
    add(db, "PAXG", 0)
    backfill.binance.quiet = {"PAXG": {START + 3 * 60}}
    backfill.fill_gaps({"history_days": 0})
    assert sorted(rows(db, "PAXG")) == [0, 2, 4, 5]


def test_interrupted_run_continues_later(db, backfill):
    add(db, "BTC", 0, 2500)
    add(db, "ETH", 0)
    backfill.binance.fail_after = 3
    with pytest.raises(OSError):
        backfill.fill_gaps({"history_days": 0})
    assert sorted(rows(db, "ETH")) == list(range(1000))
    backfill.binance.fail_after = None
    backfill.fill_gaps({"history_days": 0})
    assert sorted(rows(db, "ETH")) == sorted(rows(db, "BTC")) == list(range(2501))


def test_history_before_first_candle(db, backfill):
    db.execute("INSERT INTO candles_1m VALUES ('BTC', date_trunc('minute', now()), 1, 1, 1, 1, 1, 1)")
    backfill.fill_gaps({"history_days": 2})
    assert db.execute("SELECT count(*), max(bucket) - min(bucket) = interval '2 days' FROM candles_1m "
                      "WHERE source = 'binance'").fetchone() == (2881, True)


def test_old_table_gets_source_column(db, backfill):
    db.execute("ALTER TABLE candles_1m DROP COLUMN source")
    add(db, "BTC", 0, 3)
    backfill.fill_gaps({"history_days": 0})
    assert len(rows(db, "BTC")) == 4
