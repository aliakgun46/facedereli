'use strict';
const { DatabaseSync } = require('node:sqlite');
const { randomUUID, pbkdf2Sync, timingSafeEqual } = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const Hesap = require('./hesap');

const SEMA = `
CREATE TABLE IF NOT EXISTS ayarlar(k TEXT PRIMARY KEY, v TEXT);
CREATE TABLE IF NOT EXISTS gruplar(id TEXT PRIMARY KEY, ad TEXT NOT NULL, sira INTEGER NOT NULL DEFAULT 0, silindi INTEGER NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS urunler(id TEXT PRIMARY KEY, stok_kodu TEXT NOT NULL DEFAULT '', barkod TEXT NOT NULL DEFAULT '', ad TEXT NOT NULL,
  grup_id TEXT, birim TEXT NOT NULL DEFAULT 'ADET', alis INTEGER NOT NULL DEFAULT 0, satis INTEGER NOT NULL DEFAULT 0, kdv INTEGER NOT NULL DEFAULT 0,
  hizli INTEGER NOT NULL DEFAULT 0, resim TEXT, silindi INTEGER NOT NULL DEFAULT 0, arama TEXT NOT NULL DEFAULT '');
CREATE INDEX IF NOT EXISTS ix_urun_barkod ON urunler(barkod);
CREATE INDEX IF NOT EXISTS ix_urun_kod ON urunler(stok_kodu);
CREATE INDEX IF NOT EXISTS ix_urun_grup ON urunler(grup_id, hizli);
CREATE TABLE IF NOT EXISTS stoklar(urun_id TEXT PRIMARY KEY, miktar INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS cariler(id TEXT PRIMARY KEY, ad TEXT NOT NULL, telefon TEXT NOT NULL DEFAULT '', adres TEXT NOT NULL DEFAULT '',
  silindi INTEGER NOT NULL DEFAULT 0, bakiye INTEGER NOT NULL DEFAULT 0, arama TEXT NOT NULL DEFAULT '');
CREATE TABLE IF NOT EXISTS kullanicilar(id TEXT PRIMARY KEY, ad TEXT NOT NULL, kullanici_adi TEXT NOT NULL, rol TEXT NOT NULL,
  izinler TEXT NOT NULL DEFAULT '', pin_hash TEXT, silindi INTEGER NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS satislar(id TEXT PRIMARY KEY, no TEXT NOT NULL, tarih TEXT NOT NULL, tur TEXT NOT NULL, kasa INTEGER NOT NULL,
  kullanici TEXT NOT NULL, cari_id TEXT, ara INTEGER NOT NULL, iskonto INTEGER NOT NULL, toplam INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS ix_satis_tarih ON satislar(tarih);
CREATE TABLE IF NOT EXISTS satis_kalem(satis_id TEXT NOT NULL, sira INTEGER NOT NULL, urun_id TEXT, barkod TEXT NOT NULL, ad TEXT NOT NULL,
  miktar INTEGER NOT NULL, fiyat INTEGER NOT NULL, iskonto INTEGER NOT NULL, tutar INTEGER NOT NULL, kdv INTEGER NOT NULL, PRIMARY KEY(satis_id, sira));
CREATE TABLE IF NOT EXISTS odemeler(satis_id TEXT NOT NULL, tur TEXT NOT NULL, tutar INTEGER NOT NULL, PRIMARY KEY(satis_id, tur));
CREATE TABLE IF NOT EXISTS tahsilatlar(id TEXT PRIMARY KEY, cari_id TEXT NOT NULL, tarih TEXT NOT NULL, tutar INTEGER NOT NULL, odeme TEXT NOT NULL,
  aciklama TEXT NOT NULL, kullanici TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS giderler(id TEXT PRIMARY KEY, tarih TEXT NOT NULL, aciklama TEXT NOT NULL, tutar INTEGER NOT NULL, odeme TEXT NOT NULL, kullanici TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS kuyruk(sira INTEGER PRIMARY KEY AUTOINCREMENT, id TEXT NOT NULL UNIQUE, tur TEXT NOT NULL, varlik TEXT, veri TEXT NOT NULL, hata TEXT);
-- Sunucuya henüz ulaşmamış hareketlerin etkisi; sunucudan gelen stok/bakiyenin üstüne eklenir.
CREATE TABLE IF NOT EXISTS etki(olay_id TEXT NOT NULL, tip TEXT NOT NULL, hedef TEXT NOT NULL, miktar INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS ix_etki ON etki(tip, hedef);
`;

