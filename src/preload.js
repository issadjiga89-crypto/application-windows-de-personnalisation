'use strict';
const { contextBridge, ipcRenderer, webUtils } = require('electron');
contextBridge.exposeInMainWorld('nacre', {
  chemin: (f) => { try { return webUtils.getPathForFile(f); } catch { return ''; } },
  call: (name, arg) => ipcRenderer.invoke('api', name, arg),
  on: (ch, f) => { ipcRenderer.on(ch, (_e, d) => f(d)); }
});
