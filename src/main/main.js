'use strict';
const { app, BrowserWindow, ipcMain, globalShortcut, screen, shell, dialog, Tray, Menu, nativeImage, nativeTheme, powerMonitor } = require('electron');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const { spawn, execFile } = require('child_process');
const { pathToFileURL } = require('url');
const { Config, DEFAULTS, clone } = require('./config');
const { Native } = require('./native');
const { ACTIONS, ZONES, WINDOWS_PAGES } = require('./actions');
const { score, calc, ENGINES, isUrl } = require('./search');
const WALLS = require('../ui/lib/walls.json');

const WIN = process.platform === 'win32';
app.commandLine.appendSwitch('disable-features', 'CalculateNativeWinOcclusion');
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');
if (!app.requestSingleInstanceLock()) { app.exit(0); }

let cfg, native, tray, quitting = false;
const W = {};            // barre, dock, overlay, hud, fx, lights, settings
let walls = [];          // une fenêtre de fond par écran
let apps = [], wins = [], fg = null, trash = { count: 0 };
let status = {}, batterySaver = false, dockRects = {}, dockShown = true, peek = false;
const shots = new Map(); // dernières images des fenêtres réduites
const clock = { base: 40, at: Date.now(), speed: 1 };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const c = () => cfg.data;
const logFile = () => path.join(app.getPath('userData'), 'nacre.log');
function log(...a) {
  const l = new Date().toISOString() + ' ' + a.join(' ') + '\n';
  try { if (fs.existsSync(logFile()) && fs.statSync(logFile()).size > 5e5) fs.renameSync(logFile(), logFile() + '.old'); fs.appendFileSync(logFile(), l); } catch { /* disque plein ou protégé */ }
}
process.on('unhandledRejection', (e) => log('promesse', e && e.stack));
process.on('uncaughtException', (e) => log('erreur', e && e.stack));

// ───────────────────────── Géométrie ─────────────────────────
const disp = () => screen.getPrimaryDisplay();
const toPx = (r) => (WIN ? screen.dipToScreenRect(null, round(r)) : round(r));
const toDip = (r) => (WIN ? screen.screenToDipRect(null, round(r)) : round(r));
const round = (r) => ({ x: Math.round(r.x), y: Math.round(r.y), width: Math.round(r.width ?? r.w), height: Math.round(r.height ?? r.h) });
const DOCK_PAD = 9;
const dockThick = () => c().dock.size + DOCK_PAD * 2 + 4;
const barOn = () => c().enabled && c().bar.on;
const dockOn = () => c().enabled && c().dock.on;

/** Espace pris par la barre Windows quand l'utilisateur choisit de la garder. */
function taskbarInset() {
  if (c().general.taskbar === 'hide' || !WIN) return 0;
  const d = disp(), res = dockReserve();
  const total = d.bounds.y + d.bounds.height - (d.workArea.y + d.workArea.height);
  return Math.max(0, total - (c().dock.position === 'bottom' ? res : 0));
}
const dockReserve = () => (dockOn() && c().dock.reserve && !c().dock.autohide ? dockThick() + c().dock.gap * 2 : 0);

function dockBounds() {
  const b = disp().bounds, k = c().dock, extra = Math.ceil(k.size * 1.1) + 60, t = dockThick() + k.gap + extra, inset = taskbarInset();
  const top = barOn() ? c().bar.height : 0;
  if (k.position === 'left') return { x: b.x, y: b.y + top, width: t + 140, height: b.height - top - inset };
  if (k.position === 'right') return { x: b.x + b.width - t - 140, y: b.y + top, width: t + 140, height: b.height - top - inset };
  return { x: b.x, y: b.y + b.height - t - inset, width: b.width, height: t };
}

// ───────────────────────── Fenêtres ─────────────────────────
function make(name, page, o = {}) {
  const w = new BrowserWindow({
    show: false, frame: false, transparent: true, backgroundColor: '#00000000', hasShadow: false, resizable: false, minimizable: false, maximizable: false,
    skipTaskbar: true, type: WIN ? 'toolbar' : undefined, roundedCorners: false, thickFrame: false, ...o,
    webPreferences: { preload: path.join(__dirname, '../preload.js'), backgroundThrottling: false, contextIsolation: true, sandbox: true, spellcheck: false }
  });
  w.loadFile(path.join(__dirname, '../ui/pages', page), { query: { w: name } });
  w.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  w.webContents.on('will-navigate', (e) => e.preventDefault());
  w.webContents.on('render-process-gone', (_e, d) => { log('page', name, d.reason); if (!quitting && !w.isDestroyed()) setTimeout(() => !w.isDestroyed() && w.reload(), 800); });
  w.on('closed', () => { if (W[name] === w) delete W[name]; ignoreOwn(); });
  w.on('page-title-updated', (e) => e.preventDefault());
  return w;
}
const alive = (w) => w && !w.isDestroyed();
const hwnd = (w) => { const b = w.getNativeWindowHandle(); return b.length >= 8 ? Number(b.readBigUInt64LE()) : b.readUInt32LE(); };
const send = (w, ch, d) => { if (alive(w)) w.webContents.send(ch, d); };
const all = () => [...Object.values(W), ...walls].filter(alive);
const broadcast = (ch, d) => all().forEach((w) => send(w, ch, d));
let ignT;
function ignoreOwn() {
  clearTimeout(ignT);
  ignT = setTimeout(() => { if (!quitting) native.try('ignore', { hwnds: all().filter((w) => w !== W.settings).map(hwnd) }); }, 60);
}
function destroy(name) { if (alive(W[name])) W[name].destroy(); delete W[name]; }
const top = (w) => w.setAlwaysOnTop(true, 'screen-saver');

/** Ce dont chaque page a besoin pour dessiner le même fond, à la même seconde, à la bonne place. */
function scene(w) {
  const d = w && w.nacreDisplay ? w.nacreDisplay : disp();
  const b = alive(w) ? w.getBounds() : d.bounds;
  return {
    config: c(), clock, off: { x: b.x - d.bounds.x, y: b.y - d.bounds.y }, size: { w: b.width, h: b.height }, screen: { w: d.bounds.width, h: d.bounds.height },
    eco: batterySaver && c().wallpaper.pauseBattery, hidden: !!(fg && fg.fullscreen), covered: !!(fg && fg.max),
    fileUrl: c().wallpaper.file ? pathToFileURL(c().wallpaper.file).href : '', dark: nativeTheme.shouldUseDarkColors
  };
}
const pushScene = () => all().forEach((w) => send(w, 'scene', scene(w)));