const ODEMELER = ['nakit', 'kart', 'havale', 'veresiye'];
const IZINLER = ['fiyat', 'iskonto', 'iade', 'stok', 'rapor'];

class KullaniciHatasi extends Error {}

const KAT = { ı: 'i', ç: 'c', ğ: 'g', ö: 'o', ş: 's', ü: 'u', â: 'a', î: 'i', û: 'u' };
const sadelestir = (s) => String(s ?? '').toLocaleLowerCase('tr-TR').replace(/[ıçğöşüâîû]/g, (c) => KAT[c]);

function simdi(d = new Date()) {
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
}

function pinDogrula(pin, kayit) {
  const [tur, tuz, ozet] = String(kayit || '').split('$');
  if (!ozet) return false;
  const beklenen = Buffer.from(ozet, 'hex');
  return timingSafeEqual(pbkdf2Sync(String(pin), Buffer.from(tuz, 'hex'), Number(tur), beklenen.length, 'sha256'), beklenen);
}

const tamsayi = (n, ad, enAz = 0) => {
  if (!Number.isSafeInteger(n) || n < enAz) throw new KullaniciHatasi(`${ad} geçersiz.`);
  return n;
};
const metin = (s, ad, enCok, zorunlu = false) => {
  const t = String(s ?? '').trim().slice(0, enCok);
  if (zorunlu && !t) throw new KullaniciHatasi(`${ad} boş olamaz.`);
  return t;
};

class Depo {
  constructor(yol) {
    this.yol = yol;
    this.db = new DatabaseSync(yol);
    this.db.exec('PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL; PRAGMA busy_timeout=3000;');
    this.db.exec(SEMA);
    this.hazir = new Map();
  }
  kapat() { this.db.close(); }
  s(sql) {
    if (!this.hazir.has(sql)) this.hazir.set(sql, this.db.prepare(sql));
    return this.hazir.get(sql);
  }
  bir(sql, ...p) { return this.s(sql).get(...p); }
  hepsi(sql, ...p) { return this.s(sql).all(...p); }
  yap(sql, ...p) { return this.s(sql).run(...p); }
  islem(fn) {
    this.db.exec('BEGIN IMMEDIATE');
    try { const r = fn(); this.db.exec('COMMIT'); return r; } catch (e) { this.db.exec('ROLLBACK'); throw e; }
  }

  ayar(k, varsayilan = null) { const r = this.bir('SELECT v FROM ayarlar WHERE k=?', k); return r ? JSON.parse(r.v) : varsayilan; }
  ayarYaz(k, v) { this.yap('INSERT INTO ayarlar VALUES(?,?) ON CONFLICT(k) DO UPDATE SET v=excluded.v', k, JSON.stringify(v)); }

  gunlukYedek(klasor, tut = 10) {
    fs.mkdirSync(klasor, { recursive: true });
    const hedef = path.join(klasor, `yedek-${simdi().slice(0, 10)}.db`);
    if (!fs.existsSync(hedef)) this.db.prepare('VACUUM INTO ?').run(hedef);
    const eski = fs.readdirSync(klasor).filter((f) => /^yedek-\d{4}-\d\d-\d\d\.db$/.test(f)).sort().slice(0, -tut);
    for (const f of eski) fs.unlinkSync(path.join(klasor, f));
  }

