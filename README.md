# Data Platform

Docker Compose ile kurulu, 3 katmanlı ağa sahip veri platformu. Binance canlı işlem verisini
alır, Kafka (Redpanda) üzerinden taşır, PostgreSQL ve Redis'e yazar; Prometheus ile izlenir.

## Mimari

```
Binance WebSocket
      │
  ingestor ──► kafka (market.trades.live) ──► consumer ──► postgres  (stock_ticks)
      │              │  └─► market.trades.dlq            └─► redis     (son fiyat)
      │              └─► market.trades.consumer.dlq
      ▼
 /metrics ─────────────────────────────────► prometheus ──► grafana
                                                  ▲
                                             cadvisor (container metrikleri)

 nginx ──► grafana, prometheus, kafka-ui, airflow, portainer
```

**Ağlar:** `frontend` (dışa açık arayüzler) · `backend` (servisler arası) · `data` (internal, internete kapalı).

## Klasör yapısı

```
docker-compose.yml        tüm servisler
.env.example              compose'un istediği değişkenler (kopyala: .env)
services/
  ingestor/               Binance → Kafka  (producer.py, Dockerfile)
  consumer/               Kafka → Postgres + Redis  (consumer.py, Dockerfile)
config/
  nginx/  prometheus/  filebeat/    servislerin yapılandırması
dags/                     Airflow DAG'leri
scripts/check_platform.py tutarlılık kontrolü (CI'da da çalışır)
```

## İsimlendirme kuralı

- Compose servis anahtarı = **rolü** anlatır: `ingestor`, `consumer`, `postgres`, `redis`, `kafka` …
- Container adı = **`dp-<servis anahtarı>`** (örn. `dp-postgres`).
- Servisler birbirine **servis anahtarıyla** bağlanır (`kafka:29092`, `postgres`, `redis`).
- Kod içindeki `os.getenv(..., "host:port")` varsayılanları da gerçek bir servis adı olmalıdır.

Bu kuralları `python scripts/check_platform.py` denetler; kural bozulursa CI kırmızı olur.

## Kurulum

```bash
git clone https://github.com/Talha8273/Data_Platform.git && cd Data_Platform

# 1) Sırlar (git'e girmez)
mkdir -p secrets
for n in postgres mariadb mongo; do openssl rand -base64 24 > secrets/${n}_password.txt; done

# 2) .env: consumer, postgres şifresini buradan okur, secrets dosyasıyla AYNI olmalı
sed "s|^POSTGRES_PASSWORD=.*|POSTGRES_PASSWORD=$(tr -d '\n' < secrets/postgres_password.txt)|" .env.example > .env
# GRAFANA_ADMIN_PASSWORD değerini .env içinde değiştir

# 3) Çalıştır
docker compose up -d --build
```

Ağır servisler (Elasticsearch, Kibana, Filebeat, MongoDB, MariaDB) varsayılan olarak kapalıdır:

```bash
docker compose --profile analytics-heavy up -d
```

## Arayüzlere erişim

nginx `8888` portunda, host adına göre yönlendirir. `/etc/hosts` dosyasına ekle:

```
127.0.0.1  grafana.lab.local prometheus.lab.local kafka.lab.local airflow.lab.local portainer.lab.local
```

Ardından `http://grafana.lab.local:8888` gibi aç.

## Doğrulama

```bash
pip install pyyaml && python scripts/check_platform.py   # isimler, yollar, referanslar
docker compose --env-file .env.example config -q          # compose geçerli mi
```
