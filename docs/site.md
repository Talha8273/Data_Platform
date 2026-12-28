# Tanıtım Sitesi

`site/` klasörü GitHub Pages'te yayınlanan statik sitedir. Derleme adımı ve kütüphane yoktur; platformun çalışmasını etkilemez.

| Dosya | İçerik |
|---|---|
| `index.html`, `en/index.html` | Ana sayfa: kayıt oynatıcı, tahmin oyunu ve fiyat grafikleri |
| `altyapi.html`, `en/infrastructure.html` | Tıklanabilir şema, benzetim, gerçek arıza, kararlar, denemeler, sınırlar |
| `js/kayit.js` | Oynatıcı, tahmin oyunu ve grafikler |
| `js/benzetim.js` | Servis durdurma benzetimi |
| `js/dedektif.js` | Arıza sorusu |
| `js/harita.js` | Mimari şeması; README'deki şema değişirse bu da güncellenir |
| `veri/piyasa.json` | Grafiklerin verisi |
| `sql/ozet.sql` | Bu veriyi üreten sorgu |
| `yazi/` | Barlow yazı tipi (SIL Open Font License) |

Türkçe sayfada yapılan metin değişikliği İngilizce sayfaya da yazılır.

## Bilgisayarda açma

```bash
python3 -m http.server 8765 --bind 127.0.0.1 --directory site
```

Site `http://localhost:8765` adresinde açılır. Dosyaya çift tıklamak yetmez; tarayıcı veri dosyasını bu şekilde okutmaz.

## Veriyi yenileme

Sorgu yalnızca okur, son 30 günü özetler ve tek bir JSON dosyası üretir. Sunucuda:

```bash
curl -fsSL https://raw.githubusercontent.com/Talha8273/Data_Platform/main/site/sql/ozet.sql | docker exec -i dp-postgres psql -U postgres -d postgres -v ON_ERROR_STOP=1 -qAt > ~/piyasa.json
```

Dosya `site/veri/piyasa.json` yerine konur. İçindeki `ornek` değeri `true` ise sayfada "Örnek veri" yazar; sorgu bu değeri `false` üretir.

## Hesaplar

- Veri 15 dakikalık dilimlerde tutulur. Saatler Türkiye saatidir.
- Dört sembolün hiçbirinde 5 dakikadan uzun süre mum yoksa bu aralık boşluk sayılır. Tek sembolün eksik dakikası boşluk değildir; o dakikada işlem olmamış olabilir.
- **Oynaklık:** Art arda gelen iki dakikanın kapanışından `r = ln(sonraki / önceki)` hesaplanır. Saatlik değer `sqrt(toplam(r²) / adet)` olur. Boşluğun iki yanındaki fiyatlar karşılaştırılmaz; 30'dan az ölçümü olan saat çizilmez.
- **Saatlere göre yoğunluk:** İşlem sayısı, o saatte verisi olan dakikaya bölünür. Verisi 30 dakikadan az olan saat kullanılmaz. Ortanca en az 3 gün varsa çizilir.

- **Daireler:** Her çift kendi en yoğun 15 dakikasına göre büyür. Farklı çiftlerin daireleri birbiriyle karşılaştırılmaz.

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
