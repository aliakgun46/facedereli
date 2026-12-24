<?php
defined("PANEL") || exit;
$isle = function () use ($is) {
    $id = uuid();
    $is->islem(fn() => $is->cari(['id' => $id, 'ad' => buyuk(p('ad')), 'telefon' => p('telefon'), 'adres' => p('adres'), 'silindi' => 0]));
    git("?s=cari&id=$id", 'Müşteri eklendi.');
};
$goster = function () use ($iid) {
    $k = '%' . addcslashes(g('q'), '\\%_') . '%';
    $l = hepsi('SELECT id,ad,telefon,bakiye FROM cariler WHERE isletme_id=? AND silindi=0 AND (ad LIKE ? OR telefon LIKE ?) ORDER BY ad LIMIT 500', [$iid, $k, $k]); ?>
<form class="suz"><input type="hidden" name="s" value="cariler"><label>Ara<input name="q" value="<?= e(g('q')) ?>" placeholder="Ad veya telefon"></label><button class="dugme">Ara</button></form>
<div class="tablo"><table><tr><th>Müşteri<th>Telefon<th class="s">Borcu</tr><?php foreach ($l as $r): ?><tr><td><a href="?s=cari&amp;id=<?= e($r['id']) ?>"><?= e($r['ad']) ?></a><td><?= e($r['telefon']) ?><td class="s"><?= para($r['bakiye']) ?></tr><?php endforeach ?></table></div>
<h2>Yeni müşteri</h2><form method="post" class="suz"><?= csrfAlan() ?><label>Ad<input name="ad" required maxlength="150"></label><label>Telefon<input name="telefon" maxlength="30"></label><label>Adres<input name="adres" maxlength="250"></label><button class="dugme">Ekle</button></form><?php
};
