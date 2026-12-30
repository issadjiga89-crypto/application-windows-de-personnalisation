// La fenêtre est découpée en bandes aspirées vers son icône du dock, le long d'une courbe.
const cv = document.getElementById('fx'), x = cv.getContext('2d'); let job, img;
const ease = (t) => (t < 0 ? 0 : t > 1 ? 1 : t * t * (3 - 2 * t)), mix = (a, b, t) => a + (b - a) * t;
function draw(k) {
  const { from: f, to: t, side } = job; x.clearRect(0, 0, innerWidth, innerHeight);
  const vert = side !== 'left' && side !== 'right', L = vert ? f.h : f.w, bend = ease(k / 0.42), slide = ease((k - 0.2) / 0.8), N = Math.max(24, Math.min(220, Math.round(L / 3)));
  // u : position le long du trajet (0 = bord éloigné de l'icône, 1 = icône)
  const a0 = vert ? f.y : side === 'left' ? f.x + f.w : f.x, a1 = vert ? t.y + t.h * 0.5 : t.x + t.w * 0.5, dir = Math.sign(a1 - a0) || 1, span = Math.abs(a1 - a0);
  x.globalAlpha = 1 - ease((k - 0.88) / 0.12);
  for (let i = 0; i < N; i++) {
    const s0 = i / N, s1 = (i + 1) / N, p = (s) => { const q = (s * L) / span; return mix(q, Math.min(1, q + (1.02 - 0) * 1), slide) * span; };
    const d0 = p(s0), d1 = p(s1); if (d0 >= span) break; const u = Math.min(1, d0 / span), pinch = bend * ease(u * 1.02);
    if (vert) { const l = mix(f.x, t.x, pinch), w = mix(f.w, t.w, pinch); x.drawImage(img, 0, s0 * img.height, img.width, img.height / N, l, a0 + dir * d0, w, Math.max(1, d1 - d0 + 0.8)); }
    else { const l = mix(f.y, t.y, pinch), h = mix(f.h, t.h, pinch), sx = side === 'left' ? 1 - s1 : s0; x.drawImage(img, sx * img.width, 0, img.width / N, img.height, side === 'left' ? a0 - d1 : a0 + d0, l, Math.max(1, d1 - d0 + 0.8), h); }
  }
  x.globalAlpha = 1;
}
window.nacre.on('fx', async (j) => {
  job = j; const d = Math.min(devicePixelRatio, 1.5); cv.width = innerWidth * d; cv.height = innerHeight * d; x.setTransform(d, 0, 0, d, 0, 0);
  img = new Image(); img.src = j.img; try { await img.decode(); } catch { return window.nacre.call('fx', 'ready'); }
  draw(j.dir > 0 ? 0 : 1); requestAnimationFrame(() => requestAnimationFrame(() => window.nacre.call('fx', 'ready')));
});
window.nacre.on('fx-go', () => {
  const T = 460 / (job.speed || 1), t0 = performance.now(), dir = job.dir;
  const f = (n) => { const k = Math.min(1, (n - t0) / T); draw(dir > 0 ? k : 1 - k); if (k < 1) return requestAnimationFrame(f); if (dir > 0) x.clearRect(0, 0, innerWidth, innerHeight); window.nacre.call('fx', 'done'); }; requestAnimationFrame(f);
});
window.nacreFx = { set: (j, i) => { job = j; img = i; }, draw };
window.nacre.call('pret');
