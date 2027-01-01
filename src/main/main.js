'use strict';
const { app, BrowserWindow, ipcMain, globalShortcut, screen, shell, dialog, Tray, Menu, nativeImage, nativeTheme, powerMonitor } = require('electron');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const os = require('os');
const { spawn, execFile } = require('child_process');
const { pathToFileURL } = require('url');
const { Config, DEFAULTS, clone } = require('./config');
const { Native } = require('./native');
const coffre = require('./coffre');
const { Reseau } = require('./reseau');
const { Souris } = require('./souris');
const { Updater } = require('./updater');
const { ACTIONS, ZONES, WINDOWS_PAGES } = require('./actions');
const { score, calc, ENGINES, isUrl } = require('./search');
const filter = require('./filter');
const { Worker } = require('worker_threads');
const { Feeds, Timer, freeSpot, clearSpot } = require('./feeds');
const WALLS = require('../ui/lib/walls.json');
const LAYOUTS = require('../ui/lib/layouts.json');
const PHOTOS = require('../ui/photos/photos.json');
const { Library } = require('./library');
const traylib = require('./tray');
const notif = require('./historique'), icones = require('./icones');

const WIN = process.platform === 'win32';
app.commandLine.appendSwitch('disable-features', 'CalculateNativeWinOcclusion');
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');
// Après un redémarrage du pilote graphique (mise en veille, mise à jour), le verre doit pouvoir revenir
app.commandLine.appendSwitch('disable-domain-blocking-for-3d-apis');
if (!app.requestSingleInstanceLock()) { app.exit(0); }

// Module privé Nacre Pro : absent du dépôt public, Nacre fonctionne entièrement sans lui
let PRO = null, pro = null; try { PRO = require('../pro/index'); WALLS.push(...PRO.WALLS); ACTIONS.push(...(PRO.ACTIONS || [])); } catch (e) { if (e.code !== 'MODULE_NOT_FOUND') console.error('pro', e.message); }
const openWall = (w) => !w.pro || !!(pro && pro.ok);
let cfg, native, tray, quitting = false;
const W = {};            // barre, dock, overlay, hud, fx, settings
let walls = [];          // une fenêtre de fond par écran
let apps = [], wins = [], fg = null, trash = { count: 0 };
let status = {}, batterySaver = false, dockRects = {}, peek = false;
const shown = { bar: true, dock: true }, cover = { bar: false, dock: false };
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
/** Mesures du dock selon sa présentation : s = icône, t = épaisseur, gap = distance au bord. */
const layoutOf = (k) => (k.position === 'bottom' || k.layout !== 'full' ? k.layout : 'classic');
function dockDims() {
  const k = c().dock, l = layoutOf(k);
  if (l === 'compact') { const s = Math.round(k.size * 0.74); return { layout: l, s, t: s + 14, gap: k.gap }; }
  if (l === 'full') { const s = Math.round(k.size * 0.86); return { layout: l, s, t: s + 16, gap: 0 }; }
  return { layout: l, s: k.size, t: k.size + 22, gap: k.gap };
}
const dockThick = () => dockDims().t;
const dockGap = () => dockDims().gap;
/**
 * Chaque dock a sa façon de faire. Classique : barre pleine en haut. Compact : deux pastilles flottantes.
 * Îlots et Pleine largeur : menus, état, heure et notifications passent dans le dock, sans barre en haut.
 */
function barMode() {
  const k = c().dock, l = c().bar.link && k.on ? (k.position === 'bottom' ? k.layout : k.layout === 'compact' ? 'compact' : 'classic') : 'classic';
  return !c().bar.on ? 'off' : l === 'islands' || l === 'full' ? 'dock' : l === 'compact' ? 'float' : 'full';
}
const barOn = () => c().enabled && ['full', 'float'].includes(barMode());
const barH = () => c().bar.height + (barMode() === 'float' ? 9 : 0);
const dockOn = () => c().enabled && c().dock.on;

/** Espace pris par la barre Windows quand l'utilisateur choisit de la garder. */
function taskbarInset() {
  if (c().general.taskbar === 'hide' || !WIN) return 0;
  const d = disp(), res = dockReserve();
  const total = d.bounds.y + d.bounds.height - (d.workArea.y + d.workArea.height);
  return Math.max(0, total - (c().dock.position === 'bottom' ? res : 0));
}
// Seul un dock ou une barre toujours visible prend de la place : sinon les fenêtres disposent de tout l'écran.
const dockReserve = () => (dockOn() && c().dock.hide === 'never' ? dockThick() + dockGap() * 2 : 0);
const barReserve = () => (barOn() && c().bar.hide === 'never' ? barH() : 0);
const barTop = () => (barOn() && c().bar.hide !== 'always' ? barH() : 0);

function dockBounds() {
  const b = disp().bounds, k = c().dock, extra = Math.ceil(k.size * 1.1) + 60, t = dockThick() + dockGap() + extra, inset = taskbarInset();
  const top = barTop();
  if (k.position === 'left') return { x: b.x, y: b.y + top, width: t + 140, height: b.height - top - inset };
  if (k.position === 'right') return { x: b.x + b.width - t - 140, y: b.y + top, width: t + 140, height: b.height - top - inset };
  return { x: b.x, y: b.y + b.height - t - inset, width: b.width, height: t };
}

// ───────────────────────── Fenêtres ─────────────────────────
let dockMuet = false;
function make(name, page, o = {}) {
  const w = new BrowserWindow({
    show: false, frame: false, transparent: true, backgroundColor: '#00000000', hasShadow: false, resizable: false, minimizable: false, maximizable: false,
    skipTaskbar: true, type: WIN ? 'toolbar' : undefined, roundedCorners: false, thickFrame: false, ...o,
    webPreferences: { preload: path.join(__dirname, '../preload.js'), backgroundThrottling: false, contextIsolation: true, sandbox: true, spellcheck: false }
  });
  w.loadFile(path.join(__dirname, '../ui/pages', page), { query: { w: name } });
  w.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  w.webContents.on('will-navigate', (e) => e.preventDefault());
  w.pret = false; w.garde = new Map(); w.webContents.on('did-start-loading', () => { w.pret = false; });
  // Une page qui s'arrête sur une erreur ne plante pas : elle reste vide. On la recharge ; si le dock insiste, la barre des tâches de Windows revient.
  let notes = 0, muetT; w.webContents.on('did-start-loading', () => clearTimeout(muetT)); w.webContents.on('console-message', (e) => { if (/Uncaught/.test(e.message) && notes++ < 5) log('page', name, e.message.slice(0, 200) + ` (${String(e.sourceId || '').split('/').pop()}:${e.lineNumber})`); });
  w.webContents.on('did-finish-load', () => { clearTimeout(muetT); muetT = setTimeout(() => {
    if (quitting || w.isDestroyed() || w.pret || w.webContents.isLoading() || !/^(bar|dock|capsule|widgets|overlay)$/.test(name)) return; w.muette = (w.muette || 0) + 1; log('page', name, 'muette, essai', w.muette);
    if (w.muette < 3) return w.webContents.reload(); if (name === 'dock') { dockMuet = true; w.hide(); native.try('taskbar', { hide: false }); }
  }, process.env.NACRE_MUETTE || 20000); });
  // Une page qui plante est rechargée ; si elle insiste, on espace les essais au lieu de s'acharner
  w.webContents.on('render-process-gone', (_e, d) => {
    log('page', name, d.reason); if (quitting || w.isDestroyed()) return; if (name === 'overlay') closeOverlay(false); if (name === 'settings') endRecording();
    w.falls = Date.now() - (w.fellAt || 0) > 300000 ? 1 : w.falls + 1; w.fellAt = Date.now(); setTimeout(() => !w.isDestroyed() && w.reload(), Math.min(120000, 400 * 2 ** w.falls));
  });
  // Chaque page sait si on la voit : cachée, elle ne dessine rien
  for (const [ev, v] of [['show', true], ['restore', true], ['hide', false], ['minimize', false]]) w.on(ev, () => send(w, 'vu', v));
  if (WIN) w.on('session-end', saveAll); // Windows s'éteint : tout est écrit avant
  w.on('closed', () => { if (W[name] === w) delete W[name]; ignoreOwn(); });
  w.on('page-title-updated', (e) => e.preventDefault());
  return w;
}
const alive = (w) => w && !w.isDestroyed();
const hwnd = (w) => { const b = w.getNativeWindowHandle(); return b.length >= 8 ? Number(b.readBigUInt64LE()) : b.readUInt32LE(); };
/** Une page qui se charge encore ne perd rien : le dernier message de chaque sorte l'attend. */
const send = (w, ch, d) => { if (!alive(w) || w.webContents.isCrashed()) return; if (w.pret) return void w.webContents.send(ch, d); w.garde.delete(ch); w.garde.set(ch, d); };
const all = () => [...Object.values(W), ...walls].filter(alive);
const broadcast = (ch, d) => all().forEach((w) => send(w, ch, d));
let ignT;
function ignoreOwn() {
  clearTimeout(ignT);
  ignT = setTimeout(() => { if (!quitting) native.try('ignore', { hwnds: all().filter((w) => w !== W.settings).map(hwnd) }); }, 60);
}
/** Une fenêtre est cachée avant d'être détruite : sinon Windows peut faire attendre toute l'application. */
const drop = (w) => { if (alive(w)) { w.hide(); w.destroy(); } };
function destroy(name) { drop(W[name]); delete W[name]; }
const top = (w) => w.setAlwaysOnTop(true, 'screen-saver');

/** Une photo fournie avec Nacre s'écrit « photo:identifiant » ; sinon c'est un fichier du PC. */
const wallUrl = (f) => { if (!f) return ''; const p = /^photo:([\w-]+)$/.exec(f), x = p && PHOTOS.find((y) => y.id === p[1]); return x ? pathToFileURL(path.join(__dirname, '../ui/photos', x.id + '.jpg')).href : p ? '' : pathToFileURL(f).href; };

/** Ce dont chaque page a besoin pour dessiner le même fond, à la même seconde, à la bonne place. */
function scene(w) {
  const d = w && w.nacreDisplay ? w.nacreDisplay : disp();
  const b = alive(w) ? w.getBounds() : d.bounds;
  const cf = w && w.fond ? { ...c(), wallpaper: { ...c().wallpaper, palette: null, ...w.fond } } : c();
  return {
    config: cf, dims: dockDims(), barMode: barMode(), clock, off: { x: b.x - d.bounds.x, y: b.y - d.bounds.y }, size: { w: b.width, h: b.height }, screen: { w: d.bounds.width, h: d.bounds.height },
    eco: batterySaver && c().wallpaper.pauseBattery, hidden: !!(fg && fg.fullscreen), covered: hides(d),
    fileUrl: wallUrl(cf.wallpaper.file), tone: pro ? pro.tone(c().glass.tone) : null, dark: nativeTheme.shouldUseDarkColors
  };
}
const pushScene = () => all().forEach((w) => send(w, 'scene', scene(w)));
/** Vrai si une fenêtre agrandie cache l'écran `d`, même derrière une plus petite : y animer le fond ne servirait à rien. */
function hides(d) {
  if (!fg || fg.desktop) return false; const b = d.bounds;
  const big = (w) => { if (!w.max || w.min) return false; if (!w.rect) return true; const r = toDip(w.rect); return Math.min(r.x + r.width, b.x + b.width) - Math.max(r.x, b.x) > b.width * 0.9 && Math.min(r.y + r.height, b.y + b.height) - Math.max(r.y, b.y) > b.height * 0.8; };
  return big(fg) || wins.some((w) => w.hwnd !== fg.hwnd && big(w));
}
let hidKey = '';
function syncHidden() { const k = screen.getAllDisplays().map(hides).join() + !!(fg && fg.fullscreen); if (k !== hidKey) { hidKey = k; pushScene(); } }

/**
 * Place une fenêtre et s'assure qu'elle y reste : quand la zone de travail change, Windows
 * repousse les fenêtres à l'intérieur, y compris la barre et le dock.
 */
const same = (a, b) => ['x', 'y', 'width', 'height'].every((k) => Math.abs(a[k] - b[k]) <= 1);
function place(w, r) {
  if (!alive(w)) return; w.nacreRect = r = round(r);
  for (let i = 0; i < 3; i++) { w.setBounds(r); if (same(w.getBounds(), r)) break; }
}
function holdPlaces() { for (const w of [W.bar, W.dock, W.overlay, W.hud, W.fx, W.capsule, W.widgets]) if (alive(w) && w.nacreRect && !same(w.getBounds(), w.nacreRect)) { place(w, w.nacreRect); send(w, 'scene', scene(w)); } }

function layout() {
  const b = disp().bounds;
  place(W.bar, { x: b.x, y: b.y, width: b.width, height: barH() });
  place(W.dock, dockBounds());
  place(W.overlay, b);
  place(W.fx, b);
  place(W.hud, { x: b.x + Math.round(b.width / 2) - 170, y: b.y + (barOn() ? barH() : 0) + 10, width: 340, height: 90 });
  place(W.capsule, { x: b.x + Math.round(b.width / 2) - 230, y: b.y, width: 460, height: 250 });
  place(W.widgets, b);
  pushScene(); updateCover();
}

function showInactive(w) { if (alive(w) && !w.isVisible()) w.showInactive(); }
/** La barre et le dock ne se montrent jamais par-dessus un jeu ou une vidéo en plein écran. */
const showBar = (w) => { if (!(fg && fg.fullscreen) && !(peek && w === W.dock)) showInactive(w); };

let applying = null, redo = false;
/** Une seule mise en place à la fois : activer puis désactiver très vite ne laisse rien derrière. */
function apply() {
  redo = true; if (!applying) applying = (async () => { while (redo && !quitting) { redo = false; try { await setUp(); } catch (e) { log('mise en place', e.stack); } } applying = null; })();
  return applying;
}
async function setUp() {
  const cf = c();
  registerShortcuts();
  if (!cf.enabled) {
    closeApercu(true); overlay = null; drag = null; clearInterval(dragT);
    // La barre des tâches d'abord, avant même de fermer nos fenêtres ; aucune étape n'attend la suivante si le moteur est lent
    const rendu = Promise.all([native.try('lights', { on: false }), native.try('taskbar', { hide: false }), native.try('reserve', { top: 0, bottom: 0 }), native.try('iconsTop', { top: 0 }), native.try('winTap', { on: false }), native.try('deskMenu', { on: false })]);
    for (const n of ['bar', 'dock', 'overlay', 'hud', 'fx', 'capsule', 'widgets', 'snap', 'apercu']) destroy(n);
    walls.forEach(drop); untidyIcons().catch(() => {});
    await rendu;
    syncWalls(); send(W.settings, 'scene', scene(W.settings));
    return;
  }
  if (barOn() && !alive(W.bar)) { W.bar = make('bar', 'bar.html', { focusable: false }); top(W.bar); W.bar.once('ready-to-show', () => { showBar(W.bar); raise(); }); shown.bar = barSeen = true; }
  if (!barOn()) destroy('bar');
  if (cf.dock.on && !alive(W.dock)) {
    W.dock = make('dock', 'dock.html', { focusable: false }); top(W.dock);
    W.dock.setIgnoreMouseEvents(true);
    W.dock.once('ready-to-show', () => showBar(W.dock)); shown.dock = true;
  }
  if (!cf.dock.on) destroy('dock');
  if (!alive(W.overlay)) {
    W.overlay = make('overlay', 'overlay.html'); top(W.overlay);
    W.overlay.on('blur', () => { if (!process.env.NACRE_KEEP) closeOverlay(false); });
  }
  // La capsule affiche elle-même les messages : l'afficheur ne sert que sans elle
  if (cf.capsule.on || !cf.general.hud) destroy('hud'); else if (!alive(W.hud)) { W.hud = make('hud', 'hud.html', { focusable: false }); top(W.hud); W.hud.setIgnoreMouseEvents(true); }
  if (cf.windows.genie && !alive(W.fx)) { W.fx = make('fx', 'fx.html', { focusable: false }); top(W.fx); W.fx.setIgnoreMouseEvents(true); }
  if (!cf.windows.genie) destroy('fx');
  if (cf.capsule.on && !alive(W.capsule)) { W.capsule = make('capsule', 'capsule.html', { focusable: false }); top(W.capsule); W.capsule.setIgnoreMouseEvents(true); W.capsule.once('ready-to-show', () => { showInactive(W.capsule); syncCapsule(true); }); }
  if (!cf.capsule.on) destroy('capsule');
  const wd = cf.widgets.on && widgets.length > 0;
  if (wd && !alive(W.widgets)) {
    const w = (W.widgets = make('widgets', 'widgets.html', { focusable: false })); w.setIgnoreMouseEvents(true);
    w.once('ready-to-show', () => { showInactive(w); native.try('widgetLayer', { hwnd: hwnd(w) }); });
    // Après une saisie (note, tâche), les widgets retournent sous les fenêtres
    w.on('blur', () => { if (alive(w) && w.isFocusable()) { w.setFocusable(false); native.try('widgetLayer', { hwnd: hwnd(w) }); } });
  }
  if (!wd) destroy('widgets');
  layout(); ignoreOwn();
  const sf = disp().scaleFactor, res = Math.round(dockReserve() * sf), pos = cf.dock.position, off = () => redo || !c().enabled;
  pushDock(true); native.try('lights', { on: cf.windows.lights, round: cf.windows.round, pid: process.pid }); syncWalls();
  await native.try('taskbar', { hide: cf.general.taskbar === 'hide' && !peek && !dockMuet }); if (off()) return;
  await native.try('reserve', { top: Math.round(barReserve() * sf), bottom: pos === 'bottom' ? res : 0, left: pos === 'left' ? res : 0, right: pos === 'right' ? res : 0 });
  await shiftIcons();
  if (off()) return; layout(); setTimeout(holdPlaces, 400);
  await native.try('winTap', { on: cf.general.winTap !== 'none', x: cf.general.winX });
  await native.try('deskMenu', { on: cf.general.deskMenu });
}

