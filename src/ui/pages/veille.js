import { $, api, on, start, store } from '../lib/page.js';
import { icon, esc } from '../lib/icons.js';
import { Wall, Pace, quad, timeOf, fixe } from '../lib/wall.js';
import { wx } from '../lib/widgets.js';
import { battery, batHtml } from '../lib/status.js';
const cv = $('#gl'); let gl, wall, pace, last = 0, dirty = true, bat = null, n = 0; const init = () => { gl = cv.getContext('webgl2', { alpha: false, antialias: false, powerPreference: 'low-power' }); if (!gl) return; cv.style.visibility = ''; quad(gl); pace = new Pace(gl); wall = new Wall(gl); }; init();
const { boot } = await start({ glass: false, scene: (s) => { dirty = true; if (!gl) return fixe(cv, s); wall && wall.load(s.config.wallpaper, s.fileUrl, () => { dirty = true; }); } }); const k = await api('veille-boot'); let apres = []; let media = k.media, meteo = null, notes = (boot.status || {}).notes || 0;
function loop(now) {
  requestAnimationFrame(loop); const s = store.scene; if (!gl || !s) return; const w = s.config.wallpaper; if (!dirty && (!wall.live || w.speed <= 0 || now - last < 1000 / Math.min(s.eco ? 10 : 24, w.fps) - 3)) return; if (pace.busy) return; last = now; dirty = false;
  const W = Math.round(innerWidth * devicePixelRatio * w.quality), H = Math.round(innerHeight * devicePixelRatio * w.quality); if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; } gl.viewport(0, 0, W, H); const v = { w: innerWidth, h: innerHeight }; wall.draw(w, { screen: v, off: { x: 0, y: 0 }, view: v, t: timeOf(s.clock), clock: s.clock }); pace.mark(); if (apres.length && (w.kind !== 'file' || wall.ready)) { const l = apres; apres = []; l.forEach((f) => f(cv)); }
}
requestAnimationFrame(loop); cv.addEventListener('webglcontextlost', (e) => { e.preventDefault(); gl = null; if (store.scene) fixe(cv, store.scene); }); cv.addEventListener('webglcontextrestored', () => { init(); dirty = true; });
const bye = () => api('veille-stop');
if (k.verrou) {
  // Écran de verrouillage de Nacre Pro : bouger la souris ne le ferme pas, on peut commander la musique
  await (await import('../../pro/ui/verrou.js')).default({ k, boot, api, on, store, icon, esc, wx, battery, batHtml, ouvre: bye, image: (f) => { apres.push(f); dirty = true; }, vivant: () => wall && wall.live, refaire: () => { dirty = true; } });
} else {
let html = ''; function draw() {
  const d = new Date(), h = d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit', hour12: !store.scene.config.bar.h24 }); if ($('#h').textContent !== h) { $('#h').textContent = h; $('#d').textContent = d.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' }); }
  const b = (meteo && !meteo.err ? `<div>${wx(meteo.code, meteo.day, 34)}<span>${meteo.t}°<small>${esc(meteo.city)}</small></span></div>` : '') + (media && media.title && media.playing ? `<div>${media.art ? `<img src="${esc(media.art)}" alt="">` : icon('music', 20)}<span>${esc(media.title)}<small>${esc(media.artist || '')}</small></span></div>` : '') + (bat ? `<div>${batHtml(bat)}<span>${Math.round(bat.level * 100)} %</span></div>` : '') + (notes ? `<div>${icon('bell', 20)}<span>${notes} notification${notes > 1 ? 's' : ''}</span></div>` : '');
  if (b !== html) { html = b; $('#b').innerHTML = b; }
  // L'affichage dérive très lentement, pour ménager l'écran
  if (n++ % 40 === 0) { const x = Math.sin(n / 90) * 14, y = Math.cos(n / 70) * 10; $('#v').style.transform = `translate(${x}px,${y}px)`; $('#b').style.transform = `translate(${-x}px,${y / 2}px)`; }
}
setInterval(draw, 1000); draw(); battery((x) => { bat = x; draw(); }); on('media', (m) => { media = m; draw(); }); on('status', (s) => { notes = s.notes || 0; draw(); }); if (k.city) { const f = () => api('feed', { kind: 'weather', arg: k.city }).then((v) => { meteo = v; draw(); setTimeout(f, !v || v.err ? 65000 : 900000); }); f(); }
let p0 = null; const t0 = Date.now(), stop = () => { if (Date.now() - t0 > 900) bye(); };
addEventListener('mousemove', (e) => { if (!p0 || Date.now() - t0 < 900) { p0 = { x: e.screenX, y: e.screenY }; return; } if (Math.hypot(e.screenX - p0.x, e.screenY - p0.y) > 14) stop(); }); for (const ev of ['mousedown', 'keydown', 'wheel', 'touchstart']) addEventListener(ev, stop);
}
on('bye', () => document.body.classList.add('bye')); api('pret');
