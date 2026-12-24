<?php
declare(strict_types=1);

/**
 * Bir işletmenin verisine yazan bütün işlemler buradan geçer.
 * İşletme satırı kilitlendiği için aynı işletmenin yazmaları sıraya girer ve
 * kasalar "son gördüğüm rev" ile hiçbir değişikliği kaçırmadan eşitlenir.
 */
final class Isletme
{
    private ?int $rev = null;

    public function __construct(public readonly int $id)
    {
    }

    public function islem(callable $fn): mixed
    {
        db()->beginTransaction();
        try {
            $r = bir('SELECT rev FROM isletmeler WHERE id=? FOR UPDATE', [$this->id]);
            if (!$r) {
                throw new Hata('İşletme bulunamadı.');
            }
            $this->rev = (int)$r['rev'];
            $sonuc = $fn();
            q('UPDATE isletmeler SET rev=? WHERE id=?', [$this->rev, $this->id]);
            db()->commit();
            return $sonuc;
        } catch (Throwable $h) {
            if (db()->inTransaction()) {
                db()->rollBack();
            }
            throw $h;
        } finally {
            $this->rev = null;
        }
    }

    public function yeniRev(): int
    {
        if ($this->rev === null) {
            throw new LogicException('Yazma işlemi islem() içinde yapılmalı.');
        }
        return ++$this->rev;
    }

    /** Kimlikler istemciden gelir; başka işletmenin kaydının üstüne yazılmasını engeller. */
    private function sahiplik(string $tablo, string $id): bool
    {
        $r = bir("SELECT isletme_id FROM $tablo WHERE id=?", [$id]);
        if ($r && (int)$r['isletme_id'] !== $this->id) {
            throw new Hata('Kayıt bu işletmeye ait değil.');
        }
        return $r !== null;
    }

    public function grup(array $v): void
    {
        $id = Al::uuid($v, 'id');
        $this->sahiplik('gruplar', $id);
        q('INSERT INTO gruplar(id,isletme_id,ad,sira,silindi,rev) VALUES(?,?,?,?,?,?) ON DUPLICATE KEY UPDATE ad=VALUES(ad),sira=VALUES(sira),silindi=VALUES(silindi),rev=VALUES(rev)',
            [$id, $this->id, Al::metin($v, 'ad', 60, true), Al::tam($v, 'sira', -1000000, 1000000), Al::tam($v, 'silindi', 0, 1), $this->yeniRev()]);
    }

    public function urun(array $v): void
    {
        $id = Al::uuid($v, 'id');
        $this->sahiplik('urunler', $id);
        $grup = Al::uuid($v, 'grup_id', false);
        if ($grup !== null && !bir('SELECT 1 FROM gruplar WHERE id=? AND isletme_id=?', [$grup, $this->id])) {
            $grup = null;
        }
        q('INSERT INTO urunler(id,isletme_id,stok_kodu,barkod,ad,grup_id,birim,alis,satis,kdv,hizli,resim,silindi,rev) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)
           ON DUPLICATE KEY UPDATE stok_kodu=VALUES(stok_kodu),barkod=VALUES(barkod),ad=VALUES(ad),grup_id=VALUES(grup_id),birim=VALUES(birim),alis=VALUES(alis),
           satis=VALUES(satis),kdv=VALUES(kdv),hizli=VALUES(hizli),resim=VALUES(resim),silindi=VALUES(silindi),rev=VALUES(rev)',
            [$id, $this->id, Al::metin($v, 'stok_kodu', 40), Al::metin($v, 'barkod', 40), Al::metin($v, 'ad', 150, true), $grup, ($v['birim'] ?? '') === 'KG' ? 'KG' : 'ADET',
                Al::tam($v, 'alis'), Al::tam($v, 'satis'), Al::tam($v, 'kdv', 0, 100), Al::tam($v, 'hizli', 0, 1), Al::resim($v['resim'] ?? null), Al::tam($v, 'silindi', 0, 1), $this->yeniRev()]);
    }

    public function cari(array $v): void
    {
        $id = Al::uuid($v, 'id');
        $this->sahiplik('cariler', $id);
        q('INSERT INTO cariler(id,isletme_id,ad,telefon,adres,silindi,rev) VALUES(?,?,?,?,?,?,?) ON DUPLICATE KEY UPDATE ad=VALUES(ad),telefon=VALUES(telefon),adres=VALUES(adres),silindi=VALUES(silindi),rev=VALUES(rev)',
            [$id, $this->id, Al::metin($v, 'ad', 150, true), Al::metin($v, 'telefon', 30), Al::metin($v, 'adres', 250), Al::tam($v, 'silindi', 0, 1), $this->yeniRev()]);
    }

    public function stokDegistir(int $sube, string $urun, int $fark): void
    {
        q('INSERT INTO stoklar(isletme_id,sube_id,urun_id,miktar,rev) VALUES(?,?,?,?,?) ON DUPLICATE KEY UPDATE miktar=miktar+VALUES(miktar),rev=VALUES(rev)',
            [$this->id, $sube, $urun, $fark, $this->yeniRev()]);
    }