let wallJob = Promise.resolve(), painted = false;
const syncWalls = () => (wallJob = wallJob.then(doWalls).catch((e) => log('fond', e.stack)));
async function doWalls(force) {
  const on = !quitting && c().enabled && c().wallpaper.on, ds = screen.getAllDisplays(), stop = () => quitting || !c().enabled || !c().wallpaper.on;
  const key = ds.map((d) => [d.id, d.bounds.x, d.bounds.y, d.bounds.width, d.bounds.height, d.scaleFactor].join()).join(';');
  if (on && !force && walls.length && walls.key === key && walls.every(alive)) return;
  walls.forEach(drop); walls = [];
  if (!on) { if (painted) { painted = false; await native.try('refreshDesktop'); } return; }
  walls.key = key; painted = true;
  for (const d of ds) {
    if (stop()) break;
    const w = make('wall', 'wall.html', { transparent: false, backgroundColor: '#07050d', focusable: false, enableLargerThanScreen: true, ...round(d.bounds) });
    w.nacreDisplay = d; walls.push(w);
    await new Promise((r) => { w.once('ready-to-show', r); setTimeout(r, 4000); });
    if (!alive(w)) continue;
    send(w, 'scene', scene(w));
    if (WIN && !native.mock) {
      w.showInactive();
      const px = toPx(d.bounds);
      // Au démarrage du PC, le bureau de Windows n'est pas encore prêt : on patiente au lieu d'abandonner
      let mode = null; for (let i = 0; i < 24 && alive(w) && !stop(); i++) { mode = await native.try('attachWallpaper', { hwnd: hwnd(w), x: px.x, y: px.y, w: px.width, h: px.height }); if (mode && mode !== 'absent') break; await sleep(i < 6 ? 500 : 1500); }
      if (!alive(w) || stop()) continue;
      log('fond attaché :', mode);
      if (!mode || mode === 'absent') { w.hide(); await stillWallpaper(w); }
    } else w.showInactive();
  }
  ignoreOwn(); if (stop()) syncWalls();
}
/** Secours : si Windows refuse la fenêtre animée, on pose une image fixe du même fond. */
async function stillWallpaper(w) {
  await sleep(600);
  const img = await w.webContents.capturePage().catch(() => null); if (!img || img.isEmpty()) return;
  const f = path.join(app.getPath('userData'), 'fond-fixe.png'); fs.writeFileSync(f, img.toPNG());
  await native.try('staticWallpaper', { path: f });
}

// ───────────────────────── Applications et dock ─────────────────────────
const iconDir = () => path.join(app.getPath('userData'), 'icones-3');
const iconMem = new Map();
const unpack = (img) => { const { width: w, height: h } = img.getSize(), b = img.toBitmap(), d = new Uint8ClampedArray(w * h * 4); for (let i = 0; i < d.length; i += 4) { const a = b[i + 3]; if (!a) continue; const k = 255 / a; d[i] = b[i + 2] * k; d[i + 1] = b[i + 1] * k; d[i + 2] = b[i] * k; d[i + 3] = a; } return { w, h, d }; };
const pack = (m) => { const b = Buffer.alloc(m.w * m.h * 4); for (let i = 0; i < b.length; i += 4) { const a = m.d[i + 3], k = a / 255; b[i] = m.d[i + 2] * k; b[i + 1] = m.d[i + 1] * k; b[i + 2] = m.d[i] * k; b[i + 3] = a; } return nativeImage.createFromBitmap(b, { width: m.w, height: m.h }).toPNG(); };
// ── Atelier d'icônes, dans un fil séparé. Les icônes du dock passent avant celles préparées à l'avance.
let maker = null, makeN = 0; const making = new Map();
function compose(src, o) {
  if (!maker) {
    maker = new Worker(path.join(__dirname, 'iconworker.js')); maker.unref();
    maker.on('message', ({ id, r, err }) => { const w = making.get(id); making.delete(id); if (err) log('icône', err); if (w) w(r || null); });
    maker.on('error', (e) => { log('atelier', e.message); maker = null; for (const w of making.values()) w(null); making.clear(); });
  }
  return new Promise((r) => { const id = ++makeN; making.set(id, r); maker.postMessage({ id, src, ...o }); });
}
const slots = { busy: 0, urgent: [], later: [] };
function turn(urgent) { return new Promise((r) => { slots[urgent ? 'urgent' : 'later'].push(r); pump(); }); }
function pump() { while (slots.busy < 2 && (slots.urgent.length || (slots.later.length && slots.busy < 1))) { slots.busy++; (slots.urgent.shift() || slots.later.shift())(); } }
/** Images d'une application : { t: tuile, g: monochrome, a: logo en relief }, fabriquées une fois puis conservées. */
function icon(ref, name, urgent = true) {
  if (!ref) return Promise.resolve(null);
  if (iconMem.has(ref)) return iconMem.get(ref);
  const f = path.join(iconDir(), crypto.createHash('sha1').update(ref).digest('hex')), url = (k) => pathToFileURL(f + k).href;
  const p = (async () => {
    if (!fs.existsSync(f + '-a.png')) {
      await turn(urgent);
      try {
        const r = await native.try('icon', { path: ref, size: 256 }); if (!r || !r.img) return null;
        const src = nativeImage.createFromBuffer(Buffer.from(r.img, 'base64')); if (src.isEmpty()) return null;
        const m = await compose(unpack(src), { plate: r.plate, name }); if (!m) return null;
        await fs.promises.mkdir(iconDir(), { recursive: true });
        // Le logo est écrit en dernier : sa présence garantit que les trois fichiers sont complets
        await fs.promises.writeFile(f + '-t.png', pack(m.tile)); await fs.promises.writeFile(f + '-g.png', pack(m.glyph)); await fs.promises.writeFile(f + '-a.png', pack(m.art));
      } catch (e) { log('icône', ref, e.message); return null; } finally { slots.busy--; pump(); }
    }
    const u = { t: url('-t.png'), g: url('-g.png'), a: url('-a.png') }; iconReady.set(ref, u); return u;
  })();
  iconMem.set(ref, p);
  p.then((r) => { if (!r) setTimeout(() => iconMem.delete(ref), 60000); });
  return p;
}
const iconReady = new Map();
const base = (p) => (p || '').split(/[\\/]/).pop().replace(/\.exe$/i, '');
const EXPLORER = 'Microsoft.Windows.Explorer';
const isExplorer = (a) => a.id === EXPLORER || /\\explorer\.exe$/i.test(a.target || '');
const appRef = (a) => (a.exe && !a.id ? a.exe : 'shell:AppsFolder\\' + a.id);

let appTries = 0;
async function loadApps() {
  const l = await native.try('apps', {}, 60000, []);
  // Au démarrage du PC, Windows peut ne pas être prêt : on redemande un peu plus tard
  if (!l || !l.length) { if (!apps.length && ++appTries < 12) setTimeout(loadApps, 10000); return; }
  const seen = new Set();
  apps = l.filter((a) => !filter.isJunk(a) && !seen.has(a.name + a.id) && seen.add(a.name + a.id)).sort((a, b) => a.name.localeCompare(b.name, 'fr'));
  if (!c().dock.pins) {
    const want = [/^(explorateur de fichiers|file explorer)$/i, /^(google chrome|firefox|microsoft edge|brave|opera)/i, /^discord/i, /^spotify/i, /^steam$/i, /^visual studio code/i, /^obs studio/i, /^whatsapp/i, /^(photos)$/i, /^(word)$/i, /^(calculatrice|calculator)$/i];
    const pins = []; for (const r of want) { const a = apps.find((x) => r.test(x.name) || (r === want[0] && isExplorer(x))); if (a && pins.length < 9) pins.push({ id: a.id, name: a.name, target: a.target }); }
    cfg.set({ dock: { pins } }); broadcast('config', c());
  }
  broadcast('apps', apps.length); pushDock(); setTimeout(warmIcons, process.argv.includes('--demarrage') && process.uptime() < 60 ? 20000 : 1500);
}
const isHidden = (a) => filter.isHidden(a, c().apps);
const visibleApps = () => apps.filter((a) => !isHidden(a));
/** Prépare les icônes à l'avance : le panneau des applications s'ouvre alors sans attendre. */
let warming = false;
async function warmIcons() {
  if (warming) return; warming = true; let n = 0;
  try { for (const a of [...visibleApps(), ...apps.filter(isHidden)]) { if (quitting) return; if (isExplorer(a) || iconReady.has(appRef(a))) continue; await icon(appRef(a), a.name, false); await sleep(40); if (++n % 10 === 0) broadcast('apps', apps.length); } }
  finally { warming = false; } if (n) broadcast('apps', apps.length);
}
const appView = (a) => { const i = iconReady.get(appRef(a)); return { id: a.id, name: a.name, glyph: isExplorer(a) ? 'folder' : null, icon: !isExplorer(a) && i ? i.t : null, art: !isExplorer(a) && i ? i.a : null }; };
const pic = async (a) => { const x = isExplorer(a) ? null : await icon(appRef(a), a.name); return { icon: x && x.t, line: x && x.g, art: x && x.a, glyph: isExplorer(a) ? 'folder' : null }; };
/** Pour le dock : jamais d'attente. Une fenêtre s'affiche tout de suite, son icône arrive quand elle est prête. */
const coming = new Set(); let comeT = null;
/** Une seule attente par icône et une seule mise à jour pour plusieurs icônes prêtes : sinon, avec beaucoup d'applications, chaque icône en relançait d'autres à l'infini. */
const awaitIcon = (ref, name) => { if (coming.has(ref)) return; coming.add(ref); icon(ref, name).then((u) => { coming.delete(ref); if (u && !comeT) comeT = setTimeout(() => { comeT = null; pushDock(); }, 60); }); };
function picNow(a) {
  if (isExplorer(a)) return { icon: null, line: null, art: null, glyph: 'folder' };
  const ref = appRef(a), x = iconReady.get(ref); if (!x) awaitIcon(ref, a.name);
  return { icon: x ? x.t : null, line: x ? x.g : null, art: x ? x.a : null, glyph: null };
}
const appById = (id) => apps.find((a) => a.id === id);
function matches(a, w) {
  if (a.id && w.aumid && a.id.toLowerCase() === w.aumid.toLowerCase()) return true;
  const t = (a.target || a.exe || '').toLowerCase();
  if (t && t === (w.exe || '').toLowerCase()) return true;
  return isExplorer(a) && /\\explorer\.exe$/i.test(w.exe || '');
}
function dockModel() {
  const k = c().dock, items = [], used = new Set();
  for (const p of k.pins || []) {
    const a = { ...p, ...(appById(p.id) || {}) };
    const ws = wins.filter((w) => !used.has(w.hwnd) && matches(a, w)); ws.forEach((w) => used.add(w.hwnd));
    items.push({ key: p.id || p.exe, name: a.name, id: a.id, exe: a.exe, target: a.target, pinned: true, windows: ws, ...picNow(a) });
  }
  if (k.showRunning) {
    const g = new Map();
    for (const w of wins) {
      if (used.has(w.hwnd)) continue;
      const a = apps.find((x) => matches(x, w)), key = a ? a.id : w.aumid || w.exe || String(w.hwnd);
      if (!g.has(key)) g.set(key, { key, name: a ? a.name : base(w.exe) || w.title, id: a && a.id, exe: a ? undefined : w.exe, target: a ? a.target : w.exe, pinned: false, windows: [], a });
      g.get(key).windows.push(w);
    }
    for (const it of g.values()) { Object.assign(it, picNow(it.a || { name: it.name, exe: it.exe, target: it.exe })); delete it.a; items.push(it); }
  }
  const act = fg && fg.app ? fg.hwnd : 0;
  return { items: items.map((i) => ({ ...i, running: i.windows.length > 0, active: i.windows.some((w) => w.hwnd === act) })), trash, fresh };
}
const pinOf = (key) => { const a = key[0] === '@' ? null : appById(key) || model.items.find((i) => i.key === key); return !a ? null : a.id ? { id: a.id, name: a.name, target: a.target } : a.exe ? { exe: a.exe, name: a.name } : null; };
let lastModel = '', model = { items: [] };
function pushDock(force) { model = dockModel(); const j = JSON.stringify(model); if (force || j !== lastModel) { lastModel = j; send(W.dock, 'dock', model); send(W.bar, 'dock', model); } }

// ── Nouveaux téléchargements : pastille sur le dossier du dock ──
let fresh = 0, seenAt = Date.now(), dlT;
const downloads = () => app.getPath('downloads');
async function countFresh() {
  let n = 0, last = '', newest = 0; try { for (const e of await fs.promises.readdir(downloads(), { withFileTypes: true })) { if (e.name.startsWith('.') || /\.(crdownload|part|tmp|download|opdownload|ini)$/i.test(e.name)) continue; const t = await fs.promises.stat(path.join(downloads(), e.name)).catch(() => null); if (t && Math.max(t.birthtimeMs, t.ctimeMs) > seenAt) { n++; if (t.ctimeMs > newest) { newest = t.ctimeMs; last = e.name; } } } } catch { /* dossier absent */ }
  if (n > fresh) { say('downloads', { icon: 'download', text: 'Téléchargement terminé', sub: last }); note({ app: 'Téléchargements', icon: 'download', title: 'Téléchargement terminé', text: last, folder: 'downloads' }); }
  if (n !== fresh) { fresh = n; pushDock(); }
}
function watchDownloads() { try { fs.watch(downloads(), () => { clearTimeout(dlT); dlT = setTimeout(countFresh, 1200); }).on('error', () => {}); } catch { /* dossier absent */ } }
function launch(a) {
  if (!a) return;
  countUse('app:' + (a.id || a.exe));
  if (native.mock) { log('lance', a.name); return; }
  if (isExplorer(a)) return void spawn('explorer.exe', [], { detached: true, stdio: 'ignore' }).unref();
  if (a.exe && !a.id) return void shell.openPath(a.exe);
  spawn('explorer.exe', ['shell:AppsFolder\\' + a.id], { detached: true, stdio: 'ignore' }).unref();
}
async function clickItem(key, modifiers) {
  closeApercu(true);
  const it = model.items.find((i) => i.key === key); if (!it) return;
  if (!it.windows.length || (modifiers && modifiers.newWindow)) return launch(it);
  // La liste reçue par événements peut dater d'un instant : on demande à Windows l'état exact avant de décider
  const st = await native.try('look', { hwnds: it.windows.map((w) => w.hwnd) }, 1500), at = (h) => Array.isArray(st) && st.find((x) => x.hwnd === h);
  const ws = it.windows.map((w) => ({ ...w, ...(at(w.hwnd) ? { min: at(w.hwnd).min, on: at(w.hwnd).on, fg: at(w.hwnd).fg } : { on: true, fg: !!fg && w.hwnd === fg.hwnd }) })).filter((w) => w.on);
  if (!ws.length) return launch(it);
  const act = ws.find((w) => w.fg && !w.min);
  if (act) {
    if (ws.length > 1) { const l = [...ws].sort((a, b) => a.hwnd - b.hwnd); return activate(l[(l.indexOf(l.find((w) => w.hwnd === act.hwnd)) + 1) % l.length]); }
    return minimize(act.hwnd);
  }
  return activate(ws.find((w) => !w.min) || ws[0]);
}
/** Agit sur la fenêtre d'une application, et explique pourquoi si Windows l'interdit. */
async function onTarget(m, a) {
  try { return await native.call(m, a); }
  catch (e) { if (/admin/.test(e.message)) hud({ icon: 'lock', text: 'Application protégée', sub: 'Lancée en administrateur, Windows interdit de la piloter.' }); else log(m, e.message); return null; }
}
const activate = (w) => (w.min ? restore(w.hwnd) : inTurn(w.hwnd, () => reopen(w.hwnd)));
/** Les ordres donnés à une même fenêtre se suivent : réduire puis rouvrir très vite ne se croise plus. */
const turns = new Map();
function inTurn(h, f) { const p = (turns.get(h) || Promise.resolve()).then(f, f).catch((e) => log('fenêtre', e.message)); turns.set(h, p); p.finally(() => turns.get(h) === p && turns.delete(h)); return p; }
/** Rouvre une fenêtre et vérifie qu'elle est vraiment là. Sinon on passe par l'application, puis par la barre de Windows. */
async function reopen(h, quiet) {
  let r = null; try { r = await native.call('show', { hwnd: h, quiet }, 9000); } catch (e) { r = { ok: false, why: /admin/.test(e.message) ? 'admin' : e.message }; }
  if (r === true || (r && r.ok)) return true;
  const w = wins.find((x) => x.hwnd === h), a = w && apps.find((x) => matches(x, w)), why = (r && r.why) || 'muette'; log('réouverture refusée', why, w ? base(w.exe) : h);
  // Application du Microsoft Store : la relancer rouvre sa fenêtre au lieu d'en créer une autre
  if (a && a.id && a.id.includes('!') && why !== 'fermee') { launch(a); await sleep(1600); const s = await native.try('look', { hwnds: [h] }, 1500); if (Array.isArray(s) && s[0] && s[0].on && !s[0].min) return true; }
  if (why === 'fermee') return a ? launch(a) : null;
  peekTaskbar(20000); hud({ icon: 'window', text: why === 'bloquee' ? 'Cette fenêtre ne répond pas' : 'Windows refuse de rouvrir la fenêtre', sub: 'Clique dessus dans la barre des tâches.' }, 4500); return null;
}
async function restoreAll() {
  const n = await native.try('restoreAll', {}, 20000); if (n === null) peekTaskbar(20000);
  hud({ icon: 'windows', text: n ? `${n} fenêtre${n > 1 ? 's' : ''} rouverte${n > 1 ? 's' : ''}` : 'Aucune fenêtre réduite' });
}