  // ---- kuyruk ----
  olay(tur, veri, varlik = null, etkiler = []) {
    const id = randomUUID();
    this.yap('INSERT INTO kuyruk(id,tur,varlik,veri) VALUES(?,?,?,?)', id, tur, varlik, JSON.stringify(veri));
    for (const [tip, hedef, m] of etkiler) {
      this.yap('INSERT INTO etki VALUES(?,?,?,?)', id, tip, hedef, m);
      if (tip === 'stok') this.yap('INSERT INTO stoklar VALUES(?,?) ON CONFLICT(urun_id) DO UPDATE SET miktar=miktar+excluded.miktar', hedef, m);
      else this.yap('UPDATE cariler SET bakiye=bakiye+? WHERE id=?', m, hedef);
    }
  }
  bekleyenEtki(tip, hedef) { return this.bir('SELECT COALESCE(SUM(miktar),0) t FROM etki WHERE tip=? AND hedef=?', tip, hedef).t; }
  gonderilecek(adet = 50) {
    return this.hepsi('SELECT id,tur,veri FROM kuyruk WHERE hata IS NULL ORDER BY sira LIMIT ?', adet).map((o) => ({ ...o, veri: JSON.parse(o.veri) }));
  }
  kuyrukDurumu() { return { ...this.bir('SELECT COUNT(*) bekleyen, COUNT(hata) hatali FROM kuyruk') }; }
  kuyrukHatalari() { return this.hepsi('SELECT id,tur,hata FROM kuyruk WHERE hata IS NOT NULL ORDER BY sira'); }
  hatalariYenidenDene() { this.yap('UPDATE kuyruk SET hata=NULL'); }

  yanitiUygula(y) {
    this.islem(() => {
      for (const id of y.kabul) { this.yap('DELETE FROM kuyruk WHERE id=?', id); this.yap('DELETE FROM etki WHERE olay_id=?', id); }
      for (const r of y.red) this.yap('UPDATE kuyruk SET hata=? WHERE id=?', r.hata, r.id);
      const d = y.degisen;
      const bekliyor = (id) => !!this.bir('SELECT 1 v FROM kuyruk WHERE varlik=? LIMIT 1', id);
      for (const g of d.gruplar) if (!bekliyor(g.id)) this.grupYaz(g);
      for (const u of d.urunler) if (!bekliyor(u.id)) this.urunYaz(u);
      for (const c of d.cariler) {
        if (!bekliyor(c.id)) this.cariYaz(c);
        this.yap('UPDATE cariler SET bakiye=? WHERE id=?', c.bakiye + this.bekleyenEtki('cari', c.id), c.id);
      }
      for (const s of d.stoklar) this.yap('INSERT INTO stoklar VALUES(?,?) ON CONFLICT(urun_id) DO UPDATE SET miktar=excluded.miktar', s.urun_id, s.miktar + this.bekleyenEtki('stok', s.urun_id));
      for (const k of d.kullanicilar) this.yap(`INSERT INTO kullanicilar VALUES(?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET ad=excluded.ad,
        kullanici_adi=excluded.kullanici_adi, rol=excluded.rol, izinler=excluded.izinler, pin_hash=excluded.pin_hash, silindi=excluded.silindi`,
        k.id, k.ad, k.kullanici_adi, k.rol, k.izinler, k.pin_hash, k.silindi);
      this.ayarYaz('rev', y.rev);
      this.ayarYaz('isletme', y.isletme);
    });
  }

  // ---- kartlar ----
  grupYaz(g) {
    this.yap('INSERT INTO gruplar VALUES(?,?,?,?) ON CONFLICT(id) DO UPDATE SET ad=excluded.ad, sira=excluded.sira, silindi=excluded.silindi', g.id, g.ad, g.sira, g.silindi);
  }
  urunYaz(u) {
    this.yap(`INSERT INTO urunler VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET stok_kodu=excluded.stok_kodu, barkod=excluded.barkod,
      ad=excluded.ad, grup_id=excluded.grup_id, birim=excluded.birim, alis=excluded.alis, satis=excluded.satis, kdv=excluded.kdv, hizli=excluded.hizli,
      resim=excluded.resim, silindi=excluded.silindi, arama=excluded.arama`,
      u.id, u.stok_kodu, u.barkod, u.ad, u.grup_id, u.birim, u.alis, u.satis, u.kdv, u.hizli, u.resim, u.silindi, sadelestir(`${u.ad} ${u.barkod} ${u.stok_kodu}`));
  }
  cariYaz(c) {
    this.yap(`INSERT INTO cariler(id,ad,telefon,adres,silindi,arama) VALUES(?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET ad=excluded.ad,
      telefon=excluded.telefon, adres=excluded.adres, silindi=excluded.silindi, arama=excluded.arama`,
      c.id, c.ad, c.telefon, c.adres, c.silindi, sadelestir(`${c.ad} ${c.telefon}`));
  }

