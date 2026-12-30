import { $, api, on, start, store } from '../lib/page.js';
import { SIZES, byType, draw, loadPro } from '../lib/widgets.js';
import { battery } from '../lib/status.js';
const wl = $('#wl'), gx = $('#gx'), gy = $('#gy'); let G = null, items = await api('widgets'), media = null, timer = null, bat = null, over = false, drag = null, edit = null, ready = false; const els = new Map(), feeds = new Map();
const { glass } = await start({ cap: 4, scene: () => { if (ready) sync(); } }); G = glass; await loadPro(store.boot); let pro = store.boot.pro ? store.boot.pro.ok : false; on('pro', (v) => { pro = v.ok; feeds.clear(); paint(); }); { const b = await api('capsule-boot'); media = b.media; timer = b.timer; }
// Les données arrivent en différé : on affiche ce qu'on a, puis on complète
const AGE = { sys: 2500, weather: 300000, fx: 1800000, crypto: 120000 };
function get(kind, arg) { const k = kind + ':' + (arg || ''), f = feeds.get(k), hidden = store.scene.covered || store.scene.hidden; if (!f || (!f.busy && !hidden && Date.now() - f.at > (f.v && f.v.err ? 60000 : AGE[kind] || 300000))) { const n = { v: f && f.v, at: Date.now(), busy: true }; feeds.set(k, n); api('feed', { kind, arg }).then((v) => { n.v = v; }).catch(() => {}).finally(() => { n.busy = false; paint(); }); } return (feeds.get(k) || {}).v; }
const F = () => ({ now: new Date(), media, timer, bat, get, pro });
function sync() {
  const st = store.scene.config.widgets.style, keep = new Set(items.map((i) => i.id)); for (const [k, e] of els) if (!keep.has(k)) { e.remove(); els.delete(k); }
  for (const it of items) { let e = els.get(it.id); if (!e) { e = document.createElement('div'); e.dataset.id = it.id; els.set(it.id, e); wl.append(e); } if (e !== (drag && drag.e)) { const [w, h] = SIZES[it.size] || SIZES.s; e.style.left = Math.max(0, Math.min(innerWidth - w, it.x)) + 'px'; e.style.top = Math.max(0, Math.min(innerHeight - h, it.y)) + 'px'; } const nu = byType(it.type)?.bare; e.className = `wd ${it.size} ${nu ? 'nu' : st === 'glass' ? '' : st}`; if (st === 'glass' && !nu) e.dataset.glass = 'soft'; else delete e.dataset.glass; }
  paint(); G.settle();
}
function paint() { if (store.scene.covered || store.scene.hidden) return; const f = F(); for (const it of items) { const e = els.get(it.id); if (!e || e.contains(document.activeElement)) continue; const h = draw(it, f, edit === it.id); if (e.h === h) continue; const l = e.querySelector('.w-list'), y = l && l.scrollTop; e.h = h; e.innerHTML = h; if (y) { const n = e.querySelector('.w-list'); if (n) n.scrollTop = y; } } }
const of = (t) => { const e = t.closest && t.closest('.wd'); return e && items.find((i) => i.id === e.dataset.id); }, save = (it, data, quiet) => { it.data = { ...it.data, ...data }; api('widget-set', { id: it.id, patch: { data }, quiet }); paint(); };
// Le reste du bureau laisse passer la souris jusqu'aux icônes de Windows
function hover(v) { if (v !== over) { over = v; api('widgets-mouse', v); } }
addEventListener('mousemove', (e) => { if (drag) return move(e); hover(!!document.elementFromPoint(e.clientX, e.clientY)?.closest('.wd')); }); document.addEventListener('mouseleave', () => { if (!drag) hover(false); });
wl.addEventListener('mousedown', (e) => {
  const it = of(e.target); if (!it || e.button) return; const f = e.target.closest('input, textarea');
  if (f) { if (document.activeElement !== f) { api('widgets-type', true); setTimeout(() => f.focus(), 60); } return; } if (document.activeElement && document.activeElement !== document.body) document.activeElement.blur();
  if (e.target.closest('button')) return; const w = els.get(it.id), r = w.getBoundingClientRect(); drag = { it, e: w, dx: e.clientX - r.x, dy: e.clientY - r.y, x0: e.clientX, y0: e.clientY, w: r.width, h: r.height, on: false };
});
/** Déplacement avec alignement sur les autres widgets. */
function move(e) {
  const d = drag; if (!d.on) { if (Math.hypot(e.clientX - d.x0, e.clientY - d.y0) < 5) return; d.on = true; d.e.classList.add('drag'); }
  let x = Math.max(0, Math.min(innerWidth - d.w, e.clientX - d.dx)), y = Math.max(0, Math.min(innerHeight - d.h, e.clientY - d.dy)), lx = null, ly = null;
  for (const o of [{ x: 20, y: 46, w: innerWidth - 40, h: innerHeight - 130 }, ...items.filter((i) => i !== d.it).map((i) => { const [w, h] = SIZES[i.size]; return { x: i.x, y: i.y, w, h }; })]) {
    for (const [p, l] of [[o.x, o.x], [o.x + o.w - d.w, o.x + o.w], [o.x + o.w + 14, o.x + o.w + 14], [o.x - d.w - 14, o.x - 14]]) if (lx === null && Math.abs(x - p) < 9) { x = p; lx = l; }
    for (const [p, l] of [[o.y, o.y], [o.y + o.h - d.h, o.y + o.h], [o.y + o.h + 14, o.y + o.h + 14], [o.y - d.h - 14, o.y - 14]]) if (ly === null && Math.abs(y - p) < 9) { y = p; ly = l; }
  }
  gx.classList.toggle('on', lx !== null); gy.classList.toggle('on', ly !== null); if (lx !== null) gx.style.left = lx + 'px'; if (ly !== null) gy.style.top = ly + 'px';
  d.it.x = Math.round(x); d.it.y = Math.round(y); d.e.style.left = d.it.x + 'px'; d.e.style.top = d.it.y + 'px'; G.kick(200);
}
addEventListener('mouseup', (e) => { const d = drag; drag = null; if (!d) return; gx.classList.remove('on'); gy.classList.remove('on'); if (d.on) { d.e.classList.remove('drag'); api('widget-set', { id: d.it.id, patch: { x: d.it.x, y: d.it.y } }); G.settle(); hover(d.e.contains(document.elementFromPoint(e.clientX, e.clientY))); } });
wl.addEventListener('click', async (e) => {
  const b = e.target.closest('[data-do]'), it = of(e.target); if (!b || !it) return; const d = b.dataset, n = new Date().toLocaleDateString('fr-CA');
  if (d.do === 'pro-page') return api('goto-pro'); if (d.do === 'pro' && byType(it.type).click) { await byType(it.type).click(it, d, { api, save: (x) => save(it, x), timer: async (o) => { timer = await api('timer', o); paint(); } }); return; }
  if (d.do === 'act') return api('act', { id: d.id }); if (d.do === 'dossier') return api('folder', d.id);
  if (d.do === 'timer') { timer = await api('timer', { op: d.op, min: +d.min }); paint(); } if (d.do === 'media') { const m = await api('media', d.c); if (m) media = m; paint(); }
  if (d.do === 'eau') save(it, { jour: n, n: Math.min(30, (it.data.jour === n ? it.data.n || 0 : 0) + 1) }); if (d.do === 'photo') api('widget-photo', it.id);
  if (d.do === 'tache') { const l = [...(it.data.l || [])]; l[+d.i] = { ...l[+d.i], ok: !l[+d.i].ok }; save(it, { l }); }
});
let noteT; wl.addEventListener('input', (e) => { const k = e.target.dataset.in, it = of(e.target); if (!k || !it) return; it.data = { ...it.data, [k]: e.target.value }; clearTimeout(noteT); noteT = setTimeout(() => api('widget-set', { id: it.id, patch: { data: { [k]: it.data[k] } }, quiet: true }), 400); });
wl.addEventListener('submit', (e) => { e.preventDefault(); const it = of(e.target), i = e.target.querySelector('input'), v = i.value.trim(), f = e.target.dataset; if (!it) return; if (f.form === 'tache') { if (!v) return; i.value = ''; it.data = { ...it.data, l: [...(it.data.l || []), { t: v }].slice(-50) }; api('widget-set', { id: it.id, patch: { data: { l: it.data.l } }, quiet: true }); const L = els.get(it.id), y = document.createElement('div'); y.innerHTML = draw(it, F()); L.querySelector('.w-list').innerHTML = y.querySelector('.w-list').innerHTML; L.querySelector('.w-list').scrollTop = 1e5; return; } if (f.form === 'setup' && byType(it.type).setup.ok(v)) { edit = null; i.blur(); api('widgets-type', false); save(it, { [f.k]: v }); } });
addEventListener('keydown', (e) => { if (e.key === 'Escape' && document.activeElement) { edit = null; document.activeElement.blur(); api('widgets-type', false); } }); addEventListener('blur', () => { if (document.activeElement) document.activeElement.blur(); setTimeout(paint, 50); });
wl.addEventListener('contextmenu', (e) => {
  e.preventDefault(); const it = of(e.target); if (!it) return; const c = byType(it.type), S = (p) => ['widget-set', { id: it.id, patch: p }], done = it.type === 'taches' && (it.data.l || []).some((x) => x.ok);
  api('menu', { x: e.clientX, y: e.clientY, items: [...(c.sizes.length > 1 ? [...c.sizes.map((s) => ({ t: SIZES[s][2], check: it.size === s, call: S({ size: s }) })), 0] : []), ...(c.setup ? [{ t: 'Configurer…', call: ['widget-edit', it.id] }] : []), ...(c.menu || []).map(([t, call]) => ({ t, call: [call, it.id] })), ...(it.type === 'photo' ? [{ t: 'Changer l’image…', call: ['widget-photo', it.id] }] : []), ...(it.type === 'eau' ? [{ t: 'Remettre à zéro', call: S({ data: { n: 0 } }) }] : []), ...(done ? [{ t: 'Effacer les tâches faites', call: S({ data: { l: it.data.l.filter((x) => !x.ok) } }) }] : []), { t: 'Ajouter des widgets…', act: ['widgets'] }, 0, { t: 'Retirer du bureau', call: ['widget-del', it.id] }] });
});
on('widgets', (l) => { items = l; sync(); }); on('widget-edit', (id) => { edit = id; paint(); }); on('media', (m) => { media = m; paint(); }); on('timer', (t) => { timer = t; paint(); }); battery((b) => { bat = b; paint(); });
// Sans cadre, le texte prend la couleur la plus lisible sur le fond
const teinte = () => { if (G && !store.scene.hidden && items.some((i) => byType(i.type)?.bare)) document.body.classList.toggle('clair', G.luma() > 0.6); };
on('config', () => setTimeout(teinte, 900)); setTimeout(teinte, 700); setInterval(teinte, 20000);
ready = true; setInterval(paint, 1000); sync();