// ── Aperçu des fenêtres au survol d'une icône du dock ──
const AP = { pad: 10, head: 32, h: 140, min: 132, max: 250, m: 26 }; // m : marge laissée à l'ombre
let ap = null, apT, apN = 0;
/** Vrai si la musique en cours vient de cette application. */
const playsIn = (it, a) => { const x = String(a || '').toLowerCase().replace(/\.exe$/, ''), e = base(it.exe || it.target || '').toLowerCase(); return !!x && ((it.id || '').toLowerCase() === x || (e.length > 2 && (x === e || x.startsWith(e + '.') || x.includes('!' + e)))); };
function closeApercu(now) {
  apN++; if (!ap) return; ap = null; clearInterval(apT); native.try('thumbsOff'); send(W.apercu, 'apercu', null); send(W.dock, 'apercu', null); if (alive(W.apercu)) W.apercu.setIgnoreMouseEvents(true);
  setTimeout(() => { if (!ap && alive(W.apercu)) W.apercu.hide(); }, now ? 0 : 170); rest('apercu'); pollPointer();
}
/** Une fenêtre d'appoint inutilisée depuis trois minutes est fermée : elle rend sa mémoire, et se rouvre à la demande. */
const idles = {};
function rest(name) { clearTimeout(idles[name]); idles[name] = setTimeout(() => { if (alive(W[name]) && !W[name].isVisible()) destroy(name); }, 180000); }
/** Prépare une carte par fenêtre, montre le verre, puis demande à Windows d'y poser l'image vivante. */
async function openApercu(key) {
  const it = model.items.find((i) => i.key === key); if (!it || !it.windows.length || !c().enabled || !c().dock.preview || overlay || drag || !shown.dock) return closeApercu(); if (ap && ap.key === key) return;
  const n = ++apN, gone = () => n !== apN || !c().enabled || !alive(W.dock) || !alive(W.apercu); clearTimeout(idles.apercu);
  // La marge transparente autour des cartes laisse passer la souris jusqu'au dock
  if (!alive(W.apercu)) { W.apercu = make('apercu', 'apercu.html', { focusable: false }); top(W.apercu); W.apercu.setIgnoreMouseEvents(true); await new Promise((r) => { W.apercu.webContents.once('did-finish-load', () => setTimeout(r, 90)); setTimeout(r, 2500); }); if (gone()) return; }
  const st = await native.try('look', { hwnds: it.windows.map((w) => w.hwnd) }, 1200), at = (h) => Array.isArray(st) && st.find((x) => x.hwnd === h); if (gone()) return;
  const b = disp().bounds, side = c().dock.position !== 'bottom', ws = it.windows.filter((w) => !at(w.hwnd) || at(w.hwnd).on); if (!ws.length) return closeApercu();
  const media = lastMedia && lastMedia.title && playsIn(it, lastMedia.app) ? lastMedia : null;
  const cards = []; let x = AP.pad; for (const w of ws.slice(0, 6)) {
    const o = shots.get(w.hwnd), r = w.rect || (o && o.from), k = r && r.h > 60 ? r.w / r.h : 1.6, vw = Math.round(Math.max(AP.min, Math.min(AP.max, AP.h * k))); if (cards.length && x + vw + 12 + AP.pad > b.width - 80) break;
    cards.push({ hwnd: w.hwnd, title: w.title || it.name, min: at(w.hwnd) ? at(w.hwnd).min : w.min, x, y: AP.pad, w: vw + 12, h: AP.head + AP.h + 6, vx: 6, vy: AP.head, vw, vh: AP.h, img: o ? o.img : null }); x += vw + 12 + 6;
  }
  const W0 = x - 6 + AP.pad, H0 = AP.pad * 2 + AP.head + AP.h + 6 + (media ? 34 : 0), d = W.dock.getBounds(), q = dockRects[key] || { x: d.width / 2, y: 0, w: 0, h: 0 }, z = dockZone();
  const px = side ? (c().dock.position === 'left' ? z.x + z.width + 12 : z.x - W0 - 12) : Math.max(b.x + 8, Math.min(b.x + b.width - W0 - 8, d.x + q.x + q.w / 2 - W0 / 2)), py = side ? Math.max(b.y + 8, Math.min(b.y + b.height - H0 - 8, d.y + q.y + q.h / 2 - H0 / 2)) : z.y - H0 - 12;
  const win = { x: Math.round(px - AP.m), y: Math.round(py - AP.m), width: Math.round(W0 + AP.m * 2), height: Math.round(H0 + AP.m * 2) }; let shot = null;
  if (ap) { native.try('thumbsOff'); }
  if (!ap && wins.some((w) => !w.min && w.rect && hits(toDip(w.rect), win))) { const p = toPx(win); shot = await native.try('capture', { x: p.x, y: p.y, w: p.width, h: p.height, div: 1 }, 260); if (gone()) return; } else if (ap) shot = ap.shot;
  // Une icône encore en préparation ne retarde pas l'aperçu
  const pic0 = await Promise.race([icon(appRef(it), it.name), sleep(150)]); if (gone() || drag || overlay) return;
  ap = { key, box: { x: px, y: py, width: W0, height: H0 }, icon: { x: d.x + q.x, y: d.y + q.y, width: q.w, height: q.h }, side, out: 0, shot, hover: 0, mouse: false };
  place(W.apercu, win); send(W.apercu, 'scene', scene(W.apercu)); send(W.apercu, 'apercu', { cards, icon: pic0 && pic0.t, shot, side, media: media && { playing: media.playing } }); showInactive(W.apercu); W.apercu.moveTop(); send(W.dock, 'apercu', key);
  clearInterval(apT); apT = setInterval(() => watchApercu(cards), 60); watchApercu(cards); await sleep(90); if (n !== apN) return;
  const slot = (k) => toPx({ x: px + k.x + k.vx, y: py + k.y + k.vy, width: k.vw, height: k.vh }), ok = await native.try('thumbs', { list: cards.map((k) => { const s = slot(k); return { hwnd: k.hwnd, x: s.x, y: s.y, w: s.width, h: s.height }; }) }, 1500); if (n !== apN) return void native.try('thumbsOff');
  // Sans aperçu de Windows, on montre une image de la fenêtre, relue chaque seconde tant que la carte est ouverte
  const still = cards.filter((k, i) => { const l = Array.isArray(ok) && ok[i]; if (l) send(W.apercu, 'apercu-img', { hwnd: k.hwnd, live: true }); return !l && !k.min; });
  while (still.length && n === apN) { for (const k of still) { const s = await native.try('capwin', { hwnd: k.hwnd, max: 520 }, 900); if (n !== apN) return; if (s && s.img) send(W.apercu, 'apercu-img', { hwnd: k.hwnd, img: s.img }); } await sleep(1000); }
}
const within = (p, r, m) => p.x >= r.x - m && p.x <= r.x + r.width + m && p.y >= r.y - m && p.y <= r.y + r.height + m;
/** L'aperçu reste ouvert tant que la souris est sur l'icône, sur les cartes, ou entre les deux. */
function watchApercu(cards) {
  if (!ap) return; if (overlay || (fg && fg.fullscreen) || !shown.dock) return closeApercu(); const p = screen.getCursorScreenPoint(), a = ap.box, i = ap.icon;
  const pont = ap.side ? { x: Math.min(a.x + a.width, i.x), y: i.y, width: Math.max(0, Math.max(i.x, a.x) - Math.min(a.x + a.width, i.x + i.width)), height: i.height } : { x: i.x - 14, y: a.y + a.height, width: i.width + 28, height: Math.max(0, i.y - a.y - a.height) };
  if (within(p, a, 5) || within(p, i, 4) || within(p, pont, 3)) ap.out = 0; else if (!ap.out) ap.out = Date.now(); else if (Date.now() - ap.out > 240) return closeApercu();
  const on = within(p, a, 0); if (on !== ap.mouse && alive(W.apercu)) { ap.mouse = on; W.apercu.setIgnoreMouseEvents(!on); }
  const k = cards.find((x) => within(p, { x: a.x + x.x, y: a.y + x.y, width: x.w, height: x.h }, 0)), h = k ? k.hwnd : 0; if (h !== ap.hover) { ap.hover = h; send(W.apercu, 'apercu-sur', h); }
}
async function useApercu(h, op) {
  const w = wins.find((x) => x.hwnd === h), key = ap && ap.key; if (op !== 'close') { closeApercu(true); return w && activate(w); }
  await onTarget('close', { hwnd: h }); closeApercu(); await sleep(450); if (!alive(W.dock)) return; const it = key && model.items.find((i) => i.key === key), d = it && dockRects[key]; if (it && it.windows.length && d && within(screen.getCursorScreenPoint(), { x: W.dock.getBounds().x + d.x, y: W.dock.getBounds().y + d.y - 230, width: d.w, height: d.h + 230 }, 130)) openApercu(key);
}

// ── Animation « génie » ──
let fxBusy = false;
function dockTarget(h) {
  const it = model.items.find((i) => i.windows.some((w) => w.hwnd === h)), r = it && dockRects[it.key], b = disp().bounds;
  if (r && alive(W.dock) && shown.dock) { const d = W.dock.getBounds(); return { x: d.x - b.x + r.x, y: d.y - b.y + r.y, w: r.w, h: r.h }; }
  return { x: b.width / 2 - 20, y: b.height - 10, w: 40, h: 10 };
}
const fxWait = {};
const fxOnce = (ev, ms) => new Promise((r) => { const t = setTimeout(() => { delete fxWait[ev]; r(false); }, ms); fxWait[ev] = () => { clearTimeout(t); delete fxWait[ev]; r(true); }; });
// Une animation que le PC n'arrive pas à suivre est abandonnée quelques minutes : la fenêtre passe avant l'effet
let fxOff = 0; const canFx = () => c().enabled && c().windows.genie && alive(W.fx) && !fxBusy && Date.now() > fxOff;
async function playFx(job, mid) {
  const ready = fxOnce('ready', 450); send(W.fx, 'fx', { ...job, side: c().dock.position, speed: c().windows.speed }); W.fx.showInactive();
  if (!(await ready)) { fxOff = Date.now() + 300000; W.fx.hide(); return false; }
  if (mid) await mid(); const done = fxOnce('done', 460 / (c().windows.speed || 1) + 450); send(W.fx, 'fx-go'); if (!(await done)) fxOff = Date.now() + 300000; return true;
}
const minimize = (h) => inTurn(h, async () => {
  if (!native.mock && !(await onTarget('allowed', { hwnd: h }))) return;
  if (!canFx()) return native.try('minimize', { hwnd: h });
  fxBusy = true; let sent = false; const go = () => { sent = true; return native.try('minimize', { hwnd: h, quiet: true }); };
  try {
    const s = await native.try('capwin', { hwnd: h, max: 1400 }, 700);
    if (s) { const from = local(toDip(s.rect)); shots.set(h, { img: s.img, from, at: Date.now() }); if (shots.size > 12) shots.delete(shots.keys().next().value); await playFx({ img: s.img, from, to: dockTarget(h), dir: 1 }, go); }
    if (!sent) await go();
  } finally { if (alive(W.fx)) W.fx.hide(); fxBusy = false; }
});
const restore = (h) => inTurn(h, async () => {
  const s = shots.get(h); shots.delete(h); if (!canFx() || !s) return reopen(h);
  fxBusy = true;
  try { await playFx({ img: s.img, from: s.from, to: dockTarget(h), dir: -1 }); await reopen(h, true); await sleep(50); }
  finally { if (alive(W.fx)) W.fx.hide(); fxBusy = false; }
});
const local = (r) => { const b = disp().bounds; return { x: r.x - b.x, y: r.y - b.y, w: r.width, h: r.height }; };

// ── Pastilles de couleur sur la fenêtre active ──
// Dessinées et déplacées par le moteur (Lights.cs) ; Nacre ne fait qu'exécuter le clic
/** Le clic vise la fenêtre sous les pastilles, même si le premier plan vient de changer. */
async function pressLight({ k, hwnd: h }) {
  if (!h) return; if (k === 'min') return minimize(h);
  await onTarget(k === 'max' ? 'toggleMax' : 'close', { hwnd: h });
}

