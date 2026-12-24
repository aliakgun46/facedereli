# DigiBarkodlu Satış - Kurulum

## 1. Sunucu (bir kez)

Gerekenler: PHP 8.1+, MySQL 5.7+ veya MariaDB 10.3+, **SSL (https)**.

1. Hosting panelinden boş bir veritabanı ve kullanıcısını oluşturun.
2. `sunucu` klasörünün **içindekileri** sitenize yükleyin (örnek: `kasa.siteniz.com`).
3. `https://kasa.siteniz.com/install/` adresini açın, bilgileri doldurup **Kur** deyin.
4. Sunucudan `install` klasörünü silin.
5. `https://kasa.siteniz.com/inc/config.php` ve `/logs/hata.log` adreslerini tarayıcıda deneyin; içerik görünmemeli. Nginx kullanan sunucularda `.htaccess` çalışmaz; `inc`, `logs`, `sql` ve `panel/sayfa` klasörlerini sunucu ayarından kapatın.

## 2. İşletme açma

1. `https://kasa.siteniz.com/panel/` adresine ana yönetici olarak girin.
2. **İşletmeler → Yeni işletme**: lisans bitişini, kasa sınırını ve işletme yöneticisini girin. Lisans anahtarı oluşur.
3. İşletme yöneticisi aynı panele kendi hesabıyla girer; şube, kullanıcı ve ürünleri ekler (ürünler CSV ile toplu da yüklenir).

## 3. Kasa bilgisayarı

Windows 10 veya 11, 64 bit.

1. `DigiBarkodluSatis-Kurulum-1.0.1.exe` dosyasını çalıştırın. Kod imzalama sertifikası olmadığı için Windows "bilinmeyen yayıncı" uyarısı verir: **Ek bilgi → Yine de çalıştır**.
2. Sunucu adresini ve lisans anahtarını girin, şubeyi seçin.
3. Kullanıcıyı seçip kasa şifresiyle girin.
4. **Ayarlar**'dan fiş yazıcısını ve kâğıt genişliğini seçin. Para çekmecesi fiş yazıcısına bağlı olmalıdır.

Sunucu olmadan denemek için açılışta **Sunucusuz dene** seçeneğini kullanın.

Veriler `%APPDATA%\DigiBarkodlu Satis\kasa.db` dosyasındadır. Program her gün açılışta `yedek` klasörüne kopya alır, son 10 kopyayı tutar. Kaldırma işlemi verileri silmez.

### Kısayollar

F2 Nakit · F3 Kart · F4 Veresiye · F5 İskonto · F6 İade · F7 Parçalı ödeme · F8 Havale · F9 Fiyat değiştir · Delete Satır sil

`3*8690000000012` yazıp Enter'a basınca üründen 3 adet eklenir. Sepetteki satıra çift tıklayınca miktar değişir. 27, 28 ve 29 ile başlayan terazi barkodlarında 5 haneli kod, kilogram birimli ürünün stok kodu veya barkodudur.

## 4. Yeni sürüm yayınlama

1. `masaustu/package.json` içindeki `version` değerini artırın, `npm run derle` çalıştırın (veya GitHub → Actions).
2. `cikti` klasöründen önce `.exe` ve `.exe.blockmap`, **en son** `latest.yml` dosyasını FTP ile sunucudaki `guncelleme` klasörüne yükleyin.
3. Kasalar açılışta ve saatte bir kontrol eder, yeni sürümü arka planda indirir. Kasiyer **Güncelle** düğmesine basınca veya program kapanınca kurulur.

Sunucu dosyaları yenilenirse `inc/config.php` dosyasına dokunmayın; ardından ana yönetici olarak `/panel/guncelle.php` adresini bir kez açın.

## Bu sürümde olmayanlar

- Yazarkasa / banka POS cihazı bağlantısı: fişin mali değeri yoktur, kart tutarı cihaza elle girilir.
- e-Fatura / e-Arşiv.
- Şubeler arası transfer belgesi (stok, ürün sayfasından elle çıkış/giriş yapılarak taşınır).
