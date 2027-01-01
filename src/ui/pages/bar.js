import { $, api, on, start, store } from '../lib/page.js';
import { icon, LOGO, esc } from '../lib/icons.js';
import { C, setModel, appName, MENUS, shownMenus } from '../lib/menus.js';
import { wx } from '../lib/widgets.js';
import { net, btOn, volIcon, batHtml, battery } from '../lib/status.js';
let status = {}, media = null, open = null, bat = null, over = false, ready = false;
const { boot, glass: G } = await start({ scene: (s) => { document.documentElement.style.setProperty('--h', s.config.bar.height + 'px'); if (ready) { surface(); draw(); } } });
C.fg = boot.fg; status = boot.status || {};
setModel(boot.model);
/** Transparente sur le bureau, en verre dès qu'elle passe devant une fenêtre. */
function surface() { const fl = store.scene.barMode === 'float', g = !fl && (over || store.scene.config.bar.style !== 'clear'), el = $('#bar'); document.body.classList.toggle('float', fl); for (const x of [$('#left'), $('#right')]) if (fl) x.dataset.glass = 'panel'; else delete x.dataset.glass; if (g) el.dataset.glass = 'bar'; else delete el.dataset.glass; el.classList.toggle('pose', over); G && (G.dirty = true); }
let drawn = '', range = false, sans = 0, tient = null, meteo = null, mem = null;
const NOMS = { logo: 'Menu Nacre', app: 'Application active', menus: 'Menus', media: 'Musique', battery: 'Batterie', tray: 'Icônes cachées', bluetooth: 'Bluetooth', sound: 'Son', network: 'Réseau', spotlight: 'Recherche', control: 'Centre de contrôle', notifs: 'Notifications', clock: 'Date et heure', meteo: 'Météo', memoire: 'Mémoire' };
/** Chaque élément de la barre. `range` : on les range, donc même un élément vide se montre. */
const PIECES = {
  logo: () => `<button data-m="logo" aria-label="Menu Nacre">${LOGO(16)}</button>`, app: () => `<button id="name" data-m="app"><span>${esc(appName())}</span></button>`,
  menus: (k) => (k.menus || range ? shownMenus().map((x) => `<button data-m="${x}">${x}</button>`).join('') || (range ? '<button>Menus</button>' : '') : ''),
  media: (k) => ((k.media && !store.scene.config.capsule.on && media && media.title) || range ? `<button id="media" data-a="media-toggle" title="Lecture ou pause">${icon(media && media.playing ? 'pause' : 'play', 13)}<span>${range ? 'Musique' : esc(media.title)}</span></button>` : ''),
  battery: (k) => ((k.battery && bat) || range ? `<button data-o="battery" title="Batterie${bat ? ` : ${Math.round(bat.level * 100)} %` : ''}">${batHtml(bat || { level: 0.8 })}</button>` : ''),
  tray: () => `${(status.tray || []).map((t, i) => `<button class="tr" data-tr="${i}" title="${esc(t.tip)}">${t.img ? `<img src="${esc(t.img)}" alt="">` : `<b>${esc(t.name[0])}</b>`}</button>`).join('')}<button data-o="tray" class="chev" aria-label="Icônes cachées" title="Icônes cachées">${icon('chevrond', 15, 2)}</button>`,
  bluetooth: () => (btOn(status) || range ? `<button data-o="bluetooth" title="Bluetooth">${icon('bluetooth', 15)}</button>` : ''), sound: () => `<button data-o="sound" aria-label="Son">${icon(volIcon(status), 16)}</button>`,
  network: () => { const n = net(status); return `<button data-o="network" aria-label="Réseau" title="${esc(n.t)}">${icon(n.i, 16)}</button>`; }, spotlight: () => `<button data-o="spotlight" aria-label="Recherche">${icon('search', 15, 1.9)}</button>`, control: () => `<button data-o="control" aria-label="Centre de contrôle">${icon('control', 16)}</button>`,
  notifs: () => `<button data-o="notifs" aria-label="Notifications" title="Notifications" class="bell">${icon('bell', 16)}${status.notes ? `<em>${status.notes > 9 ? '9+' : status.notes}</em>` : ''}</button>`, clock: () => '<button data-o="calendar" id="clock"></button>',
  meteo: () => (meteo && !meteo.err ? `<button data-go="meteo" class="met" title="${esc(meteo.city)}">${wx(meteo.code, meteo.day, 17)}<span>${meteo.t}°</span></button>` : range ? `<button class="met">${wx(1, true, 17)}<span>Météo</span></button>` : ''), memoire: () => (mem !== null || range ? `<button data-go="mem" title="Mémoire utilisée">${icon('speed', 15)}<span>${mem ?? 60} %</span></button>` : '')
};
const bloc = (x, k, off) => { const h = PIECES[x](k); return h || off ? `<span class="bi ${off ? 'off' : ''}" data-k="${x}" ${range ? `title="${NOMS[x]}"` : ''}>${h}</span>` : ''; };
function draw() {
  if (!store.scene || tient) return; const k = store.scene.config.bar, L = k.left, R = k.right.filter((x) => !L.includes(x)), caches = range ? Object.keys(PIECES).filter((x) => !L.includes(x) && !R.includes(x)) : [];
  const left = L.map((x) => bloc(x, k)).join('') + (range ? '<button id="fini">Terminé</button>' : ''), right = caches.map((x) => bloc(x, k, true)).join('') + R.map((x) => bloc(x, k)).join('');
  // On ne reconstruit que ce qui change : un bouton remplacé entre l'appui et le relâchement perdrait le clic
  if (drawn !== left + right) { drawn = left + right; $('#left').innerHTML = left; $('#right').innerHTML = right; }
  document.querySelectorAll('[data-m]').forEach((b) => b.classList.toggle('on', open === 'menu' && b.dataset.m === lastMenu));
  document.querySelectorAll('[data-o]').forEach((b) => b.classList.toggle('on', open === b.dataset.o)); tick();
}
/** Météo et mémoire ne sont demandées que si on les a mises dans la barre. */
const veut = (x) => store.scene && (store.scene.config.bar.left.includes(x) || store.scene.config.bar.right.includes(x)); let metT = 0;
async function infos() { if (!store.scene || store.scene.hidden) return; if (veut('memoire')) { const s = await api('feed', { kind: 'sys' }).catch(() => null); if (s) mem = s.mem; } else mem = null; if (veut('meteo') && Date.now() > metT) { const m = await api('feed', { kind: 'weather', arg: 'auto' }).catch(() => null); metT = Date.now() + (m && !m.err ? 1200000 : 60000); if (m && !m.err) meteo = m; } draw(); }
setInterval(infos, 5000); setTimeout(infos, 1500); on('config', () => setTimeout(infos, 100));

