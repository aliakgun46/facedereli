<?php
defined("PANEL") || exit;
$goster = function () {
    $y = __DIR__ . '/../../guncelleme/latest.yml';
    $v = is_file($y) && preg_match('/^version:\s*([\w.\-]+)/m', (string)file_get_contents($y), $m) ? $m[1] : null; ?>
<p>Yayındaki sürüm: <b><?= $v ? e($v) : 'henüz yüklenmedi' ?></b></p><p>Yeni sürüm yayınlamak için derlemeden çıkan <code>DigiBarkodluSatis-Kurulum-….exe</code>, <code>.exe.blockmap</code> ve en son <code>latest.yml</code> dosyasını FTP ile <code>guncelleme</code> klasörüne yükleyin. Kasalar yeni sürümü kendiliğinden indirir.</p>
<div class="tablo"><table><tr><th>Kullanılan sürüm<th class="s">Kasa sayısı</tr><?php foreach (hepsi('SELECT surum,COUNT(*) n FROM cihazlar WHERE aktif=1 GROUP BY surum ORDER BY surum DESC') as $r): ?><tr><td><?= e($r['surum'] ?: '—') ?><td class="s"><?= (int)$r['n'] ?></tr><?php endforeach ?></table></div><?php
};
