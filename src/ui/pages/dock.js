import { $, api, on, start, store } from '../lib/page.js';
import { icon, art, LOGO, esc } from '../lib/icons.js';
import { C, setModel, appName, MENUS, shownMenus } from '../lib/menus.js';
import { net, btOn, volIcon, batHtml, battery } from '../lib/status.js';
const wrap = $('#wrap'), dock = $('#dock'), start0 = $('#start'), folders = $('#folders'), stat = $('#stat'), clockEl = $('#clock'), appm = $('#appm'), tip = $('#tip'), els = new Map(); let model, G, shown = true, ptr = null, over = false, sizes = new Map(), raf = 0, drag = null, rt, hot = null, status = {}, bat = null, S0 = 0, rest = null;
const dims = () => store.scene.dims || { layout: 'classic', s: cfg().size, t: cfg().size + 22, gap: cfg().gap }, lay = () => dims().layout;
const cfg = () => store.scene.config.dock, vert = () => cfg().position !== 'bottom';
const merged = () => store.scene.barMode === 'dock'; let openV = null;
const { boot, glass } = await start({
  scene: (s) => { const k = s.config.dock, b = document.body; b.className = `dock ${k.position} l-${lay()} ${k.icons} ${shown ? '' : 'away'}`; const st = document.documentElement.style; st.setProperty('--gap', dims().gap + 'px'); st.setProperty('--sp', k.spacing + 'px'); if (model && G) { surfaces(); info(); render(); } kick(); }
});
G = glass; model = boot.model; setModel(model); C.fg = boot.fg; status = boot.status || {}; surfaces(); info(); render();
function list() {
  const k = cfg(), l = [], isl = lay() === 'islands', full = lay() === 'full', fo = []; const pins = model.items.filter((i) => i.pinned), run = model.items.filter((i) => !i.pinned);
  const APPS = { key: '@apps', name: 'Applications', glyph: 'apps' }, TRASH = { key: '@trash', name: 'Corbeille', glyph: 'trash', full: model.trash && model.trash.count > 0 };
  if (k.showApps && !full) { const i = pins[0] && pins[0].glyph === 'folder' ? 1 : 0; pins.splice(i, 0, APPS); }
  l.push(...pins); if (run.length) l.push({ key: '@sep1', sep: true }, ...run);
  if (isl && k.showFolders) fo.push(...[['downloads', 'Téléchargements', model.fresh], ['documents', 'Documents'], ['pictures', 'Images']].map(([f, name, n]) => ({ key: '@f-' + f, name, glyph: 'f-' + f, badge: n || 0 })));
  if (k.showTrash) isl ? fo.push(TRASH) : l.push({ key: '@sep2', sep: true }, TRASH);
  return [[start0, full && k.showApps ? [APPS] : []], [dock, l], [folders, fo]];
}
function render() {
  const groups = list(), items = groups.flatMap((g) => g[1]), keep = new Set(items.map((i) => i.key));
  for (const [k, e] of els) if (!keep.has(k)) { e.remove(); els.delete(k); sizes.delete(k); }
  size(items); for (const [box, its] of groups) { box.hidden = !its.length; its.forEach((it, n) => {
    let e = els.get(it.key); if (!e) { e = document.createElement('div'); els.set(it.key, e); }
    const sig = JSON.stringify([it.name, it.icon, it.art, cfg().icons, it.glyph, it.badge, it.running, it.active, it.full, (it.windows || []).length]);
    if (e.sig !== sig) {
      const run = e.className.includes('running'); e.sig = sig; e.it = it; e.dataset.key = it.key;
      e.className = it.sep ? 'sep' : `it ${it.glyph ? 'g ' + it.glyph : ''} ${it.running ? 'running' : ''} ${it.active ? 'active' : ''}`;
      if (!it.sep) { const b = e.querySelector('.tile.bounce') && !(it.running && !run); e.innerHTML = `<div class="tile ${b ? 'bounce' : ''}">${it.glyph ? (cfg().icons === 'mono' && !/^f-/.test(it.glyph) ? icon(it.glyph, 30) : art(it.glyph)) : it.icon ? `<img src="${esc({ color: it.icon, mono: it.line }[cfg().icons] || it.art || it.icon)}" alt="">` : `<span class="lettre">${esc((it.name || '?')[0].toUpperCase())}</span>`}</div>${it.running ? '<i class="dot"></i>' : ''}${it.badge ? `<span class="badge">${it.badge > 99 ? '99+' : it.badge}</span>` : ''}`; e.setAttribute('role', 'button'); e.setAttribute('aria-label', it.name); }
    } else e.it = it;
    if (box.children[n] !== e) box.insertBefore(e, box.children[n] || null);
  }); }
  G && (G.dirty = true); report();
}
/** Emprise du dock au repos, sans l'effet loupe ni le décalage du masquage. */
function zone() { if (!over || !rest) rest = { w: wrap.offsetWidth, h: wrap.offsetHeight }; const { w, h } = rest; return vert() ? { x: 0, y: (innerHeight - h) / 2, w, h } : { x: (innerWidth - w) / 2, y: 0, w, h }; }
/** Taille des icônes : celle des réglages, ou moins si tout ne tient pas dans l'écran. */
function size(items) {
  const n = items.filter((i) => !i.sep).length, sp = cfg().spacing, fixed = (vert() ? 0 : stat.offsetWidth + clockEl.offsetWidth + appm.offsetWidth) + 130 + items.filter((i) => i.sep).length * (7 + sp), room = (vert() ? innerHeight : innerWidth) - fixed;
  const s = Math.max(22, Math.min(dims().s, Math.floor(room / Math.max(1, n) - sp))); if (s === S0) return; S0 = s; document.documentElement.style.setProperty('--s', S0 + 'px');
  // Hors survol, la nouvelle taille s'applique d'un coup : l'effet loupe ne sert qu'à la souris
  if (!over) { sizes.clear(); for (const e of els.values()) e.style.setProperty('--w', S0 + 'px'); }
}
/** Une plaque de verre par bloc, ou une seule sur toute la largeur. */
function surfaces() {
  const l = lay(), full = l === 'full', extra = (l === 'islands' || full) && !vert();
  if (full) wrap.dataset.glass = 'bar'; else delete wrap.dataset.glass;
  for (const b of wrap.children) if (full) delete b.dataset.glass; else b.dataset.glass = 'panel';
  stat.hidden = clockEl.hidden = !extra; appm.hidden = !merged();
}
function info() {
  if (!appm.hidden) { const a = `<button data-mm="logo" aria-label="Menu Nacre">${LOGO(18)}</button><button data-mm="app" title="Menus de l’application"><span>${esc(appName())}</span>${icon('chevronu', 13, 2.2)}</button>`; if (appm.h !== a) { appm.h = a; appm.innerHTML = a; G && (G.dirty = true); } }
  if (stat.hidden) return; const n = net(status);
  const h = `${merged() ? (status.tray || []).map((t, i) => `<button class="tr" data-tr="${i}" title="${esc(t.tip)}">${t.img ? `<img src="${esc(t.img)}" alt="">` : `<b>${esc(t.name[0])}</b>`}</button>`).join('') + `<button data-o="tray" title="Icônes cachées">${icon('chevronu', 15, 2)}</button>` : ''}<button data-o="network" title="${esc(n.t)}">${icon(n.i, 17)}</button>${btOn(status) ? `<button data-o="bluetooth" title="Bluetooth activé">${icon('bluetooth', 16)}</button>` : ''}<button data-o="sound" title="Son">${icon(volIcon(status), 17)}</button>${bat ? `<button data-o="battery" title="Batterie : ${Math.round(bat.level * 100)} %">${batHtml(bat)}</button>` : ''}<button data-o="control" title="Centre de contrôle">${icon('control', 17)}</button>${merged() ? `<button data-o="notifs" title="Notifications" class="bell">${icon('bell', 17)}${status.notes ? `<em>${status.notes > 9 ? '9+' : status.notes}</em>` : ''}</button>` : ''}`;
  if (stat.h !== h) { stat.h = h; stat.innerHTML = h; G && (G.dirty = true); }
  const d = new Date(), k = store.scene.config.bar, c = `<b>${d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit', hour12: !k.h24 })}</b><small>${d.toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short' })}</small>`; if (clockEl.h !== c) { clockEl.h = c; clockEl.innerHTML = c; }
}
function report() { clearTimeout(rt); rt = setTimeout(() => { const o = {}; for (const [k, e] of els) { const r = e.getBoundingClientRect(); o[k] = { x: r.x, y: r.y, w: r.width, h: r.height }; } o['@dock'] = zone(); api('dock-rects', o); }, 120); }
// Loupe : la taille suit la distance au pointeur, avec un ressort amorti
function kick() { if (!raf) raf = requestAnimationFrame(frame); }
function frame() {
  raf = 0; const k = cfg(), S = S0; let busy = false;
  const c = [...els.values()].filter((e) => !e.it.sep).map((e) => { const r = e.getBoundingClientRect(); return [e, vert() ? r.y + r.height / 2 : r.x + r.width / 2]; });
  for (const [e, m] of c) {
    let want = S; if (ptr && over && k.magnify && !drag) { const d = Math.abs((vert() ? ptr.y : ptr.x) - m) / (S * 2.6); if (d < 1) want = S * (1 + (k.magnification - 1) * (0.5 + 0.5 * Math.cos(d * Math.PI))); }
    const cur = sizes.get(e.it.key) ?? S, nx = cur + (want - cur) * 0.26; if (Math.abs(want - nx) > 0.12) { busy = true; sizes.set(e.it.key, nx); } else sizes.set(e.it.key, want);
    e.style.setProperty('--w', sizes.get(e.it.key).toFixed(2) + 'px');
  }
  if (busy) { G && G.kick(120); kick(); } else report(); placeTip();
}

