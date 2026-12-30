import { $, on, start } from '../lib/page.js';
const { glass: G } = await start(), s = $('#snap');
on('snap', (d) => { G.settle(); if (!d) return void s.classList.remove('on'); s.innerHTML = d.boxes.map((l, i) => l.map((r, j) => `<i class="${d.hot && d.hot[0] === i && d.hot[1] === j ? 'hot' : ''}" style="left:${r.x}px;top:${r.y}px;width:${r.w}px;height:${r.h}px"></i>`).join('')).join(''); s.classList.add('on'); });
window.nacre.call('pret');
