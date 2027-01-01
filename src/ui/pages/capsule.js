import { $, api, on, start, store } from '../lib/page.js';
import { icon, esc } from '../lib/icons.js';
import { battery } from '../lib/status.js';
const size = (s) => { const f = s.barMode === 'float', h = s.config.bar.height; document.documentElement.style.setProperty('--ch', Math.max(20, h - (f ? 0 : 6)) + 'px'); document.documentElement.style.setProperty('--ct', (f ? 5 : s.barMode === 'full' ? 3 : 6) + 'px'); };
await start({ glass: false, scene: size }); const cap = $('#cap'), b0 = await api('capsule-boot');
let media = b0.media, timer = b0.timer, vis = { show: true, full: false }, ev = null, evT, open = false, over = false, held = false, bat = null, posAt = Date.now(), last = '', leaveT, enterT;
const cfg = () => store.scene.config.capsule, mmss = (ms) => { const s = Math.ceil(ms / 1000), h = Math.floor(s / 3600); return (h ? h + ':' : '') + String(Math.floor(s / 60) % 60).padStart(h ? 2 : 1, '0') + ':' + String(s % 60).padStart(2, '0'); };
const left = () => (timer.state === 'run' ? Math.max(0, timer.end - Date.now()) : timer.left), pos = () => Math.min(media.dur || 0, (media.pos || 0) + (media.playing ? (Date.now() - posAt) / 1000 : 0));
const eq = (p) => `<span class="eq ${p ? 'on' : ''}"><i></i><i></i><i></i><i></i></span>`, art = (c, s) => (media.art ? `<img class="${c}" src="${esc(media.art)}" alt="">` : `<span class="${c} ph">${icon('music', s)}</span>`);
function view() {
  if (vis.full) return ['off', ''];
  if (ev) return 'value' in ev ? ['val', `${icon(ev.icon, 18)}<span class="tr"><i style="width:${ev.value}%"></i></span><em>${ev.value}</em>`] : ['evt', `<span class="ic ${ev.img ? 'im' : ev.tone || ''}">${ev.img ? `<img src="${esc(ev.img)}" alt="">` : icon(ev.icon, 17)}</span><span><b>${esc(ev.text)}</b>${ev.sub ? `<small>${esc(ev.sub)}</small>` : ''}</span>`];
  if (!vis.show && !open) return ['off', ''];
  const M = cfg().media && media && media.title && (media.playing || open), T = timer.state !== 'off';
  if (open) {
    if (T) return ['quick', `<header><b>${mmss(left())}</b><span>Minuteur</span></header><nav><button data-t="${timer.state === 'run' ? 'pause' : 'resume'}">${icon(timer.state === 'run' ? 'pause' : 'play', 15)}${timer.state === 'run' ? 'Pause' : 'Reprendre'}</button><button data-t="add">+ 1 min</button><button data-t="stop">${icon('close', 15)}Arrêter</button></nav>`];
    if (M) return ['big', `${art('art', 24)}<div class="tt"><b>${esc(media.title)}</b><small>${esc(media.artist || '')}</small></div>${eq(media.playing)}<div class="pg"><span>${mmss(pos() * 1000)}</span><u><i style="width:${media.dur ? (pos() / media.dur) * 100 : 0}%"></i></u><span>${mmss((media.dur || 0) * 1000)}</span></div><div class="ct"><button data-m="prev" aria-label="Précédent">${icon('prev', 21)}</button><button data-m="toggle" aria-label="Lecture ou pause">${icon(media.playing ? 'pause' : 'play', 23)}</button><button data-m="next" aria-label="Suivant">${icon('next', 21)}</button></div>`];
    const d = new Date(); return ['quick', `<header><b>${d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}</b><span>${d.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })}${bat ? ` · ${Math.round(bat.level * 100)} %` : ''}</span></header><nav><button data-t="start" data-min="5">${icon('timer', 16)}5 min</button><button data-t="start" data-min="25">${icon('timer', 16)}25 min</button><button data-a="capture">${icon('capture', 16)}Capture</button></nav>`];
  }
  if (T) return ['tim', `${icon('timer', 14, 2)}<span>${mmss(left())}</span>`];
  if (M) return ['mini', `${art('', 12)}<span>${esc(media.title)}</span>${eq(media.playing)}`];
  return cfg().idle ? ['', ''] : ['off', ''];
}
function draw() { const [c, h] = view(), k = c + '|' + h; if (k === last) return; const same = last.split('|')[0] === c; last = k; cap.className = c; if (same && cap.firstChild) cap.firstChild.innerHTML = h; else cap.innerHTML = h ? `<div>${h}</div>` : ''; if (same && cap.firstChild) cap.firstChild.style.animation = 'none'; }
function chime() { try { const a = new AudioContext(); [0, 0.22, 0.44].forEach((t, i) => { const o = a.createOscillator(), g = a.createGain(); o.frequency.value = [660, 880, 990][i]; g.gain.setValueAtTime(0, a.currentTime + t); g.gain.linearRampToValueAtTime(0.16, a.currentTime + t + 0.02); g.gain.exponentialRampToValueAtTime(0.001, a.currentTime + t + 0.5); o.connect(g).connect(a.destination); o.start(a.currentTime + t); o.stop(a.currentTime + t + 0.55); }); setTimeout(() => a.close(), 1500); } catch { /* pas de sortie audio */ } }
function event(d) { ev = d; if (d.chime) chime(); clearTimeout(evT); evT = setTimeout(() => { ev = null; draw(); }, d.ms || 2200); draw(); }
on('event', event); on('capsule', (v) => { vis = v; draw(); }); on('media', (m) => { media = m; posAt = Date.now(); draw(); }); on('media-pos', (p) => { if (media) { media.pos = p; posAt = Date.now(); } }); on('timer', (t) => { timer = t; draw(); }); on('config', () => setTimeout(draw, 30));
let wasC = null, wasL = 1; battery((b) => { const c = b && b.charging, l = b ? b.level : 1; if (b && cfg().battery && wasC !== null) { if (c && !wasC) event({ icon: 'bolt', text: 'En charge', sub: Math.round(l * 100) + ' %', tone: 'ok', ms: 2600 }); else if (!c && wasC) event({ icon: 'battery', text: 'Sur batterie', sub: Math.round(l * 100) + ' %', ms: 2600 }); else if (!c) for (const x of [0.2, 0.1, 0.05]) if (l <= x && wasL > x) { event({ icon: 'battery', text: 'Batterie faible', sub: Math.round(l * 100) + ' %, pense à brancher', tone: 'no', ms: 5000 }); break; } } if (b) { wasC = c; wasL = l; } bat = b; });
// Survol : on déplie après un court instant, on replie en sortant
const inside = (x, y) => { if (cap.classList.contains('off')) return false; const r = cap.getBoundingClientRect(); return x >= r.x - 2 && x <= r.right + 2 && y >= 0 && y <= r.bottom + 3; };
function hover(v) { if (v === over) return; over = v; api('capsule-mouse', v); clearTimeout(enterT); clearTimeout(leaveT); if (v) enterT = setTimeout(() => { if (ev && ev.bell) return; open = true; draw(); }, 260); else leaveT = setTimeout(() => { open = false; draw(); }, 350); }
on('hold', (v) => { held = v; if (v) { hover(false); open = false; draw(); } });
addEventListener('mousemove', (e) => hover(!held && inside(e.clientX, e.clientY))); document.addEventListener('mouseleave', () => hover(false));
cap.addEventListener('mousedown', async (e) => { const b = e.target.closest('button'); clearTimeout(enterT); if (!b && ev && ev.bell) { const n = ev.note; ev = null; draw(); return n && (n.aumid || n.go) ? api('note-open', n) : api('act', { id: 'notifications' }); } if (!b) { open = true; ev = null; if (!over) leaveT = setTimeout(() => { open = over; draw(); }, 4000); return draw(); } const d = b.dataset; if (d.m) { const m = await api('media', d.m); if (m) { media = m; posAt = Date.now(); } } else if (d.t) timer = await api('timer', { op: d.t, min: d.min ? +d.min : 1 }); else if (d.a) { open = false; api('act', { id: d.a }); } draw(); });
// Place exacte de la capsule : Nacre s'en sert pour savoir quand lui donner la souris
let place = ''; const mesure = () => { const off = held || cap.classList.contains('off'), r = cap.getBoundingClientRect(), v = off ? null : { x: r.x - 2, y: 0, w: r.width + 4, h: r.bottom + 3 }, k = JSON.stringify(v); if (k !== place) { place = k; api('capsule-rect', v); } };
setInterval(() => { draw(); mesure(); }, 250); draw(); mesure();
api('pret');
