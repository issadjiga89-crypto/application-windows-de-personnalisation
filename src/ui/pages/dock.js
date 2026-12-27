import { $, api, on, start, store } from '../lib/page.js';
import { icon, esc } from '../lib/icons.js';
const dock = $('#dock'), tip = $('#tip'), els = new Map(); let model, G, shown = true, ptr = null, over = false, sizes = new Map(), raf = 0, drag = null, rt, hot = null;
const cfg = () => store.scene.config.dock, vert = () => cfg().position !== 'bottom';
const { boot, glass } = await start({
  scene: (s) => { const k = s.config.dock, b = document.body; b.className = `dock ${k.position} ${shown ? '' : 'away'}`; dock.className = k.icons; const st = document.documentElement.style; st.setProperty('--s', k.size + 'px'); st.setProperty('--gap', k.gap + 'px'); st.setProperty('--sp', k.spacing + 'px'); if (model) render(); kick(); }
});
G = glass; model = boot.model; render();
function list() {
  const k = cfg(), l = []; const pins = model.items.filter((i) => i.pinned), run = model.items.filter((i) => !i.pinned);
  if (k.showApps) { const i = pins[0] && pins[0].glyph === 'folder' ? 1 : 0; pins.splice(i, 0, { key: '@apps', name: 'Applications', glyph: 'apps' }); }
  l.push(...pins); if (run.length) l.push({ key: '@sep1', sep: true }, ...run);
  if (k.showTrash) l.push({ key: '@sep2', sep: true }, { key: '@trash', name: 'Corbeille', glyph: 'trash', full: model.trash && model.trash.count > 0 });
  return l;
}
function render() {
  const items = list(), keep = new Set(items.map((i) => i.key));
  for (const [k, e] of els) if (!keep.has(k)) { e.remove(); els.delete(k); sizes.delete(k); }
  items.forEach((it, n) => {
    let e = els.get(it.key); if (!e) { e = document.createElement('div'); els.set(it.key, e); }
    const sig = JSON.stringify([it.name, it.icon, cfg().icons, it.glyph, it.running, it.active, it.full, (it.windows || []).length]);
    if (e.sig !== sig) {
      const run = e.className.includes('running'); e.sig = sig; e.it = it; e.dataset.key = it.key;
      e.className = it.sep ? 'sep' : `it ${it.glyph ? 'g ' + it.glyph : ''} ${it.running ? 'running' : ''} ${it.active ? 'active' : ''}`;
      if (!it.sep) { const b = e.querySelector('.tile.bounce') && !(it.running && !run); e.innerHTML = `<div class="tile ${b ? 'bounce' : ''}">${it.glyph ? icon(it.glyph, 30) : it.icon ? `<img src="${esc(cfg().icons === 'color' ? it.icon : it.line)}" alt="">` : `<span class="lettre">${esc((it.name || '?')[0].toUpperCase())}</span>`}</div>${it.running ? '<i class="dot"></i>' : ''}`; e.setAttribute('role', 'button'); e.setAttribute('aria-label', it.name); }
    } else e.it = it;
    if (dock.children[n] !== e) dock.insertBefore(e, dock.children[n] || null);
  });
  G && (G.dirty = true); report();
}
/** Emprise du dock au repos, sans l'effet loupe ni le décalage du masquage. */
function zone() { const S = cfg().size, sp = cfg().spacing, n = [...dock.children]; let L = 24 + sp * (n.length - 1); for (const e of n) L += e.it && e.it.sep ? 7 : S; return vert() ? { x: 0, y: (innerHeight - L) / 2, w: S, h: L } : { x: (innerWidth - L) / 2, y: 0, w: L, h: S }; }
function report() { clearTimeout(rt); rt = setTimeout(() => { const o = {}; for (const [k, e] of els) { const r = e.getBoundingClientRect(); o[k] = { x: r.x, y: r.y, w: r.width, h: r.height }; } o['@dock'] = zone(); api('dock-rects', o); }, 120); }
// Loupe : la taille suit la distance au pointeur, avec un ressort amorti
function kick() { if (!raf) raf = requestAnimationFrame(frame); }
function frame() {
  raf = 0; const k = cfg(), S = k.size; let busy = false;
  const c = [...els.values()].filter((e) => !e.it.sep).map((e) => { const r = e.getBoundingClientRect(); return [e, vert() ? r.y + r.height / 2 : r.x + r.width / 2]; });
  for (const [e, m] of c) {
    let want = S; if (ptr && over && k.magnify && !drag) { const d = Math.abs((vert() ? ptr.y : ptr.x) - m) / (S * 2.6); if (d < 1) want = S * (1 + (k.magnification - 1) * (0.5 + 0.5 * Math.cos(d * Math.PI))); }
    const cur = sizes.get(e.it.key) ?? S, nx = cur + (want - cur) * 0.26; if (Math.abs(want - nx) > 0.12) { busy = true; sizes.set(e.it.key, nx); } else sizes.set(e.it.key, want);
    e.style.setProperty('--w', sizes.get(e.it.key).toFixed(2) + 'px');
  }
  if (busy) { G && G.kick(120); kick(); } else report(); placeTip();
}