  gruplar() { return this.hepsi('SELECT id,ad,sira FROM gruplar WHERE silindi=0 ORDER BY sira, ad'); }
  grupKaydet({ id, ad, sil }) {
    return this.islem(() => {
      const eski = id && this.bir('SELECT * FROM gruplar WHERE id=?', id);
      if (sil && this.bir('SELECT 1 v FROM urunler WHERE grup_id=? AND silindi=0 LIMIT 1', id)) throw new KullaniciHatasi('Grupta ürün var; önce ürünleri başka gruba taşıyın.');
      const g = { id: id || randomUUID(), ad: metin(ad, 'Grup adı', 60, true).toLocaleUpperCase('tr-TR'),
        sira: eski ? eski.sira : this.bir('SELECT COALESCE(MAX(sira),0)+1 s FROM gruplar').s, silindi: sil ? 1 : 0 };
      this.grupYaz(g); this.olay('grup', g, g.id);
      return g.id;
    });
  }

  urunKaydet(u) {
    return this.islem(() => {
      const eski = u.id && this.bir('SELECT * FROM urunler WHERE id=?', u.id);
      if (u.id && !eski) throw new KullaniciHatasi('Ürün bulunamadı.');
      const k = {
        id: u.id || randomUUID(), stok_kodu: metin(u.stok_kodu, 'Stok kodu', 40), barkod: metin(u.barkod, 'Barkod', 40),
        ad: metin(u.ad, 'Ürün adı', 150, true).toLocaleUpperCase('tr-TR'), grup_id: u.grup_id || null, birim: u.birim === 'KG' ? 'KG' : 'ADET',
        alis: tamsayi(u.alis, 'Alış fiyatı'), satis: tamsayi(u.satis, 'Satış fiyatı'), kdv: tamsayi(u.kdv, 'KDV'),
        hizli: u.hizli ? 1 : 0, resim: u.resim || null, silindi: u.sil ? 1 : 0,
      };
      if (k.barkod && !k.silindi) {
        const ayni = this.bir('SELECT ad FROM urunler WHERE barkod=? AND silindi=0 AND id<>?', k.barkod, k.id);
        if (ayni) throw new KullaniciHatasi(`Bu barkod "${ayni.ad}" ürününde kayıtlı.`);
      }
      if (!k.stok_kodu) k.stok_kodu = String(this.bir("SELECT COALESCE(MAX(CAST(stok_kodu AS INTEGER)),0)+1 s FROM urunler WHERE length(stok_kodu)<9").s);
      this.urunYaz(k); this.olay('urun', k, k.id);
      if (!eski && u.stok) this.stokOlay(k.id, tamsayi(u.stok, 'Stok', -1e12), 'giris', 'Açılış stoğu', u.kullanici || '');
      return k.id;
    });
  }
  fiyatGuncelle(id, satis) {
    const u = this.bir('SELECT * FROM urunler WHERE id=?', id);
    if (!u) throw new KullaniciHatasi('Ürün bulunamadı.');
    return this.urunKaydet({ ...u, satis });
  }
  static URUN = 'SELECT u.id,u.stok_kodu,u.barkod,u.ad,u.grup_id,u.birim,u.alis,u.satis,u.kdv,u.hizli,u.resim,g.ad grup,COALESCE(s.miktar,0) stok FROM urunler u LEFT JOIN gruplar g ON g.id=u.grup_id LEFT JOIN stoklar s ON s.urun_id=u.id WHERE u.silindi=0 ';
  urun(id) { return this.bir(Depo.URUN + 'AND u.id=?', id); }
  urunAra(q = '', limit = 200) {
    const kelimeler = sadelestir(q).split(/\s+/).filter(Boolean).slice(0, 6);
    const kosul = kelimeler.map(() => "AND u.arama LIKE ? ESCAPE '\\' ").join('');
    return this.hepsi(Depo.URUN + kosul + 'ORDER BY u.ad LIMIT ?', ...kelimeler.map((k) => `%${k.replace(/[\\%_]/g, '\\$&')}%`), limit);
  }
  hizliUrunler(grupId) { return this.hepsi(Depo.URUN + 'AND u.grup_id=? AND u.hizli=1 ORDER BY u.ad LIMIT 300', grupId); }
  barkodBul(kod) {
    const k = metin(kod, 'Barkod', 40);
    if (!k) return { urunler: [] };
    let r = this.hepsi(Depo.URUN + 'AND u.barkod=?', k);
    if (r.length) return { urunler: r };
    const t = Hesap.teraziCoz(k);
    if (t) {
      r = this.hepsi(Depo.URUN + "AND u.birim='KG' AND (u.barkod=? OR u.stok_kodu=? OR u.stok_kodu=?)", t.kod, t.kod, String(Number(t.kod)));
      if (r.length) return { urunler: r, miktar: t.miktar };
    }
    return { urunler: this.hepsi(Depo.URUN + 'AND u.stok_kodu=?', k) };
  }

