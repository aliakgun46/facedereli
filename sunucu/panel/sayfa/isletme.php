<?php
defined("PANEL") || exit;
$isle = function () use ($iid) {
    if (p('ad') === '') {
        throw new Hata('İşletme adı boş olamaz.');
    }
    q('UPDATE isletmeler SET ad=?,telefon=?,adres=?,fis_notu=? WHERE id=?', [mb_substr(p('ad'), 0, 150), mb_substr(p('telefon'), 0, 30), mb_substr(p('adres'), 0, 250), mb_substr(p('fis_notu'), 0, 200), $iid]);
    git('?s=isletme', 'Bilgiler kaydedildi.');
};
$goster = function () use ($iid) {
    $i = bir('SELECT * FROM isletmeler WHERE id=?', [$iid]); ?>
<p>Bu bilgiler kasadan yazdırılan fişin üstünde ve altında görünür.</p><form method="post" class="form"><?= csrfAlan() ?><?php foreach (['ad' => 'İşletme adı', 'telefon' => 'Telefon', 'adres' => 'Adres', 'fis_notu' => 'Fiş altı notu'] as $k => $et): ?><label><?= $et ?><input name="<?= $k ?>" value="<?= e($i[$k]) ?>"></label><?php endforeach ?><div class="alt"><button class="dugme">Kaydet</button></div></form><?php
};
