<?php
declare(strict_types=1);
require __DIR__ . '/oturum.php';
$hata = '';
if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    csrfKontrol();
    $ad = mb_strtolower(p('kullanici'));
    $sifre = is_string($_POST['sifre'] ?? null) ? $_POST['sifre'] : '';
    try {
        denemeKontrol("giris|$ad");
        denemeKontrol('girisip|' . ip(), 30);
        $k = bir("SELECT id,sifre_hash,isletme_id FROM kullanicilar WHERE kullanici_adi=? AND silindi=0 AND rol<>'kasiyer'", [$ad]);
        // Kullanıcı yoksa da aynı süre harcanır; hangi adların kayıtlı olduğu anlaşılmaz.
        $dogru = $k ? password_verify($sifre, (string)$k['sifre_hash']) : !password_hash($sifre, PASSWORD_DEFAULT);
        if (!$k || !$dogru) {
            denemeYaz("giris|$ad");
            denemeYaz('girisip|' . ip());
            logla('Panel girişi başarısız', $ad);
            throw new Hata('Kullanıcı adı veya şifre hatalı.');
        }
        session_regenerate_id(true);
        $_SESSION = ['kid' => $k['id'], 'iz' => hash('sha256', $k['sifre_hash']), 'csrf' => bin2hex(random_bytes(32))];
        logla('Panel girişi', $ad, $k['isletme_id'] === null ? null : (int)$k['isletme_id']);
        git('index.php');
    } catch (Hata $h) {
        $hata = $h->getMessage();
    }
}
?><!doctype html><html lang="tr"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>DigiBarkodlu Satış - Yönetim paneli girişi</title><link rel="stylesheet" href="../assets/panel.css">
<body class="giris"><main class="kart"><h1>DigiBarkodlu Satış</h1><p>Yönetim paneli</p><?php if ($hata): ?><p class="hata" role="alert"><?= e($hata) ?></p><?php endif ?>
<form method="post"><?= csrfAlan() ?><label>Kullanıcı adı<input name="kullanici" required autofocus autocomplete="username"></label><label>Şifre<input type="password" name="sifre" required autocomplete="current-password"></label><button class="dugme">Giriş yap</button></form></main></body></html>
