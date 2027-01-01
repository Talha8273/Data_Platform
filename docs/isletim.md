# İşletim Kılavuzu

## Zamanlanmış görevler

[Ansible kurulumu](kurulum.md) bu görevleri kendisi ekler. Elle kurulan sunucuda `crontab -e` ile eklenir:

```
7-57/10 * * * * cd /path/to/Data_Platform && bash scripts/backup_postgres.sh --if-due >> backups/backup.log 2>&1
41 * * * * cd /path/to/Data_Platform && bash scripts/smoke_test.sh --alert > backups/smoke.log 2>&1
```

Yedek görevi 10 dakikada bir çalışır, ancak son 20 saatte alınmış bir yedek varsa hiçbir şey yapmaz. Sunucu gece kapalı olsa da açıldıktan kısa süre sonra günün yedeği alınır.

## Sağlık kontrolü

`scripts/smoke_test.sh` servisleri, veri akışını, arayüzleri, güvenlik ayarlarını ve kaynakları denetler. Sistemde değişiklik yapmaz ve hata varsa 1 koduyla çıkar. `--alert` seçeneği hataları Alertmanager'a iletir; sunucunun ilk 15 dakikasında ve güncelleme sırasında kontrol atlanır.

## Panolar

| Pano | İçerik |
|---|---|
| Akış Sağlığı | Servisler, mesaj hızı, gecikme, hatalı mesajlar, bellek |
| Piyasa | Seçilen sembolün fiyatı, mum grafiği ve işlem sayısı |

Piyasa panosundaki mumlar 5 dakikada bir üretilir. `grafana_db_password.txt` değiştirilirse:

```bash
docker compose up -d --force-recreate postgres-init grafana
```

## Güncelleme

Yeni sürüm `bash scripts/update.sh v1.2.3` ile kurulur. Adımlar ve geri alma [yayinlama.md](yayinlama.md) belgesindedir.

## Yedek

`scripts/backup_postgres.sh`, sıkıştırılmış yedeği `backups/` klasörüne yazar, dosyanın tamamının okunabildiğini doğrular ve 7 günden eski yedekleri siler. Süre `KEEP_DAYS` ile değiştirilir. Seçeneksiz çalıştırıldığında her zaman yeni yedek alır; `--if-due` yalnızca son yedek 20 saatten eskiyse alır. Yedeklerin düzenli olarak başka bir makineye kopyalanması önerilir.

### Yedeği doğrulama

Yedek ayrı bir veritabanına yüklenir; canlı veri etkilenmez:

```bash
BACKUP=$(ls -t backups/postgres_*.dump | head -1)
docker exec dp-postgres createdb -U postgres restore_test
docker exec -i dp-postgres pg_restore -U postgres -d restore_test --no-owner < "$BACKUP"
docker exec dp-postgres psql -U postgres -d restore_test -c "SELECT count(*) FROM stock_ticks"
docker exec dp-postgres dropdb -U postgres restore_test
```

### Geri yükleme

Bu işlem canlı veritabanının üzerine yazar:

```bash
BACKUP=$(ls -t backups/postgres_*.dump | head -1)
docker compose stop consumer airflow
docker exec -i dp-postgres pg_restore -U postgres -d postgres --clean --if-exists --no-owner --single-transaction < "$BACKUP"
docker compose up postgres-init
docker exec dp-kafka rpk group seek market-trades-sink --to start -X brokers=kafka:29092
docker compose start consumer airflow
```

`rpk` satırı, consumer'ın Kafka'da duran son 24 saati baştan okumasını sağlar; yedekten sonra gelen işlemler böylece geri kazanılır. Daha önce kaydedilenler tekrar yazılmaz. Okuma bitene kadar Redis'teki fiyatlar eski görünür.

## Parola değiştirme

Grafana parolayı ilk kurulumda kaydeder. `.env` dosyasındaki `ADMIN_PASSWORD` değerini değiştirdikten sonra:

```bash
docker exec dp-grafana grafana cli admin reset-admin-password 'YENI_PAROLA'
docker compose up -d --force-recreate airflow kafka-ui
```

## Alarmlar

