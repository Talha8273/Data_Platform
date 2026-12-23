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

**Ağlar:** `frontend` (dışa açık arayüzler) · `backend` (servisler arası) · `monitoring` (izleme) · `metrics` (internal, sadece metrik okuma) · `data` (internal, internete kapalı).

## Klasör yapısı

```
docker-compose.yml        tüm servisler
.env.example              compose'un istediği değişkenler (kopyala: .env)
services/
  ingestor/               Binance → Kafka  (producer.py, Dockerfile)
  consumer/               Kafka → Postgres + Redis  (consumer.py, Dockerfile)
config/
  nginx/ prometheus/ grafana/ filebeat/   servislerin yapılandırması
dags/                     Airflow DAG'leri (mumlar: market_candles_1m, 7 gün saklama: market_retention)
scripts/check_platform.py tutarlılık kontrolü (CI'da da çalışır)
scripts/backup_postgres.sh günlük Postgres yedeği
scripts/smoke_test.sh     çalışan sistemin sağlık kontrolü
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
chmod 700 secrets
for n in postgres market_db redis mariadb mongo; do openssl rand -base64 24 > secrets/${n}_password.txt; done
# Alarm e-postası için SMTP şifresi (Gmail'de "Uygulama şifresi"):
echo 'BURAYA-UYGULAMA-SIFRESI' > secrets/smtp_password.txt

# 2) .env: ADMIN_PASSWORD (Grafana + Airflow + Kafka UI ortak şifresi, en az 12 karakter) ve BIND_ADDR değerlerini düzenle
#    (postgres şifresi sadece secrets/postgres_password.txt dosyasındadır)
cp .env.example .env && chmod 600 .env
nano .env   # ADMIN_PASSWORD boşken compose açılmaz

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
  Bu durumda o ağdaki herkes arayüzlere ulaşabilir; Prometheus, Alertmanager ve Kibana'nın şifresi yoktur.
- Daha güvenli uzak erişim: `BIND_ADDR`'ı `127.0.0.1` bırakıp SSH tüneli aç:
  `ssh -L 3000:127.0.0.1:3000 -L 5601:127.0.0.1:5601 kullanici@sunucu` → kendi bilgisayarında `http://localhost:3000`.

| Arayüz | Adres | Giriş |
|---|---|---|
| Grafana | `:3000` | `admin` / `.env` içindeki `ADMIN_PASSWORD` |
| Kibana | `:5601` | yok (sadece `--profile analytics-heavy` ile açılır) |
| Prometheus | `:9090` | yok |
| Airflow | `:8080` | `admin` / `.env` içindeki `ADMIN_PASSWORD` |
| Kafka UI | `:8081` | `admin` / `.env` içindeki `ADMIN_PASSWORD` (salt okunur) |
| Portainer | `:9000` | varsayılan kapalı: `docker compose --profile admin-tools up -d portainer`, açınca hemen şifre belirle |
| Alertmanager | `:9093` | yok |

Grafana, Prometheus'a otomatik bağlanır ve **Data Platform → Akış Sağlığı** panosu hazır gelir
(`config/grafana/provisioning/dashboards`). Pano kodla yönetilir: değişikliği JSON dosyasında yap.
Kibana'da logları görmek için: Discover → data view oluştur → `filebeat-*`.

Alternatif: nginx (`:8888`) host adına göre yönlendirir. Bunun için istemcinin `/etc/hosts` dosyasına
`<sunucu-ip>  grafana.lab.local kibana.lab.local prometheus.lab.local kafka.lab.local airflow.lab.local portainer.lab.local`
ekle ve `http://grafana.lab.local:8888` aç.

### Şifre değiştirme

Grafana ve Airflow şifreyi **ilk kurulumda** kaydeder; `.env` değişince kendiliğinden güncellenmez.
Yeni şifreyi `.env` içindeki `ADMIN_PASSWORD` satırına yazdıktan sonra:

```bash
docker exec dp-grafana grafana cli admin reset-admin-password 'YENI-SIFRE'
docker exec dp-airflow airflow users delete -u admin && docker compose up -d --force-recreate airflow kafka-ui
```