function layout() {
  const b = disp().bounds, cf = c();
  if (alive(W.bar)) W.bar.setBounds({ x: b.x, y: b.y, width: b.width, height: cf.bar.height + 8 });
  if (alive(W.dock)) W.dock.setBounds(round(dockBounds()));
  if (alive(W.overlay)) W.overlay.setBounds(b);
  if (alive(W.fx)) W.fx.setBounds(b);
  if (alive(W.hud)) W.hud.setBounds({ x: b.x + Math.round(b.width / 2) - 170, y: b.y + (barOn() ? cf.bar.height : 0) + 10, width: 340, height: 90 });
  pushScene();
}

function showInactive(w) { if (alive(w) && !w.isVisible()) w.showInactive(); }

async function apply() {
  const cf = c(), on = cf.enabled;
  registerShortcuts();
  if (!on) {
    for (const n of ['bar', 'dock', 'overlay', 'hud', 'fx', 'lights']) destroy(n);
    walls.forEach((w) => alive(w) && w.destroy()); walls = [];
    await native.try('reserve', { top: 0, bottom: 0 }); await native.try('taskbar', { hide: false }); await native.try('winTap', { on: false });
    await native.try('refreshDesktop');
    broadcast('scene', scene(W.settings));
    return;
  }
  if (cf.bar.on && !alive(W.bar)) { W.bar = make('bar', 'bar.html', { focusable: false }); top(W.bar); W.bar.once('ready-to-show', () => showInactive(W.bar)); }
  if (!cf.bar.on) destroy('bar');
  if (cf.dock.on && !alive(W.dock)) {
    W.dock = make('dock', 'dock.html', { focusable: false }); top(W.dock);
    W.dock.setIgnoreMouseEvents(true, { forward: true });
    W.dock.once('ready-to-show', () => showInactive(W.dock)); dockShown = true;
  }
  if (!cf.dock.on) destroy('dock');
  if (!alive(W.overlay)) {
    W.overlay = make('overlay', 'overlay.html'); top(W.overlay);
    W.overlay.on('blur', () => { if (!process.env.NACRE_KEEP) closeOverlay(false); });
  }
  if (!alive(W.hud)) { W.hud = make('hud', 'hud.html', { focusable: false }); top(W.hud); W.hud.setIgnoreMouseEvents(true); }
  if (cf.windows.genie && !alive(W.fx)) { W.fx = make('fx', 'fx.html', { focusable: false }); top(W.fx); W.fx.setIgnoreMouseEvents(true); }
  if (!cf.windows.genie) destroy('fx');
  if (cf.windows.lights && !alive(W.lights)) { W.lights = make('lights', 'lights.html', { focusable: false, width: 140, height: 32 }); top(W.lights); }
  if (!cf.windows.lights) destroy('lights');
  layout(); ignoreOwn();
  const sf = disp().scaleFactor, res = Math.round(dockReserve() * sf), pos = cf.dock.position;
  await native.try('taskbar', { hide: cf.general.taskbar === 'hide' && !peek });
  await native.try('reserve', { top: cf.bar.on ? Math.round(cf.bar.height * sf) : 0, bottom: pos === 'bottom' ? res : 0, left: pos === 'left' ? res : 0, right: pos === 'right' ? res : 0 });
  await native.try('winTap', { on: cf.general.winTap !== 'none' });
  await syncWalls();
  pushDock(); placeLights();
}

let wallJob = Promise.resolve();
const syncWalls = () => (wallJob = wallJob.then(doWalls).catch((e) => log('fond', e.stack)));
async function doWalls(force) {
  const on = c().enabled && c().wallpaper.on, ds = screen.getAllDisplays();
  const key = ds.map((d) => [d.id, d.bounds.x, d.bounds.y, d.bounds.width, d.bounds.height, d.scaleFactor].join()).join(';');
  if (on && !force && walls.length && walls.key === key && walls.every(alive)) return;
  walls.forEach((w) => alive(w) && w.destroy()); walls = [];
  if (!on) { await native.try('refreshDesktop'); return; }
  walls.key = key;
  for (const d of ds) {
    const w = make('wall', 'wall.html', { transparent: false, backgroundColor: '#07050d', focusable: false, enableLargerThanScreen: true, ...round(d.bounds) });
    w.nacreDisplay = d; walls.push(w);
    await new Promise((r) => { w.once('ready-to-show', r); setTimeout(r, 4000); });
    if (!alive(w)) continue;
    send(w, 'scene', scene(w));
    if (WIN && !native.mock) {
      w.showInactive();
      const px = toPx(d.bounds);
      const mode = await native.try('attachWallpaper', { hwnd: hwnd(w), x: px.x, y: px.y, w: px.width, h: px.height });
      log('fond attaché :', mode);
      if (!mode || mode === 'absent') { w.hide(); await stillWallpaper(w); }
    } else w.showInactive();
  }
  ignoreOwn();
}
/** Secours : si Windows refuse la fenêtre animée, on pose une image fixe du même fond. */
async function stillWallpaper(w) {
  await sleep(600);
  const img = await w.webContents.capturePage().catch(() => null); if (!img || img.isEmpty()) return;
  const f = path.join(app.getPath('userData'), 'fond-fixe.png'); fs.writeFileSync(f, img.toPNG());
  await native.try('staticWallpaper', { path: f });
}

// ───────────────────────── Applications et dock ─────────────────────────
const iconDir = () => path.join(app.getPath('userData'), 'icones');
const iconMem = new Map();
async function icon(ref) {
  if (!ref) return null;
  if (iconMem.has(ref)) return iconMem.get(ref);
  const f = path.join(iconDir(), crypto.createHash('sha1').update(ref).digest('hex') + '.png');
  const p = (async () => {
    if (!fs.existsSync(f)) {
      const b64 = await native.try('icon', { path: ref, size: 128 }); if (!b64) return null;
      fs.mkdirSync(iconDir(), { recursive: true }); fs.writeFileSync(f, Buffer.from(b64, 'base64'));
    }
    return pathToFileURL(f).href;
  })();
  iconMem.set(ref, p);
  p.then((r) => { if (!r) setTimeout(() => iconMem.delete(ref), 60000); });
  return p;
}
const base = (p) => (p || '').split(/[\\/]/).pop().replace(/\.exe$/i, '');
const EXPLORER = 'Microsoft.Windows.Explorer';
const isExplorer = (a) => a.id === EXPLORER || /\\explorer\.exe$/i.test(a.target || '');
const appRef = (a) => (a.exe && !a.id ? a.exe : 'shell:AppsFolder\\' + a.id);

