<?php
defined("PANEL") || exit;
$goster = function () use ($iid) {
    $ara = g('q');
    $grup = g('grup');
    $sayfa = max(1, (int)g('sayfa', '1'));
    $k = '%' . addcslashes($ara, '\\%_') . '%';
    $kosul = 'u.isletme_id=? AND u.silindi=0 AND (u.ad LIKE ? OR u.barkod LIKE ? OR u.stok_kodu LIKE ?) AND (?=\'\' OR u.grup_id=?)';
    $prm = [$iid, $k, $k, $k, $grup, $grup];
    $n = (int)bir("SELECT COUNT(*) n FROM urunler u WHERE $kosul", $prm)['n'];
    $l = hepsi("SELECT u.id,u.stok_kodu,u.barkod,u.ad,u.satis,u.hizli,g.ad grup,(SELECT SUM(miktar) FROM stoklar s WHERE s.urun_id=u.id) stok FROM urunler u LEFT JOIN gruplar g ON g.id=u.grup_id WHERE $kosul ORDER BY u.ad LIMIT 100 OFFSET " . ($sayfa - 1) * 100, $prm);
    $gruplar = ['' => 'Tüm gruplar'] + array_column(hepsi('SELECT id,ad FROM gruplar WHERE isletme_id=? AND silindi=0 ORDER BY ad', [$iid]), 'ad', 'id');
    $bag = fn(int $s) => e('?' . http_build_query(['s' => 'urunler', 'q' => $ara, 'grup' => $grup, 'sayfa' => $s])); ?>
<p><a class="dugme" href="?s=urun">Yeni ürün</a> <a class="dugme ikincil" href="?s=aktar">Excel/CSV'den aktar</a></p>
<form class="suz"><input type="hidden" name="s" value="urunler"><label>Ara<input name="q" value="<?= e($ara) ?>" placeholder="Ad, barkod veya kod"></label><label>Grup<select name="grup"><?= sec($gruplar, $grup) ?></select></label><button class="dugme">Ara</button></form><p><?= $n ?> ürün</p>
<div class="tablo"><table><tr><th>Kod<th>Barkod<th>Ürün<th>Grup<th class="s">Fiyat<th class="s">Toplam stok</tr><?php foreach ($l as $r): ?><tr><td><?= e($r['stok_kodu']) ?><td><?= e($r['barkod']) ?><td><a href="?s=urun&amp;id=<?= e($r['id']) ?>"><?= e($r['ad']) ?></a><?= $r['hizli'] ? ' <small>hızlı</small>' : '' ?><td><?= e($r['grup'] ?? '') ?><td class="s"><?= para($r['satis']) ?><td class="s <?= $r['stok'] < 0 ? 'eksi' : '' ?>"><?= miktar($r['stok']) ?></tr><?php endforeach ?></table></div>
<p><?php if ($sayfa > 1): ?><a href="<?= $bag($sayfa - 1) ?>">← Önceki</a> <?php endif; if ($sayfa * 100 < $n): ?><a href="<?= $bag($sayfa + 1) ?>">Sonraki →</a><?php endif ?></p><?php
};