  cariAra(q = '') {
    return this.hepsi("SELECT id,ad,telefon,adres,bakiye FROM cariler WHERE silindi=0 AND arama LIKE ? ESCAPE '\\' ORDER BY ad LIMIT 200", `%${sadelestir(q).replace(/[\\%_]/g, '\\$&')}%`);
  }
  cariKaydet(c) {
    return this.islem(() => {
      const eski = c.id && this.bir('SELECT * FROM cariler WHERE id=?', c.id);
      if (c.sil && eski && eski.bakiye !== 0) throw new KullaniciHatasi('Bakiyesi olan müşteri silinemez.');
      const k = { id: c.id || randomUUID(), ad: metin(c.ad, 'Müşteri adı', 150, true).toLocaleUpperCase('tr-TR'), telefon: metin(c.telefon, 'Telefon', 30), adres: metin(c.adres, 'Adres', 250), silindi: c.sil ? 1 : 0 };
      this.cariYaz(k); this.olay('cari', k, k.id);
      return k.id;
    });
  }

  // ---- hareketler ----
  lisansKontrol() {
    const enSon = [this.ayar('son_zaman', ''), simdi()].sort()[1]; // saat geri alınsa da lisans uzamaz
    this.ayarYaz('son_zaman', enSon);
    const i = this.ayar('isletme');
    if (!i) return { aktif: true, kalan: null };
    if (!i.aktif) return { aktif: false, mesaj: 'Lisansınız durdurulmuş. Lütfen satıcınızla görüşün.' };
    const kalan = Math.round((Date.parse(i.lisans_bitis) - Date.parse(enSon.slice(0, 10))) / 864e5);
    if (kalan < -7) return { aktif: false, kalan, mesaj: 'Lisans süreniz doldu. Satışa devam etmek için lisansınızı yenileyin.' };
    return { aktif: true, kalan };
  }