async function loadApps() {
  const l = await native.try('apps', {}, 60000, []);
  if (!l || !l.length) return;
  const junk = /désinstall|uninstall|readme|lisez-moi|release notes|website|site web|\bhelp\b|documentation/i;
  const seen = new Set();
  apps = l.filter((a) => a.name && a.id && !junk.test(a.name) && !/^https?:/i.test(a.id) && !/\.(url|chm|txt|html?|pdf)$/i.test(a.target || a.id) && !seen.has(a.name + a.id) && seen.add(a.name + a.id))
    .sort((a, b) => a.name.localeCompare(b.name, 'fr'));
  if (!c().dock.pins) {
    const want = [/^(explorateur de fichiers|file explorer)$/i, /^(google chrome|firefox|microsoft edge|brave|opera)/i, /^discord/i, /^spotify/i, /^steam$/i, /^visual studio code/i, /^obs studio/i, /^whatsapp/i, /^(photos)$/i, /^(word)$/i, /^(calculatrice|calculator)$/i];
    const pins = []; for (const r of want) { const a = apps.find((x) => r.test(x.name) || (r === want[0] && isExplorer(x))); if (a && pins.length < 9) pins.push({ id: a.id, name: a.name, target: a.target }); }
    cfg.set({ dock: { pins } }); broadcast('config', c());
  }
  broadcast('apps', apps.length); pushDock();
}
const appById = (id) => apps.find((a) => a.id === id);
function matches(a, w) {
  if (a.id && w.aumid && a.id.toLowerCase() === w.aumid.toLowerCase()) return true;
  const t = (a.target || a.exe || '').toLowerCase();
  if (t && t === (w.exe || '').toLowerCase()) return true;
  return isExplorer(a) && /\\explorer\.exe$/i.test(w.exe || '');
}
async function dockModel() {
  const k = c().dock, items = [], used = new Set();
  for (const p of k.pins || []) {
    const a = { ...p, ...(appById(p.id) || {}) };
    const ws = wins.filter((w) => !used.has(w.hwnd) && matches(a, w)); ws.forEach((w) => used.add(w.hwnd));
    items.push({ key: p.id || p.exe, name: a.name, id: a.id, exe: a.exe, target: a.target, pinned: true, windows: ws, glyph: isExplorer(a) ? 'folder' : null, icon: isExplorer(a) ? null : await icon(appRef(a)) });
  }
  if (k.showRunning) {
    const g = new Map();
    for (const w of wins) {
      if (used.has(w.hwnd)) continue;
      const a = apps.find((x) => matches(x, w)), key = a ? a.id : w.aumid || w.exe || String(w.hwnd);
      if (!g.has(key)) g.set(key, { key, name: a ? a.name : base(w.exe) || w.title, id: a && a.id, exe: a ? undefined : w.exe, target: a ? a.target : w.exe, pinned: false, windows: [], a });
      g.get(key).windows.push(w);
    }
    for (const it of g.values()) { it.glyph = isExplorer(it) ? 'folder' : null; it.icon = it.glyph ? null : await icon(it.a ? appRef(it.a) : it.exe); delete it.a; items.push(it); }
  }
  const act = fg && fg.app ? fg.hwnd : 0;
  return { items: items.map((i) => ({ ...i, running: i.windows.length > 0, active: i.windows.some((w) => w.hwnd === act) })), trash };
}
let dockBusy = false, dockAgain = false, lastModel = '', model = { items: [] };
async function pushDock(force) {
  if (dockBusy) { dockAgain = true; return; }
  dockBusy = true;
  try { model = await dockModel(); const s = JSON.stringify(model); if (force || s !== lastModel) { lastModel = s; send(W.dock, 'dock', model); } }
  finally { dockBusy = false; if (dockAgain) { dockAgain = false; pushDock(); } }
}
function launch(a) {
  if (!a) return;
  countUse('app:' + (a.id || a.exe));
  if (native.mock) { log('lance', a.name); return; }
  if (isExplorer(a)) return void spawn('explorer.exe', [], { detached: true, stdio: 'ignore' }).unref();
  if (a.exe && !a.id) return void shell.openPath(a.exe);
  spawn('explorer.exe', ['shell:AppsFolder\\' + a.id], { detached: true, stdio: 'ignore' }).unref();
}
async function clickItem(key, modifiers) {
  const it = model.items.find((i) => i.key === key); if (!it) return;
  const ws = it.windows;
  if (!ws.length || (modifiers && modifiers.newWindow)) return launch(it);
  const act = ws.findIndex((w) => fg && w.hwnd === fg.hwnd);
  if (act >= 0 && !ws[act].min) {
    if (ws.length > 1) { const s = [...ws].sort((a, b) => a.hwnd - b.hwnd); return activate(s[(s.findIndex((w) => w.hwnd === fg.hwnd) + 1) % s.length]); }
    return minimize(ws[act].hwnd);
  }
  activate(ws.find((w) => !w.min) || ws[0]);
}
const activate = (w) => (w.min ? restore(w.hwnd) : native.try('activate', { hwnd: w.hwnd }));

// ── Animation « génie » ──
let fxBusy = false;
function dockTarget(h) {
  const it = model.items.find((i) => i.windows.some((w) => w.hwnd === h)), r = it && dockRects[it.key], b = disp().bounds;
  if (r && alive(W.dock) && dockShown) { const d = W.dock.getBounds(); return { x: d.x - b.x + r.x, y: d.y - b.y + r.y, w: r.w, h: r.h }; }
  return { x: b.width / 2 - 20, y: b.height - 10, w: 40, h: 10 };
}
const fxWait = {};
const fxOnce = (ev, ms) => new Promise((r) => { const t = setTimeout(() => { delete fxWait[ev]; r(false); }, ms); fxWait[ev] = () => { clearTimeout(t); delete fxWait[ev]; r(true); }; });
const canFx = () => c().enabled && c().windows.genie && alive(W.fx) && !fxBusy;
async function minimize(h) {
  if (!canFx()) return native.try('minimize', { hwnd: h });
  fxBusy = true;
  try {
    const s = await native.try('capwin', { hwnd: h, max: 1400 }, 700);
    if (!s) return await native.try('minimize', { hwnd: h });
    const from = local(toDip(s.rect)); shots.set(h, { img: s.img, from }); if (shots.size > 12) shots.delete(shots.keys().next().value);
    const ready = fxOnce('ready', 500);
    send(W.fx, 'fx', { img: s.img, from, to: dockTarget(h), dir: 1, side: c().dock.position, speed: c().windows.speed });
    W.fx.showInactive(); await ready;
    await native.try('minimize', { hwnd: h, quiet: true });
    const done = fxOnce('done', 1800); send(W.fx, 'fx-go'); await done;
  } finally { if (alive(W.fx)) W.fx.hide(); fxBusy = false; }
}
async function restore(h) {
  const s = shots.get(h);
  if (!canFx() || !s) return native.try('restore', { hwnd: h });
  fxBusy = true;
  try {
    const ready = fxOnce('ready', 500);
    send(W.fx, 'fx', { ...s, to: dockTarget(h), dir: -1, side: c().dock.position, speed: c().windows.speed });
    W.fx.showInactive(); await ready;
    const done = fxOnce('done', 1800); send(W.fx, 'fx-go'); await done;
    await native.try('restore', { hwnd: h, quiet: true }); await sleep(70);
  } finally { if (alive(W.fx)) W.fx.hide(); fxBusy = false; shots.delete(h); }
}
const local = (r) => { const b = disp().bounds; return { x: r.x - b.x, y: r.y - b.y, w: r.width, h: r.height }; };

