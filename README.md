# DigiBarkodlu Satış

Çok işletmeli, çok şubeli barkodlu hızlı satış sistemi.

| Klasör | Ne işe yarar |
|---|---|
| `masaustu/` | Windows kasa programı (Electron + SQLite). İnternetsiz de satış yapar. |
| `sunucu/` | PHP + MySQL merkez: eşitleme API'si, yönetim paneli, kurulum sihirbazı, program güncellemeleri. |

Kurulum ve sürüm yayınlama: [KURULUM.md](KURULUM.md)

## Geliştirme

```
cd masaustu
npm ci
npm start              # programı açar ("Sunucusuz dene" ile hazır ürünler gelir)
npm test               # kasa testleri
npm run test:sunucu    # sunucu + eşitleme testleri (php ve MySQL/MariaDB gerekir)
npm run derle          # cikti/ içine Windows kurulum dosyası
```

`test:sunucu`, 127.0.0.1 üzerindeki MySQL'e `TEST_DB_KULLANICI` / `TEST_DB_SIFRE` ile bağlanır ve geçici bir veritabanı açıp siler.

## Bilinmesi gereken kurallar

- Para **kuruş**, miktar **binde bir** (1 adet = 1000) tam sayı olarak saklanır.
- Kasa her işlemi önce kendi veritabanına ve `kuyruk` tablosuna yazar, sonra sunucuya gönderir. Olay kimliği aynıysa sunucu ikinci kez işlemez.
- Stok mutlak değer değil **fark** olarak gönderilir; sayım sırasında başka kasada yapılan satış kaybolmaz.
- Sunucuda işletme verisine yazan her şey `inc/veri.php` içindeki `Isletme::islem()` üzerinden geçmelidir; kasaların değişiklik kaçırmaması buna bağlıdır.
- Program adı `masaustu/marka.json`, simge `masaustu/kaynak/icon.png` ve `masaustu/src/ui/simge.png` dosyasındadır.
