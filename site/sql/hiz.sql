SET default_transaction_read_only = on;
SET statement_timeout = '180s';

WITH sinir AS (
    SELECT max(event_time) AS bitis FROM stock_ticks
),
sureler AS (
    SELECT event_time,
           extract(epoch FROM consumed_at - event_time) * 1000 AS toplam,
           extract(epoch FROM ingest_time - event_time) * 1000 AS varis,
           extract(epoch FROM consumed_at - ingest_time) * 1000 AS yazma
    FROM stock_ticks
    WHERE event_time >= (SELECT bitis FROM sinir) - interval '7 days'
      AND ingest_time >= event_time - interval '2 seconds'
),
yuvarlak AS (
    SELECT event_time,
           ceil(least(greatest(toplam, -10000), 600000) / 10)::int * 10 AS toplam,
           ceil(least(greatest(varis, -10000), 600000) / 10)::int * 10 AS varis,
           ceil(least(greatest(yazma, -10000), 600000) / 10)::int * 10 AS yazma
    FROM sureler
),
sayim AS (
    SELECT CASE WHEN grouping(toplam) = 0 THEN 'toplam'
                WHEN grouping(varis) = 0 THEN 'varis'
                ELSE 'yazma' END AS ad,
           coalesce(toplam, varis, yazma) AS ms,
           count(*) AS adet,
           min(event_time) AS ilk
    FROM yuvarlak
    GROUP BY GROUPING SETS ((toplam), (varis), (yazma))
),
birikim AS (
    SELECT ad, ms, adet,
           sum(adet) OVER (PARTITION BY ad ORDER BY ms) AS birikmis,
           sum(adet) OVER (PARTITION BY ad) AS hepsi
    FROM sayim
),
yuzdelik AS (
    SELECT ad,
           min(ms) FILTER (WHERE birikmis >= hepsi * 0.5) AS ortanca,
           min(ms) FILTER (WHERE birikmis >= hepsi * 0.95) AS p95
    FROM birikim
    GROUP BY ad
),
araliklar(sira, alt, ust) AS (
    VALUES (1, NULL, 250), (2, 250, 500), (3, 500, 750), (4, 750, 1000),
           (5, 1000, 2000), (6, 2000, 5000), (7, 5000, NULL)
)
SELECT json_build_object(
    'ornek', false,
    'baslangic', (SELECT floor(extract(epoch FROM min(ilk)))::bigint FROM sayim),
    'bitis', (SELECT ceil(extract(epoch FROM bitis))::bigint FROM sinir),
    'islem_sayisi', (SELECT coalesce(sum(adet), 0) FROM sayim WHERE ad = 'toplam'),
    'ortanca', (SELECT json_object_agg(ad, ortanca) FROM yuzdelik),
    'p95', (SELECT json_object_agg(ad, p95) FROM yuzdelik),
    'dagilim', (
        SELECT json_agg(json_build_array(alt, ust, adet) ORDER BY sira)
        FROM (
            SELECT a.sira, a.alt, a.ust, coalesce(sum(s.adet), 0) AS adet
            FROM araliklar a
            LEFT JOIN sayim s ON s.ad = 'toplam'
                AND (a.alt IS NULL OR s.ms > a.alt)
                AND (a.ust IS NULL OR s.ms <= a.ust)
            GROUP BY a.sira, a.alt, a.ust
        ) d
    )
);
