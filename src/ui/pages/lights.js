import { icon } from '../lib/icons.js';
const l = document.getElementById('lights');
l.innerHTML = [['min', '#f8bc3a', 'minus'], ['max', '#43c755', 'plus'], ['close', '#f8605a', 'close']].map(([k, c, i]) => `<button data-k="${k}" style="background:${c}">${icon(i, 11, 3)}</button>`).join('');
l.onclick = (e) => { const b = e.target.closest('button'); if (b) window.nacre.call('lights', b.dataset.k); };
window.nacre.on('lights', (d) => { l.style.background = d.color; for (const k of ['min', 'max']) l.querySelector(`[data-k=${k}]`).classList.toggle('no', !d[k]); });
