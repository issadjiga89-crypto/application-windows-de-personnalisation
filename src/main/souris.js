'use strict';
// Qui reçoit la souris ? Le dock, les widgets et la capsule vivent dans de grandes fenêtres transparentes : hors de leurs
// dessins, le clic doit les traverser. Nacre compare elle-même la position de la souris à ce qui est dessiné.
// (Avant, Windows nous prévenait par un « crochet » ; sur un PC chargé il le débranche en silence, et plus rien ne répondait.)
const dans = (p, r, m = 0) => p.x >= r.x - m && p.x < r.x + r.w + m && p.y >= r.y - m && p.y < r.y + r.h + m;
class Souris {
  /** pos : position du curseur ; zones : { nom: () => ({ w: fenêtre, r: [rectangles d'écran], tient: bool }) ou null }. */
  constructor({ pos, zones, log = () => {} }) { Object.assign(this, { pos, zones, log }); this.etat = new Map(); this.page = {}; this.n = 0; }
  /** Ce que la page voit d'elle-même : elle connaît ses formes exactes (loupe, liste de résultats). */
  dit(nom, v) { this.page[nom] = !!v; this.tour(); }
  tour() {
    let pres = false, p; try { p = this.pos(); } catch { return pres; } const rappel = ++this.n % 60 === 0;
    for (const nom of Object.keys(this.zones)) try {
      const z = this.zones[nom](); if (!z || !z.w || z.w.isDestroyed()) { this.page[nom] = false; continue; }
      const sur = z.tient || z.r.some((r) => dans(p, r)), ici = dans(p, z.b), recoit = !!(sur || (this.page[nom] && ici)); if (ici) pres = true; if (!ici && !z.tient) this.page[nom] = false;
      // Redit de temps en temps la même chose : l'état réel de la fenêtre ne peut pas s'écarter longtemps du nôtre
      if (this.etat.get(z.w) !== recoit || (rappel && ici)) { z.w.setIgnoreMouseEvents(!recoit); this.etat.set(z.w, recoit); }
    } catch (e) { this.log('souris ' + nom, e.message); }
    return pres;
  }
  start() { clearTimeout(this.t); const f = () => { let pres = false; try { pres = this.tour(); } finally { this.t = setTimeout(f, pres ? 30 : 90); } }; f(); }
}
module.exports = { Souris, dans };
