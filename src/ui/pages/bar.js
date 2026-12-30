import { $, api, on, start, store } from '../lib/page.js';
import { icon, LOGO, esc } from '../lib/icons.js';
import { C, setModel, appName, MENUS, shownMenus } from '../lib/menus.js';
import { net, btOn, volIcon, batHtml, battery } from '../lib/status.js';
let status = {}, media = null, open = null, bat = null, over = false, ready = false;
const { boot, glass: G } = await start({ scene: (s) => { document.documentElement.style.setProperty('--h', s.config.bar.height + 'px'); if (ready) { surface(); draw(); } } });
C.fg = boot.fg; status = boot.status || {};
setModel(boot.model);
/** Transparente sur le bureau, en verre dès qu'elle passe devant une fenêtre. */
function surface() { const fl = store.scene.barMode === 'float', g = !fl && (over || store.scene.config.bar.style !== 'clear'), el = $('#bar'); document.body.classList.toggle('float', fl); for (const x of [$('#left'), $('#right')]) if (fl) x.dataset.glass = 'panel'; else delete x.dataset.glass; if (g) el.dataset.glass = 'bar'; else delete el.dataset.glass; el.classList.toggle('pose', over); G && (G.dirty = true); }
let drawn = '';
function draw() {
  if (!store.scene) return; const k = store.scene.config.bar;
  const app = appName();
  const m = k.menus ? shownMenus() : [];
  const left = `<button data-m="logo" aria-label="Menu Nacre">${LOGO(16)}</button><button id="name" data-m="app"><span>${esc(app)}</span></button>` + m.map((x) => `<button data-m="${x}">${x}</button>`).join('');
  const n = net(status);
  const right = (k.media && !store.scene.config.capsule.on && media && media.title ? `<button id="media" data-a="media-toggle" title="Lecture ou pause">${icon(media.playing ? 'pause' : 'play', 13)}<span>${esc(media.title)}</span></button>` : '') +
    (k.battery && bat ? `<button data-o="battery" title="Batterie : ${Math.round(bat.level * 100)} %">${batHtml(bat)}</button>` : '') + `${(status.tray || []).map((t, i) => `<button class="tr" data-tr="${i}" title="${esc(t.tip)}">${t.img ? `<img src="${esc(t.img)}" alt="">` : `<b>${esc(t.name[0])}</b>`}</button>`).join('')}<button data-o="tray" class="chev" aria-label="Icônes cachées" title="Icônes cachées">${icon('chevrond', 15, 2)}</button>` + (btOn(status) ? `<button data-o="bluetooth" title="Bluetooth activé">${icon('bluetooth', 15)}</button>` : '') +
    `<button data-o="sound" aria-label="Son">${icon(volIcon(status), 16)}</button><button data-o="network" aria-label="Réseau" title="${esc(n.t)}">${icon(n.i, 16)}</button><button data-o="spotlight" aria-label="Recherche">${icon('search', 15, 1.9)}</button><button data-o="control" aria-label="Centre de contrôle">${icon('control', 16)}</button><button data-o="notifs" aria-label="Notifications" title="Notifications" class="bell">${icon('bell', 16)}${status.notes ? `<em>${status.notes > 9 ? '9+' : status.notes}</em>` : ''}</button><button data-o="calendar" id="clock"></button>`;
  // On ne reconstruit que ce qui change : un bouton remplacé entre l'appui et le relâchement perdrait le clic
  if (drawn !== left + right) { drawn = left + right; $('#left').innerHTML = left; $('#right').innerHTML = right; }
  document.querySelectorAll('[data-m]').forEach((b) => b.classList.toggle('on', open === 'menu' && b.dataset.m === lastMenu));
  document.querySelectorAll('[data-o]').forEach((b) => b.classList.toggle('on', open === b.dataset.o)); tick();
}
let lastMenu = '';
function tick() {
  const k = store.scene.config.bar, d = new Date(), el = $('#clock'); if (!el) return;
  const day = k.date ? d.toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short' }).replace(/\./g, '') + '  ' : '';
  const t = day + d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit', second: k.seconds ? '2-digit' : undefined, hour12: !k.h24 }); if (el.textContent !== t) el.textContent = t;
}
setInterval(tick, 1000);
// Barre transparente : texte clair ou foncé selon le fond qui passe derrière
let inkT = 0;
function ink() { if (!store.scene || store.scene.hidden) return; clearTimeout(inkT); if (G.gl && G.busy) return void (inkT = setTimeout(ink, 90)); const k = store.scene.config; if (over || store.scene.barMode === 'float' || !k.wallpaper.on || k.bar.style !== 'clear') return void $('#bar').classList.remove('sombre', 'claire'); const v = G.luma(), was = $('#bar').classList.contains('sombre'), dark = v > (was ? 0.52 : 0.6); $('#bar').classList.toggle('sombre', dark); $('#bar').classList.toggle('claire', !dark); }
setInterval(ink, 4000); on('config', () => setTimeout(ink, 300)); setTimeout(ink, 250);
const show = (b) => { lastMenu = b.dataset.m; const r = b.getBoundingClientRect(); api('menu', { items: MENUS[lastMenu](), x: r.left, y: r.bottom + 5 }); };
document.addEventListener('mousedown', (e) => {
  const b = e.target.closest('button'); if (!b || e.button) return;
  if (b.dataset.tr) { const t = status.tray[+b.dataset.tr]; return api('tray-click', { hwnd: t.hwnd, uid: t.uid, how: 'left' }); }
  if (b.dataset.m) { if (open === 'menu' && lastMenu === b.dataset.m) api('close'); else show(b); }
  else if (b.dataset.o === 'notifs') api('act', { id: 'notifications' });
  else if (b.dataset.o) { const r = b.getBoundingClientRect(); api('popover', { view: b.dataset.o, data: { x: r.left + r.width / 2 } }); } else if (b.dataset.a) api('act', { id: b.dataset.a });
});
addEventListener('contextmenu', (e) => {
  e.preventDefault(); const t = e.target.closest('[data-tr]'), r = (e.target.closest('button') || document.body).getBoundingClientRect(); if (t) { const x = status.tray[+t.dataset.tr]; return api('tray-click', { hwnd: x.hwnd, uid: x.uid, how: 'right' }); }
  api('ctx', { kind: e.target.closest('[data-m=logo]') ? 'winx' : 'taskbar', x: e.target.closest('button') ? r.left : e.clientX, y: innerHeight + 4 });
});
document.addEventListener('mouseover', (e) => { const b = e.target.closest('[data-m]'); if (b && open === 'menu' && b.dataset.m !== lastMenu) show(b); });
on('back', async (shot) => { if (document.body.classList.contains('away')) return; await G.setShot(shot); if (over !== !!shot) { over = !!shot; surface(); ink(); G.settle(); } });
on('shown', async ({ v, over: o, shot }) => {
  if (v) { G.repos = false; over = !!o; surface(); ink(); await G.setShot(shot); G.settle(); }
  document.body.classList.toggle('away', !v); G.settle(); if (!v) setTimeout(() => { if (document.body.classList.contains('away')) { over = false; surface(); G.setShot(null); ink(); G.repos = true; } }, 380);
});
on('fg', (f) => { C.fg = f; draw(); }); on('dock', (m) => { setModel(m); draw(); }); on('status', (s) => { status = s; draw(); }); on('media', (m) => { media = m; draw(); }); on('overlay', (v) => { open = v; draw(); });
battery((b) => { bat = b; draw(); });
{ const ro = new ResizeObserver(() => { G.settle(); }); ro.observe($('#left')); ro.observe($('#right')); }
ready = true; surface(); draw();
api('pret');