// ── Pastilles de couleur sur la fenêtre active ──
function placeLights() {
  if (!alive(W.lights)) return;
  if (!fg || !fg.app || !fg.caption || fg.fullscreen || fg.min) return W.lights.hide();
  const r = toDip(fg.caption);
  W.lights.setBounds(r); send(W.lights, 'lights', { color: fg.captionColor, max: fg.canMax, min: fg.canMin });
  W.lights.showInactive(); W.lights.moveTop();
}

// ── Affichage automatique du dock, plein écran ──
let pollT;
function pollPointer() {
  clearTimeout(pollT); if (quitting) return;
  const k = c().dock; let next = 250;
  if (dockOn() && alive(W.dock)) {
    const full = fg && fg.fullscreen; let want = !full;
    if (k.autohide && !full) {
      next = 60;
      const p = screen.getCursorScreenPoint(), b = disp().bounds, reach = dockShown ? dockThick() + k.gap * 2 + 12 : 2;
      const d = k.position === 'left' ? p.x - b.x : k.position === 'right' ? b.x + b.width - 1 - p.x : b.y + b.height - 1 - p.y;
      const over = p.x >= b.x && p.x < b.x + b.width && p.y >= b.y && p.y < b.y + b.height;
      want = (over && d <= reach) || !!(fg && fg.desktop);
    }
    if (want !== dockShown) { dockShown = want; send(W.dock, 'shown', want); }
  }
  pollT = setTimeout(pollPointer, next);
}

// ───────────────────────── Overlay : recherche, contrôle, applications, menus ─────────────────────────
let overlay = null, overlayAt = 0;
async function openOverlay(view, data = {}) {
  if (!alive(W.overlay)) return;
  if (overlay === view && !data.force) return closeOverlay(true);
  if (Date.now() - overlayAt < 180 && overlayLast === view) return; // le clic qui vient de fermer ne doit pas rouvrir
  const b = disp().bounds, was = overlay; overlay = view;
  let shot = null;
  // Le verre réfracte ce qui se trouve réellement derrière ; sur le bureau nu, on garde le fond vivant.
  if (!was && fg && !fg.desktop && wins.some((w) => !w.min)) { const px = toPx(b); shot = await native.try('capture', { x: px.x, y: px.y, w: px.width, h: px.height, div: 2 }, 350); }
  if (overlay !== view) return;
  W.overlay.setBounds(b);
  send(W.overlay, 'scene', scene(W.overlay));
  send(W.overlay, 'open', { view, data, shot, was: !!was, top: barOn() ? c().bar.height : 0 });
  W.overlay.show(); W.overlay.moveTop(); W.overlay.focus();
  // La barre et le dock restent cliquables : on passe d'un menu à l'autre sans fermer
  for (const w of [W.bar, W.dock]) if (alive(w) && w.isVisible()) w.moveTop();
  send(W.bar, 'overlay', view);
  if (view === 'control') refreshStatus();
}
let overlayLast = null;
async function closeOverlay(refocus) {
  if (!overlay) return;
  overlayLast = overlay; overlay = null; overlayAt = Date.now();
  send(W.overlay, 'close'); send(W.bar, 'overlay', null);
  if (refocus && fg && fg.app) native.try('activate', { hwnd: fg.hwnd });
  await sleep(170);
  if (!overlay && alive(W.overlay)) W.overlay.hide();
}

async function refreshStatus() {
  const s = await native.try('status'); if (!s) return;
  status = s; broadcast('status', status);
}
async function pushMedia() { const m = await native.try('media', {}); broadcast('media', m); return m; }

let hudT;
function hud(d) {
  if (!c().general.hud || !alive(W.hud)) return;
  send(W.hud, 'scene', scene(W.hud)); send(W.hud, 'hud', d); W.hud.showInactive(); W.hud.moveTop();
  clearTimeout(hudT); hudT = setTimeout(() => { send(W.hud, 'hud', null); hudT = setTimeout(() => alive(W.hud) && W.hud.hide(), 260); }, 1500);
}

// ───────────────────────── Actions ─────────────────────────
const label = (id) => (ACTIONS.find((a) => a.id === id) || {}).label;
async function nextWallpaper() {
  const i = WALLS.findIndex((w) => w.id === c().wallpaper.id), w = WALLS[c().wallpaper.kind === 'shader' ? (i + 1) % WALLS.length : 0];
  setConfig({ wallpaper: { kind: 'shader', id: w.id, palette: null } }); hud({ icon: 'image', text: w.name });
}
async function confirmPower(text, detail) {
  const r = await dialog.showMessageBox({ type: 'question', buttons: [text, 'Annuler'], defaultId: 1, cancelId: 1, title: 'Nacre', message: text + ' l’ordinateur ?', detail });
  return r.response === 0;
}
const exec = (f, a) => { if (!native.mock) execFile(f, a, { windowsHide: true }, () => {}); };
const openUri = (u) => { if (!native.mock) return shell.openExternal(u); log('ouvre', u); };

