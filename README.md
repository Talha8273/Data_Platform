# Data Platform

[![CI](https://github.com/Talha8273/Data_Platform/actions/workflows/ci.yml/badge.svg)](https://github.com/Talha8273/Data_Platform/actions/workflows/ci.yml)

Binance'in canlı işlem akışını toplayan, saklayan ve izleyen, tek sunucuda Docker Compose ile çalışan veri platformu.

- **Akış:** WebSocket verisi Kafka üzerinden PostgreSQL ve Redis'e aktarılır.
- **Dayanıklılık:** İşlemler tekrar gelse bile yalnızca bir kez kaydedilir; hatalı mesajlar DLQ'ya ayrılır.
- **Toplu işleme:** Airflow, 1 dakikalık OHLCV mumlarını üretir ve saklama süresini uygular.
- **İzleme:** Prometheus, Alertmanager ve hazır bir Grafana panosu.
- **İşletim:** Günlük yedek, saatlik sağlık kontrolü, bellek ve disk sınırları.

## Mimari

```
Binance WebSocket
      │
  ingestor ──► kafka ──► consumer ──► postgres (stock_ticks) ──► airflow ──► candles_1m
      │          │           └──────► redis    (son fiyat)
      │          └──► DLQ
      │
      └── metrikler ──► prometheus ──► alertmanager ──► e-posta
                             └───────► grafana
```

| Katman | Teknoloji |
|---|---|
| Veri toplama | Python, asyncio, WebSocket |
| Mesajlaşma | Redpanda (Kafka API) |
| Depolama | PostgreSQL 15, Redis 8 |
| Zamanlanmış işler | Airflow 2.11 |
| İzleme | Prometheus, Alertmanager, Grafana, cAdvisor |
| Kurulum ve yayınlama | Ansible, GitHub Container Registry |
| Kalite | GitHub Actions, pytest, promtool, pip-audit, Trivy, ansible-lint |

Tasarım kararlarının gerekçeleri [docs/tasarim.md](docs/tasarim.md) belgesindedir.

## Proje yapısı

```
├── services/
│   ├── ingestor/        Binance → Kafka
│   └── consumer/        Kafka → PostgreSQL, Redis
├── ansible/             Sunucu kurulumu
├── dags/                Airflow görevleri
├── config/              Servis yapılandırmaları
├── scripts/             Yedek, güncelleme, sağlık kontrolü, denetimler
├── tests/               SQL, betik ve alarm kuralı testleri
├── docs/                Tasarım ve işletim belgeleri
└── docker-compose.yml
```

## Kurulum

Gereksinimler: Docker Compose v2, en az 6 GB RAM ve 30 GB boş disk.

Boş bir Ubuntu sunucuda Docker dahil her şeyi kuran Ansible adımları [docs/kurulum.md](docs/kurulum.md) belgesindedir. Docker'ın kurulu olduğu bir makinede elle kurmak için depoyu alın ve gizli dosyaları oluşturun:

```bash
git clone https://github.com/Talha8273/Data_Platform.git && cd Data_Platform
mkdir -p secrets && chmod 700 secrets
for name in postgres market_db redis mariadb mongo smtp; do
  openssl rand -base64 24 > "secrets/${name}_password.txt"
done
cp .env.example .env && chmod 600 .env
```

`.env` dosyasında `ADMIN_PASSWORD` değerini belirleyin ve platformu başlatın:

```bash
docker compose up -d --build
```

Yaklaşık 10 dakika sonra durumu denetleyin:

```bash
bash scripts/smoke_test.sh
```

## Yapılandırma

| Değişken | Açıklama |
|---|---|
| `BIND_ADDR` | Arayüzlerin dinlediği adres. Varsayılan `127.0.0.1` |
| `APP_VERSION` | Çalışan uygulama sürümü. Güncelleme betiği yazar; boşsa yerelde derlenen imaj kullanılır |
| `ADMIN_PASSWORD` | Grafana, Airflow ve Kafka UI için `admin` parolası. Zorunlu, en az 12 karakter önerilir |
| `SMTP_SMARTHOST`, `SMTP_FROM`, `SMTP_USER`, `SMTP_REQUIRE_TLS` | Alarm e-postası sunucusu. İsteğe bağlı |
| `ALERT_EMAIL_TO` | Alarmların gönderileceği adres. İsteğe bağlı |

## Arayüzler

| Arayüz | Port | Oturum |
|---|---|---|
| Grafana | 3000 | `admin` |
| Airflow | 8080 | `admin` |
| Kafka UI | 8081 | `admin` (salt okunur) |
| Prometheus | 9090 | Yok |
| Alertmanager | 9093 | Yok |

Arayüzler yalnızca sunucunun kendisinden erişilebilir. Uzaktan erişim için SSH tüneli kullanın:

```bash
ssh -L 3000:127.0.0.1:3000 -L 8080:127.0.0.1:8080 kullanici@sunucu
```

Varsayılan olarak kapalı olan servisler profillerle açılır:

| Profil | Servisler |
|---|---|
| `analytics-heavy` | Elasticsearch, Kibana, Filebeat, MongoDB, MariaDB |
| `admin-tools` | Portainer |

## Testler

```bash
pip install flake8 pytest pyyaml -r services/consumer/requirements.txt -r services/ingestor/requirements.txt
flake8 .
python scripts/check_platform.py
python -m pytest
```

SQL testleri `PG_TEST_DSN` tanımlı değilse atlanır. Tüm denetimler her pull request'te GitHub Actions üzerinde çalışır.

## Belgeler

- [Tasarım kararları](docs/tasarim.md)
- [Sunucu kurulumu](docs/kurulum.md): boş Ubuntu'yu Ansible ile kurma
- [Yayınlama](docs/yayinlama.md): sürüm çıkarma, güncelleme, geri alma
- [İşletim kılavuzu](docs/isletim.md): yedek, geri yükleme, alarmlar, parola değişikliği
