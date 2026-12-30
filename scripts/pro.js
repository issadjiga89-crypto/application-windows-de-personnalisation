'use strict';
// Copie le module privé Nacre Pro dans src/pro avant la construction. Ce dossier n'est jamais enregistré dans ce dépôt.
const fs = require('fs'); const path = require('path');
const from = process.env.NACRE_PRO || path.join(__dirname, '../../nacre-pro'), to = path.join(__dirname, '../src/pro');
fs.rmSync(to, { recursive: true, force: true });
if (fs.existsSync(path.join(from, 'src/index.js'))) { fs.cpSync(path.join(from, 'src'), to, { recursive: true }); console.log('Nacre Pro : inclus'); }
else if (process.env.NACRE_SANS_PRO) console.log('Nacre Pro : absent, version gratuite seule');
else { console.error('Nacre Pro introuvable dans ' + from + '. Pour construire la version gratuite seule : NACRE_SANS_PRO=1'); process.exit(1); }