  satisKaydet(v) {
    const lisans = this.lisansKontrol();
    if (!lisans.aktif) throw new KullaniciHatasi(lisans.mesaj);
    const tur = v.tur === 'iade' ? 'iade' : 'satis';
    if (!Array.isArray(v.kalemler) || !v.kalemler.length) throw new KullaniciHatasi('Sepet boş.');
    const kalemler = v.kalemler.map((k) => {
      const x = { urun_id: k.urun_id || null, barkod: metin(k.barkod, 'Barkod', 40), ad: metin(k.ad, 'Ürün adı', 150, true),
        miktar: tamsayi(k.miktar, 'Miktar', 1), fiyat: tamsayi(k.fiyat, 'Fiyat'), iskonto: tamsayi(k.iskonto || 0, 'İskonto'), kdv: tamsayi(k.kdv || 0, 'KDV') };
      x.tutar = Hesap.satirTutar(x);
      if (x.tutar < 0) throw new KullaniciHatasi('İskonto ürün tutarından büyük olamaz.');
      return x;
    });
    const t = Hesap.toplamlar(kalemler, v.iskonto);
    const odemeler = {};
    for (const o of v.odemeler || []) {
      if (!ODEMELER.includes(o.tur)) throw new KullaniciHatasi('Ödeme türü geçersiz.');
      if (tamsayi(o.tutar, 'Ödeme') > 0) odemeler[o.tur] = (odemeler[o.tur] || 0) + o.tutar;
    }
    if (Object.values(odemeler).reduce((a, b) => a + b, 0) !== t.toplam) throw new KullaniciHatasi('Ödeme toplamı satış tutarına eşit değil.');
    if (odemeler.veresiye && !v.cari_id) throw new KullaniciHatasi('Veresiye için müşteri seçin.');
    return this.islem(() => {
      if (v.cari_id && !this.bir('SELECT 1 v FROM cariler WHERE id=?', v.cari_id)) throw new KullaniciHatasi('Müşteri bulunamadı.');
      const sira = this.ayar('satis_sira', 0) + 1;
      this.ayarYaz('satis_sira', sira);
      const s = { id: randomUUID(), no: `${this.ayar('cihaz')?.id ?? 0}-${String(sira).padStart(6, '0')}`, tarih: simdi(), tur, kasa: tamsayi(v.kasa || 1, 'Kasa', 1),
        kullanici: metin(v.kullanici, 'Kullanıcı', 100), cari_id: v.cari_id || null, ara: t.ara, iskonto: t.iskonto, toplam: t.toplam };
      this.yap('INSERT INTO satislar VALUES(?,?,?,?,?,?,?,?,?,?)', s.id, s.no, s.tarih, s.tur, s.kasa, s.kullanici, s.cari_id, s.ara, s.iskonto, s.toplam);
      kalemler.forEach((k, i) => this.yap('INSERT INTO satis_kalem VALUES(?,?,?,?,?,?,?,?,?,?)', s.id, i, k.urun_id, k.barkod, k.ad, k.miktar, k.fiyat, k.iskonto, k.tutar, k.kdv));
      const od = Object.entries(odemeler).map(([o, tutar]) => ({ tur: o, tutar }));
      for (const o of od) this.yap('INSERT INTO odemeler VALUES(?,?,?)', s.id, o.tur, o.tutar);
      const yon = tur === 'satis' ? 1 : -1;
      const etkiler = kalemler.filter((k) => k.urun_id).map((k) => ['stok', k.urun_id, -yon * k.miktar]);
      if (odemeler.veresiye) etkiler.push(['cari', s.cari_id, yon * odemeler.veresiye]);
      this.olay('satis', { ...s, kalemler, odemeler: od }, null, etkiler);
      return s.id;
    });
  }
  satis(id) {
    const s = this.bir('SELECT s.*, c.ad cari, c.bakiye cari_bakiye FROM satislar s LEFT JOIN cariler c ON c.id=s.cari_id WHERE s.id=?', id);
    if (!s) throw new KullaniciHatasi('Satış bulunamadı.');
    return { ...s, kalemler: this.hepsi('SELECT * FROM satis_kalem WHERE satis_id=? ORDER BY sira', id), odemeler: this.hepsi('SELECT tur,tutar FROM odemeler WHERE satis_id=?', id) };
  }
  sonSatis() { const r = this.bir('SELECT id FROM satislar ORDER BY tarih DESC, no DESC LIMIT 1'); return r ? r.id : null; }
  satisListesi(bas, son) {
    return this.hepsi(`SELECT s.id,s.no,s.tarih,s.tur,s.kasa,s.kullanici,s.toplam,c.ad cari,(SELECT group_concat(tur) FROM odemeler o WHERE o.satis_id=s.id) odeme
      FROM satislar s LEFT JOIN cariler c ON c.id=s.cari_id WHERE s.tarih BETWEEN ? AND ? ORDER BY s.tarih DESC, s.no DESC LIMIT 1000`, `${bas} 00:00:00`, `${son} 23:59:59`);
  }

  tahsilat({ cari_id, tutar, odeme, aciklama, kullanici }) {
    if (!['nakit', 'kart', 'havale'].includes(odeme)) throw new KullaniciHatasi('Ödeme türü geçersiz.');
    return this.islem(() => {
      if (!this.bir('SELECT 1 v FROM cariler WHERE id=?', cari_id ?? null)) throw new KullaniciHatasi('Müşteri seçin.');
      const t = { id: randomUUID(), cari_id, tarih: simdi(), tutar: tamsayi(tutar, 'Tutar', 1), odeme, aciklama: metin(aciklama, 'Açıklama', 200), kullanici: metin(kullanici, 'Kullanıcı', 100) };
      this.yap('INSERT INTO tahsilatlar VALUES(?,?,?,?,?,?,?)', t.id, t.cari_id, t.tarih, t.tutar, t.odeme, t.aciklama, t.kullanici);
      this.olay('tahsilat', t, null, [['cari', cari_id, -t.tutar]]);
      return t.id;
    });
  }
  giderEkle({ tutar, odeme, aciklama, kullanici }) {
    if (!['nakit', 'kart', 'havale'].includes(odeme)) throw new KullaniciHatasi('Ödeme türü geçersiz.');
    return this.islem(() => {
      const g = { id: randomUUID(), tarih: simdi(), aciklama: metin(aciklama, 'Açıklama', 200, true), tutar: tamsayi(tutar, 'Tutar', 1), odeme, kullanici: metin(kullanici, 'Kullanıcı', 100) };
      this.yap('INSERT INTO giderler VALUES(?,?,?,?,?,?)', g.id, g.tarih, g.aciklama, g.tutar, g.odeme, g.kullanici);
      this.olay('gider', g);
      return g.id;
    });
  }
  giderler(gun) { return this.hepsi('SELECT * FROM giderler WHERE tarih BETWEEN ? AND ? ORDER BY tarih DESC', `${gun} 00:00:00`, `${gun} 23:59:59`); }

