'use strict';
// Images personnelles, copiées dans le dossier de Nacre et rangées par catégorie. Elles ne quittent jamais le PC.
const fs = require('fs');
const path = require('path');
const { pathToFileURL } = require('url');
const VIDEO = /\.(mp4|webm|mkv|mov)$/i;

class Library {
  constructor(dir, { image, screenWidth, log }) { this.dir = dir; this.image = image; this.sw = screenWidth; this.log = log; this.items = []; try { const l = JSON.parse(fs.readFileSync(path.join(dir, 'fonds.json'), 'utf8')); if (Array.isArray(l)) this.items = l.filter((x) => x && x.id && x.file); } catch { /* première fois */ } }
  list() { return this.items; }
  view() { const u = (f) => pathToFileURL(f).href; return this.items.filter((x) => fs.existsSync(x.file)).map((x) => ({ ...x, url: u(x.file), thumb: x.thumb && fs.existsSync(x.thumb) ? u(x.thumb) : null, video: VIDEO.test(x.file), small: x.w > 0 && x.w < this.sw() * 0.85 })); }
  save() { fs.mkdirSync(this.dir, { recursive: true }); const f = path.join(this.dir, 'fonds.json'); fs.writeFileSync(f + '.tmp', JSON.stringify(this.items, null, 1)); fs.renameSync(f + '.tmp', f); return this.view(); }
  async add(files, cat) {
    fs.mkdirSync(this.dir, { recursive: true }); let n = 0;
    for (const f of files) {
      const id = 'f' + Date.now().toString(36) + n++, ext = path.extname(f).toLowerCase(), it = { id, name: path.basename(f, path.extname(f)).slice(0, 60), cat: String(cat || 'Mes images').slice(0, 30), file: f, w: 0, h: 0 };
      try {
        // Une vidéo reste où elle est, à cause de sa taille ; une image est copiée, donc jamais perdue
        if (!VIDEO.test(f)) { it.file = path.join(this.dir, id + ext); await fs.promises.copyFile(f, it.file); const im = this.image.createFromPath(it.file), s = im.getSize(); if (s.width) { Object.assign(it, { w: s.width, h: s.height, thumb: path.join(this.dir, id + '-v.jpg') }); await fs.promises.writeFile(it.thumb, im.resize({ width: Math.min(480, s.width) }).toJPEG(80)); } }
        this.items.unshift(it);
      } catch (e) { this.log('image', e.message); }
    }
    return this.save();
  }
  /** Ne supprime que les copies faites par Nacre, jamais le fichier d'origine. */
  remove(id) { const x = this.items.find((y) => y.id === id); if (!x) return this.view(); this.items = this.items.filter((y) => y !== x); for (const f of [x.file, x.thumb]) if (f && path.dirname(path.resolve(f)) === path.resolve(this.dir)) fs.rmSync(f, { force: true }); return this.save(); }
  move(id, cat) { const x = this.items.find((y) => y.id === id); if (x) x.cat = String(cat).slice(0, 30); return this.save(); }
}
module.exports = { Library };