Airflow kullanıcısı, container açılırken `.env`'deki şifreyle yeniden oluşturulur. DAG'ler ve geçmişi
`airflow_home` volume'ünde durduğu için kaybolmaz.

## Alarmlar (e-posta)

Prometheus kuralları (`config/prometheus/alert.rules.yml`) tetiklenince Alertmanager e-posta atar;
sorun düzelince "RESOLVED" e-postası gelir. Aynı alarm sürerse 4 saatte bir hatırlatır.

| Alarm | Ne zaman |
|---|---|
| ServiceDown | Bir servisin metriklerine 2 dk ulaşılamıyor |
| IngestorDisconnected | Binance bağlantısı 5 dk kopuk |
| NoRowsInserted | 15 dk boyunca Postgres'e hiç veri yazılmadı |
| ClockSkew | Sunucu saati Binance ile 30 sn'den fazla uyuşmuyor |
| SymbolStale | Diğerleri akarken bir sembolden 1 saati aşkın veri gelmiyor |
| SmokeTestFailed | Saatlik kontrol hata buldu (aşağıdaki cron) |
| ConsumerLagHigh | 5 dk boyunca 10.000'den fazla bekleyen mesaj |
| DLQGrowing | 10 dk içinde 100'den fazla hatalı mesaj |
| MessagesDropped | Kafka'ya ya da DLQ'ya yazılamayıp kaybolan mesaj var |
| AirflowDown | Airflow 15 dk'dır çalışmıyor (mum ve eski veri silme durur) |
| BackupFailed | Gece yedeği alınamadı (yedek betiği gönderir) |
| DiskAlmostFull | Sunucu diski %80'i geçti |
| ContainerMemoryWillFillIn2Hours | Bir container 2 saat içinde RAM sınırına ulaşacak |

**Kurulum:** `.env` içinde `SMTP_SMARTHOST`, `SMTP_FROM`, `SMTP_USER`, `ALERT_EMAIL_TO` değerlerini doldur,
şifreyi `secrets/smtp_password.txt` dosyasına yaz. Gmail için 2 adımlı doğrulama açıkken
Google hesabı → Güvenlik → **Uygulama şifreleri** ile şifre oluştur (normal şifre çalışmaz).

**Test e-postası:**

```bash
docker exec dp-alertmanager amtool alert add TestAlarm severity=info --alertmanager.url=http://127.0.0.1:9093
```

30 saniye içinde e-posta gelmezse: `docker logs dp-alertmanager`.

## Güvenlik

- **Veritabanı:** consumer ve Airflow superuser değil, sadece market tablolarının sahibi olan `market_app` rolünü kullanır (`postgres-init` her açılışta kurar).
- **Şifreler:** Postgres, uygulama rolü ve Redis ayrı `secrets/*.txt` dosyalarından okunur.
- **Container'lar:** hepsinde `no-new-privileges`, çoğunda `cap_drop: ALL`; `privileged` yok. `check_platform.py` denetler.
- **Docker soketi:** Portainer'a erişen sunucuda root olur, bu yüzden varsayılan kapalıdır. cAdvisor da container adları için `/var/run`'ı görür; ayrı ağdadır ve portu yoktur.
- **Güncellemeler:** CI `pip-audit` çalıştırır, Dependabot haftalık PR açar.

**Bilinen kalanlar:** Prometheus, Alertmanager, Kibana ve Elasticsearch'te giriş yok; Kafka ağ içinde şifresiz. Portları `127.0.0.1` dışına açma.
Airflow 2.x imajında kütüphane açıkları kalıyor; kalıcı çözüm Airflow 3'e geçiş.

## Sunucu saati

Sanal makine duraklatılınca (bilgisayar uyku moduna girince) saati geri kalabilir. Veri kaybolmaz, ama mumlar gecikir.
Ubuntu'daki `chrony` büyük farkı varsayılan olarak yalnızca açılışta düzeltir. Her zaman düzeltmesi için bir kez:

