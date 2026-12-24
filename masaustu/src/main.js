'use strict';
const { app, BrowserWindow, ipcMain, net, safeStorage, dialog, Menu } = require('electron');
const { execFile } = require('node:child_process');
const path = require('node:path');
const { Depo, KullaniciHatasi } = require('./depo');
const { Esitleyici, istek, adresDuzelt } = require('./esitle');
const Fis = require('./fis');
const marka = require('../marka.json');

app.commandLine.appendSwitch('lang', 'tr');
if (process.env.KASA_VERI) app.setPath('userData', process.env.KASA_VERI);
if (!app.requestSingleInstanceLock()) app.quit();

let pencere, depo, esitleyici, oturum = null, yeniSurum = null, guncelleyici = null;
const bildir = (kanal, veri) => { if (pencere && !pencere.isDestroyed()) pencere.webContents.send(kanal, veri); };

function tokenYaz(t) {
  const sifreli = safeStorage.isEncryptionAvailable();
  depo.ayarYaz('token', { sifreli, v: sifreli ? safeStorage.encryptString(t).toString('base64') : t });
}
function tokenOku() {
  const t = depo.ayar('token');
  if (!t) return null;
  return t.sifreli ? safeStorage.decryptString(Buffer.from(t.v, 'base64')) : t.v;
}

function guncelleyiciBaslat() {
  if (!app.isPackaged || guncelleyici || !depo.ayar('sunucu')) return;
  guncelleyici = require('electron-updater').autoUpdater;
  guncelleyici.autoInstallOnAppQuit = true; // satış ortasında değil, program kapanınca kurulur
  guncelleyici.on('update-downloaded', (b) => { yeniSurum = b.version; bildir('surum', yeniSurum); });
  guncelleyici.on('error', (h) => console.error('Güncelleme', h.message));
  const bak = () => { guncelleyici.setFeedURL({ provider: 'generic', url: `${depo.ayar('sunucu')}/guncelleme` }); guncelleyici.checkForUpdates().catch(() => {}); };
  bak(); setInterval(bak, 60 * 60 * 1000);
}

async function yazdir(html) {
  const yazici = depo.ayar('yazici', '');
  const mm = depo.ayar('kagit', 80);
  const w = new BrowserWindow({ show: false, width: 400, height: 800, webPreferences: { sandbox: true, contextIsolation: true } });
  try {
    await w.loadURL(`data:text/html;charset=utf-8;base64,${Buffer.from(html).toString('base64')}`);
    const px = await w.webContents.executeJavaScript('document.documentElement.scrollHeight');
    await new Promise((tamam, red) => w.webContents.print(
      { silent: !!yazici, deviceName: yazici || undefined, printBackground: true, margins: { marginType: 'none' }, pageSize: { width: mm * 1000, height: Math.max(50000, Math.ceil(px * 264.6) + 5000) } },
      (ok, neden) => (ok || /cancel/i.test(neden) ? tamam() : red(new KullaniciHatasi('Yazdırılamadı. Yazıcının açık ve bağlı olduğunu kontrol edin.')))));
  } finally { w.destroy(); }
}
function cekmeceAc() {
  const yazici = depo.ayar('yazici', '');
  if (!yazici) throw new KullaniciHatasi('Önce Ayarlar bölümünden fiş yazıcısını seçin.');
  if (process.platform !== 'win32') throw new KullaniciHatasi('Para çekmecesi yalnızca Windows\'ta açılır.');
  const betik = app.isPackaged ? path.join(process.resourcesPath, 'cekmece.ps1') : path.join(__dirname, '../kaynak/cekmece.ps1');
  return new Promise((tamam, red) => execFile('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', betik, '-Yazici', yazici], { windowsHide: true, timeout: 15000 },
    (h) => (h ? red(new KullaniciHatasi('Para çekmecesi açılamadı. Yazıcı bağlantısını kontrol edin.')) : tamam())));
}

const isletme = () => depo.ayar('isletme') || { ad: marka.ad, telefon: '', adres: '', fis_notu: '' };
const fisYazdir = (id) => yazdir(Fis.fis(depo.satis(id), isletme(), depo.ayar('sube')?.ad || '', depo.ayar('kagit', 80)));
const degisti = () => { if (depo.ayar('sunucu')) esitleyici.calistir(); };

