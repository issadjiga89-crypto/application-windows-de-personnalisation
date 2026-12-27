import { $, api, on, start, store } from '../lib/page.js';
import { icon, LOGO, esc } from '../lib/icons.js';
import { Glass } from '../lib/glass.js';
import { Wall, quad, timeOf } from '../lib/wall.js';
const root = $('#app'); let page = 'accueil', apps = [], all = [], sc = {}, minis = [];
const { boot } = await start({ glass: false, scene: (s) => { minis = minis.filter((m) => { if (m.cv.isConnected) { m.setScene(s); return true; } m.on = false; m.gl && m.gl.getExtension('WEBGL_lose_context')?.loseContext(); m.gl = null; return false; }); } });
sc = boot.shortcutState; const cfg = () => store.scene.config;
const get = (p) => p.split('.').reduce((o, k) => o[k], cfg());
const put = (p, v) => { const o = {}; let c = o; const ks = p.split('.'); ks.forEach((k, i) => { c[k] = i === ks.length - 1 ? v : {}; c = c[k]; }); const c2 = JSON.parse(JSON.stringify(cfg())); let t = c2; ks.slice(0, -1).forEach((k) => { t = t[k]; }); t[ks[ks.length - 1]] = v; store.scene = { ...store.scene, config: c2 }; minis.forEach((m) => m.setScene(store.scene)); refreshMini(); return api('set', o); };
const toast = (t) => { document.querySelectorAll('.toast').forEach((x) => x.remove()); const e = document.createElement('div'); e.className = 'toast'; e.setAttribute('role', 'status'); e.textContent = t; document.body.append(e); setTimeout(() => e.remove(), 2400); };

const NAV = [['accueil', 'home', 'Accueil'], ['fonds', 'image', 'Fonds d’écran'], ['dock', 'dock', 'Dock'], ['barre', 'bar', 'Barre de menus'], ['verre', 'glass', 'Verre et couleurs'], ['applis', 'apps', 'Applications'], ['fenetres', 'windows', 'Fenêtres'], ['recherche', 'search', 'Recherche'], ['controle', 'control', 'Centre de contrôle'], ['raccourcis', 'keyboard', 'Raccourcis clavier'], ['general', 'gear', 'Général']];
const AMB = [
  { n: 'Crépuscule', d: 'Soie violette, verre fumé', w: ['soie', null], g: { tone: 'dark', tint: 0.3, blur: 0.25, refraction: 0.6, aberration: 0.35, rim: 0.6, radius: 22, accent: '#ff5d8f' }, i: 'color' },
  { n: 'Porcelaine', d: 'Nacre claire, verre laiteux', w: ['nacre', null], g: { tone: 'light', tint: 0.42, blur: 0.55, refraction: 0.5, aberration: 0.2, rim: 0.7, radius: 26, accent: '#d9578e' }, i: 'color' },
  { n: 'Orbite', d: 'Trou noir, verre très clair', w: ['horizon', null], g: { tone: 'dark', tint: 0.16, blur: 0.12, refraction: 0.85, aberration: 0.6, rim: 0.75, radius: 24, accent: '#ff8a2b' }, i: 'glass' },
  { n: 'Salon 74', d: 'Arcs rétro, icônes couleur', w: ['vinyle', null], g: { tone: 'dark', tint: 0.45, blur: 0.6, refraction: 0.35, aberration: 0, rim: 0.35, radius: 16, accent: '#d2662b' }, i: 'color' },
  { n: 'Grand Nord', d: 'Aurores, verre givré', w: ['aurore', null], g: { tone: 'dark', tint: 0.28, blur: 0.75, refraction: 0.45, aberration: 0.25, rim: 0.55, radius: 20, accent: '#1fc791' }, i: 'color' },
  { n: 'Graphite', d: 'Soie grise, icônes neutres', w: ['soie', ['#0d0f16', '#343a4c', '#7a8297', '#b9bfcc', '#f1efe9']], g: { tone: 'dark', tint: 0.35, blur: 0.4, refraction: 0.55, aberration: 0.1, rim: 0.5, radius: 14, accent: '#8a93ad' }, i: 'mono' }
];

