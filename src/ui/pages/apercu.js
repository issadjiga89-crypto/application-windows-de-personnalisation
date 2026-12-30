import { $, api, on, start } from '../lib/page.js';
import { icon, esc } from '../lib/icons.js';
// Cartes au-dessus du dock. L'image vivante est posée par Windows ; ici on dessine le verre, les titres et les boutons.
const ap = $('#ap'); const { glass: G } = await start(); let d = null;
const vue = (c) => (c.live ? '' : c.img ? `<img class="im" src="${esc(c.img)}" alt="">` : `<span class="rd">${d.icon ? `<img src="${esc(d.icon)}" alt="">` : icon('window', 34)}${c.min ? 'Réduite' : ''}</span>`);
function draw() {
  ap.innerHTML = `<div class="pl" data-glass="soft">${d.cards.map((c, i) => `<div class="cd" data-i="${i}" style="left:${c.x}px;top:${c.y}px;width:${c.w}px;height:${c.h}px"><header>${d.icon ? `<img class="ic" src="${esc(d.icon)}" alt="">` : ''}<b>${esc(c.title)}</b><button data-x="${i}" aria-label="Fermer">${icon('close', 13, 2.2)}</button></header><div class="vu ${c.live ? 'vif' : ''}" style="left:${c.vx}px;top:${c.vy}px;width:${c.vw}px;height:${c.vh}px">${vue(c)}</div></div>`).join('')}${d.media ? `<footer>${['prev', d.media.playing ? 'pause' : 'play', 'next'].map((k) => `<button data-m="${k === 'pause' || k === 'play' ? 'toggle' : k}" aria-label="${k}">${icon(k, 17)}</button>`).join('')}</footer>` : ''}</div>`;
}
on('apercu', async (x) => {
  if (!x) { ap.classList.remove('on'); G.kick(260); return; } const neuf = !d || !ap.classList.contains('on'); d = x; document.body.classList.toggle('cote', !!x.side); await G.setShot(x.shot); draw();
  if (neuf) { ap.classList.remove('on'); void ap.offsetWidth; } ap.classList.add('on'); G.settle();
});
on('apercu-img', ({ hwnd, img, live }) => { const i = d && d.cards.findIndex((c) => c.hwnd === hwnd); if (!d || i < 0) return; Object.assign(d.cards[i], { img: img || d.cards[i].img, live }); const e = ap.querySelector(`[data-i="${i}"] .vu`); if (!e) return; e.classList.toggle('vif', !!live); const m = e.querySelector('.im'); if (m && img) m.src = img; else e.innerHTML = vue(d.cards[i]); });
on('apercu-sur', (h) => { ap.querySelectorAll('.cd').forEach((e) => e.classList.toggle('sur', !!d && d.cards[+e.dataset.i].hwnd === h)); });
addEventListener('mousedown', (e) => {
  const m = e.target.closest('[data-m]'); if (m) return api('media', m.dataset.m).then((r) => { if (r && d) { d.media = r; const b = ap.querySelectorAll('footer button')[1]; if (b) b.innerHTML = icon(r.playing ? 'pause' : 'play', 17); } });
  const x = e.target.closest('[data-x]'), c = e.target.closest('.cd'); if (x) return api('apercu-do', { hwnd: d.cards[+x.dataset.x].hwnd, op: 'close' }); if (c) api('apercu-do', { hwnd: d.cards[+c.dataset.i].hwnd, op: e.button === 1 ? 'close' : 'open' });
});
api('pret');
