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
