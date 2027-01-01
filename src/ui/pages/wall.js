import { addSon, Wall, Pace, quad, setWalls, timeOf, fixe } from '../lib/wall.js';
const cv = document.getElementById('gl'); let gl, wall, s, raf = 0, last = 0, dirty = true, pace, slow = 0, soft = 1;
const wake = () => { if (!raf) raf = requestAnimationFrame(loop); }, touch = () => { dirty = true; wake(); };
const init = () => { gl = cv.getContext('webgl2', { alpha: false, antialias: false, powerPreference: 'low-power' }); if (!gl) return; cv.style.visibility = ''; quad(gl); pace = new Pace(gl); wall = new Wall(gl); if (s) use(s); };
const use = (x) => { if (s && x.config.wallpaper.id !== s.config.wallpaper.id) soft = 1; s = x; if (!gl) return fixe(cv, s); wall.load(s.config.wallpaper, s.fileUrl, touch); touch(); };
cv.addEventListener('webglcontextlost', (e) => { e.preventDefault(); gl = null; if (s) fixe(cv, s); }); cv.addEventListener('webglcontextrestored', init);
addEventListener('resize', touch);
function loop(now) {
  raf = 0; if (!gl || !s) return;
  // Bureau caché ou image fixe : la boucle s'arrête, et repart au prochain changement
  const w = s.config.wallpaper, idle = s.hidden || s.covered || !wall.live || w.speed <= 0; wall.still(idle); if (idle && !dirty) return; wake(); if (pace.busy) return;
  // Carte graphique à la peine pendant plusieurs secondes : on dessine un peu moins fin plutôt que de ralentir le PC
  if (pace.ms > 34 && !idle) { if (!slow) slow = now; if (now - slow > 4000 && soft > 0.45) { soft *= 0.8; slow = 0; pace.ms = 20; } } else slow = 0;
  if (!dirty && (idle || now - last < 1000 / (s.eco ? Math.min(12, w.fps) : w.fps) - 3)) return;
  last = now; dirty = false;
  const q = devicePixelRatio * (w.kind === 'file' ? 1 : w.quality * soft), W = Math.round(innerWidth * q), H = Math.round(innerHeight * q);
  if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
  gl.viewport(0, 0, W, H); wall.draw(w, { screen: s.screen, off: { x: 0, y: 0 }, view: s.screen, t: timeOf(s.clock), clock: s.clock }); pace.mark();
}
const b = await window.nacre.call('boot'); setWalls(b.walls); init(); use(b.scene);
window.nacre.on('son', addSon); window.nacre.on('scene', use); window.nacre.on('config', (c) => use({ ...s, config: c }));
window.nacre.call('pret');
