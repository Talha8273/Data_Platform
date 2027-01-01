# Tanıtım Sitesi

`site/` klasörü GitHub Pages'te yayınlanan statik sitedir. Derleme adımı ve kütüphane yoktur; platformun çalışmasını etkilemez.

| Dosya | İçerik |
|---|---|
| `index.html`, `en/index.html` | Ana sayfa: oynatılabilen fiyat kartları, fiyat paneli, dönem özeti, oynaklık, çift kıyaslama, korelasyon, yoğun saatler ve günlük tablo |
| `altyapi.html`, `en/infrastructure.html` | Tıklanabilir şema, bir işlemin adımları, kayıt hızı, servis durdurma benzetimi, sağlık panosu, kurallar, araçlar tablosu, yayın adımları, kapsam |
| `js/kayit.js` | Ana sayfanın girişi: veriyi okur, seçimleri ve adresi yönetir, diğer bölümleri çizdirir |
| `js/oynatici.js` | Fiyat kartları ve kaydı oynatma |
| `js/fiyat.js`, `js/oynaklik.js`, `js/saatler.js` | Fiyat paneli, oynaklık ve yoğun saatler grafikleri |
| `js/kiyas.js` | Çift kıyaslama: yüzde değişim grafiği ve çubukla gösterilen ölçüler |
| `js/metrik.js` | Dönem özeti ve korelasyon |
| `js/takvim.js` | Tarih aralığı seçici |
| `js/metin.js` | Türkçe ve İngilizce metinler |
| `js/zaman.js`, `js/bicim.js` | Türkiye saatine göre zaman hesapları; sayı ve fiyat biçimleri |
| `js/veri.js` | Veri satırlarına ad verir; dönem kesme ve dilimleme |
| `js/cizim.js`, `js/imlec.js` | SVG çizim araçları; grafiklerde fare, dokunma ve klavye |
| `js/sayfa.js` | Ortak sayfa işleri ve veri dosyası okuma |
| `js/benzetim.js` | Servis durdurma benzetimi |
| `js/yolculuk.js` | Bir işlemin adımları; mesaj biçimleri servis kodundan alınmıştır |
| `js/yayin.js` | Yayın adımları; sırası [yayinlama.md](yayinlama.md) ve `update.sh` ile aynıdır, onlar değişirse bu da güncellenir |
| `js/hiz.js` | Kayıt hızı bölümü |
| `js/pano.js` | Sağlık panosu; dört grafik aynı anı gösterir |
| `js/dil.js` | Dil değişince aynı bölümü ve seçimleri korur |
| `js/harita.js` | Mimari şeması; README'deki şema değişirse bu da güncellenir |
| `veri/piyasa.json` | Grafiklerin verisi |
| `sql/ozet.sql` | Bu veriyi üreten sorgu |
| `veri/hiz.json`, `sql/hiz.sql` | Kayıt hızı bölümünün verisi ve sorgusu |
| `veri/saglik.json`, `scripts/health_data.py` | Sağlık panosunun verisi ve bu veriyi Prometheus'tan alan betik |
| `yazi/` | Barlow yazı tipi (SIL Open Font License) |

Türkçe sayfada yapılan metin değişikliği İngilizce sayfaya da yazılır. `tests/test_site_pages.py` iki dilin aynı yapıda olduğunu, bağlantıların ve modüllerin var olduğunu, güvenlik kuralının (CSP) durduğunu denetler; `tests/test_site_sql.py` sorguları sınar.

## Bilgisayarda açma

```bash
python3 -m http.server 8765 --bind 127.0.0.1 --directory site
```

Site `http://localhost:8765` adresinde açılır. Dosyaya çift tıklamak yetmez; tarayıcı veri dosyasını bu şekilde okutmaz.

## Veriyi yenileme

Sorgular yalnızca okuma yetkisi olan `grafana_reader` rolüyle çalışır. İlki son 100 günü özetler ve tek bir JSON dosyası üretir. Sunucuda:

