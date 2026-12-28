import { $, api, on, start, store } from '../lib/page.js';
import { icon, LOGO, esc } from '../lib/icons.js';
import { net, btOn, volIcon, batHtml, battery } from '../lib/status.js';
let fg, status = {}, media = null, open = null, bat = null, over = false, ready = false;
const { boot, glass: G } = await start({ scene: (s) => { document.documentElement.style.setProperty('--h', s.config.bar.height + 'px'); if (ready) { surface(); draw(); } } });
fg = boot.fg; status = boot.status || {};
const pretty = (e) => { const b = (e || '').split(/[\\/]/).pop().replace(/\.exe$/i, ''); return b ? b[0].toUpperCase() + b.slice(1) : ''; };
let names = new Map(), wins = []; const setModel = (m) => { wins = m.items.flatMap((i) => i.windows.map((w) => ({ ...w, app: i.name }))); names = new Map(m.items.flatMap((i) => i.windows.map((w) => [w.hwnd, i.name]))); }; setModel(boot.model);
const A = (id, arg) => ({ act: [id, arg] }), K = (key, hint) => ({ key, hint });
/** Transparente sur le bureau, en verre dès qu'elle passe devant une fenêtre. */
function surface() { const g = over || store.scene.config.bar.style !== 'clear', el = $('#bar'); if (g) el.dataset.glass = 'bar'; else delete el.dataset.glass; el.classList.toggle('pose', over); G && (G.dirty = true); }
// Chaque type d'application n'affiche que les commandes qu'il comprend réellement
const FAMILY = [['web', /^(chrome|msedge|firefox|brave|opera|vivaldi|arc)$/i], ['files', /^explorer$/i], ['doc', /^(winword|excel|powerpnt|onenote|notepad|notepad\+\+|wordpad|soffice(\.bin)?|swriter|scalc|mspaint|paintdotnet|photoshop|illustrator|acrobat|acrord32|gimp.*|krita|blender)$/i], ['code', /^(code|cursor|devenv|sublime_text|idea64|pycharm64|webstorm64|studio64)$/i]];
const family = () => { if (!fg || !fg.app) return 'desktop'; const e = (fg.exe || '').split(/[\\/]/).pop().replace(/\.exe$/i, ''), f = FAMILY.find(([, r]) => r.test(e)); return f ? f[0] : 'other'; };
const CLOSE = { t: 'Fermer la fenêtre', ...A('win-close') };
const FILE = {
  web: () => [{ t: 'Nouvel onglet', ...K('tab', 'Ctrl T') }, { t: 'Nouvelle fenêtre', ...K('newWindow', 'Ctrl N') }, { t: 'Rouvrir l’onglet fermé', ...K('reopen', 'Ctrl Maj T') }, 0, { t: 'Imprimer…', ...K('print', 'Ctrl P') }, 0, { t: 'Fermer l’onglet', ...K('closeTab', 'Ctrl W') }, CLOSE],
  files: () => [{ t: 'Nouvelle fenêtre', ...K('newWindow', 'Ctrl N') }, { t: 'Nouveau dossier', ...K('newFolder', 'Ctrl Maj N') }, 0, CLOSE],
  doc: () => [{ t: 'Nouveau', ...K('new', 'Ctrl N') }, { t: 'Ouvrir…', ...K('open', 'Ctrl O') }, { t: 'Enregistrer', ...K('save', 'Ctrl S') }, 0, { t: 'Imprimer…', ...K('print', 'Ctrl P') }, 0, CLOSE],
  code: () => [{ t: 'Nouveau fichier', ...K('new', 'Ctrl N') }, { t: 'Ouvrir…', ...K('open', 'Ctrl O') }, { t: 'Enregistrer', ...K('save', 'Ctrl S') }, 0, CLOSE],
  desktop: () => [{ t: 'Nouvelle fenêtre de l’Explorateur', folder: 'home' }, { t: 'Nouveau dossier sur le bureau', call: ['new-folder'] }, 0, { t: 'Ouvrir la corbeille', ...A('trash-open') }, { t: 'Vider la corbeille…', ...A('trash-empty') }]
};
const VIEW = {
  web: () => [{ t: 'Actualiser', ...K('reload', 'F5') }, { t: 'Plein écran', ...K('full', 'F11') }, 0, { t: 'Zoom avant', ...K('zoomIn', 'Ctrl +') }, { t: 'Zoom arrière', ...K('zoomOut', 'Ctrl −') }, { t: 'Taille réelle', ...K('zoomReset', 'Ctrl 0') }],
  files: () => [{ t: 'Actualiser', ...K('reload', 'F5') }, { t: 'Plein écran', ...K('full', 'F11') }],
  desktop: () => [{ t: 'Toutes les applications', ...A('launchpad') }, { t: 'Vue des fenêtres', ...A('taskview') }, { t: 'Afficher le bureau', ...A('desktop') }, 0, { t: 'Fond d’écran suivant', ...A('wallpaper-next') }, { t: 'Choisir un fond…', ...A('settings', 'fonds') }]
};
const MENUS = {
  logo: () => [{ t: 'Réglages de Nacre…', ...A('settings') }, { t: 'Paramètres Windows…', ...A('url', 'ms-settings:') }, 0, { t: 'Widgets…', ...A('widgets') }, 0, { t: 'Rouvrir les fenêtres réduites', ...A('restore-all') }, { t: 'Montrer la barre des tâches (10 s)', ...A('taskbar-peek') }, 0, { t: 'Verrouiller', ...A('lock') }, { t: 'Mettre en veille', ...A('sleep') }, { t: 'Redémarrer…', ...A('restart') }, { t: 'Éteindre…', ...A('shutdown') }, 0, { t: 'Quitter Nacre', ...A('quit') }],
  app: () => (family() === 'desktop' ? [{ t: 'Toutes les applications', ...A('launchpad') }, { t: 'Rechercher…', ...A('spotlight') }, 0, { t: 'Réglages de Nacre…', ...A('settings') }] : [{ t: 'Réduire', ...A('win-min') }, { t: 'Agrandir ou rétablir', ...A('win-max') }, 0, CLOSE]),
  Fichier: () => FILE[family()](),
  Édition: () => [{ t: 'Annuler', ...K('undo', 'Ctrl Z') }, { t: 'Rétablir', ...K('redo', 'Ctrl Y') }, 0, { t: 'Couper', ...K('cut', 'Ctrl X') }, { t: 'Copier', ...K('copy', 'Ctrl C') }, { t: 'Coller', ...K('paste', 'Ctrl V') }, { t: 'Tout sélectionner', ...K('all', 'Ctrl A') }, ...(/web|doc|code|files/.test(family()) ? [0, { t: 'Rechercher…', ...K('find', 'Ctrl F') }] : [])],
  Affichage: () => VIEW[family()](),
  Aller: () => [...(/web|files/.test(family()) ? [{ t: 'Page précédente', ...K('back', 'Alt ←') }, { t: 'Page suivante', ...K('forward', 'Alt →') }, 0] : []), ...[['Dossier personnel', 'home'], ['Bureau', 'desktop'], ['Documents', 'documents'], ['Téléchargements', 'downloads'], ['Images', 'pictures'], ['Musique', 'music'], ['Vidéos', 'videos'], ['Ce PC', 'pc']].map(([t, f]) => ({ t, folder: f }))],
  Fenêtre: () => [...(family() === 'desktop' ? [] : [{ t: 'Moitié gauche', ...A('snap', 'left') }, { t: 'Moitié droite', ...A('snap', 'right') }, { t: 'Presque plein écran', ...A('snap', 'almost') }, { t: 'Centrer', ...A('snap', 'center') }, 0]), { t: 'Vue des fenêtres', ...A('taskview') }, ...(wins.length ? [0, ...wins.slice(0, 10).map((w) => ({ t: w.title, check: fg && fg.app && fg.hwnd === w.hwnd, ...A('win-activate', w.hwnd) }))] : [])]
};
const shownMenus = () => { const f = family(); return ['Fichier', 'Édition', 'Affichage', 'Aller', 'Fenêtre'].filter((m) => (m === 'Fichier' ? FILE[f] : m === 'Affichage' ? VIEW[f] : m === 'Édition' ? f !== 'desktop' : true)); };
let drawn = '';
function draw() {
  if (!store.scene) return; const k = store.scene.config.bar;
  const app = fg && fg.app ? names.get(fg.hwnd) || pretty(fg.exe) || fg.title : 'Bureau';
  const m = k.menus ? shownMenus() : [];
  const left = `<button data-m="logo" aria-label="Menu Nacre">${LOGO(16)}</button><button id="name" data-m="app"><span>${esc(app)}</span></button>` + m.map((x) => `<button data-m="${x}">${x}</button>`).join('');
  const n = net(status);
  const right = (k.media && !store.scene.config.capsule.on && media && media.title ? `<button id="media" data-a="media-toggle" title="Lecture ou pause">${icon(media.playing ? 'pause' : 'play', 13)}<span>${esc(media.title)}</span></button>` : '') +
    (k.battery && bat ? `<button data-o="battery" title="Batterie : ${Math.round(bat.level * 100)} %">${batHtml(bat)}</button>` : '') + (btOn(status) ? `<button data-o="bluetooth" title="Bluetooth activé">${icon('bluetooth', 15)}</button>` : '') +
    `<button data-o="sound" aria-label="Son">${icon(volIcon(status), 16)}</button><button data-o="network" aria-label="Réseau" title="${esc(n.t)}">${icon(n.i, 16)}</button><button data-o="spotlight" aria-label="Recherche">${icon('search', 15, 1.9)}</button><button data-o="control" aria-label="Centre de contrôle">${icon('control', 16)}</button><button data-o="notifs" aria-label="Notifications" title="Notifications" class="bell ${status.notes ? 'new' : ''}">${icon('bell', 16)}</button><button data-o="calendar" id="clock"></button>`;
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
function ink() { if (!store.scene || store.scene.hidden) return; const k = store.scene.config; if (over || !k.wallpaper.on || k.bar.style !== 'clear') return void $('#bar').classList.remove('sombre', 'claire'); const v = G.luma(), was = $('#bar').classList.contains('sombre'), dark = v > (was ? 0.52 : 0.6); $('#bar').classList.toggle('sombre', dark); $('#bar').classList.toggle('claire', !dark); }
setInterval(ink, 4000); on('config', () => setTimeout(ink, 300)); setTimeout(ink, 250);
const show = (b) => { lastMenu = b.dataset.m; const r = b.getBoundingClientRect(); api('menu', { items: MENUS[lastMenu](), x: r.left, y: r.bottom + 5 }); };
document.addEventListener('mousedown', (e) => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.m) { if (open === 'menu' && lastMenu === b.dataset.m) api('close'); else show(b); }
  else if (b.dataset.o === 'notifs') api('act', { id: 'notifications' });
  else if (b.dataset.o) { const r = b.getBoundingClientRect(); api('popover', { view: b.dataset.o, data: { x: r.left + r.width / 2 } }); } else if (b.dataset.a) api('act', { id: b.dataset.a });
});
document.addEventListener('mouseover', (e) => { const b = e.target.closest('[data-m]'); if (b && open === 'menu' && b.dataset.m !== lastMenu) show(b); });
on('shown', async ({ v, over: o, shot }) => {
  if (v) { over = !!o; surface(); ink(); await G.setShot(shot); G.settle(); }
  document.body.classList.toggle('away', !v); G.settle(); if (!v) setTimeout(() => { if (document.body.classList.contains('away')) { over = false; surface(); G.setShot(null); ink(); } }, 380);
});
on('fg', (f) => { fg = f; draw(); }); on('dock', (m) => { setModel(m); draw(); }); on('status', (s) => { status = s; draw(); }); on('media', (m) => { media = m; draw(); }); on('overlay', (v) => { open = v; draw(); });
battery((b) => { bat = b; draw(); });
ready = true; surface(); draw();
