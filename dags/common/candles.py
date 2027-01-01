"""candles_1m tablosunun tanımı.

source alanı mumun nereden geldiğini gösterir: live platformun topladığı
işlemlerden, binance ise Binance'in geçmiş kaydından üretilen mumdur.
"""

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
    source TEXT NOT NULL DEFAULT 'live',
    PRIMARY KEY (symbol, bucket)
)
"""

HAS_SOURCE_SQL = """
SELECT 1 FROM pg_attribute
WHERE attrelid = 'candles_1m'::regclass AND attname = 'source' AND NOT attisdropped
"""


def ensure_table(cursor):
    cursor.execute(CREATE_SQL)
    cursor.execute(HAS_SOURCE_SQL)
    if cursor.fetchone() is None:
        cursor.execute("ALTER TABLE candles_1m ADD COLUMN source TEXT NOT NULL DEFAULT 'live'")
