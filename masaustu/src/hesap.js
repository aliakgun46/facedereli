// Para kuruş, miktar binde bir (1 adet = 1000) tam sayı olarak tutulur; ondalık yuvarlama hatası oluşmaz.
(function (kok, fabrika) {
  if (typeof module === 'object' && module.exports) module.exports = fabrika();
  else kok.Hesap = fabrika();
})(typeof self !== 'undefined' ? self : this, function () {
  function sayiOku(metin) {
    let s = String(metin ?? '').trim().replace(/[₺\s]|TL/gi, '');
    if (!s) return NaN;
    if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.');
    else if (/^-?\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, '');
    return /^-?(\d+\.?\d*|\.\d+)$/.test(s) ? Number(s) : NaN;
  }
  // toFixed(6) kayan nokta artığını temizler (1.005*100 = 100.49999...).
  const olcekle = (m, k) => { const n = sayiOku(m); return Number.isNaN(n) ? NaN : Math.round(Number((n * k).toFixed(6))); };
  const paraOku = (m) => olcekle(m, 100);
  const miktarOku = (m) => olcekle(m, 1000);
  function bicim(n, bol, enAz, enCok) {
    return (n / bol).toLocaleString('tr-TR', { minimumFractionDigits: enAz, maximumFractionDigits: enCok });
  }
  const para = (k) => bicim(k, 100, 2, 2);
  const miktar = (m) => bicim(m, 1000, 0, 3);
  const satirBrut = (k) => Math.round((k.fiyat * k.miktar) / 1000);
  const satirTutar = (k) => satirBrut(k) - (k.iskonto || 0);
  function toplamlar(kalemler, iskonto) {
    const ara = kalemler.reduce((t, k) => t + satirTutar(k), 0);
    const isk = Math.min(Math.max(iskonto || 0, 0), Math.max(ara, 0));
    return { ara, iskonto: isk, toplam: ara - isk, satirIskonto: kalemler.reduce((t, k) => t + (k.iskonto || 0), 0) };
  }
  // Terazi etiketi: 27/28/29 + 5 hane ürün kodu + 5 hane gram + kontrol hanesi
  function teraziCoz(barkod) {
    const m = /^2[789](\d{5})(\d{5})\d$/.exec(barkod);
    return m && Number(m[2]) > 0 ? { kod: m[1], miktar: Number(m[2]) } : null;
  }
  return { sayiOku, paraOku, miktarOku, para, miktar, satirBrut, satirTutar, toplamlar, teraziCoz };
});
