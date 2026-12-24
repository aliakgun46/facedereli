'use strict';
const H = require('./hesap');
const e = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const ODEME = { nakit: 'NAKİT', kart: 'KREDİ KARTI', havale: 'HAVALE', veresiye: 'VERESİYE' };
const tarih = (t) => t.replace(/^(\d+)-(\d+)-(\d+) (\d+:\d+).*/, '$3.$2.$1 $4');
const sayfa = (mm, icerik) => `<!doctype html><html lang="tr"><meta charset="utf-8"><style>@page{margin:0}*{box-sizing:border-box}body{margin:0;width:${mm}mm;padding:2mm ${mm > 60 ? 4 : 2}mm 6mm;font:${mm > 60 ? 12 : 11}px "Segoe UI",Arial,sans-serif;color:#000}
h1{font-size:16px;margin:0}h1,.o{text-align:center}hr{border:0;border-top:1px dashed #000;margin:5px 0}table{width:100%;border-collapse:collapse}td{padding:1px 0;vertical-align:top}td:last-child{text-align:right;white-space:nowrap}.b{font-size:17px;font-weight:700}.k{font-size:.9em}</style><body>${icerik}</body></html>`;
const satir = (a, b, s = '') => `<tr class="${s}"><td>${e(a)}</td><td>${e(b)}</td></tr>`;
const ust = (i, sube) => `<h1>${e(i.ad)}</h1><div class="o">${[sube, i.adres, i.telefon].filter(Boolean).map(e).join('<br>')}</div><hr>`;

function fis(s, i, sube, mm) {
  const isk = s.iskonto + s.kalemler.reduce((t, k) => t + k.iskonto, 0);
  return sayfa(mm, `${ust(i, sube)}<table>${satir(tarih(s.tarih), `No: ${s.no}`)}${satir('Kasiyer', s.kullanici)}${s.cari ? satir('Müşteri', s.cari) : ''}</table>${s.tur === 'iade' ? '<h1>İADE</h1>' : ''}<hr>
<table>${s.kalemler.map((k) => `<tr><td colspan="2" style="text-align:left;white-space:normal">${e(k.ad)}</td></tr>${satir(`  ${H.miktar(k.miktar)} x ${H.para(k.fiyat)}`, H.para(H.satirBrut(k)), 'k')}`).join('')}</table><hr>
<table>${isk ? satir('İskonto', `-${H.para(isk)}`) : ''}${satir('TOPLAM', `${H.para(s.toplam)} TL`, 'b')}${s.odemeler.map((o) => satir(ODEME[o.tur], H.para(o.tutar))).join('')}${s.cari && s.odemeler.some((o) => o.tur === 'veresiye') ? satir('Güncel borç', H.para(s.cari_bakiye)) : ''}</table>
<hr><div class="o">${e(i.fis_notu || 'Teşekkür ederiz')}<br><span class="k">Mali değeri yoktur</span></div>`);
}
function rapor(r, i, sube, mm) {
  const blok = (ad, o) => `<tr><td colspan="2" style="text-align:left"><b>${ad}</b></td></tr>${Object.entries(o).filter(([, v]) => v).map(([k, v]) => satir(ODEME[k], H.para(v))).join('') || satir('-', '0,00')}`;
  return sayfa(mm, `${ust(i, sube)}<h1>GÜN SONU RAPORU</h1><div class="o">${tarih(`${r.gun} 00:00`).slice(0, 10)}</div><hr><table>${blok('SATIŞ', r.satis)}${blok('İADE', r.iade)}${blok('TAHSİLAT', r.tahsilat)}${blok('GİDER', r.gider)}</table><hr>
<table>${satir('Satış adedi', r.satisAdet)}${satir('İade adedi', r.iadeAdet)}${satir('Toplam iskonto', H.para(r.iskonto))}${satir('Net satış', H.para(r.satisToplam - r.iadeToplam))}${satir('KASADAKİ NAKİT', H.para(r.kasadakiNakit), 'b')}</table><hr><table>${r.gruplar.map((g) => satir(g.ad, H.para(g.tutar))).join('')}</table><hr><div class="o k">Yazarkasa Z raporu yerine geçmez</div>`);
}
module.exports = { fis, rapor };
