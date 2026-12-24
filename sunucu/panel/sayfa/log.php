<?php
defined("PANEL") || exit;
$goster = function () { ?><div class="tablo"><table><tr><th>Zaman<th>Kullanıcı<th>Olay<th>IP</tr><?php foreach (hepsi('SELECT * FROM guvenlik_log ORDER BY id DESC LIMIT 300') as $r): ?><tr><td><?= date('d.m.Y H:i:s', strtotime($r['zaman'])) ?><td><?= e($r['kullanici']) ?><td><?= e($r['olay']) ?><td><?= e($r['ip']) ?></tr><?php endforeach ?></table></div><?php };
