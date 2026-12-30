'use strict';
// Notifications de Windows : lues dans la base que Windows range sur ce PC, sans jamais la modifier. Rien ne quitte le PC.
const fs = require('fs');
const path = require('path');
const { read, write } = require('./coffre');
const KEEP = 100, DAYS = 14 * 864e5;
const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
const plain = (s) => s.replace(/<!\[CDATA\[([\s\S]*?)\]\]>|<[^>]+>/g, '$1').replace(/&(#x?[0-9a-f]+|\w+);/gi, (m, e) => { if (e[0] !== '#') return ENT[e] || m; const c = /^#x/i.test(e) ? parseInt(e.slice(2), 16) : +e.slice(1); return c > 0 && c < 0x110000 ? String.fromCodePoint(c) : ''; }).trim();
/** Textes d'une notification : le titre, puis le reste. Les mentions techniques sont écartées. */
function texts(xml) {
  const b = /<binding[\s\S]*?<\/binding>/i.exec(String(xml || '')), o = []; if (!b) return o;
  for (const m of b[0].matchAll(/<text\b([^>]*?)(?:\/>|>([\s\S]*?)<\/text>)/gi)) { const t = plain(m[2] || ''); if (t && !/placement\s*=\s*["']attribution/i.test(m[1]) && !/^(\{\w+\}|ms-resource:)/.test(t)) o.push(t.slice(0, 600)); }
  return o;
}
const dbFile = () => process.env.NACRE_NOTIFS || (process.platform === 'win32' && process.env.LOCALAPPDATA ? path.join(process.env.LOCALAPPDATA, 'Microsoft', 'Windows', 'Notifications', 'wpndatabase.db') : null);
/** Dernières notifications connues de Windows, ou null si la base est absente ou illisible. */
function fromWindows(file = dbFile()) {
  if (!file || !fs.existsSync(file)) return null; let db;
  try {
    const { DatabaseSync } = require('node:sqlite'); db = new DatabaseSync(file, { readOnly: true, timeout: 150 });
    // Heures de Windows : centaines de nanosecondes depuis 1601
    return db.prepare("SELECT n.Id AS id, CAST(n.Payload AS TEXT) AS xml, (n.ArrivalTime - 116444736000000000) / 10000 AS at, h.PrimaryId AS aumid FROM Notification n JOIN NotificationHandler h ON h.RecordId = n.HandlerId WHERE n.Type = 'toast' ORDER BY n.ArrivalTime DESC LIMIT 80").all()
      .map((r) => { const t = texts(r.xml); return { id: Number(r.id), aumid: r.aumid || '', app: nice(r.aumid), title: t[0] || '', text: t.slice(1).join('\n'), at: Number(r.at) }; }).filter((n) => n.title && Number.isFinite(n.at));
  } catch { return null; } finally { try { if (db) db.close(); } catch { /* déjà fermée */ } }
}
/** Nom lisible quand l'application n'est pas dans la liste du menu Démarrer. */
const nice = (id) => { const s = String(id || '').replace(/!.*$/, '').replace(/_[a-z0-9]{8,}$/i, '').split(/[\\/]/).pop().replace(/\.exe$/i, '').split('.').filter((x) => !/^(windows|microsoft|com|app|desktop)$/i.test(x)).pop(); return s ? s[0].toUpperCase() + s.slice(1) : 'Windows'; };

/** Historique gardé par Nacre : un message reste lisible après avoir disparu de Windows. */
class Historique {
  constructor(file, on = () => true) {
    this.file = file; this.on = on; const v = read(file, (x) => x && Array.isArray(x.list)) || { list: [], gone: [] };
    this.list = v.list.filter((n) => n && typeof n.id === 'string' && typeof n.title === 'string' && Number.isFinite(n.at)); this.gone = new Set(Array.isArray(v.gone) ? v.gone : []); this.trim();
  }
  trim() { const t = Date.now() - DAYS; this.list = this.list.filter((n) => n.at > t).sort((a, b) => b.at - a.at).slice(0, KEEP); }
  save() { if (this.on()) write(this.file, { list: this.list, gone: [...this.gone].slice(-300) }, 0); else this.wipe(); }
  /** Efface aussi la copie de secours : un message supprimé l'est vraiment. */
  wipe() { for (const f of [this.file, this.file + '.bak', this.file + '.tmp', this.file + '.abime']) try { fs.rmSync(f, { force: true }); } catch { /* absent */ } }
  /** Ajoute les messages lus dans Windows et renvoie ceux qu'on ne connaissait pas. */
  add(l) {
    const have = new Set(this.list.map((n) => n.id)), neuf = [];
    for (const n of l) { const id = 'w' + n.id + '-' + n.at; if (have.has(id) || this.gone.has(id)) continue; have.add(id); neuf.push({ ...n, id, win: n.id }); }
    if (neuf.length) { this.list.push(...neuf); this.trim(); this.save(); } return neuf.filter((n) => this.list.includes(n));
  }
  remove(id) { for (const n of this.list) if (id === null || n.id === id) this.gone.add(n.id); this.list = id === null ? [] : this.list.filter((n) => n.id !== id); this.wipe(); this.save(); }
}
module.exports = { fromWindows, texts, nice, Historique };