```bash
curl -fsSL https://raw.githubusercontent.com/Talha8273/Data_Platform/main/site/sql/ozet.sql | docker exec -i dp-postgres psql -U grafana_reader -d postgres -v ON_ERROR_STOP=1 -qAt > ~/piyasa.json
```

Kayıt hızı ayrı bir dosyadır ve `stock_ticks` tablosundaki son 7 günden gelir:

```bash
curl -fsSL https://raw.githubusercontent.com/Talha8273/Data_Platform/main/site/sql/hiz.sql | docker exec -i dp-postgres psql -U grafana_reader -d postgres -v ON_ERROR_STOP=1 -qAt > ~/hiz.json
```

`ozet.sql`, v1.5.0 ile gelen `source` alanını kullanır. Geçmiş kayıttan tamamlanan mumların sayısı `tamamlanan_mum` değerinde verilir ve sayfada yazılır; işlem sayısı ve hacim bu mumları da içerir.

Sağlık panosunun verisi Prometheus'tan gelir. Betik yalnızca sunucunun kendi içindeki `127.0.0.1:9090` adresini okur:

```bash
curl -fsSL https://raw.githubusercontent.com/Talha8273/Data_Platform/main/scripts/health_data.py | python3 - > ~/saglik.json
```

Prometheus ölçümleri varsayılan olarak 15 gün saklar; daha eskisi alınamaz.

Dosyalar `site/veri/` klasörüne konur. İçindeki `ornek` değeri `true` ise sayfada "Örnek veri" yazar; sorgu bu değeri `false` üretir.

Hesapları denemek için örnek veri de üretilebilir: `python3 scripts/sample_data.py`, `site/veri/` içindeki gerçek dosyaların üzerine yazar; deneme bitince `git restore site/veri` ile geri alınır. Aynı komut hep aynı dosyayı verir. Örnek veri 28 Eylül - 27 Aralık 2026 arasını (91 gün) kesintisiz kapsar. İçine cevabı bilinen değerler konmuştur, sayfadaki hesaplar bunlarla karşılaştırılır:

| Çift | 1 gün | 1 hafta | 1 ay | 3 ay | Bütün kayıt | En düşük / en yüksek (3 ay) |
|---|---|---|---|---|---|---|
| BTC/USDT | +%1 | -%3 | +%5 | +%8 | +%12 | 80.000 / 100.000 |
| ETH/USDT | +%1,5 | -%4 | +%6 | +%10 | +%15 | 2.700 / 3.600 |
| USDT/TRY | +%0,05 | +%0,4 | +%1,5 | +%4,5 | +%4,6 | - |
| PAXG/TRY | -%0,5 | +%2 | +%3 | +%12 | +%12,5 | - |

Hacim, işlem sayısının sabit bir tutarla çarpımıdır: BTC 800 USDT, ETH 500 USDT, USDT 20.000 TRY, PAXG 15.000 TRY. En yoğun saat 17:00-18:00, dakikada yaklaşık 2.000 işlemdir. BTC ile ETH'nin korelasyonu bütün kayıtta 0,82'dir. Kayıt hızında ortanca 0,7 saniye, 1 saniyeye kadar yazılanların oranı %80'dir. Sağlık panosunda son 5 günün 10:00-16:00 arası vardır; en yoğun an 27 Aralık 15:00, saniyede 400 mesaj ve 120 bekleyendir.

## Hesaplar