// ── Masquage intelligent : la barre et le dock décident chacun de leur côté ──
const VIEW_BAR = ['menu', 'control', 'calendar', 'sound', 'network', 'bluetooth', 'battery', 'notifs', 'tray'];
let overlayFrom = 'bar'; const FROM_DOCK = ['notifs', 'tray', 'calendar', 'control', 'sound', 'network', 'bluetooth', 'battery'];
const hits = (a, b, m = 6) => Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x) > m && Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y) > m;
/** Zone réellement occupée par le dock, d'après ce que la page a dessiné. */
function dockZone() {
  const b = disp().bounds, k = c().dock, t = dockThick() + dockGap(), r = dockRects['@dock'], o = dockBounds();
  if (k.position === 'left') return { x: b.x, y: r ? o.y + r.y : b.y, width: t, height: r ? r.h : b.height };
  if (k.position === 'right') return { x: b.x + b.width - t, y: r ? o.y + r.y : b.y, width: t, height: r ? r.h : b.height };
  return { x: r ? o.x + r.x : b.x, y: b.y + b.height - t - taskbarInset(), width: r ? r.w : b.width, height: t };
}
function updateCover() {
  if (!cfg || !c().enabled) return;
  const b = disp().bounds, bar = { x: b.x, y: b.y, width: b.width, height: barOn() ? barH() : 30 }, dock = dockZone(), was = cover.bar + ' ' + cover.dock;
  const l = wins.filter((w) => !w.min).map((w) => (fg && fg.hwnd === w.hwnd && fg.rect ? fg.rect : w.rect)).filter(Boolean).map((r) => toDip(r));
  cover.bar = l.some((r) => hits(r, bar, 3)); cover.dock = l.some((r) => hits(r, dock));
  if (was !== cover.bar + ' ' + cover.dock) { pollPointer(); for (const n of ['bar', 'dock']) follow(n); }
}
// ── Verre en direct : quand une fenêtre passe derrière la barre ou le dock, on relit ce qu'il y a derrière, tant que ça change ──
const live = { bar: false, dock: false }, backed = { bar: false, dock: false }; let refus = 0, hold = 0;
const behind = (n) => shown[n] && cover[n] && overlay !== 'launchpad' && c().enabled && !(fg && fg.fullscreen);
/** Pendant ce temps, la fenêtre s'exclut des captures. Une capture d'écran demandée suspend cette exclusion. */
const veil = (w, on) => { try { if (alive(w)) w.setContentProtection(on); } catch { /* ancien Windows */ } };
/** Plus rien derrière : le verre retrouve le fond vivant au lieu de garder la dernière image. */
const clearBack = (n, w) => { if (backed[n] && alive(w) && shown[n] && !cover[n]) { backed[n] = false; send(w, 'back', null); } };
async function follow(n) {
  const w = W[n]; if (!alive(w)) return; if (!behind(n)) return clearBack(n, w);
  if (live[n] || refus >= 8 || !c().glass.live) return;
  live[n] = true; let last = 0, still = 0, miss = 0; veil(w, true); if (n === 'bar') veil(W.capsule, true); await sleep(40);
  try {
    while (alive(w) && W[n] === w && behind(n) && c().glass.live && !quitting) {
      if (hold > Date.now()) { veil(w, false); veil(W.capsule, false); await sleep(Math.max(50, hold - Date.now())); veil(w, true); if (n === 'bar') veil(W.capsule, true); await sleep(60); continue; }
      const p = toPx(w.nacreRect || w.getBounds()), t0 = Date.now(), x = await native.try('behind', { hwnd: hwnd(w), x: p.x, y: p.y, w: p.width, h: p.height, last }, 1200); if (!alive(w)) break;
      if (x && x.no) {
        if (hold > t0) continue; // une capture d'écran vient de lever l'exclusion, ce n'est pas un refus de Windows
        if (++refus >= 8) { log('verre en direct indisponible sur ce Windows'); break; } veil(w, true); await sleep(300); continue;
      } if (x) refus = 0;
      if (!x) { if (++miss > 3) break; await sleep(500); continue; }
      if (x.img) { last = x.h; still = 0; if (behind(n)) { backed[n] = true; send(w, 'back', x.img); } } else still++;
      await sleep(still < 5 ? 110 : still < 20 ? 240 : 450);
    }
  } finally { live[n] = false; veil(w, false); if (n === 'bar') veil(W.capsule, false); clearBack(n, w); }
}
const token = { bar: 0, dock: 0 };
async function setShown(n, v) {
  if (shown[n] === v) return; shown[n] = v; const w = W[n], k = ++token[n]; if (!alive(w)) return;
  let shot = null; const over = v && cover[n] && overlay !== 'launchpad';
  // Posé sur une fenêtre, le verre doit montrer cette fenêtre et non le fond d'écran
  if (over) { const p = toPx(w.nacreRect || w.getBounds()); shot = await native.try('capture', { x: p.x, y: p.y, w: p.width, h: p.height, div: 1 }, 220); if (token[n] !== k || !alive(w)) return; }
  if (v) { showBar(w); if (overlay) w.moveTop(); }
  if (n === 'bar') w.setIgnoreMouseEvents(!v);
  backed[n] = !!shot; send(w, 'shown', { v, over, shot });
  if (n === 'bar') { barSeen = v; syncCapsule(); } raise(); if (v) follow(n);
}
/** La capsule reste toujours devant la barre, et bouge en même temps qu'elle. */
let barSeen = true;
function raise() { if (alive(W.capsule) && W.capsule.isVisible()) W.capsule.moveTop(); }
// ── Souris : ce qui est dessiné la reçoit, le reste la laisse passer ──
const tient = { dock: false, widgets: false }; let capRect = null; const plus = (b, r, m = 0) => ({ x: b.x + r.x - m, y: b.y + r.y - m, w: r.w + 2 * m, h: r.h + 2 * m }), boite = (b) => ({ x: b.x, y: b.y, w: b.width, h: b.height });
const TAILLE = { s: [158, 158], m: [330, 158], l: [330, 330] };
const souris = new Souris({ pos: () => screen.getCursorScreenPoint(), log, zones: {
  dock: () => { if (!alive(W.dock)) return null; const b = W.dock.getBounds(); return { w: W.dock, b: boite(b), tient: tient.dock, r: shown.dock ? Object.keys(dockRects).filter((k) => k.startsWith('@bloc')).map((k) => plus(b, dockRects[k], 4)) : [] }; },
  widgets: () => { if (!alive(W.widgets)) return null; const b = W.widgets.getBounds(); return { w: W.widgets, b: boite(b), tient: tient.widgets || W.widgets.isFocused(), r: widgets.map((i) => { const [w, h] = TAILLE[i.size] || TAILLE.s; return { x: b.x + Math.max(0, Math.min(b.width - w, i.x)), y: b.y + Math.max(0, Math.min(b.height - h, i.y)), w, h: i.data && i.data.plie ? 50 : h }; }) }; },
  capsule: () => { if (!alive(W.capsule)) return null; const b = W.capsule.getBounds(); return { w: W.capsule, b: boite(b), tient: false, r: capShow && capRect ? [plus(b, capRect)] : [] }; }
} });
let rangeBarre = false, pollT, holdAt = 0; const dwell = { bar: 0, dock: 0 };
function wanted(n, p, b, full) {
  const k = c()[n], mode = k.hide, on = shown[n];
  if (full) return false; if ((ap && n === 'dock') || (rangeBarre && n === 'bar')) return true;
  if (mode === 'never' || overlay === 'launchpad' || (overlay === 'start' && n === 'dock')) return true;
  if (on && overlay && VIEW_BAR.includes(overlay) && (overlay === 'menu' || overlayFrom === n)) return true;
  if (mode === 'smart' && !cover[n]) return true;
  if (!(p.x >= b.x && p.x < b.x + b.width && p.y >= b.y && p.y < b.y + b.height)) return (dwell[n] = 0, false);
  const pos = n === 'bar' ? 'top' : k.position, d = { top: p.y - b.y, left: p.x - b.x, right: b.x + b.width - 1 - p.x, bottom: b.y + b.height - 1 - p.y }[pos];
  if (on) return d <= (n === 'bar' ? barH() + 10 : dockThick() + dockGap() * 2 + 14);
  // Il faut insister un instant sur le bord. En haut à droite, on laisse la place aux boutons des fenêtres.
  if (d > 1 || (n === 'bar' && cover.bar && p.x > b.x + b.width - 170)) return (dwell[n] = 0, false);
  if (!dwell[n]) dwell[n] = Date.now(); return Date.now() - dwell[n] >= (n === 'bar' ? 170 : 90);
}
/** Une erreur passagère ne doit jamais arrêter cette surveillance : elle est notée, et le tour suivant a lieu. */
let pollErr = 0;
function pollPointer() {
  clearTimeout(pollT); if (quitting) return; let next = 250;
  try { next = pollTour(); } catch (e) { if (pollErr++ < 20) log('surveillance', e.stack); } finally { clearTimeout(pollT); pollT = setTimeout(pollPointer, next || 250); }
}
function pollTour() {
  let next = 250;
  if (c().enabled && (alive(W.bar) || alive(W.dock))) {
    const full = !!(fg && fg.fullscreen), p = screen.getCursorScreenPoint(), b = disp().bounds;
    for (const n of ['bar', 'dock']) if ((n === 'bar' ? barOn() : c().dock.on) && alive(W[n]) && !(peek && n === 'dock')) { const v = drag && !full ? shown[n] : wanted(n, p, b, full); if (v !== shown[n]) { if (!v) dwell[n] = 0; setShown(n, v); } if (c()[n].hide === 'always' || cover[n]) next = 50; }
    if (full) next = 250; syncCapsule();
    if (Date.now() - holdAt > 1000) { holdAt = Date.now(); holdPlaces(); follow('bar'); follow('dock'); }
  }
  return next;
}
// ── Fenêtres nouvellement ouvertes : ramenées dans l'écran si elles en débordent ──
let known = null;
function fitNew() {
  const now = new Set(wins.map((w) => w.hwnd));
  if (known && c().enabled && c().windows.fit) for (const w of wins) if (!known.has(w.hwnd) && !w.min && !w.max) setTimeout(() => native.try('fit', { hwnd: w.hwnd, top: Math.round(barTop() * disp().scaleFactor), gap: Math.round(c().windows.gap * disp().scaleFactor) }), 350);
  known = now;
}

// ───────────────────────── Overlay : recherche, contrôle, applications, menus ─────────────────────────
let overlay = null, overlayAt = 0;
const LIVE = ['control', 'sound', 'network', 'bluetooth', 'battery'];
async function openOverlay(view, data = {}) {
  if (!alive(W.overlay)) return; closeApercu(true);
  if (overlay === view && !data.force) return closeOverlay(true);
  if (Date.now() - overlayAt < 180 && overlayLast === view) return; // le clic qui vient de fermer ne doit pas rouvrir
  const b = disp().bounds, was = overlay; overlay = view; if (FROM_DOCK.includes(view) && !data.up && barMode() === 'dock') data = { ...data, up: true }; overlayFrom = data.up ? 'dock' : 'bar';
  let shot = null;
  // Le verre réfracte ce qui se trouve réellement derrière ; sur le bureau nu, on garde le fond vivant.
  if (!was && view !== 'launchpad' && wins.some((w) => !w.min)) { const px = toPx(b); shot = await native.try('capture', { x: px.x, y: px.y, w: px.width, h: px.height, div: 2 }, 600); }
  if (overlay !== view || !alive(W.overlay)) return;
  place(W.overlay, b);
  send(W.overlay, 'scene', scene(W.overlay));
  send(W.overlay, 'open', { view, data, shot, was: !!was, top: barTop(), bottom: dockOn() && c().dock.position === 'bottom' ? dockThick() + dockGap() : 0 });
  W.overlay.show(); W.overlay.moveTop(); W.overlay.focus();
  // La barre et le dock restent cliquables : on passe d'un menu à l'autre sans fermer
  for (const w of [W.bar, W.dock]) if (alive(w) && w.isVisible()) w.moveTop(); raise();
  send(W.dock, 'overlay', view); send(W.bar, 'overlay', view); pollPointer();
  if (LIVE.includes(view)) refreshStatus();
}
let overlayLast = null;
async function closeOverlay(refocus) {
  if (!overlay) return;
  overlayLast = overlay; overlay = null; overlayAt = Date.now();
  send(W.overlay, 'close'); send(W.bar, 'overlay', null); send(W.dock, 'overlay', null);
  if (refocus && fg && fg.app) native.try('activate', { hwnd: fg.hwnd });
  await sleep(170);
  if (!overlay && alive(W.overlay)) W.overlay.hide(); // aucune fenêtre invisible ne doit rester devant les autres
}

/** État du réseau pour la barre : léger, relu toutes les quelques secondes. */
let netBusy = false;
const reseau = new Reseau(); let netT;
async function refreshNet() {
  if (netBusy || !c().enabled) return; netBusy = true;
  const s = await native.try('net', {}, 12000); netBusy = false; if (!s) return;
  const coupe = s.wifi && status.wifi && status.wifi.on && !s.wifi.on, v = reseau.lire(s.link, coupe); s.link = v.lien;
  clearTimeout(netT); if (v.doute) netT = setTimeout(refreshNet, 3000); // on relit vite, sans rien annoncer
  const was = status.link, j = JSON.stringify([status.link, status.wifi, status.bluetooth]); Object.assign(status, s);
  if (was && s.link && was.kind !== s.link.kind) say('network', s.link.kind === 'none' ? { icon: 'wifioff', text: 'Connexion perdue' } : { icon: s.link.kind === 'lan' ? 'wired' : 'wifi', text: s.link.name || 'Connecté', sub: 'Connecté' });
  if (j !== JSON.stringify([status.link, status.wifi, status.bluetooth])) broadcast('status', status);
}
async function refreshStatus() {
  refreshNet(); const s = await native.try('status'); if (!s) return;
  status = { ...status, ...s }; broadcast('status', status);
}
/** Morceau en cours. La pochette n'est renvoyée aux pages que si elle change : seule la position avance. */
let lastMedia = null, mediaKey = '';
async function pushMedia() {
  const m = await native.try('media', {}), k = m ? [m.title, m.artist, m.playing, m.dur, (m.art || '').length].join('|') : ''; lastMedia = m;
  if (k !== mediaKey) { mediaKey = k; broadcast('media', m); } else if (m) for (const w of [W.capsule, W.widgets]) send(w, 'media-pos', m.pos);
  return m;
}

// ── Capsule ──
let capShow = null;
/** Au repos, la capsule suit la barre : elle s'efface devant une fenêtre. Un événement la fait toujours revenir. */
function syncCapsule(force) {
  if (!alive(W.capsule)) return; const full = !!(fg && fg.fullscreen), v = !full && !rangeBarre && (barOn() ? barSeen : !cover.bar);
  if (force || v !== capShow) { capShow = v; send(W.capsule, 'capsule', { show: v, full }); }
}
const say = (kind, d, ms) => { if (c().capsule[kind] !== false) hud(d, ms || 2600); };
const timer = new Timer((v) => { for (const w of [W.capsule, W.widgets]) send(w, 'timer', v); }, (total) => { note({ app: 'Minuteur', icon: 'timer', title: 'Temps écoulé', text: Math.round(total / 60000) + ' min' }); hud({ icon: 'timer', text: 'Temps écoulé', sub: Math.round(total / 60000) + ' min', chime: true }, 7000); });
let btSeen = null; const btMiss = new Set();
async function watchBt() {
  if (!alive(W.capsule) || !c().capsule.bluetooth || !(status.bluetooth && status.bluetooth.on)) return void (btSeen = null);
  const l = await native.try('btList', {}, 9000); if (!l) return; const now = new Set(l.filter((d) => d.on).map((d) => d.name));
  if (btSeen) { for (const n of now) if (!btSeen.has(n)) say('bluetooth', { icon: 'bluetooth', text: n, sub: 'Connecté' }); for (const n of btSeen) if (!now.has(n)) { if (btMiss.has(n)) { btMiss.delete(n); say('bluetooth', { icon: 'bluetooth', text: n, sub: 'Déconnecté' }); } else { btMiss.add(n); now.add(n); } } else if (l.some((d) => d.on && d.name === n)) btMiss.delete(n); }
  btSeen = now;
}

// ── Icônes de la zone de notification ──
let trayList = [];
async function readTray() {
  const l = await native.try('tray', {}, 6000); if (!l) return trayList; trayList = traylib.clean(l, process.pid, (t) => /[\\/]nacre(host)?\.exe$/i.test(t.exe || ''));
  const p = c().tray.pins, pins = p.map((k) => trayList.find((t) => t.key === k)).filter(Boolean), j = JSON.stringify(pins); if (j !== readTray.k) { readTray.k = j; status.tray = pins; broadcast('status', status); }
  return trayList;
}
const popMenu = (items, at = {}) => { const d = disp().bounds, up = at.up ?? false; return openOverlay('menu', { items, x: at.x ?? 12, y: at.y ?? (up ? d.height - 90 : barTop() + 6), up, side: at.side || 'start', force: true }); };
/** Menu Win + X, au-dessus du bouton Applications du dock quand il est en bas. */
/** Menu du bureau, à l'endroit exact du clic. */
let deskAt = { x: 0, y: 0 };
async function openDeskMenu(p) {
  if (!c().enabled) return; deskAt = p; const d = disp().bounds, q = toDip({ x: p.x, y: p.y, width: 1, height: 1 }), s = await native.try('deskState', {}, 900), k = c().wallpaper; let files = false; try { files = require('electron').clipboard.readBuffer('FileNameW').length > 0; } catch { /* presse-papiers occupé */ }
  const near = [...new Set([WALLS.find((w) => w.id === k.id), ...['onde', 'soie', 'lagon', 'couchant', 'aurore', 'cite'].map((i) => WALLS.find((w) => w.id === i))])].filter((w) => w && openWall(w)).slice(0, 6);
  return popMenu(traylib.desk(s, { files, widgets: c().widgets.on, layout: c().dock.layout, walls: near.map((w) => ({ id: w.id, name: w.name, on: k.on && k.kind === 'shader' && k.id === w.id })), profils: pro && pro.ok ? pro.view().prof.list.map((x) => ({ id: x.id, name: x.name, on: pro.view().prof.active === x.id })) : null }), { x: q.x - d.x, y: q.y - d.y });
}
async function deskDo(op) {
  if (op === 'term') { closeOverlay(false); return native.try('open', { file: 'powershell.exe', dir: app.getPath('desktop') }, 60000); }
  await closeOverlay(false); await sleep(op === 'classic' || op === 'paste' ? 60 : 0); const ok = await native.try('deskDo', { op, x: deskAt.x, y: deskAt.y }, 4000);
  if (!ok) hud({ icon: 'info', text: 'Windows n’a pas accepté', sub: 'Essaie avec le menu classique : Maj + clic droit.' }); else setTimeout(deskCheck, 1200);
}
function openWinX(at) {
  if (at) return popMenu(traylib.winx(), at); const r = dockRects['@apps'], d = disp().bounds;
  if (r && alive(W.dock) && c().dock.position === 'bottom') { const o = dockBounds(); return popMenu(traylib.winx(), { x: o.x - d.x + r.x + r.w / 2, y: d.height - dockThick() - dockGap() - 12, up: true, side: r.x < 120 ? 'start' : 'center' }); }
  return popMenu(traylib.winx(), {});
}

