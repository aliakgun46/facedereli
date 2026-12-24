<?php
defined("PANEL") || exit;
$isle = function () use ($ben) {
    $bitis = DateTime::createFromFormat('!Y-m-d', p('lisans_bitis')) ?: throw new Hata('Lisans bitiş tarihi geçersiz.');
    $max = max(1, min(1000, (int)p('max_cihaz')));
    $ad = mb_substr(p('ad'), 0, 150);
    if ($ad === '') {
        throw new Hata('İşletme adı boş olamaz.');
    }
    if ($id = (int)p('id')) {
        q('UPDATE isletmeler SET ad=?,lisans_bitis=?,max_cihaz=?,aktif=? WHERE id=?', [$ad, $bitis->format('Y-m-d'), $max, p('aktif') ? 1 : 0, $id]);
        logla("Lisans güncellendi: $ad", $ben['kullanici_adi'], $id);
        git('?s=isletmeler', 'İşletme güncellendi.');
    }
    $kad = mb_strtolower(p('kullanici_adi'));
    if (p('yonetici') === '' || !preg_match('/^[a-z0-9._@\-]{3,60}$/D', $kad)) {
        throw new Hata('Yönetici adı ve en az 3 karakterli kullanıcı adı girin (Türkçe karakter kullanmayın).');
    }
    if (!preg_match('/^\d{4,8}$/D', p('pin'))) {
        throw new Hata('Kasa şifresi 4-8 rakam olmalı.');
    }
    if (bir('SELECT 1 FROM kullanicilar WHERE kullanici_adi=?', [$kad])) {
        throw new Hata('Bu kullanıcı adı alınmış.');
    }
    $sh = sifreKontrol((string)($_POST['sifre'] ?? ''));
    $ph = pinHash(p('pin'));
    db()->beginTransaction();
    try {
        q('INSERT INTO isletmeler(ad,lisans,lisans_bitis,max_cihaz,rev) VALUES(?,?,?,?,1)', [$ad, lisansUret(), $bitis->format('Y-m-d'), $max]);
        $id = (int)db()->lastInsertId();
        q("INSERT INTO subeler(isletme_id,ad) VALUES(?,'MERKEZ')", [$id]);
        q("INSERT INTO kullanicilar(id,isletme_id,ad,kullanici_adi,sifre_hash,pin_hash,rol,rev) VALUES(?,?,?,?,?,?,'yonetici',1)", [uuid(), $id, p('yonetici'), $kad, $sh, $ph]);
        db()->commit();
    } catch (Throwable $h) {
        db()->rollBack();
        throw $h;
    }
    logla("İşletme açıldı: $ad", $ben['kullanici_adi'], $id);
    git('?s=isletmeler', "$ad eklendi. Lisans anahtarı aşağıda.");
};
$goster = function () {
    foreach (hepsi('SELECT i.*,(SELECT COUNT(*) FROM cihazlar c WHERE c.isletme_id=i.id AND c.aktif=1) cihaz,(SELECT MAX(son_gorulme) FROM cihazlar c WHERE c.isletme_id=i.id) son FROM isletmeler i ORDER BY i.ad') as $r): ?><form method="post" class="kart suz"><?= csrfAlan() ?><input type="hidden" name="id" value="<?= (int)$r['id'] ?>"><p class="tam">Lisans: <code><?= e($r['lisans']) ?></code> · <?= (int)$r['cihaz'] ?>/<?= (int)$r['max_cihaz'] ?> kasa · Son bağlantı: <?= $r['son'] ? date('d.m.Y H:i', strtotime($r['son'])) : '—' ?><?= $r['lisans_bitis'] < date('Y-m-d') ? ' · <b class="eksi">Süresi doldu</b>' : '' ?></p><label>İşletme<input name="ad" required value="<?= e($r['ad']) ?>"></label><label>Lisans bitişi<input type="date" name="lisans_bitis" required value="<?= e($r['lisans_bitis']) ?>"></label><label>Kasa sınırı<input type="number" name="max_cihaz" min="1" value="<?= (int)$r['max_cihaz'] ?>"></label><label class="onay"><input type="checkbox" name="aktif" value="1" <?= $r['aktif'] ? 'checked' : '' ?>> Aktif</label><button class="dugme">Kaydet</button></form><?php endforeach ?>
<h2>Yeni işletme</h2><form method="post" class="form"><?= csrfAlan() ?><label>İşletme adı<input name="ad" required value="<?= e(p('ad')) ?>"></label><label>Lisans bitişi<input type="date" name="lisans_bitis" required value="<?= date('Y-m-d', strtotime('+1 year')) ?>"></label><label>Kasa sınırı<input type="number" name="max_cihaz" min="1" value="1"></label><label>Yöneticinin adı<input name="yonetici" required value="<?= e(p('yonetici')) ?>"></label><label>Yönetici kullanıcı adı<input name="kullanici_adi" required value="<?= e(p('kullanici_adi')) ?>"></label><label>Panel şifresi (en az 10 karakter)<input type="password" name="sifre" required minlength="10" autocomplete="new-password"></label><label>Kasa şifresi (4-8 rakam)<input type="password" name="pin" required inputmode="numeric" autocomplete="new-password"></label><div class="alt"><button class="dugme">İşletmeyi aç</button></div></form><?php
};
