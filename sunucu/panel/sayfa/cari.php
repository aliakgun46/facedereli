<?php
defined("PANEL") || exit;
$c = bir('SELECT * FROM cariler WHERE id=? AND isletme_id=? AND silindi=0', [g('id'), $iid]) ?? git('?s=cariler', 'Müşteri bulunamadı.');
$baslik = $c['ad'];
$isle = function () use ($is, $c) {
    $sil = p('is') === 'sil';
    $is->islem(function () use ($is, $c, $sil) {
        if ($sil && (int)bir('SELECT bakiye FROM cariler WHERE id=?', [$c['id']])['bakiye'] !== 0) {
            throw new Hata('Bakiyesi olan müşteri silinemez.');
        }
        $is->cari(['id' => $c['id'], 'ad' => buyuk(p('ad')), 'telefon' => p('telefon'), 'adres' => p('adres'), 'silindi' => $sil ? 1 : 0]);
    });
    git($sil ? '?s=cariler' : '?s=cari&id=' . $c['id'], 'Müşteri güncellendi.');
};
$goster = function () use ($c, $iid) { ?>
<div class="kutular"><div class="ana"><span>Güncel borç</span><b><?= para($c['bakiye']) ?> ₺</b></div></div>
<form method="post" class="suz"><?= csrfAlan() ?><label>Ad<input name="ad" required maxlength="150" value="<?= e($c['ad']) ?>"></label><label>Telefon<input name="telefon" maxlength="30" value="<?= e($c['telefon']) ?>"></label><label>Adres<input name="adres" maxlength="250" value="<?= e($c['adres']) ?>"></label><button class="dugme">Kaydet</button><button class="dugme tehlike" name="is" value="sil" data-onay="Müşteri silinsin mi?">Sil</button></form>
<h2>Hesap hareketleri</h2><div class="tablo"><table><tr><th>Tarih<th>Şube<th>İşlem<th>Açıklama<th class="s">Tutar</tr><?php foreach (hepsi('SELECT h.*,b.ad sube FROM cari_hareketler h JOIN subeler b ON b.id=h.sube_id WHERE h.isletme_id=? AND h.cari_id=? ORDER BY h.tarih DESC LIMIT 500', [$iid, $c['id']]) as $r): ?><tr><td><?= date('d.m.Y H:i', strtotime($r['tarih'])) ?><td><?= e($r['sube']) ?><td><?= ['satis' => 'Veresiye satış', 'iade' => 'İade', 'tahsilat' => 'Tahsilat'][$r['tur']] ?> <?= e($r['odeme']) ?><td><?= e($r['aciklama']) ?><td class="s"><?= para($r['tutar']) ?></tr><?php endforeach ?></table></div><?php
};