// ── Ranger la barre : on glisse chaque élément où on veut, à gauche ou à droite ; un clic le cache ou le remet ──
function ranger(v) { range = v; document.body.classList.toggle('range', v); drawn = ''; draw(); G.settle(); }
on('bar-range', (v) => ranger(v));
const garde = () => { const l = (q) => [...document.querySelectorAll(q + ' .bi:not(.off)')].map((e) => e.dataset.k); api('set', { bar: { left: l('#left'), right: l('#right') } }); };
addEventListener('mousedown', (e) => {
  if (!range || e.button) return; e.stopImmediatePropagation(); e.preventDefault(); if (e.target.closest('#fini')) { ranger(false); return api('bar-range', false); }
  const t = e.target.closest('.bi'); if (t) { tient = { t, x: e.clientX, d: e.clientX - t.getBoundingClientRect().x, on: false }; }
}, true);
addEventListener('mousemove', (e) => {
  const d = tient; if (!d) return; if (e.isTrusted && !(e.buttons & 1)) { if (++sans < 4) return; sans = 0; return lacher(); } sans = 0; if (!d.on) { if (Math.abs(e.clientX - d.x) < 5) return; d.on = true; d.t.classList.add('pris'); d.t.classList.remove('off'); }
  const Lb = $('#left').getBoundingClientRect(), Rb = $('#right').getBoundingClientRect(), dans = e.clientX < (Lb.right + Rb.x) / 2 ? $('#left') : $('#right'), fini = $('#fini');
  d.t.style.translate = ''; const l = [...dans.querySelectorAll('.bi')].filter((x) => x !== d.t), av = l.find((x) => { const r = x.getBoundingClientRect(); return x.offsetLeft + r.width / 2 > e.clientX; }) || (dans.id === 'left' ? fini : null);
  if (d.t.nextElementSibling !== av || d.t.parentNode !== dans) { const was = new Map([...document.querySelectorAll('.bi')].filter((x) => x !== d.t).map((x) => [x, x.getBoundingClientRect().x])); dans.insertBefore(d.t, av); for (const [x, a] of was) { const dx = a - x.getBoundingClientRect().x; if (Math.abs(dx) > 0.5) x.animate([{ translate: dx + 'px' }, { translate: '0px' }], { duration: 170, easing: 'ease-out' }); } }
  d.t.style.translate = e.clientX - d.d - d.t.getBoundingClientRect().x + 'px';
});
function lacher() { const d = tient; tient = null; if (!d) return; d.t.classList.remove('pris'); d.t.style.translate = ''; if (!d.on) d.t.classList.toggle('off'); garde(); drawn = ''; setTimeout(draw, 250); }
addEventListener('mouseup', () => { if (tient) lacher(); });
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
  else if (b.dataset.go) { metT = 0; infos(); } else if (b.dataset.o === 'notifs') api('act', { id: 'notifications' });
  else if (b.dataset.o) { const r = b.getBoundingClientRect(); api('popover', { view: b.dataset.o, data: { x: r.left + r.width / 2 } }); } else if (b.dataset.a) api('act', { id: b.dataset.a });
});
addEventListener('contextmenu', (e) => {
  e.preventDefault(); if (range) return; const t = e.target.closest('[data-tr]'), r = (e.target.closest('button') || document.body).getBoundingClientRect(); if (t) { const x = status.tray[+t.dataset.tr]; return api('tray-click', { hwnd: x.hwnd, uid: x.uid, how: 'right' }); }
  api('ctx', { kind: e.target.closest('[data-m=logo]') ? 'winx' : 'taskbar', x: e.target.closest('button') ? r.left : e.clientX, y: innerHeight + 4 });
});
document.addEventListener('mouseover', (e) => { if (range) return; const b = e.target.closest('[data-m]'); if (b && open === 'menu' && b.dataset.m !== lastMenu) show(b); });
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
