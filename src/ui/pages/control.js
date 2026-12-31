import { api, store } from '../lib/page.js';
import { icon, esc } from '../lib/icons.js';
import { battery, btOn } from '../lib/status.js';

// Centre de contrôle : l'icône allume ou coupe, le nom ouvre la liste.
const cfg = () => store.scene.config, uri = (url) => api('open-result', { kind: 'uri', url });
const fill = (i) => i.style.setProperty('--v', ((i.value - i.min) / (i.max - i.min)) * 100 + '%');
const throttle = (f, ms) => { let t, a; return (v) => { a = v; if (!t) { f(a); t = setTimeout(() => { t = null; if (a !== v) f(a); }, ms); } }; };
const ORDER = ['wifi', 'media', 'bluetooth', 'focus', 'battery', 'airplane', 'dark', 'night', 'capture', 'record', 'project', 'taskview', 'notifications', 'lock', 'wallpaper', 'display', 'sound'];
const STEPS = [1, 2, 3, 5, 10, 15, 20, 25, 30, 45, 60, 120, 180, 300, 0], mins = (m) => (m == null ? '–' : m === 0 ? 'Jamais' : m < 60 ? m + ' min' : Math.floor(m / 60) + ' h' + (m % 60 ? ' ' + (m % 60) : ''));
const lasts = (s) => { const m = Number.isFinite(s) && s > 0 ? Math.round(s / 60) : 0; return m ? (m >= 60 ? Math.floor(m / 60) + ' h ' + String(m % 60).padStart(2, '0') : m + ' min') : ''; };
let bat = null, batDraw = null; battery((b) => { bat = b; batDraw && batDraw(); });

