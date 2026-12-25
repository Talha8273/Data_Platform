"""PostgreSQL yazımını PG_TEST_DSN ile verilen sunucuda ayrı bir şemada sınar."""
import os
from datetime import datetime, timezone
from decimal import Decimal

import psycopg
import pytest
from market_consumer import config
from market_consumer.storage import PostgresStore
from market_consumer.ticks import Tick

DSN = os.getenv("PG_TEST_DSN")
pytestmark = pytest.mark.skipif(not DSN, reason="PG_TEST_DSN tanımlı değil")
SCHEMA = "test_storage"


def tick(trade_id, price="10.5"):
    moment = datetime(2026, 1, 1, tzinfo=timezone.utc)
    return Tick("BTCUSDT", trade_id, Decimal(price), Decimal("0.00001"), moment, moment, 0, 0)


@pytest.fixture
def db():
    with psycopg.connect(DSN, autocommit=True) as connection:
        connection.execute(f"DROP SCHEMA IF EXISTS {SCHEMA} CASCADE")
        connection.execute(f"CREATE SCHEMA {SCHEMA}")
        yield connection
        connection.execute(f"DROP SCHEMA {SCHEMA} CASCADE")


@pytest.fixture
def store(db, monkeypatch):
    monkeypatch.setenv("POSTGRES_DSN", DSN)
    monkeypatch.setattr(config, "PG_SCHEMA", SCHEMA)
    rejected = []
    store = PostgresStore(on_reject=lambda row, _error: rejected.append(row.trade_id))
    store.rejected = rejected
    store.prepare()
    yield store
    store.close()


def saved(db):
    return db.execute(f"SELECT trade_id, price FROM {SCHEMA}.stock_ticks ORDER BY trade_id").fetchall()


def test_repeated_trades_are_stored_once(db, store):
    store.write([tick(1), tick(2)])
    store.write([tick(2), tick(3)])
    assert saved(db) == [(1, Decimal("10.5")), (2, Decimal("10.5")), (3, Decimal("10.5"))]


def test_row_refused_by_database_is_isolated(db, store):
    db.execute(f"ALTER TABLE {SCHEMA}.stock_ticks ADD CHECK (price < 100)")
    accepted = store.write([tick(1), tick(2, "500"), tick(3), tick(4)])
    assert [row.trade_id for row in accepted] == [1, 3, 4]
    assert [trade_id for trade_id, _price in saved(db)] == [1, 3, 4]
    assert store.rejected == [2]
