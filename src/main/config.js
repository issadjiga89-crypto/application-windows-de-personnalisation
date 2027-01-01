'use strict';
const { read, write } = require('./coffre');

const DEFAULTS = {
  v: 6,
  enabled: false,
  welcomed: false,
  tour: 0,
  wallpaper: {
    on: true, kind: 'shader', id: 'onde', palette: null, file: '',
    fps: 30, quality: 1, speed: 1, pauseBattery: true, rotate: 0, rotateCat: ''
  },
  dock: {
    on: true, layout: 'classic', position: 'bottom', size: 50, magnify: true, magnification: 1.45, gap: 6, spacing: 6,
    icons: 'glass', hide: 'smart', labels: true, showApps: true, showRunning: true, showTrash: true, showFolders: true, preview: true, keepIcons: true, appsAt: -1, pins: null
  },
  bar: { on: true, link: true, hide: 'smart', height: 28, style: 'clear', menus: true, seconds: false, date: true, h24: true, battery: true, media: true, shiftIcons: true, left: ['logo', 'app', 'menus'], right: ['media', 'battery', 'tray', 'bluetooth', 'sound', 'network', 'spotlight', 'control', 'notifs', 'clock'] },
  glass: { tone: 'blue', tint: 0.14, blur: 0.16, refraction: 0.5, aberration: 0.1, rim: 0.4, radius: 24, shadow: 0.45, accent: '#2f8dff', live: true },
  start: { style: 'panel', pins: null, recents: true },
  capsule: { on: true, idle: true, media: true, volume: true, battery: true, bluetooth: true, network: true, downloads: true, notes: true },
  widgets: { on: true, style: 'glass', avoid: true },
  tray: { pins: [], direct: false },
  veille: { on: true, delay: 5, lock: false, media: true, weather: true, lockImage: false },
  apps: { hidden: [], shown: [] },
  windows: { fit: true, layouts: true, assist: true, lights: false, round: false, genie: true, gap: 10, speed: 1 },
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
  general: { autostart: false, updates: 'auto', taskbar: 'hide', hud: true, noteHistory: true, winTap: 'start', winX: true, deskMenu: true, nightStrength: 50 }
};

const isObj = (v) => v && typeof v === 'object' && !Array.isArray(v);
const clone = (v) => JSON.parse(JSON.stringify(v));