// ── Vignettes : un seul contexte graphique partagé ──
const oc = new OffscreenCanvas(480, 300), ogl = oc.getContext('webgl2', { preserveDrawingBuffer: true }); quad(ogl); const owall = new Wall(ogl); let hover = null;
const cache = new Map();
function thumb(cv, w, t = 31) { ogl.viewport(0, 0, 480, 300); owall.draw({ kind: 'shader', ...w }, { screen: { w: 1600, h: 1000 }, off: { x: 0, y: 0 }, view: { w: 1600, h: 1000 }, t }); cv.width = 480; cv.height = 300; cv.getContext('2d').drawImage(oc, 0, 0); }
function thumbs() { document.querySelectorAll('canvas[data-w]').forEach((c) => { const w = JSON.parse(c.dataset.w), k = c.dataset.w, m = cache.get(k); if (m) { c.width = 480; c.height = 300; c.getContext('2d').drawImage(m, 0, 0); } else { thumb(c, w); const o = new OffscreenCanvas(480, 300); o.getContext('2d').drawImage(c, 0, 0); if (cache.size > 60) cache.clear(); cache.set(k, o); } c.closest('button').onmouseenter = () => { hover = { c, w, t0: performance.now(), last: 0 }; }; c.closest('button').onmouseleave = () => { hover = null; }; }); }
requestAnimationFrame(function f(n) { requestAnimationFrame(f); if (hover && hover.c.isConnected && n - hover.last > 40) { hover.last = n; thumb(hover.c, hover.w, 31 + (n - hover.t0) / 400); } });

// ── Mini-bureau ──
const mini = (win) => `<div class="mini"><canvas></canvas><div class="mb"><span>${LOGO(13)}<b>Bureau</b><span class="mm">Fichier&nbsp; Édition&nbsp; Aller</span></span><span>${icon('volume', 13)}${icon('wifi', 13)}${icon('control', 13)}10:24</span></div><div class="md" data-glass="panel">${[['folder', '#3d8bff'], ['apps', '#8a63f2'], ['music', '#25c06a'], ['globe', '#ff9d2e'], ['image', '#ff5d8f'], ['terminal', '#3b3f4f'], ['trash', '#8d93a5']].map(([i, c]) => `<div class="t" style="--c:${c}">${icon(i, 20)}</div>`).join('')}</div>${win ? '<div class="mw" data-glass="panel">Verre<small>Aperçu en direct</small></div>' : ''}</div>`;
function refreshMini() {
  const c = cfg(), d = c.dock; document.querySelectorAll('.mini').forEach((m) => {
    const k = (m.clientWidth / store.scene.screen.w) * 1.55; for (const [a, b] of [['--k', k], ['--bh', c.bar.height + 'px'], ['--sz', d.size + 'px'], ['--gp', d.gap + 'px'], ['--sp', d.spacing + 'px'], ['--rad', c.glass.radius + 'px']]) m.style.setProperty(a, b);
    m.classList.toggle('lt', c.glass.tone === 'light'); const mb = $('.mb', m), md = $('.md', m); mb.style.display = c.bar.on ? '' : 'none'; mb.classList.toggle('gl', c.bar.style !== 'clear'); if (c.bar.style !== 'clear') mb.dataset.glass = 'bar'; else delete mb.dataset.glass; $('.mm', m).style.display = c.bar.menus ? '' : 'none'; md.className = `md ${d.position} ${d.icons}`; md.style.display = d.on ? '' : 'none';
  }); minis.forEach((m) => { m.dirty = true; });
}
function mountMini() { document.querySelectorAll('.mini, .wel .bg').forEach((h) => { const scr = store.scene.screen; const g = new Glass($('canvas', h), { host: h, wallpaper: true, map: (W, H) => { const v = { w: scr.w, h: (scr.w * H) / W }; return { screen: scr, off: { x: 0, y: (scr.h - v.h) / 2 }, view: v }; } }); g.setScene({ ...store.scene, hidden: false }); minis.push(g); }); refreshMini(); }

// ── Briques de réglage ──
const row = (t, s, c, dis) => `<div class="row ${dis ? 'dis' : ''}"><div><b>${t}</b>${s ? `<small>${s}</small>` : ''}</div>${c}</div>`;
const sw = (p, t, s, dis) => row(t, s, `<button class="sw" role="switch" aria-label="${t}" aria-checked="${!!get(p)}" data-sw="${p}"></button>`, dis);
const FMT = { pct: (v) => Math.round(v * 100) + ' %', px: (v) => v + ' px', x: (v) => '× ' + (+v).toFixed(2).replace('.', ','), ips: (v) => v + ' i/s', raw: (v) => v + ' %' };
const rg = (p, t, s, a, b, st, f, dis) => { const v = get(p); return row(t, s, `<div class="rg"><input type="range" aria-label="${t}" min="${a}" max="${b}" step="${st}" value="${v}" style="--v:${((v - a) / (b - a)) * 100}%" data-rg="${p}" data-f="${f}"><output>${FMT[f](v)}</output></div>`, dis); };
const seg = (p, t, s, o, dis) => row(t, s, `<div class="seg" role="group" aria-label="${t}">${o.map(([v, l]) => `<button aria-pressed="${String(get(p)) === String(v)}" data-seg="${p}" data-v="${v}">${l}</button>`).join('')}</div>`, dis);
const sel = (p, t, s, o) => row(t, s, `<select aria-label="${t}" data-sel="${p}">${o.map(([v, l]) => `<option value="${v}" ${String(get(p)) === String(v) ? 'selected' : ''}>${l}</option>`).join('')}</select>`);
const HIDE = (p, n) => seg(p, 'Affichage', { smart: `Intelligent : s’efface quand une fenêtre a besoin de la place ${n}, revient en touchant le bord.`, always: 'Toujours masqué : revient en touchant le bord de l’écran.', never: 'Toujours visible : les fenêtres agrandies s’arrêtent avant.' }[get(p)], [['smart', 'Intelligent'], ['always', 'Masqué'], ['never', 'Visible']]);
const rows = (...r) => `<div class="rows">${r.join('')}</div>`;
const h2 = (t, reset) => `<h2>${t}${reset ? `<button class="link" data-reset="${reset}">Valeurs d’origine</button>` : ''}</h2>`;
const head = (t, l) => `<h1>${t}</h1><p class="lead">${l}</p>`;

