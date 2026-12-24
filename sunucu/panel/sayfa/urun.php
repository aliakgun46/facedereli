<?php
defined("PANEL") || exit;
$u = g('id') === '' ? null : (bir('SELECT * FROM urunler WHERE id=? AND isletme_id=? AND silindi=0', [g('id'), $iid]) ?? git('?s=urunler', 'Ürün bulunamadı.'));
$baslik = $u['ad'] ?? 'Yeni ürün';
$subeler = array_column(hepsi('SELECT id,ad FROM subeler WHERE isletme_id=? AND aktif=1 ORDER BY id', [$iid]), 'ad', 'id');
$isle = function () use ($u, $is, $iid, $ben, $subeler) {
    if (p('is') === 'stok' && $u) {
        $sube = (int)p('sube');
        if (!isset($subeler[$sube])) {
            throw new Hata('Şube seçin.');
        }
        $m = sayiOku(p('miktar'), 1000, 'Miktar');
        if ($m === 0) {
            throw new Hata('Miktar girin.');
        }
        $is->islem(fn() => $is->stokHareket($sube, ['id' => uuid(), 'urun_id' => $u['id'], 'miktar' => $m, 'tur' => 'giris', 'aciklama' => p('aciklama'), 'kullanici' => $ben['ad'], 'tarih' => date('Y-m-d H:i:s')]));
        git('?s=urun&id=' . $u['id'], 'Stok güncellendi.');
    }
    $resim = p('resimsil') ? null : ($u['resim'] ?? null);
    $f = $_FILES['resim'] ?? null;
    if ($f && $f['error'] !== UPLOAD_ERR_NO_FILE) {
        if ($f['error'] !== UPLOAD_ERR_OK || $f['size'] > 8000000) {
            throw new Hata('Resim yüklenemedi (en fazla 8 MB).');
        }
        $resim = Al::resimIsle((string)file_get_contents($f['tmp_name']));
    }
    $sil = p('is') === 'sil';
    $id = $u['id'] ?? uuid();
    $is->islem(function () use ($is, $iid, $id, $resim, $sil) {
        $barkod = p('barkod');
        if (!$sil && $barkod !== '' && ($a = bir('SELECT ad FROM urunler WHERE isletme_id=? AND barkod=? AND silindi=0 AND id<>?', [$iid, $barkod, $id]))) {
            throw new Hata("Bu barkod \"{$a['ad']}\" ürününde kayıtlı.");
        }
        $kod = p('stok_kodu') ?: (string)bir("SELECT COALESCE(MAX(CAST(stok_kodu AS UNSIGNED)),0)+1 n FROM urunler WHERE isletme_id=? AND stok_kodu REGEXP '^[0-9]{1,8}$'", [$iid])['n'];
        $is->urun(['id' => $id, 'stok_kodu' => $kod, 'barkod' => $barkod, 'ad' => buyuk(p('ad')), 'grup_id' => p('grup_id'), 'birim' => p('birim'), 'alis' => sayiOku(p('alis'), 100, 'Alış fiyatı'),
            'satis' => sayiOku(p('satis'), 100, 'Satış fiyatı'), 'kdv' => (int)p('kdv'), 'hizli' => p('hizli') ? 1 : 0, 'resim' => $resim, 'silindi' => $sil ? 1 : 0]);
    });
    git($sil ? '?s=urunler' : "?s=urun&id=$id", $sil ? 'Ürün silindi.' : 'Ürün kaydedildi. Kasalar birkaç saniye içinde güncellenir.');
};
$goster = function () use ($u, $iid, $subeler) {
    $d = fn(string $k, string $v = '') => e(isset($_POST[$k]) ? p($k) : ($u[$k] ?? $v));
    $gruplar = ['' => '—'] + array_column(hepsi('SELECT id,ad FROM gruplar WHERE isletme_id=? AND silindi=0 ORDER BY sira,ad', [$iid]), 'ad', 'id'); ?>
<form method="post" enctype="multipart/form-data" class="form"><?= csrfAlan() ?><label>Ürün adı<input name="ad" required maxlength="150" value="<?= $d('ad') ?>"></label><label>Barkod<input name="barkod" maxlength="40" value="<?= $d('barkod') ?>"></label><label>Stok kodu<input name="stok_kodu" maxlength="40" value="<?= $d('stok_kodu') ?>" placeholder="Boşsa otomatik"></label>
<label>Grup<select name="grup_id"><?= sec($gruplar, $u['grup_id'] ?? '') ?></select></label><label>Birim<select name="birim"><?= sec(['ADET' => 'Adet', 'KG' => 'Kilogram'], $u['birim'] ?? 'ADET') ?></select></label><label>KDV (%)<input type="number" name="kdv" min="0" max="100" value="<?= $d('kdv', '1') ?>"></label>
<label>Alış fiyatı (₺)<input name="alis" inputmode="decimal" value="<?= isset($_POST['alis']) ? e(p('alis')) : para($u['alis'] ?? 0) ?>"></label><label>Satış fiyatı (₺)<input name="satis" inputmode="decimal" required value="<?= isset($_POST['satis']) ? e(p('satis')) : para($u['satis'] ?? 0) ?>"></label>
<label class="onay"><input type="checkbox" name="hizli" value="1" <?= ($u['hizli'] ?? 0) ? 'checked' : '' ?>> Hızlı satış ekranında göster</label><label>Resim<input type="file" name="resim" accept="image/jpeg,image/png,image/webp"></label><?php if (!empty($u['resim'])): ?><div><img class="resim" src="<?= e($u['resim']) ?>" alt=""><label class="onay"><input type="checkbox" name="resimsil" value="1"> Resmi kaldır</label></div><?php endif ?>
<div class="alt"><button class="dugme">Kaydet</button><?php if ($u): ?> <button class="dugme tehlike" name="is" value="sil" data-onay="Bu ürün silinsin mi?">Sil</button><?php endif ?></div></form>
<?php if ($u): ?><h2>Stok</h2><div class="tablo"><table><tr><th>Şube<th class="s">Miktar</tr><?php foreach (hepsi('SELECT b.ad,COALESCE(s.miktar,0) m FROM subeler b LEFT JOIN stoklar s ON s.sube_id=b.id AND s.urun_id=? WHERE b.isletme_id=? ORDER BY b.id', [$u['id'], $iid]) as $r): ?><tr><td><?= e($r['ad']) ?><td class="s"><?= miktar($r['m']) ?></tr><?php endforeach ?></table></div>
<form method="post" class="suz"><?= csrfAlan() ?><input type="hidden" name="is" value="stok"><label>Şube<select name="sube"><?= sec($subeler, '') ?></select></label><label>Giriş (+) / çıkış (−)<input name="miktar" inputmode="decimal" required></label><label>Açıklama<input name="aciklama" maxlength="200"></label><button class="dugme">Stok işle</button></form>
<h2>Son stok hareketleri</h2><div class="tablo"><table><tr><th>Tarih<th>Şube<th>Tür<th>Açıklama<th>Kullanıcı<th class="s">Miktar</tr><?php foreach (hepsi('SELECT h.*,b.ad sube FROM stok_hareketler h JOIN subeler b ON b.id=h.sube_id WHERE h.isletme_id=? AND h.urun_id=? ORDER BY h.tarih DESC LIMIT 50', [$iid, $u['id']]) as $r): ?><tr><td><?= date('d.m.Y H:i', strtotime($r['tarih'])) ?><td><?= e($r['sube']) ?><td><?= e(['giris' => 'Giriş/çıkış', 'sayim' => 'Sayım'][$r['tur']] ?? $r['tur']) ?><td><?= e($r['aciklama']) ?><td><?= e($r['kullanici']) ?><td class="s"><?= miktar($r['miktar']) ?></tr><?php endforeach ?></table></div><p>Satış ve iadeler Satışlar sayfasındadır.</p><?php endif;
};
