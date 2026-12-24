<?php
defined("PANEL") || exit;
$isle = function () use ($iid, $ben) {
    q('UPDATE cihazlar SET aktif=0 WHERE id=? AND isletme_id=?', [(int)p('id'), $iid]);
    logla('Kasa yetkisi kaldırıldı #' . (int)p('id'), $ben['kullanici_adi'], $iid);
    git('?s=cihazlar', 'Kasanın yetkisi kaldırıldı.');
};
$goster = function () use ($iid) {
    $i = bir('SELECT lisans,lisans_bitis,max_cihaz FROM isletmeler WHERE id=?', [$iid]);
    $l = hepsi('SELECT c.*,b.ad sube,(c.son_gorulme > NOW() - INTERVAL 1 MINUTE) bagli FROM cihazlar c JOIN subeler b ON b.id=c.sube_id WHERE c.isletme_id=? AND c.aktif=1 ORDER BY b.ad,c.ad', [$iid]); ?>
<p>Yeni bilgisayarda programı kurun ve bu lisans anahtarını girin: <code><?= e($i['lisans']) ?></code></p><p><?= count($l) ?> / <?= (int)$i['max_cihaz'] ?> kasa kullanılıyor · Lisans bitişi <?= date('d.m.Y', strtotime($i['lisans_bitis'])) ?></p>
<div class="tablo"><table><tr><th>Kasa<th>Şube<th>Durum<th>Son bağlantı<th>Sürüm<th></tr><?php foreach ($l as $r): ?><tr><td><?= e($r['ad']) ?><td><?= e($r['sube']) ?><td><?= $r['bagli'] ? '<b class="arti">● Bağlı</b>' : '○ Çevrimdışı' ?><td><?= $r['son_gorulme'] ? date('d.m.Y H:i', strtotime($r['son_gorulme'])) : '—' ?><td><?= e($r['surum']) ?><td><form method="post"><?= csrfAlan() ?><input type="hidden" name="id" value="<?= (int)$r['id'] ?>"><button class="dugme tehlike" data-onay="Bu kasa artık sunucuya bağlanamayacak ve henüz göndermediği satışlar gelmeyecek. Devam edilsin mi?">Yetkisini kaldır</button></form></tr><?php endforeach ?></table></div><?php
};