    public function stokHareket(int $sube, array $v): void
    {
        $urun = Al::uuid($v, 'urun_id');
        if (!$this->sahiplik('urunler', $urun)) {
            throw new Hata('Ürün bulunamadı.');
        }
        $m = Al::tam($v, 'miktar', -1000000000000, 1000000000000);
        q('INSERT INTO stok_hareketler(id,isletme_id,sube_id,urun_id,miktar,tur,aciklama,kullanici,tarih) VALUES(?,?,?,?,?,?,?,?,?)',
            [Al::uuid($v, 'id'), $this->id, $sube, $urun, $m, Al::metin($v, 'tur', 20, true), Al::metin($v, 'aciklama', 200), Al::metin($v, 'kullanici', 100), Al::tarih($v, 'tarih')]);
        $this->stokDegistir($sube, $urun, $m);
    }

    public function cariHareket(int $sube, string $id, string $cari, string $tur, int $tutar, string $odeme, string $aciklama, string $kullanici, string $tarih): void
    {
        if (!$this->sahiplik('cariler', $cari)) {
            throw new Hata('Müşteri bulunamadı.');
        }
        q('INSERT INTO cari_hareketler(id,isletme_id,sube_id,cari_id,tur,tutar,odeme,aciklama,kullanici,tarih) VALUES(?,?,?,?,?,?,?,?,?,?)', [$id, $this->id, $sube, $cari, $tur, $tutar, $odeme, $aciklama, $kullanici, $tarih]);
        q('UPDATE cariler SET bakiye=bakiye+?, rev=? WHERE id=?', [$tutar, $this->yeniRev(), $cari]);
    }

    public function tahsilat(int $sube, array $v): void
    {
        $this->cariHareket($sube, Al::uuid($v, 'id'), Al::uuid($v, 'cari_id'), 'tahsilat', -Al::tam($v, 'tutar', 1), Al::secenek($v, 'odeme', ['nakit', 'kart', 'havale']),
            Al::metin($v, 'aciklama', 200), Al::metin($v, 'kullanici', 100), Al::tarih($v, 'tarih'));
    }

    public function gider(int $sube, array $v): void
    {
        q('INSERT INTO giderler(id,isletme_id,sube_id,tarih,aciklama,tutar,odeme,kullanici) VALUES(?,?,?,?,?,?,?,?)',
            [Al::uuid($v, 'id'), $this->id, $sube, Al::tarih($v, 'tarih'), Al::metin($v, 'aciklama', 200, true), Al::tam($v, 'tutar', 1), Al::secenek($v, 'odeme', ['nakit', 'kart', 'havale']), Al::metin($v, 'kullanici', 100)]);
    }

    public function satis(int $sube, int $cihaz, array $v): void
    {
        $id = Al::uuid($v, 'id');
        $tur = Al::secenek($v, 'tur', ['satis', 'iade']);
        $cari = Al::uuid($v, 'cari_id', false);
        if ($cari !== null && !$this->sahiplik('cariler', $cari)) {
            throw new Hata('Müşteri bulunamadı.');
        }
        $kalemler = is_array($v['kalemler'] ?? null) ? array_values($v['kalemler']) : [];
        if (!$kalemler || count($kalemler) > 1000) {
            throw new Hata('Satış kalemleri geçersiz.');
        }
        $ara = 0;
        $satirlar = [];
        foreach ($kalemler as $k) {
            $m = Al::tam($k, 'miktar', 1);
            $f = Al::tam($k, 'fiyat');
            $i = Al::tam($k, 'iskonto');
            $t = Al::tam($k, 'tutar');
            if ($t !== (int)round($m * $f / 1000) - $i) {
                throw new Hata('Satır tutarı tutarsız.');
            }
            $ara += $t;
            $satirlar[] = [Al::uuid($k, 'urun_id', false), Al::metin($k, 'barkod', 40), Al::metin($k, 'ad', 150, true), $m, $f, $i, $t, Al::tam($k, 'kdv', 0, 100)];
        }
        $isk = Al::tam($v, 'iskonto');
        $toplam = Al::tam($v, 'toplam');
        $odemeler = [];
        foreach (is_array($v['odemeler'] ?? null) ? $v['odemeler'] : [] as $o) {
            $odemeler[Al::secenek($o, 'tur', ['nakit', 'kart', 'havale', 'veresiye'])] = Al::tam($o, 'tutar', 1);
        }
        if ($ara !== Al::tam($v, 'ara') || $toplam !== $ara - $isk || array_sum($odemeler) !== $toplam) {
            throw new Hata('Satış toplamı tutarsız.');
        }
        $no = Al::metin($v, 'no', 30, true);
        $tarih = Al::tarih($v, 'tarih');
        $kullanici = Al::metin($v, 'kullanici', 100);
        q('INSERT INTO satislar(id,isletme_id,sube_id,cihaz_id,no,tarih,tur,kasa,kullanici,cari_id,ara,iskonto,toplam) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)',
            [$id, $this->id, $sube, $cihaz, $no, $tarih, $tur, Al::tam($v, 'kasa', 1, 99), $kullanici, $cari, $ara, $isk, $toplam]);
        $yon = $tur === 'satis' ? 1 : -1;
        foreach ($satirlar as $i => $s) {
            q('INSERT INTO satis_kalemler(satis_id,sira,urun_id,barkod,ad,miktar,fiyat,iskonto,tutar,kdv) VALUES(?,?,?,?,?,?,?,?,?,?)', [$id, $i, ...$s]);
            if ($s[0] !== null && $this->sahiplik('urunler', $s[0])) {
                $this->stokDegistir($sube, $s[0], -$yon * $s[3]);
            }
        }
        foreach ($odemeler as $t => $tutar) {
            q('INSERT INTO satis_odemeler VALUES(?,?,?)', [$id, $t, $tutar]);
        }
        if (isset($odemeler['veresiye'])) {
            if ($cari === null) {
                throw new Hata('Veresiye satışta müşteri zorunlu.');
            }
            $this->cariHareket($sube, uuid(), $cari, $tur, $yon * $odemeler['veresiye'], '', $no, $kullanici, $tarih);
        }
    }
}