async function act(id, arg) {
  log('action', id);
  const target = fg && fg.app ? fg.hwnd : 0;
  switch (id) {
    case 'spotlight': case 'control': case 'launchpad': case 'calendar': return openOverlay(id);
    case 'settings': closeOverlay(false); return openSettings(arg);
    case 'toggle-dock': return setConfig({ dock: { on: !c().dock.on } });
    case 'toggle-bar': return setConfig({ bar: { on: !c().bar.on } });
    case 'wallpaper-next': return nextWallpaper();
    case 'wallpaper-set': { const w = WALLS.find((x) => x.id === arg); if (w) { setConfig({ wallpaper: { kind: 'shader', id: w.id, palette: null } }); hud({ icon: 'image', text: w.name }); } return; }
    case 'taskbar-peek': return peekTaskbar();
    case 'app': return launch(appById(arg) || (arg && /\.exe$/i.test(arg) ? { exe: arg, name: base(arg) } : null));
    case 'open': if (arg) { const e = await shell.openPath(arg); if (e) hud({ icon: 'folder', text: 'Introuvable : ' + base(arg) }); } return;
    case 'url': { if (!arg) return; const u = /^[a-z][a-z0-9+.-]*:/i.test(arg) ? arg : 'https://' + arg; return openUri(u); }
    case 'run': if (arg && !native.mock) spawn(arg, { shell: true, detached: true, stdio: 'ignore', windowsHide: false }).unref(); return;
    case 'snap': return native.try('snap', { hwnd: target, zone: arg || 'left', gap: Math.round(c().windows.gap * disp().scaleFactor) });
    case 'win-min': return target && minimize(target);
    case 'win-max': return target && native.try('toggleMax', { hwnd: target });
    case 'win-close': return target && native.try('close', { hwnd: target });
    case 'win-activate': { const w = wins.find((x) => x.hwnd === arg); return w && activate(w); }
    case 'taskview': return native.try('keys', { combo: 'Win+Tab' });
    case 'desktop': return native.try('keys', { combo: 'Win+D' });
    case 'type': return native.try('type', { text: arg || '' });
    case 'keys': return native.try('keys', { combo: arg || '' });
    case 'media-toggle': case 'media-next': case 'media-prev': {
      const m = await native.try('media', { cmd: id.slice(6) });
      if (m) { broadcast('media', m); hud({ icon: id === 'media-toggle' ? (m.playing ? 'play' : 'pause') : id.slice(6), text: m.title || 'Lecture', sub: m.artist }); }
      else native.try('keys', { combo: { toggle: 'MediaPlayPause', next: 'MediaNextTrack', prev: 'MediaPreviousTrack' }[id.slice(6)] });
      return;
    }
    case 'volume-up': case 'volume-down': {
      const v = Math.max(0, Math.min(100, ((status.volume && status.volume.v) || 0) + (id === 'volume-up' ? 5 : -5)));
      status.volume = { v, mute: false }; await native.try('volume', { v }); return hud({ icon: 'volume', value: v });
    }
    case 'mute': { const on = !(status.volume && status.volume.mute); status.volume = { ...(status.volume || {}), mute: on }; await native.try('mute', { on }); return hud({ icon: on ? 'mute' : 'volume', text: on ? 'Son coupé' : 'Son rétabli' }); }
    case 'brightness-up': case 'brightness-down': {
      if (!(status.brightness >= 0)) await refreshStatus();
      if (!(status.brightness >= 0)) return hud({ icon: 'sun', text: 'Écran non réglable' });
      const v = Math.max(0, Math.min(100, status.brightness + (id === 'brightness-up' ? 10 : -10)));
      status.brightness = v; native.try('brightness', { v }); return hud({ icon: 'sun', value: v });
    }
    case 'dark': case 'night': case 'focus': {
      const on = !status[id], r = await native.try(id, { on, strength: c().general.nightStrength });
      status[id] = r === null ? !on : r; broadcast('status', status);
      const t = { dark: ['Thème sombre', 'Thème clair'], night: ['Éclairage nocturne activé', on && !r ? 'Non pris en charge par cet écran' : 'Éclairage nocturne désactivé'], focus: ['Ne pas déranger', 'Notifications rétablies'] }[id];
      if (overlay !== 'control') hud({ icon: { dark: 'dark', night: 'night', focus: 'moon' }[id], text: status[id] ? t[0] : t[1] });
      return;
    }
    case 'capture': closeOverlay(false); await sleep(200); return openUri('ms-screenclip:');
    case 'record': closeOverlay(true); await sleep(250); return native.try('keys', { combo: 'Win+Alt+R' });
    case 'project': closeOverlay(false); return exec('DisplaySwitch.exe', []);
    case 'notifications': closeOverlay(false); await sleep(120); return native.try('keys', { combo: Number((process.getSystemVersion() || '').split('.')[2]) >= 22000 ? 'Win+N' : 'Win+A' });
    case 'trash-open': return exec('explorer.exe', ['shell:RecycleBinFolder']);
    case 'trash-empty': trash = (await native.try('emptyTrash', {}, 120000)) || trash; return pushDock();
    case 'lock': return native.try('lock');
    case 'sleep': return native.try('sleep');
    case 'restart': if (await confirmPower('Redémarrer', 'Enregistre ton travail avant de continuer.')) exec('shutdown.exe', ['/r', '/t', '0']); return;
    case 'shutdown': if (await confirmPower('Éteindre', 'Enregistre ton travail avant de continuer.')) exec('shutdown.exe', ['/s', '/t', '0']); return;
    case 'quit': return app.quit();
    default: log('action inconnue', id);
  }
}
let peekT;
function peekTaskbar() {
  if (c().general.taskbar !== 'hide') return;
  peek = true; native.try('taskbar', { hide: false }); if (alive(W.dock)) W.dock.hide();
  clearTimeout(peekT); peekT = setTimeout(() => { peek = false; if (c().enabled) { native.try('taskbar', { hide: c().general.taskbar === 'hide' }); showInactive(W.dock); } }, 10000);
}

// ───────────────────────── Raccourcis clavier ─────────────────────────
let shortcutState = {}, suspended = false;
const toAccel = (k) => k.replace(/\bWin\b/, 'Super').replace(/\bCtrl\b/, 'Control');
function registerShortcuts() {
  globalShortcut.unregisterAll(); shortcutState = {};
  if (c().enabled && !suspended) {
    const seen = new Set();
    for (const s of c().shortcuts) {
      if (!s.keys) { shortcutState[s.id] = 'vide'; continue; }
      if (seen.has(s.keys)) { shortcutState[s.id] = 'double'; continue; }
      seen.add(s.keys);
      let ok = false; try { ok = globalShortcut.register(toAccel(s.keys), () => act(s.action, s.arg)); } catch (e) { log('raccourci', s.keys, e.message); }
      shortcutState[s.id] = ok ? 'ok' : 'pris';
    }
    // Sortie de secours, toujours disponible
    try { globalShortcut.register('Control+Alt+Shift+Q', () => app.quit()); } catch { /* déjà pris */ }
  }
  send(W.settings, 'shortcut-state', shortcutState);
}

