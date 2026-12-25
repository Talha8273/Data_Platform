# Sunucu Kurulumu

Ansible, boş bir Ubuntu sunucuyu platformu çalıştırır hâle getirir. Sunucunun kendi üzerinde çalışır; başka bir bilgisayar gerekmez.

## Gereksinimler

- Ubuntu 24.04 veya 26.04, en az 6 GB RAM ve 30 GB boş disk
- `sudo` yetkisi olan, root olmayan bir kullanıcı
- İnternet erişimi

## Kurulum

Araçları kurun ve kurulacak sürümü indirin:

```bash
sudo apt-get update && sudo apt-get install -y ansible-core git
```

```bash
git clone --branch v1.1.0 https://github.com/Talha8273/Data_Platform.git ~/Data_Platform && cd ~/Data_Platform
```

Kurulumu başlatın. Komutun başına `sudo` yazılmaz; parola komut çalışınca sorulur:

```bash
ansible-playbook --ask-become-pass ansible/site.yml
```

Yaklaşık 10 dakika sonra oturumu kapatıp yeniden açın (Docker yetkisi yeni oturumda etkinleşir) ve denetleyin:

```bash
cd ~/Data_Platform && bash scripts/smoke_test.sh
```

Arayüzlerin `admin` parolası rastgele üretilir ve `.env` dosyasındaki `ADMIN_PASSWORD` satırındadır. Alarm e-postaları için [işletim kılavuzundaki](isletim.md#e-posta-bildirimi) adımları uygulayın.

## Ne yapar?

| Adım | Var olan kurulumda |
|---|---|
| Docker, cron, chrony ve curl kurar | Çalışan bir Docker varsa onu değiştirmez |
| Kullanıcıyı `docker` grubuna ekler | Değişmez |
| Saat ayarını yazar; Hyper-V'de saati ana makineden okur | Aynıysa değişmez |
| Parolaları ve `.env` dosyasını oluşturur | **Üzerine yazmaz**; yalnızca klasörlerin ve `.env` dosyasının izinlerini kısıtlar |
| Yedek ve sağlık kontrolü görevlerini ekler | Betiği çalıştıran bir satır varsa ona dokunmaz |
| Platformu başlatır | Tüm servisler çalışıyorsa dokunmaz |

Kurulum yarıda kalırsa aynı komut yeniden çalıştırılır; tamamlanan adımlar atlanır. Sürüm değiştirmek için playbook değil [update.sh](yayinlama.md) kullanılır.

## Değişiklikleri önceden görme

Kurulu bir sunucuda hiçbir şeyi değiştirmeden denetler:

```bash
ansible-playbook --ask-become-pass --check --diff ansible/site.yml
```

## Eski veriyi taşıma

Playbook boş bir veritabanıyla başlar. Bozulan bir sunucunun yerine kuruluyorsa yedek `backups/` klasörüne kopyalanıp [geri yükleme](isletim.md#geri-yükleme) adımları uygulanır. Bunun için yedeklerin başka bir makinede de bulunması gerekir.
