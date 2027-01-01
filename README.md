# Data Platform

**Türkçe** | [English](README.en.md)

[![CI](https://github.com/Talha8273/Data_Platform/actions/workflows/ci.yml/badge.svg)](https://github.com/Talha8273/Data_Platform/actions/workflows/ci.yml)
[![Sürüm](https://img.shields.io/github/v/release/Talha8273/Data_Platform?label=s%C3%BCr%C3%BCm)](https://github.com/Talha8273/Data_Platform/releases)

Binance'in canlı işlem akışını toplayan, saklayan ve izleyen, tek sunucuda Docker Compose ile çalışan veri platformu.

**[Tanıtım sitesi](https://talha8273.github.io/Data_Platform/)**: sistemin nasıl çalıştığı ve toplanan verinin grafikleri.

![Grafana panosu: servis durumu, mesaj hızı, gecikme ve bekleyen mesajlar](site/gorseller/grafana.png)

## Özellikler

- **Akış:** WebSocket verisi Kafka üzerinden PostgreSQL ve Redis'e aktarılır.
- **Dayanıklılık:** İşlemler tekrar gelse bile bir kez kaydedilir; hatalı mesajlar DLQ'ya ayrılır.
- **Toplu işleme:** Airflow, 1 dakikalık OHLCV mumlarını üretir, kapalı kalınan süreyi Binance'in geçmiş kaydından tamamlar ve saklama süresini uygular.
- **İzleme:** Prometheus alarmları, e-posta bildirimi ve iki hazır Grafana panosu: sistem sağlığı ve piyasa.
- **Yayınlama:** Taranmış imajlar, tek komutla güncelleme ve hata durumunda otomatik geri dönüş.
- **Kurulum:** Boş bir Ubuntu sunucuyu hazırlayan Ansible playbook'u.

## Mimari

```mermaid
flowchart LR
    binance([Binance WebSocket]) --> ingestor --> kafka[(Kafka)] --> consumer
    ingestor -. hatalı mesaj .-> dlq[(DLQ)]
    consumer -. hatalı mesaj .-> dlq
    consumer --> postgres[(PostgreSQL)]
    consumer --> redis[(Redis)]
    postgres <--> airflow[Airflow: mumlar ve saklama]
    ingestor -. ölçümler .-> prometheus
    consumer -. ölçümler .-> prometheus
    prometheus --> grafana[Grafana]
    postgres --> grafana
    prometheus --> alertmanager[Alertmanager] --> eposta([E-posta])
```

| Katman | Teknoloji |
|---|---|
| Veri toplama | Python, asyncio, WebSocket |
| Mesajlaşma | Redpanda (Kafka API) |
| Depolama | PostgreSQL 15, Redis 8 |
| Zamanlanmış işler | Airflow 3.4 |
| İzleme | Prometheus, Alertmanager, Grafana, cAdvisor |
| Kurulum ve yayınlama | Ansible, GitHub Actions, GitHub Container Registry |
| Kalite | pytest, promtool, pip-audit, Trivy, ansible-lint |

## Kurulum

En az 6 GB RAM ve 30 GB boş disk gerekir.

**Boş Ubuntu sunucu:** Docker dahil her şeyi Ansible kurar. Adımlar [docs/kurulum.md](docs/kurulum.md) belgesindedir.

**Docker Compose v2 kurulu makine:** Depoyu alın, parolaları üretin:

```bash
git clone https://github.com/Talha8273/Data_Platform.git && cd Data_Platform
mkdir -p secrets && chmod 700 secrets
for name in postgres market_db grafana_db redis smtp; do
  openssl rand -base64 24 > "secrets/${name}_password.txt"
done
cp .env.example .env && chmod 600 .env
```

`.env` dosyasında `ADMIN_PASSWORD` değerini belirleyip başlatın:

```bash
docker compose up -d --build
```

Yaklaşık 10 dakika sonra denetleyin:

```bash
bash scripts/smoke_test.sh
```

## Yapılandırma

`.env` dosyasındaki değişkenler:

| Değişken | Açıklama |
|---|---|
| `ADMIN_PASSWORD` | Grafana, Airflow ve Kafka UI için `admin` parolası. Zorunlu, en az 12 karakter önerilir |
| `BIND_ADDR` | Grafana, Airflow ve Kafka UI'nin dinlediği adres. Varsayılan `127.0.0.1` |
| `APP_VERSION` | Çalışan uygulama sürümü. Güncelleme betiği yazar; boşsa yerelde derlenen imaj kullanılır |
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

## Proje yapısı

```
├── services/
│   ├── ingestor/        Binance → Kafka
│   └── consumer/        Kafka → PostgreSQL, Redis
├── dags/                Airflow görevleri
├── config/              Servis yapılandırmaları
├── ansible/             Sunucu kurulumu
├── scripts/             Güncelleme, yedek, sağlık kontrolü, denetimler
├── tests/               SQL, betik, alarm kuralı ve site testleri
├── docs/                Belgeler
├── site/                Tanıtım sitesi
└── docker-compose.yml
```

## Testler

```bash
pip install flake8 pytest pyyaml -r services/consumer/requirements.txt -r services/ingestor/requirements.txt
flake8 .
python scripts/check_platform.py
python -m pytest
```

SQL testleri `PG_TEST_DSN` tanımlı değilse atlanır. Tüm denetimler her pull request'te GitHub Actions üzerinde çalışır.

## Belgeler

- [Sunucu kurulumu](docs/kurulum.md): boş Ubuntu'yu Ansible ile kurma
- [Yayınlama](docs/yayinlama.md): sürüm çıkarma, güncelleme, geri alma
- [İşletim kılavuzu](docs/isletim.md): yedek, geri yükleme, alarmlar, parola değişikliği
- [Olaylar ve kesinti denemeleri](docs/olaylar.md): yaşanan sorun, inceleme ve dayanıklılık sonuçları
- [Tasarım kararları](docs/tasarim.md): seçimlerin gerekçeleri ve bilinen sınırlamalar
- [Tanıtım sitesi](docs/site.md): site dosyaları, veri yenileme ve hesaplar

## Lisans

[MIT](LICENSE)