// ───────────────────────── Réglages ─────────────────────────
let applyT;
/** Change la vitesse sans faire sauter l'image. */
function syncClock() { const v = c().wallpaper.speed, n = Date.now(); if (v !== clock.speed) { clock.base += ((n - clock.at) / 1000) * clock.speed; clock.at = n; clock.speed = v; } }
function setConfig(p) {
  const before = JSON.stringify([c().shortcuts, c().enabled]);
  cfg.set(p); syncClock(); onConfig(before !== JSON.stringify([c().shortcuts, c().enabled]));
}
function onConfig(now) {
  broadcast('config', c()); layout();
  if (WIN && app.isPackaged) app.setLoginItemSettings({ openAtLogin: c().general.autostart, args: ['--demarrage'] });
  clearTimeout(applyT); applyT = setTimeout(() => apply().catch((e) => log('apply', e.stack)), now ? 0 : 160);
  scheduleRotate(); refreshTray();
}
let rotT;
function scheduleRotate() { clearInterval(rotT); const m = c().wallpaper.rotate; if (c().enabled && m > 0) rotT = setInterval(nextWallpaper, m * 60000); }

function openSettings(page) {
  if (alive(W.settings)) { if (W.settings.isMinimized()) W.settings.restore(); W.settings.show(); W.settings.focus(); if (typeof page === 'string') send(W.settings, 'goto', page); return; }
  const a = disp().workArea, width = Math.min(1120, a.width - 40), height = Math.min(760, a.height - 40);
  W.settings = make('settings', 'settings.html', {
    transparent: false, backgroundColor: '#15121c', width, height, minWidth: 860, minHeight: 560, resizable: true, minimizable: true, maximizable: true, skipTaskbar: false, type: undefined,
    hasShadow: true, roundedCorners: true, thickFrame: true, title: 'Nacre', icon: path.join(__dirname, '../ui/icon.png')
  });
  W.settings.once('ready-to-show', () => { W.settings.center(); W.settings.show(); if (typeof page === 'string') send(W.settings, 'goto', page); });
}
function refreshTray() {
  if (!tray) return;
  tray.setContextMenu(Menu.buildFromTemplate([
    { label: 'Réglages de Nacre', click: () => openSettings() },
    { label: c().enabled ? 'Désactiver et revenir à Windows' : 'Activer Nacre', click: () => setConfig({ enabled: !c().enabled, welcomed: true }) },
    { type: 'separator' }, { label: 'Quitter Nacre', click: () => app.quit() }
  ]));
}

// ── Fréquence d'utilisation, pour classer les résultats ──
let uses = {};
const usesFile = () => path.join(app.getPath('userData'), 'usage.json');
function countUse(k) { uses[k] = (uses[k] || 0) + 1; try { fs.writeFileSync(usesFile(), JSON.stringify(uses)); } catch { /* sans gravité */ } }

async function search(q) {
  const s = c().search, out = []; q = q.trim(); if (!q) {
    const top = Object.entries(uses).filter(([k]) => k.startsWith('app:')).sort((a, b) => b[1] - a[1]).map(([k]) => appById(k.slice(4))).filter(Boolean).slice(0, 5);
    return Promise.all(top.map(async (a) => ({ kind: 'app', group: 'Récents', title: a.name, sub: 'Application', id: a.id, icon: isExplorer(a) ? null : await icon(appRef(a)), glyph: isExplorer(a) ? 'folder' : null })));
  }
  if (s.calc) { const v = calc(q); if (v !== null) out.push({ kind: 'calc', group: 'Calcul', title: v.toLocaleString('fr-FR', { maximumFractionDigits: 10 }), sub: q, value: String(v), glyph: 'calc', s: 200 }); }
  if (s.web && isUrl(q)) out.push({ kind: 'url', group: 'Web', title: q, sub: 'Ouvrir le site', url: q, glyph: 'globe', s: 120 });
  const ap = apps.map((a) => ({ a, s: score(q, a.name) })).filter((x) => x.s > 0).map((x) => ({ ...x, s: x.s + Math.min(25, (uses['app:' + x.a.id] || 0) * 2.5) })).sort((x, y) => y.s - x.s).slice(0, 6);
  for (const { a, s: sc } of ap) out.push({ kind: 'app', group: 'Applications', title: a.name, sub: wins.some((w) => matches(a, w)) ? 'Application · ouverte' : 'Application', id: a.id, icon: isExplorer(a) ? null : await icon(appRef(a)), glyph: isExplorer(a) ? 'folder' : null, s: sc });
  for (const w of wins) { const sc = score(q, w.title); if (sc >= 50) out.push({ kind: 'window', group: 'Fenêtres', title: w.title, sub: base(w.exe), hwnd: w.hwnd, glyph: 'window', s: sc - 15 }); }
  if (s.commands) {
    ACTIONS.filter((a) => !a.arg).map((a) => ({ a, s: score(q, a.label) })).filter((x) => x.s >= 50).sort((x, y) => y.s - x.s).slice(0, 4).forEach(({ a, s: sc }) => out.push({ kind: 'action', group: 'Actions', title: a.label, sub: a.group, action: a.id, glyph: a.icon, s: sc - 8 }));
    WINDOWS_PAGES.map(([n, p]) => ({ n, p, s: score(q, n) })).filter((x) => x.s >= 50).sort((x, y) => y.s - x.s).slice(0, 3).forEach((x) => out.push({ kind: 'uri', group: 'Paramètres Windows', title: x.n, sub: 'Paramètres Windows', url: 'ms-settings:' + x.p, glyph: 'gear', s: x.s - 12 }));
  }
  if (s.web) { const [n, u] = ENGINES[s.engine] || ENGINES.google; out.push({ kind: 'url', group: 'Web', title: `Chercher « ${q} »`, sub: n, url: u + encodeURIComponent(q), glyph: 'globe', s: 1 }); }
  return out.sort((a, b) => b.s - a.s);
}
async function files(q) {
  if (!c().search.files || q.trim().length < 2) return [];
  const l = (await native.try('files', { q: q.trim(), max: 8 }, 4000, [])) || [];
  return l.filter((f) => f.path).map((f) => ({ kind: 'file', group: 'Fichiers', title: f.name, sub: path.win32.dirname(f.path), path: f.path, glyph: f.type === 'Directory' || !path.win32.extname(f.path) ? 'folder' : 'file' }));
}

