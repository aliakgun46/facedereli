<?php
defined("PANEL") || exit;
$goster = function () use ($iid) {
    $bas = gunAl('bas');
    $son = gunAl('son');
    $l = hepsi('SELECT g.*,b.ad sube FROM giderler g JOIN subeler b ON b.id=g.sube_id WHERE g.isletme_id=? AND g.tarih BETWEEN ? AND ? ORDER BY g.tarih DESC', [$iid, "$bas 00:00:00", "$son 23:59:59"]); ?>
<form class="suz"><input type="hidden" name="s" value="giderler"><label>Başlangıç<input type="date" name="bas" value="<?= e($bas) ?>"></label><label>Bitiş<input type="date" name="son" value="<?= e($son) ?>"></label><button class="dugme">Göster</button></form>
<div class="tablo"><table><tr><th>Tarih<th>Şube<th>Açıklama<th>Ödeme<th>Kullanıcı<th class="s">Tutar</tr><?php foreach ($l as $r): ?><tr><td><?= date('d.m.Y H:i', strtotime($r['tarih'])) ?><td><?= e($r['sube']) ?><td><?= e($r['aciklama']) ?><td><?= e($r['odeme']) ?><td><?= e($r['kullanici']) ?><td class="s"><?= para($r['tutar']) ?></tr><?php endforeach ?><tr><th colspan="5" class="s">Toplam<th class="s"><?= para(array_sum(array_column($l, 'tutar'))) ?></tr></table></div><?php
};
