"""Airflow görevlerinin ortak PostgreSQL erişimi."""
import logging
import os
from contextlib import contextmanager
from pathlib import Path

import psycopg2

log = logging.getLogger(__name__)


@contextmanager
def connect(autocommit=False):
    password_file = os.getenv("DB_PASSWORD_FILE", "/run/secrets/market_db_password")
    conn = psycopg2.connect(
        host=os.getenv("DB_HOST", "postgres"),
        dbname=os.getenv("DB_NAME", "postgres"),
        user=os.getenv("DB_USER", "market_app"),
        password=Path(password_file).read_text().strip(),
        connect_timeout=10,
    )
    conn.autocommit = autocommit
    try:
        yield conn
        if not autocommit:
            conn.commit()
    finally:
        conn.close()


def table_exists(cursor, table):
    cursor.execute("SELECT to_regclass(%s)", (f"public.{table}",))
    exists = cursor.fetchone()[0] is not None
    if not exists:
        log.warning("%s tablosu henüz oluşturulmamış; görev atlanıyor.", table)
    return exists
