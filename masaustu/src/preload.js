'use strict';
const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('kasa', {
  cagir: (ad, veri) => ipcRenderer.invoke('cagir', ad, veri),
  dinle: (kanal, fn) => { if (['baglanti', 'surum', 'uyari'].includes(kanal)) ipcRenderer.on(kanal, (_e, v) => fn(v)); },
});
