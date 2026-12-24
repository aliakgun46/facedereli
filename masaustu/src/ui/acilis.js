'use strict';
function baglantiCiz(b, kuyruk) {
  const k = $('#kBaglanti');
  if (durum.demo) { k.textContent = 'DENEME'; k.className = 'uyari'; return; }
  k.textContent = b.cevrimici ? 'BAĞLI' : 'ÇEVRİMDIŞI';
  if (kuyruk.bekleyen) k.textContent += ` (${kuyruk.bekleyen} bekliyor)`;
  k.className = b.cevrimici && !kuyruk.hatali ? 'iyi' : 'uyari';
  k.title = b.mesaj;
}
function kur(durumEkrani) {
  const m = durum.marka;
  const a = $('#acilis');
  $('#ana').hidden = true; a.hidden = false;
  a.innerHTML = `<div class="kutu"><img src="simge.png" alt=""><h1>${kacis(durum.kurulu && !durum.demo ? durum.isletme : m.ad)}</h1>${durumEkrani}</div>`;
  return a;
}
function etkinlestirEkrani() {
  const a = kur(`<p>${kacis(durum.marka.slogan)}</p><form><label>Sunucu adresi<input name="sunucu" required placeholder="https://kasa.siteniz.com" value="${kacis(durum.marka.sunucu)}"></label><label>Lisans anahtarı<input name="lisans" required placeholder="XXXXX-XXXXX-XXXXX-XXXXX" autocomplete="off"></label><div id="sube"></div><button class="ana">Devam</button></form><button id="demo">Sunucusuz dene</button><p class="hataYazi" role="alert"></p>`);
  const f = $('form', a);
  let hazir = false;
  const hata = (h) => { $('.hataYazi', a).textContent = h?.message ?? ''; };
  f.addEventListener('submit', async (e) => {
    e.preventDefault(); hata(); const b = $('.ana', f); b.disabled = true;
    try {
      const v = Object.fromEntries(new FormData(f));
      if (!hazir) {
        const r = await cagir('subeler', v); hazir = true;
        $('#sube', a).innerHTML = `<p><b>${kacis(r.isletme)}</b></p><label>Şube<select name="sube_id">${r.subeler.map((s) => `<option value="${s.id}">${kacis(s.ad)}</option>`).join('')}</select></label><label>Bu kasanın adı<input name="cihaz_ad" required value="KASA 1"></label>`;
        f.elements.sunucu.readOnly = f.elements.lisans.readOnly = true; b.textContent = 'Etkinleştir';
      } else { await cagir('etkinlestir', { ...v, sube_id: Number(v.sube_id) }); await basla(); }
    } catch (h) { hata(h); } finally { b.disabled = false; }
  });
  $('#demo', a).onclick = dene(async () => { await cagir('demo'); await basla(); });
}
async function girisEkrani() {
  const l = await cagir('kasiyerler');
  const a = kur(`<p>${kacis(durum.sube)} · ${kacis(durum.cihaz)}</p>${l.length ? `<form><label>Kullanıcı<select name="id">${l.map((k) => `<option value="${kacis(k.id)}">${kacis(k.ad)}</option>`).join('')}</select></label><label>Şifre<input name="pin" type="password" data-sayi inputmode="numeric" required autocomplete="off"></label><div class="t"></div><button class="ana">Giriş</button></form>` : `<p>${kacis(durum.baglanti.mesaj)}. Kullanıcılar sunucudan alınınca giriş açılacak.</p><button id="yenile" class="ana">Yeniden dene</button>`}<button id="cik">Programı kapat</button><p class="hataYazi" role="alert"></p>`);
  $('#cik', a).onclick = () => cagir('kapat');
  if (!l.length) { $('#yenile', a).onclick = () => basla(); return; }
  const f = $('form', a); $('.t', a).append(rakamTakimi(f)); f.elements.pin.focus();
  f.addEventListener('submit', async (e) => {
    e.preventDefault();
    try { await cagir('giris', { id: f.elements.id.value, pin: f.elements.pin.value }); await basla(); } catch (h) { $('.hataYazi', a).textContent = h.message; f.elements.pin.value = ''; f.elements.pin.focus(); }
  });
}
async function basla() {
  durum = await cagir('durum');
  document.title = `${durum.marka.ad} - ${durum.isletme}`;
  if (!durum.kurulu) { etkinlestirEkrani(); return; }
  if (!durum.oturum) { if (durum.demo) await cagir('demo'); else { await girisEkrani(); return; } durum = await cagir('durum'); }
  $('#acilis').hidden = true; $('#ana').hidden = false;
  $('#kKullanici').textContent = durum.oturum.ad; $('#kSube').textContent = durum.sube; $('#markaAd').textContent = durum.marka.ad;
  baglantiCiz(durum.baglanti, durum.kuyruk);
  const s = await cagir('sepetOku'); if (Array.isArray(s) && s.length === 3) sepetler = s;
  ciz(); await gruplariCiz(); odakla();
  if (!durum.lisans.aktif) bildir(durum.lisans.mesaj, 'hata');
  else if (durum.lisans.kalan !== null && durum.lisans.kalan <= 15) bildir(durum.lisans.kalan >= 0 ? `Lisansınızın bitmesine ${durum.lisans.kalan} gün kaldı.` : `Lisansınız doldu. ${7 + durum.lisans.kalan} gün sonra satış duracak.`, 'uyari');
  if (durum.yeniSurum) surumBildir(durum.yeniSurum);
}
function surumBildir(v) {
  if ($('#surum')) return;
  const b = Object.assign(document.createElement('button'), { id: 'surum', textContent: `Yeni sürüm hazır (${v}) - Güncelle` });
  b.onclick = dene(async () => { if (await onay('Güncelleme', 'Program kapanıp yeni sürümle açılacak. Bekleyen satışlar korunur. Şimdi güncellensin mi?')) await cagir('guncelle'); });
  $('.marka').before(b);
}
window.kasa.dinle('baglanti', dene(async (b) => { if (!durum || $('#ana').hidden) return; durum.baglanti = b; baglantiCiz(b, b.kuyruk); if (b.degisti) await gruplariCiz(); }));
window.kasa.dinle('surum', surumBildir);
window.kasa.dinle('uyari', (m) => bildir(m, 'hata'));
const saat = () => { $('#saat').textContent = new Date().toLocaleString('tr-TR', { dateStyle: 'short', timeStyle: 'medium' }); };
setInterval(saat, 1000); saat();
basla().catch((h) => bildir(h.message, 'hata'));
