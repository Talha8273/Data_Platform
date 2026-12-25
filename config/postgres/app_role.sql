\set app_password `cat /run/secrets/market_db_password`
\set reader_password `cat /run/secrets/grafana_db_password`

SELECT 'CREATE ROLE market_app'
WHERE NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'market_app')
\gexec

ALTER ROLE market_app
    LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS
    PASSWORD :'app_password';

GRANT USAGE, CREATE ON SCHEMA public TO market_app;

SELECT format('ALTER TABLE public.%I OWNER TO market_app', tablename)
FROM pg_tables
WHERE schemaname = 'public'
  AND tablename IN ('stock_ticks', 'candles_1m')
  AND tableowner <> 'market_app'
\gexec

SELECT 'CREATE ROLE grafana_reader'
WHERE NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'grafana_reader')
\gexec

ALTER ROLE grafana_reader
    LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS
    CONNECTION LIMIT 10
    PASSWORD :'reader_password';
ALTER ROLE grafana_reader SET default_transaction_read_only = on;
ALTER ROLE grafana_reader SET statement_timeout = '10s';

GRANT USAGE ON SCHEMA public TO grafana_reader;
ALTER DEFAULT PRIVILEGES FOR ROLE market_app IN SCHEMA public GRANT SELECT ON TABLES TO grafana_reader;

SELECT format('GRANT SELECT ON public.%I TO grafana_reader', tablename)
FROM pg_tables
WHERE schemaname = 'public'
  AND tablename IN ('stock_ticks', 'candles_1m')
\gexec
