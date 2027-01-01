'use strict';
// Données des widgets. Rien n'est demandé sur Internet tant qu'aucun widget n'en a besoin,
// La météo « ici » demande d'abord sa position à Windows, puis à défaut une position approximative d'après la connexion.
// Seules des coordonnées arrondies (quelques kilomètres) partent vers le service de météo ; avec une ville choisie, rien d'autre que son nom.
const os = require('os');
const fs = require('fs');

const COINS = { BTC: 'bitcoin', ETH: 'ethereum', SOL: 'solana', BNB: 'binancecoin', XRP: 'ripple', ADA: 'cardano', DOGE: 'dogecoin', TRX: 'tron', TON: 'the-open-network', LTC: 'litecoin', DOT: 'polkadot', AVAX: 'avalanche-2', LINK: 'chainlink', USDT: 'tether', USDC: 'usd-coin' };
const codes = (s, max = 6) => [...new Set(String(s || '').toUpperCase().match(/[A-Z]{3,5}/g) || [])].slice(0, max);

class Feeds {
  /** `gps` : position donnée par Windows, { lat, lon } ou null. */
  constructor(fetcher, log = () => {}, gps = async () => null) { this.gps = gps; this.fetch = fetcher; this.log = log; this.cache = new Map(); this.cpu = null; }
  async json(url) {
    const c = new AbortController(), t = setTimeout(() => c.abort(), 9000);
    try { const r = await this.fetch(url, { signal: c.signal }); if (!r.ok) throw new Error('HTTP ' + r.status); return await r.json(); } finally { clearTimeout(t); }
  }
  /** Garde une valeur `ms` millisecondes. En cas de panne, l'ancienne valeur reste affichée. */
  async keep(key, ms, make) {
    const e = this.cache.get(key), now = Date.now();
    if (e && (e.busy || now < e.until)) return e.busy ? e.busy : e.v;
    const busy = make().then((v) => { this.cache.set(key, { v, until: Date.now() + ms }); return v; }, (err) => { this.log(key.split(':')[0] + ' : ' + err.message); const v = e && e.v && !e.v.err ? { ...e.v, old: true } : { err: 'réseau' }; this.cache.set(key, { v, until: Date.now() + 60000 }); return v; });
    this.cache.set(key, { ...(e || {}), busy }); if (this.cache.size > 60) this.cache.delete(this.cache.keys().next().value); return busy;
  }
  async get(kind, arg) {
    switch (kind) {
      case 'weather': return arg ? this.keep('weather:' + arg, 20 * 60000, () => this.weather(String(arg).slice(0, 60))) : null;
      case 'fx': return this.keep('fx', 6 * 3600000, async () => { const d = await this.json('https://open.er-api.com/v6/latest/EUR'); if (d.result !== 'success') throw new Error('taux'); return { rates: d.rates, at: d.time_last_update_unix * 1000 }; });
      case 'crypto': { const ids = codes(arg).map((c) => COINS[c]).filter(Boolean); return ids.length ? this.keep('crypto:' + ids, 3 * 60000, async () => { const d = await this.json(`https://api.coingecko.com/api/v3/coins/markets?vs_currency=usd&ids=${ids.join(',')}&sparkline=true&price_change_percentage=24h`); return { list: d.map((x) => ({ code: x.symbol.toUpperCase(), name: x.name, price: x.current_price, ch: x.price_change_percentage_24h, spark: ((x.sparkline_in_7d || {}).price || []).filter((_, i, a) => i % Math.ceil(a.length / 28) === 0) })) }; }) : { list: [] }; }
      case 'sys': return this.sys();
      default: return null;
    }
  }
  /** Où se trouve le PC. Gardé deux heures : un portable ne change pas de ville toutes les minutes. */
  ici() {
    return this.keep('ici', 2 * 3600000, async () => {
      const r1 = (v) => Math.round(v * 10) / 10; let p = null; try { p = await this.gps(); } catch { /* localisation coupée dans Windows */ } if (!p || !Number.isFinite(p.lat) || !Number.isFinite(p.lon)) p = null; let d = null, sur = !!p;
      if (!p) { d = await this.json('https://get.geojs.io/v1/ip/geo.json'); const lat = +d.latitude, lon = +d.longitude; p = Number.isFinite(lat) && Number.isFinite(lon) ? { lat, lon } : null;
        // Connexion située au pays près seulement : on prend la grande ville de son fuseau horaire (Africa/Dakar donne Dakar)
        if (!p || (!d.city && +d.accuracy > 200)) { const v = String(d.timezone || '').split('/').pop().replace(/_/g, ' '), g = v && (await this.json(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(v)}&count=1&language=fr`)), q = g && g.results && g.results[0]; if (!q) return { err: 'lieu' }; p = { lat: q.latitude, lon: q.longitude }; d.city = q.name; } }
      let nom = d && d.city; if (!nom) try { const g = await this.json(`https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${p.lat.toFixed(2)}&longitude=${p.lon.toFixed(2)}&localityLanguage=fr`); nom = g.city || g.locality || g.principalSubdivision; } catch { /* le nom manque, pas la météo */ }
      return { lat: r1(p.lat), lon: r1(p.lon), nom: String(nom || 'Ma position').slice(0, 60), sur };
    });
  }
  async weather(city) {
    if (city === 'auto') { const i = await this.ici(); if (!i || i.err) return { err: i && i.err === 'lieu' ? 'lieu' : 'réseau' }; return { ...(await this.temps({ name: i.nom, latitude: i.lat, longitude: i.lon })), ici: i.sur ? 2 : 1, lat: i.lat, lon: i.lon }; }
    const g = await this.json(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(city)}&count=1&language=fr`); const p = g.results && g.results[0]; if (!p) return { err: 'ville' };
    return this.temps(p);
  }
  async temps(p) {
    const d = await this.json(`https://api.open-meteo.com/v1/forecast?latitude=${p.latitude.toFixed(2)}&longitude=${p.longitude.toFixed(2)}&current=temperature_2m,apparent_temperature,relative_humidity_2m,wind_speed_10m,weather_code,is_day&daily=weather_code,temperature_2m_max,temperature_2m_min&forecast_days=6&timezone=auto`), c = d.current, y = d.daily;
    return { city: p.name, t: Math.round(c.temperature_2m), feel: Math.round(c.apparent_temperature), hum: c.relative_humidity_2m, wind: Math.round(c.wind_speed_10m), code: c.weather_code, day: !!c.is_day, days: y.time.map((x, i) => ({ d: x, code: y.weather_code[i], hi: Math.round(y.temperature_2m_max[i]), lo: Math.round(y.temperature_2m_min[i]) })) };
  }
  async sys() {
    const t = os.cpus().reduce((a, c) => { const s = Object.values(c.times).reduce((x, y) => x + y, 0); return [a[0] + s, a[1] + c.times.idle]; }, [0, 0]), p = this.cpu; this.cpu = t;
    const cpu = p && t[0] > p[0] ? Math.round(100 * (1 - (t[1] - p[1]) / (t[0] - p[0]))) : 0, total = os.totalmem(), free = os.freemem(); let disk = null;
    try { const s = await fs.promises.statfs(process.platform === 'win32' ? (process.env.SystemDrive || 'C:') + '\\' : '/'); disk = { total: s.blocks * s.bsize, used: (s.blocks - s.bfree) * s.bsize }; } catch { /* disque illisible */ }
    return { cpu: Math.max(0, Math.min(100, cpu)), mem: Math.round(100 * (1 - free / total)), memUsed: total - free, memTotal: total, disk, up: os.uptime() };
  }
}

/** Minuteur unique, partagé par la capsule et les widgets. */
class Timer {
  constructor(change, end) { this.change = change; this.onEnd = end; this.s = { state: 'off', total: 0, left: 0, end: 0 }; }
  view() { return { ...this.s, left: this.s.state === 'run' ? Math.max(0, this.s.end - Date.now()) : this.s.left }; }
  set(s) { this.s = { ...this.s, ...s }; clearTimeout(this.t); if (this.s.state === 'run') this.t = setTimeout(() => { const total = this.s.total; this.set({ state: 'off', left: 0 }); this.onEnd(total); }, Math.max(0, this.s.end - Date.now())); this.change(this.view()); }
  op(o, min) {
    const v = this.view();
    if (o === 'start') { const ms = Math.max(1, Math.min(600, +min || 5)) * 60000; this.set({ state: 'run', total: ms, left: ms, end: Date.now() + ms }); }
    else if (o === 'pause' && v.state === 'run') this.set({ state: 'pause', left: v.left });
    else if (o === 'resume' && v.state === 'pause') this.set({ state: 'run', end: Date.now() + v.left });
    else if (o === 'add' && v.state !== 'off') { const d = (+min || 1) * 60000; this.set(v.state === 'run' ? { end: this.s.end + d, total: v.total + d } : { left: v.left + d, total: v.total + d }); }
    else if (o === 'stop') this.set({ state: 'off', left: 0, total: 0 });
    return this.view();
  }
}

/** Première place libre pour un widget, en colonnes depuis la droite de l'écran. */
function freeSpot(items, size, area) {
  const B = { s: [158, 158], m: [330, 158], l: [330, 330] }, [w, h] = B[size] || B.s, G = 14, box = (i) => { const [a, b] = B[i.size] || B.s; return { x: i.x, y: i.y, w: a, h: b }; };
  const hit = (x, y) => items.some((i) => { const b = box(i); return x < b.x + b.w + G - 1 && x + w + G - 1 > b.x && y < b.y + b.h + G - 1 && y + h + G - 1 > b.y; });
  for (let x = area.w - 20 - w; x >= 120; x -= 172) for (let y = area.top + 18; y + h <= area.h - area.bottom - 12; y += 172) if (!hit(x, y)) return { x, y };
  // Plus de place : les widgets se posent en escalier, pour rester tous saisissables
  const n = (items.length % 9) - 4; return { x: Math.round((area.w - w) / 2 + n * 26), y: Math.round((area.h - h) / 2 + n * 22) };
}
/** Place vraiment occupée par un widget : ceux sans cadre laissent voir le bureau autour d'eux. */
function body(i) {
  const [w, h] = { s: [158, 158], m: [330, 158], l: [330, 330] }[i.size] || [158, 158];
  if (i.type === 'accueil' && i.size === 'l') return { x: i.x, y: i.y + 46, w: 306, h: 240 }; if (i.type === 'dossiers') return { x: i.x + 98, y: i.y + 14, w: 232, h: 302 }; return { x: i.x, y: i.y, w, h };
}
const over = (a, b, m) => a.x < b.x + b.w + m && a.x + a.w + m > b.x && a.y < b.y + b.h + m && a.y + a.h + m > b.y;
/** Place la plus proche où le widget ne cache aucune icône. Renvoie null s'il est déjà bien placé, false s'il n'y a pas de place. */
function clearSpot(it, items, icons, area) {
  const at = (x, y) => body({ ...it, x, y }), blind = (b) => icons.some((i) => over(b, i, -5)); if (!blind(at(it.x, it.y))) return null;
  const others = items.filter((o) => o !== it).map(body), [w, h] = { s: [158, 158], m: [330, 158], l: [330, 330] }[it.size] || [158, 158]; let best = false, d0 = Infinity;
  for (let y = area.top + 12; y + h <= area.h - area.bottom - 8; y += 10) for (let x = 12; x + w <= area.w - 12; x += 10) { const d = (x - it.x) ** 2 + (y - it.y) ** 2; if (d >= d0) continue; const b = at(x, y); if (icons.some((i) => over(b, i, 4)) || others.some((o) => over(b, o, 10))) continue; d0 = d; best = { x, y }; }
  return best;
}
module.exports = { clearSpot, Feeds, Timer, freeSpot, codes, COINS };
