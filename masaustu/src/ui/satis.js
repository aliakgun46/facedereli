'use strict';
// Üç kasa sekmesi birbirinden bağımsız sepet tutar; biri beklerken diğerinde satış yapılır.
const bosSepet = () => ({ kalemler: [], secili: 0, iskonto: 0, cari: null, iade: false });
let sepetler = [bosSepet(), bosSepet(), bosSepet()], kasaNo = 0, grupId = null, durum = null, mesgul = false;
const sepet = () => sepetler[kasaNo];
const toplam = () => Hesap.toplamlar(sepet().kalemler, sepet().iskonto);
const yetki = (i) => { if (!durum.oturum.izinler.includes(i)) throw new Error('Bu işlem için yetkiniz yok.'); };

function ciz() {
  const s = sepet(), t = toplam();
  s.secili = Math.max(0, Math.min(s.secili, s.kalemler.length - 1));
  $('#musteriAd').textContent = s.cari ? `${s.cari.ad}  (Borç: ${para(s.cari.bakiye)} TL)` : 'PERAKENDE MÜŞTERİ';
  $('#tIskonto').textContent = para(t.iskonto + t.satirIskonto);
  $('#tToplam').textContent = para(t.toplam);
  $('#sepetTop').textContent = para(t.toplam);
  $('#sepetAdet').textContent = s.kalemler.length ? `${s.kalemler.length} kalem` : '';
  $('#iadeSerit').hidden = !s.iade;
  $('#sepet').innerHTML = s.kalemler.map((k, i) => `<tr data-n="${i}" class="${i === s.secili ? 'secili' : ''}"><td class="ok">${i === s.secili ? '▸' : ''}</td><td>${kacis(k.ad)}${k.iskonto ? `<small> −${para(k.iskonto)}</small>` : ''}</td><td class="mk">${miktar(k.miktar)}</td><td>${para(k.fiyat)}</td><td>${para(Hesap.satirTutar(k))}</td></tr>`).join('');
  $('#sepet .secili')?.scrollIntoView({ block: 'nearest' });
  $('#kasalar').innerHTML = sepetler.map((x, i) => `<button data-kasa="${i}" class="${i === kasaNo ? 'secili' : ''}" aria-pressed="${i === kasaNo}">Kasa ${i + 1}${i !== kasaNo && x.kalemler.length ? `<small>${x.kalemler.length} ürün</small>` : ''}</button>`).join('');
}
function degisti() { ciz(); window.kasa.cagir('sepetYaz', sepetler); }

function miktarAl() {
  const m = miktarOku($('#miktar').value);
  if (!Number.isSafeInteger(m) || m <= 0) throw new Error('Miktar geçersiz.');
  return m;
}
function sepeteEkle(u, m) {
  const s = sepet();
  if (u.birim === 'ADET' && m % 1000) throw new Error('Bu ürün adetle satılır; tam sayı girin.');
  let i = s.kalemler.findIndex((k) => k.urun_id === u.id && k.fiyat === u.satis && !k.iskonto);
  if (i >= 0) s.kalemler[i].miktar += m;
  else i = s.kalemler.push({ urun_id: u.id, barkod: u.barkod || u.stok_kodu, ad: u.ad, birim: u.birim, miktar: m, fiyat: u.satis, iskonto: 0, kdv: u.kdv }) - 1;
  s.secili = i;
  $('#miktar').value = '1'; takimIlk = true;
  degisti();
  if (!u.satis) bildir(`${u.ad} için satış fiyatı 0. Fiyat Değiştir ile fiyat girin.`, 'uyari');
}
async function barkodOku(ham) {
  let kod = ham.trim(), m = null;
  const carpim = /^(\d+(?:[.,]\d+)?)\s*[*xX]\s*(.+)$/.exec(kod);
  if (carpim) { m = miktarOku(carpim[1]); kod = carpim[2]; }
  if (!kod) return;
  const r = await cagir('barkodBul', kod);
  if (!r.urunler.length) {
    if (durum.oturum.izinler.includes('stok')) { if (await onay('Ürün bulunamadı', `${kod} barkodlu ürün kayıtlı değil. Şimdi eklemek ister misiniz?`)) { const id = await urunFormu({ barkod: kod }); if (id) sepeteEkle(await cagir('urun', id), m ?? miktarAl()); } } else bildir(`${kod} barkodlu ürün bulunamadı.`, 'hata');
    return;
  }
  const u = r.urunler.length === 1 ? r.urunler[0] : await listeAc('Bu barkodda birden fazla ürün var', { ara: async () => r.urunler, sutunlar: ['Ürün', 'Fiyat'], sag: [1], satir: (x) => [x.ad, para(x.satis)], sec: (x) => x });
  if (u) sepeteEkle(u, m ?? r.miktar ?? miktarAl());
}