/** Dışarıdan gelen dizi alanlarını doğrulayarak okur. */
final class Al
{
    public static function tam(array $v, string $k, int $enAz = 0, int $enCok = 100000000000000): int
    {
        $x = $v[$k] ?? 0;
        if (!is_int($x) || $x < $enAz || $x > $enCok) {
            throw new Hata("$k alanı geçersiz.");
        }
        return $x;
    }
    public static function metin(array $v, string $k, int $enCok, bool $zorunlu = false): string
    {
        $x = $v[$k] ?? '';
        if (!is_string($x) || !mb_check_encoding($x, 'UTF-8')) {
            throw new Hata("$k alanı geçersiz.");
        }
        $x = mb_substr(trim($x), 0, $enCok);
        if ($zorunlu && $x === '') {
            throw new Hata("$k alanı boş olamaz.");
        }
        return $x;
    }
    public static function uuid(array $v, string $k, bool $zorunlu = true): ?string
    {
        $x = $v[$k] ?? null;
        if (!$zorunlu && ($x === null || $x === '')) {
            return null;
        }
        if (!is_string($x) || !preg_match('/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/D', $x)) {
            throw new Hata("$k alanı geçersiz.");
        }
        return $x;
    }
    public static function secenek(array $v, string $k, array $liste): string
    {
        $x = $v[$k] ?? null;
        if (!in_array($x, $liste, true)) {
            throw new Hata("$k alanı geçersiz.");
        }
        return $x;
    }
    public static function tarih(array $v, string $k): string
    {
        $x = $v[$k] ?? '';
        $d = is_string($x) ? DateTime::createFromFormat('!Y-m-d H:i:s', $x) : false;
        if (!$d || $d->format('Y-m-d H:i:s') !== $x) {
            throw new Hata("$k alanı geçersiz.");
        }
        return $x;
    }
    /** Küçük JPEG/PNG'yi GD ile yeniden üretir; içine gizlenmiş veri taşınmaz. */
    public static function resim(mixed $x): ?string
    {
        if ($x === null || $x === '') {
            return null;
        }
        if (!is_string($x) || strlen($x) > 400000 || !preg_match('~^data:image/(jpeg|png);base64,([A-Za-z0-9+/=]+)$~D', $x, $m)) {
            throw new Hata('Ürün resmi geçersiz.');
        }
        return self::resimIsle((string)base64_decode($m[2], true));
    }
    public static function resimIsle(string $ham): string
    {
        $b = @getimagesizefromstring($ham);
        if (!$b || !in_array($b[2], [IMAGETYPE_JPEG, IMAGETYPE_PNG, IMAGETYPE_WEBP], true) || $b[0] * $b[1] > 40000000 || !($g = @imagecreatefromstring($ham))) {
            throw new Hata('Resim okunamadı. JPG, PNG veya WEBP yükleyin.');
        }
        $o = min(1, 200 / max($b[0], $b[1]));
        $w = max(1, (int)round($b[0] * $o));
        $h = max(1, (int)round($b[1] * $o));
        $y = imagecreatetruecolor($w, $h);
        imagefill($y, 0, 0, imagecolorallocate($y, 255, 255, 255));
        imagecopyresampled($y, $g, 0, 0, 0, 0, $w, $h, $b[0], $b[1]);
        ob_start();
        imagejpeg($y, null, 82);
        return 'data:image/jpeg;base64,' . base64_encode((string)ob_get_clean());
    }
}
