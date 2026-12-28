SET default_transaction_read_only = on;
SET statement_timeout = '60s';

WITH veri AS (
    SELECT symbol, bucket, open, high, low, close, volume, trades,
           floor(extract(epoch FROM bucket) / 900)::bigint * 900 AS dilim,
           lag(bucket) OVER w AS onceki_bucket,
           lag(close) OVER w AS onceki_close
    FROM candles_1m
    WHERE bucket >= (SELECT max(bucket) FROM candles_1m) - interval '100 days'
    WINDOW w AS (PARTITION BY symbol ORDER BY bucket)
),
getiri AS (
    SELECT *,
           CASE WHEN bucket - onceki_bucket = interval '1 minute'
                THEN ln((close / onceki_close)::float8) END AS r
    FROM veri
),
ozet AS (
    SELECT symbol, dilim,
           (array_agg(open ORDER BY bucket))[1]::float8 AS o,
           max(high)::float8 AS h,
           min(low)::float8 AS l,
           (array_agg(close ORDER BY bucket DESC))[1]::float8 AS c,
           sum(trades) AS islem,
           count(*) AS mum,
           coalesce(sum(r * r), 0) AS r2,
           count(r) AS r_adet,
           sum(volume * (high + low + close) / 3) AS hacim
    FROM getiri
    GROUP BY symbol, dilim
),
dakikalar AS (
    SELECT bucket, lead(bucket) OVER (ORDER BY bucket) AS sonraki
    FROM (SELECT DISTINCT bucket FROM veri) d
),
acik AS (
    SELECT floor(extract(epoch FROM bucket) / 900)::bigint * 900 AS dilim, count(*) AS dakika
    FROM dakikalar
    GROUP BY 1
)
SELECT json_build_object(
    'ornek', false,
    'baslangic', (SELECT extract(epoch FROM min(bucket))::bigint FROM dakikalar),
    'bitis', (SELECT extract(epoch FROM max(bucket))::bigint + 60 FROM dakikalar),
    'mum_sayisi', (SELECT count(*) FROM veri),
    'islem_sayisi', (SELECT sum(trades) FROM veri),
    'bosluklar', (
        SELECT coalesce(json_agg(json_build_array(
            extract(epoch FROM bucket)::bigint + 60,
            extract(epoch FROM sonraki)::bigint) ORDER BY bucket), '[]')
        FROM dakikalar
        WHERE sonraki - bucket > interval '5 minutes'
    ),
    'acik', (SELECT json_agg(json_build_array(dilim, dakika) ORDER BY dilim) FROM acik),
    'semboller', (
        SELECT json_object_agg(symbol, satirlar)
        FROM (
            SELECT symbol, json_agg(json_build_array(
                dilim, o, h, l, c, islem, mum,
                round((r2 * 1e8)::numeric, 3), r_adet, round(hacim)) ORDER BY dilim) AS satirlar
            FROM ozet
            GROUP BY symbol
        ) s
    )
);
