"""PostgreSQL ve Redis yazımı."""
import time
from collections.abc import Callable

import psycopg
import redis
from psycopg import sql

from . import config, metrics
from .ticks import Tick, format_price


class PostgresStore:
    def __init__(self, on_reject: Callable[[Tick, Exception], None]) -> None:
        self._on_reject = on_reject
        self._conninfo = config.postgres_conninfo()
        self._connection: psycopg.Connection | None = None
        self._table = sql.Identifier(config.PG_SCHEMA, config.PG_TABLE)
        self._insert_sql = sql.SQL(
            "INSERT INTO {table} (symbol, trade_id, price, quantity, event_time, ingest_time) "
            "SELECT * FROM unnest(%s::text[], %s::bigint[], %s::numeric[], "
            "%s::numeric[], %s::timestamptz[], %s::timestamptz[]) "
            "ON CONFLICT (symbol, trade_id) DO NOTHING"
        ).format(table=self._table)

    def _connect(self) -> psycopg.Connection:
        if self._connection is None or self._connection.closed:
            self._connection = psycopg.connect(self._conninfo, autocommit=True)
        return self._connection

    def prepare(self) -> None:
        connection = self._connect()
        if not config.AUTO_CREATE_SCHEMA:
            return
        with connection.transaction():
            connection.execute(sql.SQL(
                "CREATE TABLE IF NOT EXISTS {table} ("
                "symbol TEXT NOT NULL, "
                "trade_id BIGINT NOT NULL, "
                "price NUMERIC NOT NULL, "
                "quantity NUMERIC NOT NULL, "
                "event_time TIMESTAMPTZ NOT NULL, "
                "ingest_time TIMESTAMPTZ NOT NULL, "
                "consumed_at TIMESTAMPTZ NOT NULL DEFAULT now())"
            ).format(table=self._table))
            connection.execute(sql.SQL(
                "CREATE UNIQUE INDEX IF NOT EXISTS {index} ON {table} (symbol, trade_id)"
            ).format(index=sql.Identifier(f"ux_{config.PG_TABLE}_symbol_trade_id"), table=self._table))
            connection.execute(sql.SQL(
                "CREATE INDEX IF NOT EXISTS {index} ON {table} (symbol, event_time DESC)"
            ).format(index=sql.Identifier(f"ix_{config.PG_TABLE}_symbol_event_time"), table=self._table))

    def _insert(self, connection: psycopg.Connection, rows: list[Tick]) -> int:
        columns = (
            [tick.symbol for tick in rows],
            [tick.trade_id for tick in rows],
            [tick.price for tick in rows],
            [tick.quantity for tick in rows],
            [tick.event_dt for tick in rows],
            [tick.ingest_dt for tick in rows],
        )
        with connection.transaction():
            return connection.execute(self._insert_sql, columns).rowcount

    def _insert_valid(self, connection: psycopg.Connection, rows: list[Tick]) -> tuple[int, list[Tick]]:
        """Reddedilen satırı, kaydı ikiye bölerek ayıklar; geçerli satırlar yazılır."""
        try:
            return self._insert(connection, rows), list(rows)
        except (psycopg.DataError, psycopg.IntegrityError) as e:
            if len(rows) == 1:
                self._on_reject(rows[0], e)
                return 0, []
            metrics.BISECT_STEPS.inc()
            middle = len(rows) // 2
            left_count, left = self._insert_valid(connection, rows[:middle])
            right_count, right = self._insert_valid(connection, rows[middle:])
            return left_count + right_count, left + right

    def write(self, rows: list[Tick]) -> list[Tick]:
        """Satırları yazar ve veritabanının kabul ettiklerini döndürür."""
        connection = self._connect()
        started = time.perf_counter()
        inserted, accepted = self._insert_valid(connection, rows)
        metrics.PG_INSERT_SECONDS.observe(time.perf_counter() - started)
        metrics.ROWS_INSERTED.inc(max(inserted, 0))
        metrics.ROWS_DUPLICATE.inc(max(len(accepted) - inserted, 0))
        return accepted

    def close(self) -> None:
        connection, self._connection = self._connection, None
        try:
            if connection is not None:
                connection.close()
        except Exception:
            pass


class RedisStore:
    def __init__(self) -> None:
        self._client: redis.Redis | None = None

    def client(self) -> redis.Redis:
        if self._client is None:
            self._client = redis.Redis.from_url(
                config.REDIS_URL,
                password=config.read_password("REDIS_PASSWORD"),
                socket_timeout=5,
                socket_connect_timeout=5,
                socket_keepalive=True,
                health_check_interval=30,
            )
        return self._client

    def prepare(self) -> None:
        self.client().ping()

    def write(self, rows: list[Tick]) -> None:
        latest: dict[str, Tick] = {}
        for tick in rows:
            current = latest.get(tick.symbol)
            if current is None or (tick.event_ms, tick.trade_id) >= (current.event_ms, current.trade_id):
                latest[tick.symbol] = tick
        if not latest:
            return
        started = time.perf_counter()
        pipeline = self.client().pipeline(transaction=False)
        pipeline.hset(config.REDIS_PRICES_KEY,
                      mapping={symbol: format_price(tick.price) for symbol, tick in latest.items()})
        pipeline.hset(config.REDIS_EVENT_TIME_KEY,
                      mapping={symbol: str(tick.event_ms) for symbol, tick in latest.items()})
        pipeline.execute()
        metrics.REDIS_WRITE_SECONDS.observe(time.perf_counter() - started)

    def close(self) -> None:
        client, self._client = self._client, None
        try:
            if client is not None:
                client.close()
        except Exception:
            pass