  stokOlay(urun_id, miktar, tur, aciklama, kullanici) {
    this.olay('stok', { id: randomUUID(), urun_id, miktar, tur, aciklama, kullanici: metin(kullanici, 'Kullanıcı', 100), tarih: simdi() }, null, [['stok', urun_id, miktar]]);
  }
  // Sayım mutlak değer değil fark olarak gider; bu sırada başka kasada yapılan satış ezilmez.
  sayim({ urun_id, sayilan, kullanici }) {
    tamsayi(sayilan, 'Sayılan miktar');
    return this.islem(() => {
      const u = this.urun(urun_id);
      if (!u) throw new KullaniciHatasi('Ürün bulunamadı.');
      const fark = sayilan - u.stok;
      if (fark) this.stokOlay(urun_id, fark, 'sayim', 'Stok sayımı', kullanici);
      return fark;
    });
  }

  gunRaporu(gun) {
    const a = [`${gun} 00:00:00`, `${gun} 23:59:59`];
    const topla = (satirlar) => { const o = { nakit: 0, kart: 0, havale: 0, veresiye: 0 }; for (const r of satirlar) o[r.tur] = r.t; return o; };
    const od = (tur) => topla(this.hepsi('SELECT o.tur, SUM(o.tutar) t FROM odemeler o JOIN satislar s ON s.id=o.satis_id WHERE s.tur=? AND s.tarih BETWEEN ? AND ? GROUP BY o.tur', tur, ...a));
    const satis = od('satis'), iade = od('iade');
    const tahsilat = topla(this.hepsi('SELECT odeme tur, SUM(tutar) t FROM tahsilatlar WHERE tarih BETWEEN ? AND ? GROUP BY odeme', ...a));
    const gider = topla(this.hepsi('SELECT odeme tur, SUM(tutar) t FROM giderler WHERE tarih BETWEEN ? AND ? GROUP BY odeme', ...a));
    const sayi = (tur) => ({ ...this.bir('SELECT COUNT(*) adet, COALESCE(SUM(toplam),0) toplam, COALESCE(SUM(iskonto),0) iskonto FROM satislar WHERE tur=? AND tarih BETWEEN ? AND ?', tur, ...a) });
    const satirIskonto = this.bir("SELECT COALESCE(SUM(k.iskonto),0) t FROM satis_kalem k JOIN satislar s ON s.id=k.satis_id WHERE s.tur='satis' AND s.tarih BETWEEN ? AND ?", ...a).t;
    const gruplar = this.hepsi(`SELECT COALESCE(g.ad,'GRUPSUZ') ad, SUM(CASE s.tur WHEN 'satis' THEN k.tutar ELSE -k.tutar END) tutar FROM satis_kalem k JOIN satislar s ON s.id=k.satis_id
      LEFT JOIN urunler u ON u.id=k.urun_id LEFT JOIN gruplar g ON g.id=u.grup_id WHERE s.tarih BETWEEN ? AND ? GROUP BY 1 ORDER BY 2 DESC`, ...a);
    const ss = sayi('satis'), is = sayi('iade');
    return { gun, satis, iade, tahsilat, gider, satisAdet: ss.adet, satisToplam: ss.toplam, iadeAdet: is.adet, iadeToplam: is.toplam, iskonto: ss.iskonto + satirIskonto,
      kasadakiNakit: satis.nakit - iade.nakit + tahsilat.nakit - gider.nakit, gruplar };
  }

