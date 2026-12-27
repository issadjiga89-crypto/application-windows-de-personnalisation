'use strict';
const norm = (s) => (s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');

/** Score de correspondance : début > début de mot > initiales > contenu > lettres dans l'ordre. */
function score(q, name) {
  q = norm(q).trim(); const n = norm(name);
  if (!q) return 0;
  if (n === q) return 100;
  if (n.startsWith(q)) return 90 - Math.min(20, n.length - q.length) * 0.5;
  const words = n.split(/[\s\-_.()]+/).filter(Boolean);
  if (words.some((w) => w.startsWith(q))) return 72;
  if (words.map((w) => w[0]).join('').startsWith(q)) return 66;
  if (n.includes(q)) return 50;
  let i = 0, run = 0, best = 0;
  for (const c of n) { if (c === q[i]) { i++; run++; best = Math.max(best, run); } else run = 0; if (i === q.length) break; }
  return i === q.length && q.length > 2 && best > 1 ? 18 + best * 3 : 0;
}

/** Calculatrice : analyseur récursif, sans eval. Accepte , comme décimale, × ÷ ^ % et quelques fonctions. */
function calc(src) {
  let s = src.replace(/\s+/g, '').replace(/×/g, '*').replace(/÷/g, '/').replace(/,/g, '.').toLowerCase();
  if (!/\d|pi/.test(s) || !/[+\-*/^%(]|sqrt|racine/.test(s) || /^[-+]?\d+(\.\d+)?$/.test(s)) return null;
  let i = 0;
  const F = { sqrt: Math.sqrt, racine: Math.sqrt, sin: Math.sin, cos: Math.cos, tan: Math.tan, ln: Math.log, log: Math.log10, abs: Math.abs, round: Math.round };
  const eat = (c) => (s[i] === c ? (i++, true) : false);
  function expr() { let v = term(); for (;;) { if (eat('+')) v = add(v, term(), 1); else if (eat('-')) v = add(v, term(), -1); else return v.x; } }
  function add(a, b, k) { return { x: a.x + k * (b.pct ? a.x * b.x : b.x) }; }
  function term() {
    let v = pow(), pct = v.pct, x = v.x;
    for (;;) { if (eat('*')) { x *= pow().x; pct = false; } else if (eat('/')) { x /= pow().x; pct = false; } else return { x, pct }; }
  }
  function pow() {
    if (eat('-')) { const p = pow(); return { x: -p.x, pct: p.pct }; }
    eat('+');
    const b = atom();
    if (eat('^')) return { x: Math.pow(b.x, pow().x) };
    return b;
  }
  function atom() {
    let v;
    if (eat('(')) { v = expr(); if (!eat(')')) throw 0; }
    else {
      const m = /^(\d+\.?\d*|\.\d+)(e[+-]?\d+)?/.exec(s.slice(i));
      if (m) { v = parseFloat(m[0]); i += m[0].length; }
      else {
        const w = /^[a-z]+/.exec(s.slice(i)); if (!w) throw 0; i += w[0].length;
        if (w[0] === 'pi') v = Math.PI;
        else { if (!F[w[0]] || !eat('(')) throw 0; v = F[w[0]](expr()); if (!eat(')')) throw 0; }
      }
    }
    if (s[i] === '%') { i++; return { x: v / 100, pct: true }; }
    return { x: v };
  }
  try { const v = expr(); return i === s.length && Number.isFinite(v) ? +v.toPrecision(12) : null; } catch { return null; }
}

const ENGINES = {
  google: ['Google', 'https://www.google.com/search?q='], bing: ['Bing', 'https://www.bing.com/search?q='],
  duck: ['DuckDuckGo', 'https://duckduckgo.com/?q='], qwant: ['Qwant', 'https://www.qwant.com/?q='], youtube: ['YouTube', 'https://www.youtube.com/results?search_query=']
};
const isUrl = (q) => /^(https?:\/\/\S+|(www\.)?[a-z0-9-]+(\.[a-z0-9-]+)*\.(com|fr|org|net|io|dev|app|be|ch|ca|eu|tv|gg|me|co|ai|info)(\/\S*)?)$/i.test(q.trim());

module.exports = { score, calc, norm, ENGINES, isUrl };
