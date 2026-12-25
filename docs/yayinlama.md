# Yayınlama

## İş akışı

```
git tag v1.0.0 ──► GitHub Actions
                     1. Testler ve denetimler
                     2. İmajların derlenmesi
                     3. Güvenlik taraması (Trivy)
                     4. GitHub Container Registry
                                │
                                │  imajı sunucu çeker
                                ▼
sunucu: bash scripts/update.sh v1.0.0
  ön kontrol ─► indirme ─► yedek ─► geçiş ─► smoke test ─► tamam
                                                 │
                                                 └─ hata ─► önceki sürüm
```

GitHub sunucuya bağlanmaz. Yayınlamak ile kurmak ayrı adımlardır: etiket imajı yayınlar, sunucu ancak betik çalıştırıldığında değişir.

## Sürüm çıkarma

Değişiklik main dalına alındıktan ve CI başarılı olduktan sonra:

```bash
git switch main && git pull
git tag v1.0.0
git push origin v1.0.0
```

- Etiket `v1.2.3` biçiminde olmalı ve main dalındaki bir commit'i göstermelidir.
- Yayınlanmış bir etiket değiştirilmez; düzeltme yeni bir numarayla çıkarılır.
- İmajlar `ghcr.io/talha8273/data_platform-ingestor` ve `ghcr.io/talha8273/data_platform-consumer` adlarıyla yayınlanır.

Depo herkese açık olduğundan paketler de herkese açıktır; sunucuda GitHub parolası gerekmez. Yayın işi `denied` hatasıyla durursa GitHub'da **Re-run failed jobs** ile yeniden çalıştırın; yeni bir paket ilk kez oluşturulurken görülebilir.

## Sunucuyu güncelleme

```bash
bash scripts/update.sh v1.0.0
```

Betik yaklaşık 3 dakika servislerin oturmasını bekler, sonra smoke test'i en çok 3 kez dener. Saatlik smoke test 41. dakikada çalıştığından güncellemeyi bu dakikaya denk getirmeyin; gereksiz alarm e-postası gelebilir.

Şu durumlarda hiçbir şey değiştirmeden durur:

- Sürüm bulunamıyor veya imajları indirilemiyor.
- Sunucuda kaydedilmemiş dosya değişikliği var.
- Smoke test güncellemeden önce de hata veriyor.
- Veri tutan bir servisin imajı değişiyor.
- Yedek alınamıyor.

Güncellemeden sonra sunucudaki depo main dalında değil, kurulu sürümün etiketinde durur. Sonraki güncellemelerde `git pull` gerekmez.

### v1.2.0 ve öncesinden geçiş

v1.3.0 ile Nginx kaldırıldı ve Grafana'ya veritabanını yalnızca okuyan bir kullanıcı eklendi. v1.2.0 ve öncesindeki betik kaldırılan servisi tanımadığından güncellemeyi geri alır. Bu geçiş bir kez yeni parola üretilerek ve yeni sürümün betiğiyle yapılır:

```bash
openssl rand -base64 24 > secrets/grafana_db_password.txt
git fetch --tags
git show v1.3.0:scripts/update.sh > scripts/update-yeni.sh
bash scripts/update-yeni.sh v1.3.0
rm scripts/update-yeni.sh
```

## Geri alma

Yeni sürüm smoke test'ten geçemezse betik kodu, ayarları ve imajları kendiliğinden önceki hâline getirir ve 1 koduyla çıkar. Bağlantı koparsa da geri döner.

Sonradan fark edilen bir sorunda önceki sürüm aynı komutla kurulur:

```bash
bash scripts/update.sh v1.0.0
```

Geri alma veritabanını yedekten yüklemez; güncellemeden sonra gelen veriler korunur. Veri bozulduysa [işletim kılavuzundaki](isletim.md#geri-yükleme) geri yükleme adımları uygulanır.

### Elle geri dönüş

Smoke test zaten hatalıysa veya otomatik dönüş tamamlanamadıysa `.env` dosyasındaki `APP_VERSION` değerini istenen sürüme getirin ve:

```bash
git checkout v1.0.0
docker compose up -d --no-build
bash scripts/smoke_test.sh
```

## Veri tutan servisler

PostgreSQL, Redpanda, Airflow, Grafana ve Prometheus yeni sürüme geçince verilerinin biçimini değiştirebilir; eski imaj bu veriyi açamayabilir. Günlük yedek de yalnızca PostgreSQL'i kapsar. Bu nedenle betik bu imajlar değiştiğinde durur.

Böyle bir sürümde ilgili servis durdurulup volume'ü kopyalanır. Grafana örneği:

```bash
docker compose stop grafana
docker run --rm -v "$(docker volume ls -q | grep grafana_data)":/veri:ro -v "$PWD/backups:/yedek" postgres:15.20 tar czf /yedek/grafana.tgz -C /veri .
git fetch --tags && git checkout v1.1.0
docker compose up -d --no-deps --force-recreate grafana prometheus alertmanager
bash scripts/update.sh v1.1.0
```

Yeni imaj ayrı bir volume kullanıyorsa eski veri değişmez ve otomatik geri dönüş güvenlidir. Yalnızca bu durumda, sürüm notu belirtiyorsa, servise izin verilir:

```bash
ALLOW_IMAGE_CHANGE=<servis> bash scripts/update.sh <sürüm>
```

### Airflow 3'e geçiş

v1.4.0, Airflow 3'ü ayrı bir volume ile kurar:

```bash
ALLOW_IMAGE_CHANGE=airflow bash scripts/update.sh v1.4.0
```

Airflow'un eski çalışma geçmişi yeni arayüzde görünmez; mumlar etkilenmez. Yeni sürüm birkaç gün sorunsuz çalıştıktan sonra eski volume `docker volume rm data_platform_lab_airflow_home` ile silinebilir; ad `docker volume ls` çıktısındaki gibi yazılır.

PostgreSQL'in ana sürüm değişikliği (15 → 16) bu yolla yapılamaz; yedek alıp yeni sürüme geri yüklemek gerekir.
