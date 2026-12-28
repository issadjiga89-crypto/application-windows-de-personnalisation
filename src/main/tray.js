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
module.exports = { clean, winx, taskbar, OPEN };
