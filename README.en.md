# Data Platform

[Türkçe](README.md) | **English**

[![CI](https://github.com/Talha8273/Data_Platform/actions/workflows/ci.yml/badge.svg)](https://github.com/Talha8273/Data_Platform/actions/workflows/ci.yml)
[![Release](https://img.shields.io/github/v/release/Talha8273/Data_Platform?label=release)](https://github.com/Talha8273/Data_Platform/releases)

A data platform that ingests, stores and monitors Binance's live trade stream, running on a single server with Docker Compose.

**[Project website](https://talha8273.github.io/Data_Platform/en/)**: how the system works, with charts of the collected data.

![Grafana dashboard: service status, message rate, latency and pending messages](site/gorseller/grafana.png)

## Features

- **Streaming:** WebSocket trades flow through Kafka into PostgreSQL and Redis.
- **Reliability:** Trades are stored once even if delivered twice; invalid messages go to a dead-letter queue (DLQ).
- **Batch processing:** Airflow builds 1-minute OHLCV candles, fills gaps left by downtime from Binance's history and enforces data retention.
- **Monitoring:** Prometheus alerts, email notifications and two ready-made Grafana dashboards: system health and market.
- **Releases:** Vulnerability-scanned images, one-command updates and automatic rollback on failure.
- **Provisioning:** An Ansible playbook that sets up an empty Ubuntu server.

## Architecture

```mermaid
flowchart LR
    binance([Binance WebSocket]) --> ingestor --> kafka[(Kafka)] --> consumer
    ingestor -. invalid message .-> dlq[(DLQ)]
    consumer -. invalid message .-> dlq
    consumer --> postgres[(PostgreSQL)]
    consumer --> redis[(Redis)]
    postgres <--> airflow[Airflow: candles and retention]
    ingestor -. metrics .-> prometheus
    consumer -. metrics .-> prometheus
    prometheus --> grafana[Grafana]
    postgres --> grafana
    prometheus --> alertmanager[Alertmanager] --> email([Email])
```

| Layer | Technology |
|---|---|
| Ingestion | Python, asyncio, WebSocket |
| Messaging | Redpanda (Kafka API) |
| Storage | PostgreSQL 15, Redis 8 |
| Scheduled jobs | Airflow 3.4 |
| Monitoring | Prometheus, Alertmanager, Grafana, cAdvisor |
| Provisioning and releases | Ansible, GitHub Actions, GitHub Container Registry |
| Quality | pytest, promtool, pip-audit, Trivy, ansible-lint |

## Key design decisions

- **At-least-once delivery, no duplicates.** The consumer commits Kafka offsets only after PostgreSQL and Redis writes and DLQ delivery succeed. A unique index on `(symbol, trade_id)` discards repeated trades.
- **One bad row does not block a batch.** When PostgreSQL rejects a batch, it is split in half until the bad row is isolated and sent to the DLQ.
- **The server pulls releases.** It is not reachable from the internet, so GitHub holds no credentials for it. Code, configuration and images share one version tag and roll back together.
- **Backups follow age, not the clock.** The server is shut down daily, so a backup runs whenever the latest one is older than 20 hours.
- **Least privilege.** The application role owns only its own tables; Grafana connects with a read-only role. Databases sit on a network without internet access.

## Incidents and failure tests

- **Real outage:** Data stopped after the server moved to another network. Alerts fired, the logs showed a TLS error, and the cause was a content filter on that network, not the application.
- **Failure tests**, run on a separate copy with simulated data:

| Test | Result |
|---|---|
| Redis stopped for 6 seconds, then PostgreSQL restarted | No loss, no duplicates |
| Kafka frozen for 45 seconds | 314 messages lost, alert fired |
| Database restored from backup | Later trades replayed from Kafka, no gaps |

## Known limitations

- Everything runs on one server; there is no high availability.
- Messages waiting in the ingestor are dropped if Kafka is down for more than 30 seconds. An alert reports the loss.
- Individual trades made while the server is off are not recovered; only their 1-minute candles are filled in from Binance's history.
- Backups are kept on the same server and must be copied elsewhere manually.

## Quick start

Requires Docker Compose v2, at least 6 GB of RAM and 30 GB of free disk space.

```bash
git clone https://github.com/Talha8273/Data_Platform.git && cd Data_Platform
mkdir -p secrets && chmod 700 secrets
for name in postgres market_db grafana_db redis smtp; do
  openssl rand -base64 24 > "secrets/${name}_password.txt"
done
cp .env.example .env && chmod 600 .env
```

Set `ADMIN_PASSWORD` in `.env`, then start the platform:

```bash
docker compose up -d --build
```

Check it after about 10 minutes:

```bash
bash scripts/smoke_test.sh
```

| Interface | Port | Login |
|---|---|---|
| Grafana | 3000 | `admin` |
| Airflow | 8080 | `admin` |
| Kafka UI | 8081 | `admin` (read-only) |
| Prometheus | 9090 | None |
| Alertmanager | 9093 | None |

Interfaces listen only on `127.0.0.1` by default.

## Project structure

```
├── services/
│   ├── ingestor/        Binance → Kafka
│   └── consumer/        Kafka → PostgreSQL, Redis
├── dags/                Airflow jobs
├── config/              Service configuration
├── ansible/             Server provisioning
├── scripts/             Update, backup, health check, consistency checks
├── tests/               SQL, script, alert rule and website tests
├── docs/                Documentation (Turkish)
├── site/                Project website
└── docker-compose.yml
```

## Tests

```bash
pip install flake8 pytest pyyaml -r services/consumer/requirements.txt -r services/ingestor/requirements.txt
flake8 .
python scripts/check_platform.py
python -m pytest
```

SQL tests are skipped unless `PG_TEST_DSN` is set. All checks run on GitHub Actions for every pull request.

## License

[MIT](LICENSE)
