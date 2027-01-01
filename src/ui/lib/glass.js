import { Wall, Pace, program, quad, timeOf } from './wall.js';

const VS = `#version 300 es
in vec2 aP; uniform vec4 uBox; uniform vec2 uWin; out vec2 px;
void main(){ px=uBox.xy+(aP*.5+.5)*uBox.zw; vec2 n=px/uWin*2.-1.; gl_Position=vec4(n.x,-n.y,0.,1.); }`;
// Lentille en verre : bord biseauté qui dévie la lumière, dispersion des couleurs, dépoli et liseré.
const FS = `#version 300 es
precision highp float;
uniform sampler2D uBg; uniform vec2 uWin; uniform vec4 uRect; uniform float uRad,uBlur,uRef,uAb,uRim,uTint,uAlpha,uShadow,uLod,uFlat,uClear; uniform vec3 uTone; uniform float uPad; uniform vec2 uLim;
in vec2 px; out vec4 o;
float sd(vec2 p){ vec2 h=uRect.zw*.5, q=abs(p-uRect.xy-h)-h+uRad; return length(max(q,0.))+min(max(q.x,q.y),0.)-uRad; }
vec3 bg(vec2 p){ vec2 u=(p+uPad)/(uWin+2.*uPad); u.y=1.-u.y; if(uBlur<.02) return textureLod(uBg,u,0.).rgb;
  float l=uBlur*uLod; vec2 s=exp2(l)*.85/vec2(textureSize(uBg,0)); vec3 c=textureLod(uBg,u,l).rgb*.25;
  for(int i=0;i<6;i++){ float a=float(i)*1.0472+.4; c+=textureLod(uBg,u+vec2(cos(a),sin(a))*s,l).rgb*.125; } return c; }
void main(){
  float d=sd(px); vec2 e=vec2(.75,0.); vec2 n=vec2(sd(px+e.xy)-sd(px-e.xy),sd(px+e.yx)-sd(px-e.yx)); n/=max(length(n),1e-4);
  float aa=1.-smoothstep(-.6,.6,d);
  float sh=uShadow*.42*exp(-max(d+2.,0.)*.085)*smoothstep(uPad*1.1,0.,d);
  if(d>.7){ float dy=sd(px-vec2(0.,5.)); sh=uShadow*.4*exp(-max(dy,0.)*.1)*(1.-smoothstep(20.,38.,d)); vec2 b=min(px,uWin-px); sh*=smoothstep(0.,16.,min(b.x,b.y)); o=vec4(0.,0.,0.,sh)*uAlpha; return; }
  float bz=min(min(uRect.z,uRect.w)*.5,mix(26.,34.,uClear)), h=clamp(1.+d/bz,0.,1.); float bend=(1.-sqrt(max(0.,1.-h*h)))*uRef*(1.-uFlat);
  vec2 off=-n*bend*bz*2.1; vec3 c;
  if(uAb>.01&&bend>.02) c=vec3(bg(px+off*(1.+uAb*.34)).r,bg(px+off).g,bg(px+off*(1.-uAb*.34)).b); else c=bg(px+off);
  float l=dot(c,vec3(.299,.587,.114)); c=mix(vec3(l),c,1.12); float gy=clamp((px.y-uRect.y)/max(uRect.w,1.),0.,1.); c=mix(c,uTone*(uTone.r>.5||uClear>.5?mix(1.,.95,gy):mix(1.75,.7,gy)),uTint);
  // Lisibilité : le verre ne se charge que là où le texte se perdrait, et reste transparent partout ailleurs
  l=dot(c,vec3(.299,.587,.114)); c=mix(c,uTone*1.3,clamp((l-uLim.y)/max(l,.01),0.,1.)); c=mix(c,vec3(1.),clamp((uLim.x-l)/max(1.-l,.01),0.,1.));
  c+=(1.-uFlat)*mix(.035,.05,uClear)*(1.-gy)*(1.-gy);
  vec2 L=normalize(vec2(-.5,-.86)); float li=dot(n,L); float line=smoothstep(-1.9,-.7,d)*aa;
  c+=uRim*(1.-uFlat)*(line*(.24+.34*pow(max(li,0.),1.4)+.14*pow(max(-li,0.),2.))+.05*pow(h,3.)*(.35+.65*max(li,0.)));
  o=vec4(c*aa,aa+sh*(1.-aa))*uAlpha;
}`;