- Veri 15 dakikalık dilimlerde tutulur. Saatler Türkiye saatidir.
- Dört sembolün hiçbirinde 5 dakikadan uzun süre mum yoksa bu aralık boşluk sayılır. Tek sembolün eksik dakikası boşluk değildir; o dakikada işlem olmamış olabilir.
- **Oynaklık:** Art arda gelen iki mumun kapanışından `r = ln(sonraki / önceki)` hesaplanır. Saatlik değer `sqrt(toplam(r²) / dakika)` olur; `dakika`, bu mumlar arasında geçen süredir. Seyrek işlem gören çiftte işlemsiz dakikalar böylece hesaba girer. Kayıt boşluğunun iki yanındaki fiyatlar karşılaştırılmaz; 30 dakikadan az kaydı olan saat çizilmez.
- **Zaman ekseni:** 45 güne kadar olan dönemlerde bir saatten uzun boşluklar sabit genişlikte dar bir bantla çizilir ve süresi bandın üstüne yazılır. Bantlar toplamda grafiğin en çok %30'unu kaplar. Daha uzun dönemlerde eksen gerçek orandadır.
- **Dönem değişimi:** Dönemin son fiyatı başlangıç fiyatıyla karşılaştırılır. Başlangıç, dönemden önceki son kapanıştır; o kapanış 12 saatten eskiyse dönemin ilk açılış fiyatı kullanılır. Kayıt yeterince uzun değilse 1 ay ve 3 ay kilitli görünür, veri uzadıkça kendiliğinden açılır.
- **Aralık seçimi:** Grafikte sürüklenen iki noktanın değişimi, iki dilimin kapanışları arasındadır.
- **İşlem hacmi:** Her dakikalık mumda `miktar * (en yüksek + en düşük + kapanış) / 3`, sonra toplam. Mumda işlem tutarı saklanmadığı için yaklaşıktır. Çiftin sağındaki para birimindedir, bu yüzden USDT ve TRY hacimleri doğrudan karşılaştırılmaz.
- **Ortalama işlem:** Dönemin hacmi bölü alım satım sayısı. Birkaç çok büyük işlem bu değeri yukarı çeker.
- **Kayıt hızı:** Toplam `consumed_at - event_time`, yolda `ingest_time - event_time`, içeride `consumed_at - ingest_time`. `consumed_at` yazma işleminin başladığı andır; satırın kaydı bundan kısa süre sonra tamamlanır. Süreler 10 milisaniyeye yukarı yuvarlanır. "Yolda" süresi iki makinenin saat farkından etkilenir ve bu yüzden eksi çıkabilir. İşlem anından 2 saniyeden daha önce alınmış görünen satırlar hesaba girmez; bunlar sunucu saati geri kaldığında oluşur ([olay kaydı](olaylar.md)). Daha küçük kaymalar ayıklanamaz, bu yüzden veri yenilenmeden önce `chronyc -n sources` çıktısındaki farklara bakılır. Kesinti sonrası Kafka'da bekleyen işlemler de hesaba girer; 10 dakikadan uzun süreler 10 dakika sayılır.
- **Kıyaslama:** Her çift için `kapanış / dönem başlangıcı - 1`. Çiftler veri dosyasından okunur; dosyaya yeni çift eklenirse listede kendiliğinden görünür.
- **Kıyaslama ölçüleri:** Her çift için seçili dönemde tek değer hesaplanır. İşlem hızı `işlem sayısı / kaydın açık olduğu dakika`, işlem sıklığı `en az bir işlem olan dakika / kaydın açık olduğu dakika`, fiyat aralığı `en yüksek / en düşük - 1` olur. Oynaklık, oynaklık grafiğiyle aynı hesaptır.
- **Ortalama işlem tutarı:** `hacim / işlem sayısı`. USDT ile ölçülen çiftlerin hacmi, aynı 15 dakikalık dilimin USDT/TRY kapanışıyla liraya çevrilir; o dilimde USDT/TRY fiyatı yoksa dilim hesaba girmez.
- **Korelasyon:** Pearson. 15 dakikalık kapanışlardan `r = ln(sonraki / önceki)` hesaplanır; iki çiftin de ölçümü olan dilimler kullanılır. 30'dan az ortak ölçüm varsa değer yazılmaz. En yüksek değer 0,3'ün altındaysa "belirgin birlikte hareket yok" yazılır; bu eşik bir tercihtir.
- **Yorum kutuları:** Cümleler seçili dönemin verisinden üretilir, tahmin içermez. Oynaklık kutusundaki değer `karekök(r² toplamı / dakika)`, para karşılığı bu değerin son fiyatla çarpımıdır. Korelasyon kutusunda 0,7 ve üstü "güçlü", 0,3-0,7 "kısmen", -0,3 ve altı "ters" sayılır; eşikler bir tercihtir. Yazı tura notu, bağ belirgin değilken aynı yön oranı %45-%55 arasındaysa yazılır. "Aynı yön" oranı, iki fiyatın da değiştiği 15 dakikalık dilimlerden hesaplanır.
- **Dönem özeti:** En düşük ve en yüksek, dönemdeki 15 dakikalık dilimlerin en düşük ve en yüksek fiyatıdır. Ortalama, dilim kapanışlarının ortalamasıdır; işlem büyüklüğüyle ağırlıklandırılmaz. Bir gündeki hareket, her gün için `en yüksek / en düşük - 1` değerlerinin ortancasıdır; 1 saatten az kaydı olan gün sayılmaz.
- **Yüzde değişim grafiği:** `kapanış / önceki dilimin kapanışı - 1`. İki günden uzun sürede dilim 1 gün, kısa sürede 1 saattir. Önceki dilim yoksa sütun çizilmez.
- **Uzun süre:** 45 günden uzun aralıkta grafikler günlük çizilir ve bir günden kısa boşluklar taranmaz.
- **Saatlere göre yoğunluk:** İşlem sayısı, o saatte verisi olan dakikaya bölünür. Verisi 30 dakikadan az olan saat kullanılmaz. Ortanca en az 3 gün varsa çizilir.
- **Sağlık panosu:** Değerler 2 dakikada bir alınır. Gelen ve yazılan, son 2 dakikanın saniyelik ortalamasıdır. Gecikme, mesajın Ingestor'a gelişinden kaydın onaylanmasına kadar geçen sürenin son 5 dakikadaki p95 değeridir ve ölçüm aralıklarından (1, 2, 5 saniye) tahmin edilir, yani yaklaşıktır. Kayıt hızı bölümü ise süreyi Binance'teki işlem anından ölçer, bu yüzden iki değer aynı değildir. Prometheus'un ölçümü olmayan süre boşluk sayılır; sunucu açıkken Binance bağlı değilse ve mesaj gelmiyorsa o süre de boşluktur. Ortancanın 3 katını aşan gecikme grafiğin tepesinde üçgenle gösterilir, gerçek değeri imleçle okunur. Ölçüm 300 saniyede biter; oraya dayanan değer "5 dakikadan uzun" yazılır. Yorumdaki "olağan" değer ortancadır.
- **Fiyat kartları:** Sayfa kaydın son anıyla açılır. Oynatılacak dönem seçilir; hepsi kaydın son anında biter. Yüzde, seçilen dönemin başındaki fiyata göredir ve fiyat panelindeki aynı dönemle eşittir. Hacim, gösterilen andan önceki 24 saatin toplamıdır; kaydın ilk 24 saatinde "–" yazılır. Çizgilerin dikey ölçeği her kartta ayrıdır. Kayıt kapalıyken son bilinen fiyat soluk gösterilir.

## Benzetim

Benzetim sunucuya bağlanmaz ve mesaj sayıları temsilîdir. Zaman 10 kat hızlıdır. Kuralları [tasarim.md](tasarim.md), [olaylar.md](olaylar.md) ve alarm kurallarından gelir; bunlar değişirse `js/benzetim.js` de güncellenir.

| Kapatılan | Sonuç |
|---|---|
| Binance veya Ingestor | O sıradaki işlemler alınmaz |
| Kafka | Ingestor mesajları 30 saniye tutar, sonra düşürür |
| Consumer veya PostgreSQL | Mesajlar Kafka'da bekler; 1 günlük sınır gösterilmez |

## Yayınlama

`.github/workflows/pages.yml`, main dalında `site/` değişince çalışır. Paketleme işi yalnızca depoyu okur; Pages'e yazma yetkisi yalnızca yayın işindedir.

Action'lar commit özetiyle sabitlenmiştir: `actions/checkout` v7.0.1, `actions/upload-pages-artifact` v5.0.1, `actions/deploy-pages` v5.0.1.

İlk yayından önce GitHub'da **Settings → Pages → Build and deployment → Source** değeri **GitHub Actions** yapılır.
