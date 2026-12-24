'use strict';
const $ = (s, k = document) => k.querySelector(s);
const $$ = (s, k = document) => [...k.querySelectorAll(s)];
const kacis = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const { para, miktar, paraOku, miktarOku } = Hesap;
const bugun = () => new Date().toLocaleDateString('sv');
const tarihYaz = (t) => t.replace(/^(\d+)-(\d+)-(\d+) (\d+:\d+).*/, '$3.$2.$1 $4');
const ODEME_AD = { nakit: 'Nakit', kart: 'Kredi Kartı', havale: 'Havale', veresiye: 'Veresiye' };
// CSP satır içi stile izin vermez; önizleme dışındaki görsel yalnızca data: olabilir.
const resimGuvenli = (r) => (/^data:image\/(jpeg|png|svg\+xml);base64,[A-Za-z0-9+/=]+$/.test(r || '') ? r : '');

async function cagir(ad, veri) {
  const r = await window.kasa.cagir(ad, veri);
  if (r.hata) throw new Error(r.hata);
  return r.veri;
}
let bildirimSayac;
function bildir(metin, tur = 'tamam') {
  const b = $('#bildirim');
  if (b.matches(':popover-open')) b.hidePopover(); // yeniden açınca açık pencerenin de üstüne çıkar
  b.textContent = metin; b.className = tur; b.showPopover();
  clearTimeout(bildirimSayac); bildirimSayac = setTimeout(() => b.hidePopover(), tur === 'hata' ? 5500 : 2600);
}
const dene = (fn) => async (...a) => { try { return await fn(...a); } catch (h) { bildir(h.message, 'hata'); } };

/** Pencere açar; kur(d, bitir) içeriği bağlar. Kapanınca bitir'e verilen değerle (yoksa null) çözülür. */
function pencereAc(baslik, html, { sinif = '', kur } = {}) {
  return new Promise((coz) => {
    const d = document.createElement('dialog');
    d.className = sinif;
    d.innerHTML = `<header><h2>${kacis(baslik)}</h2><button type="button" class="x" aria-label="Kapat">✕</button></header><div class="govde">${html}</div>`;
    document.body.append(d);
    let sonuc = null;
    const bitir = (v = null) => { sonuc = v; d.close(); };
    d.addEventListener('close', () => { d.remove(); coz(sonuc); window.dispatchEvent(new Event('odakla')); });
    $('.x', d).addEventListener('click', () => bitir());
    d.showModal();
    kur?.(d, bitir);
  });
}
const onay = (baslik, metin, evet = 'Evet', hayir = 'Hayır') => pencereAc(baslik, `<p class="soru">${kacis(metin)}</p><div class="alt"><button class="ana" data-e>${kacis(evet)}</button><button data-h>${kacis(hayir)}</button></div>`,
  { sinif: 'kucuk', kur: (d, b) => { $('[data-e]', d).onclick = () => b(true); $('[data-h]', d).onclick = () => b(false); $('[data-e]', d).focus(); } });

/** Dokunmatik ekran için rakam tuşları; son odaklanan sayı kutusuna yazar. */
function rakamTakimi(d) {
  const kap = document.createElement('div');
  kap.className = 'rakamlar';
  kap.innerHTML = ['7', '8', '9', '4', '5', '6', '1', '2', '3', '0', ',', '⌫'].map((r) => `<button type="button">${r}</button>`).join('');
  let hedef = $('input[data-sayi]', d), ilk = true;
  d.addEventListener('focusin', (e) => { if (e.target.matches?.('input[data-sayi]') && e.target !== hedef) { hedef = e.target; ilk = true; } });
  kap.addEventListener('mousedown', (e) => e.preventDefault());
  kap.addEventListener('click', (e) => {
    const t = e.target.closest('button')?.textContent;
    if (!t || !hedef) return;
    hedef.value = t === '⌫' ? hedef.value.slice(0, -1) : (ilk ? '' : hedef.value) + t;
    ilk = false; hedef.dispatchEvent(new Event('input', { bubbles: true }));
  });
  return kap;
}

/** Alan listesinden form penceresi kurar. kaydet(değerler) hata atarsa pencere açık kalır. */
function formAc(baslik, alanlar, kaydet, { dugme = 'Kaydet', sil, takim = false, ek = '' } = {}) {
  const alan = (a) => {
    const g = `name="${a.ad}" ${a.zorunlu ? 'required' : ''}`;
    if (a.tur === 'sec') return `<label>${kacis(a.et)}<select ${g}>${a.liste.map(([v, t]) => `<option value="${kacis(v)}" ${String(v) === String(a.deger ?? '') ? 'selected' : ''}>${kacis(t)}</option>`).join('')}</select></label>`;
    if (a.tur === 'onay') return `<label class="onay"><input type="checkbox" ${g} ${a.deger ? 'checked' : ''}>${kacis(a.et)}</label>`;
    if (a.tur === 'dosya') return `<label>${kacis(a.et)}<input type="file" accept="image/*" ${g}></label>`;
    return `<label>${kacis(a.et)}<input ${g} type="${a.tur === 'sifre' ? 'password' : 'text'}" ${a.sayi ? 'data-sayi inputmode="decimal"' : ''} value="${kacis(a.deger ?? '')}" autocomplete="off" placeholder="${kacis(a.ipucu ?? '')}"></label>`;
  };
  return pencereAc(baslik, `<form class="alanlar">${alanlar.map(alan).join('')}${ek}<div class="alt"><button class="ana">${kacis(dugme)}</button>${sil ? '<button type="button" class="tehlike" data-sil>Sil</button>' : ''}<button type="button" data-v>Vazgeç</button></div></form>`, {
    sinif: alanlar.length > 5 ? 'orta' : 'kucuk',
    kur(d, bitir) {
      const f = $('form', d);
      const deger = () => Object.fromEntries(alanlar.map((a) => [a.ad, a.tur === 'onay' ? f.elements[a.ad].checked : a.tur === 'dosya' ? f.elements[a.ad].files[0] : f.elements[a.ad].value]));
      if (takim) $('.alt', f).before(rakamTakimi(d));
      f.addEventListener('submit', async (e) => { e.preventDefault(); const b = $('.ana', f); if (b.disabled) return; b.disabled = true; try { bitir((await kaydet(deger())) ?? true); } catch (h) { bildir(h.message, 'hata'); b.disabled = false; } });
      $('[data-v]', f).onclick = () => bitir();
      if (sil) $('[data-sil]', f).onclick = dene(async () => { if (await onay('Silmek istediğinizden emin misiniz?', baslik)) { await sil(); bitir(true); } });
      const i = $('input:not([type=checkbox]),select', f); i?.focus(); i?.select?.();
    },
  });
}