// Aperçu des fenêtres : après un court arrêt sur l'icône, ou tout de suite si un aperçu est déjà ouvert
let vu = null, vuT = 0, vise = null;
function apercu() { const it = over && !drag && hot && els.has(hot) ? els.get(hot).it : null, k = it && it.windows && it.windows.length && cfg().preview ? hot : null; if (k === vise) return; vise = k; clearTimeout(vuT); if (k && k !== vu) vuT = setTimeout(() => { if (vise === k && !dock.down) api('apercu', k); }, vu ? 90 : 380); }
// Refermé alors que la souris est encore sur l'icône : il ne se rouvre pas tant qu'elle n'en est pas sortie
on('apercu', (k) => { vu = k; clearTimeout(vuT); if (!k) vise = over ? hot : null; placeTip(); });
function placeTip() {
  apercu(); const k = cfg(); if (!hot || !over || vu || !k.labels || drag || !els.has(hot)) return void tip.classList.remove('on');
  const e = els.get(hot), r = e.getBoundingClientRect(); if (tip.textContent !== e.it.name) tip.textContent = e.it.name; const t = tip.getBoundingClientRect();
  if (k.position === 'bottom') { tip.style.left = Math.max(6, Math.min(innerWidth - t.width - 6, r.x + r.width / 2 - t.width / 2)) + 'px'; tip.style.top = r.y - t.height - 12 + 'px'; }
  else { tip.style.top = r.y + r.height / 2 - t.height / 2 + 'px'; tip.style.left = (k.position === 'left' ? r.right + 18 : r.x - t.width - 18) + 'px'; }
  if (!tip.classList.contains('on')) { tip.classList.add('on'); G.kick(200); }
}
function inside(x, y) { if (!shown) return false; const m = 4; for (const b of lay() === 'full' ? [wrap] : wrap.children) { if (b.hidden) continue; const r = b.getBoundingClientRect(); if (x >= r.x - m && x <= r.right + m && y >= r.y - m && y <= r.bottom + dims().gap + m) return true; } return [...els.values()].some((e) => { const q = e.getBoundingClientRect(); return !e.it.sep && x >= q.x && x <= q.right && y >= q.y && y <= q.bottom; }); }
function setOver(v) { if (v === over) return; over = v; api('dock-mouse', v); G.kick(500); kick(); if (!v) { hot = null; placeTip(); } }
addEventListener('mousemove', (e) => {
  ptr = { x: e.clientX, y: e.clientY }; setOver(!!drag || inside(ptr.x, ptr.y)); if (!over) return;
  const it = e.target.closest && e.target.closest('.it'); if (it && it.dataset.key !== hot) hot = it.dataset.key; kick(); if (drag) moveDrag(e);
});
document.addEventListener('mouseleave', () => { if (!drag) { ptr = null; setOver(false); } });
// Clic, glisser pour réordonner, glisser dehors pour retirer
wrap.addEventListener('mousedown', (e) => { const t = e.target.closest('.it'); if (!t || e.button) return; drag = null; t.down = { x: e.clientX, y: e.clientY }; dock.down = t; });
addEventListener('mousemove', (e) => { const t = dock.down; if (t && !drag && t.it.pinned && Math.hypot(e.clientX - t.down.x, e.clientY - t.down.y) > 9) { drag = { t, g: t.cloneNode(true) }; drag.g.id = 'ghost'; drag.g.style.animation = 'none'; dock.parentNode.append(drag.g); t.classList.add('drag'); moveDrag(e); } });
function moveDrag(e) {
  const S = S0; drag.g.style.left = e.clientX - S / 2 + 'px'; drag.g.style.top = e.clientY - S / 2 + 'px';
  const r = dock.getBoundingClientRect(); drag.out = vert() ? e.clientX < r.x - S || e.clientX > r.right + S : e.clientY < r.y - S * 0.9; drag.g.style.opacity = drag.out ? 0.45 : 1; if (drag.out) return;
  const o = [...dock.children].find((c) => { if (c === drag.t || !c.it || !c.it.pinned) return false; const q = c.getBoundingClientRect(); return vert() ? e.clientY > q.y && e.clientY < q.bottom : e.clientX > q.x && e.clientX < q.right; });
  if (o) { const a = [...dock.children]; dock.insertBefore(drag.t, a.indexOf(o) > a.indexOf(drag.t) ? o.nextSibling : o); }
}
addEventListener('mouseup', (e) => {
  const t = dock.down; dock.down = null; if (!t) return;
  if (drag) { const d = drag; drag = null; d.g.remove(); t.classList.remove('drag'); if (d.out) api('pin', { key: t.it.key, on: false }); else api('dock-order', [...dock.children].filter((c) => c.it && c.it.pinned).map((c) => c.it.key)); setOver(inside(e.clientX, e.clientY)); return; }
  if (e.button || !t.contains(e.target)) return; const it = t.it;
  if (it.key.startsWith('@f-')) return api('folder', it.key.slice(3)); if (it.key === '@apps') return api('act', { id: 'start' }); if (it.key === '@trash') return api('act', { id: 'trash-open' });
  if (!it.running) { const q = t.querySelector('.tile'); q.classList.remove('bounce'); void q.offsetWidth; q.classList.add('bounce'); G.kick(2000); setTimeout(() => q.classList.remove('bounce'), 1900); }
  api('dock-click', { key: it.key, mod: { newWindow: e.shiftKey || e.ctrlKey } });
});
addEventListener('auxclick', (e) => { const t = e.target.closest('.it'); if (t && e.button === 1 && t.it.windows) api('dock-click', { key: t.it.key, mod: { newWindow: true } }); });
addEventListener('contextmenu', (e) => {
  e.preventDefault(); { const x = e.target.closest('[data-tr]'); if (x) { const y = status.tray[+x.dataset.tr]; return api('tray-click', { hwnd: y.hwnd, uid: y.uid, how: 'right' }); } } const Y = wrap.getBoundingClientRect().y - 10;
  if (cfg().position === 'bottom') { const a = e.target.closest('.it'), lg = e.target.closest('[data-mm=logo]'); if (lg || (a && a.it.key === '@apps')) { const q = (lg || a).getBoundingClientRect(); return api('ctx', { kind: 'winx', x: q.x + q.width / 2, y: Y, up: true, side: q.x < 120 ? 'start' : 'center' }); } if (!a) return api('ctx', { kind: 'taskbar', x: e.clientX, y: Y, up: true, side: 'center' }); }
  const t = e.target.closest('.it'), A = (id, arg) => ({ act: [id, arg] }); let m;
  if (!t || t.it.key === '@apps') m = [{ t: 'Réglages du dock…', ...A('settings', 'dock') }, { t: 'Fond d’écran suivant', ...A('wallpaper-next') }, { t: 'Masquer le dock', ...A('toggle-dock') }];
  else if (t.it.key.startsWith('@f-')) m = [{ t: 'Ouvrir', call: ['folder', t.it.key.slice(3)] }, { t: 'Réglages du dock…', ...A('settings', 'dock') }];
  else if (t.it.key === '@trash') m = [{ t: 'Ouvrir la corbeille', ...A('trash-open') }, { t: 'Vider la corbeille…', ...A('trash-empty') }];
  else { const i = t.it, C = (n, a) => ({ call: [n, a] }); m = [...i.windows.map((w) => ({ t: w.title, check: i.active && i.windows.length === 1, ...A('win-activate', w.hwnd) })), ...(i.windows.length ? [0] : []), { t: i.windows.length ? 'Nouvelle fenêtre' : 'Ouvrir', ...C('item-windows', { key: i.key, op: 'new' }) }, { t: i.pinned ? 'Retirer du dock' : 'Garder dans le dock', ...C('pin', { key: i.key, on: !i.pinned }) }, ...(i.windows.length ? [0, { t: 'Tout réduire', ...C('item-windows', { key: i.key, op: 'min' }) }, { t: i.windows.length > 1 ? 'Fermer les fenêtres' : 'Fermer', ...C('item-windows', { key: i.key, op: 'close' }) }] : [])]; }
  const r = (t || dock).getBoundingClientRect(), p = cfg().position;
  api('menu', p === 'bottom' ? { items: m, x: r.x + r.width / 2, y: wrap.getBoundingClientRect().y - 10, up: true, side: 'center' } : { items: m, x: p === 'left' ? r.right + 16 : r.x - 16, y: r.y, side: p === 'left' ? 'start' : 'end' });
});
for (const b of [stat, clockEl]) b.addEventListener('mousedown', (e) => { const t = b === clockEl ? clockEl : e.target.closest('button'); if (!t || e.button) return; if (t.dataset.tr) { const y = status.tray[+t.dataset.tr]; return api('tray-click', { hwnd: y.hwnd, uid: y.uid, how: 'left' }); } if (t.dataset.o === 'notifs') return api('act', { id: 'notifications' }); const r = t.getBoundingClientRect(); api('popover', { view: b === clockEl ? 'calendar' : t.dataset.o, data: { x: r.left + r.width / 2 } }); });
// Avec un fond fixe, rien d'autre ne redessine le verre : on suit chaque changement de taille des blocs
{ const ro = new ResizeObserver(() => { G.settle(); }); for (const b of [wrap, ...wrap.children]) ro.observe(b); }
appm.addEventListener('mousedown', (e) => {
  const t = e.target.closest('button'); if (!t || e.button) return; if (openV === 'menu') return api('close'); const r = t.getBoundingClientRect(), items = t.dataset.mm === 'logo' ? MENUS.logo() : [...shownMenus().map((m) => ({ t: m, sub: MENUS[m]() })), ...(C.fg && C.fg.app ? [0, ...MENUS.app()] : [])];
  api('menu', { items, x: r.x, y: wrap.getBoundingClientRect().y - 10, up: true, side: 'start' });
});
on('fg', (f) => { C.fg = f; info(); }); on('overlay', (v) => { openV = v; document.querySelectorAll('#stat [data-o]').forEach((b) => b.classList.toggle('on', b.dataset.o === v)); });
on('status', (s) => { status = s; info(); render(); }); battery((b) => { bat = b; info(); render(); }); setInterval(info, 1000);
on('dock', (m) => { model = m; setModel(m); info(); if (!drag) render(); });
on('back', (shot) => { if (shown) G.setShot(shot); });
on('shown', async ({ v, shot }) => {
  shown = v; if (v) G.repos = false; else setOver(false); if (v && shot) document.documentElement.classList.remove('verre'); // fond opaque jusqu'à la première image du verre
  if (v) await G.setShot(shot); if (shown !== v) return;
  document.body.classList.toggle('away', !v); G.settle(); setTimeout(() => { if (!shown) { G.setShot(null); G.repos = true; } report(); }, 480);
});
kick();
api('pret');
