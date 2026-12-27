import { $, api, on, start, store } from '../lib/page.js';
import { icon, esc } from '../lib/icons.js';
const stage = $('#stage'); let view = null, status = {}, media = null, top = 30, bottom = 0, cleanup = null;
const { glass: G, boot } = await start(); status = boot.status || {};
const cfg = () => store.scene.config;
const el = (h) => { const t = document.createElement('template'); t.innerHTML = h.trim(); return t.content.firstChild; };
const fill = (i) => i.style.setProperty('--v', ((i.value - i.min) / (i.max - i.min)) * 100 + '%');
const pic = (r, s = 20) => (r.icon ? `<img src="${esc(r.icon)}" alt="">` : r.glyph ? icon(r.glyph, s) : esc((r.title || r.name || '?')[0].toUpperCase()));
const throttle = (f, ms) => { let t, a; return (v) => { a = v; if (!t) { f(a); t = setTimeout(() => { t = null; if (a !== v) f(a); }, ms); } }; };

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
    d.items.forEach((i) => { if (!i) return m.append(document.createElement('hr')); const b = el(`<button role="menuitem"><span>${i.check ? '✓ ' : ''}${esc(i.t)}</span>${i.hint ? `<small>${esc(i.hint)}</small>` : ''}</button>`); b.onclick = async () => { if (i.key) return api('menu-key', i.key); if (i.folder) return api('folder', i.folder); await api('close', true); if (i.act) api('act', { id: i.act[0], arg: i.act[1] }); if (i.call) api(i.call[0], i.call[1]); }; m.append(b); });
    v.append(m); requestAnimationFrame(() => { const w = m.offsetWidth, h = m.offsetHeight; let x = d.side === 'center' ? d.x - w / 2 : d.side === 'end' ? d.x - w : d.x, y = d.up ? d.y - h : d.y; m.style.left = Math.max(8, Math.min(innerWidth - w - 8, x)) + 'px'; m.style.top = Math.max(4, Math.min(innerHeight - h - 8, y)) + 'px'; m.style.transformOrigin = d.up ? '50% 100%' : '20% 0'; G.kick(350); });
    const key = (e) => { const b = [...m.querySelectorAll('button')]; let i = b.findIndex((x) => x.classList.contains('sel')); if (e.key === 'ArrowDown') i++; else if (e.key === 'ArrowUp') i--; else if (e.key === 'Enter' && b[i]) return b[i].click(); else return; b.forEach((x) => x.classList.remove('sel')); b[(i + b.length) % b.length].classList.add('sel'); }; addEventListener('keydown', key); cleanup = () => removeEventListener('keydown', key);
    return v;
  },
  control(d = {}) {
    const v = el(`<div class="view"><div id="cc" style="top:${top + 9}px;${d.x ? `right:${Math.max(12, Math.min(innerWidth - 336, innerWidth - d.x - 162))}px` : ''}"></div></div>`), cc = $('#cc', v); let ed = false, outs = null, hold = 0; const only = d.only;
    const S = () => status, tgl = (id) => api('act', { id });
    const D = {
      wifi: { w: 1, i: 'wifi', t: 'Wi-Fi', on: () => S().wifi && S().wifi.on, s: () => { const x = S().wifi || {}; return x.wired ? 'Câble' : !x.available ? 'Indisponible' : x.on ? x.name || 'Activé' : 'Désactivé'; }, f: () => (S().wifi && S().wifi.available ? api('radio', { kind: 'wifi', on: !S().wifi.on }) : api('open-result', { kind: 'uri', url: 'ms-settings:network-status' })) },
      bluetooth: { w: 1, i: 'bluetooth', t: 'Bluetooth', on: () => S().bluetooth && S().bluetooth.on, s: () => { const x = S().bluetooth || {}; return !x.available ? 'Indisponible' : x.on ? 'Activé' : 'Désactivé'; }, f: () => (S().bluetooth && S().bluetooth.available ? api('radio', { kind: 'bluetooth', on: !S().bluetooth.on }) : api('open-result', { kind: 'uri', url: 'ms-settings:bluetooth' })) },
      focus: { w: 1, i: 'moon', t: 'Ne pas déranger', on: () => S().focus, s: () => (S().focus ? 'Activé' : 'Désactivé'), f: () => tgl('focus') },
      dark: { i: 'dark', t: 'Thème sombre', on: () => S().dark, f: () => tgl('dark') }, night: { i: 'night', t: 'Éclairage nocturne', on: () => S().night, f: () => tgl('night') },
      taskview: { i: 'windows', t: 'Vue des fenêtres', x: 1, f: () => tgl('taskview') }, project: { i: 'project', t: 'Projeter', x: 1, f: () => tgl('project') }, capture: { i: 'capture', t: 'Capture d’écran', f: () => tgl('capture') }, record: { i: 'record', t: 'Enregistrer l’écran', f: () => tgl('record') },
      lock: { i: 'lock', t: 'Verrouiller', x: 1, f: () => tgl('lock') }, wallpaper: { i: 'shuffle', t: 'Fond suivant', f: () => tgl('wallpaper-next') }
    };
    const ORDER = ['wifi', 'media', 'bluetooth', 'dark', 'night', 'taskview', 'project', 'capture', 'record', 'focus', 'lock', 'wallpaper', 'display', 'sound'];
    const draw = () => {
      if (Date.now() < hold) return; const on = cfg().control.modules, show = only || ORDER.filter((m) => ed || on.includes(m)), mk = (m) => (ed ? `<span class="mk">${icon(on.includes(m) ? 'minus' : 'plus', 14, 2.4)}</span>` : ''), off = (m) => (ed && !on.includes(m) ? 'off' : ''), vol = S().volume, br = S().brightness;
      cc.className = ed ? 'ed' : '';
      cc.innerHTML = show.map((m) => {
        if (m === 'media') { const d = media; return `<div class="m media ${off(m)}" data-m="media" data-glass="panel">${mk(m)}<div class="art">${d && d.art ? `<img src="${esc(d.art)}" alt="">` : icon('music', 22)}</div><b>${esc(d && d.title ? d.title : 'Rien en lecture')}</b><small>${esc((d && d.artist) || 'Lance un morceau')}</small><div class="ctl"><button data-c="prev" aria-label="Précédent">${icon('prev', 21)}</button><button data-c="toggle" aria-label="Lecture ou pause">${icon(d && d.playing ? 'pause' : 'play', 21)}</button><button data-c="next" aria-label="Suivant">${icon('next', 21)}</button></div></div>`; }
        if (m === 'display') return `<div class="m sl ${off(m)}" data-m="display" data-glass="panel">${mk(m)}<header>Écran</header><div class="row">${icon('sunlow', 18)}<input type="range" min="0" max="100" value="${br >= 0 ? br : 50}" ${br >= 0 ? '' : 'disabled title="Cet écran ne permet pas le réglage"'} aria-label="Luminosité" data-r="brightness">${icon('sun', 20)}</div></div>`;
        if (m === 'sound') return `<div class="m sl ${off(m)}" data-m="sound" data-glass="panel">${mk(m)}<header>Son<button data-o aria-label="Sorties audio">${icon(outs ? 'chevrond' : 'chevron', 16)}</button></header><div class="row">${icon(vol && vol.mute ? 'mute' : 'volume0', 18)}<input type="range" min="0" max="100" value="${vol ? vol.v : 0}" ${vol ? '' : 'disabled'} aria-label="Volume" data-r="volume">${icon('volume', 20)}</div>${outs ? `<div class="outs">${outs.map((o) => `<button data-out="${esc(o.id)}">${esc(o.name)}${o.on ? icon('check', 16, 2) : ''}</button>`).join('') || 'Aucune sortie audio'}</div>` : ''}</div>`;
        const d = D[m], a = d.on && d.on(); return d.w ? `<button class="m wide ${a ? 'on' : ''} ${off(m)}" data-m="${m}" data-glass="panel">${mk(m)}<span class="disc">${icon(d.i, 21)}</span><span><b>${d.t}</b><small>${esc(d.s())}</small></span></button>` : `<button class="m rnd ${a ? 'on' : ''} ${off(m)}" data-m="${m}" data-glass="panel" title="${d.t}" aria-label="${d.t}">${mk(m)}${icon(d.i, 24)}</button>`;
      }).join('') + (only ? d.links.map(([t, u]) => `<button class="edit lien" data-u="${u}" data-glass="panel">${t}</button>`).join('') : `<button class="edit" data-glass="panel">${ed ? 'Terminé' : 'Modifier les contrôles'}</button>`);
      cc.querySelectorAll('input[type=range]').forEach(fill); G.kick(300);
    };
    const push = { volume: throttle((x) => api('volume', x), 40), brightness: throttle((x) => api('brightness', x), 90) };
    cc.oninput = (e) => { if (!e.target.dataset.r || ed) return; hold = Date.now() + 900; fill(e.target); push[e.target.dataset.r](+e.target.value); };
    cc.onclick = async (e) => {
      const u = e.target.closest('[data-u]'); if (u) return api('open-result', { kind: 'uri', url: u.dataset.u });
      if (e.target.closest('.edit')) { ed = !ed; hold = 0; return draw(); }
      const m = e.target.closest('[data-m]'); if (!m) return; const id = m.dataset.m;
      if (ed) { const on = cfg().control.modules; await api('set', { control: { modules: on.includes(id) ? on.filter((x) => x !== id) : ORDER.filter((x) => x === id || on.includes(x)) } }); return draw(); }
      const c = e.target.closest('[data-c]'); if (c) { media = await api('media', c.dataset.c); return draw(); }
      if (e.target.closest('[data-o]')) { outs = outs ? null : (await api('outputs')) || []; hold = 0; return draw(); }
      const o = e.target.closest('[data-out]'); if (o) { outs = await api('set-output', o.dataset.out); hold = 0; return draw(); }
      if (D[id]) { if (D[id].x) await api('close', true); D[id].f(); }
    };
    if (!only) api('media').then((m) => { media = m; draw(); }); if (only && only.includes('sound')) api('outputs').then((o) => { outs = o || []; draw(); }); draw(); VIEWS.redraw = draw; cleanup = () => { VIEWS.redraw = null; }; return v;
  },
  sound: (d) => VIEWS.control({ ...d, only: ['sound'], links: [['Réglages du son…', 'ms-settings:sound']] }),
  network: (d) => VIEWS.control({ ...d, only: ['wifi', 'bluetooth'], links: [['Choisir un réseau Wi-Fi…', 'ms-availablenetworks:'], ['Réglages réseau…', 'ms-settings:network-status']] }),
  battery(d) {
    const b = d.bat || { level: 1 }, m = Number.isFinite(b.left) && b.left > 0 ? Math.round(b.left / 60) : 0, time = m ? `${m >= 60 ? Math.floor(m / 60) + ' h ' : ''}${String(m % 60).padStart(m >= 60 ? 2 : 1, '0')}${m >= 60 ? '' : ' min'}` : '';
    const v = el(`<div class="view"><div id="bat" data-glass="soft" style="top:${top + 9}px;right:${Math.max(12, innerWidth - (d.x || innerWidth) - 130)}px"><b>${Math.round(b.level * 100)} %</b><small>${b.charging ? (time ? `En charge, pleine dans ${time}` : 'Branchée sur le secteur') : time ? `Encore ${time} environ` : 'Sur batterie'}</small><div class="jauge"><i style="width:${b.level * 100}%" class="${b.charging ? 'plug' : b.level < 0.2 ? 'low' : ''}"></i></div><button class="big">Réglages d’alimentation…</button></div></div>`);
    $('.big', v).onclick = () => api('open-result', { kind: 'uri', url: 'ms-settings:powersleep' }); return v;
  },
  calendar() {
    const v = el(`<div class="view"><div id="cal" data-glass="soft" style="top:${top + 9}px"></div></div>`), c = $('#cal', v), now = new Date(); let y = now.getFullYear(), m = now.getMonth();
    const draw = () => {
      const f = new Date(y, m, 1), s = (f.getDay() + 6) % 7; let h = ''; for (let i = 0; i < 42; i++) { const d = new Date(y, m, 1 - s + i); if (i === 35 && d.getMonth() !== m) break; h += `<span class="${d.getMonth() !== m ? 'o' : ''} ${d.toDateString() === now.toDateString() ? 't' : ''}">${d.getDate()}</span>`; }
      c.innerHTML = `<header><button class="prevm" aria-label="Mois précédent">${icon('chevron', 18)}</button><h2>${f.toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' })}</h2><button class="nextm" aria-label="Mois suivant">${icon('chevron', 18)}</button></header><div class="days">${['lu', 'ma', 'me', 'je', 've', 'sa', 'di'].map((x) => `<i>${x}</i>`).join('')}${h}</div><button class="big">Ouvrir les notifications</button>`; G.kick(200);
      $('.prevm', c).onclick = () => { if (--m < 0) { m = 11; y--; } draw(); }; $('.nextm', c).onclick = () => { if (++m > 11) { m = 0; y++; } draw(); }; $('.big', c).onclick = () => api('act', { id: 'notifications' });
    }; draw(); return v;
  },
  launchpad() {
    const v = el(`<div class="view"><div id="veil" data-glass="veil"></div><div id="lp"><label id="lps">${icon('search', 16, 1.9)}<input placeholder="Rechercher une application" spellcheck="false"></label><div id="grid"></div></div></div>`), g = $('#grid', v), i = $('input', v); let all = [], l = [], sel = -1;
    const nz = (s) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    const draw = () => { const q = nz(i.value.trim()); l = all.filter((a) => nz(a.name).includes(q)); if (q && sel < 0) sel = 0; sel = Math.min(sel, l.length - 1); g.innerHTML = l.map((a, n) => `<div class="app ${n === sel ? 'sel' : ''}" data-n="${n}"><div class="ai">${pic(a, 38)}</div><span>${esc(a.name)}</span></div>`).join('') || `<div class="none">${all.length ? 'Aucune application ne correspond' : 'Chargement des applications…'}</div>`; const s = $('.sel', g); s && s.scrollIntoView({ block: 'nearest' }); };
    i.oninput = () => { sel = -1; draw(); }; i.onkeydown = (e) => { const cols = getComputedStyle(g).gridTemplateColumns.split(' ').length, m = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: cols, ArrowUp: -cols }[e.key]; if (m) { e.preventDefault(); sel = Math.max(0, Math.min(l.length - 1, sel + m)); draw(); } if (e.key === 'Enter' && l[Math.max(0, sel)]) api('launch', l[Math.max(0, sel)].id); };
    g.onclick = (e) => { const a = e.target.closest('.app'); if (a) { e.stopPropagation(); api('launch', l[+a.dataset.n].id); } }; g.oncontextmenu = async (e) => { const a = e.target.closest('.app'); if (a) { e.preventDefault(); const x = l[+a.dataset.n]; api('menu', { items: [{ t: 'Ouvrir', call: ['launch', x.id] }, { t: 'Garder dans le dock', call: ['pin', { key: x.id, on: true }] }, 0, { t: 'Masquer cette application', call: ['app-hide', { id: x.id, on: true }] }, { t: 'Gérer les applications masquées…', act: ['settings', 'applis'] }], x: e.clientX, y: e.clientY }); } };
    $('#lp', v).style.paddingBottom = bottom + 'px'; const load = () => api('apps').then((a) => { all = a || []; draw(); }); VIEWS.apps = load; cleanup = () => { VIEWS.apps = null; };
    draw(); load(); setTimeout(() => i.focus(), 30); G.kick(500); return v;
  }
};
function clear() { if (cleanup) cleanup(); cleanup = null; stage.innerHTML = ''; }
on('open', async (o) => { clear(); view = o.view; top = o.top; bottom = o.bottom || 0; document.body.classList.toggle('plein', o.view === 'launchpad'); stage.classList.remove('closing'); G.on = true; if (!o.was) await G.setShot(o.shot); if (view !== o.view) return; clear(); stage.append(VIEWS[o.view](o.data || {})); G.dirty = true; G.settle(); });
on('apps', () => { if (view === 'launchpad' && VIEWS.apps) VIEWS.apps(); });
on('close', () => { view = null; stage.classList.add('closing'); G.kick(200); setTimeout(() => { if (!view) { clear(); document.body.classList.remove('plein'); G.dirty = true; } }, 135); });
on('status', (s) => { status = s; VIEWS.redraw && VIEWS.redraw(); }); on('media', (m) => { media = m; VIEWS.redraw && VIEWS.redraw(); });
addEventListener('keydown', (e) => { if (e.key === 'Escape') api('close'); });
stage.addEventListener('mousedown', (e) => { if (!e.target.closest('[data-glass]:not(#veil), #lps, .app, #cc .m')) api('close'); });
G.dirty = true;
