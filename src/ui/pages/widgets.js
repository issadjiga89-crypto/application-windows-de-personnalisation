import { $, api, on, start, store } from '../lib/page.js';
import { SIZES, byType, draw, loadPro } from '../lib/widgets.js';
import { battery } from '../lib/status.js';
import { icon, esc } from '../lib/icons.js';
const wl = $('#wl'), gx = $('#gx'), gy = $('#gy'); let G = null, items = await api('widgets'), media = null, timer = null, bat = null, over = false, drag = null, edit = null, ready = false; const els = new Map(), feeds = new Map();
const { glass } = await start({ cap: 15, scene: () => { if (ready) sync(); } }); G = glass; await loadPro(store.boot); let pro = store.boot.pro ? store.boot.pro.ok : false; on('pro', (v) => { pro = v.ok; feeds.clear(); paint(); }); { const b = await api('capsule-boot'); media = b.media; timer = b.timer; }
// Les données arrivent en différé : on affiche ce qu'on a, puis on complète
const AGE = { 'pro-live': 7000, sys: 2500, weather: 300000, fx: 1800000, crypto: 120000 };
function get(kind, arg) { const k = kind + ':' + (arg || ''), f = feeds.get(k), hidden = store.scene.covered || store.scene.hidden; if (!f || (!f.busy && !hidden && Date.now() - f.at > (f.v && f.v.err ? 60000 : AGE[kind.startsWith('pro-live') ? 'pro-live' : kind] || 300000))) { const n = { v: f && f.v, at: Date.now(), busy: true }; if (feeds.size > 90) feeds.delete(feeds.keys().next().value); feeds.set(k, n); api('feed', { kind, arg }).then((v) => { n.v = v; }).catch(() => {}).finally(() => { n.busy = false; paint(); }); } return (feeds.get(k) || {}).v; }
const F = () => ({ now: new Date(), media, timer, bat, get, pro, dock: store.scene.config.dock.icons });
function sync() {
  const st = store.scene.config.widgets.style, keep = new Set(items.map((i) => i.id)); for (const [k, e] of els) if (!keep.has(k)) { e.remove(); els.delete(k); }
  for (const it of items) { let e = els.get(it.id); if (!e) { e = document.createElement('div'); e.dataset.id = it.id; els.set(it.id, e); wl.append(e); } if (e !== (drag && drag.e)) { const [w, h] = SIZES[it.size] || SIZES.s; e.style.left = Math.max(0, Math.min(innerWidth - w, it.x)) + 'px'; e.style.top = Math.max(0, Math.min(innerHeight - h, it.y)) + 'px'; } const nu = byType(it.type)?.bare; const sombre = e.classList.contains('enc'), clair = nu || st === 'glass'; e.className = `wd ${it.size} ${nu ? 'nu' : st === 'glass' ? 'cl' : st === 'tint' ? '' : st}${clair && sombre ? ' enc' : ''}`; if (!nu && st === 'glass') e.dataset.glass = 'clair'; else if (!nu && st === 'tint') e.dataset.glass = 'soft'; else delete e.dataset.glass; }
  paint(); G.settle();
}
function paint() { if (store.scene.covered || store.scene.hidden) return; const f = F(); for (const it of items) { const e = els.get(it.id); if (!e || e.contains(document.activeElement)) continue; e.classList.toggle('plie', !!(it.data && it.data.plie)); const h = draw(it, f, edit === it.id); if (e.h === h) continue; const l = e.querySelector('.w-list'), y = l && l.scrollTop; e.h = h; e.innerHTML = h; if (byType(it.type)?.bare && ready) requestAnimationFrame(teinte); if (y) { const n = e.querySelector('.w-list'); if (n) n.scrollTop = y; } } }
const of = (t) => { const e = t.closest && t.closest('.wd'); return e && items.find((i) => i.id === e.dataset.id); }, save = (it, data, quiet) => { it.data = { ...it.data, ...data }; api('widget-set', { id: it.id, patch: { data }, quiet }); paint(); };
// Fichiers et applications glissés depuis le bureau ou l'Explorateur
let vise = null; const vers = (e) => { const it = of(document.elementFromPoint(e.clientX, e.clientY) || document.body), ok = it && byType(it.type)?.depot && pro ? it : null, w = ok ? els.get(ok.id) : null; if (w !== vise) { vise?.classList.remove('vise'); vise = w; vise?.classList.add('vise'); } return ok; };
document.addEventListener('dragover', (e) => { e.preventDefault(); const ok = vers(e), p = e.dataTransfer.effectAllowed; e.dataTransfer.dropEffect = !ok ? 'none' : /link|all|uninitialized/i.test(p) ? 'link' : /copy/i.test(p) ? 'copy' : 'move'; if (!document.elementFromPoint(e.clientX, e.clientY)?.closest('.wd')) hover(false); });
document.addEventListener('dragleave', (e) => { if (!e.relatedTarget) { vise?.classList.remove('vise'); vise = null; } });
document.addEventListener('drop', async (e) => { e.preventDefault(); const it = vers(e), nb = Math.max(e.dataTransfer.files.length, [...e.dataTransfer.items].filter((i) => i.kind === 'file').length), texte = e.dataTransfer.types.includes('text/plain') && !nb; let l = [...e.dataTransfer.files].map((f) => window.nacre.chemin(f)).filter(Boolean); vise?.classList.remove('vise'); vise = null; if (it && !texte && (!l.length || l.length < nb)) { const b = await api('bureau-choix'); l = [...new Set([...l, ...b])]; } if (it && l.length) byType(it.type).depot(it, l, { api, save: (x) => save(it, x) }); });
// Le reste du bureau laisse passer la souris jusqu'aux icônes de Windows
function hover(v) { if (v !== over) { over = v; api('widgets-mouse', v); } }
addEventListener('mousemove', (e) => { if (drag) return move(e); hover(!!document.elementFromPoint(e.clientX, e.clientY)?.closest('.wd')); }); document.addEventListener('mouseleave', () => { if (!drag) hover(false); });
wl.addEventListener('mousedown', (e) => {
  const it = of(e.target); if (!it || e.button) return; const f = e.target.closest('input, textarea');
  if (f) { if (document.activeElement !== f) { api('widgets-type', true); setTimeout(() => f.focus(), 60); } return; } if (document.activeElement && document.activeElement !== document.body) document.activeElement.blur();
  // Un bouton sert aussi de poignée : sans bouger c'est un clic, en glissant on déplace le widget
  const w = els.get(it.id), r = w.getBoundingClientRect(); drag = { it, e: w, dx: e.clientX - r.x, dy: e.clientY - r.y, x0: e.clientX, y0: e.clientY, w: r.width, h: r.height, on: false };
});
/** Déplacement avec alignement sur les autres widgets. */
function move(e) {
  const d = drag; if (!d.on) { if (Math.hypot(e.clientX - d.x0, e.clientY - d.y0) < 5) return; d.on = true; d.e.classList.add('drag'); api('widgets-tient', true); }
  let x = Math.max(0, Math.min(innerWidth - d.w, e.clientX - d.dx)), y = Math.max(0, Math.min(innerHeight - d.h, e.clientY - d.dy)), lx = null, ly = null;
  for (const o of [{ x: 20, y: 46, w: innerWidth - 40, h: innerHeight - 130 }, ...items.filter((i) => i !== d.it).map((i) => { const [w, h] = SIZES[i.size] || SIZES.s; return { x: i.x, y: i.y, w, h }; })]) {
    for (const [p, l] of [[o.x, o.x], [o.x + o.w - d.w, o.x + o.w], [o.x + o.w + 14, o.x + o.w + 14], [o.x - d.w - 14, o.x - 14]]) if (lx === null && Math.abs(x - p) < 9) { x = p; lx = l; }
    for (const [p, l] of [[o.y, o.y], [o.y + o.h - d.h, o.y + o.h], [o.y + o.h + 14, o.y + o.h + 14], [o.y - d.h - 14, o.y - 14]]) if (ly === null && Math.abs(y - p) < 9) { y = p; ly = l; }
  }
  gx.classList.toggle('on', lx !== null); gy.classList.toggle('on', ly !== null); if (lx !== null) gx.style.left = lx + 'px'; if (ly !== null) gy.style.top = ly + 'px';
  d.it.x = Math.round(x); d.it.y = Math.round(y); d.e.style.left = d.it.x + 'px'; d.e.style.top = d.it.y + 'px'; G.kick(200);
}
let glisse = 0; addEventListener('click', (e) => { if (Date.now() - glisse < 250) { glisse = 0; e.preventDefault(); e.stopImmediatePropagation(); } }, true);
addEventListener('mouseup', (e) => { const d = drag; drag = null; if (!d) return; if (d.on) glisse = Date.now(); gx.classList.remove('on'); gy.classList.remove('on'); if (d.on) { api('widgets-tient', false); d.e.classList.remove('drag'); api('widget-set', { id: d.it.id, patch: { x: d.it.x, y: d.it.y } }); G.settle(); hover(d.e.contains(document.elementFromPoint(e.clientX, e.clientY))); } });
wl.addEventListener('click', async (e) => {
  const b = e.target.closest('[data-do]'), it = of(e.target); if (!b || !it) return; const d = b.dataset, n = new Date().toLocaleDateString('fr-CA');
  if (d.do === 'pro-page') return api('goto-pro'); if (d.do === 'pro' && byType(it.type).click) { await byType(it.type).click(it, d, { api, save: (x) => save(it, x), timer: async (o) => { timer = await api('timer', o); paint(); } }); return; }
  if (d.do === 'act') return api('act', { id: d.id }); if (d.do === 'dossier') return api('folder', d.id);
  if (d.do === 'timer') { timer = await api('timer', { op: d.op, min: +d.min }); paint(); } if (d.do === 'media') { const m = await api('media', d.c); if (m) media = m; paint(); }
  if (d.do === 'eau') save(it, { jour: n, n: Math.min(30, (it.data.jour === n ? it.data.n || 0 : 0) + 1) }); if (d.do === 'photo') api('widget-photo', it.id);
  if (d.do === 'tache') { const l = [...(it.data.l || [])]; l[+d.i] = { ...l[+d.i], ok: !l[+d.i].ok }; save(it, { l }); }
});
let noteT; wl.addEventListener('input', (e) => { const k = e.target.dataset.in, it = of(e.target); if (!k || !it) return; it.data = { ...it.data, [k]: e.target.value }; clearTimeout(noteT); noteT = setTimeout(() => api('widget-set', { id: it.id, patch: { data: { [k]: it.data[k] } }, quiet: true }), 400); });
wl.addEventListener('submit', (e) => { e.preventDefault(); const it = of(e.target), i = e.target.querySelector('input'), v = i.value.trim(), f = e.target.dataset; if (!it) return; if (f.form === 'pro') { const c = byType(it.type); i.value = ''; i.blur(); if (v && c.submit) c.submit(it, v, { api, save: (x) => save(it, x), f }); return; } if (f.form === 'tache') { if (!v) return; i.value = ''; it.data = { ...it.data, l: [...(it.data.l || []), { t: v }].slice(-50) }; api('widget-set', { id: it.id, patch: { data: { l: it.data.l } }, quiet: true }); const L = els.get(it.id), y = document.createElement('div'); y.innerHTML = draw(it, F()); L.querySelector('.w-list').innerHTML = y.querySelector('.w-list').innerHTML; L.querySelector('.w-list').scrollTop = 1e5; return; } if (f.form === 'setup' && byType(it.type).setup.ok(v)) { edit = null; i.blur(); api('widgets-type', false); save(it, { [f.k]: v }); } });
addEventListener('keydown', (e) => { if (e.key === 'Escape' && document.activeElement) { edit = null; document.activeElement.blur(); api('widgets-type', false); } }); addEventListener('blur', () => { if (document.activeElement) document.activeElement.blur(); setTimeout(paint, 50); });
wl.addEventListener('contextmenu', (e) => {
  e.preventDefault(); const it = of(e.target); if (!it) return; const plus = byType(it.type)?.ctx?.(e.target, it); if (plus) return api('menu', { x: e.clientX, y: e.clientY, items: plus }); const c = byType(it.type) || { sizes: [] }, S = (p) => ['widget-set', { id: it.id, patch: p }], done = it.type === 'taches' && (it.data.l || []).some((x) => x.ok);
  api('menu', { x: e.clientX, y: e.clientY, items: [...(c.sizes.length > 1 ? [...c.sizes.map((s) => ({ t: SIZES[s][2], check: it.size === s, call: S({ size: s }) })), 0] : []), ...(c.plus ? c.plus(it) : []), ...(c.setup ? [{ t: 'Configurer…', call: ['widget-edit', it.id] }] : []), ...(c.menu || []).map(([t, call]) => ({ t, call: [call, it.id] })), ...(it.type === 'photo' ? [{ t: 'Changer l’image…', call: ['widget-photo', it.id] }] : []), ...(it.type === 'eau' ? [{ t: 'Remettre à zéro', call: S({ data: { n: 0 } }) }] : []), ...(done ? [{ t: 'Effacer les tâches faites', call: S({ data: { l: it.data.l.filter((x) => !x.ok) } }) }] : []), { t: 'Ajouter des widgets…', act: ['widgets'] }, 0, { t: 'Retirer du bureau', call: ['widget-del', it.id] }] });
});
on('widgets', (l) => { items = l; sync(); }); on('widget-edit', (id) => { edit = id; paint(); }); on('media', (m) => { media = m; paint(); }); on('timer', (t) => { timer = t; paint(); }); battery((b) => { bat = b; paint(); });
// Verre clair : chaque widget choisit un texte blanc ou foncé selon le fond qui passe derrière lui
let teinteT = 0;
function teinte() {
  if (!G || !G.gl || store.scene.hidden || store.scene.covered) return; clearTimeout(teinteT); if (G.busy) return void (teinteT = setTimeout(teinte, 90)); const st = store.scene.config.widgets.style; let ch = false;
  for (const it of items) { const e = els.get(it.id); if (!e || !(byType(it.type)?.bare || st === 'glass')) continue; const [w, h] = SIZES[it.size] || SIZES.s, v = G.luma({ x: parseFloat(e.style.left), y: parseFloat(e.style.top), w, h }), was = e.classList.contains('enc'), on = v > (was ? 0.5 : 0.57); if (on !== was) { e.classList.toggle('enc', on); ch = true; }
    // Sans cadre, chaque pastille choisit pour elle-même
    for (const p of e.querySelectorAll('.nu-s, .nu-d button')) { const b = p.getBoundingClientRect(), o = p.classList.contains('enc'), q = G.luma({ x: b.x, y: b.y, w: b.width, h: b.height }) > (o ? 0.5 : 0.57); if (q !== o || !p.classList.contains('bla') === !q) { p.classList.toggle('enc', q); p.classList.toggle('bla', !q); ch = true; } } }
  if (ch) G.settle();
}
const bientot = () => { for (const t of [80, 700, 1800]) setTimeout(teinte, t); }; on('config', bientot); on('scene', bientot); bientot(); setInterval(teinte, 6000);

