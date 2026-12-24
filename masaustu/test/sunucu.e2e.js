'use strict';
// Sunucunun geçici bir kopyasını boş bir veritabanına kurar ve gerçek HTTP üzerinden dener.
// Gerekenler: php, erişilebilir MySQL/MariaDB. TEST_DB_KULLANICI / TEST_DB_SIFRE ile bağlanır; "kasa_test_*" veritabanı açıp siler.
const test = require('node:test');
const assert = require('node:assert/strict');
const { spawn, execFileSync } = require('node:child_process');
const { randomUUID } = require('node:crypto');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { Depo } = require('../src/depo');
const { Esitleyici, istek } = require('../src/esitle');

const KUL = process.env.TEST_DB_KULLANICI || 'kasa', SIF = process.env.TEST_DB_SIFRE || 'kasa';
const DB = `kasa_test_${process.pid}`, PORT = 18000 + (process.pid % 2000), KOK = `http://127.0.0.1:${PORT}`;
const sql = (s, db = '') => execFileSync('php', ['-r', `$d=new PDO("mysql:host=127.0.0.1;charset=utf8mb4"${db ? `.";dbname=${db}"` : ''},$argv[1],$argv[2]);$r=$d->query($argv[3]);echo json_encode($r->columnCount()?$r->fetchAll(PDO::FETCH_ASSOC):[]);`, KUL, SIF, s]).toString();
let php, klasor;

class Tarayici {
  constructor() { this.cerez = ''; }
  async al(yol, govde) {
    const r = await fetch(KOK + yol, { method: govde ? 'POST' : 'GET', body: govde, headers: { cookie: this.cerez }, redirect: 'manual' });
    for (const c of r.headers.getSetCookie()) this.cerez = c.split(';')[0];
    return { kod: r.status, yer: r.headers.get('location'), metin: await r.text() };
  }
  async gonder(yol, alanlar) {
    const s = await this.al(yol);
    const csrf = /name="csrf" value="(\w+)"/.exec(s.metin)?.[1];
    const f = new FormData();
    if (csrf) f.set('csrf', csrf);
    for (const [k, v] of Object.entries(alanlar)) for (const x of [v].flat()) f.append(k, x);
    return this.al(yol, f);
  }
}
const gun = (n) => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);

test.before(async () => {
  klasor = fs.mkdtempSync(path.join(os.tmpdir(), 'kasa-'));
  fs.cpSync(path.join(__dirname, '../../sunucu'), klasor, { recursive: true, filter: (f) => !/config\.php$|install\.lock$/.test(f) });
  sql(`CREATE DATABASE ${DB} CHARACTER SET utf8mb4`);
  php = spawn('php', ['-S', `127.0.0.1:${PORT}`, '-t', klasor], { stdio: 'ignore', env: { ...process.env, PHP_CLI_SERVER_WORKERS: '4' }, detached: true });
  for (let i = 0; i < 50; i++) { try { await fetch(KOK + '/api/index.php'); break; } catch { await new Promise((r) => setTimeout(r, 100)); } }
});
test.after(() => {
  try { process.kill(-php.pid); } catch { /* zaten kapandı */ }
  sql(`DROP DATABASE IF EXISTS ${DB}`);
  const log = path.join(klasor, 'logs/hata.log');
  const hata = fs.existsSync(log) ? fs.readFileSync(log, 'utf8') : '';
  fs.rmSync(klasor, { recursive: true, force: true });
  assert.equal(hata, '', 'PHP hata günlüğü boş olmalı');
});