const sayiIste = (baslik, et, deger, oku, enAz = 0) => formAc(baslik, [{ ad: 'x', et, deger, sayi: true, zorunlu: true }], (v) => {
  const n = oku(v.x);
  if (!Number.isSafeInteger(n) || n < enAz) throw new Error(`${et} geçersiz.`);
  return { n };
}, { dugme: 'Tamam', takim: true }).then((r) => (r ? r.n : null));

/** Aranabilir liste penceresi. */
function listeAc(baslik, { ara, sutunlar, satir, ipucu = 'Ara…', ek, sec, klavye = false, sag = [] }) {
  return pencereAc(baslik, `<div class="arama"><input type="text" class="q" placeholder="${kacis(ipucu)}" autocomplete="off">${ek ? `<button data-ek>${kacis(ek.ad)}</button>` : ''}</div>${klavye ? '<div class="klavye"></div>' : ''}<div class="liste"><table><thead><tr>${sutunlar.map((s, i) => `<th class="${sag.includes(i) ? 's' : ''}">${kacis(s)}</th>`).join('')}</tr></thead><tbody></tbody></table></div>`, {
    sinif: 'genis',
    kur(d, bitir) {
      const q = $('.q', d), govde = $('tbody', d);
      let veri = [], secili = 0, sira = 0;
      const ciz = () => { govde.innerHTML = veri.length ? veri.map((v, i) => `<tr data-n="${i}" class="${i === secili ? 'secili' : ''}">${satir(v).map((x, j) => `<td class="${sag.includes(j) ? 's' : ''}">${kacis(x)}</td>`).join('')}</tr>`).join('') : `<tr><td colspan="${sutunlar.length}" class="bos">Kayıt bulunamadı.</td></tr>`; };
      const yukle = dene(async () => { const n = ++sira; const y = await ara(q.value); if (n !== sira) return; veri = y; secili = 0; ciz(); });
      const al = dene(async (i) => { if (veri[i]) { const r = await sec(veri[i], yukle); if (r !== false) bitir(r ?? veri[i]); } });
      q.addEventListener('input', yukle);
      q.addEventListener('keydown', (e) => {
        if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); secili = Math.max(0, Math.min(veri.length - 1, secili + (e.key === 'ArrowDown' ? 1 : -1))); ciz(); $('.secili', govde)?.scrollIntoView({ block: 'nearest' }); }
        if (e.key === 'Enter') { e.preventDefault(); al(secili); }
      });
      govde.addEventListener('click', (e) => { const t = e.target.closest('[data-n]'); if (!t) return; const n = Number(t.dataset.n); if (secili === n) { al(n); return; } secili = n; for (const r of $$('tr', govde)) r.classList.toggle('secili', r === t); });
      if (ek) $('[data-ek]', d).onclick = dene(async () => { const r = await ek.is(q.value); if (r) await yukle(); });
      if (klavye) {
        const k = $('.klavye', d);
        k.innerHTML = [...'QWERTYUIOPĞÜASDFGHJKLŞİ,ZXCVBNMÖÇ.', 'SİL', ...'1234567890', 'BOŞLUK', 'SEÇ'].map((t) => `<button type="button" class="${t.length > 1 ? 'g' : ''}">${t}</button>`).join('');
        k.addEventListener('mousedown', (e) => e.preventDefault());
        k.addEventListener('click', (e) => {
          const t = e.target.closest('button')?.textContent;
          if (!t) return;
          if (t === 'SEÇ') { al(secili); return; }
          q.value = t === 'SİL' ? q.value.slice(0, -1) : q.value + (t === 'BOŞLUK' ? ' ' : t);
          yukle();
        });
      }
      q.focus(); yukle();
    },
  });
}

/** Seçilen resmi 200 piksele küçültüp JPEG yapar. */
async function resimKucult(dosya) {
  let b;
  try { b = await createImageBitmap(dosya); } catch { throw new Error('Resim okunamadı. JPG veya PNG seçin.'); }
  const o = Math.min(1, 200 / Math.max(b.width, b.height));
  const c = Object.assign(document.createElement('canvas'), { width: Math.max(1, Math.round(b.width * o)), height: Math.max(1, Math.round(b.height * o)) });
  const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(b, 0, 0, c.width, c.height);
  return c.toDataURL('image/jpeg', 0.85);
}
