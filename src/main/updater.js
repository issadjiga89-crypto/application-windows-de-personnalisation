'use strict';
// Mises à jour depuis les versions publiées sur GitHub. Seul le numéro de version y est lu : rien n'est envoyé sur l'utilisateur.
// L'installeur n'est accepté que s'il vient de ce dépôt et si son empreinte SHA-256 est celle annoncée par GitHub.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const REPO = 'issadjiga89-crypto/application-windows-de-personnalisation';
const API = `https://api.github.com/repos/${REPO}/releases/latest`;
const FILES = `https://github.com/${REPO}/releases/download/`;
const PAGES = `https://github.com/${REPO}/releases/`;
const MAX = 400e6;

const parts = (v) => { const m = /^v?(\d{1,5})\.(\d{1,5})\.(\d{1,5})$/.exec(String(v || '').trim()); return m && m.slice(1).map(Number); };
/** Vrai si `a` est plus récente que `b`. Une version illisible n'est jamais plus récente. */
function newer(a, b) { const x = parts(a), y = parts(b); if (!x || !y) return false; for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] > y[i]; return false; }
/** Les nouveautés : la première liste à puces placée sous un titre « Nouveautés ». */
function news(body) {
  const l = String(body || '').split(/\r?\n/), i = l.findIndex((x) => /^#+\s*nouveaut/i.test(x)); if (i < 0) return [];
  const o = []; for (const x of l.slice(i + 1)) { if (/^#/.test(x)) break; const m = /^\s*[-*•]\s+(.+)/.exec(x); if (m) o.push(m[1].replace(/[*`_]/g, '').slice(0, 160)); }
  return o.slice(0, 6);
}
/** Lit la réponse de GitHub. Renvoie null si aucun installeur sûr n'y figure. */
function parse(r, files = FILES) {
  if (!r || r.draft || r.prerelease || !parts(r.tag_name)) return null;
  const version = parts(r.tag_name).join('.'), name = `Nacre-Installation-${version}.exe`, a = (r.assets || []).find((x) => x && x.name === name && x.state === 'uploaded');
  const sha = a && /^sha256:([0-9a-f]{64})$/.exec(a.digest || ''); if (!sha || !(a.size > 0 && a.size < MAX) || !String(a.browser_download_url).startsWith(files)) return null;
  return { version, name, size: a.size, sha: sha[1], url: a.browser_download_url, news: news(r.body) };
}
const hashFile = (f) => new Promise((ok, no) => { const h = crypto.createHash('sha256'); fs.createReadStream(f).on('error', no).on('data', (d) => h.update(d)).on('end', () => ok(h.digest('hex'))); });

class Updater {
  constructor({ dir, version, fetch, change = () => {}, log = () => {}, api = API, files = FILES, pages = PAGES, stall = 60000 }) {
    Object.assign(this, { dir, version, fetch, change, log, api, files, pages, stall }); this.rel = null; this.busy = null; this.s = { phase: 'idle', at: 0 };
    this.memo = path.join(dir, 'maj.json');
  }
  set(p) { this.s = { ...this.s, ...p }; this.change(this.s); }
  file() { return path.join(this.dir, this.rel.name); }
  read() { try { return JSON.parse(fs.readFileSync(this.memo, 'utf8')) || {}; } catch { return {}; } }
  write(v) { try { fs.mkdirSync(this.dir, { recursive: true }); fs.writeFileSync(this.memo, JSON.stringify(v)); } catch (e) { this.log(e.message); } }
  /** Au démarrage : dit si une installation vient de réussir ou d'échouer, et efface les anciens installeurs. */
  begin() {
    const m = this.read(); let out = !m.tried ? null : newer(m.tried, this.version) ? 'echec' : 'ok';
    if (out && m.told === out) out = null; else if (out) this.write({ ...m, told: out });
    try { for (const n of fs.readdirSync(this.dir)) { const v = /^Nacre-Installation-(.+?)\.exe(\.part)?$/.exec(n); if (v && !newer(v[1], this.version)) fs.unlinkSync(path.join(this.dir, n)); } } catch { /* rien à effacer */ }
    return out;
  }
  /** Une version dont l'installation automatique a échoué n'est plus retentée sans clic. */
  failed() { return !!this.rel && this.read().tried === this.rel.version; }
  async request(url, headers) {
    const c = new AbortController(); let t; const arm = () => { clearTimeout(t); t = setTimeout(() => c.abort(), this.stall); }; arm();
    try { return { r: await this.fetch(url, { signal: c.signal, headers }), arm, end: () => clearTimeout(t), stop: () => { clearTimeout(t); c.abort(); } }; } catch (e) { clearTimeout(t); throw e; }
  }
  /** Une seule opération à la fois : un second appel attend la première. */
  once(f) { if (!this.busy) this.busy = f().finally(() => { this.busy = null; }); return this.busy; }
  check() {
    return this.once(async () => {
      if (this.s.phase === 'ready') return this.s; this.set({ phase: 'checking', err: null });
      try {
        let rel; try {
          const q = await this.request(this.api, { accept: 'application/vnd.github+json' }); let j;
          try { if (q.r.status === 404) j = null; else if (!q.r.ok) throw Object.assign(new Error('GitHub répond ' + q.r.status), { full: q.r.status === 403 || q.r.status === 429 }); else j = await q.r.json(); } finally { q.end(); }
          rel = parse(j, this.files);
        } catch (e) { this.log('vérification : ' + e.message + ', essai par la page web'); try { rel = await this.web(); } catch (x) { throw Object.assign(x, { full: e.full }); } } this.rel = rel && newer(rel.version, this.version) ? rel : null;
        this.set(this.rel ? { phase: 'available', at: Date.now(), version: rel.version, size: rel.size, news: rel.news } : { phase: 'none', at: Date.now(), version: null });
      } catch (e) { this.log('vérification impossible : ' + e.message); this.set({ phase: 'error', err: 'check', why: e.full ? 'limite' : 'reseau', code: (/ERR_[A-Z_]+/.exec(e.message) || [''])[0], at: Date.now() }); }
      return this.s;
    });
  }
  /**
   * Second chemin, par les pages publiques de GitHub. Sur un Wi-Fi partagé, toute la zone se partage 60 demandes par heure
   * au service principal ; les pages n'ont pas cette limite. L'empreinte de l'installeur y figure aussi, et reste exigée.
   */
  async web() {
    const page = async (u) => { const q = await this.request(u, {}); try { if (!q.r.ok) throw new Error('page GitHub ' + q.r.status); return { url: q.r.url, text: await q.r.text() }; } finally { q.end(); } };
    const a = await page(this.pages + 'latest'), tag = /<meta property="og:url" content="[^"]*\/releases\/tag\/([^"/?#]+)"/.exec(a.text) || /\/releases\/tag\/([^/?#]+)$/.exec(a.url || ''), v = parts((tag || [])[1]); // Electron ne donne pas toujours l'adresse finale : la page la porte aussi
     if (!v) throw new Error('version introuvable sur la page'); const version = v.join('.'); if (!newer(version, this.version)) return null;
    const name = `Nacre-Installation-${version}.exe`, t = (await page(this.pages + 'expanded_assets/v' + version)).text, i = t.indexOf(name), n = t.slice(i).search(/Source code|\/archive\//), sha = i >= 0 && /sha256:([0-9a-f]{64})/.exec(t.slice(i, n > 0 ? i + n : undefined)); if (!sha) throw new Error('installeur introuvable sur la page');
    const url = this.files + 'v' + version + '/' + name, q = await this.request(url, { range: 'bytes=0-0' }); let size; try { size = +(/\/(\d+)$/.exec(q.r.headers.get('content-range') || '') || [])[1]; } finally { q.stop(); }
    if (!(size > 0 && size < MAX)) throw new Error('taille inconnue'); return { version, name, size, sha: sha[1], url, news: [] };
  }
  /** Télécharge l'installeur, reprend là où une coupure l'a arrêté, puis contrôle son empreinte. */
  download() {
    return this.once(async () => {
      if (!this.rel || this.s.phase === 'ready') return this.s; const { url, size, sha } = this.rel, f = this.file(), part = f + '.part'; let fd, q;
      this.set({ phase: 'downloading', err: null, got: 0 });
      try {
        fs.mkdirSync(this.dir, { recursive: true });
        if (fs.existsSync(f)) { if ((await hashFile(f)) === sha) { this.set({ phase: 'ready', got: size }); return this.s; } fs.unlinkSync(f); }
        let got = 0; try { got = fs.statSync(part).size; } catch { /* nouveau téléchargement */ }
        if (got > size) { fs.unlinkSync(part); got = 0; }
        if (got < size) {
          q = await this.request(url, got ? { range: `bytes=${got}-` } : {});
          if (got && q.r.status !== 206) got = 0;
          if (!q.r.ok || !q.r.body) throw new Error('GitHub répond ' + q.r.status);
          fd = fs.openSync(part, got ? 'a' : 'w'); let last = 0; const rd = q.r.body.getReader();
          for (;;) {
            const { done, value } = await rd.read(); if (done) break; q.arm(); got += value.length; if (got > size) throw new Error('fichier trop grand'); await new Promise((ok, no) => fs.write(fd, value, 0, value.length, null, (e, n) => (e ? no(e) : n === value.length ? ok() : no(new Error('disque plein')))));
            if (Date.now() - last > 400) { last = Date.now(); this.set({ got }); }
          }
          fs.closeSync(fd); fd = undefined; if (got !== size) throw new Error('téléchargement interrompu');
        }
        if ((await hashFile(part)) !== sha) { fs.unlinkSync(part); throw new Error('empreinte différente'); }
        fs.renameSync(part, f); this.set({ phase: 'ready', got: size });
      } catch (e) { this.log('téléchargement : ' + e.message); if (fd !== undefined) try { fs.closeSync(fd); } catch { /* déjà fermé */ } this.set({ phase: 'error', err: 'download' }); } finally { if (q) q.stop(); }
      return this.s;
    });
  }
  /** Dernier contrôle juste avant de lancer l'installeur, puis note la tentative. Renvoie son chemin, ou null. */
  take() {
    if (!this.rel || this.s.phase !== 'ready') return null; const f = this.file();
    try { if (crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex') !== this.rel.sha) throw new Error('empreinte différente'); } catch (e) { this.log('installation : ' + e.message); try { fs.unlinkSync(f); } catch { /* absent */ } this.set({ phase: 'error', err: 'download' }); return null; }
    this.write({ tried: this.rel.version }); return f;
  }
}
module.exports = { Updater, newer, news, parse };
