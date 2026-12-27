'use strict';
const fs = require('fs');
const path = require('path');

const DEFAULTS = {
  enabled: false,
  welcomed: false,
  wallpaper: {
    on: true, kind: 'shader', id: 'soie', palette: null, file: '',
    fps: 30, quality: 0.75, speed: 1, pauseBattery: true, rotate: 0
  },
  dock: {
    on: true, position: 'bottom', size: 50, magnify: true, magnification: 1.45, gap: 8, spacing: 6,
    icons: 'glass', autohide: false, reserve: true, labels: true, showApps: true, showRunning: true, showTrash: true, pins: null
  },
  bar: { on: true, height: 30, style: 'clear', menus: true, seconds: false, date: true, h24: true, battery: true, media: true },
  glass: { tone: 'dark', tint: 0.3, blur: 0.25, refraction: 0.6, aberration: 0.35, rim: 0.6, radius: 22, shadow: 0.5, accent: '#ff5d8f' },
  windows: { lights: false, genie: true, gap: 10, speed: 1 },
  search: { files: true, web: true, calc: true, commands: true, engine: 'google' },
  control: { modules: ['wifi', 'bluetooth', 'media', 'dark', 'night', 'taskview', 'project', 'capture', 'record', 'focus', 'display', 'sound'] },
  shortcuts: [
    { id: 's1', keys: 'Alt+Space', action: 'spotlight', arg: '' },
    { id: 's2', keys: 'Ctrl+Alt+C', action: 'control', arg: '' },
    { id: 's3', keys: 'Ctrl+Alt+A', action: 'launchpad', arg: '' },
    { id: 's4', keys: 'Ctrl+Alt+P', action: 'settings', arg: '' },
    { id: 's5', keys: 'Ctrl+Alt+Left', action: 'snap', arg: 'left' },
    { id: 's6', keys: 'Ctrl+Alt+Right', action: 'snap', arg: 'right' },
    { id: 's7', keys: 'Ctrl+Alt+Up', action: 'snap', arg: 'max' },
    { id: 's8', keys: 'Ctrl+Alt+Down', action: 'snap', arg: 'center' },
    { id: 's9', keys: 'Ctrl+Alt+W', action: 'wallpaper-next', arg: '' },
    { id: 's10', keys: 'Ctrl+Alt+D', action: 'dark', arg: '' }
  ],
  general: { autostart: false, taskbar: 'hide', hud: true, winTap: 'none', nightStrength: 50 }
};

const isObj = (v) => v && typeof v === 'object' && !Array.isArray(v);
const clone = (v) => JSON.parse(JSON.stringify(v));

/** Complète `v` avec les valeurs par défaut et écarte les clés inconnues ou du mauvais type. */
function merge(def, v) {
  if (!isObj(def)) return v === undefined ? clone(def) : v;
  const out = {};
  for (const k of Object.keys(def)) {
    const x = isObj(v) ? v[k] : undefined;
    if (isObj(def[k])) out[k] = merge(def[k], x);
    else if (x === undefined || (def[k] !== null && x !== null && (typeof x !== typeof def[k] || Array.isArray(x) !== Array.isArray(def[k])))) out[k] = clone(def[k]);
    else out[k] = clone(x);
  }
  return out;
}
/** Applique une modification partielle : les objets fusionnent, les listes sont remplacées. */
function patch(cur, p) {
  const out = { ...cur };
  for (const k of Object.keys(p)) {
    if (k === '__proto__' || k === 'constructor') continue;
    out[k] = isObj(p[k]) && isObj(cur[k]) ? patch(cur[k], p[k]) : p[k];
  }
  return out;
}

class Config {
  constructor(file) {
    this.file = file;
    let raw = {};
    try { raw = JSON.parse(fs.readFileSync(file, 'utf8')); }
    catch (e) { if (e.code !== 'ENOENT') { try { fs.copyFileSync(file, file + '.abime'); } catch { /* rien */ } } }
    this.data = merge(DEFAULTS, raw);
  }
  set(p) { this.data = merge(DEFAULTS, patch(this.data, p)); this.saveSoon(); return this.data; }
  replace(d) { this.data = merge(DEFAULTS, d); this.saveSoon(); return this.data; }
  saveSoon() { clearTimeout(this.t); this.t = setTimeout(() => this.save(), 250); }
  save() {
    clearTimeout(this.t);
    fs.mkdirSync(path.dirname(this.file), { recursive: true });
    const tmp = this.file + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify(this.data, null, 2));
    fs.renameSync(tmp, this.file);
  }
}
module.exports = { Config, DEFAULTS, merge, patch, clone };
