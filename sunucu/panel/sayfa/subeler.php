<?php
defined("PANEL") || exit;
$isle = function () use ($iid) {
    $ad = buyuk(p('ad'));
    if ($ad === '') {
        throw new Hata('Şube adı boş olamaz.');
    }
    if ($id = (int)p('id')) {
        q('UPDATE subeler SET ad=?, aktif=? WHERE id=? AND isletme_id=?', [$ad, p('aktif') ? 1 : 0, $id, $iid]);
    } else {
        q('INSERT INTO subeler(isletme_id,ad) VALUES(?,?)', [$iid, $ad]);
    }
    git('?s=subeler', 'Şubeler güncellendi.');
};
$goster = function () use ($iid) {
    foreach (hepsi('SELECT * FROM subeler WHERE isletme_id=? ORDER BY id', [$iid]) as $r): ?><form method="post" class="suz satir"><?= csrfAlan() ?><input type="hidden" name="id" value="<?= (int)$r['id'] ?>"><label>Şube adı<input name="ad" required maxlength="100" value="<?= e($r['ad']) ?>"></label><label class="onay"><input type="checkbox" name="aktif" value="1" <?= $r['aktif'] ? 'checked' : '' ?>> Yeni kasa eklenebilir</label><button class="dugme">Kaydet</button></form><?php endforeach ?>
<form method="post" class="suz satir"><?= csrfAlan() ?><label>Yeni şube<input name="ad" required maxlength="100"></label><button class="dugme">Ekle</button></form><?php
};
