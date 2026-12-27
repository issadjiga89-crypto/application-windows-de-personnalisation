import { $, api, on, start, store } from '../lib/page.js';
import { icon, LOGO, esc } from '../lib/icons.js';
let fg, status = {}, media = null, open = null, bat = null;
const { boot, glass: G } = await start({ scene: (s) => { const k = s.config.bar; document.documentElement.style.setProperty('--h', k.height + 'px'); $('#bar').toggleAttribute('data-glass', k.style !== 'clear'); if (k.style !== 'clear') $('#bar').dataset.glass = 'bar'; queueMicrotask(draw); } });
fg = boot.fg; status = boot.status || {};
const pretty = (e) => { const b = (e || '').split(/[\\/]/).pop().replace(/\.exe$/i, ''); return b ? b[0].toUpperCase() + b.slice(1) : ''; };
let names = new Map(); const setModel = (m) => { names = new Map(m.items.flatMap((i) => i.windows.map((w) => [w.hwnd, i.name]))); }; setModel(boot.model);
const A = (id, arg) => ({ act: [id, arg] }), K = (key, hint) => ({ key, hint });
const MENUS = {
  logo: () => [{ t: 'Réglages de Nacre…', ...A('settings') }, { t: 'Paramètres Windows…', ...A('url', 'ms-settings:') }, 0, { t: 'Fond d’écran suivant', ...A('wallpaper-next') }, { t: 'Montrer la barre des tâches (10 s)', ...A('taskbar-peek') }, 0, { t: 'Verrouiller', ...A('lock') }, { t: 'Mettre en veille', ...A('sleep') }, { t: 'Redémarrer…', ...A('restart') }, { t: 'Éteindre…', ...A('shutdown') }, 0, { t: 'Quitter Nacre', ...A('quit') }],
  app: () => [{ t: 'Réduire', ...A('win-min') }, { t: 'Agrandir ou rétablir', ...A('win-max') }, 0, { t: 'Fermer la fenêtre', ...A('win-close') }],
  Fichier: () => [{ t: 'Nouveau', ...K('new', 'Ctrl N') }, { t: 'Nouvel onglet', ...K('tab', 'Ctrl T') }, { t: 'Ouvrir…', ...K('open', 'Ctrl O') }, { t: 'Enregistrer', ...K('save', 'Ctrl S') }, 0, { t: 'Imprimer…', ...K('print', 'Ctrl P') }, 0, { t: 'Fermer l’onglet', ...K('closeTab', 'Ctrl W') }, { t: 'Fermer la fenêtre', ...A('win-close') }],
  Édition: () => [{ t: 'Annuler', ...K('undo', 'Ctrl Z') }, { t: 'Rétablir', ...K('redo', 'Ctrl Y') }, 0, { t: 'Couper', ...K('cut', 'Ctrl X') }, { t: 'Copier', ...K('copy', 'Ctrl C') }, { t: 'Coller', ...K('paste', 'Ctrl V') }, { t: 'Tout sélectionner', ...K('all', 'Ctrl A') }, 0, { t: 'Rechercher…', ...K('find', 'Ctrl F') }],
  Affichage: () => [{ t: 'Plein écran', ...K('full', 'F11') }, { t: 'Actualiser', ...K('reload', 'F5') }, 0, { t: 'Zoom avant', ...K('zoomIn', 'Ctrl +') }, { t: 'Zoom arrière', ...K('zoomOut', 'Ctrl −') }, 0, { t: 'Afficher le bureau', ...A('desktop') }],
  Aller: () => [['Dossier personnel', 'home'], ['Bureau', 'desktop'], ['Documents', 'documents'], ['Téléchargements', 'downloads'], ['Images', 'pictures'], ['Musique', 'music'], ['Vidéos', 'videos'], ['Ce PC', 'pc']].map(([t, f]) => ({ t, folder: f })),
  Fenêtre: () => [{ t: 'Moitié gauche', ...A('snap', 'left') }, { t: 'Moitié droite', ...A('snap', 'right') }, { t: 'Tiers central', ...A('snap', 'third2') }, { t: 'Presque plein écran', ...A('snap', 'almost') }, { t: 'Centrer', ...A('snap', 'center') }, 0, { t: 'Vue des fenêtres', ...A('taskview') }]
};
function draw() {
  if (!store.scene) return; const k = store.scene.config.bar;
  const app = fg && fg.app ? names.get(fg.hwnd) || pretty(fg.exe) || fg.title : 'Bureau';
  const m = k.menus ? ['Fichier', 'Édition', 'Affichage', 'Aller', 'Fenêtre'] : [];
  $('#left').innerHTML = `<button data-m="logo" aria-label="Menu Nacre">${LOGO(17)}</button><button id="name" data-m="app"><span>${esc(app)}</span></button>` + m.map((x) => `<button data-m="${x}">${x}</button>`).join('');
  const v = status.volume, net = status.wifi || {};
  $('#right').innerHTML = (k.media && media && media.title ? `<button id="media" data-a="media-toggle" title="Lecture ou pause">${icon(media.playing ? 'pause' : 'play', 14)}<span>${esc(media.title)}</span></button>` : '') +
    (k.battery && bat ? `<button data-o="control" title="Batterie : ${Math.round(bat.level * 100)} %"><span class="bat ${bat.charging ? 'plug' : bat.level < 0.2 ? 'low' : ''}"><i style="width:${Math.max(8, bat.level * 100)}%"></i></span></button>` : '') +
    `<button data-o="control" aria-label="Son">${icon(!v || v.mute || !v.v ? 'mute' : 'volume', 17)}</button><button data-o="control" aria-label="Réseau">${icon(net.wired ? 'wired' : 'wifi', 17)}</button><button data-o="spotlight" aria-label="Recherche">${icon('search', 16, 1.9)}</button><button data-o="control" id="cc" aria-label="Centre de contrôle">${icon('control', 17)}</button><button data-o="calendar" id="clock"></button>`;
  document.querySelectorAll('[data-m]').forEach((b) => b.classList.toggle('on', open === 'menu' && b.dataset.m === lastMenu));
  $('#cc').classList.toggle('on', open === 'control'); tick();
}
let lastMenu = '';
function tick() {
  const k = store.scene.config.bar, d = new Date(), el = $('#clock'); if (!el) return;
  const day = k.date ? d.toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short' }).replace(/\./g, '') + '  ' : '';
  const t = day + d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit', second: k.seconds ? '2-digit' : undefined, hour12: !k.h24 }); if (el.textContent !== t) el.textContent = t;
}
setInterval(tick, 1000);
// Barre transparente : texte clair ou foncé selon le fond qui passe derrière
function ink() { if (!store.scene || store.scene.hidden) return; const k = store.scene.config; if (!k.wallpaper.on || k.bar.style !== 'clear') return void $('#bar').classList.remove('sombre', 'claire'); const v = G.luma(), was = $('#bar').classList.contains('sombre'), dark = v > (was ? 0.52 : 0.6); $('#bar').classList.toggle('sombre', dark); $('#bar').classList.toggle('claire', !dark); }
setInterval(ink, 4000); on('config', () => setTimeout(ink, 300)); setTimeout(ink, 250);
const show = (b) => { lastMenu = b.dataset.m; const r = b.getBoundingClientRect(); api('menu', { items: MENUS[lastMenu](), x: r.left, y: r.bottom + 5 }); };
document.addEventListener('mousedown', (e) => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.m) { if (open === 'menu' && lastMenu === b.dataset.m) api('close'); else show(b); }
  else if (b.dataset.o) api('popover', { view: b.dataset.o }); else if (b.dataset.a) api('act', { id: b.dataset.a });
});
document.addEventListener('mouseover', (e) => { const b = e.target.closest('[data-m]'); if (b && open === 'menu' && b.dataset.m !== lastMenu) show(b); });
on('fg', (f) => { fg = f; draw(); }); on('dock', (m) => { setModel(m); draw(); }); on('status', (s) => { status = s; draw(); }); on('media', (m) => { media = m; draw(); }); on('overlay', (v) => { open = v; draw(); });
navigator.getBattery && navigator.getBattery().then((b) => { const f = () => { bat = Number.isFinite(b.dischargingTime) || !b.charging || b.level < 1 ? b : null; draw(); }; b.onlevelchange = b.onchargingchange = f; f(); });
draw();