// ── Recherche directement dans la barre du widget Accueil ──
let hits = [], pick = 0, turn = 0, box = null;
const pic = (r) => (r.icon ? `<img src="${esc(r.icon)}" alt="">` : r.glyph ? icon(r.glyph, 19) : esc((r.title || '?')[0].toUpperCase()));
function shut(i) { turn++; hits = []; if (box) { box.remove(); box = null; } for (const e of els.values()) e.style.zIndex = ''; if (i) { i.value = ''; i.blur(); api('widgets-type', false); } G.settle(); }
function list(i) {
  const e = i.closest('.wd'), q = i.value.trim(); if (!hits.length && !q) { if (box) { box.remove(); box = null; G.settle(); } return; }
  if (!box) { box = document.createElement('div'); box.className = 'nu-r'; box.dataset.glass = 'pan'; i.closest('.nu-s').after(box); e.style.zIndex = 60; G.kick(400); }
  const r = i.closest('.nu-s').getBoundingClientRect(), bas = innerHeight - 96 - r.bottom, haut = bas < 210 && r.top > bas + 90; box.classList.toggle('haut', haut); box.style.maxHeight = Math.max(150, Math.min(372, haut ? r.top - 46 : bas)) + 'px'; box.style.bottom = haut ? box.offsetParent.getBoundingClientRect().bottom - r.top + 8 + 'px' : '';
  box.innerHTML = hits.map((x, k) => `<button class="${k === pick ? 'sel' : ''}" data-hit="${k}"><i>${pic(x)}</i><span><b>${esc(x.title)}</b><small>${esc(x.sub || '')}</small></span></button>`).join('') || '<p>Aucun résultat</p>'; box.querySelector('.sel')?.scrollIntoView({ block: 'nearest' }); G.settle();
}
async function find(i) {
  const k = ++turn, q = i.value, a = q.trim() ? (await api('search', q)) || [] : []; if (k !== turn) return; hits = a.slice(0, 8); pick = 0; list(i); if (q.trim().length < 2) return;
  await new Promise((r) => setTimeout(r, 130)); if (k !== turn) return; const f = await api('files', q); if (k !== turn || !f || !f.length) return; const w = hits.findIndex((x) => x.group === 'Web'); hits.splice(w < 0 ? hits.length : w, 0, ...f.slice(0, 4)); list(i);
}
const lance = (i, k) => { const x = hits[k]; shut(i); if (x) api('open-result', x); };
wl.addEventListener('input', (e) => { if ('find' in e.target.dataset) find(e.target); });
wl.addEventListener('keydown', (e) => { const i = e.target; if (!i.dataset || !('find' in i.dataset)) return; const m = { ArrowDown: 1, ArrowUp: -1 }[e.key]; if (m && hits.length) { e.preventDefault(); pick = (pick + m + hits.length) % hits.length; list(i); } if (e.key === 'Enter' && hits.length) { e.preventDefault(); lance(i, pick); } if (e.key === 'Escape') { e.stopPropagation(); shut(i); } });
// Le résultat est choisi à l'appui, avant que la barre ne perde le clavier
wl.addEventListener('mousedown', (e) => { const b = e.target.closest('[data-hit]'); if (b && !e.button) { e.preventDefault(); e.stopImmediatePropagation(); lance(b.closest('.wd').querySelector('[data-find]'), +b.dataset.hit); } }, true);
document.addEventListener('focusout', (e) => { if (e.target.dataset && 'find' in e.target.dataset) setTimeout(() => { if (document.activeElement !== e.target) { e.target.value = ''; shut(); } }, 60); });
ready = true; setInterval(paint, 1000); sync();
api('pret');
