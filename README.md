# Nacre

Personnalisation complète de Windows 10 et 11 : dock en verre, barre de menus, recherche, centre de contrôle, fonds d'écran vivants, animations de fenêtres et raccourcis clavier.

**[Télécharger Nacre pour Windows 10 et 11](https://github.com/issadjiga89-crypto/application-windows-de-personnalisation/releases/latest)**

![Le bureau Nacre : barre, dock et widgets en verre](docs/images/bureau.jpg)

| Menu démarrer | Centre de contrôle |
|---|---|
| ![Menu démarrer](docs/images/menu-demarrer.jpg) | ![Centre de contrôle](docs/images/centre-de-controle.jpg) |
| **Widgets** | **Capsule** |
| ![Widgets](docs/images/widgets.jpg) | ![Capsule de musique](docs/images/capsule.jpg) |

**Quatre docks : classique, compact, îlots et pleine largeur**

![Les quatre docks](docs/images/docks.jpg)

**43 fonds d'écran, animés ou photos**

![Neuf des fonds d'écran](docs/images/fonds.jpg)

*Interface réelle de Nacre, avec des applications et des données d'exemple.*

## Utiliser
Lance `Nacre-Installation-1.13.0.exe`, puis « Activer Nacre ». **Ctrl + Alt + Maj + Q** quitte à tout moment et remet Windows en état.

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
- **Une barre par dock** : entière avec Classique, deux pastilles avec Compact, intégrée au dock avec Îlots et Pleine largeur.
- **Icônes cachées de Windows, Win + X et menu de la barre des tâches** : `native/NacreHost/Tray.cs` et `src/main/tray.js` (icônes : Windows 10).
- **Menu démarrer, capsule, notifications** : touche Windows, pastille noire en haut de l'écran, cloche dans la barre.
- **Emplacements de fenêtres** : glisser une fenêtre tout en haut de l'écran, ou Ctrl + Alt + F.
- **Widgets** : 18 modèles (`src/ui/lib/widgets.js`). Météo par Open-Meteo, monnaies par ExchangeRate-API, crypto par CoinGecko ; seule la ville saisie est transmise.
- **Fonds** : 20 fonds animés (`src/ui/lib/shaders.js`), 23 photos libres et tes propres images, rangés par catégorie.
- **Aperçu des fenêtres** : au survol d'une icône du dock, image vivante fournie par Windows (`native/NacreHost/Thumbs.cs`).
- **Menu du bureau** : clic droit sur une zone vide, sous-menus au survol (`native/NacreHost/DeskMenu.cs`). Maj + clic droit garde celui de Windows.
- **Mises à jour** : Nacre lit la dernière version publiée sur GitHub, télécharge l'installeur, contrôle son empreinte SHA-256 et s'installe en silence (`src/main/updater.js`, Réglages > Général).
- **Écran de veille** : automatique ou Ctrl + Alt + V, avec verrouillage de Windows en option.
- **Icônes** : chaque application reçoit une tuile de même forme (`src/main/iconart.js`).
- **Applications masquées** : les outils sensibles et accessoires de Windows sont cachés d'office (`src/main/filter.js`), modifiable dans Réglages > Applications.

## Construire
Node 22 et le SDK .NET 8 sont nécessaires (Windows, Linux ou macOS).

    npm install
    npm test
    npm run dist

`npm start` lance l'application. Hors de Windows, un faux système (`src/main/mock.js`) permet de travailler sur l'interface.

## Publier une version
1. Augmenter le numéro dans `package.json`, puis `npm run dist`.
2. Créer une version GitHub avec l'étiquette `vX.Y.Z` et y joindre `dist/Nacre-Installation-X.Y.Z.exe`, sans le renommer.
3. Une liste à puces sous un titre « Nouveautés » s'affiche dans les réglages de Nacre.

Les brouillons et préversions sont ignorés. Nacre vérifie environ toutes les 6 heures.

## Organisation
- `src/main` : fenêtres, dock, recherche, actions, raccourcis, réglages.
- `src/ui/lib` : `shaders.js` (fonds vivants), `glass.js` (verre réfractif), `icons.js`.
- `src/ui/pages` : une page par surface.
- `native/NacreHost` : moteur C# (.NET Framework 4.8, déjà présent dans Windows). Il parle JSON avec l'interface et rétablit la barre des tâches dès que celle-ci s'arrête, même après un plantage.

Réglages, journal et icônes : `%APPDATA%\Nacre`. Police Hanken Grotesk, licence OFL.

## Crédits photo
Photos sous licence CC0, trouvées sur Wikimedia Commons :
- [Baie entre les falaises](https://commons.wikimedia.org/wiki/File:AcquaBeach@cliffs(byMonikaMajkowska).JPG), Monika Majkowska
- [Banc de sable](https://commons.wikimedia.org/wiki/File:An_island_in_the_beautiful_atoll_of_Dhaalu_(Unsplash).jpg), Ishan
- [Récif et palmiers](https://commons.wikimedia.org/wiki/File:Addu_City,_Maldives_(Unsplash_MvT9xneoOGU).jpg), Love Maldives
- [Village sous les palmiers](https://commons.wikimedia.org/wiki/File:Beach_2017-05-13_(Unsplash).jpg), Toa Heftiba
- [Palmiers vus du ciel](https://commons.wikimedia.org/wiki/File:Beach_Life_(Unsplash).jpg), Lisa H
- [Rivage émeraude](https://commons.wikimedia.org/wiki/File:Beach_(Unsplash).jpg), Will Broomfield
- [Marée du soir](https://commons.wikimedia.org/wiki/File:Beach_sunset_(Unsplash).jpg), Quino Al
- [Dernière vague](https://commons.wikimedia.org/wiki/File:Beach_sunset_on_ground_(Unsplash).jpg), Harli Marten
- [Nuages en feu](https://commons.wikimedia.org/wiki/File:Aerial_cloud_sunset._(Unsplash).jpg), Christian Seeling
- [L’arbre seul](https://commons.wikimedia.org/wiki/File:Bare_tree_during_sunset.jpg), Johannes Plenio
- [Côte brumeuse](https://commons.wikimedia.org/wiki/File:4th_of_July_Maine_sunset_(Unsplash).jpg), Justin Bisson Beck
- [Lac turquoise](https://commons.wikimedia.org/wiki/File:A_forest_of_pine_trees_(Unsplash).jpg), Matt Thomason
- [Lac de rêve](https://commons.wikimedia.org/wiki/File:At_the_lakeside_in_the_mountains_(Unsplash).jpg), Rob Morton
- [Miroir de montagne](https://commons.wikimedia.org/wiki/File:Austrian_mountains_over_a_lake_(Unsplash).jpg), Michael Fruehmann
- [Matin d’hiver](https://commons.wikimedia.org/wiki/File:A_cold_weekend_in_the_mountains_(Unsplash).jpg), Tobias Tullius
- [Forêt vue du ciel](https://commons.wikimedia.org/wiki/File:Aerial_view_of_a_forest_1_(Unsplash).jpg), Maria Mekht
- [Route d’automne](https://commons.wikimedia.org/wiki/File:Autumn_road_into_the_mountains_(Unsplash).jpg), Jordan Whitt
- [Lever sur New York](https://commons.wikimedia.org/wiki/File:53rd_St_Sunrise_(Unsplash).jpg), ben o'bro
- [Orage sur la ville](https://commons.wikimedia.org/wiki/File:Beautiful_urban_sunset_(Unsplash).jpg), Dmitry Sytnik
- [Pont du Golden Gate](https://commons.wikimedia.org/wiki/File:(NOT_A)_Drone_view_of_golden_gate_bridge_(Unsplash).jpg), Chris Leipelt
- [Toits de Manhattan](https://commons.wikimedia.org/wiki/File:740_Broadway,_New_York,_United_States_(Unsplash).jpg), Dinesh Boaz
- [Pont illuminé](https://commons.wikimedia.org/wiki/File:Bay_Bridge_at_night_(Unsplash).jpg), Jan Senderek
- [Pont au crépuscule](https://commons.wikimedia.org/wiki/File:Big_Sur,_Bixby_Creek_Bridge_(Unsplash_lbln7chS6g).jpg), James Donovan

## Licence
© 2026 Issa Djiga. Tous droits réservés. Nacre est gratuite à installer et à utiliser ; copier, modifier ou redistribuer demande l'accord de l'auteur. Voir [LICENSE](LICENSE).
