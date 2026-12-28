# Tanıtım Sitesi

`site/` klasörü GitHub Pages'te yayınlanan statik sitedir. Derleme adımı ve kütüphane yoktur; platformun çalışmasını etkilemez.

| Dosya | İçerik |
|---|---|
| `index.html`, `en/index.html` | Türkçe ve İngilizce metinler. Birinde yapılan değişiklik diğerine de yazılır |
| `js/grafik.js` | Grafikler ve günlük tablo |
| `js/harita.js` | Mimari haritasının animasyonu |
| `veri/piyasa.json` | Grafiklerin verisi |
| `sql/ozet.sql` | Bu veriyi üreten sorgu |
| `yazi/` | Barlow yazı tipi (SIL Open Font License) |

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

## Yayınlama

`.github/workflows/pages.yml`, main dalında `site/` değişince çalışır. Paketleme işi yalnızca depoyu okur; Pages'e yazma yetkisi yalnızca yayın işindedir.

Action'lar commit özetiyle sabitlenmiştir: `actions/checkout` v7.0.1, `actions/upload-pages-artifact` v5.0.1, `actions/deploy-pages` v5.0.1.

İlk yayından önce GitHub'da **Settings → Pages → Build and deployment → Source** değeri **GitHub Actions** yapılır.
