<?php
declare(strict_types=1);
require __DIR__ . '/oturum.php';
const PANEL = true;
$ben = kullanici() ?? git('giris.php');
$super = $ben['rol'] === 'super';
$menu = $super
    ? ['isletmeler' => 'İşletmeler', 'surum' => 'Program sürümü', 'log' => 'Güvenlik kayıtları', 'sifre' => 'Şifrem']
    : ['ozet' => 'Özet', 'satislar' => 'Satışlar', 'urunler' => 'Ürünler ve stok', 'gruplar' => 'Ürün grupları', 'cariler' => 'Müşteriler', 'giderler' => 'Giderler',
        'subeler' => 'Şubeler', 'cihazlar' => 'Kasalar', 'kullanicilar' => 'Kullanıcılar', 'isletme' => 'İşletme bilgileri', 'sifre' => 'Şifrem'];
$ic = ['satis' => 'satislar', 'urun' => 'urunler', 'aktar' => 'urunler', 'cari' => 'cariler'];
$s = g('s', array_key_first($menu));
if (!isset($menu[$s]) && ($super || !isset($ic[$s]))) {
    http_response_code(404);
    exit('Sayfa bulunamadı.');
}
if ($s === 'cikis') {
    git('giris.php');
}
$iid = (int)$ben['isletme_id'];
$is = $super ? null : new Isletme($iid);
$hata = '';
$post = $_SERVER['REQUEST_METHOD'] === 'POST';
if ($post) {
    csrfKontrol();
    if (p('is') === 'cikis') {
        $_SESSION = [];
        session_destroy();
        git('giris.php');
    }
}
// Sayfa önce $isle ile gönderimi işler, sonra $goster ile çizilir.
$baslik = $menu[$s] ?? '';
$isle = null;
$goster = fn() => null;
require __DIR__ . "/sayfa/$s.php";
if ($post && $isle) {
    try {
        $isle();
    } catch (Hata $h) {
        $hata = $h->getMessage();
    }
}
ob_start();
$goster();
$icerik = ob_get_clean();
$mesaj = $_SESSION['mesaj'] ?? '';
unset($_SESSION['mesaj']);
?><!doctype html><html lang="tr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title><?= e($baslik) ?> - DigiBarkodlu Satış</title><link rel="stylesheet" href="../assets/panel.css"><script src="../assets/panel.js" defer></script></head><body>
<header class="ust"><button id="menuac" aria-label="Menü" aria-expanded="false">☰</button><b><?= e($super ? 'Ana yönetim' : $ben['isletme']) ?></b><span><?= e($ben['ad']) ?></span><form method="post"><?= csrfAlan() ?><button name="is" value="cikis">Çıkış</button></form></header>
<nav id="menu"><?php foreach ($menu as $k => $ad): ?><a href="?s=<?= e($k) ?>"<?= ($ic[$s] ?? $s) === $k ? ' class="secili" aria-current="page"' : '' ?>><?= e($ad) ?></a><?php endforeach ?></nav>
<main><h1><?= e($baslik) ?></h1><?php if ($mesaj): ?><p class="tamam" role="status"><?= e($mesaj) ?></p><?php endif ?><?php if ($hata): ?><p class="hata" role="alert"><?= e($hata) ?></p><?php endif ?><?= $icerik ?></main></body></html>