// ── Notifications : celles de Windows quand il l'autorise, et celles de Nacre ──
let notes = [], notesOk = null, seenNote = Date.now(), noteN = 0;
function note(n) { notes.unshift({ ...n, id: 'n' + ++noteN, at: Date.now(), own: true }); notes = notes.slice(0, 30); pushNotes(); }
const allNotes = () => [...notes, ...(hist ? hist.list : [])].sort((a, b) => b.at - a.at);
function pushNotes() { const l = allNotes(), n = l.filter((x) => x.at > seenNote).length; if (status.notes !== n) { status.notes = n; broadcast('status', status); } send(W.overlay, 'notes', { ok: notesOk, list: l.map(withIcon) }); }
const withIcon = (n) => { const a = n.aumid && apps.find((x) => x.id.toLowerCase() === n.aumid.toLowerCase()), i = a && iconReady.get(appRef(a)); return { ...n, app: a ? a.name : n.app, pic: i ? i.a : null }; };
/** Deux chemins : l'accès officiel s'il est accordé, sinon la base de Windows, lue sans la modifier. */
let hist = null, noteWay = null, noteStamp = '';
async function readNotes(again) {
  if (!c().enabled || !hist || readNotes.busy) return; readNotes.busy = true;
  try {
    let l = null; if (again && notesOk === false) noteWay = null;
    if (noteWay === 'base') { l = notif.fromWindows(); if (!l) return; }
    else if (noteWay !== 'non') {
      const r = await native.try('notifs', {}, 9000); if (r && r.ok) { l = r.list; noteWay = 'windows'; }
      else { l = notif.fromWindows(); noteWay = l ? 'base' : 'non'; log('notifications : lues par', noteWay); }
    }
    if (!l) { if (notesOk !== false) { notesOk = false; pushNotes(); } return; }
    const first = !noteStamp, was = notesOk; notesOk = true; noteStamp = 'lu'; const news = hist.add(l); if (!news.length) { if (was !== true) pushNotes(); return; } pushNotes();
    // Une nouvelle notification passe dans la capsule ; celles d'avant l'ouverture de Nacre restent dans la liste
    if (!first && overlay !== 'notifs') { const n = withIcon(news[0]); say('notes', { icon: 'bell', img: n.pic, text: n.title, sub: news.length > 1 ? `${n.app} et ${news.length - 1} autre${news.length > 2 ? 's' : ''}` : [n.app, (n.text || '').split('\n')[0]].filter(Boolean).join(' : '), note: news.length > 1 ? null : { aumid: n.aumid }, bell: true }, 4500); }
  } finally { readNotes.busy = false; }
}

// ── Widgets ──
let widgets = [], widN = 0, widT = null; const widFile = () => path.join(app.getPath('userData'), 'widgets.json');
let feeds;
/** Ce que chaque widget range : une valeur d'un autre type est ignorée au lieu de le bloquer. */
const MAXW = 40, WDATA = { l: 'array', texte: 'string', ville: 'string', villes: 'string', codes: 'string', but: 'string', noms: 'string', dir: 'string', url: 'string', jour: 'string', n: 'number' };
function loadWidgets(from) {
  const l = from || coffre.read(widFile(), Array.isArray, (t) => log('widgets', t)); if (!l) return startWidgets(true); widgets = []; const ids = new Set();
  for (const x of l) if (widgets.length < MAXW && x && typeof x === 'object' && typeof x.type === 'string' && Number.isFinite(x.x) && Number.isFinite(x.y)) {
    const id = typeof x.id === 'string' && x.id && !ids.has(x.id) ? x.id : 'w' + Date.now().toString(36) + widN++; ids.add(id);
    const data = {}; for (const [k, v] of Object.entries((!Array.isArray(x.data) && x.data) || {})) if (!WDATA[k] || (Array.isArray(v) ? 'array' : typeof v) === WDATA[k]) data[k] = v;
    if (data.l) data.l = data.l.filter((t) => t && typeof t.t === 'string'); widgets.push({ ...x, id, size: ['s', 'm', 'l'].includes(x.size) ? x.size : 's', data });
  }
}
const flushWidgets = () => { if (!widT) return; clearTimeout(widT); widT = null; if (!coffre.write(widFile(), widgets)) { log('widgets : écriture impossible'); widT = setTimeout(flushWidgets, 5000); } };
/** Tout ce qui attend d'être écrit l'est tout de suite : fermeture de Nacre ou de Windows. */
function saveAll() { try { if (cfg) cfg.save(); } catch (e) { log('réglages', e.message); } flushWidgets(); }
function saveWidgets(quiet) { clearTimeout(widT); widT = setTimeout(flushWidgets, 300); if (!quiet) { send(W.widgets, 'widgets', widgets); send(W.settings, 'widgets', widgets); } }
/** Écran de départ : l'heure en grand à gauche, les dossiers à droite. Un widget déjà posé n'est ni déplacé ni recouvert. */
function startWidgets(quiet) {
  const b = disp().bounds, y = Math.max(50, Math.round(b.height * 0.44 - 165));
  for (const [type, x] of [['accueil', Math.round(b.width * 0.085)], ['dossiers', b.width - 330 - Math.round(b.width * 0.06)]]) {
    if (widgets.some((w) => w.type === type)) continue; const free = !widgets.some((w) => { const l = w.size === 's' ? 158 : 330, h = w.size === 'l' ? 330 : 158; return w.x < x + 330 && w.x + l > x && w.y < y + 330 && w.y + h > y; });
    const it = addWidget(type, 'l', true); if (free) Object.assign(it, { x, y });
  }
  saveWidgets(quiet);
}
function addWidget(type, size, quiet) {
  const b = disp().bounds, dockB = c().dock.on && c().dock.position === 'bottom' ? dockThick() + dockGap() : 0;
  const it = { id: 'w' + Date.now().toString(36) + widN++, type: String(type), size: ['s', 'm', 'l'].includes(size) ? size : 's', data: {}, ...freeSpot(widgets, size, { w: b.width, h: b.height, top: c().bar.on ? barH() : 0, bottom: dockB }) }; widgets.push(it); saveWidgets(quiet); setTimeout(uncover, 700); return it;
}

// ── Icônes du bureau : un widget ne doit jamais en cacher une. C'est lui qui se décale, les icônes ne bougent pas ──
const iconTop = () => (barOn() && c().bar.hide === 'smart' && c().bar.shiftIcons ? Math.round(barH() * disp().scaleFactor) : 0);
let iconAuto = false, iconTries = {}, iconSaved = null;
const iconFile = () => path.join(app.getPath('userData'), 'icones.json'), iconStay = () => iconSaved || (iconSaved = coffre.read(iconFile(), (x) => x && typeof x === 'object' && !Array.isArray(x)) || {});
/** Hauteur prise par le dock en bas du bureau, en points. */
const dockFoot = () => (dockOn() && c().dock.position === 'bottom' && c().dock.hide !== 'always' ? dockThick() + dockGap() : 0);
// Bureau rangé tout seul par Windows : il suffit de lui donner une hauteur qui s'arrête au-dessus du dock
const shiftIcons = () => native.try('iconsTop', { top: iconTop(), bottom: iconAuto && c().dock.keepIcons ? Math.round(dockFoot() * disp().scaleFactor) + 4 : 0 });
/** Une icône coupée par le bas de l'écran ou cachée par le dock rejoint la case libre la plus proche. */
async function tidyIcons() {
  if (!c().dock.keepIcons) return untidyIcons();
  // Lecture légère d'abord : tant que le bureau et le dock n'ont pas changé, l'Explorateur n'est pas dérangé
  const now = JSON.stringify([await native.try('icons', {}, 5000), disp().bounds, disp().scaleFactor, dockFoot(), c().dock.position, dockOn(), iconTop()]); if (now === tidyIcons.seen) return;
  const g = await native.try('iconGrid', {}, 6000); if (!g || !Array.isArray(g.items) || !c().enabled) return;
  if (!!g.auto !== iconAuto) { iconAuto = !!g.auto; await shiftIcons(); } if (g.auto) { tidyIcons.seen = now; return; }
  const d = disp(), k = d.scaleFactor, b = toPx(d.bounds), o = { x: b.x - g.left, y: b.y - g.top }, side = (p) => (dockOn() && c().dock.position === p && c().dock.hide !== 'always' ? Math.round((dockThick() + dockGap()) * k) : 0), one = screen.getAllDisplays().length < 2;
  const area = { l: o.x + side('left'), r: o.x + b.width - side('right'), t: o.y + (barOn() && c().bar.hide !== 'always' ? Math.round(barH() * k) : 0), b: o.y + b.height - Math.round(dockFoot() * k) };
  const mine = (p) => one || (p.x >= o.x - 10 && p.x < o.x + b.width && p.y >= o.y - 10 && p.y < o.y + b.height), wd = c().widgets.on ? widgets.map((w) => ({ x: o.x + w.x * k, y: o.y + w.y * k, w: (w.size === 's' ? 158 : 330) * k, h: (w.size === 'l' ? 330 : 158) * k })) : [];
  // Windows refuse parfois une place : après deux essais, l'icône est laissée tranquille
  const moves = icones.plan(g, area, mine, wd).filter((m) => (iconTries[m.id + m.from.x + ',' + m.from.y] || 0) < 2); if (!moves.length) { tidyIcons.seen = now; return; }
  const n = await native.try('iconMove', { list: moves.map(({ id, x, y }) => ({ id, x, y })) }, 6000); if (!(n > 0)) { if (n === 0) for (const m of moves) iconTries[m.id + m.from.x + ',' + m.from.y] = 2; return; }
  const mem = iconStay(); for (const m of moves) { const q = m.id + m.from.x + ',' + m.from.y; iconTries[q] = (iconTries[q] || 0) + 1; mem[m.id] = { x: m.x, y: m.y, from: mem[m.id] && mem[m.id].x === m.from.x && mem[m.id].y === m.from.y ? mem[m.id].from : m.from }; }
  coffre.write(iconFile(), mem); log('icônes du bureau remises à l’écran :', moves.length);
}
/** Nacre s'arrête ou l'option est coupée : les icônes déplacées retrouvent leur place, si elle est visible avec la barre de Windows. */
async function untidyIcons() {
  const mem = iconStay(); if (!Object.keys(mem).length) return; const g = await native.try('iconGrid', {}, 1500); if (!g || g.auto) return; const d = disp(), b = toPx(d.bounds), o = { x: b.x - g.left, y: b.y - g.top };
  const l = icones.back(g, mem, { l: o.x, t: o.y, r: o.x + b.width, b: o.y + b.height - Math.round(40 * d.scaleFactor) }); if (l.length) await native.try('iconMove', { list: l }, 1500); iconSaved = {}; iconTries = {}; tidyIcons.seen = ''; coffre.write(iconFile(), iconSaved);
}
let iconBusy = false, crowded = '';
async function deskCheck() { if (!deskCheck.busy && c().enabled && !quitting) { deskCheck.busy = true; try { await tidyIcons(); } finally { deskCheck.busy = false; } } return uncover(); }
async function uncover() {
  if (iconBusy || !c().enabled || !c().widgets.on || !c().widgets.avoid || !alive(W.widgets) || !widgets.length) return; iconBusy = true;
  try {
    const l = await native.try('icons', {}, 5000), b = disp().bounds; if (!Array.isArray(l) || !l.length) return;
    const icons = l.map((r) => toDip(r)).map((r) => ({ x: r.x - b.x, y: r.y - b.y, w: r.width, h: r.height })).filter((r) => r.x < b.width && r.y < b.height && r.x + r.w > 0 && r.y + r.h > 0);
    const area = { w: b.width, h: b.height, top: barOn() ? barH() : 0, bottom: c().dock.on && c().dock.position === 'bottom' ? dockThick() + dockGap() : 0 }; let moved = 0; const stuck = [];
    for (const it of widgets) { const p = clearSpot(it, widgets, icons, area); if (p) { Object.assign(it, p); moved++; } else if (p === false) stuck.push(it.id); }
    if (moved) { log('widgets décalés pour libérer des icônes :', moved); saveWidgets(); }
    const k = stuck.join(); if (k && k !== crowded) hud({ icon: 'widgets', text: 'Un widget cache des icônes', sub: 'Plus assez de place : réduis-le ou retire-le.' }, 5000); crowded = k;
  } finally { iconBusy = false; }
}

// ── Dispositions : panneau affiché quand on glisse une fenêtre vers le haut de l'écran ──
const SN = { w: 98, h: 58, gap: 12, pad: 13 }, snapSize = { width: SN.pad * 2 + LAYOUTS.length * SN.w + (LAYOUTS.length - 1) * SN.gap, height: SN.pad * 2 + SN.h };
const snapBoxes = LAYOUTS.map((l, i) => l.map(([x, y, w, h]) => ({ x: SN.pad + i * (SN.w + SN.gap) + (x / 1000) * SN.w + 1.5, y: SN.pad + (y / 1000) * SN.h + 1.5, w: (w / 1000) * SN.w - 3, h: (h / 1000) * SN.h - 3 })));
let drag = null, dragT;
function startDrag(h) { if (!c().enabled || !c().windows.layouts || overlay) return; drag = { h, hot: null, open: false }; send(W.capsule, 'hold', true); clearInterval(dragT); dragT = setInterval(trackDrag, 33); clearTimeout(idles.snap); if (!alive(W.snap)) { const w = (W.snap = make('snap', 'snap.html', { focusable: false })); top(w); w.setIgnoreMouseEvents(true); } }
function trackDrag() {
  if (!drag) return clearInterval(dragT); const b = disp().bounds, p = screen.getCursorScreenPoint(), o = { x: b.x + Math.round((b.width - snapSize.width) / 2), y: b.y + 34, ...snapSize };
  const inTop = p.x >= b.x && p.x < b.x + b.width && p.y >= b.y && p.y < b.y + 26, near = p.x > o.x - 60 && p.x < o.x + o.width + 60 && p.y >= b.y && p.y < o.y + o.height + 46;
  if (!drag.open && inTop) { drag.open = true; place(W.snap, o); send(W.snap, 'scene', scene(W.snap)); send(W.snap, 'snap', { boxes: snapBoxes, hot: null }); W.snap.showInactive(); W.snap.moveTop(); }
  else if (drag.open && !near) { drag.open = false; drag.hot = null; send(W.snap, 'snap', null); setTimeout(() => (!drag || !drag.open) && alive(W.snap) && W.snap.hide(), 170); }
  if (!drag.open) return; let hot = null; snapBoxes.forEach((l, i) => l.forEach((r, j) => { if (p.x - o.x >= r.x - 3 && p.x - o.x <= r.x + r.w + 3 && p.y - o.y >= r.y - 3 && p.y - o.y <= r.y + r.h + 3) hot = [i, j]; }));
  if (String(hot) !== String(drag.hot)) { drag.hot = hot; send(W.snap, 'snap', { boxes: snapBoxes, hot }); }
}
async function endDrag(h) { const d = drag; drag = null; rest('snap'); send(W.capsule, 'hold', false); clearInterval(dragT); if (alive(W.snap) && W.snap.isVisible()) { send(W.snap, 'snap', null); setTimeout(() => !drag && alive(W.snap) && W.snap.hide(), 170); } if (d && d.h === h && d.open && d.hot) { await sleep(70); await useLayout(h, d.hot[0], d.hot[1]); } }
const fracOf = (i, j) => 'frac:' + LAYOUTS[i][j].join(',');
const snapTo = (h, i, j) => onTarget('snap', { hwnd: h, zone: fracOf(i, j), gap: Math.round(c().windows.gap * disp().scaleFactor) });
async function useLayout(h, i, j) {
  if (!LAYOUTS[i] || !LAYOUTS[i][j] || !(await snapTo(h, i, j)) || !c().windows.assist) return;
  const rest = LAYOUTS[i].map((_, k) => k).filter((k) => k !== j), others = wins.filter((w) => w.hwnd !== h); if (!rest.length || !others.length) return;
  await sleep(260); openOverlay('fill', { layout: i, rest, wins: others.slice(0, 12).map((w) => { const it = model.items.find((x) => x.windows.some((y) => y.hwnd === w.hwnd)) || {}; return { hwnd: w.hwnd, title: w.title, icon: it.art || it.icon || null, glyph: it.glyph || (it.icon ? null : 'window') }; }) });
}

// ── Fichiers récents, pour le menu démarrer ──
async function recents() {
  if (native.mock) return [['Rapport de décembre.docx', 'C:\\Documents\\Rapport de décembre.docx'], ['Photo plage.jpg', 'C:\\Images\\Photo plage.jpg'], ['Budget 2027.xlsx', 'C:\\Documents\\Budget 2027.xlsx'], ['Notes.txt', 'C:\\Bureau\\Notes.txt']].map(([name, p]) => ({ name, path: p, dir: path.win32.dirname(p) }));
  const out = [];
  try {
    const dir = app.getPath('recent'), l = []; for (const n of await fs.promises.readdir(dir)) if (/\.lnk$/i.test(n)) { const t = await fs.promises.stat(path.join(dir, n)).catch(() => null); if (t) l.push([n, t.mtimeMs]); }
    for (const [n] of l.sort((a, b) => b[1] - a[1]).slice(0, 24)) {
      let t; try { t = shell.readShortcutLink(path.join(dir, n)).target; } catch { continue; }
      if (!t || /^\\\\/.test(t)) continue; const st = await fs.promises.stat(t).catch(() => null); if (!st || !st.isFile()) continue; // un partage réseau absent bloquerait la lecture
      out.push({ name: path.basename(t), path: t, dir: path.dirname(t) }); if (out.length === 6) break;
    }
  } catch { /* historique désactivé dans Windows */ }
  return out;
}
/** Applications du menu : les épinglées, ou à défaut celles du dock puis les plus utilisées. */
function startPins() {
  const k = c().start.pins; if (k) return k.map(appById).filter(Boolean); const o = []; const add = (a) => { if (a && !isHidden(a) && !o.includes(a)) o.push(a); };
  (c().dock.pins || []).forEach((p) => add(appById(p.id))); Object.entries(uses).filter(([x]) => x.startsWith('app:')).sort((a, b) => b[1] - a[1]).forEach(([x]) => add(appById(x.slice(4)))); visibleApps().forEach((a) => o.length < 18 && add(a)); return o.slice(0, 18);
}

