'use strict';
const test = require('node:test'); const assert = require('node:assert'); const fs = require('fs'); const os = require('os'); const path = require('path');
const { calc, score, isUrl } = require('../src/main/search'); const { merge, patch, DEFAULTS, Config } = require('../src/main/config'); const { ACTIONS } = require('../src/main/actions');
test('calculatrice', () => {
  for (const [q, v] of [['2+3*4', 14], ['(2+3)*4', 20], ['89,90 - 15%', 76.415], ['100+10%', 110], ['200*10%', 20], ['2^3^2', 512], ['-2^2', -4], ['racine(16)×2', 8], ['10/4', 2.5], ['0,1+0,2', 0.3], ['2*-3', -6]]) assert.equal(calc(q), v, q);
  for (const q of ['spotify', '12', '1/0', '2+', 'process.exit()', '3d-builds', '(1', '', '-5']) assert.equal(calc(q), null, q);
});
test('recherche', () => {
  assert.ok(score('spo', 'Spotify') > score('spo', 'Disque Spotless')); assert.ok(score('vsc', 'Visual Studio Code') > 60); assert.ok(score('ecran', 'Écran') === 100); assert.equal(score('zzz', 'Spotify'), 0);
  assert.ok(isUrl('youtube.com')); assert.ok(isUrl('https://a.b/c')); assert.ok(!isUrl('bonjour tout le monde')); assert.ok(!isUrl('note.docx'));
});
test('réglages : types invalides écartés, valeurs manquantes complétées', () => {
  const m = merge(DEFAULTS, { dock: { size: 'grand', gap: 12, pins: [{ id: 'x' }] }, shortcuts: 'non', inconnu: 1 });
  assert.equal(m.dock.size, DEFAULTS.dock.size); assert.equal(m.dock.gap, 12); assert.deepEqual(m.dock.pins, [{ id: 'x' }]); assert.ok(Array.isArray(m.shortcuts)); assert.ok(!('inconnu' in m));
  assert.equal(patch(m, { dock: { gap: 3 } }).dock.pins.length, 1); patch({}, JSON.parse('{"__proto__":{"a":1}}')); assert.equal({}.a, undefined);
});
test('réglages : un fichier abîmé est conservé et ne bloque pas le démarrage', () => {
  const f = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'nacre-')), 'r.json'); fs.writeFileSync(f, '{oups');
  const c = new Config(f); assert.equal(c.data.dock.size, DEFAULTS.dock.size); assert.ok(fs.existsSync(f + '.abime')); c.set({ dock: { size: 60 } }); c.save(); assert.equal(new Config(f).data.dock.size, 60);
});
test('raccourcis par défaut : actions connues, sans doublon', () => { const s = DEFAULTS.shortcuts; assert.equal(new Set(s.map((x) => x.keys)).size, s.length); for (const x of s) assert.ok(ACTIONS.some((a) => a.id === x.action), x.action); });

const { kind, isHidden } = require('../src/main/filter'); const { upgrade } = require('../src/main/config'); const { compose, blank, at, T } = require('../src/main/iconart');
test('applications : outils sensibles et accessoires masqués, le reste visible', () => {
  for (const n of ['Éditeur du Registre', 'Services', 'Services de composants', 'Initiateur iSCSI', 'Invite de commandes', 'Windows PowerShell (x86)', 'Défragmenter et optimiser les lecteurs', 'Install all class filters', 'Test (Win) Program', 'Observateur d’événements', 'ODBC Data Sources (32-bit)', 'Pare-feu Windows Defender avec fonctions avancées de sécurité']) assert.equal(kind({ name: n }), 'sensible', n);
  for (const n of ['Narrateur', 'Cortana', 'Astuces', 'Compagnon de la console Xbox', 'Math Input Panel', 'Internet Explorer']) assert.equal(kind({ name: n }), 'accessoire', n);
  for (const n of ['Microsoft Edge', 'Steam', 'Claude', 'Quick Share', 'AnyDesk', 'Photos', 'Calculatrice', 'Paramètres', 'Microsoft Store', 'OneDrive', 'iTunes', 'UnlockTool', '053LLM Tool', 'TSM-PRO Edition', 'Rufus', 'Terminal', 'Caméra', 'Bloc-notes', 'WhatsApp', 'Runway']) assert.equal(kind({ name: n }), null, n);
  const p = { hidden: ['s'], shown: ['r'] }; assert.ok(isHidden({ id: 's', name: 'Steam' }, p)); assert.ok(!isHidden({ id: 'r', name: 'Services' }, p));
});
test('mise à jour depuis la 1.0 : choix gardés, anciens défauts corrigés', () => {
  const o = merge(DEFAULTS, upgrade({ enabled: true, wallpaper: { id: 'horizon', quality: 0.75 }, dock: { icons: 'glass', autohide: false, size: 61, gap: 8 }, bar: { height: 30 } }));
  assert.deepEqual([o.enabled, o.wallpaper.id, o.wallpaper.quality, o.dock.icons, o.dock.hide, o.dock.size, o.bar.hide, o.v, o.glass.tone, o.dock.layout], [true, 'horizon', 1, 'glass', 'smart', 61, 'smart', 6, 'blue', 'classic']);
  assert.equal(merge(DEFAULTS, upgrade({ dock: { autohide: true } })).dock.hide, 'always'); assert.equal(upgrade({ v: 5, dock: { icons: 'color' } }).dock.icons, 'color');
  assert.deepEqual([[0.34, 0.42], [0.5, 0.42]].map(([tint, blur]) => { const g = upgrade({ v: 5, glass: { tint, blur } }).glass; return [g.tint, g.blur]; }), [[0.14, 0.16], [0.5, 0.42]], 'verre plus transparent, réglage personnel respecté');
});
test('icônes : chaque dessin devient une tuile pleine', () => {
  const S = 128, paint = (f) => { const m = blank(S); for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const c = f(x, y); if (c) m.d.set([...c, 255], at(m, x, y)); } return m; }, near = (x, y, r) => Math.hypot(x - 64, y - 64) < r, px = (m, x, y) => [...m.d.slice(at(m, x, y), at(m, x, y) + 4)];
  const zoom = compose(paint((x, y) => (near(x, y, 12) ? [255, 255, 255] : [0, 120, 215])), {}); assert.equal(zoom.shape, 'zoom');
  assert.ok(px(zoom.tile, T / 2 - 45, T / 2)[0] > 230, 'le petit logo est agrandi'); assert.ok(px(zoom.tile, 20, T / 2)[2] > 150);
  assert.equal(compose(paint((x, y) => (near(x, y, 50) ? [255, 255, 255] : [240, 60, 50]))).shape, 'plaque');
  assert.equal(compose(paint((x, y) => near(x, y, 63) && (near(x, y, 30) ? [255, 255, 255] : [20, 40, 90]))).shape, 'rond');
  const framed = compose(paint((x, y) => (Math.min(x, y, S - 1 - x, S - 1 - y) < 1 ? [200, 200, 200] : Math.abs(x - 64) < 16 && Math.abs(y - 64) < 9 ? [220, 30, 30] : null))); assert.equal(framed.shape, 'libre'); assert.ok(px(framed.tile, T / 2 - 60, T / 2)[1] < 80, 'le filet est retiré et le dessin agrandi');
  const white = compose(paint((x, y) => near(x, y, 30 + 20 * Math.sin(Math.atan2(y - 64, x - 64) * 6)) && [255, 255, 255]), { plate: 'transparent', name: 'Paramètres' }); assert.ok(Math.min(...px(white.tile, T / 2, 12).slice(0, 3)) < 200, 'un dessin blanc reçoit un fond coloré');
  for (const a of [zoom, framed, white]) { assert.equal(px(a.tile, 0, 0)[3], 0); assert.equal(px(a.tile, T / 2, T / 2)[3], 255); }
  assert.equal(compose(blank(32)), null);
});

