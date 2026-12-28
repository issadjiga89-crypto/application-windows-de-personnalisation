// Menus de l'application active, utilisés par la barre du haut et par les docks qui l'intègrent.
/** État partagé : fenêtre active et fenêtres ouvertes. */
export const C = { fg: null, wins: [], names: new Map() };
export const setModel = (m) => { C.wins = m.items.flatMap((i) => i.windows.map((w) => ({ ...w, app: i.name }))); C.names = new Map(C.wins.map((w) => [w.hwnd, w.app])); };
const pretty = (e) => { const b = (e || '').split(/[\\/]/).pop().replace(/\.exe$/i, ''); return b ? b[0].toUpperCase() + b.slice(1) : ''; };
export const appName = () => (C.fg && C.fg.app ? C.names.get(C.fg.hwnd) || pretty(C.fg.exe) || C.fg.title : 'Bureau');
const A = (id, arg) => ({ act: [id, arg] }), K = (key, hint) => ({ key, hint });
// Chaque type d'application n'affiche que les commandes qu'il comprend réellement
const FAMILY = [['web', /^(chrome|msedge|firefox|brave|opera|vivaldi|arc)$/i], ['files', /^explorer$/i], ['doc', /^(winword|excel|powerpnt|onenote|notepad|notepad\+\+|wordpad|soffice(\.bin)?|swriter|scalc|mspaint|paintdotnet|photoshop|illustrator|acrobat|acrord32|gimp.*|krita|blender)$/i], ['code', /^(code|cursor|devenv|sublime_text|idea64|pycharm64|webstorm64|studio64)$/i]];
export const family = () => { if (!C.fg || !C.fg.app) return 'desktop'; const e = (C.fg.exe || '').split(/[\\/]/).pop().replace(/\.exe$/i, ''), f = FAMILY.find(([, r]) => r.test(e)); return f ? f[0] : 'other'; };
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
export const MENUS = {
  logo: () => [{ t: 'Réglages de Nacre…', ...A('settings') }, { t: 'Paramètres Windows…', ...A('url', 'ms-settings:') }, 0, { t: 'Widgets…', ...A('widgets') }, 0, { t: 'Rouvrir les fenêtres réduites', ...A('restore-all') }, { t: 'Montrer la barre des tâches (10 s)', ...A('taskbar-peek') }, 0, { t: 'Verrouiller', ...A('lock') }, { t: 'Mettre en veille', ...A('sleep') }, { t: 'Redémarrer…', ...A('restart') }, { t: 'Éteindre…', ...A('shutdown') }, 0, { t: 'Quitter Nacre', ...A('quit') }],
  app: () => (family() === 'desktop' ? [{ t: 'Toutes les applications', ...A('launchpad') }, { t: 'Rechercher…', ...A('spotlight') }, 0, { t: 'Réglages de Nacre…', ...A('settings') }] : [{ t: 'Réduire', ...A('win-min') }, { t: 'Agrandir ou rétablir', ...A('win-max') }, 0, CLOSE]),
  Fichier: () => FILE[family()](),
  Édition: () => [{ t: 'Annuler', ...K('undo', 'Ctrl Z') }, { t: 'Rétablir', ...K('redo', 'Ctrl Y') }, 0, { t: 'Couper', ...K('cut', 'Ctrl X') }, { t: 'Copier', ...K('copy', 'Ctrl C') }, { t: 'Coller', ...K('paste', 'Ctrl V') }, { t: 'Tout sélectionner', ...K('all', 'Ctrl A') }, ...(/web|doc|code|files/.test(family()) ? [0, { t: 'Rechercher…', ...K('find', 'Ctrl F') }] : [])],
  Affichage: () => VIEW[family()](),
  Aller: () => [...(/web|files/.test(family()) ? [{ t: 'Page précédente', ...K('back', 'Alt ←') }, { t: 'Page suivante', ...K('forward', 'Alt →') }, 0] : []), ...[['Dossier personnel', 'home'], ['Bureau', 'desktop'], ['Documents', 'documents'], ['Téléchargements', 'downloads'], ['Images', 'pictures'], ['Musique', 'music'], ['Vidéos', 'videos'], ['Ce PC', 'pc']].map(([t, f]) => ({ t, folder: f }))],
  Fenêtre: () => [...(family() === 'desktop' ? [] : [{ t: 'Moitié gauche', ...A('snap', 'left') }, { t: 'Moitié droite', ...A('snap', 'right') }, { t: 'Presque plein écran', ...A('snap', 'almost') }, { t: 'Centrer', ...A('snap', 'center') }, 0]), { t: 'Vue des fenêtres', ...A('taskview') }, ...(C.wins.length ? [0, ...C.wins.slice(0, 10).map((w) => ({ t: w.title, check: C.fg && C.fg.app && C.fg.hwnd === w.hwnd, ...A('win-activate', w.hwnd) }))] : [])]
};
export const shownMenus = () => { const f = family(); return ['Fichier', 'Édition', 'Affichage', 'Aller', 'Fenêtre'].filter((m) => (m === 'Fichier' ? FILE[f] : m === 'Affichage' ? VIEW[f] : m === 'Édition' ? f !== 'desktop' : true)); };