let hudT, volAt = 0;
function hud(d, ms = 1500) {
  if (c().general.hud && c().enabled && alive(W.capsule)) return void send(W.capsule, 'event', { ...d, ms: Math.max(ms, 1700) });
  if (!c().general.hud || !alive(W.hud)) return;
  send(W.hud, 'scene', scene(W.hud)); send(W.hud, 'hud', d); W.hud.showInactive(); W.hud.moveTop();
  clearTimeout(hudT); hudT = setTimeout(() => { send(W.hud, 'hud', null); hudT = setTimeout(() => alive(W.hud) && W.hud.hide(), 260); }, ms);
}

// ───────────────────────── Actions ─────────────────────────
const label = (id) => (ACTIONS.find((a) => a.id === id) || {}).label;
async function nextWallpaper() {
  const k = c().wallpaper, all = [...WALLS.filter(openWall).map((w) => ({ name: w.name, cat: w.cat, set: { kind: 'shader', id: w.id, palette: null } })), ...PHOTOS.map((p) => ({ name: p.name, cat: p.cat, set: { kind: 'file', file: 'photo:' + p.id } })), ...library.list().map((m) => ({ name: m.name, cat: m.cat, mine: true, set: { kind: 'file', file: m.file } }))];
  const l = all.filter((x) => !k.rotateCat || (k.rotateCat === '@mine' ? x.mine : x.cat === k.rotateCat)), pool = l.length ? l : all;
  const i = pool.findIndex((x) => x.set.kind === k.kind && (k.kind === 'shader' ? x.set.id === k.id : x.set.file === k.file)), w = pool[(i + 1) % pool.length];
  setConfig({ wallpaper: w.set }); hud({ icon: 'image', text: w.name, sub: w.cat });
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
    case 'spotlight': case 'control': case 'launchpad': case 'calendar': case 'layouts': case 'sound': case 'network': case 'bluetooth': case 'battery': return openOverlay(id);
    case 'tray': return openOverlay('tray');
    case 'winx': return openWinX(arg);
    case 'taskbar-menu': return popMenu([...traylib.taskbar(wins.length > 0), ...(barOn() && arg && !arg.up ? [0, { t: 'Ranger la barre du haut…', act: ['bar-range'] }] : [])], arg);
    case 'bar-range': return api['bar-range'](true);
    case 'open-win': { const o = traylib.OPEN[arg]; if (!o) return; if (/^ms-/.test(o[1])) return openUri(o[1]); return native.try('open', { file: o[1], args: o[2] || '', admin: !!o[3] }, 60000); }
    case 'win-do': closeOverlay(false); await sleep(200); return native.try('shell', { what: arg });
    case 'logoff': if (await confirmPower('Se déconnecter de', 'Enregistre ton travail avant de continuer.')) exec('shutdown.exe', ['/l']); return;
    case 'start': return openOverlay(c().start.style === 'full' ? 'launchpad' : 'start');
    case 'widgets': closeOverlay(false); return openSettings('widgets');
    case 'toggle-widgets': return setConfig({ widgets: { on: !c().widgets.on } });
    case 'veille': return startVeille(true);
    case 'lock-image': return lockImage(true);
    case 'restore-all': return restoreAll();
    case 'airplane': { const on = ['wifi', 'bluetooth'].some((k) => status[k] && status[k].on); for (const k of ['wifi', 'bluetooth']) if (status[k] && status[k].available) { const x = await native.try('radio', { kind: k, on: !on }); if (x) status[k] = x; } broadcast('status', status); return refreshNet(); }
    case 'settings': closeOverlay(false); return openSettings(arg);
    case 'toggle-dock': return setConfig({ dock: { on: !c().dock.on } });
    case 'toggle-bar': return setConfig({ bar: { on: !c().bar.on } });
    case 'wallpaper-next': return nextWallpaper();
    case 'wallpaper-set': { const w = WALLS.find((x) => x.id === arg); if (w && openWall(w)) { setConfig({ wallpaper: { kind: 'shader', id: w.id, palette: null } }); hud({ icon: 'image', text: w.name }); } return; }
    case 'taskbar-peek': return peekTaskbar(typeof arg === 'number' ? arg : undefined);
    case 'app': return launch(appById(arg) || (arg && /\.exe$/i.test(arg) ? { exe: arg, name: base(arg) } : null));
    case 'open': if (arg) { const e = await shell.openPath(arg); if (e) hud({ icon: 'folder', text: 'Introuvable : ' + base(arg) }); } return;
    case 'url': { if (!arg) return; const u = /^[a-z][a-z0-9+.-]*:/i.test(arg) ? arg : 'https://' + arg; return openUri(u); }
    case 'run': if (arg && !native.mock) spawn(arg, { shell: true, detached: true, stdio: 'ignore', windowsHide: false }).unref(); return;
    case 'snap': return onTarget('snap', { hwnd: target, zone: arg || 'left', gap: Math.round(c().windows.gap * disp().scaleFactor) });
    case 'win-min': return target && minimize(target);
    case 'win-max': return target && onTarget('toggleMax', { hwnd: target });
    case 'win-close': return target && onTarget('close', { hwnd: target });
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
    case 'capture': hold = Date.now() + 6000; for (const w of [W.bar, W.dock, W.capsule]) veil(w, false); closeOverlay(false); await sleep(200); return openUri('ms-screenclip:');
    case 'record': closeOverlay(true); await sleep(250); return native.try('keys', { combo: 'Win+Alt+R' });
    case 'project': closeOverlay(false); return exec('DisplaySwitch.exe', []);
    case 'notifications': seenNote = Date.now(); openOverlay('notifs'); readNotes(true).then(pushNotes); return;
    case 'notifications-win': closeOverlay(false); await sleep(120); return native.try('keys', { combo: Number((process.getSystemVersion() || '').split('.')[2]) >= 22000 ? 'Win+N' : 'Win+A' });
    case 'trash-open': return exec('explorer.exe', ['shell:RecycleBinFolder']);
    case 'trash-empty': trash = (await native.try('emptyTrash', {}, 120000)) || trash; return pushDock();
    case 'lock': return native.try('lock');
    case 'sleep': return native.try('sleep');
    case 'restart': if (await confirmPower('Redémarrer', 'Enregistre ton travail avant de continuer.')) exec('shutdown.exe', ['/r', '/t', '0']); return;
    case 'shutdown': if (await confirmPower('Éteindre', 'Enregistre ton travail avant de continuer.')) exec('shutdown.exe', ['/s', '/t', '0']); return;
    case 'update': openSettings('general'); return updRun(true);
    case 'quit': return app.quit();
    default: if (pro && pro.act && String(id).startsWith('pro-')) return pro.act(id, arg); log('action inconnue', id);
  }
}
let peekT;
function peekTaskbar(ms = 10000) {
  if (c().general.taskbar !== 'hide') return;
  peek = true; native.try('taskbar', { hide: false }); if (alive(W.dock)) W.dock.hide();
  clearTimeout(peekT); peekT = setTimeout(() => { peek = false; if (c().enabled) { native.try('taskbar', { hide: c().general.taskbar === 'hide' }); showBar(W.dock); } }, ms);
}

// ───────────────────────── Mises à jour ─────────────────────────
let updater, installing = null, told = '', updAt = 0;
const updAuto = () => c().general.updates === 'auto';
/** Installée pour tous les utilisateurs, Nacre a besoin de l'accord de Windows : jamais sans un clic. */
const ownFolder = () => { try { const f = path.join(path.dirname(process.execPath), '.nacre-essai'); fs.writeFileSync(f, ''); fs.unlinkSync(f); return true; } catch { return false; } };
const updView = () => ({ ...updater.s, current: app.getVersion(), metered: !!(status.link && status.link.metered), failed: updater.failed() });
function updTell(title, text) { note({ app: 'Nacre', icon: 'download', title, text, go: 'general' }); hud({ icon: 'download', text: title, sub: text, bell: true, note: { go: 'general' } }, 6000); }
/** Vérifie, puis télécharge si c'est permis. `asked` : l'utilisateur vient de cliquer. */
async function updRun(asked, get) {
  if (!asked && c().general.updates === 'off') return; updAt = Date.now();
  if (updater.s.phase !== 'ready' && !(get && updater.rel)) await updater.check();
  if (!updater.rel) return;
  const v = updater.rel.version, size = Math.round(updater.rel.size / 1e6), limited = !!(status.link && status.link.metered);
  if (get || (updAuto() && !limited && !updater.failed())) await updater.download();
  const ready = updater.s.phase === 'ready', key = v + ready; if (asked || told === key || updater.s.phase === 'error') return; told = key;
  updTell(ready ? `Nacre ${v} est prête` : `Nacre ${v} est disponible`, ready ? (updAuto() && ownFolder() ? 'Clique pour l’installer, ou laisse-la s’installer pendant ton absence.' : 'Clique pour l’installer.') : limited ? `Connexion limitée : clique pour la télécharger (${size} Mo).` : 'Clique pour voir les nouveautés.');
}
/** Ferme Nacre et laisse l'installeur faire le reste. `reopen` : Nacre se rouvre ensuite. */
function updInstall(reopen) {
  if (!WIN || !app.isPackaged || installing || quitting) return false; const f = updater.take(); if (!f) return false;
  installing = { f, args: ['--updated', '/S', ...(reopen ? ['--force-run'] : [])] }; log('mise à jour vers', updater.rel.version); if (reopen) app.quit(); return true;
}
/** Installation automatique : seulement si personne n'utilise le PC, et si rien n'est en cours. */
async function updIdle() {
  if (updater.s.phase === 'error' && Date.now() - updAt > 30 * 60000) return updRun(false);
  if (Date.now() - updAt > 6 * 3600000) return updRun(false);
  if (updater.s.phase !== 'ready' || !updAuto() || updater.failed() || powerMonitor.getSystemIdleTime() < 600 || (fg && fg.fullscreen) || (lastMedia && lastMedia.playing) || timer.view().state === 'run' || powerMonitor.isOnBatteryPower() || !ownFolder()) return;
  if (veille.length && c().veille.lock) { await native.try('lock'); await sleep(900); }
  updInstall(true);
}
function startUpdates() {
  updater = new Updater({ dir: path.join(app.getPath('userData'), 'maj'), version: app.getVersion(), fetch: (u, o) => require('electron').net.fetch(u, o), log: (l) => log('mise à jour', l), change: () => { send(W.settings, 'update', updView()); if (updater && updater.s.phase !== startUpdates.was) { startUpdates.was = updater.s.phase; refreshTray(); } } });
  const r = updater.begin();
  if (r) setTimeout(() => (r === 'ok' ? updTell(`Nacre ${app.getVersion()} est installée`, 'Tout est à jour.') : updTell('La mise à jour n’a pas abouti', 'Clique pour réessayer.')), 5000);
  if (WIN && app.isPackaged) { setTimeout(() => updRun(false), 45000); setInterval(updIdle, 60000); }
}

// ───────────────────────── Écran de veille ─────────────────────────
let library, veille = [], veilleAt = 0;
function startVeille(asked) {
  if (veille.length || !c().enabled) return; closeOverlay(false); veilleAt = Date.now();
  const fond = pro ? pro.verrou() : null; for (const [i, d] of screen.getAllDisplays().entries()) {
    const w = make('veille' + i, 'veille.html', { transparent: false, backgroundColor: '#05070d', focusable: true, enableLargerThanScreen: true, ...round(d.bounds) }); w.nacreDisplay = d; w.fond = fond && fond.fond; W['veille' + i] = w; veille.push(w); top(w);
    w.once('ready-to-show', () => { if (!alive(w)) return; w.setBounds(round(d.bounds)); w.show(); w.moveTop(); if (!i) w.focus(); send(w, 'scene', scene(w)); });
  }
  if (!asked) log('veille');
}
/** Au premier mouvement, l'écran de veille s'efface ; si l'option est active, Windows verrouille d'abord la session. */
async function stopVeille() {
  if (!veille.length || Date.now() - veilleAt < 900) return; const l = veille; veille = [];
  if (c().veille.lock) { await native.try('lock'); await sleep(700); }
  l.forEach((w) => send(w, 'bye')); await sleep(320); l.forEach(drop); updateCover(); pollPointer();
}
function watchIdle() {
  const k = c().veille; if (!c().enabled || !k.on || veille.length || (fg && fg.fullscreen) || (k.media && lastMedia && lastMedia.playing)) return;
  if (powerMonitor.getSystemIdleTime() >= Math.max(1, k.delay) * 60) startVeille(false);
}
/** Copie le fond actuel sur l'écran de verrouillage de Windows. */
let lockT, lastLock = '';
async function lockImage(asked) {
  const k = c().wallpaper, key = JSON.stringify([k.kind, k.id, k.palette, k.file]); if (!asked && key === lastLock) return; let f = null;
  const p = k.kind === 'file' && /^photo:/.test(k.file) ? path.join(__dirname, '../ui/photos', k.file.slice(6) + '.jpg') : k.file, dir = app.getPath('userData');
  try {
    let img; if (k.kind === 'file' && /\.(jpe?g|png|bmp)$/i.test(p)) img = nativeImage.createFromBuffer(await fs.promises.readFile(p)); else if (walls[0] && alive(walls[0])) img = await walls[0].webContents.capturePage();
    if (!img || img.isEmpty()) throw new Error('image indisponible');
    for (const n of await fs.promises.readdir(dir)) if (/^verrouillage-\d+\.jpg$/.test(n)) fs.promises.unlink(path.join(dir, n)).catch(() => {});
    f = path.join(dir, `verrouillage-${Date.now()}.jpg`); await fs.promises.writeFile(f, img.toJPEG(92));
  } catch (e) { log('verrouillage', e.message); }
  const ok = f && (await native.try('lockImage', { path: f }, 9000)); if (ok) lastLock = key;
  if (asked) hud(ok ? { icon: 'lock', text: 'Écran de verrouillage changé' } : { icon: 'lock', text: 'Windows a refusé cette image' }, 2600); return !!ok;
}

// ───────────────────────── Raccourcis clavier ─────────────────────────
let shortcutState = {}, suspended = false;
/** Fenêtre fermée pendant qu'on choisissait des touches : les raccourcis reprennent. */
function endRecording() { if (suspended) { suspended = false; registerShortcuts(); } }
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
    let ok = false; try { ok = globalShortcut.register('Control+Shift+Q', () => app.quit()); } catch { /* déjà pris */ }
    if (!ok) try { globalShortcut.register('Control+Alt+Shift+Q', () => app.quit()); } catch { /* déjà pris */ }
  }
  send(W.settings, 'shortcut-state', shortcutState);
}

// ───────────────────────── Réglages ─────────────────────────
let applyT;
/** Change la vitesse sans faire sauter l'image. */
function syncClock() { const v = c().wallpaper.speed, n = Date.now(); if (v !== clock.speed) { clock.base += ((n - clock.at) / 1000) * clock.speed; clock.at = n; clock.speed = v; } }
function setConfig(p) {
  if (pro) { p = pro.allow(p); if (!p) return; }
  const before = JSON.stringify([c().shortcuts, c().enabled]);
  cfg.set(p); syncClock(); onConfig(before !== JSON.stringify([c().shortcuts, c().enabled]));
}
function onConfig(now) {
  broadcast('config', c()); layout(); if (pro && pro.sync) pro.sync();
  if (WIN && app.isPackaged) app.setLoginItemSettings({ openAtLogin: c().general.autostart, args: ['--demarrage'] });
  clearTimeout(applyT); applyT = setTimeout(() => apply().catch((e) => log('apply', e.stack)), now ? 0 : 160);
  scheduleRotate(); refreshTray(); if (hist && !c().general.noteHistory) hist.wipe();
  if (c().veille.lockImage && c().enabled) { clearTimeout(lockT); lockT = setTimeout(() => lockImage(false), 4000); }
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
  W.settings.on('closed', endRecording);
  W.settings.once('ready-to-show', () => { if (!alive(W.settings)) return; W.settings.center(); W.settings.show(); if (typeof page === 'string') send(W.settings, 'goto', page); });
}
function refreshTray() {
  if (!tray) return;
  tray.setContextMenu(Menu.buildFromTemplate([
    { label: 'Réglages de Nacre', click: () => openSettings() },
    { label: c().enabled ? 'Désactiver et revenir à Windows' : 'Activer Nacre', click: () => setConfig({ enabled: !c().enabled, welcomed: true }) },
    { type: 'separator' }, { label: 'Rouvrir toutes les fenêtres réduites', click: restoreAll }, { label: 'Montrer la barre des tâches (20 s)', click: () => peekTaskbar(20000) },
    { type: 'separator' }, updater && updater.s.phase === 'ready' ? { label: `Installer Nacre ${updater.rel.version}`, click: () => updInstall(true) } : { label: 'Rechercher une mise à jour', click: () => act('update') }, { label: 'Quitter Nacre', click: () => app.quit() }
  ]));
}

// ── Fréquence d'utilisation, pour classer les résultats ──
let uses = {};
const usesFile = () => path.join(app.getPath('userData'), 'usage.json');
function countUse(k) { uses[k] = (uses[k] || 0) + 1; try { fs.writeFileSync(usesFile(), JSON.stringify(uses)); } catch { /* sans gravité */ } }