test('mise à jour depuis la 1.1 : verre bleuté proposé, réglage personnel respecté', () => {
  const old = { tone: 'dark', tint: 0.3, blur: 0.25, refraction: 0.6, aberration: 0.35, rim: 0.6, accent: '#ff5d8f' };
  const a = merge(DEFAULTS, upgrade({ v: 2, glass: old, dock: { icons: 'color', pins: [{ id: 'x' }] }, control: { modules: ['wifi'] } }));
  assert.deepEqual([a.glass.tone, a.glass.accent, a.dock.icons, a.dock.pins.length, a.control.modules.includes('lock')], ['blue', '#2f8dff', 'glass', 1, true]);
  const b = merge(DEFAULTS, upgrade({ v: 2, glass: { ...old, tint: 0.7 } })); assert.deepEqual([b.glass.tone, b.glass.tint], ['dark', 0.7]);
});
test('icônes : logo en relief, plaque translucide retirée', () => {
  const S = 128, m = blank(S); for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const i = x > 24 && x < 104 && y > 24 && y < 104; m.d.set(i ? [0, 110, 240, 255] : [200, 210, 230, 70], at(m, x, y)); }
  const r = compose(m, { name: 'F' }); assert.ok(r.art && r.art.w === T); const c = at(r.art, T / 2, 8); assert.ok(r.art.d[c + 3] > 200 && r.art.d[c + 2] > 200, 'le carré plein occupe toute la tuile');
});

const { Feeds, Timer, freeSpot, codes } = require('../src/main/feeds');
test('mise à jour vers la 1.3 : touche Windows et raccourcis ajoutés sans écraser', () => {
  const o = upgrade({ v: 3, general: { winTap: 'none' }, shortcuts: [{ id: 'a', keys: 'Ctrl+Alt+F', action: 'dark', arg: '' }] });
  assert.equal(o.general.winTap, 'start'); assert.deepEqual(o.shortcuts.map((x) => x.action), ['dark', 'notifications', 'veille']); assert.equal(upgrade({ v: 3, general: { winTap: 'control' } }).general.winTap, 'control');
});
test('données : cache, panne et ville inconnue', async () => {
  let n = 0, ok = true; const f = new Feeds(async (u) => { n++; if (!ok) throw new Error('hors ligne'); return { ok: true, json: async () => (/geocoding/.test(u) ? { results: /Nulle/.test(u) ? undefined : [{ name: 'Paris', latitude: 48.85, longitude: 2.35 }] } : /er-api/.test(u) ? { result: 'success', rates: { EUR: 1, XOF: 655.957 }, time_last_update_unix: 1 } : { current: { temperature_2m: 21.4, apparent_temperature: 20, relative_humidity_2m: 50, wind_speed_10m: 9, weather_code: 3, is_day: 1 }, daily: { time: ['2026-12-28'], weather_code: [3], temperature_2m_max: [22.6], temperature_2m_min: [12] } }) }; });
  const w = await f.get('weather', 'Paris'); assert.equal(w.t, 21); assert.equal(w.days[0].hi, 23); await f.get('weather', 'Paris'); assert.equal(n, 2, 'la seconde lecture vient du cache');
  assert.equal((await f.get('weather', 'Nulle part')).err, 'ville'); assert.equal((await f.get('fx')).rates.XOF, 655.957);
  ok = false; assert.equal((await f.get('crypto', 'BTC')).err, 'réseau'); f.cache.get('fx').until = 0; const old = await f.get('fx'); assert.equal(old.rates.EUR, 1); assert.ok(old.old, 'ancienne valeur gardée en cas de panne');
  const s = await f.get('sys'); assert.ok(s.mem > 0 && s.mem <= 100 && s.disk.total > 0); assert.deepEqual(codes('eur, usd usd;xof'), ['EUR', 'USD', 'XOF']);
});
test('minuteur et place des widgets', async () => {
  let end = 0; const t = new Timer(() => {}, () => end++); t.op('start', 1); assert.equal(t.view().state, 'run'); t.op('pause'); const l = t.view().left; assert.ok(l > 59000 && l <= 60000); t.op('add', 1); assert.ok(t.view().left > 119000); t.op('resume'); t.set({ end: Date.now() + 20 }); await new Promise((r) => setTimeout(r, 60)); assert.equal(end, 1); assert.equal(t.view().state, 'off');
  const area = { w: 1366, h: 768, top: 28, bottom: 78 }, l2 = []; for (let i = 0; i < 6; i++) { const size = ['s', 'm', 'l'][i % 3]; l2.push({ size, ...freeSpot(l2, size, area) }); }
  const B = { s: [158, 158], m: [330, 158], l: [330, 330] }; for (let i = 0; i < l2.length; i++) for (let j = 0; j < i; j++) { const a = l2[i], b = l2[j]; assert.ok(a.x >= b.x + B[b.size][0] || b.x >= a.x + B[a.size][0] || a.y >= b.y + B[b.size][1] || b.y >= a.y + B[a.size][1], `chevauchement ${i}/${j}`); }
});

