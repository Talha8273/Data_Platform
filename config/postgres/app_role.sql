-- market_app: consumer ve Airflow'un rolu. Superuser degil; sadece market tablolarinin sahibi.
\set pw `cat /run/secrets/market_db_password`
SELECT 'CREATE ROLE market_app' WHERE NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'market_app') \gexec
ALTER ROLE market_app LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS PASSWORD :'pw';
GRANT USAGE, CREATE ON SCHEMA public TO market_app;
SELECT format('ALTER TABLE public.%I OWNER TO market_app', tablename) FROM pg_tables
 WHERE schemaname = 'public' AND tablename IN ('stock_ticks', 'candles_1m') AND tableowner <> 'market_app' \gexec
