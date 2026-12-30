import { $, on, start } from '../lib/page.js';
import { icon, esc } from '../lib/icons.js';
const { glass: G } = await start(), h = $('#hud');
on('hud', (d) => { G.kick(500); if (!d) return void h.classList.remove('on'); h.innerHTML = icon(d.icon, 22) + ('value' in d ? `<span class="tr"><i style="width:${d.value}%"></i></span><em>${d.value}</em>` : `<span><b>${esc(d.text)}</b>${d.sub ? `<small>${esc(d.sub)}</small>` : ''}</span>`); requestAnimationFrame(() => h.classList.add('on')); });
window.nacre.call('pret');
