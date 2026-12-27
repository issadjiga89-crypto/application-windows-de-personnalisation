'use strict';
// Trie les applications : ce qui est sensible ou accessoire est masqué d'office, l'utilisateur garde le dernier mot.
const JUNK = /désinstall|uninstall|readme|lisez-moi|release notes|website|site web|\bhelp\b|documentation/i;
// Sensible : peut abîmer Windows ou un pilote s'il est ouvert par curiosité
const SENSITIVE_EXE = /\\(regedit|regedt32|cmd|powershell|powershell_ise|pwsh|mmc|msconfig|dfrgui|cleanmgr|iscsicpl|odbcad32|mdsched|perfmon|resmon|msinfo32|recoverydrive|taskschd|eventvwr|compmgmt|services|dcomcnfg|printmanagement|secpol|gpedit|install-filter-win|install-filter|inf-wizard|testlibusb-win)\.(exe|msc|cpl)$|\.msc$/i;
const SENSITIVE_NAME = new RegExp('^(' + [
  'éditeur du registre', 'registry editor', 'services( de composants)?', 'component services', 'configuration du système', 'system configuration', 'gestion de l.(ordinateur|impression)', 'computer management', 'print management',
  'défragmenter et optimiser.*', 'defragment and optimi.*', 'diagnostic de mémoire windows', 'windows memory diagnostic', 'initiateur iscsi', 'iscsi initiator', '(odbc data sources|sources de données odbc).*', 'observateur d.événements', 'event viewer',
  'planificateur de tâches', 'task scheduler', 'stratégie de sécurité locale', 'local security policy', 'pare-feu windows defender avec.*', 'windows defender firewall with.*', 'outils d.administration.*', '(windows )?administrative tools', 'windows tools', 'outils windows',
  'invite de commandes', 'command prompt', 'windows powershell.*', 'powershell.*', 'exécuter', 'run', 'lecteur de récupération', 'recovery drive', 'nettoyage de disque', 'disk cleanup', 'moniteur de ressources', 'resource monitor', 'analyseur de performances', 'performance monitor',
  'informations système', 'system information', '(install|remove) all class filters', '(filter|inf) wizard', 'test \\(win\\) program', '.*command prompt.*', '.*invite de commandes.*', 'panneau de configuration', 'control panel'
].join('|') + ')$', 'i');
// Accessoire : rarement utile, prend de la place
const MINOR_NAME = new RegExp('^(' + [
  'narrateur', 'narrator', 'loupe', 'magnifier', 'clavier visuel', 'on-screen keyboard', 'reconnaissance vocale.*', 'windows speech recognition', 'table des caractères', 'character map', 'math input panel', 'panneau de saisie mathématique', 'enregistreur d.actions.*', 'steps recorder',
  'assistance rapide', 'quick assist', 'connexion bureau à distance', 'remote desktop connection', 'hub de commentaires', 'feedback hub', 'astuces', 'tips', 'conseils', 'obtenir de l.aide', 'get help', 'cortana', 'portail de réalité mixte', 'mixed reality portal', 'visionneuse 3d', '3d viewer',
  'compagnon de la console xbox', 'xbox console companion', 'game bar', 'xbox game bar', 'sauvegarde windows', 'windows backup', 'contrôle d.intégrité du pc', 'pc health check', 'internet explorer', 'télécopie et numérisation.*', 'windows fax and scan', 'visualiseur xps', 'xps viewer',
  'dts audio control panel', 'hp system information', 'gestionnaire des tâches', 'task manager', 'thème dynamique', 'lecteur windows media.*', 'windows media player legacy', 'outil capture d.écran', 'snipping tool \\(legacy\\)', 'exécuter en tant.*', 'mobile connecté', 'phone link'
].join('|') + ')$', 'i');

/** 'sensible', 'accessoire' ou null pour une application normale. */
function kind(a) {
  const n = (a.name || '').replace(/[’]/g, "'").trim();
  if (SENSITIVE_NAME.test(n) || SENSITIVE_EXE.test(a.target || '')) return 'sensible';
  if (MINOR_NAME.test(n)) return 'accessoire';
  return null;
}
const isJunk = (a) => !a.name || !a.id || JUNK.test(a.name) || /^https?:/i.test(a.id) || /\.(url|chm|txt|html?|pdf)$/i.test(a.target || a.id);
const isHidden = (a, prefs) => prefs.hidden.includes(a.id) || (!prefs.shown.includes(a.id) && kind(a) !== null);
module.exports = { kind, isJunk, isHidden };
