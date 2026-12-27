'use strict';
// Atelier d'icônes : donne à chaque application une tuile de même forme, quel que soit le dessin fourni par Windows.
// Images manipulées : { w, h, d } avec d en RGBA non prémultiplié.
const T = 192, G = 144;
const clamp = (v, a = 0, b = 255) => (v < a ? a : v > b ? b : v);
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const lum = (r, g, b) => 0.299 * r + 0.587 * g + 0.114 * b;
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const blank = (w, h = w) => ({ w, h, d: new Uint8ClampedArray(w * h * 4) });
const at = (m, x, y) => (y * m.w + x) * 4;

function crop(m, x, y, w, h) { const o = blank(w, h); for (let j = 0; j < h; j++) o.d.set(m.d.subarray(at(m, x, y + j), at(m, x, y + j) + w * 4), j * w * 4); return o; }
function bbox(m, min = 24) {
  let x0 = m.w, y0 = m.h, x1 = -1, y1 = -1;
  for (let y = 0; y < m.h; y++) for (let x = 0; x < m.w; x++) if (m.d[at(m, x, y) + 3] > min) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  return x1 < 0 ? null : { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
}
/** Windows encadre les trop petites icônes d'un filet gris : on l'efface pour retrouver le dessin. */
function unframe(m) {
  const k = Math.max(3, Math.round(m.w / 40)); let edge = 0, inner = 0, n = 0;
  if (m.w < 48 || m.w !== m.h) return m;
  for (let i = k * 2; i < m.w - k * 2; i++) for (const [x, y, dx, dy] of [[i, 0, 0, 1], [i, m.h - 1, 0, -1], [0, i, 1, 0], [m.w - 1, i, -1, 0]]) {
    n++; let e = 0; for (let s = 0; s < k; s++) e = Math.max(e, m.d[at(m, x + dx * s, y + dy * s) + 3]);
    if (e > 8) edge++; if (m.d[at(m, x + dx * (k + 2), y + dy * (k + 2)) + 3] < 8) inner++;
  }
  if (edge / n < 0.9 || inner / n < 0.95) return m;
  const o = { ...m, d: new Uint8ClampedArray(m.d) };
  for (let y = 0; y < m.h; y++) for (let x = 0; x < m.w; x++) if (Math.min(x, y, m.w - 1 - x, m.h - 1 - y) <= k) o.d[at(m, x, y) + 3] = 0;
  return o;
}
/** Couleur prémultipliée au point (x, y), interpolée. */
function tap(m, x, y, out) {
  x = clamp(x - 0.5, 0, m.w - 1); y = clamp(y - 0.5, 0, m.h - 1); const x0 = x | 0, y0 = y | 0, x1 = Math.min(m.w - 1, x0 + 1), y1 = Math.min(m.h - 1, y0 + 1), fx = x - x0, fy = y - y0;
  for (const [a, b, k] of [[x0, y0, (1 - fx) * (1 - fy)], [x1, y0, fx * (1 - fy)], [x0, y1, (1 - fx) * fy], [x1, y1, fx * fy]]) { const i = at(m, a, b), al = (m.d[i + 3] / 255) * k; out[0] += m.d[i] * al; out[1] += m.d[i + 1] * al; out[2] += m.d[i + 2] * al; out[3] += al; }
}
/** Pose `src` dans `dst` (rectangle x, y, w, h), avec un vrai lissage à la réduction. */
function draw(dst, src, x, y, w, h) {
  const sx = src.w / w, sy = src.h / h, nx = Math.max(1, Math.ceil(sx)), ny = Math.max(1, Math.ceil(sy));
  for (let j = Math.max(0, Math.floor(y)); j < Math.min(dst.h, Math.ceil(y + h)); j++) for (let i = Math.max(0, Math.floor(x)); i < Math.min(dst.w, Math.ceil(x + w)); i++) {
    const s = [0, 0, 0, 0]; let n = 0;
    for (let b = 0; b < ny; b++) for (let a = 0; a < nx; a++) { const u = (i + (a + 0.5) / nx - x) * sx, v = (j + (b + 0.5) / ny - y) * sy; n++; if (u >= 0 && v >= 0 && u <= src.w && v <= src.h) tap(src, u, v, s); }
    const A = s[3] / n; if (A <= 0.002) continue; const k = at(dst, i, j), B = dst.d[k + 3] / 255, O = A + B * (1 - A);
    for (let c = 0; c < 3; c++) dst.d[k + c] = (s[c] / n + dst.d[k + c] * B * (1 - A)) / O; dst.d[k + 3] = O * 255;
  }
}
function fillPlate(top, bottom) { const o = blank(T); for (let y = 0; y < T; y++) { const c = mix(top, bottom, y / (T - 1)); for (let x = 0; x < T; x++) { const i = at(o, x, y); o.d[i] = c[0]; o.d[i + 1] = c[1]; o.d[i + 2] = c[2]; o.d[i + 3] = 255; } } return o; }
/** Découpe finale : superellipse, léger éclat en haut, aucun liseré de verre. */
function finish(o) {
  const n = 5, R = T / 2, r = R - 1;
  for (let y = 0; y < T; y++) for (let x = 0; x < T; x++) {
    const u = Math.abs(x + 0.5 - R) / r, v = Math.abs(y + 0.5 - R) / r, f = Math.pow(u ** n + v ** n, 1 / n), i = at(o, x, y);
    const e = (1 - f) * r, a = clamp(e + 0.5, 0, 1), sheen = 0.07 * (1 - smooth(0, 0.6, y / T)) + 0.16 * smooth(2.6, 0, e) * smooth(0.5, 0, y / T), shade = 0.08 * smooth(0.62, 1, y / T);
    for (let c = 0; c < 3; c++) o.d[i + c] = (o.d[i + c] + (255 - o.d[i + c]) * sheen) * (1 - shade); o.d[i + 3] *= a;
  }
  return o;
}
const HUES = [[[92, 158, 255], [36, 92, 224]], [[74, 206, 178], [16, 134, 130]], [[255, 150, 110], [226, 78, 72]], [[180, 140, 255], [106, 72, 214]], [[255, 190, 92], [232, 126, 34]], [[122, 136, 164], [64, 74, 100]], [[255, 128, 172], [206, 52, 118]], [[98, 200, 240], [26, 122, 196]]];
const hue = (s) => { let h = 7; for (const c of s || '') h = (h * 31 + c.charCodeAt(0)) >>> 0; return HUES[h % HUES.length]; };
const hexOf = (s) => (/^#[0-9a-f]{6}$/i.test(s || '') ? [1, 3, 5].map((i) => parseInt(s.slice(i, i + 2), 16)) : null);
const avg = (l) => (l.length ? l.reduce((a, c) => [a[0] + c[0], a[1] + c[1], a[2] + c[2]], [0, 0, 0]).map((v) => v / l.length) : [128, 128, 128]);
const median = (l) => (l.length ? [0, 1, 2].map((k) => l.map((c) => c[k]).sort((a, b) => a - b)[l.length >> 1]) : [128, 128, 128]);

/** Version monochrome claire du dessin, pour les styles « Verre » et « Neutre ». */
function toMono(m) {
  // On garde la composante où le dessin a le plus de relief : deux couleurs de même clarté restent distinctes
  const V = [(i) => lum(m.d[i], m.d[i + 1], m.d[i + 2]), (i) => m.d[i], (i) => m.d[i + 1], (i) => m.d[i + 2]]; let f = V[0], lo = 0, s = -1;
  V.forEach((v, k) => { const h = new Uint32Array(256); let n = 0; for (let i = 0; i < m.d.length; i += 4) if (m.d[i + 3] > 120) { h[v(i) | 0]++; n++; } const q = (r) => { let c = 0; for (let j = 0; j < 256; j++) if ((c += h[j]) >= n * r) return j; return 255; }; const l = q(0.02), t = q(0.98) - l; if (t > s * (k === 1 ? 1.6 : 1)) { f = v; lo = l; s = t; } });
  const o = blank(m.w, m.h);
  for (let i = 0; i < m.d.length; i += 4) { const v = s < 45 ? 255 : 255 * (0.42 + 0.58 * Math.pow(clamp((f(i) - lo) / s, 0, 1), 0.8)); o.d[i] = o.d[i + 1] = o.d[i + 2] = v; o.d[i + 3] = m.d[i + 3]; }
  return o;
}
/** Windows pose parfois un petit carré plein sur une plaque presque transparente : on ne garde que le carré. */
function core(m) {
  const s = bbox(m, 215); if (!s || s.w < m.w * 0.3 || s.h < m.h * 0.3 || (s.w > m.w * 0.93 && s.h > m.h * 0.93)) return m;
  let out = 0, faint = 0, inn = 0, full = 0;
  for (let y = 0; y < m.h; y++) for (let x = 0; x < m.w; x++) { const a = m.d[at(m, x, y) + 3], i = x >= s.x && x < s.x + s.w && y >= s.y && y < s.y + s.h; if (i) { inn++; if (a > 215) full++; } else { out++; if (a < 150) faint++; } }
  return full / inn > 0.9 && faint / Math.max(1, out) > 0.95 ? crop(m, s.x, s.y, s.w, s.h) : m;
}
/** Relief discret : lumière douce venant du haut, arête claire en haut, ombre en bas. */
function relief(m) {
  const o = blank(m.w, m.h), k = Math.max(1, Math.round(m.w / 72)), al = (x, y) => (y < 0 || y >= m.h ? 0 : m.d[at(m, x, y) + 3] / 255);
  for (let y = 0; y < m.h; y++) for (let x = 0; x < m.w; x++) {
    const i = at(m, x, y), a = m.d[i + 3]; if (!a) continue; const v = y / m.h, up = Math.max(0, a / 255 - al(x, y - k)), dn = Math.max(0, a / 255 - al(x, y + k));
    const li = 0.13 * (1 - smooth(0, 0.55, v)) + 0.42 * up, sh = 0.17 * smooth(0.45, 1, v) + 0.22 * dn;
    for (let c = 0; c < 3; c++) o.d[i + c] = (m.d[i + c] + (255 - m.d[i + c]) * li) * (1 - sh); o.d[i + 3] = a;
  }
  return o;
}
const fitIn = (m, S, k) => { const o = blank(S), z = (S * k) / Math.max(m.w, m.h); draw(o, m, (S - m.w * z) / 2, (S - m.h * z) / 2, m.w * z, m.h * z); return o; };

function out(o, g, shape, free) { const tile = finish(o), glyph = toMono(g); return { tile, glyph, art: relief(free || tile), shape }; }
/**
 * Renvoie { tile, glyph, art, shape } : une tuile pleine, un dessin monochrome, et le logo en couleur à poser sur du verre.
 * shape : 'plaque' (déjà une tuile), 'zoom' (petit logo sur fond uni), 'rond', 'libre'.
 */
function compose(src, { plate, name } = {}) {
  let m = core(unframe(src)); const bb = bbox(m); if (!bb || bb.w < 3 || bb.h < 3) return null; m = crop(m, bb.x, bb.y, bb.w, bb.h);
  const W = m.w, H = m.h, ratio = W / H, square = ratio > 0.93 && ratio < 1.075; let cov = 0; for (let i = 3; i < m.d.length; i += 4) cov += m.d[i]; cov /= 255 * W * H;
  const px = (x, y) => { const i = at(m, clamp(Math.round(x), 0, W - 1), clamp(Math.round(y), 0, H - 1)); return [m.d[i], m.d[i + 1], m.d[i + 2], m.d[i + 3]]; };

  if (square && cov > 0.9) {
    const top = [], bot = [], sides = [], k = Math.max(1, Math.round(W * 0.07));
    for (let i = Math.round(W * 0.2); i < W * 0.8; i += Math.max(1, W >> 6)) { top.push(px(i, k)); bot.push(px(i, H - 1 - k)); sides.push([px(k, i), i / H], [px(W - 1 - k, i), i / H]); }
    const a = median(top), b = median(bot), bg = (v) => mix(a, b, v), all = [...top.map((c) => [c, 0]), ...bot.map((c) => [c, 1]), ...sides], ok = all.filter(([c, v]) => dist(c, bg(v)) < 42).length / all.length;
    const o = fillPlate(a, b);
    if (ok > 0.86) {
      const cut = blank(W, H);
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = at(m, x, y), c = [m.d[i], m.d[i + 1], m.d[i + 2]], inside = Math.min(x, y, W - 1 - x, H - 1 - y) > k * 0.8; cut.d[i] = c[0]; cut.d[i + 1] = c[1]; cut.d[i + 2] = c[2]; cut.d[i + 3] = inside ? smooth(22, 74, dist(c, bg(y / H))) * m.d[i + 3] : 0; }
      const gb = bbox(cut, 70);
      if (gb && gb.w > 2 && gb.h > 2) {
        const g = crop(cut, gb.x, gb.y, gb.w, gb.h), size = Math.max(gb.w / W, gb.h / H);
        if (size < 0.5) { const z = (T * 0.58) / Math.max(gb.w, gb.h); draw(o, g, (T - gb.w * z) / 2, (T - gb.h * z) / 2, gb.w * z, gb.h * z); return out(o, fitIn(g, G, 0.9), 'zoom'); }
        const pad = T * 0.03; draw(o, m, -pad, -pad, T + 2 * pad, T + 2 * pad); return out(o, fitIn(g, G, 0.94), 'plaque');
      }
    }
    const pad = T * 0.045; draw(o, m, -pad, -pad, T + 2 * pad, T + 2 * pad); return out(o, fitIn(m, G, 0.94), 'plaque');
  }

  if (square && cov > 0.71 && cov < 0.86) {
    const up = [], dn = []; let ring = 0, n = 0;
    for (let q = 0; q < 72; q++) { const t = (q / 72) * Math.PI * 2, c = Math.cos(t), s = Math.sin(t), p = px(W / 2 + c * W * 0.455, H / 2 + s * H * 0.455); n++; if (p[3] > 200) ring++; if (s < -0.35) up.push(p); else if (s > 0.35) dn.push(p); }
    if (ring / n > 0.94) {
      const a = avg(up), b = avg(dn), spread = (l, c) => l.filter((p) => dist(p, c) < 60).length / l.length;
      if (spread(up, a) > 0.8 && spread(dn, b) > 0.8) { const o = fillPlate(a, b), z = T * 0.97, p = (T - z) / 2; draw(o, m, p, p, z, z); return out(o, fitIn(m, G, 0.94), 'rond', fitIn(m, T, 0.98)); }
    }
  }

  // Dessin libre : on lui choisit un fond qui le met en valeur
  let light = 0, n = 0, sat = 0; const sum = [0, 0, 0];
  for (let i = 0; i < m.d.length; i += 4) { if (m.d[i + 3] < 100) continue; const r = m.d[i], g = m.d[i + 1], b = m.d[i + 2], s = Math.max(r, g, b) - Math.min(r, g, b); n++; if (lum(r, g, b) > 196 && s < 46) light++; const w = 0.05 + s / 255; sat += w; sum[0] += r * w; sum[1] += g * w; sum[2] += b * w; }
  const main = sum.map((v) => v / Math.max(sat, 1e-6)); let a, b;
  if (light / Math.max(n, 1) > 0.72) { const p = hexOf(plate); [a, b] = p && lum(...p) < 190 ? [mix(p, [255, 255, 255], 0.16), mix(p, [0, 0, 0], 0.12)] : hue(name); }
  else { a = [255, 255, 255]; b = mix([236, 238, 244], main, 0.13); }
  const o = fillPlate(a, b), z = (T * 0.74) / Math.max(W, H); draw(o, m, (T - W * z) / 2, (T - H * z) / 2, W * z, H * z);
  return out(o, fitIn(m, G, 0.94), 'libre', fitIn(m, T, 0.98));
}
module.exports = { compose, blank, at, T, G };