| Alarm | Koşul |
|---|---|
| ServiceDown | Bir servisin metrikleri 2 dakikadır okunamıyor |
| IngestorDisconnected | Binance bağlantısı 5 dakikadır kopuk |
| NoRowsInserted | 15 dakikadır PostgreSQL'e veri yazılmıyor |
| SymbolStale | Diğerleri akarken bir sembolden en az 2 saattir veri gelmiyor |
| ConsumerLagHigh | 5 dakikadır 10.000'den fazla mesaj bekliyor |
| DLQGrowing | 10 dakikada 100'den fazla hatalı mesaj |
| MessagesDropped | Kafka'ya veya DLQ'ya yazılamayan mesaj var |
| AirflowDown | Airflow yaklaşık 15 dakikadır çalışmıyor |
| ClockSkew | Sunucu saati Binance'ten 30 saniyeden fazla farklı |
| DiskAlmostFull | Disk kullanımı %80'in üzerinde |
| ContainerMemoryWillFillIn2Hours | Bir container bellek sınırına yaklaşıyor |
| BackupFailed | Yedek alınamadı |
| SmokeTestFailed | Saatlik sağlık kontrolü hata buldu |

### E-posta bildirimi

`.env` dosyasındaki SMTP değerlerini doldurun ve parolayı `secrets/smtp_password.txt` dosyasına yazın. Gmail için `smtp.gmail.com:587` adresi ve iki adımlı doğrulama açıkken oluşturulan bir uygulama parolası gerekir. Ardından:

```bash
docker compose up -d --force-recreate alertmanager
docker exec dp-alertmanager amtool alert add TestAlarm severity=info --alertmanager.url=http://127.0.0.1:9093
```

## Sunucu saati

Duraklatılan bir sanal makinenin saati geri kalabilir. Veri kaybolmaz, ancak mumlar gecikir. `chrony` büyük farkları varsayılan olarak yalnızca açılışta düzeltir; sürekli düzeltmesi için:

```bash
echo 'makestep 1 -1' | sudo tee /etc/chrony/conf.d/makestep.conf
sudo systemctl restart chrony
sudo chronyc makestep
```

Hyper-V üzerinde saat doğrudan ana makineden okunabilir. Bu yöntem duraklatma sonrasında saati kendiliğinden düzeltir, ancak birkaç dakika sürebilir ([olay kaydı](olaylar.md)):

```bash
echo 'refclock PHC /dev/ptp_hyperv poll 3 dpoll -2 offset 0 stratum 2 prefer trust' | sudo tee /etc/chrony/conf.d/hyperv.conf
sudo systemctl restart chrony
chronyc -n sources
```

Listede `#* PHC0` satırı görünmelidir. Ana makinenin saati otomatik eşitlenmeli ve sanal makinede zaman eşitleme hizmeti açık olmalıdır. Diğer satırlardaki fark ana makinenin internet saatine göre kaymasıdır; 50 ms'nin altında olmalıdır.

## Ağ engeli

Bazı ağlar Binance'e erişimi keser. Sağlık kontrolü bu durumda "Binance'e ulaşılamıyor" yazar. Sunucuda denetlemek için:

```bash
curl -sS -m 10 -o /dev/null -w '%{http_code}\n' https://stream.binance.com:9443/
```

`404` bağlantının açık olduğunu gösterir; `000` engeli veya internet kesintisini. Yeniden başlatmak gerekmez: açık bir ağa geçilince Ingestor kendiliğinden bağlanır, aradaki mumlar geçmiş kayıttan tamamlanır.

## Eksik mumları tamamlama

`market_backfill` görevi boşlukları kendiliğinden tamamlar. İlk kayıttan önceki günler de istenirse, örneğin son 90 gün:

```bash
docker exec dp-airflow airflow dags trigger market_backfill --conf '{"history_days": 90}'
```

Kaynağa göre mum sayısı:

```bash
docker exec dp-postgres psql -U postgres -c "SELECT source, count(*), min(bucket), max(bucket) FROM candles_1m GROUP BY 1"
```

## Disk kullanımı

Saniyede yaklaşık 45 işlemde `stock_ticks` günde 0,8 GB, 7 günde yaklaşık 6 GB yer kaplar. Container günlükleri 3 × 10 MB ile sınırlıdır.

## cAdvisor

Container adları `/run/containerd/containerd.sock` üzerinden okunur. Bellek paneli boşsa:

```bash
docker logs dp-cadvisor 2>&1 | grep "docker container factory"
```