const { Library } = require('../src/main/library');
test('bibliothèque : copie, catégories, suppression sans toucher à l’original', async () => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'nacre-')), src = path.join(d, 'Plage à moi.jpg'), vid = path.join(d, 'mer.mp4'); fs.writeFileSync(src, Buffer.from('ffd8ffe000104a46494600', 'hex')); fs.writeFileSync(vid, 'video');
  const image = { createFromPath: () => ({ getSize: () => ({ width: 735, height: 414 }), resize: () => ({ toJPEG: () => Buffer.from('v') }) }) }, o = { image, screenWidth: () => 1366, log: () => {} }, dir = path.join(d, 'fonds'), l = new Library(dir, o);
  const faux = path.join(d, 'abimee.png'); fs.writeFileSync(faux, 'pas une image'); assert.equal((await l.add([faux, path.join(d, 'absente.jpg')], 'Plage')).length, 0, 'image abîmée ou absente refusée');
  const v = await l.add([src, vid], 'Plage'); assert.equal(v.length, 2); const im = v.find((x) => !x.video), mv = v.find((x) => x.video); assert.equal(im.name, 'Plage à moi'); assert.ok(im.small && im.file !== src && fs.existsSync(im.file)); assert.equal(mv.file, vid);
  l.move(im.id, 'Nature'); assert.equal(new Library(dir, o).list().find((x) => x.id === im.id).cat, 'Nature'); l.remove(im.id); l.remove(mv.id); assert.ok(!fs.existsSync(im.file)); assert.ok(fs.existsSync(src) && fs.existsSync(vid), 'les originaux restent');
});
test('fonds : chaque entrée a sa catégorie, cinq couleurs valides et son dessin', () => {
  const W = require('../src/ui/lib/walls.json'), sh = fs.readFileSync(path.join(__dirname, '../src/ui/lib/shaders.js'), 'utf8'); assert.equal(new Set(W.map((w) => w.id)).size, W.length);
  for (const w of W) { assert.ok(w.cat && new RegExp(`^  ${w.id}: \``, 'm').test(sh), w.id); for (const [n, p] of w.palettes) assert.ok(p.length === 5 && p.every((c) => /^#[0-9a-f]{6}$/.test(c)), w.id + ' ' + n); }
  for (const p of require('../src/ui/photos/photos.json')) assert.ok(p.id && p.name && p.cat && p.by && p.src && fs.existsSync(path.join(__dirname, '../src/ui/photos', p.id + '.jpg')), p.id);
});

test('icônes de Windows : doublons écartés, clés stables', () => {
  const { clean, winx, taskbar, OPEN } = require('../src/main/tray'), T = (exe, tip, x = {}) => ({ hwnd: 1, uid: 1, pid: 5, exe: 'C:\\P\\' + exe + '.exe', cls: 'k', tip, img: 'data:,', ...x });
  const l = clean([T('OneDrive', 'OneDrive\nÀ jour'), T('Steam', ''), T('explorer', 'Haut-parleurs (Realtek) : 46%'), T('explorer', '72% disponibles'), T('explorer', 'Retirer le périphérique en toute sécurité', { cls: 'S', uid: 9 }), T('OneDrive', 'Travail'), T('moi', 'x', { pid: 77 }), T('Outil', 'Outil', { img: null })], 77);
  assert.deepEqual(l.map((x) => [x.key, x.name]), [['onedrive', 'OneDrive'], ['steam', 'Steam'], ['win:S:9', 'Retirer le périphérique en toute sécurité'], ['onedrive#2', 'Travail'], ['outil', 'Outil']]);
  const flat = (m) => m.flatMap((i) => (!i ? [] : i.sub ? flat(i.sub) : [i])); for (const i of flat([...winx(), ...taskbar(true)])) { assert.ok(i.t && i.act, JSON.stringify(i)); if (i.act[0] === 'open-win') assert.ok(OPEN[i.act[1]]); }
});

const { Updater, newer, news, parse } = require('../src/main/updater'); const http = require('node:http'); const crypto = require('node:crypto');
test('mises à jour : versions comparées, seules les publications sûres sont acceptées', () => {
  assert.ok(newer('1.10.0', '1.9.9')); assert.ok(newer('v2.0.0', '1.9.9')); for (const [a, b] of [['1.5.1', '1.5.1'], ['1.5.0', '1.5.1'], ['1.6.0-beta', '1.5.1'], ['', '1.0.0'], ['x', '1.0.0']]) assert.ok(!newer(a, b), a);
  const F = 'https://github.com/issadjiga89-crypto/application-windows-de-personnalisation/releases/download/', a = { name: 'Nacre-Installation-1.6.0.exe', state: 'uploaded', size: 10, digest: 'sha256:' + 'a'.repeat(64), browser_download_url: F + 'v1.6.0/Nacre-Installation-1.6.0.exe' }, r = { tag_name: 'v1.6.0', assets: [a], body: '# T\n## Nouveautés de la 1.6\n- **Un**\n- Deux\n## Autre\n- Non' };
  assert.deepEqual([parse(r).version, parse(r).news], ['1.6.0', ['Un', 'Deux']]); assert.deepEqual(news(''), []);
  for (const x of [{ digest: null }, { digest: 'sha256:zz' }, { state: 'new' }, { name: 'Autre.exe' }, { size: 9e9 }, { browser_download_url: 'https://exemple.com/Nacre-Installation-1.6.0.exe' }]) assert.equal(parse({ ...r, assets: [{ ...a, ...x }] }), null, JSON.stringify(x));
  assert.equal(parse({ ...r, draft: true }), null); assert.equal(parse({ ...r, prerelease: true }), null); assert.equal(parse(null), null);
});
test('mises à jour : téléchargement coupé puis repris, fichier modifié refusé', async (t) => {
  const data = crypto.randomBytes(900000), dir = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'nacre-')), 'maj'), seen = []; let mode = 'coupe', bad = false, base;
  const srv = http.createServer((q, s) => {
    if (q.url === '/api') return s.end(JSON.stringify({ tag_name: 'v1.6.0', assets: [{ name: 'Nacre-Installation-1.6.0.exe', state: 'uploaded', size: data.length, digest: 'sha256:' + crypto.createHash('sha256').update(data).digest('hex'), browser_download_url: base + 'f/x.exe' }] }));
    seen.push(q.headers.range || ''); const from = +(/=(\d+)-/.exec(q.headers.range || '') || [0, 0])[1]; s.writeHead(from ? 206 : 200);
    if (mode === 'coupe') { s.write(data.subarray(0, 300000)); return setTimeout(() => s.destroy(), 60); } const d = Buffer.from(data.subarray(from)); if (bad) d[5] ^= 1; s.end(d);
  }); t.after(() => { srv.close(); srv.closeAllConnections(); }); await new Promise((r) => srv.listen(0, r)); base = `http://127.0.0.1:${srv.address().port}/`;
  const mk = (v = '1.5.1') => new Updater({ dir, version: v, fetch, api: base + 'api', files: base + 'f/', stall: 3000 }); let u = mk();
  assert.equal((await u.check()).phase, 'available'); assert.deepEqual([(await u.download()).phase, u.s.err], ['error', 'download']); assert.equal(fs.statSync(u.file() + '.part').size, 300000);
  mode = 'ok'; assert.equal((await u.download()).phase, 'ready'); assert.equal(seen[1], 'bytes=300000-'); assert.ok(fs.readFileSync(u.file()).equals(data));
  assert.equal(u.take(), u.file()); assert.equal(mk().begin(), 'echec'); u = mk(); await u.check(); assert.ok(u.failed());
  fs.appendFileSync(u.file(), 'x'); u.set({ phase: 'ready' }); assert.equal(u.take(), null, 'fichier modifié après coup'); await u.check(); bad = true; assert.equal((await u.download()).phase, 'error'); assert.ok(!fs.existsSync(u.file()) && !fs.existsSync(u.file() + '.part'));
  const n = mk('1.6.0'); assert.deepEqual([n.begin(), n.begin()], ['ok', null]); assert.equal((await n.check()).phase, 'none'); srv.close(); srv.closeAllConnections(); assert.deepEqual([(await n.check()).phase, n.s.err], ['error', 'check']);
});

