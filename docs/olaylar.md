# Olaylar ve Kesinti Denemeleri

## 25 Aralık 2026: Binance verisi durdu

**Etki:** 16:40 dolayında yeni işlem gelmedi. Kaydedilmiş veri etkilenmedi. Bu aralıktaki işlemler geri getirilemez.

**Belirti:** `IngestorDisconnected` ve `NoRowsInserted` alarmları etkinleşti. Güncelleme betiği, ön kontrol hata bulduğu için hiçbir şeyi değiştirmeden durdu.

**İnceleme**

| Bakılan | Sonuç | Anlamı |
|---|---|---|
| `docker logs dp-ingestor` | `SSL: WRONG_VERSION_NUMBER` | Karşı taraf TLS konuşmuyor |
| `getent ahostsv4 stream.binance.com` | Geçerli genel adresler döndü | DNS'te sorun görünmüyor |
| `curl https://www.google.com` | 200 | İnternet çalışıyor |
| `curl http://stream.binance.com:9443` | İnternet sağlayıcısının uyarı sayfasına 307 yönlendirmesi | Bağlantı yolda kesiliyor |

**Neden:** Sunucu kapatılıp başka bir ağda açılmıştı. Yeni ağdaki içerik filtresi Binance'i engelliyordu. Kodda veya sunucuda hata yoktu.

**Çözüm:** Filtrenin bulunmadığı ağa dönmek. Ingestor en çok bir dakika arayla yeniden denediğinden elle işlem gerekmez.

**Çıkarılan ders:** Bağlantı hatasında önce ağ yolu denetlenir. Güncelleme öncesindeki ön kontrol, ağ sorununun yeni sürümün hatası sanılmasını önledi.

## 30 Aralık 2026: Veri boşlukları ve geri kalan saat

**Etki:** Gün içinde 70, 48 ve 63 dakikalık üç veri boşluğu oluştu. Ayrıca 763.110 işlemin 47.591'i (%6) yanlış alınma saatiyle kaydedildi. Fiyatlar ve mumlar etkilenmedi; bunlar Binance'in işlem saatini kullanır.

**Belirti:** Sağlık kontrolü "mum boşluğu var" uyarısı verdi.

**İnceleme**

| Bakılan | Sonuç | Anlamı |
|---|---|---|
| Prometheus'ta `ws_connected` | Boşluklarda hiç ölçüm yok | Bağlantı kopmadı, sunucu çalışmıyordu |
| `ingest_time - event_time` | En çok 62 dakika eksi | Sunucu saati geri kalmıştı |
| `journalctl -u chrony` | `System clock was stepped by 3740 seconds` | Saat sonradan düzeltildi |

**Neden:** Sanal makine duraklatıldı. Devam ettiğinde saati kaldığı yerden ilerledi; `chrony` farkı bir seferde 3,5, bir seferde 4,5 dakika sonra düzeltti.

**Çözüm:** Ana makinenin fişe takılıyken uykuya geçmesi kapatılır. Kayıt hızı sorgusu, alınma saati işlemden 2 saniyeden fazla önce görünen satırları saymaz. Eksik mumlar `market_backfill` göreviyle Binance'in geçmiş kaydından tamamlanır.

**Çıkarılan ders:** Süre ölçümü saatin doğruluğuna bağlıdır. Olamayacak değerler (eksi süre) sonuca katılmadan önce araştırılır.

## Kesinti denemeleri

Denemeler, sahte veri akışıyla çalışan ayrı bir kopyada yapıldı.

| Deneme | Sonuç |
|---|---|
| Redis 6 saniye durduruldu, ardından PostgreSQL yeniden başlatıldı | Kayıp ve tekrar yok; consumer kendiliğinden devam etti |
| Kafka 45 saniye donduruldu | 314 mesaj kayboldu, `MessagesDropped` alarmı etkinleşti |
| Üç yedek aynı anda başlatıldı | Sırayla çalıştı, hata yok |
| Veritabanı yedekten geri yüklendi | Yedekten sonraki işlemler Kafka'dan geri okundu, boşluk yok |

Kafka 30 saniyeden uzun durursa bekleyen mesajlar düşer. Bu bilinen bir sınırlamadır; alarm bunu görünür kılar.
