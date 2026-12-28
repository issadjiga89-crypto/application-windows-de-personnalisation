import { Wall, quad, setWalls, timeOf } from '../lib/wall.js';
const cv = document.getElementById('gl'); let gl, wall, s, last = 0, dirty = true, prev = 0, lag = 16, slow = 0, soft = 1;
const init = () => { gl = cv.getContext('webgl2', { alpha: false, antialias: false, powerPreference: 'low-power' }); quad(gl); wall = new Wall(gl); if (s) use(s); };
const use = (x) => { if (s && x.config.wallpaper.id !== s.config.wallpaper.id) soft = 1; s = x; dirty = true; wall.load(s.config.wallpaper, s.fileUrl, () => { dirty = true; }); };
cv.addEventListener('webglcontextlost', (e) => { e.preventDefault(); gl = null; }); cv.addEventListener('webglcontextrestored', init);
addEventListener('resize', () => { dirty = true; });
function loop(now) {
  requestAnimationFrame(loop); if (!gl || !s) return;
  // Carte graphique à la peine pendant plusieurs secondes : on dessine un peu moins fin plutôt que de ralentir le PC
  if (prev && now - prev < 400) { lag += (now - prev - lag) * 0.03; if (lag > 42 && !s.eco) { if (!slow) slow = now; if (now - slow > 4000 && soft > 0.55) { soft *= 0.82; slow = 0; lag = 20; } } else slow = 0; } prev = now;
  const w = s.config.wallpaper, idle = s.hidden || s.covered || !wall.live || w.speed <= 0;
  if (!dirty && (idle || now - last < 1000 / (s.eco ? Math.min(12, w.fps) : w.fps) - 3)) return;
  last = now; dirty = false;
  const q = devicePixelRatio * (w.kind === 'file' ? 1 : w.quality * soft), W = Math.round(innerWidth * q), H = Math.round(innerHeight * q);
  if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
  gl.viewport(0, 0, W, H); wall.draw(w, { screen: s.screen, off: { x: 0, y: 0 }, view: s.screen, t: timeOf(s.clock), clock: s.clock });
}
const b = await window.nacre.call('boot'); setWalls(b.walls); init(); use(b.scene);
window.nacre.on('scene', use); window.nacre.on('config', (c) => use({ ...s, config: c })); requestAnimationFrame(loop);
