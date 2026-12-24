<?php
defined("PANEL") || exit;
$isle = function () use ($is, $iid) {
    $id = p('id');
    $sil = p('is') === 'sil';
    if ($id !== '' && !bir('SELECT 1 FROM gruplar WHERE id=? AND isletme_id=?', [$id, $iid])) {
        throw new Hata('Grup bulunamadı.');
    }
    $is->islem(function () use ($is, $id, $sil) {
        if ($sil && bir('SELECT 1 FROM urunler WHERE grup_id=? AND silindi=0 LIMIT 1', [$id])) {
            throw new Hata('Grupta ürün var; önce ürünleri başka gruba taşıyın.');
        }
        $is->grup(['id' => $id ?: uuid(), 'ad' => buyuk(p('ad')), 'sira' => (int)p('sira'), 'silindi' => $sil ? 1 : 0]);
    });
    git('?s=gruplar', 'Gruplar güncellendi.');
};
$goster = function () use ($iid) {
    $l = hepsi('SELECT id,ad,sira FROM gruplar WHERE isletme_id=? AND silindi=0 ORDER BY sira,ad', [$iid]);
    $l[] = ['id' => '', 'ad' => '', 'sira' => count($l) + 1];
    foreach ($l as $r): ?><form method="post" class="suz satir"><?= csrfAlan() ?><input type="hidden" name="id" value="<?= e($r['id']) ?>"><label><?= $r['id'] ? 'Grup' : 'Yeni grup' ?><input name="ad" required maxlength="60" value="<?= e($r['ad']) ?>"></label><label>Sıra<input type="number" name="sira" value="<?= (int)$r['sira'] ?>"></label><button class="dugme"><?= $r['id'] ? 'Kaydet' : 'Ekle' ?></button><?php if ($r['id']): ?><button class="dugme tehlike" name="is" value="sil" data-onay="Grup silinsin mi?">Sil</button><?php endif ?></form><?php endforeach;
};