// [gereken izin, işlev]. izin: null = oturum gerekmez, '' = oturum yeter, 'yonetici' = yalnızca yönetici.
const UCLAR = {
  durum: [null, () => ({ marka, surum: app.getVersion(), kurulu: !!depo.ayar('sunucu') || !!depo.ayar('demo'), demo: !!depo.ayar('demo'), oturum, isletme: isletme().ad, sube: depo.ayar('sube')?.ad || 'DENEME',
    cihaz: depo.ayar('cihaz')?.ad || '', baglanti: esitleyici.durum, kuyruk: depo.kuyrukDurumu(), lisans: depo.lisansKontrol(), yeniSurum })],
  kasiyerler: [null, () => depo.kasiyerler()],
  giris: [null, ({ id, pin }) => (oturum = depo.giris(id, pin))],
  cikis: ['', () => { oturum = null; }],
  subeler: [null, ({ sunucu, lisans }) => istek(net.fetch, adresDuzelt(sunucu), 'etkinlestir', { lisans: String(lisans).trim() })],
  etkinlestir: [null, async ({ sunucu, lisans, sube_id, cihaz_ad }) => {
    if (depo.ayar('sunucu')) throw new KullaniciHatasi('Bu bilgisayar zaten etkin.');
    const adres = adresDuzelt(sunucu);
    const r = await istek(net.fetch, adres, 'etkinlestir', { lisans: String(lisans).trim(), sube_id, cihaz_ad });
    depo.sifirla(); oturum = null;
    tokenYaz(r.token);
    for (const [k, v] of Object.entries({ cihaz: r.cihaz, sube: r.sube, sunucu: adres })) depo.ayarYaz(k, v);
    esitleyici.baslat(); await esitleyici.calistir(); guncelleyiciBaslat();
  }],
  demo: [null, () => {
    if (depo.ayar('sunucu')) throw new KullaniciHatasi('Bu bilgisayar zaten etkin.');
    if (!depo.ayar('demo')) depo.demoKur();
    oturum = { id: 'demo', ad: 'ADMIN', rol: 'yonetici', izinler: ['fiyat', 'iskonto', 'iade', 'stok', 'rapor'] };
    return oturum;
  }],
  demoBitir: ['yonetici', () => { if (!depo.ayar('demo')) throw new KullaniciHatasi('Deneme modu açık değil.'); depo.sifirla(); oturum = null; }],

  gruplar: ['', () => depo.gruplar()], hizli: ['', (g) => depo.hizliUrunler(g)], urunAra: ['', (q) => depo.urunAra(q)], barkodBul: ['', (k) => depo.barkodBul(k)], urun: ['', (id) => depo.urun(id)],
  cariAra: ['', (q) => depo.cariAra(q)], cariKaydet: ['', (c) => { const id = depo.cariKaydet(c); degisti(); return id; }],
  urunKaydet: ['stok', (u) => { const id = depo.urunKaydet({ ...u, kullanici: oturum.ad }); degisti(); return id; }],
  grupKaydet: ['stok', (g) => { const id = depo.grupKaydet(g); degisti(); return id; }],
  fiyatGuncelle: ['stok', ({ id, satis }) => { depo.fiyatGuncelle(id, satis); degisti(); }],
  sayim: ['stok', (s) => { const f = depo.sayim({ ...s, kullanici: oturum.ad }); degisti(); return f; }],
  satisKaydet: ['', (v) => {
    if (v.tur === 'iade') izinIste('iade');
    if (v.iskonto || v.kalemler?.some((k) => k.iskonto)) izinIste('iskonto');
    const id = depo.satisKaydet({ ...v, kullanici: oturum.ad });
    degisti();
    const nakit = v.odemeler.some((o) => o.tur === 'nakit' && o.tutar > 0);
    // Satış kaydı bitti; yazıcı veya çekmece hatası satışı geri almaz, yalnızca bildirilir.
    (async () => {
      if (depo.ayar('otoCekmece', false) && nakit) await cekmeceAc();
      if (depo.ayar('otoFis', false)) await fisYazdir(id);
    })().catch((h) => bildir('uyari', h instanceof KullaniciHatasi ? h.message : 'Fiş yazdırılamadı.'));
    return id;
  }],
  satislar: ['', ({ bas, son }) => depo.satisListesi(bas, son)], satis: ['', (id) => depo.satis(id)], sonSatis: ['', () => depo.sonSatis()],
  tahsilat: ['', (t) => { depo.tahsilat({ ...t, kullanici: oturum.ad }); degisti(); }],
  giderEkle: ['', (g) => { depo.giderEkle({ ...g, kullanici: oturum.ad }); degisti(); }], giderler: ['', (g) => depo.giderler(g)],
  rapor: ['rapor', (g) => depo.gunRaporu(g)],
  raporYazdir: ['rapor', (g) => yazdir(Fis.rapor(depo.gunRaporu(g), isletme(), depo.ayar('sube')?.ad || '', depo.ayar('kagit', 80)))],
  fisYazdir: ['', (id) => fisYazdir(id)], cekmece: ['', () => cekmeceAc()],
  sepetOku: ['', () => depo.ayar('sepetler')], sepetYaz: ['', (s) => depo.ayarYaz('sepetler', s)],
  ayarOku: ['yonetici', async () => ({ yazici: depo.ayar('yazici', ''), kagit: depo.ayar('kagit', 80), otoFis: depo.ayar('otoFis', false), otoCekmece: depo.ayar('otoCekmece', false), sunucu: depo.ayar('sunucu', ''),
    cihaz: depo.ayar('cihaz')?.ad || '', hatalar: depo.kuyrukHatalari(), yazicilar: (await pencere.webContents.getPrintersAsync()).map((y) => y.name) })],
  ayarYaz: ['yonetici', (a) => { depo.ayarYaz('yazici', String(a.yazici || '')); depo.ayarYaz('kagit', a.kagit === 58 ? 58 : 80); depo.ayarYaz('otoFis', !!a.otoFis); depo.ayarYaz('otoCekmece', !!a.otoCekmece); }],
  esitle: ['', async () => { depo.hatalariYenidenDene(); await esitleyici.calistir(); return esitleyici.durum; }],
  guncelle: ['', () => { if (yeniSurum) guncelleyici.quitAndInstall(false, true); }],
  kapat: [null, () => { app.quit(); }],
};
function izinIste(izin) {
  if (!oturum) throw new KullaniciHatasi('Önce giriş yapın.');
  if (izin === 'yonetici' ? oturum.rol !== 'yonetici' : izin && !oturum.izinler.includes(izin)) throw new KullaniciHatasi('Bu işlem için yetkiniz yok.');
}