test('kurulumdan eşitlemeye bütün akış', async (t) => {
  const kur = { db_host: '127.0.0.1', db_ad: DB, db_kullanici: KUL, db_sifre: SIF, ad: 'Ana Yönetici', kullanici: 'patron', sifre: 'cok-gizli-sifre' };
  const s = new Tarayici(), y = new Tarayici(), y2 = new Tarayici();
  let lisans, lisans2, a, b, c;

  await t.test('kurulum bir kez çalışır', async () => {
    assert.match((await s.gonder('/install/index.php', { ...kur, sifre: 'kisa' })).metin, /en az 10/);
    assert.match((await s.gonder('/install/index.php', kur)).metin, /Kurulum tamamlandı/);
    assert.equal((await s.al('/install/index.php')).kod, 403);
  });

  await t.test('ana yönetici işletme açar', async () => {
    assert.equal((await s.al('/panel/index.php')).yer, 'giris.php');
    assert.match((await s.gonder('/panel/giris.php', { kullanici: 'patron', sifre: 'yanlis' })).metin, /hatalı/);
    assert.equal((await s.gonder('/panel/giris.php', { kullanici: 'patron', sifre: kur.sifre })).yer, 'index.php');
    const isl = (ad, kad) => s.gonder('/panel/index.php?s=isletmeler', { ad, lisans_bitis: gun(365), max_cihaz: '2', yonetici: 'Ali', kullanici_adi: kad, sifre: 'panel-sifresi-1', pin: '1234' });
    assert.equal((await isl('Birinci Market', 'market1')).kod, 302);
    assert.equal((await isl('İkinci Büfe', 'bufe2')).kod, 302);
    const l = JSON.parse(sql('SELECT lisans FROM isletmeler ORDER BY id', DB));
    [lisans, lisans2] = l.map((x) => x.lisans);
    assert.equal((await s.al('/panel/index.php?s=urunler')).kod, 404);
    for (const p of ['isletmeler', 'surum', 'log', 'sifre']) assert.equal((await s.al(`/panel/index.php?s=${p}`)).kod, 200, p);
  });

  await t.test('CSRF olmadan işlem yapılmaz', async () => {
    const f = new FormData(); f.set('ad', 'X');
    assert.equal((await s.al('/panel/index.php?s=isletmeler', f)).kod, 403);
  });

  const kasa = async (l, sube, ad) => {
    const r = await istek(fetch, KOK, 'etkinlestir', { lisans: l, sube_id: sube, cihaz_ad: ad });
    const depo = new Depo(':memory:');
    depo.ayarYaz('sunucu', KOK); depo.ayarYaz('cihaz', r.cihaz);
    const es = new Esitleyici({ depo, getir: fetch, tokenOku: () => r.token, surum: '1.0.0' });
    await es.calistir();
    assert.equal(es.durum.mesaj, 'Bağlı');
    return { depo, es, token: r.token };
  };
  const esitle = async (k) => { await k.es.calistir(); assert.equal(k.es.durum.mesaj, 'Bağlı'); assert.deepEqual(k.depo.kuyrukHatalari(), []); };

  await t.test('cihazlar etkinleşir, sınır aşılmaz', async () => {
    await y.gonder('/panel/giris.php', { kullanici: 'market1', sifre: 'panel-sifresi-1' });
    await y2.gonder('/panel/giris.php', { kullanici: 'bufe2', sifre: 'panel-sifresi-1' });
    await y.gonder('/panel/index.php?s=subeler', { ad: 'çarşı şubesi' });
    await assert.rejects(istek(fetch, KOK, 'etkinlestir', { lisans: 'YANLIS' }), /hatalı/);
    const l = await istek(fetch, KOK, 'etkinlestir', { lisans });
    assert.deepEqual(l.subeler.map((x) => x.ad), ['MERKEZ', 'ÇARŞI ŞUBESİ']);
    a = await kasa(lisans, l.subeler[0].id, 'Kasa A'); b = await kasa(lisans, l.subeler[1].id, 'Kasa B');
    await assert.rejects(kasa(lisans, l.subeler[0].id, 'Kasa C'), /sınırı/);
    c = await kasa(lisans2, (await istek(fetch, KOK, 'etkinlestir', { lisans: lisans2 })).subeler[0].id, 'Büfe');
    assert.equal(a.depo.giris(a.depo.kasiyerler()[0].id, '1234').rol, 'yonetici');
  });

  await t.test('ürün, satış, veresiye ve stok iki kasada tutar', async () => {
    const g = a.depo.grupKaydet({ ad: 'içecek' });
    const resim = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==';
    const u = a.depo.urunKaydet({ ad: 'ılık süt', barkod: '869001', grup_id: g, alis: 1000, satis: 1500, kdv: 1, hizli: 1, resim, stok: 10000 });
    const m = a.depo.cariKaydet({ ad: 'mehmet işçi' });
    const k = { urun_id: u, barkod: '869001', ad: 'ILIK SÜT', miktar: 2000, fiyat: 1500, iskonto: 100, kdv: 1 };
    a.depo.satisKaydet({ kalemler: [k], iskonto: 200, odemeler: [{ tur: 'nakit', tutar: 700 }, { tur: 'veresiye', tutar: 2000 }], cari_id: m, kullanici: 'Ali' });
    await esitle(a); await esitle(b); await esitle(c);
    assert.equal(b.depo.barkodBul('869001').urunler[0].ad, 'ILIK SÜT');
    assert.match(b.depo.urun(u).resim, /^data:image\/jpeg/);
    assert.equal(b.depo.urun(u).stok, 0, 'stok şubeye özeldir');
    assert.equal(b.depo.cariAra('işçi')[0].bakiye, 2000);
    assert.equal(c.depo.urunAra().length, 0, 'başka işletme görmez');
    b.depo.tahsilat({ cari_id: m, tutar: 500, odeme: 'nakit' });
    b.depo.giderEkle({ tutar: 100, odeme: 'nakit', aciklama: 'çay' });
    b.depo.satisKaydet({ tur: 'iade', kalemler: [{ ...k, iskonto: 0, miktar: 1000 }], odemeler: [{ tur: 'nakit', tutar: 1500 }] });
    await esitle(b); await esitle(a);
    assert.equal(a.depo.cariAra()[0].bakiye, 1500);
    assert.equal(a.depo.urun(u).stok, 8000);
    assert.equal(b.depo.urun(u).stok, 1000);
    a.depo.sayim({ urun_id: u, sayilan: 7000 }); await esitle(a);
    assert.equal(a.depo.urun(u).stok, 7000);

    // Panelden fiyat değişikliği kasalara iner
    const r = await y.gonder(`/panel/index.php?s=urun&id=${u}`, { ad: 'ılık süt', barkod: '869001', stok_kodu: '1', grup_id: g, birim: 'ADET', alis: '10', satis: '17,50', kdv: '1', hizli: '1' });
    assert.equal(r.kod, 302);
    await y.gonder(`/panel/index.php?s=urun&id=${u}`, { is: 'stok', sube: String(JSON.parse(sql('SELECT MIN(id) i FROM subeler', DB))[0].i), miktar: '5' });
    await esitle(a);
    assert.equal(a.depo.urun(u).satis, 1750); assert.equal(a.depo.urun(u).stok, 12000);

    for (const p of ['ozet', 'satislar', 'urunler', 'urun', `urun&id=${u}`, 'aktar', 'gruplar', 'cariler', `cari&id=${m}`, 'giderler', 'subeler', 'cihazlar', 'kullanicilar', 'isletme', 'sifre']) {
      const x = await y.al(`/panel/index.php?s=${p}`);
      assert.equal(x.kod, 200, p); assert.match(x.metin, /<\/html>\s*$/, p);
    }
    const satisId = JSON.parse(sql("SELECT id FROM satislar WHERE tur='satis'", DB))[0].id;
    assert.match((await y.al(`/panel/index.php?s=satis&id=${satisId}`)).metin, /ILIK SÜT/);
    assert.equal((await y2.al(`/panel/index.php?s=satis&id=${satisId}`)).kod, 302, 'başka işletmenin satışı açılmaz');
    assert.equal((await y2.al(`/panel/index.php?s=urun&id=${u}`)).kod, 302);
    assert.equal((await y.al('/panel/index.php?s=isletmeler')).kod, 404);
    // Başka işletmenin kaydı API'den ezilemez
    const saldiri = await istek(fetch, KOK, 'esitle', { rev: 0, olaylar: [{ id: randomUUID(), tur: 'urun', veri: { id: u, ad: 'ELE GEÇİRİLDİ', satis: 1 } }, { id: randomUUID(), tur: 'tahsilat', veri: { id: randomUUID(), cari_id: m, tutar: 1, odeme: 'nakit', tarih: '2026-01-01 10:00:00' } }] }, c.token);
    assert.equal(saldiri.red.length, 2);
    await esitle(a); assert.equal(a.depo.urun(u).ad, 'ILIK SÜT');
  });

  await t.test('yanıtı kaybolan gönderim iki kez işlenmez', async () => {
    const u = a.depo.urunAra()[0], once = u.stok;
    a.depo.satisKaydet({ kalemler: [{ urun_id: u.id, barkod: '', ad: u.ad, miktar: 1000, fiyat: 1750 }], odemeler: [{ tur: 'kart', tutar: 1750 }] });
    const olaylar = a.depo.gonderilecek();
    await istek(fetch, KOK, 'esitle', { rev: a.depo.ayar('rev'), olaylar }, a.token);
    await esitle(a);
    assert.equal(a.depo.urun(u.id).stok, once - 1000);
    // Aynı şubeden eşzamanlı istekler
    const o = (n) => ({ id: randomUUID(), tur: 'stok', veri: { id: randomUUID(), urun_id: u.id, miktar: n, tur: 'giris', tarih: '2026-01-01 10:00:00' } });
    const s2 = await Promise.all(Array.from({ length: 8 }, () => istek(fetch, KOK, 'esitle', { rev: 0, olaylar: [o(1000), o(1000)] }, a.token)));
    assert.ok(s2.every((x) => x.kabul.length === 2));
    await esitle(a);
    assert.equal(a.depo.urun(u.id).stok, once - 1000 + 16000);
  });

  await t.test('CSV ile çok ürün aktarımı sayfa sayfa iner', async () => {
    const csv = 'Barkod;Ürün adı;Grup;Alış;Satış;KDV;Stok;Birim\n' + Array.from({ length: 1000 }, (_, i) => `777${String(i).padStart(5, '0')};şeker ${i};şekerleme;1,50;2,75;1;3;ADET`).join('\n');
    const sube = JSON.parse(sql('SELECT MIN(id) i FROM subeler', DB))[0].i;
    const r = await y.gonder('/panel/index.php?s=aktar', { sube: String(sube), dosya: new File([csv], 'a.csv', { type: 'text/csv' }) });
    assert.equal(r.kod, 302, r.metin.match(/class="hata"[^<]*/)?.[0]);
    await esitle(a);
    assert.equal(a.depo.urunAra('ŞEKER', 5000).length, 1000);
    assert.equal(a.depo.barkodBul('77700999').urunler[0].stok, 3000);
  });

  await t.test('lisans durdurma ve cihaz kapatma', async () => {
    const i = JSON.parse(sql('SELECT id FROM isletmeler ORDER BY id', DB))[0].id;
    await s.gonder('/panel/index.php?s=isletmeler', { id: String(i), ad: 'Birinci Market', lisans_bitis: gun(365), max_cihaz: '2' });
    await esitle(a);
    assert.throws(() => a.depo.satisKaydet({ kalemler: [{ ad: 'X', miktar: 1000, fiyat: 100 }], odemeler: [{ tur: 'nakit', tutar: 100 }] }), /durdurulmuş/);
    sql(`UPDATE cihazlar SET aktif=0 WHERE ad='Kasa B'`, DB);
    await b.es.calistir(); assert.equal(b.es.durum.yetkisiz, true);
  });

  await t.test('panel giriş denemeleri kilitlenir', async () => {
    const x = new Tarayici(); let son;
    for (let i = 0; i < 9; i++) son = await x.gonder('/panel/giris.php', { kullanici: 'market1', sifre: 'yanlis' });
    assert.match(son.metin, /Çok fazla deneme/);
  });
});
