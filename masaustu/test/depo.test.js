'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { pbkdf2Sync } = require('node:crypto');
const H = require('../src/hesap');
const { Depo } = require('../src/depo');
const { adresDuzelt } = require('../src/esitle');

const yeni = () => { const d = new Depo(':memory:'); d.demoKur(); return d; };
const kalem = (u, miktar = 1000, ek = {}) => ({ urun_id: u.id, barkod: u.barkod, ad: u.ad, miktar, fiyat: u.satis, kdv: u.kdv, ...ek });
const bosYanit = (ek) => ({ kabul: [], red: [], rev: 1, isletme: { ad: 'X', aktif: 1, lisans_bitis: '2099-01-01' }, degisen: { gruplar: [], urunler: [], cariler: [], stoklar: [], kullanicilar: [] }, ...ek });

test('para ve miktar okuma', () => {
  assert.equal(H.paraOku('1.234,50'), 123450);
  assert.equal(H.paraOku('12.50'), 1250);
  assert.equal(H.paraOku('1.500'), 150000);
  assert.equal(H.paraOku('1,005'), 101);
  assert.equal(H.miktarOku('0,375'), 375);
  assert.ok(Number.isNaN(H.paraOku('abc')));
  assert.equal(H.para(123450), '1.234,50');
  assert.deepEqual(H.teraziCoz('2700012013507'), { kod: '00012', miktar: 1350 });
});

test('Türkçe arama büyük/küçük harf ve aksandan bağımsız', () => {
  const d = yeni();
  for (const q of ['çakmak', 'CAKMAK', 'Çak']) assert.equal(d.urunAra(q)[0].ad, 'ÇAKMAK');
  assert.equal(d.urunAra('SIMIT')[0].ad, 'SİMİT');
  assert.equal(d.urunAra('%').length, 0);
});

test('satış stok düşer, veresiye borç yazar, iade geri alır', () => {
  const d = yeni(), u = d.urunAra('çakmak')[0], c = d.cariAra()[0];
  d.satisKaydet({ kalemler: [kalem(u, 2000)], odemeler: [{ tur: 'nakit', tutar: 1000 }, { tur: 'veresiye', tutar: 2000 }], cari_id: c.id });
  assert.equal(d.urun(u.id).stok, 48000);
  assert.equal(d.cariAra()[0].bakiye, 2000);
  d.satisKaydet({ tur: 'iade', kalemler: [kalem(u)], odemeler: [{ tur: 'veresiye', tutar: 1500 }], cari_id: c.id });
  assert.equal(d.urun(u.id).stok, 49000);
  d.tahsilat({ cari_id: c.id, tutar: 500, odeme: 'nakit' });
  assert.equal(d.cariAra()[0].bakiye, 0);
  d.giderEkle({ tutar: 300, odeme: 'nakit', aciklama: 'çay' });
  const r = d.gunRaporu(new Date().toLocaleDateString('sv'));
  assert.equal(r.kasadakiNakit, 1200);
  assert.equal(r.satisToplam, 3000);
});

test('hatalı satış kaydedilmez', () => {
  const d = yeni(), u = d.urunAra('çakmak')[0];
  assert.throws(() => d.satisKaydet({ kalemler: [kalem(u)], odemeler: [{ tur: 'nakit', tutar: 1 }] }), /eşit değil/);
  assert.throws(() => d.satisKaydet({ kalemler: [kalem(u)], odemeler: [{ tur: 'veresiye', tutar: 1500 }] }), /müşteri/);
  assert.throws(() => d.satisKaydet({ kalemler: [], odemeler: [] }), /boş/);
  assert.equal(d.urun(u.id).stok, 50000);
  assert.equal(d.kuyrukDurumu().bekleyen, 0);
});

test('sunucu stoğu gönderilmemiş satışı ezmez', () => {
  const d = yeni(), u = d.urunAra('çakmak')[0];
  d.satisKaydet({ kalemler: [kalem(u)], odemeler: [{ tur: 'nakit', tutar: 1500 }] });
  const ilk = d.gonderilecek()[0];
  d.satisKaydet({ kalemler: [kalem(u)], odemeler: [{ tur: 'nakit', tutar: 1500 }] });
  const y = bosYanit({ kabul: [ilk.id] });
  y.degisen.stoklar.push({ urun_id: u.id, miktar: 49000 });
  d.yanitiUygula(y);
  assert.equal(d.urun(u.id).stok, 48000);
  assert.equal(d.kuyrukDurumu().bekleyen, 1);
});

test('lisans bitince 7 gün sonra satış durur', () => {
  const d = yeni(), u = d.urunAra('çakmak')[0];
  const sat = () => d.satisKaydet({ kalemler: [kalem(u)], odemeler: [{ tur: 'nakit', tutar: 1500 }] });
  const gun = (n) => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);
  d.ayarYaz('isletme', { aktif: 1, lisans_bitis: gun(-3) }); sat();
  d.ayarYaz('isletme', { aktif: 1, lisans_bitis: gun(-10) }); assert.throws(sat, /Lisans/);
  d.ayarYaz('isletme', { aktif: 0, lisans_bitis: gun(100) }); assert.throws(sat, /durdurulmuş/);
});

test('kasiyer şifresi ve deneme kilidi', () => {
  const d = yeni(), tuz = Buffer.from('00112233445566778899aabbccddeeff', 'hex');
  d.yap('INSERT INTO kullanicilar VALUES(?,?,?,?,?,?,0)', 'k1', 'Ayşe', 'ayse', 'kasiyer', 'iade', `1000$${tuz.toString('hex')}$${pbkdf2Sync('4321', tuz, 1000, 32, 'sha256').toString('hex')}`);
  assert.deepEqual(d.giris('k1', '4321').izinler, ['iade']);
  for (let i = 0; i < 5; i++) assert.throws(() => d.giris('k1', '0000'), /hatalı/);
  assert.throws(() => d.giris('k1', '4321'), /Çok fazla/);
});

test('sunucu adresi https olmalı', () => {
  assert.equal(adresDuzelt('kasa.example.com/'), 'https://kasa.example.com');
  assert.equal(adresDuzelt('http://127.0.0.1:8080/x/'), 'http://127.0.0.1:8080/x');
  assert.throws(() => adresDuzelt('http://example.com'), /https/);
});
