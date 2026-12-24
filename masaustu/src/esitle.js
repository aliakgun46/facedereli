'use strict';
const { KullaniciHatasi } = require('./depo');

function adresDuzelt(a) {
  let u;
  try { u = new URL(/^https?:\/\//i.test(a) ? a : `https://${a}`); } catch { throw new KullaniciHatasi('Sunucu adresi geçersiz.'); }
  const yerel = /^(localhost|127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(u.hostname);
  if (u.protocol !== 'https:' && !yerel) throw new KullaniciHatasi('Güvenlik için sunucu adresi https:// ile başlamalı.');
  return (u.origin + u.pathname).replace(/\/+$/, '');
}

async function istek(getir, sunucu, islem, govde, token) {
  let r;
  try {
    r = await getir(`${sunucu}/api/index.php?islem=${islem}`, {
      method: 'POST', headers: { 'Content-Type': 'application/json', ...(token ? { 'X-Cihaz-Token': token } : {}) },
      body: JSON.stringify(govde), signal: AbortSignal.timeout(30000),
    });
  } catch { throw Object.assign(new KullaniciHatasi('Sunucuya ulaşılamadı.'), { cevrimdisi: true }); }
  let y;
  try { y = await r.json(); } catch { throw new KullaniciHatasi(`Sunucu beklenmeyen yanıt verdi (${r.status}).`); }
  if (!r.ok) throw Object.assign(new KullaniciHatasi(y.hata || `Sunucu hatası (${r.status}).`), { kod: r.status });
  return y;
}

class Esitleyici {
  constructor({ depo, getir, tokenOku, surum, bildir }) {
    Object.assign(this, { depo, getir, tokenOku, surum, bildir: bildir || (() => {}) });
    this.durum = { cevrimici: false, mesaj: 'Henüz eşitlenmedi', zaman: null };
    this.calisan = null; this.tekrar = false; this.sayac = null;
  }
  baslat(ms = 10000) { this.durdur(); this.sayac = setInterval(() => this.calistir(), ms); this.calistir(); }
  durdur() { clearInterval(this.sayac); this.sayac = null; }

  // Aynı anda tek eşitleme; çalışırken gelen istek bitince bir tur daha yaptırır.
  calistir() {
    if (this.calisan) { this.tekrar = true; return this.calisan; }
    this.calisan = (async () => {
      do { this.tekrar = false; await this.tur(); } while (this.tekrar && this.durum.cevrimici);
    })().finally(() => { this.calisan = null; });
    return this.calisan;
  }
  async tur() {
    const sunucu = this.depo.ayar('sunucu'), token = this.tokenOku();
    if (!sunucu || !token) return;
    try {
      let degisti = false, devam = true;
      while (devam) {
        const olaylar = this.depo.gonderilecek();
        const y = await istek(this.getir, sunucu, 'esitle', { rev: this.depo.ayar('rev', 0), surum: this.surum, olaylar }, token);
        this.depo.yanitiUygula(y);
        degisti ||= Object.values(y.degisen).some((l) => l.length);
        devam = y.devam || olaylar.length === 50;
      }
      this.durum = { cevrimici: true, mesaj: 'Bağlı', zaman: Date.now(), degisti };
    } catch (e) {
      if (!(e instanceof KullaniciHatasi)) console.error('Eşitleme hatası', e);
      this.durum = { cevrimici: false, mesaj: e instanceof KullaniciHatasi ? e.message : 'Eşitleme hatası', zaman: this.durum.zaman, yetkisiz: e.kod === 401 };
    }
    this.bildir(this.durum);
  }
}
module.exports = { Esitleyici, istek, adresDuzelt };
