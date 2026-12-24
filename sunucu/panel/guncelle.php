<?php
// Sunucu dosyaları yenilendikten sonra bir kez açılır; bekleyen veritabanı güncellemelerini uygular.
declare(strict_types=1);
require __DIR__ . '/oturum.php';
yetki('super');
header('Content-Type: text/plain; charset=utf-8');
$simdiki = (int)bir("SELECT v FROM ayarlar WHERE k='sema_surum'")['v'];
$dosyalar = glob(__DIR__ . '/../sql/guncelleme/*.sql') ?: [];
natsort($dosyalar);
foreach ($dosyalar as $d) {
    $n = (int)basename($d, '.sql');
    if ($n <= $simdiki) {
        continue;
    }
    foreach (preg_split('/;\s*\n/', (string)file_get_contents($d)) as $s) {
        if (trim($s) !== '') {
            db()->exec($s);
        }
    }
    q("UPDATE ayarlar SET v=? WHERE k='sema_surum'", [(string)$n]);
    echo "Güncelleme $n uygulandı.\n";
}
echo "Veritabanı güncel.\n";
