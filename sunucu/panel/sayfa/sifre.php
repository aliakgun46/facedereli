<?php
defined("PANEL") || exit;
$isle = function () use ($ben) {
    if (!password_verify((string)($_POST['eski'] ?? ''), $ben['sifre_hash'])) {
        throw new Hata('Mevcut şifre hatalı.');
    }
    $h = sifreKontrol((string)($_POST['yeni'] ?? ''));
    q('UPDATE kullanicilar SET sifre_hash=? WHERE id=?', [$h, $ben['id']]);
    $_SESSION['iz'] = hash('sha256', $h);
    logla('Şifre değiştirildi', $ben['kullanici_adi'], $ben['isletme_id'] === null ? null : (int)$ben['isletme_id']);
    git('?s=sifre', 'Şifreniz değiştirildi.');
};
$goster = function () { ?><form method="post" class="form"><?= csrfAlan() ?><label>Mevcut şifre<input type="password" name="eski" required autocomplete="current-password"></label><label>Yeni şifre (en az 10 karakter)<input type="password" name="yeni" required minlength="10" autocomplete="new-password"></label><div class="alt"><button class="dugme">Değiştir</button></div></form><?php };