ipcMain.handle('cagir', async (olay, ad, veri) => {
  if (olay.senderFrame !== pencere?.webContents.mainFrame || !Object.hasOwn(UCLAR, ad)) return { hata: 'Geçersiz istek.' };
  const [izin, islev] = UCLAR[ad];
  try {
    if (izin !== null) izinIste(izin);
    return { veri: (await islev(veri)) ?? null };
  } catch (h) {
    if (h instanceof KullaniciHatasi) return { hata: h.message };
    console.error(ad, h);
    return { hata: 'Beklenmeyen bir hata oluştu. İşlem kaydedilmedi.' };
  }
});

app.on('second-instance', () => { if (pencere) { if (pencere.isMinimized()) pencere.restore(); pencere.focus(); } });
app.whenReady().then(() => {
  try {
    depo = new Depo(path.join(app.getPath('userData'), 'kasa.db'));
  } catch (h) {
    dialog.showErrorBox(marka.ad, `Veri dosyası açılamadı:\n${h.message}`);
    app.exit(1);
    return;
  }
  try { depo.gunlukYedek(path.join(app.getPath('userData'), 'yedek')); } catch (h) { console.error('Yedek alınamadı', h); }
  esitleyici = new Esitleyici({ depo, getir: (...a) => net.fetch(...a), tokenOku, surum: app.getVersion(), bildir: (d) => bildir('baglanti', { ...d, kuyruk: depo.kuyrukDurumu() }) });
  Menu.setApplicationMenu(null);
  pencere = new BrowserWindow({ width: 1366, height: 768, minWidth: 1000, minHeight: 680, show: false, title: marka.ad, icon: path.join(__dirname, 'ui/simge.png'), backgroundColor: '#cfdff0',
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, sandbox: true, nodeIntegration: false, spellcheck: false } });
  pencere.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  pencere.webContents.on('will-navigate', (e) => e.preventDefault());
  pencere.once('ready-to-show', () => { if (!process.env.KASA_VERI) pencere.maximize(); pencere.show(); });
  pencere.loadFile(path.join(__dirname, 'ui/index.html'));
  if (depo.ayar('sunucu')) { esitleyici.baslat(); guncelleyiciBaslat(); }
});
app.on('window-all-closed', () => app.quit());
app.on('will-quit', () => { esitleyici?.durdur(); });
