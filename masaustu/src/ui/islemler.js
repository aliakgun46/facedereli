'use strict';
async function urunFormu(u = {}) {
  const gruplar = await cagir('gruplar');
  const YENI = '+';
  return formAc(u.id ? u.ad : 'Stok Ekle', [
    { ad: 'barkod', et: 'Barkod', deger: u.barkod }, { ad: 'ad', et: 'Ürün adı', deger: u.ad, zorunlu: true }, { ad: 'grup_id', et: 'Grup', tur: 'sec', deger: u.grup_id ?? grupId, liste: [...gruplar.map((g) => [g.id, g.ad]), [YENI, '+ Yeni grup ekle']] },
    { ad: 'birim', et: 'Birim', tur: 'sec', deger: u.birim, liste: [['ADET', 'Adet'], ['KG', 'Kilogram']] }, { ad: 'alis', et: 'Alış fiyatı', deger: para(u.alis || 0), sayi: true }, { ad: 'satis', et: 'Satış fiyatı', deger: u.id ? para(u.satis) : '', sayi: true, zorunlu: true },
    { ad: 'kdv', et: 'KDV (%)', tur: 'sec', deger: u.kdv ?? 1, liste: [...new Set([0, 1, 10, 20, u.kdv ?? 1])].map((x) => [x, `%${x}`]) }, { ad: 'stok_kodu', et: 'Stok kodu', deger: u.stok_kodu, ipucu: 'Boşsa otomatik verilir' },
    ...(u.id ? [] : [{ ad: 'stok', et: 'Açılış stoğu', deger: '0', sayi: true }]), { ad: 'dosya', et: 'Resim', tur: 'dosya' }, { ad: 'hizli', et: 'Hızlı satışta göster', tur: 'onay', deger: u.hizli },
  ], async (v) => {
    const alis = v.alis.trim() ? paraOku(v.alis) : 0, satis = paraOku(v.satis), stok = v.stok?.trim() ? miktarOku(v.stok) : 0;
    if ([alis, satis, stok].some(Number.isNaN)) throw new Error('Fiyat ve stok alanlarına sayı girin.');
    if (v.grup_id === YENI) { const g = await formAc('Yeni Grup', [{ ad: 'ad', et: 'Grup adı', zorunlu: true }], (x) => cagir('grupKaydet', x)); if (!g) throw new Error('Grup eklenmedi.'); v.grup_id = g; }
    const id = await cagir('urunKaydet', { ...v, dosya: undefined, id: u.id, alis, satis, stok, kdv: Number(v.kdv), resim: v.dosya ? await resimKucult(v.dosya) : u.resim });
    bildir('Ürün kaydedildi.'); await gruplariCiz();
    return id;
  }, { sil: u.id && (async () => { await cagir('urunKaydet', { ...u, sil: true }); await gruplariCiz(); }) });
}
const cariFormu = (c = {}) => formAc(c.id ? c.ad : 'Cari Ekle', [{ ad: 'ad', et: 'Ad / unvan', deger: c.ad, zorunlu: true }, { ad: 'telefon', et: 'Telefon', deger: c.telefon }, { ad: 'adres', et: 'Adres', deger: c.adres }],
  async (v) => { const id = await cagir('cariKaydet', { ...v, id: c.id }); bildir('Müşteri kaydedildi.'); return id; }, { sil: c.id && (() => cagir('cariKaydet', { ...c, sil: true })) });

const urunListesi = (baslik, sec, ek) => listeAc(baslik, { ara: (q) => cagir('urunAra', q), sutunlar: ['Stok kodu', 'Grup', 'Ürün adı', 'Stok', 'Satış fiyatı'], sag: [3, 4], satir: (u) => [u.stok_kodu, u.grup, u.ad, miktar(u.stok), para(u.satis)], ipucu: 'Ürün adı, barkod veya stok kodu', klavye: true, sec, ek });
const odemeSec = { ad: 'odeme', et: 'Ödeme türü', tur: 'sec', liste: [['nakit', 'Nakit'], ['kart', 'Kredi Kartı'], ['havale', 'Havale']] };
const tutarOku = (s) => { const n = paraOku(s); if (!(n > 0)) throw new Error('Tutar geçersiz.'); return n; };
const seciliKalem = () => { const k = sepet().kalemler[sepet().secili]; if (!k) throw new Error('Önce sepetten ürün seçin.'); return k; };
/** "10" tutar, "%10" oran olarak okunur. */
async function iskontoIste(baslik, taban, simdiki) {
  yetki('iskonto');
  const r = await formAc(baslik, [{ ad: 'x', et: `İskonto (${para(taban)} TL üzerinden)`, deger: para(simdiki), sayi: true, zorunlu: true }, { ad: 'tur', et: 'Birim', tur: 'sec', liste: [['tl', 'TL'], ['yuzde', 'Yüzde (%)']] }], (v) => {
    const n = v.tur === 'yuzde' ? Math.round((taban * Hesap.sayiOku(v.x)) / 100) : paraOku(v.x);
    if (!Number.isSafeInteger(n) || n < 0 || n > taban) throw new Error('İskonto, tutardan büyük olamaz.');
    return { n };
  }, { dugme: 'Uygula', takim: true });
  return r ? r.n : null;
}

