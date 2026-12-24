<?php
declare(strict_types=1);
require __DIR__ . '/../inc/temel.php';
if (!is_file(__DIR__ . '/../inc/config.php')) {
    header('Location: ../install/');
    exit;
}
require __DIR__ . '/../inc/veri.php';

set_exception_handler(function (Throwable $h): void {
    error_log((string)$h);
    http_response_code(500);
    echo '<!doctype html><meta charset="utf-8"><title>Hata</title><p>Beklenmeyen bir hata oluştu. Lütfen tekrar deneyin.</p>';
});
header("Content-Security-Policy: default-src 'self'; img-src 'self' data:; frame-ancestors 'none'; form-action 'self'; base-uri 'none'");
header('X-Content-Type-Options: nosniff');
header('X-Frame-Options: DENY');
header('Referrer-Policy: same-origin');
header('Cache-Control: no-store');
ini_set('session.use_strict_mode', '1');
session_set_cookie_params(['httponly' => true, 'samesite' => 'Lax', 'secure' => !empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off']);
session_name('kasapanel');
session_start();
$_SESSION['csrf'] ??= bin2hex(random_bytes(32));

function kullanici(): ?array
{
    static $k = false;
    if ($k === false) {
        $k = empty($_SESSION['kid']) ? null : bir("SELECT k.id,k.ad,k.kullanici_adi,k.rol,k.sifre_hash,k.isletme_id,i.ad isletme,i.aktif FROM kullanicilar k LEFT JOIN isletmeler i ON i.id=k.isletme_id WHERE k.id=? AND k.silindi=0 AND k.rol<>'kasiyer'", [$_SESSION['kid']]);
        // Şifre değişince diğer oturumlar düşer.
        if ($k && !hash_equals($_SESSION['iz'] ?? '', hash('sha256', (string)$k['sifre_hash']))) {
            $k = null;
        }
    }
    return $k;
}
function yetki(string $rol): array
{
    $k = kullanici();
    if (!$k) {
        header('Location: giris.php');
        exit;
    }
    if ($k['rol'] !== $rol) {
        http_response_code(403);
        exit('Bu sayfaya yetkiniz yok.');
    }
    return $k;
}
function csrfAlan(): string
{
    return '<input type="hidden" name="csrf" value="' . e($_SESSION['csrf']) . '">';
}
function csrfKontrol(): void
{
    if (!is_string($_POST['csrf'] ?? null) || !hash_equals($_SESSION['csrf'], $_POST['csrf'])) {
        http_response_code(403);
        exit('Oturum süresi dolmuş olabilir. Sayfayı yenileyip tekrar deneyin.');
    }
}
function p(string $k): string
{
    return is_string($_POST[$k] ?? null) ? trim($_POST[$k]) : '';
}
function g(string $k, string $v = ''): string
{
    return is_string($_GET[$k] ?? null) ? trim($_GET[$k]) : $v;
}
function git(string $adres, string $mesaj = ''): never
{
    if ($mesaj !== '') {
        $_SESSION['mesaj'] = $mesaj;
    }
    header("Location: $adres");
    exit;
}
function gunAl(string $k): string
{
    $d = DateTime::createFromFormat('!Y-m-d', g($k));
    return $d && $d->format('Y-m-d') === g($k) ? g($k) : date('Y-m-d');
}
function sec(array $liste, string|int|null $secili): string
{
    $s = '';
    foreach ($liste as $v => $ad) {
        $s .= '<option value="' . e($v) . '"' . ((string)$v === (string)$secili ? ' selected' : '') . '>' . e($ad) . '</option>';
    }
    return $s;
}
function sifreKontrol(string $s): string
{
    return mb_strlen($s) >= 10 ? password_hash($s, PASSWORD_DEFAULT) : throw new Hata('Panel şifresi en az 10 karakter olmalı.');
}