// ───────────────────────── Dialogue avec les pages ─────────────────────────
const MENU_KEYS = { undo: 'Ctrl+Z', redo: 'Ctrl+Y', cut: 'Ctrl+X', copy: 'Ctrl+C', paste: 'Ctrl+V', all: 'Ctrl+A', find: 'Ctrl+F', new: 'Ctrl+N', open: 'Ctrl+O', save: 'Ctrl+S', print: 'Ctrl+P', tab: 'Ctrl+T', closeTab: 'Ctrl+W', full: 'F11', zoomIn: 'Ctrl+Plus', zoomOut: 'Ctrl+Minus', reload: 'F5' };
const FOLDERS = { home: 'home', desktop: 'desktop', documents: 'documents', downloads: 'downloads', pictures: 'pictures', music: 'music', videos: 'videos' };
const api = {
  boot: (_a, w) => ({ scene: scene(w), actions: ACTIONS, zones: ZONES, walls: WALLS, status, fg, model, shortcutState, version: app.getVersion(), mock: native.mock, engines: Object.entries(ENGINES).map(([k, v]) => [k, v[0]]) }),
  set: (p) => { setConfig(p); return c(); },
  act: ({ id, arg }) => act(id, arg),
  'dock-click': ({ key, mod }) => clickItem(key, mod),
  'dock-rects': (r) => { dockRects = r; },
  'dock-mouse': (over) => { if (alive(W.dock)) W.dock.setIgnoreMouseEvents(!over, { forward: true }); },
  'dock-order': (keys) => { const p = c().dock.pins || []; setConfig({ dock: { pins: [...keys.map((k) => p.find((x) => (x.id || x.exe) === k)).filter(Boolean), ...p.filter((x) => !keys.includes(x.id || x.exe))] } }); },
  pin: ({ key, on }) => {
    const pins = c().dock.pins || [];
    if (!on) return void setConfig({ dock: { pins: pins.filter((p) => (p.id || p.exe) !== key) } });
    if (pins.some((p) => (p.id || p.exe) === key)) return;
    const a = appById(key) || model.items.find((i) => i.key === key); if (!a) return;
    setConfig({ dock: { pins: [...pins, a.id ? { id: a.id, name: a.name, target: a.target } : { exe: a.exe, name: a.name }] } });
  },
  menu: ({ items, x, y, up, side }, w) => { const b = w.getBounds(), d = disp().bounds; return openOverlay('menu', { items, x: x + b.x - d.x, y: y + b.y - d.y, up, side, force: true }); },
  popover: ({ view }) => openOverlay(view),
  close: (refocus) => closeOverlay(refocus !== false),
  'menu-key': async (k) => { closeOverlay(true); await sleep(230); if (MENU_KEYS[k]) native.try('keys', { combo: MENU_KEYS[k] }); },
  folder: (k) => { closeOverlay(false); if (k === 'pc') return exec('explorer.exe', ['shell:MyComputerFolder']); if (FOLDERS[k]) return shell.openPath(app.getPath(FOLDERS[k])); },
  'item-windows': async ({ key, op }) => { const it = model.items.find((i) => i.key === key); if (!it) return; if (op === 'close') it.windows.forEach((w) => native.try('close', { hwnd: w.hwnd })); if (op === 'min') for (const w of it.windows) if (!w.min) await minimize(w.hwnd); if (op === 'new') launch(it); },
  search, files,
  'open-result': async (r) => {
    await closeOverlay(r.kind === 'action');
    if (r.kind === 'app') { const a = appById(r.id), w = a && wins.find((x) => matches(a, x)); return w ? activate(w) : launch(a); }
    if (r.kind === 'window') { const w = wins.find((x) => x.hwnd === r.hwnd); return w && activate(w); }
    if (r.kind === 'file') return r.reveal ? shell.showItemInFolder(r.path) : shell.openPath(r.path);
    if (r.kind === 'url') return act('url', r.url);
    if (r.kind === 'uri') return openUri(r.url);
    if (r.kind === 'action') return act(r.action);
    if (r.kind === 'calc') { require('electron').clipboard.writeText(r.value); hud({ icon: 'calc', text: 'Résultat copié', sub: r.title }); }
  },
  apps: async () => Promise.all(apps.map(async (a) => ({ id: a.id, name: a.name, glyph: isExplorer(a) ? 'folder' : null, icon: isExplorer(a) ? null : await icon(appRef(a)) }))),
  launch: async (id) => { await closeOverlay(false); launch(appById(id)); },
  status: async () => { await refreshStatus(); return status; },
  media: async (cmd) => { const m = await native.try('media', { cmd }); if (cmd) setTimeout(pushMedia, 350); return m; },
  volume: (v) => { status.volume = { v, mute: false }; return native.try('volume', { v }); },
  brightness: (v) => { status.brightness = v; return native.try('brightness', { v }); },
  radio: async ({ kind, on }) => { const r = await native.try('radio', { kind, on }); if (r) status[kind] = r; broadcast('status', status); return r; },
  outputs: () => native.try('outputs'), 'set-output': (id) => native.try('setOutput', { id }),
  fx: (ev) => fxWait[ev] && fxWait[ev](),
  lights: (k) => { if (fg) act({ min: 'win-min', max: 'win-max', close: 'win-close' }[k]); },
  'pick-file': async (kind) => {
    const f = { wall: [{ name: 'Images et vidéos', extensions: ['jpg', 'jpeg', 'png', 'webp', 'gif', 'bmp', 'avif', 'mp4', 'webm', 'mkv', 'mov'] }], app: [{ name: 'Applications', extensions: ['exe', 'lnk', 'bat'] }] }[kind];
    const r = await dialog.showOpenDialog(W.settings, { properties: [kind === 'folder' ? 'openDirectory' : 'openFile'], filters: f }); return r.canceled ? null : r.filePaths[0];
  },
  'record-keys': (on) => { suspended = on; registerShortcuts(); },
  'test-keys': (k) => { if (!k) return false; const mine = c().shortcuts.some((s) => s.keys === k); if (mine) return true; try { const a = toAccel(k); if (globalShortcut.isRegistered(a)) return false; const ok = globalShortcut.register(a, () => {}); if (ok) globalShortcut.unregister(a); return ok; } catch { return false; } },
  'export-config': async () => { const r = await dialog.showSaveDialog(W.settings, { defaultPath: 'Mon bureau.nacre', filters: [{ name: 'Profil Nacre', extensions: ['nacre'] }] }); if (r.canceled) return false; fs.writeFileSync(r.filePath, JSON.stringify(c(), null, 2)); return true; },
  'import-config': async () => {
    const r = await dialog.showOpenDialog(W.settings, { properties: ['openFile'], filters: [{ name: 'Profil Nacre', extensions: ['nacre', 'json'] }] }); if (r.canceled) return null;
    let d; try { d = JSON.parse(fs.readFileSync(r.filePaths[0], 'utf8')); } catch { return 'invalide'; }
    if (!d || !d.dock || !d.wallpaper) return 'invalide';
    // Un profil partagé pourrait contenir des commandes : on prévient avant de les accepter.
    const risky = (Array.isArray(d.shortcuts) ? d.shortcuts : []).filter((s) => s && ['run', 'open', 'app', 'url', 'type', 'keys'].includes(s.action));
    if (risky.length) {
      const q = await dialog.showMessageBox(W.settings, { type: 'warning', buttons: ['Importer sans ces raccourcis', 'Tout importer', 'Annuler'], cancelId: 2, defaultId: 0, title: 'Nacre', message: 'Ce profil contient des raccourcis qui ouvrent des programmes ou écrivent du texte.', detail: risky.slice(0, 8).map((s) => `${s.keys} → ${label(s.action)} : ${String(s.arg).slice(0, 80)}`).join('\n') });
      if (q.response === 2) return null; if (q.response === 0) d.shortcuts = d.shortcuts.filter((s) => !risky.includes(s));
    }
    cfg.replace({ ...d, enabled: c().enabled, welcomed: true }); onConfig(true); return 'ok';
  },
  reset: async (section) => { if (section && DEFAULTS[section]) { cfg.data[section] = clone(DEFAULTS[section]); if (section === 'dock') cfg.data.dock.pins = null; } else cfg.replace({ enabled: c().enabled, welcomed: true }); cfg.saveSoon(); onConfig(true); if (!c().dock.pins) loadApps(); return c(); },
  'open-log': () => shell.openPath(logFile()),
  window: (op, w) => { if (op === 'min') w.minimize(); if (op === 'max') w.isMaximized() ? w.unmaximize() : w.maximize(); if (op === 'close') w.close(); }
};
ipcMain.handle('api', (e, name, arg) => {
  const w = BrowserWindow.fromWebContents(e.sender);
  if (!w || !Object.prototype.hasOwnProperty.call(api, name) || !e.senderFrame || !e.senderFrame.url.startsWith('file:')) return null;
  return api[name](arg, w);
});

