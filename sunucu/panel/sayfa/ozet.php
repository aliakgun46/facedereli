<?php
defined("PANEL") || exit;
$goster = function () use ($iid) {
    $gun = gunAl('gun');
    $ar = [$iid, "$gun 00:00:00", "$gun 23:59:59"];
    $sube = hepsi("SELECT b.ad, COALESCE(SUM(s.tur='satis'),0) adet, COALESCE(SUM(IF(s.tur='satis',s.toplam,0)),0) satis, COALESCE(SUM(IF(s.tur='iade',s.toplam,0)),0) iade
        FROM subeler b LEFT JOIN satislar s ON s.sube_id=b.id AND s.tarih BETWEEN ? AND ? WHERE b.isletme_id=? GROUP BY b.id,b.ad ORDER BY b.ad", [$ar[1], $ar[2], $iid]);
    $od = ['nakit' => 0, 'kart' => 0, 'havale' => 0, 'veresiye' => 0];
    foreach (hepsi("SELECT o.tur, SUM(IF(s.tur='satis',o.tutar,-o.tutar)) t FROM satis_odemeler o JOIN satislar s ON s.id=o.satis_id WHERE s.isletme_id=? AND s.tarih BETWEEN ? AND ? GROUP BY o.tur", $ar) as $r) {
        $od[$r['tur']] = (int)$r['t'];
    }
    $gider = bir('SELECT COALESCE(SUM(tutar),0) t FROM giderler WHERE isletme_id=? AND tarih BETWEEN ? AND ?', $ar)['t'];
    $veresiye = bir('SELECT COALESCE(SUM(bakiye),0) t FROM cariler WHERE isletme_id=? AND silindi=0', [$iid])['t'];
    $cok = hepsi("SELECT k.ad, SUM(IF(s.tur='satis',k.miktar,-k.miktar)) m, SUM(IF(s.tur='satis',k.tutar,-k.tutar)) t FROM satis_kalemler k JOIN satislar s ON s.id=k.satis_id WHERE s.isletme_id=? AND s.tarih BETWEEN ? AND ? GROUP BY k.urun_id,k.ad ORDER BY t DESC LIMIT 15", $ar);
    $top = array_sum(array_column($sube, 'satis')) - array_sum(array_column($sube, 'iade')); ?>
<form class="suz"><input type="hidden" name="s" value="ozet"><label>Gün<input type="date" name="gun" value="<?= e($gun) ?>"></label><button class="dugme">Göster</button></form>
<div class="kutular"><div class="ana"><span>Net satış</span><b><?= para($top) ?> ₺</b></div><div><span>Nakit</span><b><?= para($od['nakit']) ?> ₺</b></div><div><span>Kredi kartı</span><b><?= para($od['kart']) ?> ₺</b></div><div><span>Havale</span><b><?= para($od['havale']) ?> ₺</b></div><div><span>Veresiye</span><b><?= para($od['veresiye']) ?> ₺</b></div><div><span>Gider</span><b><?= para($gider) ?> ₺</b></div><div><span>Toplam alacak (tüm zamanlar)</span><b><?= para($veresiye) ?> ₺</b></div></div>
<h2>Şubeler</h2><div class="tablo"><table><tr><th>Şube<th class="s">Satış adedi<th class="s">Satış<th class="s">İade<th class="s">Net</tr><?php foreach ($sube as $r): ?><tr><td><?= e($r['ad']) ?><td class="s"><?= (int)$r['adet'] ?><td class="s"><?= para($r['satis']) ?><td class="s"><?= para($r['iade']) ?><td class="s"><?= para($r['satis'] - $r['iade']) ?></tr><?php endforeach ?></table></div>
<h2>En çok satanlar</h2><?php if (!$cok): ?><p>Bu gün için satış yok.</p><?php else: ?><div class="tablo"><table><tr><th>Ürün<th class="s">Miktar<th class="s">Tutar</tr><?php foreach ($cok as $r): ?><tr><td><?= e($r['ad']) ?><td class="s"><?= miktar($r['m']) ?><td class="s"><?= para($r['t']) ?></tr><?php endforeach ?></table></div><?php endif;
};