/**
 * Couche de verre d'une fenêtre. Tout élément portant l'attribut data-glass devient une plaque de verre ;
 * position, taille, arrondi et opacité sont relus à chaque image, les animations CSS suivent donc d'elles-mêmes.
 */
export class Glass {
  constructor(canvas, { host = document.body, wallpaper = false, map, cap = 0 } = {}) {
    this.cap = cap; // images par seconde maximum : les widgets n'ont pas besoin de plus
    this.cv = canvas; this.host = host; this.full = wallpaper; this.map = map; this.on = true; this.last = 0; this.raf = 0; this.loop = this.loop.bind(this);
    this.vu = true; this.repos = false; this.vide = false; // fenêtre montrée ; bloc rentré hors de l'écran ; aucune plaque à dessiner
    this.end = new AbortController(); const o = { signal: this.end.signal }; // tout est débranché en une fois quand le bloc disparaît
    canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); this.gl = null; document.documentElement.classList.remove('verre'); }, o);
    canvas.addEventListener('webglcontextrestored', () => this.init(), o);
    // Une animation peut finir après la dernière image dessinée (PC lent) : on redessine alors une fois de plus
    for (const ev of ['animationend', 'transitionend']) document.addEventListener(ev, () => { this.dirty = true; }, o);
    document.addEventListener('visibilitychange', () => { this.settle(); }, o);
    this.init();
  }
  /** Quelque chose a changé : la boucle repart. Au repos elle est arrêtée, et ne coûte plus rien. */
  set dirty(v) { this.todo = v; if (v) { this.vide = false; this.wake(); } }
  get dirty() { return this.todo; }
  wake() { if (!this.raf && this.on) this.raf = requestAnimationFrame(this.loop); }
  /** Fenêtre montrée ou cachée. */
  seen(v) { this.vu = v; this.dirty = true; }
  /** Libère la carte graphique : le navigateur n'accepte qu'un petit nombre de surfaces à la fois. */
  dispose() {
    this.on = false; this.end.abort(); const gl = this.gl; this.gl = null; if (!gl) return;
    this.wall.load({ kind: 'shader' }, ''); for (const t of [this.tex, this.lt, this.wall.tex]) if (t) gl.deleteTexture(t);
    this.cv.width = this.cv.height = 1; gl.getExtension('WEBGL_lose_context')?.loseContext(); this.wall = this.pace = this.g = this.copy = this.shot = null;
  }
  init() {
    const gl = (this.gl = this.cv.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: false, powerPreference: 'low-power' }));
    if (!gl) return; quad(gl); this.pace = new Pace(gl); this.wall = new Wall(gl); this.lt = null; this.warm = null; this.g = program(gl, VS, FS); this.url = null;
    this.fb = gl.createFramebuffer(); this.tex = gl.createTexture(); this.tw = 0; this.dirty = true;
    if (this.full) this.copy = program(gl, `#version 300 es
in vec2 aP; out vec2 u; void main(){u=aP*.5+.5;gl_Position=vec4(aP,0.,1.);}`, `#version 300 es
precision highp float; uniform sampler2D uBg; uniform vec2 uWin; uniform float uPad; in vec2 u; out vec4 o; void main(){ o=vec4(textureLod(uBg,(u*uWin+uPad)/(uWin+2.*uPad),0.).rgb,1.); }`);
    if (this.scene) this.setScene(this.scene);
  }
  setScene(s) {
    this.scene = s; this.dirty = true;
    if (this.gl) this.wall.load(s.config.wallpaper, s.fileUrl, () => { this.dirty = true; });
    // Compile le fond à l'avance : la première ouverture est ainsi immédiate
    const id = s.config.wallpaper.kind + s.config.wallpaper.id; if (this.gl && !this.full && id !== this.warm) { this.warm = id; const chauffe = () => (this.gl && this.busy ? setTimeout(chauffe, 120) : this.luma()); setTimeout(chauffe, 60); }
  }
  /** Image de l'écran à placer derrière le verre (null = fond vivant). */
  setShot(url) {
    const n = (this.shotN = (this.shotN || 0) + 1); // une image encore en chargement ne doit pas remplacer une plus récente
    if (!url) { this.shot = null; this.dirty = true; return Promise.resolve(); }
    return new Promise((r) => { const i = new Image(); i.onload = () => { if (n !== this.shotN) return r(); this.shot = i; this.shotNew = true; this.dirty = true; r(); }; i.onerror = () => { if (n === this.shotN) { this.shot = null; this.dirty = true; } r(); }; i.src = url; });
  }
  /** Redessine plusieurs fois après une ouverture, quelle que soit la vitesse de la machine. */
  settle() { this.kick(500); for (const t of [120, 350, 800, 1600]) setTimeout(() => { this.dirty = true; }, t); }
  kick(ms = 400) { this.until = Math.max(this.until || 0, performance.now() + ms); this.vide = false; this.wake(); }
  loop(now) {
    this.raf = 0; const s = this.scene; if (!this.gl || !s || !this.on) return;
    const w = s.config.wallpaper, moving = now < (this.until || 0), live = this.vu && !this.repos && !this.vide && !this.shot && this.wall.live && !s.hidden && w.speed > 0 && !(this.cap && s.covered);
    // Le fond simple ne s'efface que lorsque le verre est vraiment à l'écran
    const libre = !this.pace.busy; if (libre && this.due) { this.due = false; document.documentElement.classList.add('verre'); }
    this.wall.still(!live && !(moving && !this.shot)); if (!this.dirty && !moving && !live && !this.due) return; this.wake();
    const fps = moving ? (this.cap ? 30 : 60) : this.cap ? (s.eco ? Math.min(8, w.fps) : Math.min(this.cap, w.fps)) : s.eco ? Math.min(12, w.fps) : w.fps;
    if (!libre || !(this.dirty || ((moving || live) && now - this.last >= 1000 / fps - 3))) return;
    this.last = now; this.dirty = false; this.render(); this.pace.mark();
  }
  /** Vrai si la carte graphique travaille encore : lire l'image maintenant ferait attendre toute la page. */
  get busy() { return !this.gl || this.pace.busy; }
  /** Luminosité moyenne (0..1) du fond derrière la fenêtre, ou derrière une partie `r` de celle-ci. */
  luma(r) {
    const gl = this.gl, s = this.scene; if (!gl || !s) return 0;
    if (this.shot) { // une fenêtre est derrière : c'est elle qu'on mesure
      const i = this.shot, kx = i.naturalWidth / innerWidth, ky = i.naturalHeight / innerHeight, b = r || { x: 0, y: 0, w: innerWidth, h: innerHeight }, c = new OffscreenCanvas(24, 24), x = c.getContext('2d', { willReadFrequently: true });
      x.drawImage(i, b.x * kx, b.y * ky, b.w * kx, b.h * ky, 0, 0, 24, 24); const p = x.getImageData(0, 0, 24, 24).data; let v = 0; for (let j = 0; j < p.length; j += 4) v += p[j] * 0.299 + p[j + 1] * 0.587 + p[j + 2] * 0.114; return v / 576 / 255;
    }
    if (!this.lt) { this.lt = gl.createTexture(); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.lt); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 32, 2, 0, gl.RGBA, gl.UNSIGNED_BYTE, null); this.lf = gl.createFramebuffer(); }
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.lf); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.lt, 0); gl.viewport(0, 0, 32, 2); gl.disable(gl.BLEND);
    this.wall.draw(s.config.wallpaper, { screen: s.screen, off: r ? { x: s.off.x + r.x, y: s.off.y + r.y } : s.off, view: r ? { w: r.w, h: r.h } : s.size, t: timeOf(s.clock), clock: s.clock });
    const d = new Uint8Array(256); gl.readPixels(0, 0, 32, 2, gl.RGBA, gl.UNSIGNED_BYTE, d); gl.bindFramebuffer(gl.FRAMEBUFFER, null); this.dirty = true;
    let v = 0; for (let i = 0; i < 256; i += 4) v += d[i] * 0.299 + d[i + 1] * 0.587 + d[i + 2] * 0.114; return v / 64 / 255;
  }
  render() {
    const gl = this.gl, s = this.scene, k = s.config.glass, dpr = devicePixelRatio || 1, box = this.host === document.body ? { left: 0, top: 0, width: innerWidth, height: innerHeight } : this.host.getBoundingClientRect();
    const W = box.width, H = box.height; if (W < 2 || H < 2) return;
    const cw = Math.round(W * dpr), ch = Math.round(H * dpr);
    if (this.cv.width !== cw || this.cv.height !== ch) { this.cv.width = cw; this.cv.height = ch; }
    const els = [...this.host.querySelectorAll('[data-glass]')].map((e) => {
      const r = e.getBoundingClientRect(); if (r.width < 2 || r.height < 2) return null;
      let a = 1; for (let n = e; n && n !== this.host; n = n.parentElement) { const c = getComputedStyle(n); if (c.display === 'none' || c.visibility === 'hidden') return null; a *= +c.opacity; }
      if (a < 0.01) return null; const cs = getComputedStyle(e), sc = r.width / (e.offsetWidth || r.width);
      return { x: r.left - box.left, y: r.top - box.top, w: r.width, h: r.height, rad: Math.min((parseFloat(cs.borderTopLeftRadius) || 0) * sc, r.width / 2, r.height / 2), a, kind: e.dataset.glass, ink: e.closest('.enc, .bla')?.classList.contains('enc') ? 1 : 0 };
    }).filter(Boolean);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, cw, ch); gl.clearColor(0, 0, 0, 0); gl.disable(gl.BLEND);
    if (!els.length && !this.full) { gl.clear(gl.COLOR_BUFFER_BIT); this.vide = true; return; }
    this.due = els.length > 0;
    // 1. Le fond, rendu avec une marge pour que la réfraction ait de la matière au-delà des bords
    const pad = 40, q = (this.shot ? 1 : this.cap ? 0.75 : Math.max(0.5, s.config.wallpaper.quality)) * Math.min(dpr, 1.5), tw = Math.max(8, Math.round((W + pad * 2) * q)), th = Math.max(8, Math.round((H + pad * 2) * q));
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.tex);
    if (tw !== this.tw || th !== this.th || this.wasShot !== !!this.shot || this.shotNew) {
      this.tw = tw; this.th = th; this.wasShot = !!this.shot; this.shotNew = false;
      if (this.shot) {
        const c = document.createElement('canvas'); c.width = tw; c.height = th; const x = c.getContext('2d'); const p = pad * q; x.drawImage(this.shot, p, p, tw - 2 * p, th - 2 * p);
        x.globalCompositeOperation = 'destination-over'; x.drawImage(this.shot, 0, 0, tw, th);
        gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
        gl.generateMipmap(gl.TEXTURE_2D);
      } else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, tw, th, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      for (const [a, b] of [[gl.TEXTURE_WRAP_S, gl.MIRRORED_REPEAT], [gl.TEXTURE_WRAP_T, gl.MIRRORED_REPEAT], [gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR]]) gl.texParameteri(gl.TEXTURE_2D, a, b);
    }
    if (!this.shot) {
      const m = this.map ? this.map(W, H) : { screen: s.screen, off: s.off, view: { w: W, h: H } }, rx = m.view.w / W, ry = m.view.h / H;
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.tex, 0); gl.viewport(0, 0, tw, th);
      // Seules les zones réellement vitrées sont calculées : le coût reste minime
      if (!this.full) {
        // Widgets : chaque plaque est calculée à part, au lieu du grand rectangle qui les contient toutes
        if (this.cap) this.zones = els.map((e) => [Math.floor((e.x - 30 + pad) * q), Math.floor((H - e.y - e.h - 30 + pad) * q), Math.ceil((e.w + 60) * q), Math.ceil((e.h + 60) * q)]);
        let x0 = 1e9, y0 = 1e9, x1 = 0, y1 = 0; for (const e of els) { x0 = Math.min(x0, e.x); y0 = Math.min(y0, e.y); x1 = Math.max(x1, e.x + e.w); y1 = Math.max(y1, e.y + e.h); }
        gl.enable(gl.SCISSOR_TEST); gl.scissor(Math.floor((x0 - 30 + pad) * q), Math.floor((H - y1 - 30 + pad) * q), Math.ceil((x1 - x0 + 60) * q), Math.ceil((y1 - y0 + 60) * q));
      }
      const at = { screen: m.screen, off: { x: m.off.x - pad * rx, y: m.off.y - pad * ry }, view: { w: m.view.w + 2 * pad * rx, h: m.view.h + 2 * pad * ry }, t: timeOf(s.clock), clock: s.clock };
      if (this.cap && this.zones && this.zones.length < 14) for (const z of this.zones) { gl.scissor(...z); this.wall.draw(s.config.wallpaper, at); } else this.wall.draw(s.config.wallpaper, at);
      gl.disable(gl.SCISSOR_TEST); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, cw, ch);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.tex); gl.generateMipmap(gl.TEXTURE_2D);
    }
    gl.clear(gl.COLOR_BUFFER_BIT);
    if (this.full) { gl.useProgram(this.copy.p); gl.uniform1i(this.copy.u.uBg, 0); gl.uniform2f(this.copy.u.uWin, W, H); gl.uniform1f(this.copy.u.uPad, pad); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); }
    // 2. Les plaques de verre
    const { p, u } = this.g, light = k.tone === 'light' || (k.tone === 'auto' && !s.dark);
    const tint = light ? 0.42 + k.tint * 0.58 : k.tint; // le texte sombre exige un verre plus laiteux
    const tone = light ? [0.985, 0.99, 1] : s.tone ? s.tone : k.tone === 'blue' ? [0.035, 0.1, 0.23] : [0.035, 0.035, 0.05];
    gl.useProgram(p); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.uniform1i(u.uBg, 0); gl.uniform2f(u.uWin, W, H); gl.uniform1f(u.uPad, pad); gl.uniform3f(u.uTone, ...tone);
    gl.uniform1f(u.uLod, 5.2 + Math.log2(q)); gl.uniform1f(u.uAb, k.aberration);
    for (const e of els) {
      const net = e.kind === 'net', clear = net || e.kind === 'clair', pan = e.kind === 'pan', veil = e.kind === 'veil', bar = e.kind === 'bar', small = e.kind === 'soft' || pan, ex = veil || bar ? 0 : 40;
      gl.uniform4f(u.uBox, e.x - ex, e.y - ex, e.w + 2 * ex, e.h + 2 * ex); gl.uniform4f(u.uRect, e.x, e.y, e.w, e.h); gl.uniform1f(u.uRad, veil || bar ? 0 : e.rad);
      gl.uniform1f(u.uBlur, veil ? 0.95 : small ? Math.max(0.62, k.blur) : k.blur); gl.uniform1f(u.uRef, k.refraction * 1.25); gl.uniform1f(u.uRim, k.rim); gl.uniform1f(u.uFlat, veil || bar ? 1 : 0);
      gl.uniform1f(u.uTint, veil ? 0.38 : small ? Math.min(0.92, tint + 0.24) : tint); gl.uniform1f(u.uAlpha, e.a); gl.uniform1f(u.uShadow, veil || bar ? 0 : k.shadow);
      gl.uniform2f(u.uLim, light ? 0.6 : 0, light || veil ? 2 : small ? 0.42 : 0.54); if (pan) gl.uniform1f(u.uTint, 0.84); gl.uniform1f(u.uClear, clear ? 1 : 0);
      // Verre clair : presque pas de teinte ni de flou, tout se joue sur les bords. Le voile suit la couleur du texte.
      if (clear) { gl.uniform2f(u.uLim, e.ink ? 0.6 : 0, e.ink ? 2 : 0.5); const photo = s.config.wallpaper.kind === 'file' ? 1 : 0; gl.uniform1f(u.uBlur, (photo ? 0.06 : 0.02) + k.blur * 0.3); gl.uniform1f(u.uRef, 0.5 + k.refraction * 1.3); gl.uniform1f(u.uAb, Math.max(0.3, k.aberration)); gl.uniform1f(u.uRim, Math.max(0.72, k.rim)); gl.uniform1f(u.uShadow, k.shadow * 0.3); gl.uniform1f(u.uTint, Math.min(0.6, (s.tone ? 0.17 : e.ink ? 0.09 + photo * 0.13 : 0.05 + photo * 0.09) * (0.4 + k.tint * 4.3))); gl.uniform3f(u.uTone, ...(s.tone || (e.ink ? [1, 1, 1] : [0.03, 0.08, 0.17])));
        // Menu démarrer : aussi clair que les widgets, mais plus dépoli, car il porte beaucoup de texte
        if (net) { gl.uniform1f(u.uBlur, this.shot ? 0.92 : 0.3 + k.blur * 0.4); if (this.shot) gl.uniform1f(u.uTint, e.ink ? 0.42 : 0.3); gl.uniform1f(u.uShadow, k.shadow * 0.8); gl.uniform2f(u.uLim, e.ink ? 0.68 : 0, e.ink ? 2 : 0.44); } }
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      if (clear) { gl.uniform1f(u.uAb, k.aberration); gl.uniform3f(u.uTone, ...tone); }
    }
  }
}
