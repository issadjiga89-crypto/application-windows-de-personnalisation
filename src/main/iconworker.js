'use strict';
// Fabrique les icônes hors du fil principal : l'interface ne se fige jamais, même au premier démarrage.
const { parentPort } = require('worker_threads');
const { compose } = require('./iconart');
parentPort.on('message', ({ id, src, plate, name }) => {
  let r = null; try { r = compose(src, { plate, name }); } catch (e) { parentPort.postMessage({ id, err: e.message }); return; }
  parentPort.postMessage({ id, r }, r ? [r.tile.d.buffer, r.glyph.d.buffer, r.art.d.buffer] : []);
});
