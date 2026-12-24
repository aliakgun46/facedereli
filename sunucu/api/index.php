<?php
declare(strict_types=1);
require __DIR__ . '/../inc/temel.php';
require __DIR__ . '/../inc/veri.php';

const SAYFA = 300;

function yanit(array $v, int $kod = 200): never
{
    http_response_code($kod);
    header('Content-Type: application/json; charset=utf-8');
    header('Cache-Control: no-store');
    echo json_encode($v, JSON_UNESCAPED_UNICODE | JSON_THROW_ON_ERROR);
    exit;
}

/** Cihaz etkinleştirme: lisans anahtarı ile bir defaya mahsus cihaz anahtarı verir. */
function etkinlestir(array $g): array
{
    $anahtar = 'lisans|' . ip();
    denemeKontrol($anahtar);
    $i = bir('SELECT * FROM isletmeler WHERE lisans=?', [strtoupper(Al::metin($g, 'lisans', 24, true))]);
    if (!$i || !$i['aktif'] || $i['lisans_bitis'] < date('Y-m-d')) {
        denemeYaz($anahtar);
        throw new Hata($i ? 'Bu lisans aktif değil.' : 'Lisans anahtarı hatalı.');
    }
    $subeler = hepsi('SELECT id,ad FROM subeler WHERE isletme_id=? AND aktif=1 ORDER BY id', [$i['id']]);
    if (empty($g['sube_id'])) {
        return ['isletme' => $i['ad'], 'subeler' => $subeler];
    }
    $sube = array_values(array_filter($subeler, fn($s) => $s['id'] === $g['sube_id']))[0] ?? throw new Hata('Şube bulunamadı.');
    $ad = Al::metin($g, 'cihaz_ad', 100, true);
    $token = bin2hex(random_bytes(32));
    $id = (new Isletme((int)$i['id']))->islem(function () use ($i, $sube, $ad, $token) {
        $n = bir('SELECT COUNT(*) n FROM cihazlar WHERE isletme_id=? AND aktif=1', [$i['id']]);
        if ($n['n'] >= $i['max_cihaz']) {
            throw new Hata("Lisansınızın cihaz sınırı ({$i['max_cihaz']}) dolu. Panelden kullanılmayan cihazı kapatın.");
        }
        q('INSERT INTO cihazlar(isletme_id,sube_id,ad,token_hash) VALUES(?,?,?,?)', [$i['id'], $sube['id'], $ad, hash('sha256', $token)]);
        return (int)db()->lastInsertId();
    });
    logla("Cihaz etkinleştirildi: $ad", 'cihaz', (int)$i['id']);
    return ['token' => $token, 'cihaz' => ['id' => $id, 'ad' => $ad], 'sube' => $sube];
}

function olayIsle(Isletme $is, array $c, array $o): void
{
    $id = Al::uuid($o, 'id');
    $v = is_array($o['veri'] ?? null) ? $o['veri'] : throw new Hata('Olay verisi yok.');
    $is->islem(function () use ($is, $c, $o, $v, $id) {
        // Bağlantı koptuğu için ikinci kez gönderilen olay tekrar işlenmez.
        if (q('INSERT IGNORE INTO islenen_olaylar(isletme_id,olay_id) VALUES(?,?)', [$is->id, $id])->rowCount() === 0) {
            return;
        }
        $sube = (int)$c['sube_id'];
        match ($o['tur'] ?? '') {
            'satis' => $is->satis($sube, (int)$c['id'], $v),
            'tahsilat' => $is->tahsilat($sube, $v),
            'gider' => $is->gider($sube, $v),
            'stok' => $is->stokHareket($sube, $v),
            'urun' => $is->urun($v),
            'grup' => $is->grup($v),
            'cari' => $is->cari($v),
            default => throw new Hata('Bilinmeyen olay türü.'),
        };
    });
}

