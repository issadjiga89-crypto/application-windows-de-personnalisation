# Nacre

Personnalisation complète de Windows 10 et 11 : dock en verre, barre de menus, recherche, centre de contrôle, fonds d'écran vivants, animations de fenêtres et raccourcis clavier.

## Utiliser
Lance `Nacre-Installation-1.3.0.exe`, puis « Activer Nacre ». **Ctrl + Alt + Maj + Q** quitte à tout moment et remet Windows en état.

| Par défaut | Action |
|---|---|
| Alt + Espace | Recherche |
| Ctrl + Alt + C | Centre de contrôle |
| Ctrl + Alt + A | Toutes les applications |
| Ctrl + Alt + P | Réglages |
| Ctrl + Alt + flèches | Placer la fenêtre |
| Ctrl + Alt + W | Fond suivant |
| Ctrl + Alt + D | Thème sombre ou clair |

## Barre, dock et applications
- **Affichage intelligent** : la barre et le dock s'effacent chacun de leur côté quand une fenêtre occupe leur place, et reviennent quand le pointeur touche le bord. « Masqué » et « Visible » existent aussi, séparément pour chacun.
- **Quatre docks** : classique, îlots, compact et pleine largeur (Réglages > Dock).
- **Centre de contrôle** : l'icône active ou coupe, le nom ouvre la liste (Wi-Fi, Bluetooth, batterie et veille).
- **Menu démarrer, capsule, notifications** : touche Windows, pastille noire en haut de l'écran, cloche dans la barre.
- **Emplacements de fenêtres** : glisser une fenêtre tout en haut de l'écran, ou Ctrl + Alt + F.
- **Widgets** : 16 modèles (`src/ui/lib/widgets.js`). Météo par Open-Meteo, monnaies par ExchangeRate-API, crypto par CoinGecko ; seule la ville saisie est transmise.
- **Icônes** : chaque application reçoit une tuile de même forme (`src/main/iconart.js`).
- **Applications masquées** : les outils sensibles et accessoires de Windows sont cachés d'office (`src/main/filter.js`), modifiable dans Réglages > Applications.

## Construire
Node 22 et le SDK .NET 8 sont nécessaires (Windows, Linux ou macOS).

    npm install
    npm test
    npm run dist

`npm start` lance l'application. Hors de Windows, un faux système (`src/main/mock.js`) permet de travailler sur l'interface.

## Organisation
- `src/main` : fenêtres, dock, recherche, actions, raccourcis, réglages.
- `src/ui/lib` : `shaders.js` (fonds vivants), `glass.js` (verre réfractif), `icons.js`.
- `src/ui/pages` : une page par surface.
- `native/NacreHost` : moteur C# (.NET Framework 4.8, déjà présent dans Windows). Il parle JSON avec l'interface et rétablit la barre des tâches dès que celle-ci s'arrête, même après un plantage.

Réglages, journal et icônes : `%APPDATA%\Nacre`. Police Hanken Grotesk, licence OFL.
