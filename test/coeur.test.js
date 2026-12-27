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
  assert.deepEqual([o.enabled, o.wallpaper.id, o.wallpaper.quality, o.dock.icons, o.dock.hide, o.dock.size, o.bar.hide, o.v, o.glass.tone, o.dock.layout], [true, 'horizon', 1, 'glass', 'smart', 61, 'smart', 3, 'blue', 'classic']);
  assert.equal(merge(DEFAULTS, upgrade({ dock: { autohide: true } })).dock.hide, 'always'); assert.equal(upgrade({ v: 3, dock: { icons: 'color' } }).dock.icons, 'color');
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
