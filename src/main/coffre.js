'use strict';
// Fichiers de Nacre : écrits de façon à survivre à une coupure de courant, à un antivirus ou à un disque plein.
// Le nouveau contenu est d'abord posé à côté et poussé sur le disque ; l'ancien devient la copie de secours (.bak).
const fs = require('fs');
const path = require('path');

/** Écrit un objet en JSON. Renvoie false si rien n'a pu être écrit ; l'ancien fichier est alors intact. */
function write(file, v, space = 1) {
  const s = JSON.stringify(v, null, space), t = file + '.tmp';
  try {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    const d = fs.openSync(t, 'w'); try { fs.writeSync(d, s); fs.fsyncSync(d); } finally { fs.closeSync(d); }
    // La copie de secours n'est remplacée que par un fichier encore lisible
    if (parse(file) !== undefined) try { fs.copyFileSync(file, file + '.bak'); } catch { /* sans gravité */ }
    fs.renameSync(t, file); return true;
  } catch (e) {
    try { fs.rmSync(t, { force: true }); } catch { /* sans gravité */ }
    // Fichier tenu un instant par un antivirus ou l'indexation : on écrit directement dedans. Jamais si le disque est plein : l'ancien contenu serait perdu.
    if (!/^(EPERM|EACCES|EBUSY|UNKNOWN)$/.test(e.code)) return false;
    try { fs.writeFileSync(file, s); return true; } catch { return false; }
  }
}
function parse(f) { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return undefined; } }
/**
 * Relit un fichier. S'il est abîmé, on le met de côté et on reprend la copie de secours.
 * `ok` dit si le contenu convient. Renvoie undefined quand il n'y a rien de lisible.
 */
function read(file, ok = () => true, log = () => {}) {
  if (!fs.existsSync(file) && !fs.existsSync(file + '.bak')) return undefined;
  const v = parse(file); if (v !== undefined && ok(v)) return v;
  if (fs.existsSync(file)) try { fs.copyFileSync(file, file + '.abime'); } catch { /* rien */ }
  const b = parse(file + '.bak'); if (b !== undefined && ok(b)) { log(path.basename(file) + ' illisible : copie de secours reprise'); return b; }
  log(path.basename(file) + ' illisible'); return undefined;
}
module.exports = { write, read };