test('mises à jour : GitHub limité sur un Wi-Fi partagé, la page web prend le relais', async (t) => {
  const data = crypto.randomBytes(5000), sha = crypto.createHash('sha256').update(data).digest('hex'), dir = fs.mkdtempSync(path.join(os.tmpdir(), 'nacre-')); let pages = true, tag = 'v1.10.6', html = `<a href="x">Nacre-Installation-1.10.6.exe</a><span>sha256:${sha}</span> Source code (zip)`;
  const srv = http.createServer((q, s) => {
    if (q.url === '/api') { s.writeHead(403); return s.end('{}'); } if (!pages) { s.writeHead(500); return s.end(); } if (q.url === '/releases/latest') { s.writeHead(302, { location: '/releases/tag/' + tag }); return s.end(); }
    if (q.url.startsWith('/releases/tag/')) return s.end(`<meta property="og:url" content="/x/releases/tag/${tag}" />`); if (q.url.startsWith('/releases/expanded_assets/')) return s.end(html);
    const m = /=(\d+)-(\d*)/.exec(q.headers.range || ''); if (!m) return s.end(data); const z = m[2] ? +m[2] : data.length - 1; s.writeHead(206, { 'content-range': `bytes ${m[1]}-${z}/${data.length}` }); s.end(data.subarray(+m[1], z + 1));
  }); t.after(() => { srv.close(); srv.closeAllConnections(); }); await new Promise((r) => srv.listen(0, r)); const vide = async (...a) => { const r = await fetch(...a); Object.defineProperty(r, 'url', { value: '' }); return r; }; // comme Electron
  const b = `http://127.0.0.1:${srv.address().port}/`, u = new Updater({ dir, version: '1.10.5', fetch: vide, api: b + 'api', files: b + 'f/', pages: b + 'releases/', stall: 3000 });
  assert.deepEqual([(await u.check()).phase, u.rel.version, u.rel.size, u.rel.sha], ['available', '1.10.6', 5000, sha]); assert.equal((await u.download()).phase, 'ready'); assert.ok(u.take());
  const n = (h, v = tag) => { html = h; tag = v; return new Updater({ dir, version: '1.10.5', fetch, api: b + 'api', files: b + 'f/', pages: b + 'releases/', stall: 3000 }); };
  let x = n('Nacre-Installation-1.10.6.exe Source code sha256:' + sha); assert.deepEqual([(await x.check()).phase, x.s.why], ['error', 'limite'], 'sans empreinte à côté de l’installeur, rien n’est proposé'); x = n(html, 'v1.10.5'); assert.equal((await x.check()).phase, 'none'); pages = false; x = n(html, 'v1.10.6'); assert.equal((await x.check()).phase, 'error');
});

