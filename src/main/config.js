'use strict';
const fs = require('fs');
const path = require('path');

const DEFAULTS = {
  v: 5,
  enabled: false,
  welcomed: false,
  tour: 0,
  wallpaper: {
    on: true, kind: 'shader', id: 'onde', palette: null, file: '',
    fps: 30, quality: 1, speed: 1, pauseBattery: true, rotate: 0, rotateCat: ''
  },
  dock: {
    on: true, layout: 'classic', position: 'bottom', size: 50, magnify: true, magnification: 1.45, gap: 6, spacing: 6,
    icons: 'glass', hide: 'smart', labels: true, showApps: true, showRunning: true, showTrash: true, showFolders: true, preview: true, pins: null
  },
  bar: { on: true, link: true, hide: 'smart', height: 28, style: 'clear', menus: true, seconds: false, date: true, h24: true, battery: true, media: true, shiftIcons: true },
  glass: { tone: 'blue', tint: 0.34, blur: 0.42, refraction: 0.5, aberration: 0.1, rim: 0.4, radius: 24, shadow: 0.45, accent: '#2f8dff', live: true },
  start: { style: 'panel', pins: null, recents: true },
  capsule: { on: true, idle: true, media: true, volume: true, battery: true, bluetooth: true, network: true, downloads: true, notes: true },
  widgets: { on: true, style: 'glass', avoid: true },
  tray: { pins: [], direct: false },
  veille: { on: true, delay: 5, lock: false, media: true, weather: true, lockImage: false },
  apps: { hidden: [], shown: [] },
  windows: { fit: true, layouts: true, assist: true, lights: false, genie: true, gap: 10, speed: 1 },
  search: { files: true, web: true, calc: true, commands: true, engine: 'google' },
  control: { modules: ['wifi', 'media', 'bluetooth', 'focus', 'battery', 'airplane', 'dark', 'night', 'capture', 'record', 'project', 'taskview', 'notifications', 'lock', 'wallpaper', 'display', 'sound'] },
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
    { id: 's10', keys: 'Ctrl+Alt+D', action: 'dark', arg: '' },
    { id: 's11', keys: 'Ctrl+Alt+F', action: 'layouts', arg: '' },
    { id: 's12', keys: 'Ctrl+Alt+N', action: 'notifications', arg: '' },
    { id: 's13', keys: 'Ctrl+Alt+V', action: 'veille', arg: '' }
  ],
  general: { autostart: false, updates: 'auto', taskbar: 'hide', hud: true, winTap: 'start', winX: true, deskMenu: true, nightStrength: 50 }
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
/** Réglages d'une version précédente : on garde les choix faits, on corrige ce qui a changé de sens. */
function upgrade(raw) {
  if (!isObj(raw) || !Object.keys(raw).length || raw.v >= 5) return raw;
  if (raw.v === 4) return toV5(clone(raw));
  if (raw.v === 3) return toV4(clone(raw));
  const o = raw.v >= 2 ? clone(raw) : toV2(raw), g = isObj(o.glass) ? o.glass : null;
  // Nouveau verre bleuté : proposé à ceux qui n'avaient pas réglé le leur
  const old = { tone: 'dark', tint: 0.3, blur: 0.25, refraction: 0.6, aberration: 0.35, rim: 0.6 };
  if (g && Object.keys(old).every((k) => g[k] === undefined || g[k] === old[k])) { const acc = g.accent; o.glass = { ...DEFAULTS.glass, ...(acc && acc !== '#ff5d8f' ? { accent: acc } : {}) }; }
  if (isObj(o.dock) && o.dock.icons === 'color') o.dock.icons = 'glass';
  if (isObj(o.control)) o.control.modules = clone(DEFAULTS.control.modules);
  return toV4(o);
}
/** 1.3 : la touche Windows ouvre le menu de Nacre, deux raccourcis de plus s'ils sont libres. */
function toV4(o) {
  if (isObj(o.general) && o.general.winTap === 'none') o.general.winTap = 'start';
  if (Array.isArray(o.shortcuts)) for (const s of DEFAULTS.shortcuts.slice(10, 12)) if (!o.shortcuts.some((x) => x && (x.keys === s.keys || x.action === s.action || x.id === s.id))) o.shortcuts.push(clone(s));
  return toV5(o);
}
/** 1.4 : raccourci de l'écran de veille, s'il est libre. */
function toV5(o) {
  const s = DEFAULTS.shortcuts.at(-1); if (Array.isArray(o.shortcuts) && !o.shortcuts.some((x) => x && (x.keys === s.keys || x.action === s.action || x.id === s.id))) o.shortcuts.push(clone(s));
  o.v = 5; return o;
}
function toV2(raw) {
  const o = clone(raw), d = isObj(o.dock) ? o.dock : null, b = isObj(o.bar) ? o.bar : null, w = isObj(o.wallpaper) ? o.wallpaper : null;
  if (d) { d.hide = d.autohide === true ? 'always' : 'smart'; if (d.icons === 'glass') d.icons = 'color'; if (d.gap === 8) d.gap = 6; }
  if (b && b.height === 30) b.height = 28;
  if (w && w.quality === 0.75) w.quality = 1;
  o.v = 2; return o;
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
    this.data = merge(DEFAULTS, upgrade(raw));
  }
  set(p) { this.data = merge(DEFAULTS, patch(this.data, p)); this.saveSoon(); return this.data; }
  replace(d) { this.data = merge(DEFAULTS, upgrade(d)); this.saveSoon(); return this.data; }
  saveSoon() { clearTimeout(this.t); this.t = setTimeout(() => this.save(), 250); }
  save() {
    clearTimeout(this.t);
    fs.mkdirSync(path.dirname(this.file), { recursive: true });
    const tmp = this.file + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify(this.data, null, 2));
    fs.renameSync(tmp, this.file);
  }
}
module.exports = { Config, DEFAULTS, merge, patch, clone, upgrade };
