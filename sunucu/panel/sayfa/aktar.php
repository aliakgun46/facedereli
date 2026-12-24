<?php
defined("PANEL") || exit;
$baslik = "Excel/CSV'den ürün aktar";
$subeler = array_column(hepsi('SELECT id,ad FROM subeler WHERE isletme_id=? AND aktif=1 ORDER BY id', [$iid]), 'ad', 'id');
$isle = function () use ($is, $iid, $ben, $subeler) {
    $f = $_FILES['dosya'] ?? null;
    if (!$f || $f['error'] !== UPLOAD_ERR_OK || $f['size'] > 8000000) {
        throw new Hata('Dosya yüklenemedi (en fazla 8 MB).');
    }
    $sube = (int)p('sube');
    if (!isset($subeler[$sube])) {
        throw new Hata('Şube seçin.');
    }
    $ham = (string)file_get_contents($f['tmp_name']);
    if (str_starts_with($ham, 'PK')) {
        throw new Hata('Excel\'de "Farklı Kaydet" ile "CSV (Virgülle ayrılmış)" biçimini seçip o dosyayı yükleyin.');
    }
    $ham = preg_replace('/^\xEF\xBB\xBF/', '', $ham);
    if (!mb_check_encoding($ham, 'UTF-8')) {
        $ham = (string)iconv('CP1254', 'UTF-8//IGNORE', $ham);
    }
    $ilk = strtok($ham, "\n") ?: '';
    $ayrac = substr_count($ilk, ';') >= substr_count($ilk, ',') ? ';' : ',';
    $akim = fopen('php://temp', 'r+');
    fwrite($akim, $ham);
    rewind($akim);
    fgetcsv($akim, null, $ayrac, '"', '');
    set_time_limit(300);
    [$yeni, $gunc] = $is->islem(function () use ($akim, $ayrac, $is, $iid, $sube, $ben) {
        $gruplar = [];
        foreach (hepsi('SELECT id,ad FROM gruplar WHERE isletme_id=? AND silindi=0', [$iid]) as $g) {
            $gruplar[$g['ad']] = $g['id'];
        }
        $kod = (int)bir("SELECT COALESCE(MAX(CAST(stok_kodu AS UNSIGNED)),0) n FROM urunler WHERE isletme_id=? AND stok_kodu REGEXP '^[0-9]{1,8}$'", [$iid])['n'];
        $yeni = $gunc = 0;
        for ($n = 2; ($r = fgetcsv($akim, null, $ayrac, '"', '')) !== false; $n++) {
            if ($r === [null] || trim(implode('', $r)) === '') {
                continue;
            }
            [$barkod, $ad, $grup, $alis, $satis, $kdv, $stok, $birim] = array_map(fn($x) => trim((string)$x), array_pad(array_slice($r, 0, 8), 8, ''));
            try {
                if (preg_match('/^\d[.,]\d+E\+?\d+$/i', $barkod)) {
                    throw new Hata('Barkod Excel tarafından bozulmuş (8,69E+12 gibi). Barkod sütununu "Sayı, 0 ondalık" yapıp yeniden kaydedin.');
                }
                $gad = buyuk($grup);
                if ($gad !== '' && !isset($gruplar[$gad])) {
                    $gruplar[$gad] = uuid();
                    $is->grup(['id' => $gruplar[$gad], 'ad' => $gad, 'sira' => count($gruplar), 'silindi' => 0]);
                }
                $eski = $barkod === '' ? null : bir('SELECT * FROM urunler WHERE isletme_id=? AND barkod=? AND silindi=0 LIMIT 1', [$iid, $barkod]);
                $id = $eski['id'] ?? uuid();
                $is->urun(['id' => $id, 'stok_kodu' => $eski['stok_kodu'] ?? (string)++$kod, 'barkod' => $barkod, 'ad' => buyuk($ad), 'grup_id' => $gad === '' ? ($eski['grup_id'] ?? null) : $gruplar[$gad],
                    'birim' => $birim === '' ? ($eski['birim'] ?? 'ADET') : (buyuk($birim) === 'KG' ? 'KG' : 'ADET'), 'alis' => $alis === '' ? (int)($eski['alis'] ?? 0) : sayiOku($alis, 100, 'Alış'), 'satis' => sayiOku($satis, 100, 'Satış'),
                    'kdv' => $kdv === '' ? (int)($eski['kdv'] ?? 0) : (int)$kdv, 'hizli' => (int)($eski['hizli'] ?? 0), 'resim' => $eski['resim'] ?? null, 'silindi' => 0]);
                $m = sayiOku($stok, 1000, 'Stok');
                // Stok yalnızca yeni ürüne işlenir; aynı dosya ikinci kez yüklenirse stok katlanmaz.
                if (!$eski && $m !== 0) {
                    $is->stokHareket($sube, ['id' => uuid(), 'urun_id' => $id, 'miktar' => $m, 'tur' => 'giris', 'aciklama' => 'Dosyadan aktarım', 'kullanici' => $ben['ad'], 'tarih' => date('Y-m-d H:i:s')]);
                }
                $eski ? $gunc++ : $yeni++;
            } catch (Hata $h) {
                throw new Hata("Satır $n: " . $h->getMessage() . ' Hiçbir ürün aktarılmadı.');
            }
        }
        return [$yeni, $gunc];
    });
    git('?s=urunler', "$yeni yeni ürün eklendi, $gunc ürün güncellendi.");
};
$goster = function () use ($subeler) { ?>
<p>İlk satır başlık olmalı, sütunlar şu sırada olmalı:</p><pre>Barkod;Ürün adı;Grup;Alış;Satış;KDV;Stok;Birim
8690000000012;SU 0,5 LT;MEŞRUBAT;7,50;10,00;1;120;ADET</pre>
<p>Barkodu kayıtlı ürünler güncellenir, diğerleri yeni eklenir. Stok yalnızca yeni ürünlere işlenir.</p>
<form method="post" enctype="multipart/form-data" class="form"><?= csrfAlan() ?><label>CSV dosyası<input type="file" name="dosya" accept=".csv,text/csv" required></label><label>Stoğun işleneceği şube<select name="sube"><?= sec($subeler, '') ?></select></label><div class="alt"><button class="dugme">Aktar</button></div></form><?php
};
