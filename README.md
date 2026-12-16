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

 airflow (5 dk'da bir) : stock_ticks ──► candles_1m (1 dakikalık OHLCV)

 nginx ──► grafana, kibana, prometheus, kafka-ui, airflow, portainer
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
  nginx/ prometheus/ grafana/ filebeat/   servislerin yapılandırması
dags/                     Airflow DAG'leri (market_candles_1m: stock_ticks → candles_1m)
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

# 2) .env: GRAFANA_ADMIN_PASSWORD ve BIND_ADDR değerlerini düzenle
#    (postgres şifresi sadece secrets/postgres_password.txt dosyasındadır)
cp .env.example .env

# 3) Çalıştır
docker compose up -d --build
```

Ağır servisler (Elasticsearch, Kibana, Filebeat, MongoDB, MariaDB) varsayılan olarak kapalıdır:

```bash
docker compose --profile analytics-heavy up -d
```

## Arayüzlere erişim

Portlar `.env` içindeki `BIND_ADDR` adresinde dinler:

- `BIND_ADDR=127.0.0.1` (varsayılan): sadece sunucunun kendisinden erişilir → `http://127.0.0.1:3000`.
- Başka bilgisayardan girmek için: `BIND_ADDR=<sunucu-ip>` (ya da `0.0.0.0`), sonra `docker compose up -d`.
  Bu durumda o ağdaki herkes arayüzlere ulaşabilir; Prometheus, Kibana ve Kafka-UI'nin şifresi yoktur.
- Daha güvenli uzak erişim: `BIND_ADDR`'ı `127.0.0.1` bırakıp SSH tüneli aç:
  `ssh -L 3000:127.0.0.1:3000 -L 5601:127.0.0.1:5601 kullanici@sunucu` → kendi bilgisayarında `http://localhost:3000`.

| Arayüz | Adres | Giriş |
|---|---|---|
| Grafana | `:3000` | `admin` / `.env` içindeki `GRAFANA_ADMIN_PASSWORD` |
| Kibana | `:5601` | yok (sadece `--profile analytics-heavy` ile açılır) |
| Prometheus | `:9090` | yok |
| Airflow | `:8080` | `admin` / `docker exec dp-airflow cat /opt/airflow/standalone_admin_password.txt` |
| Kafka UI | `:8081` | yok |
| Portainer | `:9000` | ilk girişte şifre belirlenir |

Grafana, Prometheus'a otomatik bağlanır (`config/grafana/provisioning`).
Kibana'da logları görmek için: Discover → data view oluştur → `filebeat-*`.

Alternatif: nginx (`:8888`) host adına göre yönlendirir. Bunun için istemcinin `/etc/hosts` dosyasına
`<sunucu-ip>  grafana.lab.local kibana.lab.local prometheus.lab.local kafka.lab.local airflow.lab.local portainer.lab.local`
ekle ve `http://grafana.lab.local:8888` aç.

## Doğrulama

```bash
pip install pyyaml && python scripts/check_platform.py   # isimler, yollar, referanslar
docker compose --env-file .env.example config -q          # compose geçerli mi
```