// ───────────────────────── Démarrage ─────────────────────────
app.on('second-instance', () => openSettings());
app.on('window-all-closed', () => { /* Nacre continue de tourner en arrière-plan */ });
app.whenReady().then(async () => {
  if (WIN) app.setAppUserModelId('app.nacre.desktop');
  cfg = new Config(path.join(app.getPath('userData'), 'reglages.json'));
  clock.speed = c().wallpaper.speed;
  try { uses = JSON.parse(fs.readFileSync(usesFile(), 'utf8')); } catch { uses = {}; }
  native = new Native(process.resourcesPath);
  native.on('log', (l) => log('moteur', l));
  native.on('dead', () => dialog.showErrorBox('Nacre', 'Le moteur natif ne démarre pas. Vérifie que ton antivirus n’a pas bloqué NacreHost.exe, puis relance Nacre.'));
  native.on('windows', (l) => { wins = l || []; for (const h of shots.keys()) if (!wins.some((w) => w.hwnd === h)) shots.delete(h); pushDock(); });
  const onFg = (f) => {
    const was = fg && fg.fullscreen, cov = fg && fg.max; if (f && !(alive(W.settings) && f.hwnd === hwnd(W.settings))) fg = f; else if (f) fg = { ...f, caption: null };
    broadcast('fg', fg); if (!!was !== !!(fg && fg.fullscreen) || cov !== (fg && fg.max)) { pushScene(); if (alive(W.bar)) (fg && fg.fullscreen ? W.bar.hide() : showInactive(W.bar)); }
    pushDock(); placeLights();
  };
  native.on('foreground', onFg);
  native.on('moving', () => alive(W.lights) && W.lights.hide());
  native.on('volume', (v) => { status.volume = { v: v.v, mute: v.mute }; broadcast('status', status); });
  native.on('winTap', () => { const m = c().general.winTap; if (m !== 'none') act(m); });
  native.on('explorerRestarted', () => { wallJob = wallJob.then(() => sleep(1500)).then(() => doWalls(true)).catch(() => {}); });
  let first = true;
  native.on('ready', async () => {
    ignoreOwn();
    if (first) { first = false; loadApps(); refreshStatus(); }
    await apply().catch((e) => log('apply', e.stack));
    if (!fg) { const f = await native.try('foreground'); if (f) onFg(f); }
  });
  native.start();
  try { tray = new Tray(nativeImage.createFromPath(path.join(__dirname, '../ui/icon.png')).resize({ width: 32, height: 32 })); tray.setToolTip('Nacre'); tray.on('click', () => openSettings()); refreshTray(); } catch (e) { log('zone de notification', e.message); }
  if (!c().welcomed || !process.argv.includes('--demarrage')) openSettings();

  const relayout = () => { clearTimeout(relayout.t); relayout.t = setTimeout(() => apply().catch((e) => log(e.stack)), 500); };
  screen.on('display-added', relayout); screen.on('display-removed', relayout);
  screen.on('display-metrics-changed', (_e, _d, ch) => (ch.length === 1 && ch[0] === 'workArea' ? layout() : relayout()));
  nativeTheme.on('updated', () => { pushScene(); });
  batterySaver = powerMonitor.isOnBatteryPower();
  powerMonitor.on('on-battery', () => { batterySaver = true; pushScene(); });
  powerMonitor.on('on-ac', () => { batterySaver = false; pushScene(); });
  powerMonitor.on('resume', relayout);
  setInterval(async () => { const t = await native.try('trash'); if (t && t.count !== trash.count) { trash = t; pushDock(); } }, 15000);
  native.try('trash').then((t) => { if (t) { trash = t; pushDock(); } });
  setInterval(() => { if (overlay === 'control' || (barOn() && c().bar.media)) pushMedia(); if (overlay === 'control') refreshStatus(); }, 3000);
  setInterval(loadApps, 10 * 60000);
  pollPointer(); scheduleRotate();
  if (process.env.NACRE_TEST) require(process.env.NACRE_TEST)({ W, walls: () => walls, act, setConfig, openOverlay, closeOverlay, openSettings, native, c, minimize, restore, pushDock, state: () => ({ fg, wins, model, shortcutState, apps, overlay }) });
});
app.on('before-quit', (e) => {
  if (quitting) return; e.preventDefault(); quitting = true;
  globalShortcut.unregisterAll(); if (cfg) cfg.save();
  for (const w of all()) w.destroy();
  (native ? native.stop() : Promise.resolve()).finally(() => app.exit(0));
});
