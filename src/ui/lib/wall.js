import { source, VERT, SHADERS } from './shaders.js';

export const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
export const timeOf = (clock) => clock.base + ((Date.now() - clock.at) / 1000) * clock.speed;

export function program(gl, vs, fs) {
  const p = gl.createProgram();
  for (const [t, s] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
    const sh = gl.createShader(t); gl.shaderSource(sh, s); gl.compileShader(sh); gl.attachShader(p, sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS) && !gl.isContextLost()) console.error('shader', gl.getShaderInfoLog(sh));
  }
  gl.bindAttribLocation(p, 0, 'aP'); gl.linkProgram(p);
  const u = {}; const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS) || 0;
  for (let i = 0; i < n; i++) { const x = gl.getActiveUniform(p, i).name; u[x.replace('[0]', '')] = gl.getUniformLocation(p, x); }
  return { p, u };
}
export function quad(gl) {
  const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
}

/**
 * Une seule image à la fois : tant que la carte graphique n'a pas fini la précédente, on n'en demande pas d'autre.
 * Sans cela, une carte lente accumule du retard et la page entière finit par attendre. `ms` : temps réel d'une image.
 */
export class Pace {
  constructor(gl) { this.gl = gl; this.s = null; this.ms = 0; }
  get busy() {
    if (!this.s) return false; const gl = this.gl, t = performance.now() - this.at;
    if (gl.getSyncParameter(this.s, gl.SYNC_STATUS) !== gl.SIGNALED && t < 4000) return true;
    gl.deleteSync(this.s); this.s = null; this.ms += (t - this.ms) * 0.12; return false;
  }
  mark() { const gl = this.gl; if (this.s) gl.deleteSync(this.s); this.s = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0); this.at = performance.now(); gl.flush(); }
}

/** Niveaux du son, du plus récent au plus ancien, pour les fonds qui suivent la musique. */
const SON = new Float32Array(48); let sonAt = -1e9;
export const addSon = (l) => { sonAt = performance.now(); for (const v of l) { SON.copyWithin(1, 0, 47); SON[0] = Math.max(Math.pow(Math.min(1, v), 0.7), SON[1] * 0.72); } };
const calme = new Float32Array(48), niveaux = (t) => { const k = Math.min(1, Math.max(0, (performance.now() - sonAt - 700) / 1800)); if (k <= 0) return SON; for (let i = 0; i < 48; i++) calme[i] = SON[i] * (1 - k) + k * (0.13 + 0.07 * Math.sin(t * 1.1 - i * 0.33) + 0.04 * Math.sin(t * 0.63 + i * 0.57)); return calme; };
let walls = [];
export const setWalls = (w) => { walls = w; for (const x of w) if (x.glsl) SHADERS[x.id] = x.glsl; };
export const palette = (w) => {
  const def = walls.find((x) => x.id === w.id) || walls[0];
  const p = Array.isArray(w.palette) && w.palette.length === 5 ? w.palette : def ? def.palettes[0][1] : ['#111111', '#333333', '#666666', '#999999', '#ffffff'];
  return p.flatMap(hex);
};

/** Sans 3D (carte ancienne, bureau à distance, pilote qui redémarre) : le même fond en image fixe, jamais un écran noir. */
export function fixe(cv, s) {
  const w = s.config.wallpaper, d = walls.find((x) => x.id === w.id), url = w.kind === 'file' ? s.fileUrl : '', film = /\.(mp4|webm|mkv|mov)$/i.test(url), b = document.body; cv.style.visibility = 'hidden';
  let v = document.getElementById('film'); if (!film) { if (v) v.remove(); } else { if (!v) { v = document.createElement('video'); v.id = 'film'; v.muted = v.loop = v.autoplay = true; v.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;object-fit:cover'; b.prepend(v); } if (v.src !== url) v.src = url; }
  const p = w.palette || (d ? d.palettes[0][1] : ['#0a1630', '#16305e', '#2f5fae']);
  b.style.background = url && !film ? `url("${url.replace(/["\\]/g, encodeURIComponent)}") center/cover, #07050d` : `${d && !d.pro && !w.palette ? `url("../thumbs/${d.id}.jpg") center/cover, ` : ''}linear-gradient(160deg, ${p.join(', ')})`;
}

/** Dessine le fond choisi dans le framebuffer courant, cadré sur une portion d'écran. */
export class Wall {
  constructor(gl) { this.gl = gl; this.progs = {}; this.tex = null; this.size = [1, 1]; this.url = ''; this.ready = false; }
  /** Vrai si l'image change d'elle-même au fil du temps. */
  get live() { return !this.url || !!this.video; }
  load(w, url, onReady) {
    const want = w.kind === 'file' ? url : '';
    if (want === this.url) return;
    this.url = want; this.ready = false; if (this.video) { this.video.pause(); this.video.removeAttribute('src'); this.video.load(); this.video = null; } if (!want) return;
    const el = /\.(mp4|webm|mkv|mov)$/i.test(want) ? document.createElement('video') : new Image();
    const ok = () => { if (this.url !== want) return; this.size = [el.videoWidth || el.naturalWidth, el.videoHeight || el.naturalHeight]; this.ready = true; if (el.tagName !== 'VIDEO') this.upload(el); onReady && onReady(); };
    el.onerror = () => { if (this.url === want) { this.failed = true; onReady && onReady(); } }; this.failed = false;
    if (el.tagName === 'VIDEO') { el.muted = el.loop = el.playsInline = true; el.onloadeddata = ok; el.src = want; el.play().catch(() => {}); this.video = el; }
    else { el.onload = ok; el.src = want; }
  }
  /** Au repos, la vidéo s'arrête aussi : inutile de la décoder pour rien. */
  still(v) { const d = this.video; if (!d || d.paused === v) return; if (v) d.pause(); else d.play().catch(() => {}); }
  upload(el) {
    const gl = this.gl; if (!this.tex) this.tex = gl.createTexture();
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, el);
    for (const [k, v] of [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MIN_FILTER, gl.LINEAR]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
  }
  draw(w, { screen, off, view, t, clock }) {
    const gl = this.gl, file = w.kind === 'file' && this.ready, id = file ? 'image' : SHADERS[w.id] ? w.id : 'soie';
    const g = this.progs[id] || (this.progs[id] = program(gl, VERT, source(id)));
    gl.useProgram(g.p);
    if (file) {
      if (this.video) {
        // Toutes les fenêtres suivent la même horloge : la vidéo reste raccord derrière le verre
        const d = this.video.duration; if (d > 0 && clock) { const want = t % d, gap = Math.abs(this.video.currentTime - want); if (gap > 0.35 && gap < d - 0.35 && !this.video.seeking) this.video.currentTime = want; this.video.playbackRate = Math.max(0.1, Math.min(4, clock.speed || 1)); }
        this.upload(this.video);
      }
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.tex); gl.uniform1i(g.u.uImg, 0); gl.uniform2f(g.u.uImgSize, ...this.size);
    }
    gl.uniform2f(g.u.uScreen, screen.w, screen.h); gl.uniform2f(g.u.uOff, off.x, off.y); gl.uniform2f(g.u.uView, view.w, view.h);
    if (g.u.uT) gl.uniform1f(g.u.uT, t); if (g.u.P) gl.uniform3fv(g.u.P, palette(w)); if (g.u.uS) gl.uniform1fv(g.u.uS, niveaux(t));
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }
}
