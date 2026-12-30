'use strict';
// Icônes de la zone de notification : noms lisibles, doublons de Nacre écartés.
const base = (p) => (p || '').split(/[\\/]/).pop().replace(/\.exe$/i, '');
// Son, réseau et batterie ont déjà leur place dans Nacre
const SYSTEM = /^(haut-parleurs?|speakers?|casque|headphones?|réseau|network|accès (à )?internet|internet access|pas d.accès|no internet|non connecté|not connected|wi-?fi|batterie|battery|\d+ ?%)|\d+ ?% (disponibles?|available|restants?|remaining)|(haut-parleur|speaker|audio)[^\n]*\d+ ?%$/i;
/** Clé stable d'une icône : le programme, puis son numéro s'il en affiche plusieurs. */
function clean(list, ownPid, isOwn = () => false) {
  const n = {}, out = [];
  for (const t of list || []) {
    if (!t || t.pid === ownPid || isOwn(t)) continue; const exe = base(t.exe), tip = String(t.tip || '').replace(/\r/g, '').trim();
    if (/^explorer$/i.test(exe) && SYSTEM.test(tip)) continue;
    const k0 = /^explorer$/i.test(exe) ? 'win:' + t.cls + ':' + t.uid : exe.toLowerCase(); n[k0] = (n[k0] || 0) + 1;
    out.push({ key: n[k0] > 1 ? k0 + '#' + n[k0] : k0, hwnd: t.hwnd, uid: t.uid, img: t.img || null, name: tip.split('\n')[0] || (exe ? exe[0].toUpperCase() + exe.slice(1) : 'Icône'), tip: tip || exe });
  }
  return out;
}
/** Menu Win + X : les mêmes entrées que Windows. */
const OPEN = {
  apps: ['Applications et fonctionnalités', 'ms-settings:appsfeatures'], power: ['Options d’alimentation', 'ms-settings:powersleep'], events: ['Observateur d’événements', 'eventvwr.msc'], system: ['Système', 'ms-settings:about'],
  devices: ['Gestionnaire de périphériques', 'devmgmt.msc'], network: ['Connexions réseau', 'ms-settings:network-status'], disks: ['Gestion des disques', 'diskmgmt.msc'], computer: ['Gestion de l’ordinateur', 'compmgmt.msc'],
  shell: ['Windows PowerShell', 'powershell.exe'], shelladmin: ['Windows PowerShell (administrateur)', 'powershell.exe', '', true], taskmgr: ['Gestionnaire des tâches', 'taskmgr.exe'], settings: ['Paramètres', 'ms-settings:'], explorer: ['Explorateur de fichiers', 'explorer.exe'], taskbar: ['Paramètres de la barre des tâches', 'ms-settings:taskbar'], notifs: ['Réglages des notifications', 'ms-settings:notifications']
};
const O = (k, t) => ({ t: t || OPEN[k][0], act: ['open-win', k] }), A = (t, id, arg) => ({ t, act: [id, arg] });
const winx = () => [O('apps'), O('power'), O('events'), O('system'), O('devices'), O('network'), O('disks'), O('computer'), O('shell'), O('shelladmin'), 0, O('taskmgr'), O('settings'), O('explorer'), A('Rechercher', 'spotlight'), A('Exécuter…', 'win-do', 'run'), 0, { t: 'Arrêter ou se déconnecter', sub: [A('Verrouiller', 'lock'), A('Se déconnecter…', 'logoff'), A('Mettre en veille', 'sleep'), 0, A('Redémarrer…', 'restart'), A('Éteindre…', 'shutdown')] }, A('Bureau', 'desktop')];
/** Clic droit sur la barre ou le dock : l'équivalent du menu de la barre des tâches. */
const taskbar = (wins) => [O('taskmgr'), A('Afficher le bureau', 'desktop'), A('Vue des fenêtres', 'taskview'), ...(wins ? [{ t: 'Ranger les fenêtres', sub: [A('En cascade', 'win-do', 'cascade'), A('Empilées', 'win-do', 'stack'), A('Côte à côte', 'win-do', 'side'), 0, A('Choisir un emplacement…', 'layouts')] }, A('Rouvrir les fenêtres réduites', 'restore-all')] : []), 0, A('Icônes cachées', 'tray'), A('Clavier tactile', 'win-do', 'keyboard'), A('Notifications', 'notifications'), 0, A('Montrer la barre des tâches (20 s)', 'taskbar-peek', 20000), O('taskbar'), A('Réglages de la barre et du dock…', 'settings', 'dock')];
/** Clic droit sur le bureau vide. `s` : état des icônes ; `o` : ce qui est actif dans Nacre. */
const desk = (s, o) => { const K = (t, op, check) => ({ t, check, call: ['desk-do', op] }), S = (t, p, check) => ({ t, check, call: ['set', p] }); return [
  { t: 'Affichage', icon: 'apps', sub: [...(s ? [K('Grandes icônes', 'size:96', s.size >= 72), K('Icônes moyennes', 'size:48', s.size >= 40 && s.size < 72), K('Petites icônes', 'size:32', s.size < 40), 0, K('Réorganiser automatiquement', 'auto', s.auto), K('Aligner sur la grille', 'grid', s.grid), 0] : []), K('Afficher ou masquer les icônes', 'icons'), S('Afficher les widgets', { widgets: { on: !o.widgets } }, o.widgets)] },
  ...(s ? [{ t: 'Trier par', icon: 'layout', sub: [K('Nom', 'sort:name'), K('Date de modification', 'sort:date'), K('Type', 'sort:type'), K('Taille', 'sort:size')] }] : []),
  { ...K('Actualiser', 'refresh'), icon: 'restart' }, 0,
  { ...K('Coller', 'paste'), icon: 'file', off: !o.files },
  { t: 'Nouveau', icon: 'plus', sub: [{ t: 'Dossier', icon: 'folder', call: ['new-folder'] }, { t: 'Document texte', icon: 'text', call: ['new-text'] }, 0, { t: 'Note sur le bureau', icon: 'pencil', call: ['widget-add', { type: 'notes', size: 'm' }] }] }, 0,
  { t: 'Fond d’écran', icon: 'image', sub: [{ ...A('Fond suivant', 'wallpaper-next'), icon: 'shuffle' }, 0, ...o.walls.map((w) => ({ t: w.name, check: w.on, act: ['wallpaper-set', w.id] })), 0, A('Tous les fonds…', 'settings', 'fonds')] },
  { t: 'Widgets', icon: 'widgets', sub: [A('Ajouter un widget…', 'widgets'), { t: 'Écran de départ', call: ['depart'] }, 0, A('Réglages des widgets…', 'settings', 'widgets')] },
  { t: 'Dock', icon: 'dock', sub: [['classic', 'Classique'], ['compact', 'Compact'], ['islands', 'Îlots'], ['full', 'Pleine largeur']].map(([v, t]) => S(t, { dock: { layout: v } }, o.layout === v)) },
  ...(o.profils ? [{ t: 'Profils', icon: 'bolt', sub: [...o.profils.map((p) => ({ t: p.name, check: p.on, call: ['pro-force', p.on ? null : p.id] })), 0, A('Gérer les profils…', 'settings', 'pro')] }] : []), 0,
  { ...K('Ouvrir PowerShell ici', 'term'), icon: 'terminal' }, { ...A('Paramètres d’affichage', 'url', 'ms-settings:display'), icon: 'desktop' }, { ...A('Personnaliser Nacre…', 'settings'), icon: 'gear' }, 0, K('Menu classique de Windows', 'classic')
]; };
module.exports = { clean, winx, taskbar, desk, OPEN };
