<?php
declare(strict_types=1);
require __DIR__ . '/../inc/temel.php';
$kok = dirname(__DIR__);
if (is_file(__DIR__ . '/install.lock') || is_file("$kok/inc/config.php")) {
    http_response_code(403);
    exit('Kurulum tamamlanmış. Lütfen install klasörünü silin.');
}
$gerek = ['PHP 8.1 veya üstü' => PHP_VERSION_ID >= 80100];
foreach (['pdo_mysql', 'mbstring', 'gd', 'iconv'] as $u) {
    $gerek["$u eklentisi"] = extension_loaded($u);
}
$gerek['inc klasörüne yazma izni'] = is_writable("$kok/inc");
$gerek['logs klasörüne yazma izni'] = is_writable("$kok/logs");
$gerek['install klasörüne yazma izni'] = is_writable(__DIR__);
$tamam = !in_array(false, $gerek, true);
$hata = '';
$bitti = false;
$al = fn(string $k): string => is_string($_POST[$k] ?? null) ? trim($_POST[$k]) : '';

if ($_SERVER['REQUEST_METHOD'] === 'POST' && $tamam) {
    try {
        $c = ['db_host' => $al('db_host'), 'db_ad' => $al('db_ad'), 'db_kullanici' => $al('db_kullanici'), 'db_sifre' => (string)($_POST['db_sifre'] ?? '')];
        if (!preg_match('/^[\w.\-]+$/D', $c['db_host']) || !preg_match('/^[\w\-]+$/D', $c['db_ad'])) {
            throw new Hata('Veritabanı bilgileri geçersiz.');
        }
        $sifre = (string)($_POST['sifre'] ?? '');
        if ($al('ad') === '' || !preg_match('/^[a-z0-9._@\-]{3,60}$/iD', $al('kullanici'))) {
            throw new Hata('Ad ve en az 3 karakterli bir kullanıcı adı girin (Türkçe karakter kullanmayın).');
        }
        if (mb_strlen($sifre) < 10) {
            throw new Hata('Yönetici şifresi en az 10 karakter olmalı.');
        }
        try {
            $db = baglan($c);
        } catch (PDOException) {
            throw new Hata('Veritabanına bağlanılamadı. Bilgileri kontrol edin.');
        }
        if ($db->query('SHOW TABLES')->fetch()) {
            throw new Hata('Bu veritabanı boş değil. Yeni ve boş bir veritabanı kullanın.');
        }
        foreach (preg_split('/;\s*\n/', (string)file_get_contents("$kok/sql/kurulum.sql")) as $s) {
            if (trim($s) !== '') {
                $db->exec($s);
            }
        }
        $db->prepare("INSERT INTO kullanicilar(id,ad,kullanici_adi,sifre_hash,rol) VALUES(?,?,?,?,'super')")->execute([uuid(), $al('ad'), $al('kullanici'), password_hash($sifre, PASSWORD_DEFAULT)]);
        if (file_put_contents("$kok/inc/config.php", "<?php\nreturn " . var_export($c, true) . ";\n", LOCK_EX) === false) {
            throw new Hata('inc/config.php yazılamadı.');
        }
        @chmod("$kok/inc/config.php", 0640);
        file_put_contents(__DIR__ . '/install.lock', date('c'));
        $bitti = true;
    } catch (Hata $h) {
        $hata = $h->getMessage();
    } catch (Throwable $h) {
        error_log((string)$h);
        $hata = 'Kurulum tamamlanamadı. Ayrıntı logs/hata.log dosyasında.';
    }
}
$alan = fn(string $k, string $et, string $v = '', string $tip = 'text') => '<label>' . e($et) . '<input type="' . $tip . '" name="' . $k . '" value="' . e($tip === 'password' ? '' : ($al($k) ?: $v)) . '" ' . ($k === 'db_sifre' ? '' : 'required') . ' autocomplete="off"></label>';
?><!doctype html><html lang="tr"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>DigiBarkodlu Satış - Kurulum</title><link rel="stylesheet" href="../assets/panel.css">
<body class="giris"><main class="kart genis"><h1>DigiBarkodlu Satış sunucu kurulumu</h1>
<?php if ($bitti): ?>
<p class="tamam">Kurulum tamamlandı.</p><p><b>Şimdi sunucudan <code>install</code> klasörünü silin.</b></p><p><a class="dugme" href="../panel/">Panele git</a></p>
<?php else: ?>
<ul class="gerek"><?php foreach ($gerek as $a => $d): ?><li class="<?= $d ? 'var' : 'yok' ?>"><?= $d ? '✓' : '✗' ?> <?= e($a) ?></li><?php endforeach ?></ul>
<?php if ($hata): ?><p class="hata"><?= e($hata) ?></p><?php endif ?>
<?php if ($tamam): ?><form method="post"><h2>Veritabanı</h2><?= $alan('db_host', 'Sunucu', 'localhost') . $alan('db_ad', 'Veritabanı adı') . $alan('db_kullanici', 'Kullanıcı') . $alan('db_sifre', 'Şifre', '', 'password') ?>
<h2>Ana yönetici (siz)</h2><?= $alan('ad', 'Adınız') . $alan('kullanici', 'Kullanıcı adı') . $alan('sifre', 'Şifre (en az 10 karakter)', '', 'password') ?><button class="dugme">Kur</button></form>
<?php else: ?><p class="hata">Eksikleri hosting panelinizden giderip sayfayı yenileyin.</p><?php endif; endif ?></main></body></html>
