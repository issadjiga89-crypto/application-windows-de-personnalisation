'use strict';
const { spawn } = require('child_process');
const { EventEmitter } = require('events');
const path = require('path');
const fs = require('fs');

/** Pont vers NacreHost.exe (JSON, une ligne par message). */
class Native extends EventEmitter {
  constructor(resources) {
    super();
    this.exe = [path.join(resources || '', 'native', 'NacreHost.exe'), path.join(__dirname, '../../build/native/NacreHost.exe')].find((p) => fs.existsSync(p));
    this.mock = process.platform !== 'win32' || !!process.env.NACRE_MOCK;
    this.n = 0; this.wait = new Map(); this.fails = 0;
  }
  start() {
    if (this.mock) { this.m = require('./mock')(this); setTimeout(() => this.emit('ready', {}), 10); return; }
    // Détaché : sinon Windows tue le moteur en même temps que Nacre, avant qu'il ait remis la barre des tâches.
    this.p = spawn(this.exe, [], { stdio: ['pipe', 'pipe', 'ignore'], windowsHide: true, detached: true });
    let buf = '';
    this.p.stdout.setEncoding('utf8');
    this.p.stdout.on('data', (d) => {
      buf += d; let i;
      while ((i = buf.indexOf('\n')) >= 0) { const l = buf.slice(0, i); buf = buf.slice(i + 1); if (l.trim()) this.line(l); }
    });
    this.p.stdin.on('error', () => {});
    this.p.on('error', (e) => this.emit('log', String(e)));
    const t0 = Date.now();
    this.p.on('exit', () => {
      this.p = null;
      for (const w of this.wait.values()) w.rej(new Error('moteur arrêté'));
      this.wait.clear();
      if (this.stopping) return;
      this.fails = Date.now() - t0 > 60000 ? 1 : this.fails + 1;
      if (this.fails < 6) setTimeout(() => this.start(), 400 * this.fails); else this.emit('dead');
    });
  }
  line(l) {
    let m; try { m = JSON.parse(l); } catch { return; }
    if (m.ev) { this.emit(m.ev, m.d); return; }
    const w = this.wait.get(m.id); if (!w) return;
    this.wait.delete(m.id); clearTimeout(w.t);
    if ('e' in m) w.rej(new Error(m.e)); else w.res(m.r);
  }
  call(m, a = {}, timeout = 15000) {
    if (this.mock) return Promise.resolve(this.m(m, a));
    if (!this.p) return Promise.reject(new Error('moteur indisponible'));
    return new Promise((res, rej) => {
      const id = ++this.n;
      const t = setTimeout(() => { this.wait.delete(id); rej(new Error('délai dépassé : ' + m)); }, timeout);
      this.wait.set(id, { res, rej, t });
      this.p.stdin.write(JSON.stringify({ id, m, a }) + '\n');
    });
  }
  /** Appel sans conséquence en cas d'échec. */
  async try(m, a, timeout, def = null) { try { return await this.call(m, a, timeout); } catch (e) { this.emit('log', m + ' : ' + e.message); return def; } }
  /** Fermer stdin suffit : le moteur remet Windows en état avant de quitter. */
  stop() {
    this.stopping = true;
    if (!this.p) return Promise.resolve();
    return new Promise((r) => { const t = setTimeout(r, 2500); this.p.once('exit', () => { clearTimeout(t); r(); }); this.p.stdin.end(); });
  }
}
module.exports = { Native };
