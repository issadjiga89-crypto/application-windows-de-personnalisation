'use strict';
const { spawn } = require('child_process');
const { EventEmitter } = require('events');
const path = require('path');
const fs = require('fs');

/** Pont vers NacreHost.exe (JSON, une ligne par message). */
class Native extends EventEmitter {
  constructor(resources) {
    super();
    this.places = [path.join(resources || '', 'native', 'NacreHost.exe'), path.join(__dirname, '../../build/native/NacreHost.exe')];
    this.mock = process.platform !== 'win32' || !!process.env.NACRE_MOCK;
    this.n = 0; this.wait = new Map(); this.fails = 0;
  }
  /** Cherché à chaque démarrage : un antivirus peut l'avoir retiré, puis rendu. */
  get exe() { return this.places.find((p) => fs.existsSync(p)); }
  start() {
    if (this.mock) { this.m = require('./mock')(this); setTimeout(() => this.emit('ready', {}), 10); return; }
    if (this.stopping || this.p) return; const t0 = Date.now(); let p, over = false;
    // Arrêt du moteur, ou refus de le lancer : même suite
    const end = (code) => {
      if (over) return; over = true; this.code = code; if (this.p === p) this.p = null;
      for (const w of this.wait.values()) { clearTimeout(w.t); w.rej(new Error('moteur arrêté')); }
      this.wait.clear(); if (this.stopping) return;
      this.fails = Date.now() - t0 > 60000 ? 1 : this.fails + 1;
      if (this.fails < 6) return void setTimeout(() => this.start(), 400 * this.fails);
      // Trop d'échecs : la barre des tâches est rendue, on prévient, et on réessaie de temps en temps
      this.rescue(); this.emit('dead'); setTimeout(() => this.start(), 60000);
    };
    try {
      const exe = this.exe; if (!exe) throw new Error('NacreHost.exe est absent');
      // Détaché : sinon Windows tue le moteur en même temps que Nacre, avant qu'il ait remis la barre des tâches.
      p = this.p = spawn(exe, [], { stdio: ['pipe', 'pipe', 'ignore'], windowsHide: true, detached: true });
    } catch (e) { this.emit('log', e.message); return void setImmediate(end, -1); }
    p.on('error', (e) => { this.emit('log', String(e)); if (!p.pid) end(-1); }); p.on('exit', end); p.stdin.on('error', () => {});
    let buf = '';
    p.stdout.setEncoding('utf8');
    p.stdout.on('data', (d) => {
      buf += d; let i;
      while ((i = buf.indexOf('\n')) >= 0) { const l = buf.slice(0, i); buf = buf.slice(i + 1); if (l.trim()) this.line(l); }
    });
  }
  /** Moteur disparu sans avoir pu ranger : un second passage rend la barre des tâches. */
  rescue() {
    if (this.mock) return Promise.resolve(); const exe = this.exe; if (!exe) return Promise.resolve();
    return new Promise((r) => { const t = setTimeout(r, 2500), ok = () => { clearTimeout(t); r(); }; try { spawn(exe, ['--restore'], { stdio: 'ignore', windowsHide: true, detached: true }).on('error', ok).on('exit', ok); } catch { ok(); } });
  }
  line(l) {
    let m; try { m = JSON.parse(l); } catch { return; }
    // Une erreur dans le traitement d'un événement ne doit pas faire perdre les messages suivants
    if (m.ev) { try { this.emit(m.ev, m.d); } catch (e) { this.emit('log', m.ev + ' : ' + e.stack); } return; }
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
    if (!this.p) return this.rescue();
    // S'il s'arrête sur une erreur, on repasse derrière lui. S'il tarde, il finit de ranger sans nous.
    return new Promise((r) => { const t = setTimeout(r, 2500); this.p.once('exit', () => { clearTimeout(t); r(); }); this.p.stdin.end(); }).then(() => (!this.p && this.code !== 0 ? this.rescue() : null));
  }
}
module.exports = { Native };
