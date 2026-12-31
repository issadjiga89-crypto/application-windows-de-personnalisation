import { icon } from './icons.js';
import { on, store } from './page.js';
/** Symbole du réseau : câble, force du Wi-Fi, connexion perdue ou sans Internet. */
export function net(s) {
  const l = s.link, w = s.wifi || {};
  if (!l) return w.wired ? { i: 'wired', t: 'Câble' } : { i: 'wifi', t: w.on ? w.name || 'Wi-Fi' : 'Wi-Fi désactivé' };
  if (l.kind === 'none') return w.available && w.on ? { i: 'wifino', t: 'Wi-Fi non connecté', dim: 1 } : { i: 'wifioff', t: w.available ? 'Wi-Fi désactivé' : 'Aucun réseau', dim: 1 };
  if (l.kind === 'lan') return l.internet ? { i: 'wired', t: 'Câble connecté' } : { i: 'wirederr', t: 'Câble, sans Internet' };
  if (!l.internet) return { i: 'wifierr', t: (l.name || 'Wi-Fi') + ', sans Internet' };
  return { i: l.bars >= 4 ? 'wifi' : l.bars === 3 ? 'wifi2' : l.bars === 2 ? 'wifi1' : 'wifi0', t: l.name || 'Wi-Fi' };
}
export const btOn = (s) => !!(s.bluetooth && s.bluetooth.available && s.bluetooth.on);
export const volIcon = (s) => (!s.volume || s.volume.mute || !s.volume.v ? 'mute' : 'volume');
export const batHtml = (b) => `<span class="bat ${b.charging ? 'plug' : b.level < 0.2 ? 'low' : ''}"><i style="width:${Math.max(8, b.level * 100)}%"></i></span>`;
/**
 * Suit la batterie ; f reçoit null sur un PC sans batterie. La réponse vient de Windows. Celle du navigateur ne sert
 * qu'en attendant : pour lui, une batterie pleine et branchée ressemble exactement à un PC qui n'en a pas.
 */
export function battery(f) {
  let win; const from = (s) => { if (!s || s.battery === undefined || JSON.stringify(s.battery) === JSON.stringify(win)) return; win = s.battery; f(win); };
  on('status', from); from(store.boot && store.boot.status); if (win !== undefined || !navigator.getBattery) return win === undefined ? f(null) : undefined;
  navigator.getBattery().then((b) => { const g = () => { if (win === undefined) f(Number.isFinite(b.dischargingTime) || !b.charging || b.level < 1 ? b : null); }; b.onlevelchange = b.onchargingchange = b.onchargingtimechange = b.ondischargingtimechange = g; g(); });
}
export const sym = (n, s) => icon(n, s);