function placeTip() {
  const k = cfg(); if (!hot || !over || !k.labels || drag || !els.has(hot)) return void tip.classList.remove('on');
  const e = els.get(hot), r = e.getBoundingClientRect(); if (tip.textContent !== e.it.name) tip.textContent = e.it.name; const t = tip.getBoundingClientRect();
  if (k.position === 'bottom') { tip.style.left = Math.max(6, Math.min(innerWidth - t.width - 6, r.x + r.width / 2 - t.width / 2)) + 'px'; tip.style.top = r.y - t.height - 12 + 'px'; }
  else { tip.style.top = r.y + r.height / 2 - t.height / 2 + 'px'; tip.style.left = (k.position === 'left' ? r.right + 18 : r.x - t.width - 18) + 'px'; }
  if (!tip.classList.contains('on')) { tip.classList.add('on'); G.kick(200); }
}
function inside(x, y) { if (!shown) return false; const r = dock.getBoundingClientRect(), m = 4; if (x >= r.x - m && x <= r.right + m && y >= r.y - m && y <= r.bottom + cfg().gap + m) return true; return [...els.values()].some((e) => { const q = e.getBoundingClientRect(); return !e.it.sep && x >= q.x && x <= q.right && y >= q.y && y <= q.bottom; }); }
function setOver(v) { if (v === over) return; over = v; api('dock-mouse', v); G.kick(500); kick(); if (!v) { hot = null; placeTip(); } }
addEventListener('mousemove', (e) => {
  ptr = { x: e.clientX, y: e.clientY }; setOver(!!drag || inside(ptr.x, ptr.y)); if (!over) return;
  const it = e.target.closest && e.target.closest('.it'); if (it && it.dataset.key !== hot) hot = it.dataset.key; kick(); if (drag) moveDrag(e);
});
document.addEventListener('mouseleave', () => { if (!drag) { ptr = null; setOver(false); } });
// Clic, glisser pour réordonner, glisser dehors pour retirer
dock.addEventListener('mousedown', (e) => { const t = e.target.closest('.it'); if (!t || e.button) return; drag = null; t.down = { x: e.clientX, y: e.clientY }; dock.down = t; });
addEventListener('mousemove', (e) => { const t = dock.down; if (t && !drag && t.it.pinned && Math.hypot(e.clientX - t.down.x, e.clientY - t.down.y) > 9) { drag = { t, g: t.cloneNode(true) }; drag.g.id = 'ghost'; drag.g.style.animation = 'none'; dock.parentNode.append(drag.g); drag.g.className += ' ' + cfg().icons; t.classList.add('drag'); moveDrag(e); } });
function moveDrag(e) {
  const S = cfg().size; drag.g.style.left = e.clientX - S / 2 + 'px'; drag.g.style.top = e.clientY - S / 2 + 'px';
  const r = dock.getBoundingClientRect(); drag.out = vert() ? e.clientX < r.x - S || e.clientX > r.right + S : e.clientY < r.y - S * 0.9; drag.g.style.opacity = drag.out ? 0.45 : 1; if (drag.out) return;
  const o = [...dock.children].find((c) => { if (c === drag.t || !c.it || !c.it.pinned) return false; const q = c.getBoundingClientRect(); return vert() ? e.clientY > q.y && e.clientY < q.bottom : e.clientX > q.x && e.clientX < q.right; });
  if (o) { const a = [...dock.children]; dock.insertBefore(drag.t, a.indexOf(o) > a.indexOf(drag.t) ? o.nextSibling : o); }
}
addEventListener('mouseup', (e) => {
  const t = dock.down; dock.down = null; if (!t) return;
  if (drag) { const d = drag; drag = null; d.g.remove(); t.classList.remove('drag'); if (d.out) api('pin', { key: t.it.key, on: false }); else api('dock-order', [...dock.children].filter((c) => c.it && c.it.pinned).map((c) => c.it.key)); setOver(inside(e.clientX, e.clientY)); return; }
  if (e.button || !t.contains(e.target)) return; const it = t.it;
  if (it.key === '@apps') return api('act', { id: 'launchpad' }); if (it.key === '@trash') return api('act', { id: 'trash-open' });
  if (!it.running) { const q = t.querySelector('.tile'); q.classList.remove('bounce'); void q.offsetWidth; q.classList.add('bounce'); G.kick(2000); setTimeout(() => q.classList.remove('bounce'), 1900); }
  api('dock-click', { key: it.key, mod: { newWindow: e.shiftKey || e.ctrlKey } });
});
addEventListener('auxclick', (e) => { const t = e.target.closest('.it'); if (t && e.button === 1 && t.it.windows) api('dock-click', { key: t.it.key, mod: { newWindow: true } }); });
addEventListener('contextmenu', (e) => {
  e.preventDefault(); const t = e.target.closest('.it'), A = (id, arg) => ({ act: [id, arg] }); let m;
  if (!t || t.it.key === '@apps') m = [{ t: 'Réglages du dock…', ...A('settings', 'dock') }, { t: 'Fond d’écran suivant', ...A('wallpaper-next') }, { t: 'Masquer le dock', ...A('toggle-dock') }];
  else if (t.it.key === '@trash') m = [{ t: 'Ouvrir la corbeille', ...A('trash-open') }, { t: 'Vider la corbeille…', ...A('trash-empty') }];
  else { const i = t.it, C = (n, a) => ({ call: [n, a] }); m = [...i.windows.map((w) => ({ t: w.title, check: i.active && i.windows.length === 1, ...A('win-activate', w.hwnd) })), ...(i.windows.length ? [0] : []), { t: i.windows.length ? 'Nouvelle fenêtre' : 'Ouvrir', ...C('item-windows', { key: i.key, op: 'new' }) }, { t: i.pinned ? 'Retirer du dock' : 'Garder dans le dock', ...C('pin', { key: i.key, on: !i.pinned }) }, ...(i.windows.length ? [0, { t: 'Tout réduire', ...C('item-windows', { key: i.key, op: 'min' }) }, { t: i.windows.length > 1 ? 'Fermer les fenêtres' : 'Fermer', ...C('item-windows', { key: i.key, op: 'close' }) }] : [])]; }
  const r = (t || dock).getBoundingClientRect(), p = cfg().position;
  api('menu', p === 'bottom' ? { items: m, x: r.x + r.width / 2, y: dock.getBoundingClientRect().y - 10, up: true, side: 'center' } : { items: m, x: p === 'left' ? r.right + 16 : r.x - 16, y: r.y, side: p === 'left' ? 'start' : 'end' });
});
on('dock', (m) => { model = m; if (!drag) render(); });
on('shown', async ({ v, shot }) => {
  shown = v; if (!v) setOver(false); if (v && shot) document.documentElement.classList.remove('verre'); // fond opaque jusqu'à la première image du verre
  if (v) await G.setShot(shot); if (shown !== v) return;
  document.body.classList.toggle('away', !v); G.settle(); setTimeout(() => { if (!shown) G.setShot(null); report(); }, 480);
});
kick();
