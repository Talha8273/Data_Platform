SET default_transaction_read_only = on;
SET statement_timeout = '60s';

WITH mumlar AS (
    SELECT symbol, bucket, open, high, low, close, volume, trades, source
    FROM candles_1m
    WHERE bucket >= (SELECT max(bucket) FROM candles_1m) - interval '100 days'
),
dakikalar AS (
    SELECT bucket,
           lag(bucket) OVER (ORDER BY bucket) AS onceki,
           lead(bucket) OVER (ORDER BY bucket) AS sonraki
    FROM (SELECT DISTINCT bucket FROM mumlar) d
),
oturumlar AS (
    SELECT bucket,
           count(*) FILTER (WHERE bucket - onceki > interval '5 minutes') OVER (ORDER BY bucket) AS oturum
    FROM dakikalar
),
veri AS (
    SELECT m.*, o.oturum,
           floor(extract(epoch FROM bucket) / 900)::bigint * 900 AS dilim,
           lag(bucket) OVER w AS onceki_bucket,
           lag(close) OVER w AS onceki_close,
           lag(oturum) OVER w AS onceki_oturum
    FROM mumlar m
    JOIN oturumlar o USING (bucket)
    WINDOW w AS (PARTITION BY symbol ORDER BY bucket)
),
getiri AS (
    SELECT *,
           CASE WHEN oturum = onceki_oturum
                THEN ln((close / onceki_close)::float8) END AS r,
           CASE WHEN oturum = onceki_oturum
                THEN extract(epoch FROM bucket - onceki_bucket)::int / 60 END AS gecen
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
           coalesce(sum(gecen), 0) AS r_dakika,
           sum(volume * (high + low + close) / 3) AS hacim
    FROM getiri
    GROUP BY symbol, dilim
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
    'tamamlanan_mum', (SELECT count(*) FROM veri WHERE source <> 'live'),
    'islem_sayisi', (SELECT coalesce(sum(trades), 0) FROM veri),
    'bosluklar', (
        SELECT coalesce(json_agg(json_build_array(
            extract(epoch FROM bucket)::bigint + 60,
            extract(epoch FROM sonraki)::bigint) ORDER BY bucket), '[]')
        FROM dakikalar
        WHERE sonraki - bucket > interval '5 minutes'
    ),
    'acik', (SELECT coalesce(json_agg(json_build_array(dilim, dakika) ORDER BY dilim), '[]') FROM acik),
    'semboller', (
        SELECT coalesce(json_object_agg(symbol, satirlar), '{}')
        FROM (
            SELECT symbol, json_agg(json_build_array(
                dilim, o, h, l, c, islem, mum,
                round((r2 * 1e8)::numeric, 3), r_dakika, round(hacim)) ORDER BY dilim) AS satirlar
            FROM ozet
            GROUP BY symbol
        ) s
    )
);