async function search(q) {
  const s = c().search, out = []; q = q.trim(); if (!q) {
    const top = Object.entries(uses).filter(([k]) => k.startsWith('app:')).sort((a, b) => b[1] - a[1]).map(([k]) => appById(k.slice(4))).filter(Boolean).slice(0, 5);
    return Promise.all(top.map(async (a) => ({ kind: 'app', group: 'Récents', title: a.name, sub: 'Application', id: a.id, ...(await pic(a)) })));
  }
  if (s.calc) { const v = calc(q); if (v !== null) out.push({ kind: 'calc', group: 'Calcul', title: v.toLocaleString('fr-FR', { maximumFractionDigits: 10 }), sub: q, value: String(v), glyph: 'calc', s: 200 }); }
  if (s.web && isUrl(q)) out.push({ kind: 'url', group: 'Web', title: q, sub: 'Ouvrir le site', url: q, glyph: 'globe', s: 120 });
  // Un outil masqué n'apparaît que si on tape vraiment son nom
  const ap = apps.map((a) => ({ a, s: isHidden(a) && !(q.length > 3 && score(q, a.name) >= 85) ? 0 : score(q, a.name) })).filter((x) => x.s > 0).map((x) => ({ ...x, s: x.s + Math.min(25, (uses['app:' + x.a.id] || 0) * 2.5) })).sort((x, y) => y.s - x.s).slice(0, 6);
  for (const { a, s: sc } of ap) out.push({ kind: 'app', group: 'Applications', title: a.name, sub: isHidden(a) ? 'Outil masqué' : wins.some((w) => matches(a, w)) ? 'Application · ouverte' : 'Application', id: a.id, ...(await pic(a)), s: sc });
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
const MENU_KEYS = { undo: 'Ctrl+Z', redo: 'Ctrl+Y', cut: 'Ctrl+X', copy: 'Ctrl+C', paste: 'Ctrl+V', all: 'Ctrl+A', find: 'Ctrl+F', new: 'Ctrl+N', open: 'Ctrl+O', save: 'Ctrl+S', print: 'Ctrl+P', tab: 'Ctrl+T', closeTab: 'Ctrl+W', full: 'F11', newWindow: 'Ctrl+N', newFolder: 'Ctrl+Shift+N', selectAddress: 'Ctrl+L', back: 'Alt+Left', forward: 'Alt+Right', reopen: 'Ctrl+Shift+T', history: 'Ctrl+H', zoomReset: 'Ctrl+0', zoomIn: 'Ctrl+Plus', zoomOut: 'Ctrl+Minus', reload: 'F5' };
// ── Annuler : l'état d'avant chaque changement fait dans les réglages. Un curseur qu'on fait glisser ne compte qu'une fois ──
const undos = []; let undoKey = '', undoAt = 0;
function keepUndo(key) {
  const now = Date.now(); if (key && key === undoKey && now - undoAt < 1500) { undoAt = now; return; } undoKey = key; undoAt = now; if (/^(enabled|welcomed)/.test(key)) return;
  undos.push(JSON.stringify(c())); if (undos.length > 40) undos.shift(); setTimeout(() => send(W.settings, 'undo', undos.length), 0);
}
const FOLDERS = { home: 'home', desktop: 'desktop', documents: 'documents', downloads: 'downloads', pictures: 'pictures', music: 'music', videos: 'videos' };
const api = {
  pret: (_a, w) => { w.pret = true; w.muette = 0; const l = [...w.garde]; w.garde.clear(); for (const [ch, d] of l) send(w, ch, d); },
  boot: (_a, w) => { for (const k of ['scene', 'config', 'status', 'fg', 'dock', 'shortcut-state', 'pro', 'vu']) w.garde.delete(k); return { pro: pro ? pro.view() : null, scene: scene(w), actions: ACTIONS, zones: ZONES, layouts: LAYOUTS, walls: WALLS, status, fg, model, shortcutState, vu: w.isVisible() && !w.isMinimized(), version: app.getVersion(), mock: native.mock, engines: Object.entries(ENGINES).map(([k, v]) => [k, v[0]]) }; },
  set: (p) => { keepUndo(Object.keys(p || {}).map((k) => k + '.' + Object.keys((p[k] && typeof p[k] === 'object' && !Array.isArray(p[k]) && p[k]) || {})).join()); setConfig(p); return c(); },
  undo: () => { const u = undos.pop(); if (!u) return 0; undoKey = ''; let p = JSON.parse(u); for (const k of ['v', 'enabled', 'welcomed', 'tour']) delete p[k]; if (pro) p = pro.allow(p) || {}; cfg.set(p); syncClock(); onConfig(true); return undos.length + 1; },
  'undo-count': () => undos.length,
  /** Ce que Nacre utilise vraiment, tous ses processus réunis. */
  usage: () => { const m = app.getAppMetrics(), n = os.cpus().length || 1; return { cpu: Math.round((m.reduce((a, x) => a + x.cpu.percentCPUUsage, 0) ) * 10) / 10, ram: Math.round(m.reduce((a, x) => a + (x.memory.privateBytes || x.memory.workingSetSize), 0) / 1024), cores: n, total: Math.round(os.totalmem() / 1073741824), battery: powerMonitor.isOnBatteryPower() }; },
  act: ({ id, arg }) => act(id, arg),
  'dock-click': ({ key, mod }) => clickItem(key, mod),
  'dock-rects': (r) => { dockRects = r; updateCover(); },
  apercu: (key) => (key ? openApercu(key) : undefined), 'apercu-do': ({ hwnd: h, op }) => useApercu(h, op),
  'dock-mouse': (over) => souris.dit('dock', over), 'dock-tient': (v) => { tient.dock = !!v; }, 'widgets-tient': (v) => { tient.widgets = !!v; }, 'capsule-rect': (x) => { capRect = x; },
/** Nouvel ordre, de gauche à droite. Une application ouverte posée parmi les autres est gardée ; « Applications » se place aussi. */
  'dock-order': (keys) => {
    const old = c().dock.pins || [], id = (p) => p.id || p.exe, l = [], at = keys.indexOf('@apps');
    for (const k of keys) { const p = old.find((x) => id(x) === k) || pinOf(k); if (p && !l.includes(p)) l.push(p); }
    setConfig({ dock: { pins: [...l, ...old.filter((x) => !l.includes(x))], ...(at < 0 ? {} : { appsAt: at }) } });
  },
  pin: ({ key, on }) => {
    const pins = c().dock.pins || [];
    if (!on) { const n = pins.findIndex((p) => (p.id || p.exe) === key), at = c().dock.appsAt; return void setConfig({ dock: { pins: pins.filter((p) => (p.id || p.exe) !== key), appsAt: n >= 0 && n < at ? at - 1 : at } }); }
    if (pins.some((p) => (p.id || p.exe) === key)) return;
    const p = pinOf(key); if (p) setConfig({ dock: { pins: [...pins, p] } });
  },
  menu: ({ items, x, y, up, side }, w) => { const b = w.getBounds(), d = disp().bounds; return openOverlay('menu', { items, x: x + b.x - d.x, y: y + b.y - d.y, up, side, force: true }); },
  popover: ({ view, data }, w) => { const b = w.getBounds(), d = disp().bounds, k = data || {}; return openOverlay(view, { ...k, x: (k.x || 0) + b.x - d.x, up: w === W.dock }); },
  photos: () => PHOTOS.map((p) => ({ ...p, url: pathToFileURL(path.join(__dirname, '../ui/photos/v', p.id + '.jpg')).href })),
  mine: () => library.view(),
  'mine-add': async (cat) => {
    const o = { properties: ['openFile', 'multiSelections'], filters: [{ name: 'Images et vidéos', extensions: ['jpg', 'jpeg', 'png', 'webp', 'gif', 'bmp', 'avif', 'mp4', 'webm', 'mkv', 'mov'] }] }, r = await (alive(W.settings) ? dialog.showOpenDialog(W.settings, o) : dialog.showOpenDialog(o));
    if (r.canceled) return null; return library.add(r.filePaths, cat);
  },
  'mine-del': (id) => { const m = library.list().find((x) => x.id === id); if (m && c().wallpaper.kind === 'file' && c().wallpaper.file === m.file) setConfig({ wallpaper: { kind: 'shader' } }); return library.remove(id); },
  'mine-cat': ({ id, cat }) => library.move(id, cat),
  'veille-stop': () => stopVeille(),
  'veille-boot': () => { const w = widgets.find((x) => x.type === 'meteo'); return { verrou: pro ? pro.verrou() : null, media: lastMedia, city: c().veille.weather && w ? w.data.ville || 'auto' : null }; },
  feed: ({ kind, arg }) => (pro && String(kind).startsWith('pro-') ? pro.feed(kind, arg) : feeds.get(kind, arg)),
  timer: ({ op, min } = {}) => (op ? timer.op(op, min) : timer.view()),
  widgets: () => widgets,
  'widget-add': ({ type, size }) => { if (String(type).startsWith('pro-') && !(pro && pro.ok)) return null; if (widgets.length >= MAXW) { hud({ icon: 'widgets', text: `${MAXW} widgets au maximum`, sub: 'Retires-en un pour en ajouter un autre.' }, 3500); return null; } const it = addWidget(type, size); if (!c().widgets.on) setConfig({ widgets: { on: true } }); else apply(); return it; },
  'widget-set': ({ id, patch: p, quiet }) => { const it = widgets.find((x) => x.id === id); if (!it || !p) return; for (const k of ['x', 'y']) if (Number.isFinite(p[k])) it[k] = p[k]; if (['s', 'm', 'l'].includes(p.size)) it.size = p.size; if ('x' in p || 'size' in p) setTimeout(uncover, 120); if (p.data && typeof p.data === 'object') it.data = { ...it.data, ...p.data }; saveWidgets(quiet); },
  'widget-del': (id) => { widgets = widgets.filter((x) => x.id !== id); saveWidgets(); if (!widgets.length) apply(); },
  'widget-photo': async (id) => { const f = await api['pick-file']('photo'); if (f) api['widget-set']({ id, patch: { data: { url: pathToFileURL(f).href } } }); return !!f; },
  depart: () => { keepUndo('depart'); startWidgets(); setConfig({ wallpaper: { on: true, kind: 'shader', id: 'onde', palette: null }, widgets: { on: true } }); },
  'goto-pro': () => openSettings('pro'),
  'widget-edit': (id) => { send(W.widgets, 'widget-edit', id); },
  tray: async () => ({ list: await readTray(), pins: c().tray.pins, old: Number((process.getSystemVersion() || '').split('.')[2]) >= 22000 }),
  'tray-click': async ({ hwnd: h, uid, how }) => { await closeOverlay(false); await sleep(60); const ok = await native.try('trayClick', { hwnd: h, uid, how, direct: c().tray.direct }, 5000); if (!ok) hud({ icon: 'info', text: 'Cette icône n’est plus là' }); setTimeout(readTray, 1500); },
  'tray-pin': ({ key, on }) => { setConfig({ tray: { pins: on ? [...c().tray.pins.filter((k) => k !== key), key].slice(-6) : c().tray.pins.filter((k) => k !== key) } }); return readTray(); },
  ctx: ({ kind, x, y, up, side }, w) => { const b = w.getBounds(), d = disp().bounds; return act(kind === 'winx' ? 'winx' : 'taskbar-menu', { x: x + b.x - d.x, y: y + b.y - d.y, up, side }); },
  /** Rangement de la barre : elle reste à l'écran, et la capsule s'efface pour laisser la place. */
  'bar-range': async (v) => { closeOverlay(false); if (!c().bar.on) setConfig({ bar: { on: true } }); rangeBarre = !!v; if (v && !barOn()) { hud({ icon: 'bar', text: 'La barre est dans le dock', sub: 'Choisis le dock Classique pour la ranger.' }, 3500); rangeBarre = false; return false; } await sleep(alive(W.bar) ? 60 : 900); syncCapsule(true); pollPointer(); send(W.bar, 'bar-range', rangeBarre); if (v) hud({ icon: 'bar', text: 'Glisse les éléments', sub: 'Un clic cache ou remet. Puis Terminé.' }, 3600); return true; },
  /** Icônes choisies sur le bureau : Windows ne donne pas toujours les fichiers quand on en glisse plusieurs à la fois. */
  'bureau-choix': async () => { const l = await native.try('deskSelection', {}, 4000); return Array.isArray(l) ? l.filter((p) => typeof p === 'string') : []; },
  'bar-origine': () => setConfig({ bar: { left: [...DEFAULTS.bar.left], right: [...DEFAULTS.bar.right] } }),
  'widgets-mouse': (v) => souris.dit('widgets', v),
  'widgets-type': (on) => { const w = W.widgets; if (!alive(w)) return; if (on) { w.setFocusable(true); w.setSkipTaskbar(true); w.focus(); } else w.blur(); },
  'capsule-mouse': (v) => souris.dit('capsule', v),
  'capsule-boot': () => ({ media: lastMedia, timer: timer.view() }),
  notes: () => ({ ok: notesOk, list: allNotes().map(withIcon) }),
  update: () => updView(), 'update-check': async () => { await updRun(true); return updView(); }, 'update-get': async () => { await updRun(true, true); return updView(); }, 'update-install': () => updInstall(true),
  'update-page': () => openUri('https://github.com/issadjiga89-crypto/application-windows-de-personnalisation/releases/latest'),
  'note-clear': async (id) => { const w = id && hist && hist.list.find((x) => x.id === id); if (!id) notes = []; else notes = notes.filter((x) => x.id !== id); if (hist && (!id || w)) hist.remove(id || null); pushNotes(); if (noteWay === 'windows' && (!id || w)) await native.try('notifClear', { id: w ? w.win : 0 }); },
  'note-open': (n) => { if (n && n.go === 'general') { closeOverlay(false); return openSettings('general'); } const a = n && n.aumid && apps.find((x) => x.id.toLowerCase() === n.aumid.toLowerCase()); closeOverlay(false); if (n && n.folder) return api.folder(n.folder); if (a) { const w = wins.find((x) => matches(a, x)); return w ? activate(w) : launch(a); } },
  start: async () => ({ pins: startPins().map(appView), recents: c().start.recents ? await recents() : [], user: require('os').userInfo().username }),
  'start-pin': ({ id, on }) => { const l = startPins().map((a) => a.id).filter((x) => x !== id); setConfig({ start: { pins: on ? [...l, id].slice(0, 24) : l } }); },
  layout: async ({ i, j }) => { const h = fg && fg.app ? fg.hwnd : 0; await closeOverlay(false); if (h) return useLayout(h, i, j); hud({ icon: 'window', text: 'Aucune fenêtre active' }); },
  fill: ({ hwnd: h, layout: i, cell }) => snapTo(h, i, cell),
  'wifi-list': async (scan) => { try { return await native.call('wifiList', { scan: !!scan }, 12000); } catch (e) { return { err: /localisation/.test(e.message) ? 'localisation' : /sans-carte/.test(e.message) ? 'carte' : 'autre' }; } },
  'wifi-connect': async ({ ssid, key }) => { const r = await native.try('wifiConnect', { ssid, key }, 25000); refreshNet(); return r || 'refus'; },
  'wifi-disconnect': async () => { const r = await native.try('wifiDisconnect'); setTimeout(refreshNet, 800); return r; },
  'bt-list': () => native.try('btList', {}, 9000),
  power: () => native.try('power'), 'power-set': ({ k, v }) => native.try('powerSet', { k, v }), 'power-mode': (mode) => native.try('powerMode', { mode }),
  close: (refocus) => closeOverlay(refocus !== false),
  'menu-key': async (k) => { const h = fg && fg.app ? fg.hwnd : 0; await closeOverlay(false); if (!h || !MENU_KEYS[k]) return; if ((await onTarget('keysTo', { hwnd: h, combo: MENU_KEYS[k] })) === false) hud({ icon: 'keyboard', text: 'La fenêtre n’a pas répondu' }); },
  'desk-do': (op) => deskDo(String(op)),
  'new-text': async () => { await closeOverlay(false); const d = app.getPath('desktop'); let n = 'Nouveau document texte.txt'; for (let i = 2; fs.existsSync(path.join(d, n)); i++) n = `Nouveau document texte (${i}).txt`; try { fs.writeFileSync(path.join(d, n), '', { flag: 'wx' }); hud({ icon: 'text', text: 'Document créé sur le bureau', sub: n }); } catch (e) { log('document', e.message); hud({ icon: 'text', text: 'Création impossible' }); } },
  'new-folder': async () => { await closeOverlay(false); const d = app.getPath('desktop'); let n = 'Nouveau dossier'; for (let i = 2; fs.existsSync(path.join(d, n)); i++) n = `Nouveau dossier (${i})`; try { fs.mkdirSync(path.join(d, n)); hud({ icon: 'folder', text: 'Dossier créé sur le bureau', sub: n }); } catch (e) { log('dossier', e.message); hud({ icon: 'folder', text: 'Création impossible' }); } },
  folder: (k) => { closeOverlay(false); if (k === 'pc') return exec('explorer.exe', ['shell:MyComputerFolder']); if (k === 'downloads') { seenAt = Date.now(); if (fresh) { fresh = 0; pushDock(); } } if (FOLDERS[k]) return shell.openPath(app.getPath(FOLDERS[k])); },
  'item-windows': async ({ key, op }) => { const it = model.items.find((i) => i.key === key); if (!it) return; if (op === 'close') it.windows.forEach((w) => onTarget('close', { hwnd: w.hwnd })); if (op === 'min') for (const w of it.windows) if (!w.min) await minimize(w.hwnd); if (op === 'new') launch(it); },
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
  apps: () => visibleApps().map(appView),
  'apps-all': () => apps.map((a) => ({ ...appView(a), hidden: isHidden(a), kind: filter.kind(a) })),
  'app-hide': ({ id, on }) => { const k = c().apps, a = appById(id); if (!a) return; const drop = (l) => l.filter((x) => x !== id); setConfig({ apps: { hidden: on ? [...drop(k.hidden), id] : drop(k.hidden), shown: on || !filter.kind(a) ? drop(k.shown) : [...drop(k.shown), id] } }); broadcast('apps', apps.length); },
  launch: async (id) => { await closeOverlay(false); launch(appById(id)); },
  status: async () => { await refreshStatus(); return status; },
  media: async (cmd) => { const m = await native.try('media', { cmd }); if (cmd) { setTimeout(pushMedia, 350); setTimeout(pushMedia, 1200); } return m; },
  volume: (v) => { volAt = Date.now(); status.volume = { v, mute: false }; return native.try('volume', { v }); },
  brightness: (v) => { status.brightness = v; return native.try('brightness', { v }); },
  radio: async ({ kind, on }) => { const r = await native.try('radio', { kind, on }); if (r) status[kind] = r; broadcast('status', status); setTimeout(refreshNet, 2500); return r; },
  outputs: () => native.try('outputs'), 'set-output': (id) => native.try('setOutput', { id }),
  fx: (ev) => fxWait[ev] && fxWait[ev](),
  'pick-file': async (kind) => {
    const f = { photo: [{ name: 'Images', extensions: ['jpg', 'jpeg', 'png', 'webp', 'gif', 'bmp', 'avif'] }], wall: [{ name: 'Images et vidéos', extensions: ['jpg', 'jpeg', 'png', 'webp', 'gif', 'bmp', 'avif', 'mp4', 'webm', 'mkv', 'mov'] }], app: [{ name: 'Applications', extensions: ['exe', 'lnk', 'bat'] }] }[kind];
    const o = { properties: [kind === 'folder' ? 'openDirectory' : 'openFile'], filters: f }, r = await (alive(W.settings) ? dialog.showOpenDialog(W.settings, o) : dialog.showOpenDialog(o)); return r.canceled ? null : r.filePaths[0];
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
    keepUndo('import'); cfg.replace({ ...d, enabled: c().enabled, welcomed: true, tour: c().tour }); onConfig(true); return 'ok';
  },
  reset: async (section) => { keepUndo('reset'); if (section && DEFAULTS[section]) { cfg.data[section] = clone(DEFAULTS[section]); if (section === 'dock') cfg.data.dock.pins = null; } else cfg.replace({ enabled: c().enabled, welcomed: true, tour: c().tour }); cfg.saveSoon(); onConfig(true); if (!c().dock.pins) loadApps(); return c(); },
  'open-log': () => shell.openPath(logFile()),
  window: (op, w) => { if (op === 'min') w.minimize(); if (op === 'max') w.isMaximized() ? w.unmaximize() : w.maximize(); if (op === 'close') w.close(); }
};
ipcMain.handle('api', async (e, name, arg) => {
  const w = BrowserWindow.fromWebContents(e.sender);
  if (!w || !Object.prototype.hasOwnProperty.call(api, name) || !e.senderFrame || !e.senderFrame.url.startsWith('file:')) return null;
  // Une demande qui échoue est notée dans le journal ; la page reçoit « rien » au lieu de rester bloquée
  try { return await api[name](arg, w); } catch (x) { log('demande', name, x && x.stack); return null; }
});

// ───────────────────────── Démarrage ─────────────────────────
app.on('second-instance', () => openSettings());
app.on('window-all-closed', () => { /* Nacre continue de tourner en arrière-plan */ });
app.whenReady().then(async () => {
  if (WIN) app.setAppUserModelId('app.nacre.desktop');
  cfg = new Config(path.join(app.getPath('userData'), 'reglages.json'), (t) => log(t));
  clock.speed = c().wallpaper.speed;
  try { const u = JSON.parse(fs.readFileSync(usesFile(), 'utf8')); for (const [k, v] of Object.entries(u || {})) if (Number.isFinite(v)) uses[k] = v; } catch { /* pas encore de fichier, ou illisible : sans gravité */ }
  fs.rm(path.join(app.getPath('userData'), 'icones'), { recursive: true, force: true }, () => {}); // caches des versions précédentes
  fs.rm(path.join(app.getPath('userData'), 'icones-2'), { recursive: true, force: true }, () => {});
  hist = new notif.Historique(path.join(app.getPath('userData'), 'notifications.json'), () => c().general.noteHistory);
  library = new Library(path.join(app.getPath('userData'), 'fonds'), { image: nativeImage, screenWidth: () => disp().bounds.width * disp().scaleFactor, log });
  feeds = new Feeds((u, o) => require('electron').net.fetch(u, o), (l) => log('données', l), () => native.try('where', {}, 16000)); loadWidgets();
  startUpdates();
  native = new Native(process.resourcesPath);
  native.on('log', (l) => log('moteur', l));
  // Le moteur est retenté chaque minute ; on ne prévient qu'une fois, sans bloquer le reste
  let told0 = false; native.on('dead', () => { if (told0) return; told0 = true; dialog.showMessageBox({ type: 'warning', title: 'Nacre', message: 'Le moteur de Nacre ne démarre pas', detail: 'Ton antivirus a peut-être bloqué NacreHost.exe. Autorise ce fichier : Nacre réessaie toute seule chaque minute.', buttons: ['D’accord'] }).catch(() => {}); });
  native.on('windows', (l) => { wins = l || []; for (const [h, x] of shots) { const w = wins.find((y) => y.hwnd === h); if (!w || (!w.min && Date.now() - x.at > 3000)) shots.delete(h); } fitNew(); syncHidden(); updateCover(); pushDock(); });
  const onFg = (f) => {
    const was = fg && fg.fullscreen; if (f && !(alive(W.settings) && f.hwnd === hwnd(W.settings))) fg = f; else if (f) fg = { ...f, caption: null };
    syncCapsule(); broadcast('fg', fg); if (!!was !== !!(fg && fg.fullscreen)) { for (const w of [W.bar, W.dock]) if (alive(w)) { if (fg && fg.fullscreen) setTimeout(() => fg && fg.fullscreen && alive(w) && w.hide(), 450); else showBar(w); } raise(); }
    syncHidden();
    updateCover(); pushDock();
    if (f && f.app && alive(W.widgets) && W.widgets.isFocusable() && !W.widgets.isFocused()) { W.widgets.setFocusable(false); native.try('widgetLayer', { hwnd: hwnd(W.widgets) }); }
  };
  native.on('foreground', onFg);
  native.on('thumb', ({ hwnd: h, op }) => useApercu(h, op));
  native.on('snapshot', () => { hold = Date.now() + 4000; for (const w of [W.bar, W.dock, W.capsule]) veil(w, false); });
  native.on('light', pressLight);
  native.on('battery', (b) => { status.battery = b || null; broadcast('status', status); });
  native.on('volume', (v) => { status.volume = { v: v.v, mute: v.mute }; broadcast('status', status); if (!v.first && !overlay && c().capsule.volume && alive(W.capsule) && Date.now() - volAt > 1200) hud({ icon: v.mute ? 'mute' : 'volume', value: v.mute ? 0 : v.v }); });
  native.on('dragStart', startDrag); native.on('dragEnd', endDrag);
  native.on('winTap', () => { const m = c().general.winTap; if (m !== 'none') act(m); });
  native.on('winX', () => openWinX());
  native.on('deskMenu', openDeskMenu);
  native.on('explorerRestarted', () => { setTimeout(readTray, 6000); if (alive(W.widgets)) destroy('widgets'); setTimeout(() => apply().catch(() => {}), 2500); wallJob = wallJob.then(() => sleep(1500)).then(() => doWalls(true)).catch(() => {}); });
  if (PRO) try {
    pro = await PRO.start({
      app, config: c, set: setConfig, log, broadcast, hud, open: openUri, matches, apps: () => apps, wins: () => wins, onBattery: () => powerMonitor.isOnBatteryPower(), fetch: (u, o) => require('electron').net.fetch(u, o),
      icon: async (a) => { const i = await icon(appRef(a), a.name); return i && i.t; }, widgetSet: (id, data) => api['widget-set']({ id, patch: { data } }),
      act, quit: () => quitting, native: (m, a, ms) => native.try(m, a, ms), fg: () => fg, menu: popMenu, son: (l) => broadcast('son', l), status: () => status, exec,
      widgets: { list: () => widgets, add: (type, size, data) => { const it = addWidget(type, size, true); if (data) it.data = data; saveWidgets(); if (!c().widgets.on) setConfig({ widgets: { on: true } }); else apply(); return it; }, drop: (f) => { const n = widgets.length; widgets = widgets.filter((w) => !f(w)); if (widgets.length !== n) saveWidgets(); }, set: (l) => { loadWidgets(l); saveWidgets(); apply(); } },
      launch: (id) => { const a = appById(id); if (a) launch(a); return !!a; }, place: (h, r, max) => native.try('snap', { hwnd: h, zone: max ? 'max' : 'frac:' + r.join(','), gap: 0 }), area: () => toPx(disp().workArea), appOf: (w) => { const a = apps.find((q) => matches(q, w)); return a ? { id: a.id, name: a.name } : null; }, on: (ev, f) => native.on(ev, f), replace: (d) => { keepUndo('import'); cfg.replace({ ...d, enabled: c().enabled, welcomed: true, tour: c().tour }); onConfig(true); },
      saveFile: async (defaultPath, name, extensions) => { const r = await dialog.showSaveDialog(W.settings, { defaultPath, filters: [{ name, extensions }] }); return r.canceled ? null : r.filePath; },
      openFile: async (name, extensions) => { const r = await dialog.showOpenDialog(W.settings, { properties: ['openFile'], filters: [{ name, extensions }] }); return r.canceled ? null : r.filePaths[0]; },
      openFiles: async (o) => { const r = await dialog.showOpenDialog({ properties: ['openFile', 'multiSelections'], ...o }); return r.canceled ? null : r.filePaths; }, pic, visible: visibleApps, vue: (a) => { const v = appView(a); return { icon: v.icon, glyph: v.glyph }; },
      pickFolder: async () => { const r = await dialog.showOpenDialog({ properties: ['openDirectory'] }); return r.canceled ? null : r.filePaths[0]; }
    }); Object.assign(api, pro.api);
  } catch (e) { log('Nacre Pro', e.stack); pro = null; }
  let first = true;
  native.on('ready', async () => {
    ignoreOwn();
    if (first) { first = false; loadApps(); refreshStatus(); }
    await apply().catch((e) => log('apply', e.stack));
    if (!fg) { const f = await native.try('foreground'); if (f) onFg(f); }
  });
  native.start(); souris.start();
  // Carnet de santé : de quoi comprendre un ralentissement qui n'arrive qu'après des heures
  setInterval(async () => { if (!c().enabled) return; const h = await native.try('sante', {}, 8000), m = app.getAppMetrics(); log('santé', `Nacre ${Math.round(m.reduce((a, x) => a + (x.memory.privateBytes || x.memory.workingSetSize), 0) / 1024)} Mo`, h ? `moteur ${h.mo} Mo, objets ${h.gdi}/${h.user}, fils ${h.fils}, file ${h.file}` : 'moteur muet', `libre ${Math.round(os.freemem() / 1048576)} Mo`);
    if (h && (h.gdi > 6000 || h.user > 6000)) { log('santé', 'moteur relancé'); try { native.p && native.p.kill(); } catch { /* déjà parti */ } } }, 10 * 60000);
  try { tray = new Tray(nativeImage.createFromPath(path.join(__dirname, '../ui/icon.png')).resize({ width: 32, height: 32 })); tray.setToolTip('Nacre'); tray.on('click', () => openSettings()); refreshTray(); } catch (e) { log('zone de notification', e.message); }
  if (!c().welcomed || !(process.argv.includes('--demarrage') || process.argv.includes('--updated'))) openSettings();

  const relayout = () => { clearTimeout(relayout.t); relayout.t = setTimeout(() => apply().catch((e) => log(e.stack)), 500); };
  screen.on('display-added', relayout); screen.on('display-removed', relayout);
  screen.on('display-metrics-changed', (_e, _d, ch) => (ch.length === 1 && ch[0] === 'workArea' ? (layout(), setTimeout(holdPlaces, 120), setTimeout(holdPlaces, 600)) : relayout()));
  nativeTheme.on('updated', () => { pushScene(); });
  batterySaver = powerMonitor.isOnBatteryPower();
  powerMonitor.on('on-battery', () => { batterySaver = true; pushScene(); });
  powerMonitor.on('on-ac', () => { batterySaver = false; pushScene(); });
  powerMonitor.on('resume', relayout);
  // Corbeille relue souvent pour la voir se remplir ; si Windows met du temps à répondre, on espace
  const poubelle = async () => { const t0 = Date.now(), t = c().enabled && !(fg && fg.fullscreen) ? await native.try('trash') : null; if (t && (t.count !== trash.count || t.size !== trash.size)) { trash = t; pushDock(); } setTimeout(poubelle, Date.now() - t0 > 250 ? 20000 : 3000); }; setTimeout(poubelle, 3000);
  native.try('trash').then((t) => { if (t) { trash = t; pushDock(); } });
  setInterval(() => { if (LIVE.includes(overlay) || (barOn() && c().bar.media) || (alive(W.capsule) && c().capsule.media) || (alive(W.widgets) && widgets.some((x) => x.type === 'musique'))) pushMedia(); if (LIVE.includes(overlay)) refreshStatus(); }, 3000);
  setInterval(loadApps, 10 * 60000); setInterval(refreshNet, 7000); watchDownloads(); setInterval(watchBt, 15000); setInterval(readNotes, 6000); setInterval(watchIdle, 5000); setTimeout(deskCheck, 8000); setInterval(() => { if (!cover.dock || !fg || fg.desktop) deskCheck(); }, 8000); setTimeout(readTray, 9000); setInterval(() => { if (c().enabled && c().tray.pins.length) readTray(); }, 10000);
  powerMonitor.on('lock-screen', () => { if (veille.length && !c().veille.lock) { veilleAt = 0; stopVeille(); } });
  // Un moteur qui ne répond plus est relancé : la barre des tâches et les fenêtres restent accessibles
  let mute = 0; setInterval(async () => { if (native.mock || !native.p) return; try { await native.call('ping', {}, 7000); mute = 0; } catch { if (++mute >= 2 && native.p) { mute = 0; log('moteur muet : relance'); native.p.kill(); } } }, 10000);
  pollPointer(); scheduleRotate();
  if (process.env.NACRE_TEST) require(process.env.NACRE_TEST)({ W, walls: () => walls, act, setConfig, openOverlay, closeOverlay, openSettings, native, c, minimize, restore, pushDock, state: () => ({ fg, wins, model, shortcutState, apps, overlay, shown, cover, widgets, drag }), readTray, readNotes, startDrag, endDrag, uncover, deskCheck, openApercu, closeApercu, ap: () => ap, startVeille, stopVeille, veille: () => veille, library, timer, pro, updater, updRun, updInstall, updIdle, note, say, hud });
});
app.on('before-quit', (e) => {
  if (quitting) return; e.preventDefault();
  // Chaque étape est isolée : aucune erreur ne doit empêcher de rendre son bureau à l'utilisateur
  const step = (f) => { try { f(); } catch (x) { log('fermeture', x.message); } };
  // Une version déjà téléchargée s'installe quand on quitte Nacre
  step(() => { if (!installing && updater && updater.s.phase === 'ready' && updAuto() && !updater.failed() && ownFolder()) updInstall(false); });
  quitting = true; step(() => pro && pro.stop && pro.stop());
  // La barre des tâches de Windows revient en tout premier, même si la suite devait prendre du temps
  step(() => { if (native) native.p ? native.try('taskbar', { hide: false }) : native.rescue(); });
  step(() => globalShortcut.unregisterAll()); step(saveAll); step(() => all().forEach(drop));
  (native ? (native.p ? untidyIcons().catch(() => {}) : Promise.resolve()).then(() => native.stop()) : Promise.resolve()).catch(() => {}).finally(() => { if (installing) try { spawn(installing.f, installing.args, { detached: true, stdio: 'ignore' }).on('error', (x) => log('installeur', x.message)).unref(); } catch (x) { log('installeur', x.message); } setTimeout(() => app.exit(0), installing ? 250 : 0); });
});