function esitle(array $g): array
{
    $token = (string)($_SERVER['HTTP_X_CIHAZ_TOKEN'] ?? '');
    $c = preg_match('/^[0-9a-f]{64}$/D', $token) ? bir('SELECT * FROM cihazlar WHERE token_hash=? AND aktif=1', [hash('sha256', $token)]) : null;
    if (!$c) {
        yanit(['hata' => 'Bu cihazın yetkisi kaldırılmış.'], 401);
    }
    q('UPDATE cihazlar SET son_gorulme=NOW(), surum=? WHERE id=?', [Al::metin($g, 'surum', 20), $c['id']]);
    $is = new Isletme((int)$c['isletme_id']);
    $kabul = $red = [];
    $olaylar = is_array($g['olaylar'] ?? null) ? array_slice($g['olaylar'], 0, 100) : [];
    foreach ($olaylar as $o) {
        if (!is_array($o) || !is_string($o['id'] ?? null)) {
            throw new Hata('Olay biçimi geçersiz.');
        }
        try {
            olayIsle($is, $c, $o);
            $kabul[] = $o['id'];
        } catch (Hata $h) {
            $red[] = ['id' => $o['id'], 'hata' => $h->getMessage()];
        }
    }

    $rev = Al::tam($g, 'rev');
    // Tek anlık görüntü: rev ile satırlar birbiriyle tutarlı okunur.
    db()->beginTransaction();
    $i = bir('SELECT ad,telefon,adres,fis_notu,lisans_bitis,aktif,rev FROM isletmeler WHERE id=?', [$is->id]);
    $sql = [
        'gruplar' => ['SELECT id,ad,sira,silindi,rev FROM gruplar WHERE isletme_id=?', $is->id],
        'urunler' => ['SELECT id,stok_kodu,barkod,ad,grup_id,birim,alis,satis,kdv,hizli,resim,silindi,rev FROM urunler WHERE isletme_id=?', $is->id],
        'cariler' => ['SELECT id,ad,telefon,adres,bakiye,silindi,rev FROM cariler WHERE isletme_id=?', $is->id],
        'kullanicilar' => ['SELECT id,ad,kullanici_adi,rol,izinler,pin_hash,silindi,rev FROM kullanicilar WHERE isletme_id=?', $is->id],
        'stoklar' => ['SELECT urun_id,miktar,rev FROM stoklar WHERE sube_id=?', $c['sube_id']],
    ];
    $yeni = (int)$i['rev'];
    $degisen = [];
    foreach ($sql as $t => [$s, $sahip]) {
        $degisen[$t] = hepsi("$s AND rev>? ORDER BY rev LIMIT " . SAYFA, [$sahip, $rev]);
        if (count($degisen[$t]) === SAYFA) {
            $yeni = min($yeni, (int)end($degisen[$t])['rev']);
        }
    }
    db()->commit();
    foreach ($degisen as $t => $l) {
        $degisen[$t] = array_values(array_filter($l, fn($r) => $r['rev'] <= $yeni));
    }
    $devam = $yeni < (int)$i['rev'];
    unset($i['rev']);
    return ['kabul' => $kabul, 'red' => $red, 'degisen' => $degisen, 'rev' => $yeni, 'devam' => $devam, 'isletme' => $i];
}

try {
    if (!is_file(__DIR__ . '/../inc/config.php')) {
        yanit(['hata' => 'Sunucu henüz kurulmamış.'], 503);
    }
    if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
        yanit(['hata' => 'Yalnızca POST kabul edilir.'], 405);
    }
    $g = json_decode((string)file_get_contents('php://input', false, null, 0, 20000000), true, 16);
    if (!is_array($g)) {
        yanit(['hata' => 'İstek okunamadı.'], 400);
    }
    yanit(match ($_GET['islem'] ?? '') {
        'etkinlestir' => etkinlestir($g),
        'esitle' => esitle($g),
        default => yanit(['hata' => 'Bilinmeyen işlem.'], 404),
    });
} catch (Hata $h) {
    yanit(['hata' => $h->getMessage()], 422);
} catch (Throwable $h) {
    error_log((string)$h);
    yanit(['hata' => 'Sunucuda beklenmeyen bir hata oluştu.'], 500);
}
