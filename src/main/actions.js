'use strict';
// Tout ce qu'un raccourci clavier, la recherche ou le centre de contrôle peut déclencher.
const ZONES = [
  ['left', 'Moitié gauche'], ['right', 'Moitié droite'], ['top', 'Moitié haute'], ['bottom', 'Moitié basse'], ['tl', 'Quart haut gauche'], ['tr', 'Quart haut droit'],
  ['bl', 'Quart bas gauche'], ['br', 'Quart bas droit'], ['third1', 'Tiers gauche'], ['third2', 'Tiers central'], ['third3', 'Tiers droit'], ['almost', 'Presque plein écran'],
  ['center', 'Centrer'], ['max', 'Agrandir / rétablir'], ['min', 'Réduire'], ['close', 'Fermer'], ['next', 'Écran suivant'], ['prev', 'Écran précédent']
];
const ACTIONS = [
  { id: 'spotlight', label: 'Ouvrir la recherche', group: 'Nacre', icon: 'search' },
  { id: 'control', label: 'Ouvrir le centre de contrôle', group: 'Nacre', icon: 'control' },
  { id: 'start', label: 'Ouvrir le menu démarrer', group: 'Nacre', icon: 'start' },
  { id: 'launchpad', label: 'Afficher toutes les applications', group: 'Nacre', icon: 'apps' },
  { id: 'settings', label: 'Ouvrir les réglages de Nacre', group: 'Nacre', icon: 'gear' },
  { id: 'toggle-dock', label: 'Afficher ou masquer le dock', group: 'Nacre', icon: 'dock' },
  { id: 'toggle-bar', label: 'Afficher ou masquer la barre de menus', group: 'Nacre', icon: 'bar' },
  { id: 'widgets', label: 'Boutique de widgets', group: 'Nacre', icon: 'widgets' },
  { id: 'toggle-widgets', label: 'Afficher ou masquer les widgets', group: 'Nacre', icon: 'widgets' },
  { id: 'veille', label: 'Lancer l’écran de veille', group: 'Nacre', icon: 'moon' },
  { id: 'lock-image', label: 'Mettre ce fond sur l’écran de verrouillage', group: 'Nacre', icon: 'lock' },
  { id: 'wallpaper-next', label: 'Fond d’écran suivant', group: 'Nacre', icon: 'image' },
  { id: 'wallpaper-set', label: 'Choisir un fond d’écran', group: 'Nacre', icon: 'image', arg: 'wallpaper' },
  { id: 'tray', label: 'Icônes cachées de Windows', group: 'Nacre', icon: 'chevronu' },
  { id: 'winx', label: 'Menu système (Win + X)', group: 'Nacre', icon: 'start' },
  { id: 'taskbar-peek', label: 'Montrer la barre des tâches Windows (10 s)', group: 'Nacre', icon: 'bar' },
  { id: 'app', label: 'Lancer une application', group: 'Ouvrir', icon: 'rocket', arg: 'app' },
  { id: 'open', label: 'Ouvrir un fichier ou un dossier', group: 'Ouvrir', icon: 'folder', arg: 'path' },
  { id: 'url', label: 'Ouvrir un site web', group: 'Ouvrir', icon: 'globe', arg: 'url' },
  { id: 'run', label: 'Exécuter une commande', group: 'Ouvrir', icon: 'terminal', arg: 'command' },
  { id: 'layouts', label: 'Choisir un emplacement pour la fenêtre', group: 'Fenêtres', icon: 'layout' },
  { id: 'snap', label: 'Placer la fenêtre', group: 'Fenêtres', icon: 'window', arg: 'zone' },
  { id: 'restore-all', label: 'Rouvrir toutes les fenêtres réduites', group: 'Fenêtres', icon: 'windows' },
  { id: 'taskview', label: 'Vue des fenêtres', group: 'Fenêtres', icon: 'windows' },
  { id: 'desktop', label: 'Afficher le bureau', group: 'Fenêtres', icon: 'desktop' },
  { id: 'type', label: 'Écrire un texte', group: 'Clavier', icon: 'text', arg: 'text' },
  { id: 'keys', label: 'Envoyer une autre combinaison', group: 'Clavier', icon: 'keyboard', arg: 'keys' },
  { id: 'media-toggle', label: 'Lecture / pause', group: 'Son et média', icon: 'play' },
  { id: 'media-next', label: 'Piste suivante', group: 'Son et média', icon: 'next' },
  { id: 'media-prev', label: 'Piste précédente', group: 'Son et média', icon: 'prev' },
  { id: 'volume-up', label: 'Monter le son', group: 'Son et média', icon: 'volume' },
  { id: 'volume-down', label: 'Baisser le son', group: 'Son et média', icon: 'volume' },
  { id: 'mute', label: 'Couper / rétablir le son', group: 'Son et média', icon: 'mute' },
  { id: 'brightness-up', label: 'Augmenter la luminosité', group: 'Système', icon: 'sun' },
  { id: 'brightness-down', label: 'Diminuer la luminosité', group: 'Système', icon: 'sun' },
  { id: 'dark', label: 'Basculer thème sombre / clair', group: 'Système', icon: 'dark' },
  { id: 'night', label: 'Basculer l’éclairage nocturne', group: 'Système', icon: 'night' },
  { id: 'focus', label: 'Basculer « Ne pas déranger »', group: 'Système', icon: 'moon' },
  { id: 'network', label: 'Ouvrir la liste des réseaux Wi-Fi', group: 'Système', icon: 'wifi' },
  { id: 'bluetooth', label: 'Ouvrir la liste Bluetooth', group: 'Système', icon: 'bluetooth' },
  { id: 'capture', label: 'Capture d’écran', group: 'Système', icon: 'capture' },
  { id: 'record', label: 'Enregistrer l’écran', group: 'Système', icon: 'record' },
  { id: 'project', label: 'Projeter sur un autre écran', group: 'Système', icon: 'project' },
  { id: 'notifications', label: 'Ouvrir les notifications', group: 'Système', icon: 'bell' },
  { id: 'trash-empty', label: 'Vider la corbeille', group: 'Système', icon: 'trash' },
  { id: 'lock', label: 'Verrouiller la session', group: 'Alimentation', icon: 'lock' },
  { id: 'sleep', label: 'Mettre en veille', group: 'Alimentation', icon: 'moon' },
  { id: 'restart', label: 'Redémarrer', group: 'Alimentation', icon: 'restart', confirm: true },
  { id: 'shutdown', label: 'Éteindre', group: 'Alimentation', icon: 'power', confirm: true },
  { id: 'update', label: 'Rechercher une mise à jour', group: 'Nacre', icon: 'download' },
  { id: 'quit', label: 'Quitter Nacre', group: 'Nacre', icon: 'close' }
];
/** Pages des paramètres Windows proposées dans la recherche. */
const WINDOWS_PAGES = [
  ['Affichage', 'display'], ['Son', 'sound'], ['Notifications', 'notifications'], ['Bluetooth et appareils', 'bluetooth'], ['Wi-Fi', 'network-wifi'], ['Réseau et Internet', 'network-status'],
  ['Imprimantes', 'printers'], ['Souris', 'mousetouchpad'], ['Clavier et saisie', 'typing'], ['Applications installées', 'appsfeatures'], ['Applications par défaut', 'defaultapps'],
  ['Applications au démarrage', 'startupapps'], ['Alimentation et batterie', 'powersleep'], ['Stockage', 'storagesense'], ['Windows Update', 'windowsupdate'], ['Comptes', 'yourinfo'],
  ['Date et heure', 'dateandtime'], ['Langue et région', 'regionlanguage'], ['Confidentialité', 'privacy'], ['Accessibilité', 'easeofaccess-display'], ['À propos du PC', 'about']
];
module.exports = { ACTIONS, ZONES, WINDOWS_PAGES };
