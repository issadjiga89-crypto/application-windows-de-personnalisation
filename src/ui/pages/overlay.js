import { $, api, on, start, store } from '../lib/page.js';
import { icon, art, esc } from '../lib/icons.js';
import { control } from './control.js';
import * as panels from './panels.js';
const stage = $('#stage'); const state = { status: {}, media: null }; let view = null, top = 30, bottom = 0, cleanup = null;
const { glass: G, boot } = await start(); state.status = boot.status || {};
const cfg = () => store.scene.config;
const el = (h) => { const t = document.createElement('template'); t.innerHTML = h.trim(); return t.content.firstChild; };
const pic = (r, s = 20) => (r.icon ? `<img src="${esc(r.icon)}" alt="">` : r.glyph ? icon(r.glyph, s) : esc((r.title || r.name || '?')[0].toUpperCase()));
/** Accroche un panneau sous la barre, ou au-dessus du dock, à l'aplomb du bouton cliqué. */
const at = (d, w) => `${d.up ? `top:auto;bottom:${bottom + 14}px;transform-origin:50% 100%` : `top:${top + 9}px`};right:${d.x ? Math.max(12, Math.min(innerWidth - w - 12, innerWidth - d.x - w / 2)) : 12}px`;

const VIEWS = {
  spotlight() {
    const v = el(`<div class="view"><div id="spot" data-glass="soft"><label>${icon('search', 23, 1.7)}<span class="field"><input spellcheck="false" placeholder="Rechercher" aria-label="Rechercher"><span id="ghosttxt"></span></span><span id="lead"></span></label><div id="res" role="listbox"></div></div></div>`);
    const inp = $('input', v), res = $('#res', v), gh = $('#ghosttxt', v), lead = $('#lead', v); let l = [], sel = 0, n = 0;
    const paint = () => {
      const q = inp.value; let g = '';
      res.innerHTML = l.map((r, i) => { const h = r.group !== g ? `<h3>${esc((g = r.group))}</h3>` : ''; return `${h}<div class="r k-${r.kind} ${i === sel ? 'sel' : ''}" data-i="${i}" role="option"><div class="ic">${pic(r)}</div><div><b>${esc(r.title)}</b><small>${esc(r.sub)}</small></div><kbd>${r.kind === 'calc' ? 'Entrée pour copier' : 'Entrée'}</kbd></div>`; }).join('');
      const s = l[sel]; lead.innerHTML = s && q ? pic(s, 22) : '';
      const verb = s && { app: 'Ouvrir', window: 'Afficher', calc: '= ' + s.title, file: 'Ouvrir', action: 'Lancer', url: s.sub, uri: 'Ouvrir' }[s.kind]; gh.innerHTML = q && s ? esc(q) + `<em>  — ${esc(s.kind === 'app' || s.kind === 'action' ? (s.title.toLowerCase() === q.toLowerCase() ? verb : s.title) : verb)}</em>` : '';
      const e = $('.sel', res); e && e.scrollIntoView({ block: 'nearest' }); G.kick(300);
    };
    // Les groupes gardent l'ordre de leur meilleur résultat
    const group = (a) => { const o = [...new Set(a.map((x) => x.group))]; return o.flatMap((g) => a.filter((x) => x.group === g)); };
    const go = async () => { const k = ++n, q = inp.value; const r = await api('search', q); if (k !== n) return; l = group(r || []); sel = 0; paint(); if (q.trim().length > 1) setTimeout(async () => { if (k !== n) return; const f = await api('files', q); if (k !== n || !f || !f.length) return; const w = l.findIndex((x) => x.group === 'Web' && x.s === 1); l.splice(w < 0 ? l.length : w, 0, ...f); paint(); }, 110); };
    const run = (reveal) => { const r = l[sel]; r && api('open-result', { ...r, reveal }); };
    inp.oninput = go; inp.onkeydown = (e) => { const m = { ArrowDown: 1, ArrowUp: -1, Tab: e.shiftKey ? -1 : 1 }[e.key]; if (m && l.length) { e.preventDefault(); sel = (sel + m + l.length) % l.length; paint(); } if (e.key === 'Enter') run(e.ctrlKey); };
    res.onmousemove = (e) => { const r = e.target.closest('.r'); if (r && +r.dataset.i !== sel && (e.movementX || e.movementY)) { sel = +r.dataset.i; paint(); } }; res.onclick = (e) => { const r = e.target.closest('.r'); if (r) { sel = +r.dataset.i; run(e.ctrlKey); } };
    setTimeout(() => inp.focus(), 30); go(); return v;
  },
  menu(d) {
    const v = el('<div class="view"></div>'), m = el('<div class="menu" data-glass="soft" role="menu"></div>');
    d.items.forEach((i) => { if (!i) return m.append(document.createElement('hr')); const b = el(`<button role="menuitem"><span>${i.check ? '✓ ' : ''}${esc(i.t)}</span>${i.hint ? `<small>${esc(i.hint)}</small>` : i.sub ? icon('chevron', 14, 2) : ''}</button>`); b.onclick = async () => { if (i.sub) return api('menu', { items: i.sub, x: d.x, y: d.y, up: d.up, side: d.side }); if (i.key) return api('menu-key', i.key); if (i.folder) return api('folder', i.folder); await api('close', true); if (i.act) api('act', { id: i.act[0], arg: i.act[1] }); if (i.call) api(i.call[0], i.call[1]); }; m.append(b); });
    v.append(m); requestAnimationFrame(() => { const w = m.offsetWidth, h = m.offsetHeight; let x = d.side === 'center' ? d.x - w / 2 : d.side === 'end' ? d.x - w : d.x, y = d.up ? d.y - h : d.y; m.style.left = Math.max(8, Math.min(innerWidth - w - 8, x)) + 'px'; m.style.top = Math.max(4, Math.min(innerHeight - h - 8, y)) + 'px'; m.style.transformOrigin = d.up ? '50% 100%' : '20% 0'; G.kick(350); });
    const key = (e) => { const b = [...m.querySelectorAll('button')]; let i = b.findIndex((x) => x.classList.contains('sel')); if (e.key === 'ArrowDown') i++; else if (e.key === 'ArrowUp') i--; else if (e.key === 'Enter' && b[i]) return b[i].click(); else return; b.forEach((x) => x.classList.remove('sel')); b[(i + b.length) % b.length].classList.add('sel'); }; addEventListener('keydown', key); cleanup = () => removeEventListener('keydown', key);
    return v;
  },
  control(d = {}, pane = null) {
    const v = el(`<div class="view"><div id="cc" class="${d.up ? 'up' : ''}" style="${at(d, 324)}"></div></div>`), k = control(v, $('#cc', v), { pane, state, G }); VIEWS.redraw = k.draw; cleanup = () => { VIEWS.redraw = null; k.stop(); }; return v;
  },
  sound: (d) => VIEWS.control(d, 'sound'), network: (d) => VIEWS.control(d, 'wifi'), bluetooth: (d) => VIEWS.control(d, 'bluetooth'), battery: (d) => VIEWS.control(d, 'battery'),
  start() { const v = panels.start({ bottom, G, hook: (f) => { VIEWS.apps = f; } }); cleanup = () => { VIEWS.apps = null; }; return v; },
  notifs(d) { const v = panels.notifs({ style: at(d, 350), G, state, hookNotes: (f) => { VIEWS.notes = f; } }); cleanup = () => { VIEWS.notes = null; }; return v; },
  tray: (d) => panels.tray({ style: at(d, 330), G }),
  layouts: () => panels.layouts({ top }), fill: (data) => panels.fill({ data, G }),
  calendar(d = {}) {
    const v = el(`<div class="view"><div id="cal" data-glass="soft" style="${at(d, 292)}"></div></div>`), c = $('#cal', v), now = new Date(); let y = now.getFullYear(), m = now.getMonth();
    const draw = () => {
      const f = new Date(y, m, 1), s = (f.getDay() + 6) % 7; let h = ''; for (let i = 0; i < 42; i++) { const d = new Date(y, m, 1 - s + i); if (i === 35 && d.getMonth() !== m) break; h += `<span class="${d.getMonth() !== m ? 'o' : ''} ${d.toDateString() === now.toDateString() ? 't' : ''}">${d.getDate()}</span>`; }
      c.innerHTML = `<header><button class="prevm" aria-label="Mois précédent">${icon('chevron', 18)}</button><h2>${f.toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' })}</h2><button class="nextm" aria-label="Mois suivant">${icon('chevron', 18)}</button></header><div class="days">${['lu', 'ma', 'me', 'je', 've', 'sa', 'di'].map((x) => `<i>${x}</i>`).join('')}${h}</div><button class="big">Ouvrir les notifications</button>`; G.kick(200);
      $('.prevm', c).onclick = () => { if (--m < 0) { m = 11; y--; } draw(); }; $('.nextm', c).onclick = () => { if (++m > 11) { m = 0; y++; } draw(); }; $('.big', c).onclick = () => api('act', { id: 'notifications' });
    }; draw(); return v;
  },
  launchpad() {
    const v = el(`<div class="view"><div id="veil" data-glass="veil"></div><div id="lp"><label id="lps">${icon('search', 16, 1.9)}<input placeholder="Rechercher une application" spellcheck="false"></label><div id="grid"></div></div></div>`), g = $('#grid', v), i = $('input', v); let all = [], l = [], sel = -1;
    const ic = cfg().dock.icons, ai = (a) => { const i = ic === 'color' ? a.icon : a.art || a.icon; return a.glyph ? art(a.glyph) : i ? `<img src="${esc(i)}" alt="">` : esc((a.name || '?')[0].toUpperCase()); }; $('#lp', v).classList.toggle('color', ic === 'color');
    const nz = (s) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    const draw = () => { const q = nz(i.value.trim()); l = all.filter((a) => nz(a.name).includes(q)); if (q && sel < 0) sel = 0; sel = Math.min(sel, l.length - 1); g.innerHTML = l.map((a, n) => `<div class="app ${n === sel ? 'sel' : ''}" data-n="${n}"><div class="ai">${ai(a)}</div><span>${esc(a.name)}</span></div>`).join('') || `<div class="none">${all.length ? 'Aucune application ne correspond' : 'Chargement des applications…'}</div>`; const s = $('.sel', g); s && s.scrollIntoView({ block: 'nearest' }); };
    i.oninput = () => { sel = -1; draw(); }; i.onkeydown = (e) => { const cols = getComputedStyle(g).gridTemplateColumns.split(' ').length, m = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: cols, ArrowUp: -cols }[e.key]; if (m) { e.preventDefault(); sel = Math.max(0, Math.min(l.length - 1, sel + m)); draw(); } if (e.key === 'Enter' && l[Math.max(0, sel)]) api('launch', l[Math.max(0, sel)].id); };
    g.onclick = (e) => { const a = e.target.closest('.app'); if (a) { e.stopPropagation(); api('launch', l[+a.dataset.n].id); } }; g.oncontextmenu = async (e) => { const a = e.target.closest('.app'); if (a) { e.preventDefault(); const x = l[+a.dataset.n]; api('menu', { items: [{ t: 'Ouvrir', call: ['launch', x.id] }, { t: 'Garder dans le dock', call: ['pin', { key: x.id, on: true }] }, 0, { t: 'Masquer cette application', call: ['app-hide', { id: x.id, on: true }] }, { t: 'Gérer les applications masquées…', act: ['settings', 'applis'] }], x: e.clientX, y: e.clientY }); } };
    $('#lp', v).style.paddingBottom = bottom + 'px'; const load = () => api('apps').then((a) => { all = a || []; draw(); }); VIEWS.apps = load; cleanup = () => { VIEWS.apps = null; };
    draw(); load(); setTimeout(() => i.focus(), 30); G.kick(500); return v;
  }
};
function clear() { if (cleanup) cleanup(); cleanup = null; stage.innerHTML = ''; }
on('open', async (o) => { clear(); view = o.view; top = o.top; bottom = o.bottom || 0; document.body.classList.toggle('plein', o.view === 'launchpad'); stage.classList.remove('closing'); G.on = true; if (!o.was) await G.setShot(o.shot); if (view !== o.view) return; clear(); stage.append(VIEWS[o.view](o.data || {})); G.dirty = true; G.settle(); });
on('apps', () => { if (VIEWS.apps) VIEWS.apps(); });
on('notes', (d) => { VIEWS.notes && VIEWS.notes(d); });
on('close', () => { view = null; stage.classList.add('closing'); G.kick(200); setTimeout(() => { if (!view) { clear(); document.body.classList.remove('plein'); G.dirty = true; } }, 135); });
on('status', (s) => { state.status = s; VIEWS.redraw && VIEWS.redraw(); }); on('media', (m) => { state.media = m; VIEWS.redraw && VIEWS.redraw(); });
addEventListener('keydown', (e) => { if (e.key === 'Escape') api('close'); });
stage.addEventListener('mousedown', (e) => { if (!e.target.closest('[data-glass]:not(#veil), #lps, .app, #cc')) api('close'); });
G.dirty = true;