test('widgets : jamais sur une icône du bureau, déplacement le plus court', () => {
  const { clearSpot } = require('../src/main/feeds'), area = { w: 1366, h: 768, top: 28, bottom: 90 }, icons = []; for (let i = 0; i < 14; i++) icons.push({ x: 4 + 76 * Math.floor(i / 6), y: 40 + 100 * (i % 6), w: 74, h: 86 });
  const hit = (a, w, h) => icons.some((i) => a.x < i.x + i.w && a.x + w > i.x && a.y < i.y + i.h && a.y + h > i.y), a = { type: 'calendrier', size: 's', x: 21, y: 392 }, o = { type: 'systeme', size: 's', x: 193, y: 392 }, p = clearSpot(a, [a, o], icons, area);
  assert.ok(p && !hit(p, 158, 158)); assert.ok(p.x < 420, 'reste proche'); assert.ok(p.x + 158 <= o.x || p.x >= o.x + 158 || p.y + 158 <= o.y || p.y >= o.y + 158, 'ne recouvre pas un autre widget');
  assert.equal(clearSpot({ ...a, x: 900 }, [], icons, area), null); assert.equal(clearSpot(a, [a], [{ x: 0, y: 0, w: 1366, h: 768 }], area), false);
  assert.equal(clearSpot({ type: 'dossiers', size: 'l', x: 150, y: 60 }, [], icons, area), null, 'le vide à gauche des dossiers laisse voir les icônes');
});
test('fichiers : une coupure de courant ou un antivirus ne fait jamais perdre les réglages', () => {
  const { read, write } = require('../src/main/coffre'), d = fs.mkdtempSync(path.join(os.tmpdir(), 'nacre-')), f = path.join(d, 'x', 'reglages.json'), logs = [];
  assert.equal(read(f), undefined); assert.ok(write(f, { a: 1 })); assert.ok(write(f, { a: 2 })); assert.deepEqual(read(f), { a: 2 }); assert.ok(!fs.existsSync(f + '.tmp'));
  for (const x of ['', '\0\0\0\0\0', '{"a":', 'null']) { fs.writeFileSync(f, x); assert.deepEqual(read(f, (v) => v && typeof v === 'object', (t) => logs.push(t)), { a: 1 }, JSON.stringify(x)); }
  assert.equal(logs.length, 4); assert.ok(fs.existsSync(f + '.abime')); fs.writeFileSync(f, 'zzz'); assert.ok(write(f, { a: 3 })); assert.deepEqual(read(f), { a: 3 }); assert.deepEqual(JSON.parse(fs.readFileSync(f + '.bak', 'utf8')), { a: 1 }, 'un fichier abîmé ne remplace pas la copie');
  fs.rmSync(f); assert.deepEqual(read(f), { a: 1 }, 'fichier disparu, copie présente');
  const g = path.join(d, 'dossier'); fs.mkdirSync(g); assert.equal(write(g, { a: 1 }), false, 'écriture impossible : aucun plantage');
  const p = path.join(d, 'plein.json'), W = fs.writeSync, N = fs.renameSync, faute = (code) => () => { throw Object.assign(new Error(code), { code }); }; assert.ok(write(p, { a: 1 }));
  try { fs.writeSync = faute('ENOSPC'); assert.equal(write(p, { a: 2 }), false); } finally { fs.writeSync = W; } assert.deepEqual(read(p), { a: 1 }, 'disque plein : l’ancien fichier reste entier'); assert.ok(!fs.existsSync(p + '.tmp'));
  try { fs.renameSync = faute('EPERM'); assert.ok(write(p, { a: 3 })); } finally { fs.renameSync = N; } assert.deepEqual(read(p), { a: 3 }, 'fichier tenu par un antivirus : écrit quand même');
  const c = new Config(f); c.set({ dock: { size: 61 } }); assert.ok(c.save()); c.set({ dock: { size: 62 } }); assert.ok(c.save()); fs.writeFileSync(f, '\0\0\0\0'); assert.equal(new Config(f).data.dock.size, 61);
  const b = new Config(path.join(g, 'a', 'b.json')); fs.writeFileSync(path.join(g, 'a'), 'fichier à la place du dossier'); assert.equal(b.save(), false); clearTimeout(b.t);
});
test('réglages : un fichier retouché ou un profil reçu ne peut pas rendre Nacre inutilisable', () => {
  const m = merge(DEFAULTS, { wallpaper: { fps: 0, quality: -3, speed: 1e9, kind: 'autre', palette: ['rouge'], file: null }, dock: { size: 5000, layout: 'spirale', position: 'haut', pins: [null, 3, 'x', { id: 4 }, { id: 'ok' }, { exe: 'C:\\a.exe' }] }, bar: { height: -5, style: 'x' }, glass: { tint: 'a', accent: 'javascript:1', radius: 1e6 }, start: { pins: 'abc' }, tray: { pins: [1, 'a'] }, control: { modules: ['wifi', 'wifi', 3] }, shortcuts: [null, {}, { id: 's', action: 'app', arg: { a: 1 }, keys: 9 }, { id: 't', action: 'dark', keys: 'F2' }], general: { updates: 'jamais', taskbar: '' } });
  assert.deepEqual([m.wallpaper.fps, m.wallpaper.quality, m.wallpaper.speed, m.wallpaper.kind, m.wallpaper.palette, m.wallpaper.file], [5, 0.25, 4, 'shader', null, '']);
  assert.deepEqual([m.dock.size, m.dock.layout, m.dock.position, m.dock.pins], [90, 'classic', 'bottom', [{ id: 'ok' }, { exe: 'C:\\a.exe' }]]); assert.deepEqual([m.bar.height, m.bar.style, m.glass.accent, m.glass.radius, m.start.pins, m.tray.pins, m.control.modules], [22, 'clear', DEFAULTS.glass.accent, 60, null, ['a'], ['wifi']]);
  assert.deepEqual(m.shortcuts.map((s) => [s.id, s.keys, s.arg]), [['s', '', '[object Object]'], ['t', 'F2', '']]); assert.deepEqual([m.general.updates, m.general.taskbar], ['auto', 'hide']);
  assert.deepEqual(merge(DEFAULTS, DEFAULTS), DEFAULTS, 'les réglages d’origine passent sans changement');
  // Valeurs au hasard, partout : rien ne plante et chaque valeur garde son type
  const bad = [null, undefined, NaN, Infinity, -1, 1e12, '', 'x', [], {}, true, [null], { length: 3 }]; let n = 7; const pick = () => bad[(n = (n * 1103515245 + 12345) % 2147483648) % bad.length], fill = (o) => Object.fromEntries(Object.keys(o).map((k) => [k, o[k] && typeof o[k] === 'object' && !Array.isArray(o[k]) && pick() !== null ? fill(o[k]) : pick()]));
  const same = (a, b, at) => { for (const k of Object.keys(b)) { if (b[k] === null) continue; assert.equal(Array.isArray(a[k]) ? 'liste' : typeof a[k], Array.isArray(b[k]) ? 'liste' : typeof b[k], at + k); if (typeof b[k] === 'number') assert.ok(Number.isFinite(a[k]), at + k); if (typeof b[k] === 'object' && !Array.isArray(b[k])) same(a[k], b[k], at + k + '.'); } };
  for (let i = 0; i < 400; i++) same(merge(DEFAULTS, fill(DEFAULTS)), DEFAULTS, '');
});
test('moteur : absent, bloqué ou en panne, Nacre continue et réessaie', async () => {
  const { Native } = require('../src/main/native'), d = fs.mkdtempSync(path.join(os.tmpdir(), 'nacre-')), seen = []; fs.mkdirSync(d + '/native');
  const mk = () => { const n = new Native(d); n.mock = false; n.places = [path.join(d, 'native', 'NacreHost.exe')]; for (const e of ['ready', 'dead', 'log', 'windows']) n.on(e, (x) => seen.push([e, x])); return n; };
  const wait = async (f, ms = 9000) => { for (let t = 0; t < ms; t += 20) { if (f()) return true; await new Promise((r) => setTimeout(r, 20)); } return false; }, exe = path.join(d, 'native', 'NacreHost.exe');
  const n = mk(); n.start(); assert.ok(await wait(() => n.fails === 1)); assert.equal(await n.try('ping'), null); fs.writeFileSync(exe, 'pas un programme'); fs.chmodSync(exe, 0o644); assert.ok(await wait(() => n.fails >= 3), 'programme refusé : nouvel essai'); assert.ok(!seen.some((x) => x[0] === 'dead'));
  // Le programme redevient disponible : tout repart sans intervention
  fs.writeFileSync(exe, `#!${process.execPath}\nif (process.argv[2]) process.exit(0); const o = (x) => process.stdout.write(JSON.stringify(x) + '\\n'); o({ ev: 'ready', d: {} }); let b = ''; process.stdin.on('data', (d) => { b += d; let i; while ((i = b.indexOf('\\n')) >= 0) { const m = JSON.parse(b.slice(0, i)); b = b.slice(i + 1); if (m.m === 'crash') process.exit(3); if (m.m === 'two') { o({ ev: 'windows', d: 1 }); } o({ id: m.id, r: m.m }); } }).on('end', () => process.exit(0));`); fs.chmodSync(exe, 0o755);
  assert.ok(await wait(() => seen.some((x) => x[0] === 'ready'))); assert.equal(await n.call('ping'), 'ping'); n.on('windows', () => { throw new Error('erreur de Nacre'); }); assert.equal(await n.call('two'), 'two', 'une erreur dans un événement ne perd pas la réponse');
  const r = await Promise.allSettled([n.call('crash'), n.call('ping')]); assert.ok(r.every((x) => x.status === 'rejected'), 'les demandes en cours sont libérées tout de suite'); assert.ok(await wait(() => n.p)); assert.ok(await wait(() => seen.filter((x) => x[0] === 'ready').length === 2)); assert.equal(await n.call('ping'), 'ping'); await n.stop(); assert.equal(n.p, null); await n.stop();
});
test('notifications : lues dans la base de Windows, gardées ensuite, effacées pour de bon', () => {
  const { fromWindows, texts, nice, Historique } = require('../src/main/historique'), { DatabaseSync } = require('node:sqlite'), d = fs.mkdtempSync(path.join(os.tmpdir(), 'nacre-')), f = path.join(d, 'wpn.db'), db = new DatabaseSync(f), now = Date.now();
  db.exec('PRAGMA journal_mode=WAL; CREATE TABLE NotificationHandler(RecordId INTEGER PRIMARY KEY, PrimaryId TEXT); CREATE TABLE Notification("Order" INTEGER, Id INTEGER, HandlerId INTEGER, Type TEXT, Payload BLOB, PayloadType TEXT, ArrivalTime INT64)');
  db.prepare('INSERT INTO NotificationHandler VALUES (?,?)').run(1, '5319275A.WhatsAppDesktop_cv1g1gvanyjgm!App'); const add = (id, type, xml, at) => db.prepare('INSERT INTO Notification VALUES (?,?,1,?,?,?,?)').run(id, id, type, Buffer.from(xml), 'Xml', BigInt(at) * 10000n + 116444736000000000n);
  const X = (a, b) => `<toast><visual><binding template="ToastGeneric"><text>${a}</text><text>${b}</text><text placement="attribution">via WhatsApp</text></binding></visual></toast>`;
  add(1, 'toast', X('Awa &amp; Ali', 'Tu viens&#x20;?'), now - 5000); add(2, 'tile', X('non', 'non'), now); add(3, 'toast', '<toast><visual/></toast>', now); add(4, 'toast', X('Issa', 'Oui'), now - 1000);
  const l = fromWindows(f); assert.deepEqual(l.map((n) => [n.id, n.title, n.text, n.app, n.at]), [[4, 'Issa', 'Oui', 'WhatsAppDesktop', now - 1000], [1, 'Awa & Ali', 'Tu viens ?', 'WhatsAppDesktop', now - 5000]]);
  const h = path.join(d, 'n.json'), H = new Historique(h); assert.equal(H.add(l).length, 2); assert.equal(H.add(l).length, 0); db.exec('DELETE FROM Notification'); assert.deepEqual(fromWindows(f), []); assert.equal(new Historique(h).list.length, 2, 'gardées après avoir disparu de Windows');
  H.remove(H.list[0].id); assert.equal(H.add(l).length, 0, 'un message effacé ne revient pas'); H.remove(null); for (const x of fs.readdirSync(d).filter((x) => x.startsWith('n.json'))) assert.ok(!/Awa|Issa/.test(fs.readFileSync(path.join(d, x), 'utf8')), 'plus aucune trace'); assert.equal(new Historique(h).add(l).length, 0);
  const off = path.join(d, 'off.json'), O = new Historique(off, () => false); assert.equal(O.add(l).length, 2); assert.ok(!fs.existsSync(off)); db.close();
  assert.equal(fromWindows(path.join(d, 'absente.db')), null); fs.writeFileSync(path.join(d, 'x.db'), 'pas une base'); assert.equal(fromWindows(path.join(d, 'x.db')), null); assert.deepEqual(texts('<binding><text>{titre}</text><text/><text>&#99999999;ok</text></binding>'), ['ok']); assert.equal(nice(''), 'Windows');
});
test('icônes du bureau : une rangée sous le dock ou hors de l’écran revient dans une case libre, puis retrouve sa place', () => {
  const { plan, back, fits } = require('../src/main/icones'), G = { sx: 75, sy: 100, size: 48 }, items = []; for (let c = 0; c < 6; c++) for (let r = 0; r < 8; r++) items.push({ id: `i${c}-${r}`, x: 13 + 75 * c, y: 28 + 100 * r });
  const g = { ...G, items }, area = { l: 0, t: 0, r: 1366, b: 690 }, m = plan(g, area); assert.equal(m.length, 12, 'deux rangées sur huit : une sous le dock, une hors de l’écran'); const put = (l) => items.forEach((p) => { const k = l.find((z) => z.id === p.id); if (k) Object.assign(p, { x: k.x, y: k.y }); });
  put(m); assert.ok(items.every((p) => fits(p, g, area))); assert.equal(new Set(items.map((p) => p.x + ',' + p.y)).size, 48, 'jamais deux icônes au même endroit'); assert.ok(items.every((p) => (p.x - 13) % 75 === 0 && (p.y - 28) % 100 === 0), 'toujours sur la grille de Windows'); assert.deepEqual(plan(g, area), [], 'plus rien à faire ensuite');
  const mem = Object.fromEntries(m.map((k) => [k.id, k])); items.find((p) => p.id === 'i0-6').x = 900; const b = back(g, mem, { ...area, b: 728 }); assert.equal(b.length, 5, 'rangée visible rendue, sauf l’icône bougée par la personne ; rangée coupée laissée à l’écran'); put(b); assert.deepEqual([items[14].x, items[14].y], [88, 628]);
  const w = { x: 480, y: 0, w: 330, h: 768 }, n = plan({ ...G, items: [{ id: 'a', x: 463, y: 28 }, { id: 'b', x: 463, y: 728 }] }, area, () => true, [w])[0]; assert.ok(n.x + 61 <= w.x || n.x - 13 >= w.x + w.w, 'pas sous un widget'); assert.deepEqual(plan({ ...G, items: [{ id: 'z', x: 13, y: 728 }] }, area, () => false), [], 'l’autre écran est laissé tranquille');
  const plein = []; for (let c = 0; c < 18; c++) for (let r = 0; r < 8; r++) plein.push({ id: c + '.' + r, x: 13 + 75 * c, y: 28 + 100 * r }); assert.deepEqual(plan({ ...G, items: plein }, area), [], 'bureau plein : rien ne bouge'); assert.deepEqual(plan(null, area), []); assert.deepEqual(plan({ sx: 0, sy: 0, size: 0, items }, area), []);
});

