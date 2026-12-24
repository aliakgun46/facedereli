<?php
defined("PANEL") || exit;
$izinAd = ['fiyat' => 'Fiyat değiştirme', 'iskonto' => 'İskonto yapma', 'iade' => 'İade alma', 'stok' => 'Ürün ve stok düzenleme', 'rapor' => 'Raporu görme'];
$isle = function () use ($is, $iid, $ben, $izinAd) {
    $id = p('id');
    $k = $id === '' ? null : (bir('SELECT * FROM kullanicilar WHERE id=? AND isletme_id=? AND silindi=0', [$id, $iid]) ?? throw new Hata('Kullanıcı bulunamadı.'));
    if (p('is') === 'sil') {
        if ($id === $ben['id']) {
            throw new Hata('Kendi hesabınızı silemezsiniz.');
        }
        $is->islem(fn() => q("UPDATE kullanicilar SET silindi=1,pin_hash=NULL,sifre_hash=NULL,kullanici_adi=CONCAT('silindi-',id),rev=? WHERE id=?", [$is->yeniRev(), $id]));
        logla('Kullanıcı silindi: ' . $k['kullanici_adi'], $ben['kullanici_adi'], $iid);
        git('?s=kullanicilar', 'Kullanıcı silindi.');
    }
    $rol = $id === $ben['id'] ? 'yonetici' : (p('rol') === 'yonetici' ? 'yonetici' : 'kasiyer');
    $kad = mb_strtolower(p('kullanici_adi'));
    if (p('ad') === '' || !preg_match('/^[a-z0-9._@\-]{3,60}$/D', $kad)) {
        throw new Hata('Ad ve en az 3 karakterli kullanıcı adı girin (Türkçe karakter kullanmayın).');
    }
    if (bir('SELECT 1 FROM kullanicilar WHERE kullanici_adi=? AND id<>?', [$kad, $id])) {
        throw new Hata('Bu kullanıcı adı alınmış.');
    }
    $pin = p('pin');
    if ($pin !== '' && !preg_match('/^\d{4,8}$/D', $pin)) {
        throw new Hata('Kasa şifresi 4-8 rakam olmalı.');
    }
    if ($pin === '' && !$k) {
        throw new Hata('Kasa şifresi girin.');
    }
    $sifre = is_string($_POST['sifre'] ?? null) ? $_POST['sifre'] : '';
    $sh = $rol === 'kasiyer' ? null : ($sifre !== '' ? sifreKontrol($sifre) : ($k['sifre_hash'] ?? null));
    if ($rol === 'yonetici' && $sh === null) {
        throw new Hata('Yönetici için panel şifresi girin.');
    }
    $ph = $pin !== '' ? pinHash($pin) : $k['pin_hash'];
    $izin = implode(',', array_intersect(array_keys($izinAd), is_array($_POST['izin'] ?? null) ? $_POST['izin'] : []));
    $is->islem(function () use ($is, $iid, $k, $id, $kad, $sh, $ph, $rol, $izin) {
        if ($k) {
            q('UPDATE kullanicilar SET ad=?,kullanici_adi=?,sifre_hash=?,pin_hash=?,rol=?,izinler=?,rev=? WHERE id=?', [p('ad'), $kad, $sh, $ph, $rol, $izin, $is->yeniRev(), $id]);
        } else {
            q('INSERT INTO kullanicilar(id,isletme_id,ad,kullanici_adi,sifre_hash,pin_hash,rol,izinler,rev) VALUES(?,?,?,?,?,?,?,?,?)', [uuid(), $iid, p('ad'), $kad, $sh, $ph, $rol, $izin, $is->yeniRev()]);
        }
    });
    if ($id === $ben['id'] && $sh !== $ben['sifre_hash']) {
        $_SESSION['iz'] = hash('sha256', (string)$sh);
    }
    logla('Kullanıcı kaydedildi: ' . $kad, $ben['kullanici_adi'], $iid);
    git('?s=kullanicilar', 'Kullanıcı kaydedildi.');
};
$goster = function () use ($iid, $ben, $izinAd) {
    $l = hepsi('SELECT * FROM kullanicilar WHERE isletme_id=? AND silindi=0 ORDER BY ad', [$iid]);
    $l[] = null;
    foreach ($l as $r): $iz = explode(',', $r['izinler'] ?? ''); ?><details class="kart"<?= $r ? '' : ' open' ?>><summary><?= $r ? e($r['ad']) . ' <small>' . ($r['rol'] === 'yonetici' ? 'Yönetici' : 'Kasiyer') . '</small>' : 'Yeni kullanıcı' ?></summary><form method="post" class="form"><?= csrfAlan() ?><input type="hidden" name="id" value="<?= e($r['id'] ?? '') ?>"><label>Ad soyad<input name="ad" required maxlength="100" value="<?= e($r['ad'] ?? '') ?>"></label><label>Kullanıcı adı<input name="kullanici_adi" required maxlength="60" value="<?= e($r['kullanici_adi'] ?? '') ?>"></label>
<label>Rol<select name="rol"><?= sec(['kasiyer' => 'Kasiyer (yalnızca kasa)', 'yonetici' => 'Yönetici (kasa ve panel)'], $r['rol'] ?? 'kasiyer') ?></select></label><label>Kasa şifresi (4-8 rakam)<input type="password" name="pin" inputmode="numeric" autocomplete="new-password" placeholder="<?= $r ? 'Değişmeyecekse boş bırakın' : '' ?>"></label><label>Panel şifresi (yönetici)<input type="password" name="sifre" autocomplete="new-password" placeholder="<?= $r ? 'Değişmeyecekse boş bırakın' : 'En az 10 karakter' ?>"></label>
<fieldset><legend>Kasiyer izinleri</legend><?php foreach ($izinAd as $a => $ad): ?><label class="onay"><input type="checkbox" name="izin[]" value="<?= $a ?>" <?= in_array($a, $iz, true) ? 'checked' : '' ?>> <?= e($ad) ?></label><?php endforeach ?></fieldset><div class="alt"><button class="dugme">Kaydet</button><?php if ($r && $r['id'] !== $ben['id']): ?> <button class="dugme tehlike" name="is" value="sil" data-onay="Kullanıcı silinsin mi?">Sil</button><?php endif ?></div></form></details><?php endforeach;
};