```bash
echo 'makestep 1 -1' | sudo tee /etc/chrony/conf.d/makestep.conf && sudo systemctl restart chrony && sudo chronyc makestep
```

## Kaynak sınırları

Her servisin `mem_limit` değeri var (yük altında ölçülen kullanımın yaklaşık 2 katı). Tüm servisler
(`--profile analytics-heavy` dahil) en fazla ~10,5 GB, varsayılan profil ~7 GB kullanabilir.
Bir container sınıra yaklaşırsa `ContainerMemoryWillFillIn2Hours` alarmı gelir.

> Container RAM paneli ve bu alarm cAdvisor'a bağlıdır. cAdvisor container adlarını
> containerd soketinden (`/run/containerd/containerd.sock`) okur; standart Docker kurulumunda
> burada bulunur. Panel boşsa `docker logs dp-cadvisor | grep "docker container factory"` ile kontrol et.

## Veri saklama ve yedek

**Ham veri:** `market_retention` DAG'i her gün `stock_ticks` tablosundan 7 günden eski satırları siler.
`candles_1m` (dakikalık mumlar) silinmez. DAG'ler kurulumda açık başlar.

**Kafka:** mesajlar en fazla 1 gün (partition başına 256 MB) tutulur; kalıcı kopya Postgres'tedir.

**Disk ihtiyacı:** saniyede ~45 işlemde `stock_ticks` günde ~0,8 GB büyür, yani 7 günde ~6 GB. Yedekler buna eklenir.
Disk küçükse yedekleri `KEEP_DAYS=3` ile daha kısa tut.

**Loglar:** her container'ın logu en fazla 3 × 10 MB tutulur (`docker-compose.yml` → `x-logging`).

**Yedek:** `scripts/backup_postgres.sh` sıkıştırılmış yedeği host'taki `./backups/` klasörüne yazar,
7 günden eskileri siler. Yedek, `docker compose down -v` ile silinmez (volume'de değil). Her gün otomatik
çalışması için sunucuda `crontab -e` ile ekle:

```bash
17 3 * * * cd /path/to/Data_Platform && bash scripts/backup_postgres.sh >> backups/backup.log 2>&1
```

> `./backups` aynı diskte durur: disk bozulursa yedek de gider. Önemli veri için dosyaları
> düzenli olarak başka bir makineye kopyala.

**Geri yükleme testi** (yedeğin gerçekten çalıştığını ayrı bir veritabanında doğrular, canlı veriye dokunmaz):

```bash
F=$(ls -t backups/postgres_*.dump | head -1)
docker exec dp-postgres createdb -U postgres restore_test
docker exec -i dp-postgres pg_restore -U postgres -d restore_test --no-owner < "$F"
docker exec dp-postgres psql -U postgres -d restore_test -c "select count(*) from stock_ticks"
docker exec dp-postgres dropdb -U postgres restore_test
```

**Gerçek geri yükleme** (canlı veritabanının üzerine yazar; önce consumer'ı durdur):

```bash
docker compose stop consumer airflow
docker exec -i dp-postgres pg_restore -U postgres -d postgres --clean --if-exists --no-owner --single-transaction < "$F"
docker compose up postgres-init   # tablolari market_app rolune geri verir
docker compose start consumer airflow
```

## Doğrulama

Çalışan sistemi baştan sona kontrol et (hiçbir şeyi değiştirmez):

```bash
bash scripts/smoke_test.sh
```

Saatte bir kendiliğinden çalışıp sorun bulursa alarm göndermesi için `crontab -e` ile ekle
(Airflow zamanlayıcısı, mumlar ve yedek yaşı gibi Prometheus'un göremediği şeyleri de yakalar):

```bash
41 * * * * cd /path/to/Data_Platform && bash scripts/smoke_test.sh --alert > backups/smoke.log 2>&1
```

Kod kontrolleri:

```bash
pip install pyyaml && python scripts/check_platform.py   # isimler, yollar, referanslar
docker compose --env-file .env.example config -q          # compose geçerli mi
```