test('réseau : une coupure passagère n’est jamais montrée, une vraie l’est', () => {
  const { Reseau } = require('../src/main/reseau'); let t = 1e6; const ok = { kind: 'wifi', name: 'Maison', bars: 4, internet: true }, rien = { kind: 'none', internet: false }, r = new Reseau(() => t), lis = (l, dt = 3000, v) => { t += dt; return r.lire(l, v); };
  assert.equal(lis(ok).lien, ok); for (const l of [rien, null, rien]) { const x = lis(l); assert.equal(x.lien, ok); assert.ok(x.doute); } assert.equal(lis(ok).doute, false);
  for (let i = 0; i < 20; i++) { assert.equal(lis(i % 2 ? ok : rien).lien, ok, 'une sur deux'); }
  lis(ok); let n = 0; while (lis(rien).lien === ok) n++; assert.ok(n >= 3 && n <= 5, 'vraie coupure montrée en ' + n * 3 + ' s'); assert.equal(lis(ok).lien, ok, 'retour immédiat');
  assert.equal(lis(rien, 3000, true).lien, rien, 'Wi-Fi coupé par la personne : tout de suite'); lis(ok); lis(rien); lis(rien); assert.equal(lis(rien, 3600000).lien, ok, 'au réveil du PC, on recommence à compter');
  const sans = { ...ok, internet: false }; lis(ok); assert.equal(lis(sans).lien.internet, true); const faible = { ...ok, bars: 1 }; assert.equal(lis(faible).lien, faible);
});