  // ---- kullanıcı ----
  kasiyerler() { return this.hepsi('SELECT id,ad,kullanici_adi FROM kullanicilar WHERE silindi=0 AND pin_hash IS NOT NULL ORDER BY ad'); }
  giris(id, pin) {
    const kilit = this.ayar('pin_kilit', { hata: 0, zaman: 0 });
    if (kilit.hata >= 5 && Math.abs(Date.now() - kilit.zaman) < 60000) throw new KullaniciHatasi('Çok fazla hatalı deneme. Bir dakika sonra tekrar deneyin.');
    const k = this.bir('SELECT * FROM kullanicilar WHERE id=? AND silindi=0', id ?? null);
    if (!k || !pinDogrula(pin, k.pin_hash)) {
      this.ayarYaz('pin_kilit', { hata: kilit.hata >= 5 ? 1 : kilit.hata + 1, zaman: Date.now() });
      throw new KullaniciHatasi('Şifre hatalı.');
    }
    this.ayarYaz('pin_kilit', { hata: 0, zaman: 0 });
    return { id: k.id, ad: k.ad, rol: k.rol, izinler: k.rol === 'yonetici' ? IZINLER : k.izinler.split(',').filter(Boolean) };
  }

  sifirla() {
    this.islem(() => { for (const t of ['ayarlar', 'gruplar', 'urunler', 'stoklar', 'cariler', 'kullanicilar', 'satislar', 'satis_kalem', 'odemeler', 'tahsilatlar', 'giderler', 'kuyruk', 'etki']) this.db.exec(`DELETE FROM ${t}`); });
  }
  demoKur() {
    this.sifirla();
    const g = {};
    for (const ad of ['BARKODSUZ ÜRÜNLER', 'MUHTELİF GIDA', 'DONDURMA', 'ÇEREZ', 'TEMEL GIDA', 'TEMİZLİK', 'MEŞRUBAT', 'UNLU MAMÜLLER']) g[ad] = this.grupKaydet({ ad });
    const r = (e) => `data:image/svg+xml;base64,${Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><text x="50" y="74" font-size="68" text-anchor="middle">${e}</text></svg>`).toString('base64')}`;
    const u = (grup, ad, satis, barkod, e, birim = 'ADET', kdv = 1) => this.urunKaydet({ ad, grup_id: g[grup], satis, alis: Math.round(satis * 0.75), kdv, barkod, birim, hizli: !!e, resim: e ? r(e) : null, stok: 50000 });
    u('BARKODSUZ ÜRÜNLER', 'KARPUZ', 2500, '', '🍉', 'KG'); u('BARKODSUZ ÜRÜNLER', 'ÇİLEK', 12000, '', '🍓', 'KG'); u('BARKODSUZ ÜRÜNLER', 'ARMUT', 6500, '', '🍐', 'KG');
    u('BARKODSUZ ÜRÜNLER', 'EKMEK', 1500, '', '🥖'); u('UNLU MAMÜLLER', 'SİMİT', 1500, '', '🥨'); u('DONDURMA', 'KÜLAH DONDURMA', 4000, '', '🍦', 'ADET', 10);
    u('ÇEREZ', 'KARIŞIK ÇEREZ', 38000, '', '🥜', 'KG'); u('MEŞRUBAT', 'SU 0,5 LT', 1000, '8690000000012', '💧', 'ADET', 1); u('MEŞRUBAT', 'AYRAN 200 ML', 1500, '8690000000029', '🥛');
    u('MUHTELİF GIDA', 'ÇAKMAK', 1500, '8690000000036', null, 'ADET', 20); u('TEMEL GIDA', 'TOZ ŞEKER 1 KG', 4500, '8690000000043', null); u('TEMEL GIDA', 'AYÇİÇEK YAĞI 1 LT', 9500, '8690000000050', null);
    u('TEMİZLİK', 'BULAŞIK DETERJANI', 8500, '8690000000067', null, 'ADET', 20);
    this.cariKaydet({ ad: 'ÖRNEK MÜŞTERİ', telefon: '0500 000 00 00' });
    this.yap('DELETE FROM kuyruk'); this.yap('DELETE FROM etki');
    this.ayarYaz('demo', true);
  }
}

module.exports = { Depo, KullaniciHatasi, IZINLER, simdi, sadelestir, pinDogrula };
