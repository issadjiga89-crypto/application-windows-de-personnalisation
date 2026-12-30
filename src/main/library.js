'use strict';
// Images personnelles, copiées dans le dossier de Nacre et rangées par catégorie. Elles ne quittent jamais le PC.
const fs = require('fs');
const path = require('path');
const { pathToFileURL } = require('url');
const { read, write } = require('./coffre');
const VIDEO = /\.(mp4|webm|mkv|mov)$/i;

/** Reconnaît une vraie image à ses premiers octets : un fichier abîmé ou mal nommé est refusé. */
async function readable(f) {
  const h = await fs.promises.open(f), b = Buffer.alloc(12); try { await h.read(b, 0, 12, 0); } finally { await h.close(); }
  const t = b.toString('latin1'); return t.startsWith('\x89PNG') || t.startsWith('\xff\xd8\xff') || t.startsWith('GIF8') || t.startsWith('BM') || (t.startsWith('RIFF') && t.endsWith('WEBP')) || t.slice(4, 8) === 'ftyp';
}
class Library {
  constructor(dir, { image, screenWidth, log }) { this.dir = dir; this.image = image; this.sw = screenWidth; this.log = log; this.items = (read(path.join(dir, 'fonds.json'), Array.isArray, (t) => log('images', t)) || []).filter((x) => x && typeof x.id === 'string' && typeof x.file === 'string'); }
  list() { return this.items; }
  view() { const u = (f) => pathToFileURL(f).href; return this.items.filter((x) => fs.existsSync(x.file)).map((x) => ({ ...x, url: u(x.file), thumb: x.thumb && fs.existsSync(x.thumb) ? u(x.thumb) : null, video: VIDEO.test(x.file), small: x.w > 0 && x.w < this.sw() * 0.85 })); }
  save() { if (!write(path.join(this.dir, 'fonds.json'), this.items)) this.log('images : écriture impossible'); return this.view(); }
  async add(files, cat) {
    fs.mkdirSync(this.dir, { recursive: true }); let n = 0;
    for (const f of files) {
      const id = 'f' + Date.now().toString(36) + n++, ext = path.extname(f).toLowerCase(), it = { id, name: path.basename(f, path.extname(f)).slice(0, 60), cat: String(cat || 'Mes images').slice(0, 30), file: f, w: 0, h: 0 };
      try {
        // Une vidéo reste où elle est, à cause de sa taille ; une image est copiée, donc jamais perdue
        if (!VIDEO.test(f)) { if (!(await readable(f))) throw new Error('illisible : ' + path.basename(f)); it.file = path.join(this.dir, id + ext); await fs.promises.copyFile(f, it.file); const im = this.image.createFromPath(it.file), s = im.getSize(); if (s.width) { Object.assign(it, { w: s.width, h: s.height, thumb: path.join(this.dir, id + '-v.jpg') }); await fs.promises.writeFile(it.thumb, im.resize({ width: Math.min(480, s.width) }).toJPEG(80)); } }
        this.items.unshift(it);
      } catch (e) { this.log('image', e.message); }
    }
    return this.save();
  }
  /** Ne supprime que les copies faites par Nacre, jamais le fichier d'origine. */
  remove(id) { const x = this.items.find((y) => y.id === id); if (!x) return this.view(); this.items = this.items.filter((y) => y !== x); for (const f of [x.file, x.thumb]) if (f && path.dirname(path.resolve(f)) === path.resolve(this.dir)) try { fs.rmSync(f, { force: true }); } catch (e) { this.log('image', e.message); } return this.save(); }
  move(id, cat) { const x = this.items.find((y) => y.id === id); if (x) x.cat = String(cat).slice(0, 30); return this.save(); }
}
module.exports = { Library };
