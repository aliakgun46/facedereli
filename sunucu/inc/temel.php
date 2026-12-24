<?php
declare(strict_types=1);
error_reporting(E_ALL);
ini_set('display_errors', '0');
ini_set('log_errors', '1');
ini_set('error_log', __DIR__ . '/../logs/hata.log');
date_default_timezone_set('Europe/Istanbul');

final class Hata extends RuntimeException
{
}

function db(): PDO
{
    static $db = null;
    if ($db === null) {
        $c = require __DIR__ . '/config.php';
        $db = baglan($c);
    }
    return $db;
}

function baglan(array $c): PDO
{
    return new PDO("mysql:host={$c['db_host']};dbname={$c['db_ad']};charset=utf8mb4", $c['db_kullanici'], $c['db_sifre'], [
        PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION, PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC, PDO::ATTR_EMULATE_PREPARES => false,
        PDO::MYSQL_ATTR_INIT_COMMAND => "SET NAMES utf8mb4 COLLATE utf8mb4_turkish_ci, time_zone='+03:00', sql_mode='STRICT_TRANS_TABLES,NO_ENGINE_SUBSTITUTION'",
    ]);
}

function q(string $sql, array $p = []): PDOStatement
{
    $s = db()->prepare($sql);
    $s->execute($p);
    return $s;
}
function bir(string $sql, array $p = []): ?array
{
    return q($sql, $p)->fetch() ?: null;
}
function hepsi(string $sql, array $p = []): array
{
    return q($sql, $p)->fetchAll();
}

function e(mixed $x): string
{
    return htmlspecialchars((string)$x, ENT_QUOTES, 'UTF-8');
}
function para(int|string|null $k): string
{
    return number_format((int)$k / 100, 2, ',', '.');
}
function miktar(int|string|null $m): string
{
    $s = number_format((int)$m / 1000, 3, ',', '.');
    return rtrim(rtrim($s, '0'), ',');
}
/** "1.234,50" gibi yazımı ölçekli tam sayıya çevirir (para için 100, miktar için 1000). */
function sayiOku(string $s, int $olcek, string $ad): int
{
    $s = preg_replace('/[₺\s]/u', '', $s) ?? '';
    if ($s === '') {
        return 0;
    }
    if (str_contains($s, ',')) {
        $s = str_replace(['.', ','], ['', '.'], $s);
    } elseif (preg_match('/^-?\d{1,3}(\.\d{3})+$/', $s)) {
        $s = str_replace('.', '', $s);
    }
    if (!is_numeric($s) || abs((float)$s) > 1e10) {
        throw new Hata("$ad geçersiz.");
    }
    return (int)round((float)$s * $olcek);
}
function buyuk(string $s): string
{
    return mb_strtoupper(str_replace(['i', 'ı'], ['İ', 'I'], $s), 'UTF-8');
}
function uuid(): string
{
    $b = random_bytes(16);
    $b[6] = chr(ord($b[6]) & 0x0f | 0x40);
    $b[8] = chr(ord($b[8]) & 0x3f | 0x80);
    return vsprintf('%s%s-%s-%s-%s-%s%s%s', str_split(bin2hex($b), 4));
}
function lisansUret(): string
{
    $h = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    $s = '';
    for ($i = 0; $i < 20; $i++) {
        $s .= ($i && $i % 5 === 0 ? '-' : '') . $h[random_int(0, 31)];
    }
    return $s;
}
/** Kasa programı şifreyi internetsiz doğrulayabilsin diye PBKDF2 kullanılır; panel şifresinden ayrıdır. */
function pinHash(string $pin): string
{
    $t = random_bytes(16);
    return '210000$' . bin2hex($t) . '$' . hash_pbkdf2('sha256', $pin, $t, 210000, 64);
}

function ip(): string
{
    return substr((string)($_SERVER['REMOTE_ADDR'] ?? ''), 0, 45);
}
function logla(string $olay, string $kullanici = '', ?int $isletme = null): void
{
    q('INSERT INTO guvenlik_log(isletme_id,kullanici,olay,ip) VALUES(?,?,?,?)', [$isletme, mb_substr($kullanici, 0, 100), mb_substr($olay, 0, 250), ip()]);
}
function denemeKontrol(string $anahtar, int $sinir = 8, int $dakika = 15): void
{
    $n = bir('SELECT COUNT(*) n FROM denemeler WHERE anahtar=? AND zaman > NOW() - INTERVAL ' . $dakika . ' MINUTE', [hash('sha256', $anahtar)]);
    if ($n['n'] >= $sinir) {
        throw new Hata('Çok fazla deneme yapıldı. Lütfen 15 dakika sonra tekrar deneyin.');
    }
}
function denemeYaz(string $anahtar): void
{
    q('INSERT INTO denemeler VALUES(?,NOW())', [hash('sha256', $anahtar)]);
    q('DELETE FROM denemeler WHERE zaman < NOW() - INTERVAL 1 DAY');
}
