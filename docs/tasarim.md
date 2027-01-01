# Tasarım Kararları

## Veri akışı

**En az bir kez teslim, tekrarsız kayıt.** Consumer, Kafka konumunu ancak PostgreSQL ve Redis yazımı tamamlandıktan sonra onaylar. Aynı mesaj yeniden gelirse `(symbol, trade_id)` benzersiz indeksi ikinci kaydı engeller.

**Hatalı mesajlar.** Doğrulamadan geçmeyen mesajlar DLQ topic'ine yazılır. DLQ teslimi tamamlanmadan Kafka konumu onaylanmaz; teslim edilemezse consumer yeniden başlar ve mesajları tekrar okur. Veritabanının reddettiği satırlar, toplu kayıt ikiye bölünerek ayıklanır; geçerli satırlar kaybolmaz.

**Topic'lerin önceden oluşturulması.** `kafka-init`, topic'leri uygulamalardan önce oluşturur. Kafka verisi 1 gün veya bölüm başına 256 MB ile sınırlıdır; kalıcı kopya PostgreSQL'dedir.

## Kod düzeni

Her servis kendi klasöründe bir Python paketidir ve `python -m` ile başlar. Ortak kod yoktur; servisler birbirinden bağımsız derlenir.

| Dosya | `market_ingestor` | `market_consumer` |
|---|---|---|
| `config.py` | Ayarlar | Ayarlar ve parolalar |
| `metrics.py` | Prometheus ölçümleri | Prometheus ölçümleri |
| `ticks.py` | Binance mesajının doğrulanması | Kafka mesajının doğrulanması |
| Giriş | `stream.py`: WebSocket bağlantısı | `sink.py`: okuma, toplu kayıt ve onay |
| Çıkış | `publisher.py`: Kafka ve DLQ | `storage.py`: PostgreSQL ve Redis, `dlq.py` |
| Çalışma durumu | `state.py`, `health.py` | `runtime.py` |

## Mum üretimi

- Her sembol kendi son mumundan 15 dakika geriden başlanarak yeniden hesaplanır. Kesinti sonrası boşluklar bir sonraki çalışmada dolar ve bir sembolün gecikmesi diğerini etkilemez.
- Tamamlanmamış dakika yazılmaz.
- Geriye dönük hesap 6 günle sınırlıdır. Ham veri 7 gün saklandığından, silme sınırındaki eksik dakikalar tamamlanmış mumların üzerine yazılamaz.
- Sunucu kapalıyken oluşan boşlukları `market_backfill` görevi 30 dakikada bir Binance'in herkese açık geçmiş mumlarından tamamlar. Boşluk, hiçbir sembolün mumu olmayan dakikadır; tek sembolün işlemsiz dakikası boşluk sayılmaz.
- Boşluğun iki ucundaki dakikalar yarım kaydedilmiş olabileceği için onlar da yenilenir.
- `source` alanı mumun kaynağını gösterir: `live` platformun topladığı işlemlerden, `binance` geçmiş kayıttan gelir. `market_candles_1m`, `binance` kaynaklı mumun üzerine yazmaz.
- Her 1.000 dakika tüm sembollerle tek transaction'da yazılır. Görev yarıda kalırsa kalan kısım yine boşluk olarak görünür ve sonraki çalışmada tamamlanır.

## Saklama

- `stock_ticks` günde yaklaşık 4 milyon satır büyür. Silme işlemi 50.000 satırlık parçalarla, ayrı transaction'larda yapılır.
- Silme eşiği sunucu saati ile son işlem zamanının küçük olanına göre hesaplanır. Saatin yanlışlıkla ileri gitmesi canlı veriyi silmez.
- `event_time` indeksi `CONCURRENTLY` ile oluşturulur; consumer yazmaya devam eder. Yarıda kalmış geçersiz indeks bir sonraki çalışmada yenilenir.

## Ağlar

| Ağ | Amaç | İnternet |
|---|---|---|
| `frontend` | Arayüzler | Var |
| `backend` | Ingestor, Kafka ve Kafka UI | Var |
| `monitoring` | Prometheus, Alertmanager, Grafana, cAdvisor | Var |
| `metrics` | Prometheus'un uygulama metriklerini okuması | Yok |
| `data` | Veritabanları, Kafka, consumer ve veriyi okuyan arayüzler | Yok |

## Güvenlik

- Consumer ve Airflow, superuser yerine yalnızca kendi tablolarının sahibi olan `market_app` rolüyle bağlanır. Rol `postgres-init` tarafından kurulur.
- Grafana veritabanına `grafana_reader` rolüyle bağlanır. Rol yalnızca okuyabilir ve bir sorgu en çok 10 saniye sürer; panodaki bir hata veriyi değiştiremez. `market_app` rolünün sonradan oluşturduğu tablolara okuma yetkisi kendiliğinden verilir.
- Servis parolaları `secrets/` altındaki dosyalardan okunur.
- Tüm container'larda `no-new-privileges` etkindir; çoğunda Linux yetkileri tamamen kaldırılmıştır.
- Oturum açma özelliği olmayan Kafka, ingestor, Prometheus ve Alertmanager portları `BIND_ADDR` değerinden bağımsız olarak yerel adreste kalır.
- Docker soketi sunucuda tam yetki verebildiğinden hiçbir servise ayrıca bağlanmaz. Tek istisna, container bilgisini `/var/run` üzerinden okuyan cAdvisor'dır.

## Yayınlama