/** Construit le panneau. pane : null (tout) ou 'wifi' | 'bluetooth' | 'battery' | 'sound' ; alone : ouvert seul depuis la barre ou le dock. */
export function control(v, cc, { pane = null, state, G }) {
  const alone = pane, S = () => state.status, act = (id) => api('act', { id }); let ed = false, outs = null, hold = 0, nets = null, devs = null, pw = null, ask = null, busy = '', msg = '', key = '', dead = false;
  const wifiSub = () => { const x = S().wifi || {}, l = S().link; return l && l.kind === 'lan' && !x.on ? 'Câble connecté' : !x.available ? 'Indisponible' : !x.on ? 'Désactivé' : l && l.kind === 'wifi' ? (l.internet ? l.name : 'Sans Internet') : l ? 'Non connecté' : x.name || 'Activé'; };
  const D = {
    wifi: { w: 1, i: 'wifi', t: 'Wi-Fi', on: () => S().wifi && S().wifi.on, s: wifiSub, f: () => (S().wifi && S().wifi.available ? radio('wifi') : uri('ms-settings:network-status')), p: 'wifi' },
    bluetooth: { w: 1, i: 'bluetooth', t: 'Bluetooth', on: () => btOn(S()), s: () => { const x = S().bluetooth || {}; return !x.available ? 'Indisponible' : x.on ? 'Activé' : 'Désactivé'; }, f: () => (S().bluetooth && S().bluetooth.available ? radio('bluetooth') : uri('ms-settings:bluetooth')), p: 'bluetooth' },
    focus: { w: 1, i: 'moon', t: 'Silence', on: () => S().focus, s: () => (S().focus ? 'Activé' : 'Désactivé'), f: () => act('focus') },
    battery: { w: 1, i: 'battery', t: 'Batterie', s: () => (bat ? Math.round(bat.level * 100) + ' %' + (bat.charging ? (bat.level >= 1 ? ', chargée' : ', en charge') : '') : 'Écran et veille'), p: 'battery' },
    airplane: { i: 'plane', t: 'Mode avion', on: () => { const a = ['wifi', 'bluetooth'].map((k) => S()[k]).filter((x) => x && x.available); return a.length > 0 && a.every((x) => !x.on); }, f: () => act('airplane') },
    dark: { i: 'dark', t: 'Thème sombre', on: () => S().dark, f: () => act('dark') }, night: { i: 'night', t: 'Éclairage nocturne', on: () => S().night, f: () => act('night') },
    capture: { i: 'capture', t: 'Capture d’écran', f: () => act('capture') }, record: { i: 'record', t: 'Enregistrer l’écran', f: () => act('record') }, project: { i: 'project', t: 'Projeter', x: 1, f: () => act('project') },
    taskview: { i: 'windows', t: 'Vue des fenêtres', x: 1, f: () => act('taskview') }, notifications: { i: 'bell', t: 'Notifications', x: 1, f: () => act('notifications') }, lock: { i: 'lock', t: 'Verrouiller', x: 1, f: () => act('lock') }, wallpaper: { i: 'shuffle', t: 'Fond suivant', f: () => act('wallpaper-next') }
  };
  const radio = async (kind) => { const x = S()[kind]; busy = kind; x.on = !x.on; hold = 0; draw(); await api('radio', { kind, on: x.on }); busy = ''; if (dead) return; if (kind === 'wifi') { nets = null; if (pane === 'wifi') loadWifi(); } if (kind === 'bluetooth' && pane === 'bluetooth') loadBt(); draw(); };
  const loadWifi = async () => { if (!(S().wifi && S().wifi.on)) return; msg = ''; let r = await api('wifi-list', false); if (dead || pane !== 'wifi') return; nets = r || []; busy = 'scan'; draw(); r = await api('wifi-list', true); if (dead) return; busy = ''; if (r && !r.err) nets = r; else if (r && !Array.isArray(nets)) nets = r; draw(); };
  const loadBt = async () => { if (!btOn(S())) return; devs = null; draw(); const r = await api('bt-list'); if (dead) return; devs = r || []; draw(); };
  const loadPw = async () => { pw = await api('power'); if (!dead) draw(); };
  const open = (p) => { pane = p; ask = null; msg = ''; key = ''; if (p === 'wifi') loadWifi(); if (p === 'bluetooth') loadBt(); if (p === 'battery') loadPw(); draw(true); };

  const sw = (k, on) => `<button class="sw" role="switch" aria-label="Activer" aria-checked="${!!on}" data-rad="${k}"></button>`;
  const foot = (u) => `<footer><button data-u="${u}">Détails</button><button data-back>${alone ? 'Fermer' : 'Terminé'}</button></footer>`;
  const sig = (n) => icon(n > 75 ? 'wifi' : n > 50 ? 'wifi2' : n > 25 ? 'wifi1' : 'wifi0', 21);
  const PANES = {
    wifi() {
      const w = S().wifi || {}, L = Array.isArray(nets) ? nets : null, cur = L && L.filter((n) => n.on), oth = L && L.filter((n) => !n.on);
      const line = (n) => `<button class="li ${n.on ? 'cur' : ''}" data-net="${esc(n.ssid)}">${sig(n.signal)}<span><b>${esc(n.ssid)}</b><small>${busy === 'net:' + n.ssid ? 'Connexion…' : n.on ? 'Connecté' : n.known ? 'Enregistré' : n.secure ? 'Protégé' : 'Ouvert'}</small></span>${n.secure ? icon('lock', 15) : ''}</button>${ask === n.ssid ? `<form class="key"><input type="password" placeholder="Mot de passe" aria-label="Mot de passe de ${esc(n.ssid)}" autocomplete="off" spellcheck="false"><button>Connecter</button></form>` : ''}`;
      const err = nets && nets.err ? { localisation: 'Windows demande d’activer la localisation pour montrer les réseaux.', carte: 'Aucune carte Wi-Fi trouvée.' }[nets.err] || 'La liste n’est pas disponible.' : '';
      return `<h2>Wi-Fi</h2><div class="top"><b>${w.on ? 'Activé' : 'Désactivé'}</b>${busy ? '<i class="spin"></i>' : ''}${sw('wifi', w.on)}</div><div class="list">${!w.on ? `<p>${w.available ? 'Active le Wi-Fi pour voir les réseaux.' : 'Aucune carte Wi-Fi trouvée.'}</p>` : err ? `<p>${err}</p><button class="li" data-u="${nets.err === 'localisation' ? 'ms-settings:privacy-location' : 'ms-availablenetworks:'}">${icon('gear', 20)}<span><b>Ouvrir les réglages Windows</b></span></button>` : !L ? '<p>Recherche de réseaux…</p>' : `${msg ? `<p class="msg" role="status">${esc(msg)}</p>` : ''}${cur.length ? '<h3>Réseau actuel</h3>' + cur.map(line).join('') : ''}${oth.length ? '<h3>Réseaux disponibles</h3>' + oth.map(line).join('') : busy ? '' : '<p>Aucun autre réseau à portée.</p>'}`}</div>${foot('ms-settings:network-wifi')}`;
    },
    bluetooth() {
      const b = S().bluetooth || {}, ic = (n) => icon(/casque|écouteur|buds|pods|headphone|headset|tws|airpod|ear/i.test(n) ? 'phones' : /pad|manette|controller|xbox|dualsense/i.test(n) ? 'pad' : /souris|mouse/i.test(n) ? 'mouse' : /clavier|keyboard/i.test(n) ? 'keyboard' : /phone|galaxy|redmi|pixel|téléphone/i.test(n) ? 'phone' : /desktop|laptop|pc/i.test(n) ? 'desktop' : /speaker|enceinte|jbl|sound/i.test(n) ? 'speaker' : 'bluetooth', 21);
      return `<h2>Bluetooth</h2><div class="top"><b>${b.on ? 'Activé' : 'Désactivé'}</b>${busy || (b.on && !devs) ? '<i class="spin"></i>' : ''}${sw('bluetooth', b.on)}</div><div class="list">${!b.on ? `<p>${b.available ? 'Active le Bluetooth pour voir tes appareils.' : 'Bluetooth indisponible sur ce PC.'}</p>` : !devs ? '<p>Recherche de tes appareils…</p>' : `${devs.length ? '<h3>Appareils associés</h3>' : '<p>Aucun appareil associé.</p>'}${devs.map((d) => `<button class="li ${d.on ? 'cur' : ''}" data-u="ms-settings:bluetooth">${ic(d.name)}<span><b>${esc(d.name)}</b><small>${d.on ? 'Connecté' : 'Non connecté'}</small></span></button>`).join('')}<button class="li" data-u="ms-settings-connectabledevices:devicediscovery">${icon('plus', 20)}<span><b>Rechercher un appareil</b></span></button>`}</div>${foot('ms-settings:bluetooth')}`;
    },
    battery() {
      const left = bat && lasts(bat.charging ? bat.chargingTime : bat.dischargingTime), st = (k, t) => `<div class="step"><span>${t}</span><button data-st="${k}" data-d="-1" aria-label="Moins">${icon('minus', 15, 2)}</button><output>${mins(pw[k])}</output><button data-st="${k}" data-d="1" aria-label="Plus">${icon('plus', 15, 2)}</button></div>`;
      const has = (a) => a.filter((x) => pw[x[0]] != null).map((x) => st(...x)).join('');
      return `<h2>${bat ? 'Batterie' : 'Alimentation'}</h2>${bat ? `<div class="big1"><b>${Math.round(bat.level * 100)} %</b><small>${bat.charging ? (left ? `En charge, pleine dans ${left}` : 'Branchée sur le secteur') : left ? `Encore ${left} environ` : 'Sur batterie'}</small></div><div class="jauge"><i style="width:${bat.level * 100}%" class="${bat.charging ? 'plug' : bat.level < 0.2 ? 'low' : ''}"></i></div>` : ''}<div class="list">${!pw ? '<p>Lecture des réglages…</p>' : `${pw.mode ? `<div class="modes" role="group" aria-label="Mode d’alimentation">${[['eco', 'leaf', 'Économie'], ['mid', 'battery', 'Équilibré'], ['max', 'bolt', 'Rapide']].map(([m, i, t]) => `<button data-mode="${m}" aria-pressed="${pw.mode === m}">${icon(i, 18)}${t}</button>`).join('')}</div>` : ''}<h3>Éteindre l’écran après</h3>${has(bat ? [['screenDc', 'Sur batterie'], ['screenAc', 'Branché']] : [['screenAc', 'Sans activité']])}<h3>Mettre en veille après</h3>${has(bat ? [['sleepDc', 'Sur batterie'], ['sleepAc', 'Branché']] : [['sleepAc', 'Sans activité']])}`}</div>${foot('ms-settings:powersleep')}`;
    }
  };
  const slider = (m, mk, off) => {
    const vol = S().volume, br = S().brightness;
    if (m === 'display') return `<div class="m sl ${off}" data-m="display" data-glass="panel">${mk}<header>Écran</header><div class="row">${icon('sunlow', 18)}<input type="range" min="0" max="100" value="${br >= 0 ? br : 50}" ${br >= 0 ? '' : 'disabled title="Cet écran ne permet pas le réglage"'} aria-label="Luminosité" data-r="brightness">${icon('sun', 20)}</div></div>`;
    return `<div class="m sl ${off}" data-m="sound" data-glass="panel">${mk}<header>Son<button data-o aria-label="Sorties audio">${icon(outs ? 'chevrond' : 'chevron', 16)}</button></header><div class="row"><button data-mute aria-label="Couper le son">${icon(vol && vol.mute ? 'mute' : 'volume0', 18)}</button><input type="range" min="0" max="100" value="${vol ? vol.v : 0}" ${vol ? '' : 'disabled'} aria-label="Volume" data-r="volume">${icon('volume', 20)}</div>${outs ? `<div class="outs">${outs.map((o) => `<button data-out="${esc(o.id)}">${esc(o.name)}${o.on ? icon('check', 16, 2) : ''}</button>`).join('') || 'Aucune sortie audio'}</div>` : ''}</div>`;
  };
  function all() {
    const on = cfg().control.modules, show = ORDER.filter((m) => ed || on.includes(m)), mk = (m) => (ed ? `<span class="mk">${icon(on.includes(m) ? 'minus' : 'plus', 14, 2.4)}</span>` : ''), off = (m) => (ed && !on.includes(m) ? 'off' : ''); let h = '', r = '';
    const flush = () => { if (r) h += `<div class="rnds">${r}</div>`; r = ''; };
    for (const m of show) {
      if (m === 'display' || m === 'sound') { flush(); h += slider(m, mk(m), off(m)); continue; }
      if (m === 'media') { flush(); const d = state.media; h += `<div class="m media ${off(m)}" data-m="media" data-glass="panel">${mk(m)}<div class="mt"><div class="art">${d && d.art ? `<img src="${esc(d.art)}" alt="">` : icon('music', 20)}</div><div><b>${esc(d && d.title ? d.title : 'Rien en lecture')}</b><small>${esc((d && d.artist) || 'Lance un morceau')}</small></div></div><div class="ctl"><button data-c="prev" aria-label="Précédent">${icon('prev', 21)}</button><button data-c="toggle" aria-label="Lecture ou pause">${icon(d && d.playing ? 'pause' : 'play', 21)}</button><button data-c="next" aria-label="Suivant">${icon('next', 21)}</button></div></div>`; continue; }
      const d = D[m], a = d.on && d.on();
      if (d.w) { flush(); h += `<div class="m wide ${a ? 'on' : ''} ${off(m)}" data-m="${m}" data-glass="panel">${mk(m)}<button class="disc" ${d.f ? 'data-tog' : ''} aria-label="${d.f ? 'Activer ou couper' : 'Ouvrir'} : ${d.t}" aria-pressed="${!!a}">${icon(d.i, 21)}</button><button class="nm"><b>${d.t}</b><small>${esc(d.s())}</small></button></div>`; } else r += `<button class="m rnd ${a ? 'on' : ''} ${off(m)}" data-m="${m}" data-glass="panel" title="${d.t}" aria-label="${d.t}">${mk(m)}${icon(d.i, 22)}</button>`;
    }
    flush(); const now = new Date();
    return `<div class="hd" data-glass="panel"><span><b>${now.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}</b> ${now.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })}</span>${ed ? '<button data-ed>Terminé</button>' : `<button data-ed title="Modifier">${icon('pencil', 18)}</button><button data-pow title="Veille, redémarrer, éteindre">${icon('power', 18)}</button><button data-set title="Réglages">${icon('gear', 18)}</button>`}</div>${h}`;
  }
  let last = '';
  function draw(force) {
    if (dead || (Date.now() < hold && !force)) return; const f = cc.querySelector('.key input'); if (f) key = f.value; const foc = f && document.activeElement === f, y = cc.querySelector('.list')?.scrollTop;
    const h = pane === 'sound' ? slider('sound', '', '') + '<button class="m lien" data-u="ms-settings:sound" data-glass="panel">Réglages du son…</button>' : pane ? `<div class="pane" data-glass="soft">${PANES[pane]()}</div>` : all();
    if (h === last && !force) return; last = h; cc.className = (ed ? 'ed ' : '') + (pane && pane !== 'sound' ? 'solo' : ''); cc.innerHTML = h;
    const l = cc.querySelector('.list'); if (l && y) l.scrollTop = y; const n = cc.querySelector('.key input'); if (n) { n.value = key; if (foc || force) n.focus(); }
    cc.querySelectorAll('input[type=range]').forEach(fill); fit(); G.kick(300);
  }
  /** Tient toujours dans l'écran, même petit. */
  function fit() { cc.style.zoom = 1; const room = innerHeight - 24 - (parseFloat(cc.style.top) || parseFloat(cc.style.bottom) || 0), h = cc.offsetHeight; if (h > room) cc.style.zoom = Math.max(0.6, room / h); }
  const push = { volume: throttle((x) => api('volume', x), 40), brightness: throttle((x) => api('brightness', x), 90) };
  cc.oninput = (e) => { if (!e.target.dataset.r || ed) return; hold = Date.now() + 900; fill(e.target); S()[e.target.dataset.r] = e.target.dataset.r === 'volume' ? { v: +e.target.value, mute: false } : +e.target.value; push[e.target.dataset.r](+e.target.value); };
  const join = async (ssid, k) => { busy = 'net:' + ssid; msg = ''; ask = null; draw(true); const r = await api('wifi-connect', { ssid, key: k || '' }); if (dead) return; busy = ''; key = ''; if (r === 'cle') ask = ssid; else if (r === 'entreprise') return uri('ms-availablenetworks:'); else msg = r === 'ok' ? `Connecté à ${ssid}` : k ? 'Mot de passe refusé ou réseau trop loin.' : 'Connexion impossible à ce réseau.'; const l = await api('wifi-list', false); if (Array.isArray(l)) nets = l; draw(true); };
  cc.onsubmit = (e) => { e.preventDefault(); const k = cc.querySelector('.key input').value; if (k && ask) join(ask, k); };
  cc.onclick = async (e) => {
    const q = (s) => e.target.closest(s); let t;
    if ((t = q('[data-u]'))) return uri(t.dataset.u);
    if (q('[data-back]')) { if (alone) return api('close'); pane = null; return draw(true); }
    if ((t = q('[data-rad]'))) return D[t.dataset.rad].f();
    if ((t = q('[data-net]'))) { const n = nets.find((x) => x.ssid === t.dataset.net); if (!n || busy.startsWith('net:') || n.on) return; if (!n.easy) return uri('ms-availablenetworks:'); if (n.secure && !n.known) { ask = ask === n.ssid ? null : n.ssid; key = ''; return draw(true); } return join(n.ssid); }
    if ((t = q('[data-st]'))) { const k = t.dataset.st, i = STEPS.findIndex((x) => x === pw[k] || (x !== 0 && x > pw[k])), j = Math.max(0, Math.min(STEPS.length - 1, (i < 0 ? STEPS.length - 1 : i) + +t.dataset.d)); pw = (await api('power-set', { k, v: STEPS[j] })) || pw; return draw(); }
    if ((t = q('[data-mode]'))) { pw = (await api('power-mode', t.dataset.mode)) || pw; return draw(); }
    if (q('[data-ed]')) { ed = !ed; return draw(true); }
    if (q('[data-set]')) return act('settings');
    if ((t = q('[data-pow]'))) { const r = t.getBoundingClientRect(), a = (id) => ({ act: [id] }); return api('menu', { items: [{ t: 'Verrouiller', ...a('lock') }, { t: 'Mettre en veille', ...a('sleep') }, 0, { t: 'Redémarrer…', ...a('restart') }, { t: 'Éteindre…', ...a('shutdown') }], x: r.right, y: r.bottom + 6, side: 'end' }); }
    if (q('[data-mute]') && !ed) return act('mute');
    const m = q('[data-m]'); if (!m) return; const id = m.dataset.m;
    if (ed) { const on = cfg().control.modules; await api('set', { control: { modules: on.includes(id) ? on.filter((x) => x !== id) : ORDER.filter((x) => x === id || on.includes(x)) } }); return draw(true); }
    if ((t = q('[data-c]'))) { state.media = await api('media', t.dataset.c); return draw(); }
    if (q('[data-o]')) { outs = outs ? null : (await api('outputs')) || []; return draw(true); }
    if ((t = q('[data-out]'))) { outs = await api('set-output', t.dataset.out); return draw(true); }
    const d = D[id]; if (!d) return; if (d.p && !q('[data-tog]')) return open(d.p); if (d.x) await api('close', true); if (d.f) d.f();
  };
  if (!pane) api('media').then((m) => { state.media = m; draw(); }); if (pane === 'sound') api('outputs').then((o) => { outs = o || []; draw(true); });
  if (pane && pane !== 'sound') open(pane); else draw(true); requestAnimationFrame(fit); batDraw = () => draw();
  return { draw: () => draw(), stop: () => { dead = true; batDraw = null; } };
}
