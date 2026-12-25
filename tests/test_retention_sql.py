"""Saklama görevini PG_TEST_DSN ile verilen PostgreSQL üzerinde ayrı bir şemada sınar."""
import importlib.util
import os
import sys
from contextlib import contextmanager
from pathlib import Path
from unittest.mock import MagicMock

import pytest

psycopg = pytest.importorskip("psycopg")
DSN = os.getenv("PG_TEST_DSN")
pytestmark = pytest.mark.skipif(not DSN, reason="PG_TEST_DSN tanımlı değil")

DAG = Path(__file__).resolve().parent.parent / "dags" / "market_retention_dag.py"
OPERATORS = "airflow.providers.standard.operators"
MODULES = ("airflow", "airflow.sdk", "airflow.providers", "airflow.providers.standard", OPERATORS,
           f"{OPERATORS}.bash", f"{OPERATORS}.python", "common", "common.database")


@pytest.fixture
def db():
    with psycopg.connect(DSN, autocommit=True) as connection:
        connection.execute("DROP SCHEMA IF EXISTS test_retention CASCADE")
        connection.execute("CREATE SCHEMA test_retention")
        connection.execute("SET search_path TO test_retention")
        connection.execute("CREATE TABLE stock_ticks (trade_id bigint, event_time timestamptz)")
        yield connection
        connection.execute("DROP SCHEMA test_retention CASCADE")


@pytest.fixture
def retention(db, monkeypatch):
    for name in MODULES:
        monkeypatch.setitem(sys.modules, name, MagicMock())
    spec = importlib.util.spec_from_file_location("market_retention_dag", DAG)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)

    @contextmanager
    def connect(autocommit):
        assert autocommit
        yield db

    monkeypatch.setattr(module, "connect", connect)
    monkeypatch.setattr(module, "BATCH_SIZE", 10)
    return module


def add_ticks(db, days_ago, count=1):
    db.execute("INSERT INTO stock_ticks SELECT %s, now() - %s * interval '1 day' FROM generate_series(1, %s)",
               (days_ago, days_ago, count))


def remaining(db):
    return db.execute("SELECT trade_id, count(*) FROM stock_ticks GROUP BY 1 ORDER BY 1").fetchall()


def test_old_ticks_are_deleted_in_batches(db, retention):
    add_ticks(db, 0)
    add_ticks(db, 6, 5)
    add_ticks(db, 8, 35)
    retention.purge_old_ticks()
    assert remaining(db) == [(0, 1), (6, 5)]


def test_limit_follows_last_trade_when_clock_is_ahead(db, retention):
    for days_ago in (10, 16, 18):
        add_ticks(db, days_ago)
    retention.purge_old_ticks()
    assert remaining(db) == [(10, 1), (16, 1)]


def test_invalid_index_is_rebuilt(db, retention):
    add_ticks(db, 0)
    retention.purge_old_ticks()
    state = "SELECT indexrelid, indisvalid FROM pg_index WHERE indexrelid = to_regclass('ix_stock_ticks_event_time')"
    broken = db.execute(state).fetchone()[0]
    db.execute("UPDATE pg_index SET indisvalid = false WHERE indexrelid = %s", (broken,))
    retention.purge_old_ticks()
    rebuilt, valid = db.execute(state).fetchone()
    assert valid and rebuilt != broken