test('météo ici : Windows d’abord, puis la connexion, coordonnées arrondies', async () => {
  const { Feeds } = require('../src/main/feeds'), vu = []; let geo = { latitude: '14.693', longitude: '-17.447', city: 'Dakar', accuracy: 5 }; const jour = { time: ['2027-01-01'], weather_code: [1], temperature_2m_max: [28], temperature_2m_min: [20] }, cur = { temperature_2m: 26, apparent_temperature: 27, relative_humidity_2m: 60, wind_speed_10m: 10, weather_code: 1, is_day: 1 };
  const f = async (u) => { vu.push(u); return { ok: true, json: async () => (/geojs/.test(u) ? geo : /reverse/.test(u) ? { city: 'Thiès' } : /search/.test(u) ? { results: [{ name: 'Bamako', latitude: 12.65, longitude: -8 }] } : { current: cur, daily: jour }) }; };
  const a = await new Feeds(f, () => {}, async () => ({ lat: 14.7914, lon: -16.9256 })).get('weather', 'auto'); assert.deepEqual([a.city, a.ici], ['Thiès', 2]); assert.ok(vu.some((u) => /latitude=14\.80&longitude=-16\.90/.test(u)) && !vu.some((u) => /geojs/.test(u))); 
  for (const g of [async () => null, async () => true, async () => { throw new Error('refusé'); }]) { const b = await new Feeds(f, () => {}, g).get('weather', 'auto'); assert.deepEqual([b.city, b.ici, b.lat], ['Dakar', 1, 14.7]); }
  geo = { latitude: '17', longitude: '-4', accuracy: 1000, timezone: 'Africa/Bamako' }; assert.equal((await new Feeds(f).get('weather', 'auto')).city, 'Bamako'); geo = { accuracy: 1000 }; assert.equal((await new Feeds(f).get('weather', 'auto')).err, 'lieu');
});
test('corbeille : vide, petit à petit, ou d’un coup', async () => { const { plein, corbeille } = await import('../src/ui/lib/icons.js'); assert.equal(plein(0, 0), 0); let p = 0; for (const n of [1, 3, 10, 40, 160]) { const v = plein(n, n * 2e4); assert.ok(v > p, String(n)); p = v; } assert.ok(plein(1, 2e4) < 0.15 && plein(1, 4e9) > 0.95); const n = (v) => corbeille(v).split('clip-path').length; assert.ok(n(0) < n(0.5)); });

