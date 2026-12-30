'use strict';
// Icônes du bureau : quand la barre de Windows est cachée, il en range une ligne sous le dock ou à moitié hors de l'écran.
// Seules ces icônes-là sont déplacées, vers la case libre la plus proche. Leur place d'origine est retenue.
/** Ce qu'il faut voir d'une icône : son dessin et la première ligne de son nom. */
const need = (g) => g.size + Math.round(g.sy * 0.17);
const mode = (l) => { const n = new Map(); let best = 0, top = 0; for (const v of l) { const k = (n.get(v) || 0) + 1; n.set(v, k); if (k > top) { top = k; best = v; } } return best; };
const mod = (a, b) => ((a % b) + b) % b;
const near = (a, b, g) => Math.abs(a.x - b.x) < g.sx * 0.6 && Math.abs(a.y - b.y) < g.sy * 0.6;
/** Rectangle occupé dans la case, centré sur le dessin de l'icône. */
const cell = (p, g) => ({ x: p.x - (g.sx - g.size) / 2, y: p.y, w: g.sx, h: need(g) });
const fits = (p, g, a) => p.y >= a.t - 6 && p.y + need(g) <= a.b && p.x >= a.l - 6 && p.x + g.size <= a.r;
/**
 * g : { items: [{ id, x, y }], sx, sy, size } ; a : zone visible { l, t, r, b } ; mine(p) : l'icône est-elle sur cet écran ;
 * avoid : widgets, évités tant qu'il reste de la place ailleurs. Renvoie les déplacements à faire.
 */
function plan(g, a, mine = () => true, avoid = []) {
  if (!g || !(g.sx > 20 && g.sy > 20 && g.size > 8) || !Array.isArray(g.items)) return [];
  const bad = g.items.filter((p) => mine(p) && !fits(p, g, a)), ok = g.items.filter((p) => !bad.includes(p)); if (!bad.length) return [];
  const ref = ok.length ? ok : bad, ox = mode(ref.map((p) => mod(p.x, g.sx))), oy = mode(ref.map((p) => mod(p.y, g.sy))), cells = [];
  for (let x = a.l + mod(ox - a.l, g.sx); x + (g.size + g.sx) / 2 <= a.r; x += g.sx) for (let y = a.t + mod(oy - a.t, g.sy); y + need(g) <= a.b; y += g.sy) {
    const p = { x: Math.round(x), y: Math.round(y) }; if (ok.some((o) => near(o, p, g))) continue; const k = cell(p, g);
    cells.push({ ...p, w: avoid.some((r) => k.x < r.x + r.w && k.x + k.w > r.x && k.y < r.y + r.h && k.y + k.h > r.y) });
  }
  const out = [];
  for (const p of bad.sort((m, n) => m.x - n.x || m.y - n.y)) {
    let best = null, d0 = Infinity; for (const k of cells) { const d = (k.x - p.x) ** 2 + (k.y - p.y) ** 2 + (k.w ? 1e9 : 0); if (d < d0) { d0 = d; best = k; } }
    if (!best) break; cells.splice(cells.indexOf(best), 1); out.push({ id: p.id, x: best.x, y: best.y, from: { x: p.x, y: p.y } });
  }
  return out;
}
/** Retour à la place d'origine, sauf si l'icône a été bougée depuis, si la place est prise ou si elle n'est plus visible. */
function back(g, saved, a) {
  if (!g || !Array.isArray(g.items)) return []; const out = [], still = new Set(g.items);
  for (const p of g.items) { const s = saved[p.id]; if (!s || Math.abs(p.x - s.x) > 8 || Math.abs(p.y - s.y) > 8 || !fits(s.from, g, a)) continue; if ([...still].some((o) => o !== p && near(o, s.from, g))) continue; still.delete(p); still.add({ ...s.from }); out.push({ id: p.id, ...s.from }); }
  return out;
}
module.exports = { plan, back, fits, need };