const ISLER = {
  nakit: () => tekOdeme('nakit'), kart: () => tekOdeme('kart'), havale: () => tekOdeme('havale'), veresiye: () => tekOdeme('veresiye'), odeme: parcaliOdeme, musteri: musteriSec,
  async satirIskonto() { const k = seciliKalem(); const n = await iskontoIste(`Ürüne İskonto: ${k.ad}`, Hesap.satirBrut(k), k.iskonto); if (n !== null) { k.iskonto = n; degisti(); } },
  async iskonto() { if (!sepet().kalemler.length) throw new Error('Sepet boş.'); const n = await iskontoIste('İskonto', toplam().ara, toplam().iskonto); if (n !== null) { sepet().iskonto = n; degisti(); } },
  async fiyat() {
    yetki('fiyat');
    const k = seciliKalem(), kalici = durum.oturum.izinler.includes('stok') && k.urun_id;
    const r = await formAc(`Fiyat Değiştir: ${k.ad}`, [{ ad: 'x', et: 'Yeni satış fiyatı', deger: para(k.fiyat), sayi: true, zorunlu: true }, ...(kalici ? [{ ad: 'kalici', et: 'Ürün kartındaki fiyatı da değiştir (tüm kasalar)', tur: 'onay' }] : [])], async (v) => {
      const n = paraOku(v.x); if (!Number.isSafeInteger(n) || n < 0) throw new Error('Fiyat geçersiz.');
      if (v.kalici) { await cagir('fiyatGuncelle', { id: k.urun_id, satis: n }); await gruplariCiz(); }
      return { n };
    }, { takim: true });
    if (r) { k.fiyat = r.n; if (Hesap.satirBrut(k) < k.iskonto) k.iskonto = 0; degisti(); }
  },
  async sil() { const k = seciliKalem(); if (await onay('Silmek istediğinizden emin misiniz?', `Seçili ürün: ${k.ad}`)) { const s = sepet(); s.kalemler.splice(s.secili, 1); if (!s.kalemler.length) s.iskonto = 0; degisti(); } },
  async urunBul() { const u = await urunListesi('Ürün Bul', (x) => x); if (u) sepeteEkle(u, miktarAl()); },
  stokEkle: async () => { yetki('stok'); await urunListesi('Stok Ekle / Düzenle', async (u, yenile) => { if (await urunFormu(u)) yenile(); return false; }, { ad: 'Yeni ürün', is: (q) => urunFormu(/^\d{4,}$/.test(q) ? { barkod: q } : { ad: q }) }); },
  cariEkle: () => listeAc('Müşteriler', { ara: (q) => cagir('cariAra', q), sutunlar: ['Müşteri', 'Telefon', 'Adres', 'Borcu'], sag: [3], satir: (c) => [c.ad, c.telefon, c.adres, para(c.bakiye)], ipucu: 'Ad veya telefon', ek: { ad: 'Yeni müşteri', is: (q) => cariFormu({ ad: q }) }, sec: async (c, yenile) => { if (await cariFormu(c)) yenile(); return false; } }),
  iade() { const s = sepet(); if (!s.iade) yetki('iade'); s.iade = !s.iade; degisti(); },
  async tahsilat() {
    const c = await listeAc('Tahsilat: müşteri seçin', { ara: (q) => cagir('cariAra', q), sutunlar: ['Müşteri', 'Telefon', 'Borcu'], sag: [2], satir: (x) => [x.ad, x.telefon, para(x.bakiye)], sec: (x) => x });
    if (c && await formAc(`Tahsilat: ${c.ad}`, [{ ad: 'tutar', et: `Tutar (borç ${para(c.bakiye)} TL)`, deger: c.bakiye > 0 ? para(c.bakiye) : '', sayi: true, zorunlu: true }, odemeSec, { ad: 'aciklama', et: 'Açıklama' }], (v) => cagir('tahsilat', { ...v, tutar: tutarOku(v.tutar), cari_id: c.id }), { dugme: 'Tahsil et', takim: true })) {
      bildir('Tahsilat kaydedildi.');
      const taze = (await cagir('cariAra', c.ad)).find((x) => x.id === c.id);
      for (const s of sepetler) if (s.cari?.id === c.id && taze) s.cari = taze;
      degisti();
    }
  },
  async fiyatGor() {
    await pencereAc('Fiyat Gör', '<label class="tek">Barkod okutun<input class="q" autocomplete="off"></label><div class="fiyatGor" aria-live="polite"></div>', { sinif: 'orta', kur(d) {
      const q = $('.q', d); q.focus();
      q.addEventListener('keydown', dene(async (e) => { if (e.key !== 'Enter') return; const k = q.value; q.value = ''; const [u] = (await cagir('barkodBul', k)).urunler; $('.fiyatGor', d).innerHTML = u ? `<span>${kacis(u.ad)}</span><b>${para(u.satis)} TL</b><small>Stok: ${miktar(u.stok)} ${u.birim === 'KG' ? 'kg' : 'adet'}</small>` : '<span>Ürün bulunamadı.</span>'; }));
    } });
  },
  async sayim() {
    yetki('stok');
    await urunListesi('Stok Sayım: ürün seçin', async (u, yenile) => { const n = await sayiIste(u.ad, `Sayılan miktar (kayıtlı ${miktar(u.stok)})`, '', miktarOku); if (n !== null) { const f = await cagir('sayim', { urun_id: u.id, sayilan: n }); bildir(f ? `Stok güncellendi (fark ${f > 0 ? '+' : ''}${miktar(f)}).` : 'Stok doğru, fark yok.'); yenile(); } return false; });
  },
  async yazdir() { const id = await cagir('sonSatis'); if (!id) throw new Error('Yazdırılacak satış yok.'); await cagir('fisYazdir', id); },
  cekmece: () => cagir('cekmece'),
  gider: () => pencereAc('Günlük Giderler', '<form class="giderForm"><label>Açıklama<input name="aciklama" required autocomplete="off"></label><label>Tutar<input name="tutar" required inputmode="decimal" autocomplete="off"></label><label>Ödeme<select name="odeme"><option value="nakit">Nakit</option><option value="kart">Kredi Kartı</option><option value="havale">Havale</option></select></label><button class="ana">Ekle</button></form><div class="liste"><table><tbody></tbody></table></div>', { sinif: 'orta', kur(d) {
    const f = $('form', d);
    const yukle = async () => { const l = await cagir('giderler', bugun()); $('tbody', d).innerHTML = l.map((g) => `<tr><td>${tarihYaz(g.tarih).slice(11)}</td><td>${kacis(g.aciklama)}</td><td>${ODEME_AD[g.odeme]}</td><td class="s">${para(g.tutar)}</td></tr>`).join('') + `<tr class="toplam"><td colspan="3">Bugünkü toplam</td><td class="s">${para(l.reduce((t, g) => t + g.tutar, 0))}</td></tr>`; };
    f.addEventListener('submit', dene(async (e) => { e.preventDefault(); const v = Object.fromEntries(new FormData(f)); await cagir('giderEkle', { ...v, tutar: tutarOku(v.tutar) }); f.reset(); f.elements.aciklama.focus(); await yukle(); }));
    f.elements.aciklama.focus(); dene(yukle)();
  } }),
  satisListesi: () => pencereAc('Satış Listesi', `<div class="arama"><label>Başlangıç<input type="date" class="b" value="${bugun()}"></label><label>Bitiş<input type="date" class="e" value="${bugun()}"></label></div><div class="ikili"><div class="liste"><table><thead><tr><th>Fiş no</th><th>Tarih</th><th>Ödeme</th><th>Müşteri</th><th class="s">Tutar</th></tr></thead><tbody></tbody></table></div><div class="detay"><p class="bos">Ayrıntı için satış seçin.</p></div></div>`, { sinif: 'genis', kur(d, bitir) {
    const yukle = dene(async () => { const l = await cagir('satislar', { bas: $('.b', d).value, son: $('.e', d).value }); $('tbody', d).innerHTML = l.map((s) => `<tr data-id="${s.id}"><td>${kacis(s.no)}</td><td>${tarihYaz(s.tarih)}</td><td>${s.tur === 'iade' ? '<b class="eksi">İADE</b> ' : ''}${(s.odeme || '').split(',').map((o) => ODEME_AD[o] ?? '').join(' + ')}</td><td>${kacis(s.cari)}</td><td class="s">${s.tur === 'iade' ? '−' : ''}${para(s.toplam)}</td></tr>`).join('') || '<tr><td colspan="5" class="bos">Bu tarihlerde satış yok.</td></tr>'; });
    $$('input', d).forEach((i) => i.addEventListener('change', yukle));
    $('tbody', d).addEventListener('click', dene(async (e) => {
      const r = e.target.closest('[data-id]'); if (!r) return;
      $$('tr', d).forEach((x) => x.classList.toggle('secili', x === r));
      const s = await cagir('satis', r.dataset.id);
      $('.detay', d).innerHTML = `<h3>${kacis(s.no)}</h3><p>${kacis(s.kullanici)}${s.cari ? ` · ${kacis(s.cari)}` : ''}</p><table>${s.kalemler.map((k) => `<tr><td>${kacis(k.ad)}<br><small>${miktar(k.miktar)} x ${para(k.fiyat)}${k.iskonto ? ` −${para(k.iskonto)}` : ''}</small></td><td class="s">${para(k.tutar)}</td></tr>`).join('')}${s.iskonto ? `<tr><td>İskonto</td><td class="s">−${para(s.iskonto)}</td></tr>` : ''}<tr class="toplam"><td>Toplam</td><td class="s">${para(s.toplam)}</td></tr></table><div class="alt"><button data-y>Fişi yazdır</button>${s.tur === 'satis' ? '<button data-i>İade al</button>' : ''}</div>`;
      $('[data-y]', d).onclick = dene(() => cagir('fisYazdir', s.id));
      const iade = $('[data-i]', d);
      if (iade) iade.onclick = dene(async () => {
        yetki('iade');
        if (sepet().kalemler.length) throw new Error('Önce ekrandaki satışı tamamlayın veya başka kasaya geçin.');
        const cari = s.cari_id ? (await cagir('cariAra', s.cari)).find((c) => c.id === s.cari_id) ?? null : null;
        sepetler[kasaNo] = { kalemler: s.kalemler.map((k) => ({ urun_id: k.urun_id, barkod: k.barkod, ad: k.ad, birim: k.miktar % 1000 ? 'KG' : 'ADET', miktar: k.miktar, fiyat: k.fiyat, iskonto: k.iskonto, kdv: k.kdv })), secili: 0, iskonto: s.iskonto, cari, iade: true };
        degisti(); bitir(); bildir('İade edilmeyecek ürünleri silin, sonra ödeme türünü seçin.', 'uyari');
      });
    }));
    yukle();
  } }),
  async rapor() {
    yetki('rapor');
    await pencereAc('Gün Sonu Raporu', `<div class="arama"><label>Gün<input type="date" value="${bugun()}"></label><button data-y>Yazdır</button></div><div class="rapor"></div>`, { sinif: 'orta', kur(d) {
      const g = $('input', d);
      const yukle = dene(async () => {
        const r = await cagir('rapor', g.value);
        const satir = (et, o) => `<tr><td>${et}</td>${Object.keys(ODEME_AD).map((k) => `<td class="s">${para(o[k])}</td>`).join('')}</tr>`;
        $('.rapor', d).innerHTML = `<div class="buyukTutar"><span>Net satış (${r.satisAdet} satış, ${r.iadeAdet} iade)</span><b>${para(r.satisToplam - r.iadeToplam)} TL</b></div><div class="buyukTutar"><span>Kasada olması gereken nakit</span><b>${para(r.kasadakiNakit)} TL</b></div>
        <table><thead><tr><th></th>${Object.values(ODEME_AD).map((a) => `<th class="s">${a}</th>`).join('')}</tr></thead>${satir('Satış', r.satis)}${satir('İade', r.iade)}${satir('Tahsilat', r.tahsilat)}${satir('Gider', r.gider)}</table><p>Toplam iskonto: ${para(r.iskonto)} TL</p>
        <table>${r.gruplar.map((x) => `<tr><td>${kacis(x.ad)}</td><td class="s">${para(x.tutar)}</td></tr>`).join('')}</table><p class="not">Yalnızca bu bilgisayardaki satışları gösterir. Yazarkasa Z raporu yerine geçmez.</p>`;
      });
      g.addEventListener('change', yukle); $('[data-y]', d).onclick = dene(() => cagir('raporYazdir', g.value)); yukle();
    } });
  },
  async ayarlar() {
    const a = await cagir('ayarOku');
    const ek = `<section class="bilgi">${durum.demo ? '<p><b>Deneme modu.</b> Veriler yalnızca bu bilgisayarda durur.</p><button type="button" data-demo>Lisansı etkinleştir</button>' : `<p>Sunucu: ${kacis(a.sunucu)}<br>Kasa: ${kacis(a.cihaz)}</p><button type="button" data-es>Şimdi eşitle</button>`}<p>Sürüm ${kacis(durum.surum)}</p>${a.hatalar.length ? `<p class="eksi">Sunucunun kabul etmediği ${a.hatalar.length} kayıt var:</p><ul>${a.hatalar.slice(0, 5).map((h) => `<li>${kacis(h.tur)}: ${kacis(h.hata)}</li>`).join('')}</ul>` : ''}</section>`;
    const p = formAc('Ayarlar', [{ ad: 'yazici', et: 'Fiş yazıcısı', tur: 'sec', deger: a.yazici, liste: [['', 'Her seferinde sor'], ...a.yazicilar.map((y) => [y, y])] }, { ad: 'kagit', et: 'Kâğıt genişliği', tur: 'sec', deger: a.kagit, liste: [[80, '80 mm'], [58, '58 mm']] },
      { ad: 'otoFis', et: 'Satıştan sonra fişi otomatik yazdır', tur: 'onay', deger: a.otoFis }, { ad: 'otoCekmece', et: 'Nakit satışta para çekmecesini aç', tur: 'onay', deger: a.otoCekmece }], async (v) => { await cagir('ayarYaz', { ...v, kagit: Number(v.kagit) }); bildir('Ayarlar kaydedildi.'); }, { ek });
    const d = $$('dialog').at(-1);
    $('[data-es]', d)?.addEventListener('click', dene(async () => { const s = await cagir('esitle'); bildir(s.mesaj, s.cevrimici ? 'tamam' : 'hata'); }));
    $('[data-demo]', d)?.addEventListener('click', dene(async () => { if (await onay('Deneme modundan çık', 'Deneme ürünleri ve satışları silinecek. Devam edilsin mi?')) { await cagir('demoBitir'); location.reload(); } }));
    await p;
  },
  async oturumKapat() { await cagir('cikis'); await basla(); },
  async kapat() { const n = sepetler.filter((s) => s.kalemler.length).length; if (await onay('Programı kapat', n ? `${n} kasada tamamlanmamış satış var; açılışta geri gelecek. Program kapatılsın mı?` : 'Program kapatılsın mı?')) await cagir('kapat'); },
};
const KISAYOL = { F2: 'nakit', F3: 'kart', F4: 'veresiye', F5: 'iskonto', F6: 'iade', F7: 'odeme', F8: 'havale', F9: 'fiyat', Delete: 'sil' };
const isYap = dene((ad) => ISLER[ad]());
document.addEventListener('click', (e) => { const b = e.target.closest('#ana [data-is]'); if (b) isYap(b.dataset.is); });
document.addEventListener('keydown', (e) => {
  if ($('#ana').hidden || $('dialog[open]')) return;
  const is = KISAYOL[e.key];
  if (is && !(e.key === 'Delete' && e.target.value)) { e.preventDefault(); if (!e.repeat) isYap(is); return; }
  if ((e.key === 'ArrowUp' || e.key === 'ArrowDown') && sepet().kalemler.length) { e.preventDefault(); sepet().secili += e.key === 'ArrowDown' ? 1 : -1; ciz(); return; }
  if (e.key.length === 1 && !e.ctrlKey && !e.altKey && !e.target.matches('input')) $('#barkod').focus();
});