const PAGES = {
  accueil: () => head('Ton bureau', cfg().enabled ? 'Nacre est active. Chaque réglage s’applique tout de suite, et tout redevient comme avant quand tu la désactives.' : 'Nacre est désactivée : tu vois ici ce qu’elle donnera. Active-la avec l’interrupteur en bas à gauche.') + mini() +
    h2('Ambiances') + `<div class="gal">${AMB.map((a, i) => `<button class="wp" data-amb="${i}"><span class="im"><canvas data-w='${esc(JSON.stringify({ id: a.w[0], palette: a.w[1] }))}'></canvas></span><b>${a.n}</b><small>${a.d}</small></button>`).join('')}</div>` +
    h2('Raccourcis à connaître') + rows(...['spotlight', 'control', 'launchpad', 'wallpaper-next'].map((a) => cfg().shortcuts.find((s) => s.action === a && s.keys)).filter(Boolean).map((s) => row(act(s.action).label, '', `<span class="rec" style="background:none">${keys(s.keys)}</span>`))),
  fonds: () => { const w = cfg().wallpaper, cur = boot.walls.find((x) => x.id === w.id) || boot.walls[0], ps = JSON.stringify(w.palette || cur.palettes[0][1]), pal = w.palette || cur.palettes[0][1]; return head('Fonds d’écran', 'Des fonds animés calculés en direct, ou tes propres images et vidéos.') +
    `<div class="gal">${boot.walls.map((x) => `<button class="wp ${w.kind === 'shader' && w.id === x.id ? 'on' : ''}" data-wall="${x.id}"><span class="im"><canvas data-w='${esc(JSON.stringify({ id: x.id, palette: w.id === x.id ? w.palette : null }))}'></canvas></span><b>${x.name}</b><small>${x.note}</small></button>`).join('')}<button class="wp ${w.kind === 'file' ? 'on' : ''}" data-file><span class="im"><span class="add">${icon('plus', 28)}</span></span><b>Image ou vidéo</b><small>${w.kind === 'file' ? esc(w.file.split(/[\\/]/).pop()) : 'JPG, PNG, WebP, MP4, WebM…'}</small></button></div>` +
    (w.kind === 'shader' ? h2('Couleurs') + `<div class="pals">${cur.palettes.map(([n, p]) => `<button class="pal ${JSON.stringify(p) === ps ? 'on' : ''}" data-pal='${JSON.stringify(p)}'><i>${p.map((c) => `<span style="background:${c}"></span>`).join('')}</i>${n}</button>`).join('')}</div><div class="rows" style="margin-top:12px">${row('Tes couleurs', 'Compose ta propre palette, de l’ombre à la lumière.', `<div class="cols">${pal.map((c, i) => `<input type="color" value="${c}" data-col="${i}" aria-label="Couleur ${i + 1}">`).join('')}</div>`)}</div>` : '') +
    h2('Mouvement', 'wallpaper') + rows(sw('wallpaper.on', 'Afficher le fond de Nacre', 'Désactivé, ton fond Windows habituel reste en place.'), rg('wallpaper.speed', 'Vitesse', 'À zéro, l’image est fixe et ne consomme presque rien.', 0, 3, 0.1, 'x'), rg('wallpaper.fps', 'Fluidité', 'Plus fluide demande davantage à la carte graphique.', 10, 60, 5, 'ips'), rg('wallpaper.quality', 'Netteté', '', 0.35, 1, 0.05, 'pct'), sw('wallpaper.pauseBattery', 'Ralentir sur batterie', ''), sel('wallpaper.rotate', 'Changer automatiquement', '', [[0, 'Jamais'], [10, 'Toutes les 10 minutes'], [30, 'Toutes les 30 minutes'], [60, 'Toutes les heures'], [240, 'Toutes les 4 heures'], [1440, 'Chaque jour']])); },
  dock: () => { const d = cfg().dock; return head('Dock', 'Clic droit sur une icône pour l’épingler, glisse-la pour la déplacer, ou hors du dock pour la retirer.') + mini() +
    rows(sw('dock.on', 'Afficher le dock', ''), seg('dock.position', 'Position', '', [['left', 'Gauche'], ['bottom', 'Bas'], ['right', 'Droite']]), seg('dock.icons', 'Style des icônes', '', [['color', 'Couleur'], ['glass', 'Verre'], ['mono', 'Neutre']])) +
    h2('Taille', 'dock') + rows(rg('dock.size', 'Icônes', '', 30, 84, 1, 'px'), rg('dock.spacing', 'Écart entre les icônes', '', 0, 20, 1, 'px'), rg('dock.gap', 'Distance au bord', '', 0, 28, 1, 'px'), sw('dock.magnify', 'Effet loupe', 'Les icônes grossissent sous le pointeur.'), rg('dock.magnification', 'Force de la loupe', '', 1.1, 2, 0.05, 'x', !d.magnify)) +
    h2('Comportement') + rows(HIDE('dock.hide', 'du dock'), sw('dock.showRunning', 'Montrer les applications ouvertes', ''), sw('dock.showApps', 'Bouton « Applications »', ''), sw('dock.showTrash', 'Corbeille', ''), sw('dock.labels', 'Nom au survol', '')); },
  barre: () => head('Barre de menus', 'En haut de l’écran : l’application active, ses menus, l’heure et les raccourcis système.') + mini() + rows(sw('bar.on', 'Afficher la barre', ''), HIDE('bar.hide', 'de la barre'), seg('bar.style', 'Aspect', '', [['clear', 'Transparente'], ['glass', 'Verre']]), rg('bar.height', 'Hauteur', '', 24, 42, 1, 'px'), sw('bar.menus', 'Menus Fichier, Édition…', 'Seules les commandes comprises par l’application active sont affichées.')) +
    h2('Informations', 'bar') + rows(sw('bar.media', 'Morceau en cours', ''), sw('bar.battery', 'Batterie', 'Sur les ordinateurs portables.'), sw('bar.date', 'Date', ''), sw('bar.seconds', 'Secondes', ''), sw('bar.h24', 'Horloge sur 24 heures', '')),
  verre: () => head('Verre et couleurs', 'La matière du dock, de la recherche, des menus et du centre de contrôle.') + mini(true) + rows(seg('glass.tone', 'Teinte', '', [['dark', 'Fumée'], ['light', 'Laiteuse'], ['auto', 'Selon Windows']]), rg('glass.tint', 'Opacité', '', 0, 0.9, 0.02, 'pct'), rg('glass.blur', 'Dépoli', '', 0, 1, 0.02, 'pct'), rg('glass.refraction', 'Réfraction', 'Déviation de l’image sur les bords.', 0, 1, 0.02, 'pct'), rg('glass.aberration', 'Dispersion', 'Liseré arc-en-ciel, comme dans un prisme.', 0, 1, 0.02, 'pct'), rg('glass.rim', 'Reflet du bord', '', 0, 1, 0.02, 'pct'), rg('glass.shadow', 'Ombre', '', 0, 1, 0.02, 'pct'), rg('glass.radius', 'Arrondi', '', 0, 34, 1, 'px')) +
    h2('Couleur d’accent', 'glass') + rows(row('Accent', 'Sélections, application active, interrupteurs.', `<div class="cols">${['#ff5d8f', '#ff8a2b', '#e3b02f', '#1fc791', '#2f9bff', '#8d6bff'].map((c) => `<button class="c ${cfg().glass.accent === c ? 'on' : ''}" style="background:${c}" data-acc="${c}" aria-label="${c}"></button>`).join('')}<input type="color" value="${cfg().glass.accent}" data-accent aria-label="Autre couleur"></div>`)),
  applis: () => { const g = (t, l, d) => (l.length ? h2(t) + `<p class="lead" style="margin:-4px 0 10px">${d}</p><div class="rows">${l.map((a) => `<div class="row ap"><span class="apic">${a.icon ? `<img src="${esc(a.icon)}" alt="">` : icon(a.glyph || 'apps', 20)}</span><div><b>${esc(a.name)}</b></div><button class="sw" role="switch" aria-label="Afficher ${esc(a.name)}" aria-checked="${!a.hidden}" data-app="${esc(a.id)}"></button></div>`).join('')}</div>` : '');
    return head('Applications', 'Choisis celles qui apparaissent dans le panneau et la recherche. Masquer une application ne la désinstalle pas.') + (all.length ? g('Tes applications', all.filter((a) => !a.kind), 'Visibles d’office.') + g('Accessoires de Windows', all.filter((a) => a.kind === 'accessoire'), 'Rarement utiles, masqués d’office pour gagner de la place.') + g('Outils sensibles', all.filter((a) => a.kind === 'sensible'), 'Ils peuvent dérégler Windows ou un pilote. Masqués d’office, tu peux toujours les trouver en tapant leur nom exact.') : '<div class="note">Chargement des applications…</div>'); },
  fenetres: () => head('Fenêtres', 'Animations et placement des fenêtres de toutes tes applications.') + rows(sw('windows.fit', 'Ajuster les nouvelles fenêtres', 'Une fenêtre qui s’ouvre hors de l’écran y est ramenée.'), sw('windows.genie', 'Aspirer vers le dock', 'Une fenêtre réduite depuis le dock coule vers son icône.'), rg('windows.speed', 'Vitesse de l’animation', '', 0.5, 2, 0.1, 'x', !cfg().windows.genie), rg('windows.gap', 'Marge autour des fenêtres placées', 'Pour les raccourcis « moitié gauche », « tiers central »…', 0, 40, 1, 'px')) +
    h2('Boutons de couleur') + rows(sw('windows.lights', 'Pastilles rouge, jaune, verte', 'Expérimental. Elles recouvrent les boutons de la fenêtre active. Certaines applications dessinent leur propre barre de titre et ne sont pas prises en charge.')),
  recherche: () => { const s = cfg().shortcuts.find((x) => x.action === 'spotlight' && x.keys); return head('Recherche', s ? `Ouvre-la avec <b>${esc(s.keys.replace(/\+/g, ' + '))}</b>, puis tape un nom d’application, un calcul ou un fichier.` : 'Aucun raccourci ne l’ouvre pour l’instant. Ajoute-en un dans « Raccourcis clavier ».') + rows(sw('search.files', 'Fichiers et dossiers', 'Utilise l’index de recherche de Windows.'), sw('search.calc', 'Calculatrice', 'Par exemple 89,90 − 15 % ou racine(2) × 4.'), sw('search.commands', 'Actions et paramètres Windows', 'Par exemple « verrouiller » ou « bluetooth ».'), sw('search.web', 'Recherche sur le web', ''), sel('search.engine', 'Moteur', '', boot.engines)); },
  controle: () => head('Centre de contrôle', 'Choisis ce qui apparaît quand tu cliques sur les interrupteurs en haut à droite.') + `<div class="chips">${[['wifi', 'wifi', 'Wi-Fi'], ['bluetooth', 'bluetooth', 'Bluetooth'], ['media', 'music', 'Musique'], ['dark', 'dark', 'Thème sombre'], ['night', 'night', 'Éclairage nocturne'], ['taskview', 'windows', 'Vue des fenêtres'], ['project', 'project', 'Projeter'], ['capture', 'capture', 'Capture d’écran'], ['record', 'record', 'Enregistrer l’écran'], ['focus', 'moon', 'Ne pas déranger'], ['lock', 'lock', 'Verrouiller'], ['wallpaper', 'shuffle', 'Fond suivant'], ['display', 'sun', 'Luminosité'], ['sound', 'volume', 'Volume']].map(([k, i, l]) => `<button class="chip" aria-pressed="${cfg().control.modules.includes(k)}" data-mod="${k}">${icon(i, 20)}${l}</button>`).join('')}</div>` +
    h2('Éclairage nocturne', 'control') + rows(rg('general.nightStrength', 'Intensité', 'Réchauffe les couleurs de l’écran le soir.', 10, 100, 5, 'raw')),
  raccourcis: () => head('Raccourcis clavier', 'Associe n’importe quelle combinaison à une action, une application, un site, une commande ou un texte.') + `<div class="btns" style="margin-bottom:14px"><button class="btn pri" data-add>Ajouter un raccourci</button></div>${cfg().shortcuts.length ? `<div class="rows">${cfg().shortcuts.map(scRow).join('')}</div>` : '<div class="note">Aucun raccourci pour l’instant.</div>'}` +
    h2('Touche Windows', 'shortcuts') + rows(sel('general.winTap', 'Appui seul sur la touche Windows', 'Remplace le menu Démarrer. Les combinaisons comme Win + E continuent de fonctionner.', [['none', 'Menu Démarrer (normal)'], ['launchpad', 'Toutes les applications'], ['spotlight', 'Recherche'], ['control', 'Centre de contrôle']])) + '<div class="note"><b>Sortie de secours :</b> Ctrl + Alt + Maj + Q quitte Nacre et remet Windows en état, à tout moment.</div>',
  general: () => head('Général', 'Démarrage, barre des tâches et sauvegarde de tes réglages.') + rows(sw('general.autostart', 'Lancer Nacre au démarrage', ''), seg('general.taskbar', 'Barre des tâches Windows', 'Masquée, elle reste accessible 10 secondes depuis le menu Nacre.', [['hide', 'Masquer'], ['keep', 'Garder']]), sw('general.hud', 'Bulles d’information', 'Volume, luminosité et fond d’écran quand tu utilises un raccourci.')) +
    h2('Profil') + rows(row('Sauvegarder ou partager', 'Un fichier .nacre contient tous tes réglages, raccourcis compris.', '<div class="btns"><button class="btn" data-exp>Exporter</button><button class="btn" data-imp>Importer</button></div>'), row('Tout réinitialiser', 'Remet tous les réglages d’origine, y compris les icônes du dock.', '<button class="btn" data-reset="">Réinitialiser</button>')) +
    h2('Dépannage') + rows(row('Journal', 'Utile si quelque chose ne marche pas.', '<button class="btn" data-log>Ouvrir le journal</button>'), row('Quitter', 'Remet la barre des tâches et ton fond d’écran.', '<button class="btn" data-quit>Quitter Nacre</button>')) + `<p class="lead" style="margin-top:23px">Nacre ${boot.version}</p>`
};