- Yayın, main'e her gönderimde değil sürüm etiketiyle yapılır. Sunucudaki kod, ayarlar ve imajlar aynı etiketi taşır; geri dönüşte hepsi birlikte geri alınır.
- Sunucu dışarıdan erişilebilir olmadığından imajları kendisi çeker. GitHub'da sunucuya ait hiçbir erişim bilgisi tutulmaz.
- Paketlere yazma yetkisi yalnızca yayın işindedir; pull request'ler bu yetkiyi almaz.
- Tarama, düzeltmesi yayımlanmış yüksek ve kritik açıklarda yayını durdurur. Düzeltmesi olmayan açıklar yapılacak bir işlem bulunmadığından sayılmaz.
- Trivy imajı özetiyle (digest) sabitlenmiştir; etiketi sonradan değiştirilen bir araç çalıştırılmaz.
- GitHub Actions adımları da etiketle değil commit özetiyle sabitlenmiştir: `actions/checkout` v7.0.1, `actions/setup-python` v7.1.0. Yeni sürüme elle geçilir.
- `setuptools` ve `wheel` yalnızca kurulumda gerekir ve bilinen açıklar taşır; imajlardan kaldırılır.
- Güncelleme betiği smoke test'ten önce 150 saniye bekler. Smoke test son işlemin 120 saniyeden yeni olmasını istediğinden, daha erken bakmak eski sürümün yazdığı veriyi yeni sürümün başarısı sayardı.
- Compose, içeriği değişen ayar dosyaları için container'ı yenilemez. Betik iki sürüm arasında ayarı değişen servisleri yeniden oluşturur, yeni sürümde bulunmayan servislerin container'larını kaldırır. Volume'lere dokunmaz.

## İzleme

- Bellek alarmı, geri kazanılabilir önbelleği saymayan `rss` değerini kullanır ve açılıştaki ısınmayı ayırt etmek için container'ın en az 1 saattir çalışıyor olmasını bekler.
- `AirflowDown` yalnızca cAdvisor container adlarını okuyabildiğinde değerlendirilir. cAdvisor son değeri zaman damgasıyla yayımladığından alarm yaklaşık 15 dakikada etkinleşir.
- `DLQGrowing` ve `MessagesDropped`, servislerden biri kapalıyken de hesaplanır.
- Airflow'un `/api/v2/monitor/health` adresi zamanlayıcı durduğunda da 200 döndürür. Sağlık kontrolü bu nedenle yanıtın içeriğini inceler.

## Kaynaklar

- Bellek sınırları yük altında ölçülen kullanıma göre belirlenmiştir. Servislerin toplam sınırı yaklaşık 7 GB'tır; ölçülen kullanım belirgin biçimde daha düşüktür.
- Airflow web sunucusu tek işçiyle çalışır. Her işçi kullanıldıkça yaklaşık 250 MB bellek tüketir.
- Airflow aynı anda en çok 2 görev çalıştırır; uzun süren saklama görevi mum üretimini bekletmez.
- Airflow oturum anahtarı her açılışta yeniden üretilir; yeniden başlatınca arayüze tekrar girilir.
- Airflow'un veritabanında yalnızca çalışma geçmişi bulunur; mumlar ve işlemler PostgreSQL'dedir. Airflow 3 bu nedenle eski veriyi dönüştürmek yerine kendi volume'üyle başlar. Eski volume değişmediğinden 2.x sürümüne geri dönülebilir.

## Kurulum

- Playbook sunucunun kendi üzerinde çalışır; ayrı bir yönetim makinesi veya SSH anahtarı gerekmez. Tek sunucu olduğundan rol ve envanter kullanılmaz.
- Yalnızca `ansible-core` ile gelen modüller kullanılır; ek koleksiyon indirilmez.
- Docker, Ubuntu'nun kendi deposundan kurulur. Çalışan bir Docker varsa paketleri çakışabileceğinden dokunulmaz.
- Parola dosyalarını container'lardaki farklı kullanıcılar okur. Dosyalar bu yüzden okunabilir bırakılır; erişimi yalnızca sahibine açık olan `secrets/` klasörü engeller.
- Kurulu platformun sürümünü playbook değiştirmez. Yedek ve geri dönüş yalnızca `update.sh` içinde olduğundan sürüm geçişinin tek yolu odur.

## Yedek zamanlaması

- Yedek sabit bir saate değil, son yedeğin yaşına bağlıdır. Sunucu her gün kapatıldığı için sabit saatteki görev hiç çalışmayabiliyordu.
- 20 saatlik eşik, sunucunun her gün biraz farklı saatte açılmasına izin verir ve smoke test'in 26 saatlik sınırının altında kalır.
- Başarısız yedek 10 dakika sonra yeniden denenir. `BackupFailed` alarmı bu nedenle 30 dakika sonra kendiliğinden kapanır; hata sürdükçe yenilenir.
- Aynı anda tek yedek çalışır. Güncelleme sırasındaki yedek, süren görevin bitmesini bekler; zamanlanmış görev ise beklemeden çıkar.

## Bilinen sınırlamalar

- Airflow `standalone` kipinde, SQLite ve basit parola dosyasıyla çalışır. Tek kullanıcılı, dışarıya kapalı bir sunucu için yeterlidir; üretim kurulumu değildir.
- Prometheus ve Alertmanager'da oturum açma yoktur; Kafka iç ağda parolasızdır.
- Yedekler aynı sunucuda tutulur.
- Consumer 1 günden uzun kapalı kalırsa Kafka'dan silinen mesajlar geri getirilemez.
- `orjson 3.13.0` için bildirilen dört açığın düzeltilmiş sürümü yoktur. Uygulama liste serileştirmediği ve `memoryview` okumadığı için ilgili kod yolları kullanılmaz; mesajlar yalnızca Binance'ten TLS ile alınır. İstisnalar `scripts/audit_requirements.sh` dosyasındadır.
