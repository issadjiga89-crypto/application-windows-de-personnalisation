import { $, api, store } from '../lib/page.js';
import { icon, art, esc } from '../lib/icons.js';
const el = (h) => { const t = document.createElement('template'); t.innerHTML = h.trim(); return t.content.firstChild; }, cfg = () => store.scene.config, LAY = () => store.boot.layouts, nz = (s) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const tile = (a) => { const i = cfg().dock.icons === 'color' ? a.icon : a.art || a.icon; return a.glyph ? art(a.glyph) : i ? `<img src="${esc(i)}" alt="">` : esc((a.name || '?')[0].toUpperCase()); };
const ago = (t) => { const m = Math.round((Date.now() - t) / 60000); return m < 1 ? 'À l’instant' : m < 60 ? `Il y a ${m} min` : m < 1440 ? `Il y a ${Math.round(m / 60)} h` : new Date(t).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' }); };
const FI = (n) => (/\.(jpe?g|png|gif|webp|bmp|heic|avif)$/i.test(n) ? 'image' : /\.(mp3|wav|flac|m4a|ogg)$/i.test(n) ? 'music' : 'file');

/** Menu démarrer : recherche, applications épinglées, fichiers récents, alimentation. */
export function start({ bottom, G, hook }) {
  const v = el(`<div class="view"><div id="sm" data-glass="soft" style="bottom:${bottom + 14}px"><label class="sq">${icon('search', 18, 1.9)}<input placeholder="Applications, fichiers, réglages, calculs…" spellcheck="false" aria-label="Rechercher"></label><div class="sb"></div><footer><span class="who"></span><button data-a="settings" title="Réglages de Nacre">${icon('gear', 19)}</button><button data-a="lock" title="Verrouiller">${icon('lock', 19)}</button><button data-a="sleep" title="Mettre en veille">${icon('moon', 19)}</button><button data-a="restart" title="Redémarrer">${icon('restart', 19)}</button><button data-a="shutdown" title="Éteindre">${icon('power', 19)}</button></footer></div></div>`), b = $('.sb', v), q = $('input', v);
  let d = { pins: [], recents: [] }, all = null, tous = false, res = null, sel = 0, n = 0;
  const app = (a) => `<button class="app" data-id="${esc(a.id)}"><span class="ai">${tile(a)}</span><span>${esc(a.name)}</span></button>`;
  const rows = (l) => { let g = ''; return l.map((r, i) => `${r.group !== g ? `<h3>${esc((g = r.group))}</h3>` : ''}<button class="r k-${r.kind} ${i === sel ? 'sel' : ''}" data-r="${i}"><span class="ic">${r.icon ? `<img src="${esc(r.icon)}" alt="">` : icon(r.glyph || 'file', 20)}</span><span><b>${esc(r.title)}</b><small>${esc(r.sub || '')}</small></span></button>`).join('') || '<p class="none">Aucun résultat</p>'; };
  const draw = () => {
    const y = b.scrollTop; if (res) b.innerHTML = `<div class="sr">${rows(res)}</div>`;
    else if (tous) { let L = ''; b.innerHTML = `<header><h2>Toutes les applications</h2><button data-t="0">${icon('chevron', 15)}Retour</button></header><div class="sall">${(all || []).map((a) => { const c = nz(a.name)[0], k = /[a-z]/.test(c) ? c.toUpperCase() : '#', h = k !== L ? `<h3>${(L = k)}</h3>` : ''; return `${h}<button class="r" data-id="${esc(a.id)}"><span class="ic">${tile(a)}</span><b>${esc(a.name)}</b></button>`; }).join('') || '<p class="none">Chargement…</p>'}</div>`; }
    else b.innerHTML = `<header><h2>Épinglées</h2><button data-t="1">Toutes${icon('chevron', 15)}</button></header><div class="sp">${d.pins.map(app).join('') || '<p class="none">Chargement…</p>'}</div>${d.recents.length ? `<header><h2>Récents</h2></header><div class="srec">${d.recents.map((f, i) => `<button class="r" data-f="${i}"><span class="ic">${icon(FI(f.name), 20)}</span><span><b>${esc(f.name)}</b><small>${esc(f.dir.split(/[\\/]/).filter(Boolean).pop() || f.dir)}</small></span></button>`).join('')}</div>` : ''}`;
    b.scrollTop = y; const s = $('.sel', b); s && s.scrollIntoView({ block: 'nearest' }); G.kick(200);
  };
  const load = () => api('start').then((x) => { d = x || d; $('.who', v).textContent = d.user || ''; draw(); });
  q.oninput = async () => { const k = ++n, t = q.value; sel = 0; if (!t.trim()) { res = null; return draw(); } const group = (a) => [...new Set(a.map((x) => x.group))].flatMap((g) => a.filter((x) => x.group === g)); const r = await api('search', t); if (k !== n) return; res = group(r || []); draw(); if (t.trim().length > 1) { const f = await api('files', t); if (k !== n || !f || !f.length) return; const w = res.findIndex((x) => x.group === 'Web' && x.s === 1); res.splice(w < 0 ? res.length : w, 0, ...f); draw(); } };
  q.onkeydown = (e) => { const m = { ArrowDown: 1, ArrowUp: -1 }[e.key]; if (res && m && res.length) { e.preventDefault(); sel = (sel + m + res.length) % res.length; draw(); } if (e.key === 'Enter' && res && res[sel]) api('open-result', res[sel]); };
  v.onclick = async (e) => {
    const t = (s) => e.target.closest(s); let x; if ((x = t('[data-a]'))) { const id = x.dataset.a; await api('close', true); return api('act', { id }); }
    if ((x = t('[data-t]'))) { tous = x.dataset.t === '1'; b.scrollTop = 0; if (tous) all = await api('apps'); draw(); return q.focus(); }
    if ((x = t('[data-r]'))) return api('open-result', res[+x.dataset.r]); if ((x = t('[data-f]'))) return api('open-result', { kind: 'file', path: d.recents[+x.dataset.f].path }); if ((x = t('[data-id]'))) return api('launch', x.dataset.id);
  };
  v.oncontextmenu = (e) => { const a = e.target.closest('[data-id]'); if (!a) return; e.preventDefault(); const id = a.dataset.id, on = d.pins.some((p) => p.id === id); api('menu', { x: e.clientX, y: e.clientY, items: [{ t: 'Ouvrir', call: ['launch', id] }, { t: on ? 'Retirer du menu démarrer' : 'Épingler au menu démarrer', call: ['start-pin', { id, on: !on }] }, { t: 'Garder dans le dock', call: ['pin', { key: id, on: true }] }, 0, { t: 'Masquer cette application', call: ['app-hide', { id, on: true }] }] }); };
  hook(() => { load(); if (tous) api('apps').then((l) => { all = l; draw(); }); }); draw(); load(); setTimeout(() => q.focus(), 30); return v;
}

const jour = (t) => { const j = (x) => new Date(x).toDateString(); return j(t) === j(Date.now()) ? 'Aujourd’hui' : j(t) === j(Date.now() - 864e5) ? 'Hier' : new Date(t).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' }); };
/** Centre de notifications : les messages reçus, rangés par jour. */
export function notifs({ style, G, state, hookNotes }) {
  const v = el(`<div class="view"><div id="nt" data-glass="soft" style="${style}"></div></div>`), c = $('#nt', v); let d = { ok: null, list: [] };
  const draw = () => {
    c.innerHTML = `<header><h2>Notifications</h2><button data-q aria-pressed="${!!state.status.focus}" title="Ne pas déranger">${icon('moon', 18)}</button>${d.list.length ? '<button data-all>Tout effacer</button>' : ''}</header><div class="nl">${d.list.map((n, i) => `${i && jour(n.at) === jour(d.list[i - 1].at) ? '' : `<h3>${jour(n.at)}</h3>`}<div class="n"><button class="nb" data-o="${i}"><span class="ic">${n.pic ? `<img src="${esc(n.pic)}" alt="">` : icon(n.icon || 'bell', 19)}</span><span><small>${esc(n.app || 'Windows')}<i>${ago(n.at)}</i></small><b>${esc(n.title)}</b>${n.text ? `<p>${esc(n.text)}</p>` : ''}</span></button><button class="nx" data-x="${i}" aria-label="Effacer">${icon('close', 15)}</button></div>`).join('') || `<p class="none">${d.ok === null ? 'Lecture…' : 'Aucun message pour le moment. Les prochains resteront ici, même après avoir disparu de Windows.'}</p>`}</div>${d.ok === false ? '<div class="nw">Windows ne laisse pas Nacre lire les notifications des autres applications. Celles de Nacre restent affichées ici.</div>' : ''}<footer><button data-w>Centre de notifications de Windows</button></footer>`; G.kick(250);
  };
  c.onclick = async (e) => { const t = (s) => e.target.closest(s); let x; if ((x = t('[data-x]'))) { const n = d.list[+x.dataset.x]; d.list = d.list.filter((y) => y !== n); draw(); return api('note-clear', n.id); } if (t('[data-all]')) { d.list = []; draw(); return api('note-clear', null); } if (t('[data-q]')) { await api('act', { id: 'focus' }); return draw(); } if (t('[data-w]')) return api('act', { id: 'notifications-win' }); if ((x = t('[data-o]'))) return api('note-open', d.list[+x.dataset.o]); };
  hookNotes((x) => { d = x; draw(); }); draw(); api('notes').then((x) => { d = x; draw(); }); return v;
}

/** Icônes cachées de Windows : clic, double clic et clic droit arrivent au programme. */
export function tray({ style, G }) {
  const v = el(`<div class="view"><div id="ty" data-glass="soft" style="${style}"></div></div>`), c = $('#ty', v); let d = null, pin = false, t = null;
  const draw = () => { c.innerHTML = `<header><h2>${pin ? 'Choisis jusqu’à 6 icônes' : 'Icônes de Windows'}</h2><button data-p>${pin ? 'Terminé' : 'Épingler'}</button></header><div class="tg">${d ? d.list.map((x, i) => `<button data-i="${i}" class="${pin && d.pins.includes(x.key) ? 'on' : ''}" title="${esc(x.tip)}">${x.img ? `<img src="${esc(x.img)}" alt="">` : `<i>${esc(x.name[0])}</i>`}<span>${esc(x.name)}</span></button>`).join('') : ''}</div>${!d ? '<p class="none">Lecture…</p>' : d.list.length ? '' : `<p class="none">${d.old ? 'Windows 11 ne laisse pas lire ces icônes.' : 'Aucune icône pour le moment.'}</p>`}<footer><button data-w>Montrer la barre des tâches</button></footer>`; G.kick(250); };
  const go = (e, how) => { const b = e.target.closest('[data-i]'); if (!b) return; const x = d.list[+b.dataset.i]; api('tray-click', { hwnd: x.hwnd, uid: x.uid, how }); };
  c.onclick = async (e) => {
    if (e.target.closest('[data-p]')) { pin = !pin; return draw(); } if (e.target.closest('[data-w]')) { await api('close', false); return api('act', { id: 'taskbar-peek', arg: 20000 }); }
    if (pin) { const b = e.target.closest('[data-i]'); if (!b) return; const k = d.list[+b.dataset.i].key, on = !d.pins.includes(k); d.pins = on ? [...d.pins, k].slice(-6) : d.pins.filter((y) => y !== k); draw(); return api('tray-pin', { key: k, on }); }
    clearTimeout(t); if (e.detail > 1) return go(e, 'double'); const f = { target: e.target }; t = setTimeout(() => go(f, 'left'), 230); // laisse le temps d'un double clic
  };
  c.oncontextmenu = (e) => { e.preventDefault(); if (!pin) go(e, 'right'); }; draw(); api('tray').then((x) => { d = x; draw(); }); return v;
}

/** Choix d'un emplacement au clavier ou à la souris. */
export function layouts({ top }) {
  const v = el(`<div class="view"><div id="ly" data-glass="soft" style="top:${top + 16}px"><h2>Où placer la fenêtre ?</h2><div>${LAY().map((l, i) => `<span>${l.map(([x, y, w, h], j) => `<button data-i="${i}" data-j="${j}" aria-label="Disposition ${i + 1}, case ${j + 1}" style="left:${x / 10}%;top:${y / 10}%;width:${w / 10}%;height:${h / 10}%"><i></i></button>`).join('')}</span>`).join('')}</div></div></div>`);
  v.onclick = (e) => { const b = e.target.closest('[data-i]'); if (b) api('layout', { i: +b.dataset.i, j: +b.dataset.j }); }; return v;
}
/** Propose les autres fenêtres pour remplir les cases restantes. */
export function fill({ data, G }) {
  const v = el('<div class="view"></div>'); let rest = [...data.rest], w = [...data.wins];
  const draw = () => { if (!rest.length || !w.length) return api('close', false); const [x, y, a, b] = LAY()[data.layout][rest[0]]; v.innerHTML = `<div class="fl" data-glass="soft" style="left:calc(${x / 10}% + 9px);top:calc(${y / 10}% + 9px);width:calc(${a / 10}% - 18px);height:calc(${b / 10}% - 18px)"><h2>Mettre ici</h2><div>${w.map((o, i) => `<button data-n="${i}"><span class="ai">${o.icon ? `<img src="${esc(o.icon)}" alt="">` : o.glyph === 'folder' ? art('folder') : icon('window', 24)}</span><b>${esc(o.title)}</b></button>`).join('')}</div></div>`; G.settle(); };
  v.onclick = async (e) => { const b = e.target.closest('[data-n]'); if (!b) return; const o = w.splice(+b.dataset.n, 1)[0], cell = rest.shift(); await api('fill', { hwnd: o.hwnd, layout: data.layout, cell }); draw(); }; draw(); return v;
}