async function satisBitir(odemeler) {
  if (mesgul) return false;
  const s = sepet(), t = toplam();
  if (!s.kalemler.length) throw new Error('Sepet boş. Önce ürün ekleyin.');
  mesgul = true; // çift tıklama aynı satışı iki kez kaydetmesin
  try {
    await cagir('satisKaydet', { tur: s.iade ? 'iade' : 'satis', kasa: kasaNo + 1, kalemler: s.kalemler, iskonto: t.iskonto, cari_id: s.cari?.id ?? null, odemeler });
    bildir(`${s.iade ? 'İade' : 'Satış'} kaydedildi: ${para(t.toplam)} TL (${odemeler.map((o) => ODEME_AD[o.tur]).join(' + ') || 'Ücretsiz'})`);
    sepetler[kasaNo] = bosSepet(); degisti();
    return true;
  } finally { mesgul = false; }
}
async function tekOdeme(tur) {
  const s = sepet();
  if (!s.kalemler.length) throw new Error('Sepet boş. Önce ürün ekleyin.');
  if (tur === 'veresiye' && !s.cari && !(await musteriSec())) return;
  const t = toplam().toplam;
  if (tur === 'veresiye' && !(await onay('Veresiye', `${para(t)} TL ${s.cari.ad} hesabına ${s.iade ? 'alacak' : 'borç'} yazılsın mı?`))) return;
  await satisBitir(t ? [{ tur, tutar: t }] : []);
}
async function parcaliOdeme() {
  if (!sepet().kalemler.length) throw new Error('Sepet boş. Önce ürün ekleyin.');
  const t = toplam().toplam, iade = sepet().iade;
  await pencereAc(iade ? 'İade Ödemesi' : 'Ödeme', `<div class="odemePen"><div><div class="buyukTutar"><span>Ödenecek</span><b>${para(t)} TL</b></div>
    ${Object.entries(ODEME_AD).map(([k, a]) => `<label>${a}<input data-sayi data-t="${k}" inputmode="decimal" autocomplete="off"><button type="button" data-kalan="${k}">Kalanı yaz</button></label>`).join('')}<div class="buyukTutar sonuc"><span id="oEt">Kalan</span><b id="oKalan"></b></div></div><div class="sagTakim"></div></div>
    <div class="alt"><button class="ana" data-tamam>${iade ? 'İadeyi tamamla' : 'Satışı tamamla'}</button><button data-v>Vazgeç</button></div>`, {
    sinif: 'orta',
    kur(d, bitir) {
      const giris = $$('[data-t]', d);
      $('.sagTakim', d).append(rakamTakimi(d));
      const oku = () => Object.fromEntries(giris.map((i) => [i.dataset.t, i.value.trim() ? paraOku(i.value) : 0]));
      const fark = () => t - Object.values(oku()).reduce((a, b) => a + b, 0);
      const yenile = () => { const f = fark(); $('#oEt', d).textContent = f < 0 ? 'Para üstü' : 'Kalan'; $('#oKalan', d).textContent = Number.isNaN(f) ? '—' : `${para(Math.abs(f))} TL`; $('.sonuc', d).classList.toggle('ustu', f < 0); };
      d.addEventListener('input', yenile);
      d.addEventListener('click', (e) => { const k = e.target.dataset?.kalan; if (!k) return; const i = $(`[data-t=${k}]`, d); i.value = ''; const f = fark(); if (f > 0) i.value = para(f); i.focus(); i.select(); yenile(); });
      const tamam = dene(async () => {
        const o = oku();
        if (Object.values(o).some((x) => !Number.isSafeInteger(x) || x < 0)) throw new Error('Girilen tutarı kontrol edin.');
        const f = fark();
        if (f > 0) throw new Error(`${para(f)} TL eksik.`);
        if (f < 0) { if (o.nakit < -f || iade) throw new Error(iade ? 'İade tutarı aşıldı.' : 'Para üstü yalnızca nakit ödemeden verilir.'); o.nakit += f; }
        if (o.veresiye && !sepet().cari && !(await musteriSec())) return;
        if (await satisBitir(Object.entries(o).filter(([, x]) => x).map(([tur, tutar]) => ({ tur, tutar })))) { bitir(); if (f < 0) bildir(`Para üstü: ${para(-f)} TL`, 'buyuk'); }
      });
      $('[data-tamam]', d).onclick = tamam; $('[data-v]', d).onclick = () => bitir();
      d.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.matches('input')) { e.preventDefault(); tamam(); } });
      yenile(); giris[0].focus();
    },
  });
}