test('souris : suivie sans l’aide de Windows, et jamais bloquée', () => {
  const { Souris } = require('../src/main/souris'); let p = { x: 0, y: 0 }, r = [{ x: 100, y: 100, w: 50, h: 50 }], tient = false, appels = []; const w = { isDestroyed: () => false, setIgnoreMouseEvents: (v) => appels.push(v) }, s = new Souris({ pos: () => p, zones: { a: () => ({ w, b: { x: 0, y: 0, w: 400, h: 400 }, r, tient }), casse: () => { throw new Error('x'); } } });
  s.tour(); assert.deepEqual(appels, [true]); s.tour(); assert.equal(appels.length, 1, 'rien de redit pour rien'); p = { x: 120, y: 120 }; s.tour(); assert.equal(appels.at(-1), false, 'sans aucun message de la page'); p = { x: 300, y: 300 }; s.tour(); assert.equal(appels.at(-1), true);
  s.dit('a', true); assert.equal(appels.at(-1), false, 'la page connaît une forme que nous ignorons'); p = { x: 900, y: 300 }; s.tour(); assert.equal(appels.at(-1), true); p = { x: 300, y: 300 }; s.tour(); assert.equal(appels.at(-1), true, 'un vieux « dessus » est oublié'); tient = true; s.tour(); assert.equal(appels.at(-1), false); tient = false; s.tour();
  const n = appels.length; p = { x: 120, y: 120 }; for (let i = 0; i < 130; i++) s.tour(); assert.ok(appels.length > n + 2 && appels.at(-1) === false, 'redit régulièrement');
});
