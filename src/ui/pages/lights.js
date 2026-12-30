import { icon } from '../lib/icons.js';
const l = document.getElementById('lights');
l.innerHTML = [['min', '#f8bc3a', 'minus'], ['max', '#43c755', 'plus'], ['close', '#f8605a', 'close']].map(([k, c, i]) => `<button data-k="${k}" style="background:${c}">${icon(i, 11, 3)}</button>`).join('');
// À l'appui, comme le dock : la fenêtre des pastilles peut être replacée avant que la souris ne se relâche
l.onmousedown = (e) => { const b = e.target.closest('button'); if (b && !e.button) window.nacre.call('lights', b.dataset.k); };
window.nacre.on('lights', (d) => { l.style.background = d.color; for (const k of ['min', 'max']) l.querySelector(`[data-k=${k}]`).classList.toggle('no', !d[k]); });
window.nacre.call('pret');