async function musteriSec() {
  const c = await listeAc('Müşteri Seçimi', { ara: (q) => cagir('cariAra', q), sutunlar: ['Müşteri', 'Telefon', 'Borcu'], sag: [2], satir: (x) => [x.ad, x.telefon, para(x.bakiye)], ipucu: 'Ad veya telefon yazın', ek: { ad: 'Yeni müşteri', is: (q) => cariFormu({ ad: q }) }, sec: (x) => x });
  if (c) { sepet().cari = c; degisti(); }
  return c;
}

async function gruplariCiz() {
  const g = await cagir('gruplar');
  if (!g.some((x) => x.id === grupId)) grupId = g[0]?.id ?? null;
  $('#gruplar').innerHTML = g.map((x) => `<button data-grup="${kacis(x.id)}" class="${x.id === grupId ? 'secili' : ''}">${kacis(x.ad)}</button>`).join('');
  hizliListe = grupId ? await cagir('hizli', grupId) : [];
  $('#urunler').innerHTML = hizliListe.length ? hizliListe.map((u, i) => `<button data-hizli="${i}">${resimGuvenli(u.resim) ? `<img src="${resimGuvenli(u.resim)}" alt="">` : `<span class="harf">${kacis(u.ad.slice(0, 2))}</span>`}<span>${kacis(u.ad)}</span><b>${para(u.satis)} TL${u.birim === 'KG' ? '/kg' : ''}</b></button>`).join('')
    : '<p class="bos">Bu grupta hızlı satış ürünü yok. Stok Ekle penceresinde “Hızlı satışta göster” seçeneğini işaretleyin.</p>';
}
let hizliListe = [], takimIlk = true;

$('#takim').innerHTML = ['7', '8', '9', '4', '5', '6', '1', '2', '3', '0', ',', 'Sil'].map((t) => `<button data-t="${t}">${t}</button>`).join('');
$('#takim').addEventListener('click', (e) => {
  const t = e.target.dataset.t, m = $('#miktar');
  if (!t) return;
  if (t === 'Sil') { m.value = '1'; takimIlk = true; return; }
  m.value = takimIlk ? (t === ',' ? '0,' : t) : m.value + t; takimIlk = false;
});
$('#barkod').addEventListener('keydown', dene(async (e) => {
  if (e.key !== 'Enter') return;
  const v = e.target.value; e.target.value = '';
  await barkodOku(v);
}));
$('#miktar').addEventListener('keydown', (e) => { if (e.key === 'Enter') odakla(); });
$('#miktar').addEventListener('focus', (e) => e.target.select());
$('#kasalar').addEventListener('click', (e) => { const b = e.target.closest('[data-kasa]'); if (b) { kasaNo = Number(b.dataset.kasa); ciz(); } });
$('#gruplar').addEventListener('click', dene(async (e) => { const b = e.target.closest('[data-grup]'); if (b) { grupId = b.dataset.grup; await gruplariCiz(); } }));
$('#urunler').addEventListener('click', dene(async (e) => { const b = e.target.closest('[data-hizli]'); if (b) sepeteEkle(hizliListe[b.dataset.hizli], miktarAl()); }));
$('#sepet').addEventListener('click', (e) => { const r = e.target.closest('[data-n]'); if (r) { sepet().secili = Number(r.dataset.n); ciz(); } });
$('#sepet').addEventListener('dblclick', dene(async (e) => {
  const r = e.target.closest('[data-n]'); if (!r) return;
  const k = sepet().kalemler[r.dataset.n];
  const m = await sayiIste(k.ad, 'Miktar', miktar(k.miktar), miktarOku, 1);
  if (m === null) return;
  if (k.birim === 'ADET' && m % 1000) throw new Error('Bu ürün adetle satılır; tam sayı girin.');
  if (Math.round((k.fiyat * m) / 1000) < k.iskonto) k.iskonto = 0;
  k.miktar = m; degisti();
}));

function odakla() { if (!$('#ana').hidden && !$('dialog[open]')) $('#barkod').focus({ preventScroll: true }); }
window.addEventListener('odakla', odakla);
document.addEventListener('click', (e) => { if (!e.target.closest('input,select,dialog')) odakla(); });
