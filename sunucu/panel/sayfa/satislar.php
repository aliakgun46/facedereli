<?php
defined("PANEL") || exit;
$goster = function () use ($iid) {
    $bas = gunAl('bas');
    $son = gunAl('son');
    $sube = (int)g('sube');
    $l = hepsi('SELECT s.id,s.no,s.tarih,s.tur,s.toplam,s.kullanici,b.ad sube,c.ad cari,(SELECT GROUP_CONCAT(o.tur) FROM satis_odemeler o WHERE o.satis_id=s.id) odeme FROM satislar s JOIN subeler b ON b.id=s.sube_id LEFT JOIN cariler c ON c.id=s.cari_id
        WHERE s.isletme_id=? AND s.tarih BETWEEN ? AND ? AND (?=0 OR s.sube_id=?) ORDER BY s.tarih DESC LIMIT 1000', [$iid, "$bas 00:00:00", "$son 23:59:59", $sube, $sube]);
    $subeler = [0 => 'Tüm şubeler'] + array_column(hepsi('SELECT id,ad FROM subeler WHERE isletme_id=? ORDER BY ad', [$iid]), 'ad', 'id'); ?>
<form class="suz"><input type="hidden" name="s" value="satislar"><label>Başlangıç<input type="date" name="bas" value="<?= e($bas) ?>"></label><label>Bitiş<input type="date" name="son" value="<?= e($son) ?>"></label><label>Şube<select name="sube"><?= sec($subeler, $sube) ?></select></label><button class="dugme">Göster</button></form>
<?php if (count($l) === 1000): ?><p class="hata">Yalnızca son 1000 kayıt gösteriliyor; tarih aralığını daraltın.</p><?php endif ?>
<div class="tablo"><table><tr><th>Fiş no<th>Tarih<th>Şube<th>Kasiyer<th>Müşteri<th>Ödeme<th class="s">Tutar</tr><?php foreach ($l as $r): ?><tr><td><a href="?s=satis&amp;id=<?= e($r['id']) ?>"><?= e($r['no']) ?></a><td><?= date('d.m.Y H:i', strtotime($r['tarih'])) ?><td><?= e($r['sube']) ?><td><?= e($r['kullanici']) ?><td><?= e($r['cari'] ?? '') ?><td><?= $r['tur'] === 'iade' ? '<b class="eksi">İADE</b> ' : '' ?><?= e(str_replace(',', ', ', (string)$r['odeme'])) ?><td class="s"><?= $r['tur'] === 'iade' ? '−' : '' ?><?= para($r['toplam']) ?></tr><?php endforeach ?></table></div><?= $l ? '' : '<p>Bu aralıkta satış yok.</p>' ?><?php
};
