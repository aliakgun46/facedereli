<?php
defined("PANEL") || exit;
$r = bir('SELECT s.*,b.ad sube,d.ad cihaz,c.ad cari FROM satislar s JOIN subeler b ON b.id=s.sube_id JOIN cihazlar d ON d.id=s.cihaz_id LEFT JOIN cariler c ON c.id=s.cari_id WHERE s.id=? AND s.isletme_id=?', [g('id'), $iid]) ?? git('?s=satislar', 'Satış bulunamadı.');
$baslik = ($r['tur'] === 'iade' ? 'İade ' : 'Satış ') . $r['no'];
$goster = function () use ($r) { ?>
<p><?= date('d.m.Y H:i', strtotime($r['tarih'])) ?> · <?= e($r['sube']) ?> / <?= e($r['cihaz']) ?> · <?= e($r['kullanici']) ?><?= $r['cari'] ? ' · Müşteri: ' . e($r['cari']) : '' ?></p>
<div class="tablo"><table><tr><th>Ürün<th>Barkod<th class="s">Miktar<th class="s">Fiyat<th class="s">İskonto<th class="s">Tutar</tr><?php foreach (hepsi('SELECT * FROM satis_kalemler WHERE satis_id=? ORDER BY sira', [$r['id']]) as $k): ?><tr><td><?= e($k['ad']) ?><td><?= e($k['barkod']) ?><td class="s"><?= miktar($k['miktar']) ?><td class="s"><?= para($k['fiyat']) ?><td class="s"><?= para($k['iskonto']) ?><td class="s"><?= para($k['tutar']) ?></tr><?php endforeach ?>
<tr><th colspan="5" class="s">İskonto<td class="s"><?= para($r['iskonto']) ?></tr><tr><th colspan="5" class="s">Toplam<th class="s"><?= para($r['toplam']) ?></tr></table></div>
<p>Ödeme: <?php foreach (hepsi('SELECT tur,tutar FROM satis_odemeler WHERE satis_id=?', [$r['id']]) as $o): ?><b><?= e($o['tur']) ?></b> <?= para($o['tutar']) ?> ₺ &nbsp; <?php endforeach ?></p><p><a href="?s=satislar">← Satışlara dön</a></p><?php
};
