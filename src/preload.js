'use strict';
const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('nacre', {
  call: (name, arg) => ipcRenderer.invoke('api', name, arg),
  on: (ch, f) => { ipcRenderer.on(ch, (_e, d) => f(d)); }
});