/** Bornes des nombres et valeurs admises des choix : un fichier retouché ou un profil reçu ne peut pas rendre Nacre inutilisable. */
const LIMITS = {
  wallpaper: { kind: ['shader', 'file'], fps: [5, 60], quality: [0.25, 1], speed: [0, 4], rotate: [0, 1440] },
  dock: { layout: ['classic', 'compact', 'islands', 'full'], position: ['bottom', 'left', 'right'], size: [28, 90], magnification: [1, 2.5], gap: [0, 40], spacing: [0, 30], icons: ['glass', 'color', 'mono'], hide: ['smart', 'never', 'always'] },
  bar: { hide: ['smart', 'never', 'always'], height: [22, 44], style: ['clear', 'glass'] },
  glass: { tint: [0, 1], blur: [0, 1], refraction: [0, 1], aberration: [0, 1], rim: [0, 1], radius: [0, 60], shadow: [0, 1] },
  start: { style: ['panel', 'full'] }, widgets: { style: ['glass', 'tint', 'dark', 'light'] }, veille: { delay: [1, 600] }, windows: { gap: [0, 60], speed: [0.25, 4] },
  general: { updates: ['auto', 'ask', 'off'], taskbar: ['hide', 'keep'], nightStrength: [0, 100] }
};
const HEX = /^#[0-9a-f]{6}$/i, text = (x) => typeof x === 'string', texts = (l) => Array.isArray(l) && l.every(text);
/** Listes : seuls les éléments bien formés sont gardés. */
const BARRE = ['logo', 'app', 'menus', 'media', 'battery', 'tray', 'bluetooth', 'sound', 'network', 'spotlight', 'control', 'notifs', 'clock', 'meteo', 'memoire'], barre = (v) => [...new Set(v.filter((x) => BARRE.includes(x)))];
const LISTS = {
  'bar.left': barre, 'bar.right': barre,
  'wallpaper.palette': (v) => (Array.isArray(v) && v.length === 5 && v.every((x) => HEX.test(x)) ? v : null),
  'dock.pins': (v) => (Array.isArray(v) ? v.filter((p) => isObj(p) && (text(p.id) || text(p.exe))).slice(0, 60) : null),
  'start.pins': (v) => (texts(v) ? v : null), 'tray.pins': (v) => v.filter(text), 'apps.hidden': (v) => v.filter(text), 'apps.shown': (v) => v.filter(text), 'control.modules': (v) => [...new Set(v.filter(text))],
  shortcuts: (v) => v.filter((s) => isObj(s) && text(s.id) && text(s.action)).map((s) => ({ ...s, keys: text(s.keys) ? s.keys : '', arg: s.arg === undefined || s.arg === null ? '' : String(s.arg) })).slice(0, 80),
  'glass.accent': (v) => (HEX.test(v) ? v : DEFAULTS.glass.accent)
};
/** Complète `v` avec les valeurs par défaut et écarte les clés inconnues, du mauvais type ou hors limites. */
function merge(def, v, at = '') {
  if (!isObj(def)) return v === undefined ? clone(def) : v;
  const out = {}, lim = LIMITS[at.slice(0, -1)] || {};
  for (const k of Object.keys(def)) {
    const x = isObj(v) ? v[k] : undefined, d = def[k], fix = LISTS[at + k], l = lim[k];
    if (isObj(d)) { out[k] = merge(d, x, at + k + '.'); continue; }
    if (x === undefined || (d !== null && (x === null || typeof x !== typeof d || Array.isArray(x) !== Array.isArray(d))) || (typeof x === 'number' && !Number.isFinite(x))) out[k] = clone(d);
    else out[k] = clone(x);
    if (l) out[k] = typeof d === 'number' ? Math.max(l[0], Math.min(l[1], out[k])) : l.includes(out[k]) ? out[k] : d;
    if (fix) out[k] = fix(out[k]);
  }
  return out;
}
/** Réglages d'une version précédente : on garde les choix faits, on corrige ce qui a changé de sens. */
function upgrade(raw) {
  if (!isObj(raw) || !Object.keys(raw).length || raw.v >= 6) return raw;
  if (raw.v === 5) return toV6(clone(raw));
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
  return toV6(o);
}
/** 1.10.2 : verre plus transparent, pour ceux qui n'avaient pas réglé le leur. */
function toV6(o) {
  if (isObj(o.glass) && o.glass.tint === 0.34 && o.glass.blur === 0.42) { o.glass.tint = DEFAULTS.glass.tint; o.glass.blur = DEFAULTS.glass.blur; }
  o.v = 6; return o;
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
  constructor(file, log = () => {}) {
    this.file = file; this.log = log; this.misses = 0;
    this.data = merge(DEFAULTS, upgrade(read(file, isObj, log) || {}));
  }
  set(p) { this.data = merge(DEFAULTS, patch(this.data, p)); this.saveSoon(); return this.data; }
  replace(d) { this.data = merge(DEFAULTS, upgrade(d)); this.saveSoon(); return this.data; }
  saveSoon() { clearTimeout(this.t); this.t = setTimeout(() => this.save(), 250); }
  /** Un échec n'interrompt jamais Nacre : on réessaie un peu plus tard. */
  save() {
    clearTimeout(this.t); if (write(this.file, this.data, 2)) { this.misses = 0; return true; }
    if (++this.misses === 1) this.log('réglages : écriture impossible pour le moment'); if (this.misses < 20) this.t = setTimeout(() => this.save(), 3000 * this.misses); return false;
  }
}
module.exports = { Config, DEFAULTS, merge, patch, clone, upgrade };
