import { $, api, on, start, store } from '../lib/page.js';
import { icon, art, LOGO, esc, corbeille, plein } from '../lib/icons.js';
import { C, setModel, appName, MENUS, shownMenus } from '../lib/menus.js';
import { net, btOn, volIcon, batHtml, battery } from '../lib/status.js';
const wrap = $('#wrap'), dock = $('#dock'), start0 = $('#start'), folders = $('#folders'), stat = $('#stat'), clockEl = $('#clock'), appm = $('#appm'), tip = $('#tip'), els = new Map(); let model, G, shown = true, ptr = null, over = false, sizes = new Map(), raf = 0, drag = null, rt, hot = null, status = {}, bat = null, S0 = 0, rest = null;
// Tout ce dont le premier dessin a besoin est défini avant lui
/** Ordre choisi pour les applications ouvertes qui ne sont pas gardées dans le dock, le temps de la séance. */
const taille = (o) => (o >= 1e9 ? (o / 1e9).toFixed(1).replace('.', ',') + ' Go' : o >= 1e6 ? Math.round(o / 1e6) + ' Mo' : Math.max(1, Math.round(o / 1e3)) + ' Ko');
let suite = []; const rang = (i) => { const n = suite.indexOf(i.key); return n < 0 ? 999 : n; };
const dims = () => store.scene.dims || { layout: 'classic', s: cfg().size, t: cfg().size + 22, gap: cfg().gap }, lay = () => dims().layout;
const cfg = () => store.scene.config.dock, vert = () => cfg().position !== 'bottom';
const merged = () => store.scene.barMode === 'dock'; let openV = null;
const { boot, glass } = await start({
  scene: (s) => { const k = s.config.dock, b = document.body; b.className = `dock ${k.position} l-${lay()} ${k.icons} ${shown ? '' : 'away'}`; const st = document.documentElement.style; st.setProperty('--gap', dims().gap + 'px'); st.setProperty('--sp', k.spacing + 'px'); if (model && G) { surfaces(); info(); render(); } kick(); }
});
G = glass; model = boot.model; setModel(model); C.fg = boot.fg; status = boot.status || {}; surfaces(); info(); render();
function list() {
  const k = cfg(), l = [], isl = lay() === 'islands', full = lay() === 'full', fo = []; const pins = model.items.filter((i) => i.pinned), run = model.items.filter((i) => !i.pinned).sort((a, b) => rang(a) - rang(b));
  const APPS = { key: '@apps', name: 'Applications', glyph: 'apps' }, TRASH = { key: '@trash', name: 'Corbeille', glyph: 'trash', full: model.trash ? plein(model.trash.count, model.trash.size) : 0 };
  if (k.showApps && !full) { const i = k.appsAt >= 0 ? k.appsAt : pins[0] && pins[0].glyph === 'folder' ? 1 : 0; pins.splice(i, 0, APPS); }
  l.push(...pins); if (run.length) l.push({ key: '@sep1', sep: true }, ...run);
  if (isl && k.showFolders) fo.push(...[['downloads', 'Téléchargements', model.fresh], ['documents', 'Documents'], ['pictures', 'Images']].map(([f, name, n]) => ({ key: '@f-' + f, name, glyph: 'f-' + f, badge: n || 0 })));
  if (k.showTrash) isl ? fo.push(TRASH) : l.push({ key: '@sep2', sep: true }, TRASH);
  return [[start0, full && k.showApps ? [APPS] : []], [dock, l], [folders, fo]];
}
function render() {
  if (drag) return; // jamais pendant qu'on tient une icône : elle reviendrait à sa place
  const groups = list(), items = groups.flatMap((g) => g[1]), keep = new Set(items.map((i) => i.key));
  for (const [k, e] of els) if (!keep.has(k)) { e.remove(); els.delete(k); sizes.delete(k); }
  size(items); for (const [box, its] of groups) { box.hidden = !its.length; its.forEach((it, n) => {
    let e = els.get(it.key); if (!e) { e = document.createElement('div'); els.set(it.key, e); }
    const sig = JSON.stringify([it.name, it.icon, it.art, cfg().icons, it.glyph, it.badge, it.running, it.active, it.full, (it.windows || []).length]);
    if (e.sig !== sig) {
      const run = e.className.includes('running'), av = e.it && e.it.key === '@trash' ? e.it.full : it.full; e.sig = sig; e.it = it; e.dataset.key = it.key;
      e.className = it.sep ? 'sep' : `it ${it.glyph ? 'g ' + it.glyph : ''} ${it.running ? 'running' : ''} ${it.active ? 'active' : ''}`;
      if (!it.sep) { const b = e.querySelector('.tile.bounce') && !(it.running && !run); e.innerHTML = `<div class="tile ${b ? 'bounce' : ''}">${it.glyph ? (cfg().icons === 'mono' && !/^f-/.test(it.glyph) ? icon(it.glyph, 30) : it.key === '@trash' ? corbeille(it.full, av) : art(it.glyph)) : it.icon ? `<img src="${esc({ color: it.icon, mono: it.line }[cfg().icons] || it.art || it.icon)}" alt="">` : `<span class="lettre">${esc((it.name || '?')[0].toUpperCase())}</span>`}</div>${it.running ? '<i class="dot"></i>' : ''}${it.badge ? `<span class="badge">${it.badge > 99 ? '99+' : it.badge}</span>` : ''}`; e.setAttribute('role', 'button'); e.setAttribute('aria-label', it.name); }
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
function report() { clearTimeout(rt); rt = setTimeout(() => { const o = {}; for (const [k, e] of els) { const r = e.getBoundingClientRect(); o[k] = { x: r.x, y: r.y, w: r.width, h: r.height }; } o['@dock'] = zone(); (lay() === 'full' ? [wrap] : [...wrap.children]).forEach((b, n) => { if (b.hidden) return; const q = b.getBoundingClientRect(); o['@bloc' + n] = { x: q.x, y: shown ? q.y : 1e5, w: q.width, h: q.height + (vert() ? 0 : dims().gap) }; }); api('dock-rects', o); }, 120); }
// Loupe : la taille suit la distance au pointeur, avec un ressort amorti
function kick() { if (!raf) raf = requestAnimationFrame(frame); }
function frame() {
  raf = 0; const k = cfg(), S = S0; let busy = false;
  const c = [...els.values()].filter((e) => !e.it.sep).map((e) => { const r = e.getBoundingClientRect(); return [e, vert() ? r.y + r.height / 2 : r.x + r.width / 2]; });
  for (const [e, m] of c) {
    let want = S; if (ptr && over && k.magnify && !drag) { const d = Math.abs((vert() ? ptr.y : ptr.x) - m) / (S * 2.6); if (d < 1) want = S * (1 + (k.magnification - 1) * (0.5 + 0.5 * Math.cos(d * Math.PI))); }
    const cur = sizes.get(e.it.key) ?? S, nx = cur + (want - cur) * 0.26; if (Math.abs(want - nx) > 0.12) { busy = true; sizes.set(e.it.key, nx); } else sizes.set(e.it.key, want);
    e.style.setProperty('--w', sizes.get(e.it.key).toFixed(2) + 'px'); e.style.setProperty('--pl', Math.max(0, 1 - Math.max(0, sizes.get(e.it.key) / S - 1.04) * 5).toFixed(2));
  }
  placeTip(); if (busy) { G && G.kick(160); kick(); } else report();
}

// Aperçu des fenêtres : après un court arrêt sur l'icône, ou tout de suite si un aperçu est déjà ouvert
let vu = null, vuT = 0, vise = null;
function apercu() { const it = over && !drag && hot && els.has(hot) ? els.get(hot).it : null, k = it && it.windows && it.windows.length && cfg().preview ? hot : null; if (k === vise) return; vise = k; clearTimeout(vuT); if (k && k !== vu) vuT = setTimeout(() => { if (vise === k && !dock.down) api('apercu', k); }, vu ? 90 : 380); }
// Refermé alors que la souris est encore sur l'icône : il ne se rouvre pas tant qu'elle n'en est pas sortie
on('apercu', (k) => { vu = k; clearTimeout(vuT); if (!k) vise = over ? hot : null; placeTip(); });
function placeTip() {
  apercu(); const k = cfg(); if (!hot || !over || vu || !k.labels || drag || !els.has(hot)) return void tip.classList.remove('on');
  const e = els.get(hot), r = e.getBoundingClientRect(); if (tip.textContent !== e.it.name) tip.textContent = e.it.name; const t = tip.getBoundingClientRect();
  const was = tip.style.cssText;
  if (k.position === 'bottom') { tip.style.left = Math.max(6, Math.min(innerWidth - t.width - 6, r.x + r.width / 2 - t.width / 2)) + 'px'; tip.style.top = r.y - t.height - 12 + 'px'; }
  else { tip.style.top = r.y + r.height / 2 - t.height / 2 + 'px'; tip.style.left = (k.position === 'left' ? r.right + 18 : r.x - t.width - 18) + 'px'; }
  if (!tip.classList.contains('on')) { tip.classList.add('on'); G.kick(260); } else if (tip.style.cssText !== was) G.kick(160);
}
function inside(x, y) { if (!shown) return false; const m = 4; for (const b of lay() === 'full' ? [wrap] : wrap.children) { if (b.hidden) continue; const r = b.getBoundingClientRect(); if (x >= r.x - m && x <= r.right + m && y >= r.y - m && y <= r.bottom + dims().gap + m) return true; } return [...els.values()].some((e) => { const q = e.getBoundingClientRect(); return !e.it.sep && x >= q.x && x <= q.right && y >= q.y && y <= q.bottom; }); }
function setOver(v) { if (v === over) return; over = v; api('dock-mouse', v); G.kick(500); kick(); if (!v) { hot = null; placeTip(); } }
addEventListener('mousemove', (e) => {
  ptr = { x: e.clientX, y: e.clientY }; setOver(!!drag || inside(ptr.x, ptr.y)); if (!over) return;
  const it = e.target.closest && e.target.closest('.it'); if (it && it.dataset.key !== hot) hot = it.dataset.key; kick(); if (drag) moveDrag(e);
});
document.addEventListener('mouseleave', () => { if (!drag) { ptr = null; setOver(false); } });
// Clic, glisser pour ranger dans l'ordre voulu, glisser dehors pour retirer
let sans = 0; const mobile = (it) => it && !it.sep && (it.key[0] !== '@' || it.key === '@apps');
wrap.addEventListener('mousedown', (e) => { const t = e.target.closest('.it'); if (!t || e.button) return; drag = null; t.down = { x: e.clientX, y: e.clientY }; dock.down = t; });
addEventListener('mousemove', (e) => {
  const t = dock.down; if (!t) return; if (e.isTrusted && !(e.buttons & 1)) { if (++sans < 4) return; sans = 0; return lache(e); } sans = 0; // relâché hors de l'écran : confirmé par plusieurs mouvements, un seul peut être une erreur
  if (drag || !mobile(t.it) || t.parentNode !== dock || Math.hypot(e.clientX - t.down.x, e.clientY - t.down.y) <= 6) return;
  if (vu) api('apercu-do', { op: 'off' });
  drag = { t, g: t.cloneNode(true), from: [...dock.children] }; drag.g.id = 'ghost'; drag.g.removeAttribute('data-key'); drag.g.style.setProperty('--w', S0 * 1.14 + 'px'); drag.g.style.setProperty('--pl', 0); document.body.append(drag.g); api('dock-tient', true); t.classList.add('drag'); document.body.classList.add('tient'); moveDrag(e);
});
/** Fin de la partie gardée : le premier trait, ou la corbeille. */
const fin = () => { const l = [...dock.children].filter((c) => c !== drag.t), n = l.findIndex((c) => c.it.sep || c.it.key === '@trash'); return n < 0 ? l.length : n; };
function moveDrag(e) {
  const S = S0, v = vert(), p = v ? e.clientY : e.clientX, g = S * 1.14, t = drag.t; drag.g.style.left = e.clientX - g / 2 + 'px'; drag.g.style.top = e.clientY - g / 2 + 'px';
  const r = dock.getBoundingClientRect(); drag.out = !!t.it.pinned && (v ? e.clientX < r.x - S || e.clientX > r.right + S : e.clientY < r.y - S * 0.9); drag.g.classList.toggle('out', drag.out); if (drag.out) return;
  // Places au repos : celles de la mise en page, sans le glissement en cours, et comme si l'icône tenue n'y était pas
  const l = [...dock.children], o = v ? 'offsetTop' : 'offsetLeft', d = v ? 'offsetHeight' : 'offsetWidth', base = (v ? r.y : r.x) - (t.offsetParent === dock ? 0 : dock[o]), at = l.indexOf(t), pas = t[d] + cfg().spacing;
  const rest = l.filter((c) => c !== t); let n = rest.filter((c) => base + c[o] + c[d] / 2 - (l.indexOf(c) > at ? pas : 0) + pas / 2 < p).length;
  const f = fin(), max = t.it.pinned || t.it.key === '@apps' ? f : (() => { const q = rest.findIndex((c, i) => i > f && (c.it.sep || c.it.key === '@trash')); return q < 0 ? rest.length : q; })(); n = Math.min(n, max);
  if (rest[n] === l[at + 1] || (n === rest.length && at === l.length - 1)) return;
  const was = new Map(rest.map((c) => [c, c.getBoundingClientRect()])); dock.insertBefore(t, rest[n] || null);
  for (const [c, a] of was) { const b = c.getBoundingClientRect(), x = a.x - b.x, y = a.y - b.y; if (Math.abs(x) + Math.abs(y) > 0.5) c.animate([{ translate: `${x}px ${y}px` }, { translate: '0 0' }], { duration: 190, easing: 'cubic-bezier(.2,.8,.2,1)' }); }
}
function pose(non) {
  const d = drag, t = d.t; drag = null; api('dock-tient', false); d.g.remove(); t.classList.remove('drag'); document.body.classList.remove('tient'); setTimeout(render, 300);
  if (non) return render(); if (d.out) return api('pin', { key: t.it.key, on: false }); const l = [...dock.children]; if (l.every((c, i) => c === d.from[i])) return;
  const e = l.findIndex((c) => c.it.sep || c.it.key === '@trash'), garde = (e < 0 ? l : l.slice(0, e)).map((c) => c.it.key); suite = (e < 0 ? [] : l.slice(e)).filter((c) => !c.it.sep && c.it.key[0] !== '@').map((c) => c.it.key);
  if (garde.includes(t.it.key)) api('dock-order', garde);
}
function lache(e) { const t = dock.down; dock.down = null; if (drag) { pose(); setOver(inside(e.clientX, e.clientY)); return true; } return !t; }
addEventListener('keydown', (e) => { if (e.key === 'Escape' && drag) { dock.down = null; pose(true); } });
addEventListener('mouseup', (e) => {
  const t = dock.down; if (lache(e)) return;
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
  else if (t.it.key === '@trash') m = [...(model.trash && model.trash.count ? [{ t: `${model.trash.count} élément${model.trash.count > 1 ? 's' : ''}, ${taille(model.trash.size)}`, off: true }, 0] : []), { t: 'Ouvrir la corbeille', ...A('trash-open') }, { t: 'Vider la corbeille…', ...A('trash-empty') }];
  else { const i = t.it, C = (n, a) => ({ call: [n, a] }); m = [...i.windows.map((w) => ({ t: w.title, check: i.active && i.windows.length === 1, ...A('win-activate', w.hwnd) })), ...(i.windows.length ? [0] : []), { t: i.windows.length ? 'Nouvelle fenêtre' : 'Ouvrir', ...C('item-windows', { key: i.key, op: 'new' }) }, { t: i.pinned ? 'Retirer du dock' : 'Garder dans le dock', ...C('pin', { key: i.key, on: !i.pinned }) }, ...(i.windows.length ? [0, { t: 'Tout réduire', ...C('item-windows', { key: i.key, op: 'min' }) }, { t: i.windows.length > 1 ? 'Fermer les fenêtres' : 'Fermer', ...C('item-windows', { key: i.key, op: 'close' }) }] : [])]; }
  if (t && mobile(t.it) && t.parentNode === dock && (t.it.pinned || t.it.key === '@apps')) {
    const l = [...dock.children], e = l.findIndex((c) => c.it.sep || c.it.key === '@trash'), q = (e < 0 ? l : l.slice(0, e)).map((c) => c.it.key), n = q.indexOf(t.it.key), va = (k) => { const a = [...q]; [a[n], a[k]] = [a[k], a[n]]; return { call: ['dock-order', a] }; };
    const o = []; if (n > 0) o.push({ t: vert() ? 'Déplacer vers le haut' : 'Déplacer vers la gauche', ...va(n - 1) }); if (n < q.length - 1) o.push({ t: vert() ? 'Déplacer vers le bas' : 'Déplacer vers la droite', ...va(n + 1) }); if (o.length) m.push(0, ...o);
  }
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
on('dock', (m) => { model = m; setModel(m); info(); render(); });
on('back', (shot) => { if (shown) G.setShot(shot); });
on('shown', async ({ v, shot }) => {
  shown = v; if (v) G.repos = false; else setOver(false); if (v && shot) document.documentElement.classList.remove('verre'); // fond opaque jusqu'à la première image du verre
  if (v) await G.setShot(shot); if (shown !== v) return;
  document.body.classList.toggle('away', !v); G.settle(); setTimeout(() => { if (!shown) { G.setShot(null); G.repos = true; } report(); }, 480);
});
kick();
api('pret');
