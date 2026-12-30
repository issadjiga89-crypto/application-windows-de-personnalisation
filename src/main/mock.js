'use strict';
// Faux Windows, pour développer et tester l'interface sur n'importe quel système.
module.exports = (host) => {
  const names = ['Explorateur de fichiers', 'Discord', 'Spotify', 'Google Chrome', 'Steam', 'Visual Studio Code', 'OBS Studio', 'Bloc-notes', 'Calculatrice', 'Paint', 'Photos', 'Paramètres', 'Word', 'Excel', 'PowerPoint', 'Outlook', 'WhatsApp', 'VLC', 'Blender', 'Figma', 'Terminal', 'Firefox', 'Microsoft Edge', 'Horloge', 'Météo', 'Caméra'];
  const apps = names.map((n) => ({ name: n, id: n === 'Explorateur de fichiers' ? 'Microsoft.Windows.Explorer' : 'app.' + n.replace(/\W/g, ''), target: 'C:\\Apps\\' + n + '.exe' }));
  let wins = [['Discord', 'Discord'], ['Spotify', 'Spotify Premium'], ['Google Chrome', 'Nouvel onglet'], ['Visual Studio Code', 'main.js - nacre']]
    .map(([n, t], i) => ({ hwnd: 100 + i, title: t, exe: 'C:\\Apps\\' + n + '.exe', aumid: 'app.' + n.replace(/\W/g, ''), min: i === 1, max: false, rect: { x: 300, y: 120, w: 900, h: 560 } }));
  const st = { volume: { v: 46, mute: false }, brightness: 62, wifi: { available: true, on: true, name: 'Maison', bars: 4 }, bluetooth: { available: true, on: true }, dark: true, night: false, focus: false };
  let playing = true; const pw = { screenDc: 5, screenAc: 10, sleepDc: 15, sleepAc: 30, mode: 'mid' };
  const fg = () => ({ ...wins[2], app: true, desktop: false, fullscreen: false, rect: { x: 300, y: 120, w: 900, h: 560 } });
  setTimeout(() => { host.emit('windows', wins); host.emit('foreground', fg()); }, 300);
  host.setWins = (l) => { wins = l; host.emit('windows', wins); }; host.getWins = () => wins;
  const log = (host.calls = []);
  return (m, a) => {
    log.push({ m, a });
    switch (m) {
      case 'apps': return apps;
      case 'windows': return wins;
      case 'foreground': return fg();
      case 'status': return st;
      case 'volume': st.volume = { v: a.v, mute: false }; return true;
      case 'mute': st.volume.mute = a.on; return true;
      case 'brightness': st.brightness = a.v; return true;
      case 'radio': st[a.kind].on = a.on; return st[a.kind];
      case 'dark': case 'night': case 'focus': return (st[m] = a.on);
      case 'net': return { link: st.wifi.on ? { kind: 'wifi', name: 'Maison', bars: 3, internet: true } : { kind: 'none', internet: false }, wifi: { ...st.wifi }, bluetooth: { ...st.bluetooth } };
      case 'wifiList': return [['Maison', 88, 1, 1, 1], ['Bureau 5G', 71, 1, 0, 1], ['Café du port', 52, 0, 0, 0], ['Livebox-A3F0', 34, 1, 0, 0], ['Entreprise', 20, 1, 0, 0]].map(([ssid, signal, secure, on, known]) => ({ ssid, signal, secure: !!secure, on: !!on && st.wifi.on, known: !!known, easy: ssid !== 'Entreprise' }));
      case 'wifiConnect': return a.ssid === 'Livebox-A3F0' && !a.key ? 'cle' : 'ok';
      case 'notifs': return { ok: true, list: [{ id: 11, app: 'WhatsApp', aumid: 'app.WhatsApp', title: 'Awa', text: 'Tu viens ce soir ?', at: Date.now() - 4 * 60000 }, { id: 12, app: 'Outlook', aumid: 'app.Outlook', title: 'Facture de décembre', text: 'Votre facture est disponible.\nMerci de votre confiance.', at: Date.now() - 3 * 3600000 }] };
      case 'lockImage': return require('fs').existsSync(a.path);
      case 'tray': { const l = require('fs').readdirSync(process.env.NACRE_FIXTURES || '.').filter((f) => /^i\d/.test(f)).sort(); return [['OneDrive', 'OneDrive - Personnel\nÀ jour'], ['Steam', 'Steam'], ['AnyDesk', 'AnyDesk'], ['Copilot', 'Copilot'], ['QuickShare', 'Quick Share'], ['Claude', 'Claude'], ['SecurityHealthSystray', 'Sécurité Windows : action recommandée'], ['explorer', 'Retirer le périphérique en toute sécurité'], ['explorer', 'Haut-parleurs (Realtek) : 46%']].map(([e, tip], i) => ({ hwnd: 500 + i, uid: 1, pid: 900 + i, exe: 'C:\\P\\' + e + '.exe', cls: 'c' + i, tip, hidden: i > 1, img: l.length ? 'data:image/png;base64,' + require('fs').readFileSync(process.env.NACRE_FIXTURES + '/' + l[i % l.length]).toString('base64') : 'data:,' })); }
      case 'btList': return [{ name: 'Casque sans fil', on: true }, { name: 'Manette', on: false }, { name: 'Souris MX', on: false }];
      case 'power': return pw; case 'powerSet': pw[a.k] = a.v; return pw; case 'powerMode': pw.mode = a.mode; return pw;
      case 'restoreAll': { const n = wins.filter((w) => w.min).length; wins = wins.map((w) => ({ ...w, min: false })); host.emit('windows', wins); return n; }
      case 'media': if (a.cmd === 'toggle') playing = !playing; return { title: 'Face B', artist: 'Piste de démonstration', art: null, playing, pos: 61, dur: 214 };
      case 'outputs': return [{ id: '1', name: 'Haut-parleurs (Realtek)', on: true }, { id: '2', name: 'Casque Bluetooth', on: false }];
      case 'files': return a.q.length > 1 ? [{ name: a.q + ' - notes.docx', path: 'C:\\Users\\Moi\\Documents\\' + a.q + ' - notes.docx', type: '.docx' }] : [];
      case 'trash': return { count: 3, size: 1024 };
      case 'look': return a.hwnds.map((h) => { const w = wins.find((x) => x.hwnd === h); return { hwnd: h, on: !!w, min: !!w && w.min, fg: !!w && h === wins[2]?.hwnd, shown: !!w }; });
      case 'thumbs': return a.list.map(() => false);
      case 'icons': return (host.desk || { items: [] }).items.map((i) => ({ x: i.x - 13, y: i.y, w: 74, h: 84 }));
      case 'iconGrid': return host.desk ? { left: 0, top: 0, ...host.desk, items: host.desk.items.map((i) => ({ ...i })) } : null;
      case 'iconMove': for (const m of a.list) Object.assign(host.desk.items.find((i) => i.id === m.id), { x: m.x, y: m.y }); return a.list.length;
      case 'behind': return { no: true };
      case 'minimize': case 'show': wins = wins.map((w) => (w.hwnd === a.hwnd ? { ...w, min: m === 'minimize' } : w)); host.emit('windows', wins); return true;
      case 'close': wins = wins.filter((w) => w.hwnd !== a.hwnd); host.emit('windows', wins); return true;
      case 'icon': case 'capwin': {
        const d = process.env.NACRE_FIXTURES, fs = require('fs'); if (!d) return null;
        if (m === 'icon') { const l = fs.readdirSync(d).filter((f) => /^i\d/.test(f)).sort(); let h = 0; for (const c of a.path) h = (h * 31 + c.charCodeAt(0)) >>> 0; return { img: fs.readFileSync(d + '/' + l[h % l.length]).toString('base64') }; }
        return { rect: { x: 300, y: 120, width: 900, height: 560 }, img: 'data:image/png;base64,' + fs.readFileSync(d + '/win.png').toString('base64') };
      }
      case 'capture': { const d = process.env.NACRE_FIXTURES; return d ? 'data:image/png;base64,' + require('fs').readFileSync(d + '/win.png').toString('base64') : null; }
      default: return true;
    }
  };
};
