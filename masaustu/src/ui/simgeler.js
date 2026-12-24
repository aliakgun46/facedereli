'use strict';
// Çizgi simgeler; tamamı bu proje için çizildi.
const SIMGE = {
  fiyat: ['#2e8b57', 'M4 9a8 8 0 0 1 14-3l2 2M20 3v5h-5M20 15a8 8 0 0 1-14 3l-2-2M4 21v-5h5'], silgi: ['#d9622b', 'M8 20h12M4 15 14 5l6 6-9 9H8zM9 10l6 6'],
  ara: ['#1f5f9e', 'M10 4a6 6 0 1 0 0 12 6 6 0 0 0 0-12zM15 15l6 6'], rapor: ['#c77700', 'M4 20h16M6 20v-6h3v6M11 20V9h3v11M16 20V4h3v16'],
  arti: ['#1f7fb8', 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 8v8M8 12h8'], kisi: ['#1f5f9e', 'M12 4a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM4 21c0-4 3-7 8-7s8 3 8 7'],
  iade: ['#b3261e', 'M9 5 4 10l5 5M4 10h10a6 6 0 0 1 0 12h-3'], para: ['#2e8b57', 'M3 6h18v12H3zM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6zM6 9v0M18 15v0'],
  goz: ['#c77700', 'M2 12c3-5 6-7 10-7s7 2 10 7c-3 5-6 7-10 7s-7-2-10-7zM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z'], sayim: ['#6b4fa0', 'M7 4h10v17H7zM10 2h4v4h-4zM9 12l2 2 4-4'],
  yazici: ['#3d5166', 'M7 8V3h10v5M7 17H4V8h16v9h-3M7 14h10v7H7z'], kasa: ['#1f5f9e', 'M3 12h18v8H3zM6 12V5h12v7M10 16h4'],
  kalem: ['#1f7fb8', 'M4 20l1-5L16 4l4 4L9 19zM14 6l4 4'], liste: ['#3d5166', 'M9 6h12M9 12h12M9 18h12M4 6h1M4 12h1M4 18h1'],
  ayar: ['#1f5f9e', 'M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6zM12 2v4M12 18v4M2 12h4M18 12h4M5 5l3 3M16 16l3 3M19 5l-3 3M8 16l-3 3'], kapat: ['#b3261e', 'M4 4h16v16H4zM8 8l8 8M16 8l-8 8'],
};
function simge(ad) {
  const [renk, yol] = SIMGE[ad];
  return `<svg viewBox="0 0 24 24" fill="none" stroke="${renk}" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${yol}"/></svg>`;
}
for (const i of document.querySelectorAll('[data-i]')) i.innerHTML = simge(i.dataset.i);
