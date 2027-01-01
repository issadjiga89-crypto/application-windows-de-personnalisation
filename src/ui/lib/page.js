import { Glass } from './glass.js';
import { setWalls, addSon } from './wall.js';
export const $ = (s, r = document) => r.querySelector(s);
export const api = (n, a) => window.nacre.call(n, a);
export const on = window.nacre.on;
export const store = { scene: null, boot: null, vu: true };
const theme = (s) => { const k = s.config.glass, r = document.documentElement; r.classList.toggle('light', k.tone === 'light' || (k.tone === 'auto' && !s.dark)); r.style.setProperty('--accent', k.accent); r.style.setProperty('--radius', k.radius + 'px'); };
/** Démarrage commun : état initial, thème, couche de verre. */
export async function start({ glass = true, scene, cap = 0 } = {}) {
  const b = (store.boot = await api('boot')); setWalls(b.walls);
  const g = glass ? new Glass($('#gl'), { cap }) : null;
  const apply = (s) => { store.scene = s; theme(s); g && g.setScene(s); scene && scene(s, g); };
  store.vu = b.vu !== false; if (g) g.vu = store.vu; on('son', addSon); on('vu', (v) => { store.vu = v; if (g) g.seen(v); });
  on('scene', apply); on('config', (c) => { if (store.scene) apply({ ...store.scene, config: c }); }); apply(b.scene);
  return { boot: b, glass: g };
}