// ── Raccourcis ──
const act = (id) => boot.actions.find((a) => a.id === id) || boot.actions[0];
const KN = { Left: '←', Right: '→', Up: '↑', Down: '↓', Space: 'Espace', Shift: 'Maj', Delete: 'Suppr', Backspace: 'Retour', Enter: 'Entrée', Escape: 'Échap', Home: 'Début', End: 'Fin', PageUp: 'Pg préc', PageDown: 'Pg suiv', Plus: '+' };
const keys = (k) => k.split('+').map((x) => `<kbd>${esc(KN[x] || x.replace(/^num/, 'Pavé '))}</kbd>`).join('');
const GR = [...new Set(boot.actions.map((a) => a.group))];
function argUi(s, a) {
  const t = (ph) => `<input class="txt" data-arg="${s.id}" value="${esc(s.arg)}" placeholder="${ph}" spellcheck="false" aria-label="${a.label}">`, o = (l) => `<select data-arg="${s.id}" aria-label="${a.label}">${l.map(([v, n]) => `<option value="${esc(v)}" ${v === s.arg ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select>`;
  switch (a.arg) { case 'zone': return o(boot.zones); case 'wallpaper': return o([['', 'Choisir…'], ...boot.walls.map((w) => [w.id, w.name])]); case 'app': return o([['', 'Choisir…'], ...apps.map((x) => [x.id, x.name]), ...(s.arg && !apps.some((x) => x.id === s.arg) ? [[s.arg, s.arg.split(/[\\/]/).pop()]] : [])]) + `<button class="btn" data-pick="app" data-id="${s.id}" title="Choisir un programme">…</button>`; case 'path': return t('C:\\Dossier') + `<button class="btn" data-pick="folder" data-id="${s.id}" title="Parcourir">…</button>`; case 'url': return t('exemple.fr'); case 'command': return t('notepad C:\\note.txt'); case 'text': return t('Bonjour,'); case 'keys': return t('Ctrl+Shift+T'); default: return ''; }
}
const scRow = (s) => { const a = act(s.action), st = cfg().enabled ? sc[s.id] : 'ok', bad = s.keys && (st === 'pris' || st === 'double'); return `<div class="sc">${icon(a.icon, 21)}<select data-act="${s.id}" aria-label="Action">${GR.map((g) => `<optgroup label="${g}">${boot.actions.filter((x) => x.group === g).map((x) => `<option value="${x.id}" ${x.id === s.action ? 'selected' : ''}>${esc(x.label)}</option>`).join('')}</optgroup>`).join('')}</select><div class="arg">${argUi(s, a)}</div><button class="rec ${bad ? 'bad' : ''}" data-rec="${s.id}">${s.keys ? keys(s.keys) : 'Définir les touches'}</button><button class="x" data-del="${s.id}" aria-label="Supprimer">${icon('close', 17)}</button>${bad ? `<div class="warn">${st === 'double' ? 'Cette combinaison est déjà utilisée plus haut dans la liste.' : 'Windows ou une autre application utilise déjà cette combinaison. Choisis-en une autre.'}</div>` : ''}</div>`; };
const setSc = (id, p) => put('shortcuts', cfg().shortcuts.map((s) => (s.id === id ? { ...s, ...p } : s)));
let rec = null, layoutMap = null; navigator.keyboard && navigator.keyboard.getLayoutMap().then((m) => { layoutMap = m; }).catch(() => {});
const CODES = { ArrowLeft: 'Left', ArrowRight: 'Right', ArrowUp: 'Up', ArrowDown: 'Down', Space: 'Space', Enter: 'Enter', NumpadEnter: 'Enter', Tab: 'Tab', Delete: 'Delete', Insert: 'Insert', Home: 'Home', End: 'End', PageUp: 'PageUp', PageDown: 'PageDown', PrintScreen: 'PrintScreen', Backspace: 'Backspace' };
function combo(e) {
  const m = [e.ctrlKey && 'Ctrl', e.altKey && 'Alt', e.shiftKey && 'Shift', e.metaKey && 'Win'].filter(Boolean); let k = CODES[e.code] || (/^F\d+$/.test(e.code) && e.code) || (/^Digit\d$/.test(e.code) && e.code[5]) || (/^Numpad\d$/.test(e.code) && 'num' + e.code[6]);
  if (!k && !/^(Control|Alt|Shift|Meta|AltGraph)/.test(e.key)) { const c = (layoutMap && layoutMap.get(e.code)) || (/^Key[A-Z]$/.test(e.code) ? e.code[3] : ''); if (/^[a-z,.;=\-\/[\]\\]$/i.test(c)) k = c.toUpperCase(); }
  return { m, k };
}
function stopRec() { if (!rec) return; rec = null; api('record-keys', false); render(false); }
addEventListener('keydown', async (e) => {
  if (!rec) return; e.preventDefault(); e.stopPropagation(); const { m, k } = combo(e), b = $(`[data-rec="${rec}"]`);
  if (e.key === 'Escape' && !m.length) return stopRec(); if (e.key === 'Backspace' && !m.length) { await setSc(rec, { keys: '' }); return stopRec(); }
  if (!k) { b.innerHTML = m.length ? m.map((x) => `<kbd>${KN[x] || x}</kbd>`).join('') + ' …' : 'Appuie sur les touches'; return; }
  if (!/^F\d+$|^PrintScreen$/.test(k) && !m.some((x) => x !== 'Shift')) { b.textContent = 'Ajoute Ctrl, Alt ou Win'; return; }
  const v = [...m, k].join('+'); const id = rec; rec = null; await setSc(id, { keys: v }); await api('record-keys', false); render(false);
}, true);
addEventListener('blur', stopRec);

function render(anim = true) {
  const m = $('main'), y = m ? m.scrollTop : 0;
  root.innerHTML = `<div class="dragbar"></div><div class="winb"><button data-win="min" aria-label="Réduire">${icon('minus', 16)}</button><button data-win="max" aria-label="Agrandir">${icon('square', 16)}</button><button data-win="close" aria-label="Fermer">${icon('close', 16)}</button></div><aside><div class="brand">${LOGO(27, false)}Nacre</div>${NAV.map(([k, i, l]) => `<button data-go="${k}" class="${k === page ? 'on' : ''}">${icon(i, 19)}${l}</button>`).join('')}<div class="fil"></div><div class="power"><span>${cfg().enabled ? 'Nacre active' : 'Désactivée'}</span><button class="sw" role="switch" aria-label="Activer Nacre" aria-checked="${cfg().enabled}" data-sw="enabled"></button></div></aside><main><div class="pg ${anim ? 'in' : ''}">${PAGES[page]()}</div></main>`;
  if (!cfg().welcomed) { const w = document.createElement('div'); w.className = 'wel'; w.innerHTML = `<div class="bg"><canvas></canvas><div style="position:absolute;inset:0;display:grid;align-items:end"><div class="card" data-glass="soft">${LOGO(46, false)}<h1>Nacre</h1><p>Un bureau en verre pour Windows, entièrement réglable.</p><ul><li>${icon('dock', 20)}Un dock et une barre de menus remplacent la barre des tâches</li><li>${icon('image', 20)}Un fond vivant se place derrière tes icônes</li><li>${icon('restart', 20)}Tout redevient comme avant dès que tu quittes</li></ul><div class="btns"><button class="btn pri" data-wel="1">Activer Nacre</button><button class="btn sec" data-wel="0">Régler d’abord</button></div></div></div></div>`; root.append(w); }
  if (!anim) $('main').scrollTop = y; thumbs(); mountMini();
}
root.addEventListener('click', async (e) => {
  const t = e.target.closest('button'); if (!t) return; const d = t.dataset;
  if (d.app) { const v = t.getAttribute('aria-checked') !== 'true', a = all.find((x) => x.id === d.app); t.setAttribute('aria-checked', v); a.hidden = !v; return api('app-hide', { id: d.app, on: !v }); }
  if (d.go) { page = d.go; if (page === 'applis') loadAll(); if (page === 'raccourcis' && !apps.length) apps = (await api('apps')) || []; return render(); }
  if (d.win) return api('window', d.win);
  if (d.wel) { await api('set', { welcomed: true, enabled: d.wel === '1' }); store.scene.config = { ...cfg(), welcomed: true, enabled: d.wel === '1' }; return render(); }
  if (d.sw) { const v = !get(d.sw); t.setAttribute('aria-checked', v); await put(d.sw, v); return setTimeout(() => render(false), 230); }
  if (d.seg) { await put(d.seg, d.v); t.parentNode.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', b === t)); if (/\.hide$/.test(d.seg)) render(false); return; }
  if (d.wall) { await api('set', { wallpaper: { kind: 'shader', id: d.wall, palette: null } }); return render(false); }
  if ('file' in d) { const f = await api('pick-file', 'wall'); if (f) { await api('set', { wallpaper: { kind: 'file', file: f } }); render(false); } return; }
  if (d.pal) { await put('wallpaper.palette', JSON.parse(d.pal)); return render(false); }
  if (d.acc) { await put('glass.accent', d.acc); return render(false); }
  if (d.amb) { const a = AMB[d.amb]; await api('set', { wallpaper: { kind: 'shader', id: a.w[0], palette: a.w[1] }, glass: a.g, dock: { icons: a.i } }); render(false); return toast(`Ambiance « ${a.n} » appliquée`); }
  if (d.mod) { const m = cfg().control.modules; await put('control.modules', m.includes(d.mod) ? m.filter((x) => x !== d.mod) : [...m, d.mod]); return render(false); }
  if ('add' in d) { const id = 's' + Date.now(); await put('shortcuts', [{ id, keys: '', action: 'app', arg: '' }, ...cfg().shortcuts]); return render(false); }
  if (d.del) { await put('shortcuts', cfg().shortcuts.filter((s) => s.id !== d.del)); return render(false); }
  if (d.rec) { if (rec) return; rec = d.rec; await api('record-keys', true); t.classList.add('live'); t.textContent = 'Appuie sur les touches'; t.focus(); return; }
  if (d.pick) { const f = await api('pick-file', d.pick); if (f) { await setSc(d.id, { arg: f }); render(false); } return; }
  if ('reset' in d) { if (!d.reset && !t.dataset.sure) { t.dataset.sure = 1; t.textContent = 'Confirmer'; setTimeout(() => { if (t.isConnected) { delete t.dataset.sure; t.textContent = 'Réinitialiser'; } }, 3500); return; } await api('reset', d.reset || null); render(false); return toast('Réglages d’origine rétablis'); }
  if ('exp' in d) { if (await api('export-config')) toast('Profil exporté'); return; }
  if ('imp' in d) { const r = await api('import-config'); if (r) { render(false); toast(r === 'ok' ? 'Profil importé' : 'Ce fichier n’est pas un profil Nacre'); } return; }
  if ('log' in d) return api('open-log'); if ('quit' in d) return api('act', { id: 'quit' });
});
let pend = {}, pt; const live = (p, v) => { put(p, v); }; // l'aperçu suit immédiatement
root.addEventListener('input', (e) => {
  const t = e.target, d = t.dataset;
  if (d.rg) { t.style.setProperty('--v', ((t.value - t.min) / (t.max - t.min)) * 100 + '%'); t.nextElementSibling.textContent = FMT[d.f](+t.value); pend[d.rg] = +t.value; if (!pt) pt = setTimeout(() => { pt = null; const p = pend; pend = {}; for (const k in p) live(k, p[k]); }, 45); }
  if ('accent' in d) live('glass.accent', t.value);
  if (d.col) { const cur = boot.walls.find((x) => x.id === cfg().wallpaper.id) || boot.walls[0], p = [...(cfg().wallpaper.palette || cur.palettes[0][1])]; p[+d.col] = t.value; live('wallpaper.palette', p); }
});
root.addEventListener('change', async (e) => {
  const t = e.target, d = t.dataset;
  if (d.sel) await put(d.sel, typeof get(d.sel) === 'number' ? +t.value : t.value);
  if (d.act) { const a = act(t.value); if (a.arg === 'app' && !apps.length) apps = (await api('apps')) || []; await setSc(d.act, { action: t.value, arg: a.arg === 'zone' ? 'left' : '' }); render(false); }
  if (d.arg) await setSc(d.arg, { arg: t.value });
  if (d.col || 'accent' in d) render(false);
});
on('shortcut-state', (s) => { const ch = JSON.stringify(s) !== JSON.stringify(sc); sc = s; if (ch && page === 'raccourcis' && !rec && !/INPUT|SELECT/.test(document.activeElement?.tagName)) render(false); });
on('config', (c) => { if (c.enabled !== ($('[data-sw=enabled]')?.getAttribute('aria-checked') === 'true') && !rec) setTimeout(() => render(false), 250); });
const loadAll = () => api('apps-all').then((l) => { all = l || []; if (page === 'applis') render(false); });
on('apps', () => { if (page === 'applis') loadAll(); });
on('goto', (p) => { if (PAGES[p]) { page = p; if (p === 'applis') loadAll(); render(); } });
addEventListener('resize', refreshMini);
render();
