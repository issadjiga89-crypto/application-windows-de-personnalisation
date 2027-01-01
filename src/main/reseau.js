'use strict';
// Windows répond parfois « aucun réseau » pendant une seconde alors que tout marche : réveil, changement de borne, PC chargé.
// Une mauvaise nouvelle doit donc se confirmer avant d'être montrée ; une bonne est crue tout de suite.
const ATTENTE = 10000, ESSAIS = 3;
const mal = (l) => !l || l.kind === 'none' || !l.internet;
const pire = (a, b) => !b || (b.kind === 'none' && a.kind !== 'none') || (!b.internet && a.internet);
class Reseau {
  constructor(now = Date.now) { this.now = now; this.lien = null; this.n = 0; this.t0 = 0; this.vu = 0; }
  /** Rend le lien à montrer ; `doute` est vrai tant qu'une coupure reste à confirmer. `voulu` : la personne a coupé elle-même. */
  lire(l, voulu) {
    const t = this.now(), trou = t - this.vu > 30000; this.vu = t;
    if (!this.lien) { this.lien = l || null; return { lien: this.lien, doute: false }; }
    if (voulu || !mal(l) || !pire(this.lien, l)) { this.n = 0; if (l) this.lien = l; return { lien: this.lien, doute: false }; }
    if (!this.n || trou) { this.n = 0; this.t0 = t; } this.n++;
    if (l && this.n >= ESSAIS && t - this.t0 >= ATTENTE) { this.n = 0; this.lien = l; return { lien: l, doute: false }; }
    return { lien: this.lien, doute: true };
  }
}
module.exports = { Reseau };
