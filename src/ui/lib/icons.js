const P = {
  speed: '<path d="M4.200 17.500a9 9 0 1 1 15.600 0M12 13.500l4-5"/><circle cx="12" cy="13.500" r="1.600" fill="currentColor"/>', undo: '<path d="M8.500 5 4.500 9l4 4M5 9h9a5.500 5.500 0 0 1 0 11h-3"/>',
  up: '<path d="M12 19V5.500M6.500 11 12 5.500 17.500 11"/>', down: '<path d="M12 5v13.500M6.500 13 12 18.500 17.500 13"/>',
  start: '<rect x="4" y="4" width="7" height="7" rx="2.2" fill="currentColor"/><rect x="13" y="4" width="7" height="7" rx="2.2" fill="currentColor"/><rect x="4" y="13" width="7" height="7" rx="2.2" fill="currentColor"/><rect x="13" y="13" width="7" height="7" rx="2.2" fill="currentColor"/>',
  widgets: '<rect x="3.500" y="3.500" width="7.500" height="10" rx="2.200"/><rect x="13" y="3.500" width="7.500" height="5.500" rx="2"/><rect x="13" y="11" width="7.500" height="9.500" rx="2.200"/><rect x="3.500" y="15.500" width="7.500" height="5" rx="2"/>',
  timer: '<circle cx="12" cy="13.500" r="7.200"/><path d="M12 9.500v4l2.500 1.800M9.500 3.500h5M12 3.500v2.800M18 6.800l1.300 1.300"/>', download: '<path d="M12 4v10.500M7.500 10.500 12 15l4.500-4.500M5 19.500h14"/>',
  coins: '<ellipse cx="12" cy="6.500" rx="6.500" ry="2.800"/><path d="M5.500 6.500v5.500c0 1.500 2.900 2.800 6.500 2.800s6.500-1.300 6.500-2.800V6.500M5.500 12v5.500c0 1.500 2.900 2.800 6.500 2.800s6.500-1.300 6.500-2.800V12"/>', capsule: '<rect x="3" y="8" width="18" height="8" rx="4" fill="currentColor"/>',
  eye: '<path d="M4 4l16 16M9.500 5.700A9.600 9.600 0 0 1 12 5.400c5.500 0 8.700 6.600 8.700 6.600a15 15 0 0 1-2.500 3.300M6.200 7.800A14.800 14.800 0 0 0 3.300 12s3.200 6.600 8.700 6.600a9 9 0 0 0 4-.9M9.800 10a3 3 0 0 0 4.200 4.200"/>',
  wifi2: '<g fill="none" stroke-width="2.9" stroke-linecap="butt"><path d="M2.86 9.4a13.4 13.4 0 0 1 18.28 0" opacity=".28"/><path d="M5.93 12.7a8.900 8.900 0 0 1 12.140 0"/></g><path d="M8.660 15.600a4.900 4.900 0 0 1 6.680 0L12 19.200z" fill="currentColor" stroke-width=".8"/>',
  wifi1: '<g fill="none" stroke-width="2.9" stroke-linecap="butt"><path d="M2.86 9.4a13.4 13.4 0 0 1 18.28 0" opacity=".28"/><path d="M5.93 12.7a8.900 8.900 0 0 1 12.140 0" opacity=".28"/></g><path d="M8.660 15.600a4.900 4.900 0 0 1 6.680 0L12 19.200z" fill="currentColor" stroke-width=".8"/>',
  wifi0: '<g fill="none" stroke-width="2.9" stroke-linecap="butt"><path d="M2.86 9.4a13.4 13.4 0 0 1 18.28 0" opacity=".28"/><path d="M5.93 12.7a8.900 8.900 0 0 1 12.140 0" opacity=".28"/></g><path d="M8.660 15.600a4.900 4.900 0 0 1 6.680 0L12 19.200z" fill="currentColor" stroke-width=".8" opacity=".28"/>',
  wifino: '<g fill="none" stroke-width="2.9" stroke-linecap="butt"><path d="M2.86 9.4a13.4 13.4 0 0 1 18.28 0" opacity=".28"/><path d="M5.93 12.7a8.900 8.900 0 0 1 12.140 0" opacity=".28"/></g><path d="M8.660 15.600a4.900 4.900 0 0 1 6.680 0L12 19.200z" fill="currentColor" stroke-width=".8" opacity=".28"/><path d="M20 14.500v3.200M20 20.800h.01" stroke-width="2.300"/>',
  wifierr: '<g fill="none" stroke-width="2.9" stroke-linecap="butt"><path d="M2.86 9.4a13.4 13.4 0 0 1 18.28 0"/><path d="M5.93 12.7a8.900 8.900 0 0 1 12.140 0"/></g><path d="M8.660 15.600a4.900 4.900 0 0 1 6.680 0L12 19.200z" fill="currentColor" stroke-width=".8"/><path d="M20 14.500v3.200M20 20.800h.01" stroke-width="2.300"/>',
  wifioff: '<g fill="none" stroke-width="2.9" stroke-linecap="butt"><path d="M2.86 9.4a13.4 13.4 0 0 1 18.28 0" opacity=".28"/><path d="M5.93 12.7a8.900 8.900 0 0 1 12.140 0" opacity=".28"/></g><path d="M8.660 15.600a4.900 4.900 0 0 1 6.680 0L12 19.200z" fill="currentColor" stroke-width=".8" opacity=".28"/><path d="m4.500 4 15 16.500" stroke-width="2.200"/>',
  wirederr: '<rect x="8.5" y="3.5" width="7" height="6" rx="1.5"/><path d="M12 9.500v5M5.500 20v-3.500a2 2 0 0 1 2-2h5"/><path d="M18.500 14v3.500M18.500 20.500h.01" stroke-width="2"/>',
  plane: '<g transform="rotate(90 12 12)"><path d="M10.300 4.200a1.700 1.700 0 0 1 3.400 0v5.100l6.800 4.200v2l-6.800-2v4l2 1.600V20.700L12 19.700l-3.700 1v-1.600l2-1.600v-4l-6.800 2v-2l6.800-4.200z" fill="currentColor" stroke-width=".9"/></g>',
  pencil: '<path d="m5 19 .9-3.900L15.700 5.300a1.900 1.900 0 0 1 2.700 0l.3.3a1.900 1.900 0 0 1 0 2.700L8.900 18.100zM14 7l3 3"/>',
  battery: '<rect x="3" y="8" width="15.500" height="8.500" rx="2.500"/><path d="M21 11v2.500"/><rect x="5.300" y="10.300" width="7.500" height="3.900" rx="1" fill="currentColor" stroke="none"/>',
  leaf: '<path d="M5 19c0-9 5-14 15-14 0 10-5 14.500-11.500 13.500M5 19c2-4.500 5-7 9-8.500"/>',
  bolt: '<path d="M13 3.500 6 13.500h5l-1 7 7.500-10.500H12z"/>',
  phones: '<path d="M4.500 15v-2.500a7.500 7.500 0 0 1 15 0V15"/><rect x="3.500" y="14" width="4" height="6" rx="1.800"/><rect x="16.500" y="14" width="4" height="6" rx="1.800"/>',
  pad: '<path d="M7.500 8h9a4.500 4.500 0 0 1 4.400 3.700l.7 4a2.300 2.300 0 0 1-4 1.900L15.500 15h-7l-2.100 2.600a2.300 2.300 0 0 1-4-1.900l.7-4A4.500 4.500 0 0 1 7.500 8zM8 10.300v2.400M6.800 11.500h2.400M15.800 11.500h.01"/>',
  mouse: '<rect x="7" y="3.500" width="10" height="17" rx="5"/><path d="M12 7v3"/>',
  phone: '<rect x="7" y="3" width="10" height="18" rx="2.500"/><path d="M11 18h2"/>',
  layout: '<rect x="3" y="4.500" width="18" height="15" rx="3"/><path d="M12 4.500v15M12 12h9"/>',
  search: '<circle cx="10.5" cy="10.5" r="6"/><path d="m15 15 5 5"/>',
  control: '<rect x="3" y="4" width="18" height="7" rx="3.5"/><circle cx="16.8" cy="7.5" r="1.4" fill="currentColor"/><rect x="3" y="13" width="18" height="7" rx="3.5"/><circle cx="7.2" cy="16.5" r="1.4" fill="currentColor"/>',
  apps: '<g fill="currentColor" stroke="none"><rect x="3.5" y="3.5" width="4.6" height="4.6" rx="1.4"/><rect x="9.7" y="3.5" width="4.6" height="4.6" rx="1.4"/><rect x="15.9" y="3.5" width="4.6" height="4.6" rx="1.4"/><rect x="3.5" y="9.7" width="4.6" height="4.6" rx="1.4"/><rect x="9.7" y="9.7" width="4.6" height="4.6" rx="1.4"/><rect x="15.9" y="9.7" width="4.6" height="4.6" rx="1.4"/><rect x="3.5" y="15.9" width="4.6" height="4.6" rx="1.4"/><rect x="9.7" y="15.9" width="4.6" height="4.6" rx="1.4"/><rect x="15.9" y="15.9" width="4.6" height="4.6" rx="1.4"/></g>',
  gear: '<circle cx="12" cy="12" r="3.1"/><path d="M12 2.8v2.6M12 18.6v2.6M2.8 12h2.6M18.6 12h2.6M5.5 5.5l1.8 1.8M16.7 16.7l1.8 1.8M18.5 5.5l-1.8 1.8M7.3 16.7l-1.8 1.8"/><circle cx="12" cy="12" r="6.6"/>',
  dock: '<rect x="3" y="4" width="18" height="16" rx="3"/><rect x="6.5" y="14" width="11" height="3.2" rx="1.6" fill="currentColor" stroke="none"/>',
  bar: '<rect x="3" y="4" width="18" height="16" rx="3"/><path d="M3 9h18"/><path d="M6 6.6h3" stroke-width="1.8"/>',
  image: '<rect x="3" y="4.5" width="18" height="15" rx="3"/><path d="m3.5 17 5-5 4 4 2.5-2.5 5.5 5"/><circle cx="15.8" cy="9" r="1.5"/>',
  rocket: '<path d="M9 14.5c0-6 3.5-10 11-10.5 0 7.5-4.5 11-10.5 11z"/><path d="M9 9H5.5L3.5 12.5 7 13M15 15v3.5L11.5 20.5 11 17"/><circle cx="14.8" cy="9.2" r="1.5"/><path d="M6.5 16.5c-1.5.5-2.3 2-2.5 3.5 1.5-.2 3-1 3.5-2.5"/>',
  folder: '<path d="M3 7.2A2.2 2.2 0 0 1 5.2 5h3.3c.7 0 1.3.3 1.7.8l1 1.2h7.6A2.2 2.2 0 0 1 21 9.2v7.6A2.2 2.2 0 0 1 18.8 19H5.2A2.2 2.2 0 0 1 3 16.8z"/>',
  file: '<path d="M6 5.5A2.5 2.5 0 0 1 8.5 3H14l5 5v10.5a2.5 2.5 0 0 1-2.5 2.5h-8A2.5 2.5 0 0 1 6 18.5z"/><path d="M13.5 3.5V8.5h5"/>',
  globe: '<circle cx="12" cy="12" r="8.5"/><path d="M3.5 12h17M12 3.5c2.5 2.5 3.6 5.4 3.6 8.5s-1.1 6-3.6 8.5c-2.5-2.5-3.6-5.4-3.6-8.5S9.5 6 12 3.5z"/>',
  terminal: '<rect x="3" y="4.5" width="18" height="15" rx="3"/><path d="m7 9.5 3 2.5-3 2.5M12.5 15h4"/>',
  window: '<rect x="3" y="4.5" width="18" height="15" rx="3"/><path d="M3 9h18"/>',
  windows: '<rect x="8" y="4" width="13" height="10" rx="2.2"/><path d="M5.5 8A2.5 2.5 0 0 0 3 10.5v6A2.5 2.5 0 0 0 5.5 19h9a2.5 2.5 0 0 0 2.3-1.5"/>',
  desktop: '<rect x="3" y="4" width="18" height="12.5" rx="2.5"/><path d="M9 20.5h6M12 16.5v4"/>',
  text: '<path d="M5 6.5V5h14v1.5M12 5v14M9.5 19h5"/>',
  keyboard: '<rect x="2.5" y="6" width="19" height="12" rx="2.8"/><path d="M6.3 10h.01M9.4 10h.01M12.5 10h.01M15.6 10h.01M18 10h.01M8 14.2h8" stroke-width="1.9"/>',
  play: '<path d="M7.5 5.2v13.6c0 .8.9 1.3 1.6.9l10.5-6.8a1.1 1.1 0 0 0 0-1.8L9.1 4.3c-.7-.4-1.6.1-1.6.9z" fill="currentColor" stroke="none"/>',
  pause: '<g fill="currentColor" stroke="none"><rect x="6.5" y="4.5" width="4" height="15" rx="1.5"/><rect x="13.5" y="4.5" width="4" height="15" rx="1.5"/></g>',
  next: '<path d="M4 6.5v11l7.5-5.5zM12 6.5v11l7.5-5.5z"/>', prev: '<path d="M20 6.5v11L12.5 12zM12 6.5v11L4.5 12z"/>',
  volume: '<path d="M4 9.5v5h3.2L12 18.5v-13L7.2 9.5z"/><path d="M15 9.2a4 4 0 0 1 0 5.6M17.5 6.7a7.5 7.5 0 0 1 0 10.6"/>',
  volume0: '<path d="M6 9.5v5h3.2l4.8 4v-13l-4.8 4z"/>',
  mute: '<path d="M4 9.5v5h3.2L12 18.5v-13L7.2 9.5z"/><path d="m16 9.5 5 5M21 9.5l-5 5"/>',
  sun: '<circle cx="12" cy="12" r="3.8"/><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6 7 7M17 17l1.4 1.4M18.4 5.6 17 7M7 17l-1.4 1.4"/>',
  sunlow: '<circle cx="12" cy="12" r="3.2"/><path d="M12 5.5h.01M12 18.5h.01M5.5 12h.01M18.5 12h.01M7.4 7.4h.01M16.6 16.6h.01M16.6 7.4h.01M7.4 16.6h.01" stroke-width="2"/>',
  dark: '<circle cx="12" cy="12" r="8"/><path d="M12 4a8 8 0 0 1 0 16z" fill="currentColor" stroke="none"/><path d="M12 8.2a3.8 3.8 0 0 0 0 7.6z" fill="currentColor" stroke="none"/>',
  night: '<circle cx="12" cy="12" r="3.8"/><path d="M12 8.2a3.8 3.8 0 0 1 0 7.6z" fill="currentColor"/><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6 7 7M17 17l1.4 1.4M18.4 5.6 17 7M7 17l-1.4 1.4"/>',
  moon: '<path d="M19.5 14.2A8 8 0 0 1 9.8 4.5a8 8 0 1 0 9.7 9.7z"/>',
  capture: '<path d="M3.5 8V6A2.5 2.5 0 0 1 6 3.5h2M16 3.5h2A2.5 2.5 0 0 1 20.5 6v2M20.5 16v2a2.5 2.5 0 0 1-2.5 2.5h-2M8 20.5H6A2.5 2.5 0 0 1 3.5 18v-2"/><rect x="7" y="9" width="10" height="7" rx="1.8"/><circle cx="12" cy="12.5" r="1.6"/>',
  record: '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3.8" fill="currentColor" stroke="none"/>',
  project: '<rect x="7.5" y="4.5" width="13" height="9" rx="2"/><path d="M5 9.5a1.5 1.5 0 0 0-1.5 1.5v4A1.5 1.5 0 0 0 5 16.5h10M3 19.5h18"/>',
  bell: '<path d="M6 10.5a6 6 0 0 1 12 0c0 4 1.5 5.5 1.5 5.5h-15S6 14.5 6 10.5zM10 19a2.2 2.2 0 0 0 4 0"/>',
  trash: '<path d="M5 7h14M9.5 7V4.5h5V7M6.5 7l.9 11.2A2 2 0 0 0 9.4 20h5.2a2 2 0 0 0 2-1.8L17.5 7M10.3 10.5v6M13.7 10.5v6"/>',
  lock: '<rect x="5" y="10.5" width="14" height="9.5" rx="2.5"/><path d="M8 10.5V8a4 4 0 0 1 8 0v2.5"/>',
  restart: '<path d="M19 12a7 7 0 1 1-2.2-5.1M17.5 3.5v4h-4"/>', power: '<path d="M12 3.5v8M7 6.5a7.5 7.5 0 1 0 10 0"/>',
  close: '<path d="m6.5 6.5 11 11M17.5 6.5l-11 11"/>', minus: '<path d="M6 12h12"/>', square: '<rect x="6.5" y="6.5" width="11" height="11" rx="1.5"/>', plus: '<path d="M12 5.5v13M5.5 12h13"/>', check: '<path d="m5.5 12.5 4.5 4.5 8.5-10"/>',
  wifi: '<g fill="none" stroke-width="2.9" stroke-linecap="butt"><path d="M2.86 9.4a13.4 13.4 0 0 1 18.28 0"/><path d="M5.93 12.7a8.900 8.900 0 0 1 12.140 0"/></g><path d="M8.660 15.600a4.900 4.900 0 0 1 6.680 0L12 19.200z" fill="currentColor" stroke-width=".8"/>',
  wired: '<rect x="8.5" y="3.5" width="7" height="6" rx="1.5"/><path d="M12 9.5v5M5.5 20v-3.5a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2V20"/>',
  bluetooth: '<path d="m6.800 7.800 10.400 8.400-5.200 4.600V3.200l5.200 4.600L6.800 16.200" stroke-width="2.200"/>', music: '<path d="M9 17.5V5.5l11-2v12"/><circle cx="6.5" cy="17.5" r="2.5"/><circle cx="17.5" cy="15.5" r="2.5"/>',
  speaker: '<rect x="6" y="3" width="12" height="18" rx="3"/><circle cx="12" cy="14.5" r="3.2"/><circle cx="12" cy="7.3" r="1.2"/>', chevron: '<path d="m9.5 6 6 6-6 6"/>', chevrond: '<path d="m6 9.5 6 6 6-6"/>', chevronu: '<path d="m6 14.5 6-6 6 6"/>',
  calc: '<rect x="5" y="3" width="14" height="18" rx="3"/><path d="M8.5 7.5h7M8.7 12h.01M12 12h.01M15.3 12h.01M8.7 16.5h.01M12 16.5h.01M15.3 16.5h.01" stroke-width="1.9"/>',
  glass: '<path d="M12 3.5s-6.5 6.8-6.5 11.2a6.5 6.5 0 0 0 13 0C18.5 10.3 12 3.5 12 3.5z"/><path d="M9 14.5a3 3 0 0 0 2.5 3"/>', info: '<circle cx="12" cy="12" r="8.5"/><path d="M12 11v5M12 8h.01" stroke-width="1.9"/>',
  pin: '<path d="M9 4h6l-.8 6 3.3 3.5h-11L9.8 10zM12 13.5V20"/>', home: '<path d="m4 11 8-7 8 7v7.5A1.5 1.5 0 0 1 18.5 20h-13A1.5 1.5 0 0 1 4 18.5z"/><path d="M9.5 20v-5.5h5V20"/>', shuffle: '<path d="M4 7h3.5l8 10H20M4 17h3.5l2-2.5M13.5 9.5l2-2.5H20M17.5 4.5 20 7l-2.5 2.5M17.5 14.5 20 17l-2.5 2.5"/>'
};
export const icon = (n, s = 20, w = 1.6) => `<svg class="i" width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${P[n] || P.window}</svg>`;
// Emblème : une coquille vue de face, arcs concentriques décentrés
export const LOGO = (s = 18, mono = true) => `<svg class="i" width="${s}" height="${s}" viewBox="0 0 24 24" aria-hidden="true"><defs><linearGradient id="lg${s}" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#ffd9c4"/><stop offset=".4" stop-color="#f58fb6"/><stop offset=".72" stop-color="#9b8cf2"/><stop offset="1" stop-color="#7fe0d2"/></linearGradient></defs><g fill="none" stroke="${mono ? 'currentColor' : `url(#lg${s})`}" stroke-width="2.100" stroke-linecap="round"><path d="M12 21.200a9.200 9.200 0 1 1 9.200-9.200"/><path d="M12.600 17.200A5.200 5.200 0 1 1 17.200 12"/></g><circle cx="13.200" cy="13.200" r="2.100" fill="${mono ? 'currentColor' : `url(#lg${s})`}"/></svg>`;
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

/** Dessins en relief du dock : dossier, applications, corbeille. */
const FS = '<path d="M5 15a5 5 0 0 1 5-5h12.500a5 5 0 0 1 3.600 1.500l2.900 3H54a5 5 0 0 1 5 5V24H5z" fill="url(#fa)"/><rect x="5" y="19" width="54" height="36" rx="5.500" fill="url(#fb)"/><path d="M5.700 24.500a5.500 5.500 0 0 1 5-4.700h42.600a5.500 5.500 0 0 1 5 4.700" fill="none" stroke="#fff" stroke-opacity=".55" stroke-width="1"/>';
const FD = '<defs><linearGradient id="fa" x2="0" y2="1"><stop stop-color="#3f9df0"/><stop offset="1" stop-color="#1f6fd0"/></linearGradient><linearGradient id="fb" x2="0" y2="1"><stop stop-color="#8fd0ff"/><stop offset="1" stop-color="#2f8df2"/></linearGradient><linearGradient id="gw" x2="0" y2="1"><stop stop-color="#fff"/><stop offset="1" stop-color="#cfdcf0"/></linearGradient></defs>';
const on = (p) => `${FS}<g fill="none" stroke="#fff" stroke-width="3.400" stroke-linecap="round" stroke-linejoin="round" opacity=".95">${p}</g>`;
const A3 = {
  folder: FS, 'f-downloads': on('<path d="M32 27.500v15M25.500 36.500l6.500 6.500 6.500-6.500M24 48.500h16"/>'), 'f-documents': on('<path d="M23 31h18M23 38h18M23 45h11"/>'), 'f-pictures': on('<path d="m20 47 9-9.500 6 6 4-4 6 7"/><circle cx="39.500" cy="31.500" r="2.200"/>'),
  apps: [0, 1, 2].flatMap((y) => [0, 1, 2].map((x) => `<rect x="${11.500 + x * 15}" y="${11.500 + y * 15}" width="11" height="11" rx="3.300" fill="url(#gw)"/>`)).join('')
};
/** Corbeille de verre. `plein` de 0 (vide) à 1 : les papiers s'empilent ; ceux ajoutés depuis `avant` tombent dedans. */
const PAPIERS = (() => { let g = 7; const al = () => (g = (g * 16807) % 2147483647) / 2147483647, T = ['#ffffff', '#f1f4f9', '#dfe5ee', '#cbd3df', '#e8edf5'], o = [], N = 34; for (let i = 0; i < N; i++) { const t = i / (N - 1), y = 50 - t * 41, l = 15.5 - t * 5, r = 49.5 + t * 4, x = l + 3 + ((i * 0.618) % 1) * (r - l - 6), q = 5.6 + al() * 2.6, n = 5, d = al() * 6, p = []; for (let k = 0; k < n; k++) { const a = d + (k / n) * 6.283, m = q * (0.68 + al() * 0.5); p.push([x + Math.cos(a) * m, y + Math.sin(a) * m * 0.86]); } const f = (v) => v.map((c) => c.toFixed(1)).join(' '); o.push(`<path d="M${p.map(f).join('L')}Z" fill="${T[i % 5]}"/><path d="M${f(p[0])}L${f([x, y])}L${f(p[1])}Z" fill="#aab6c8" opacity=".5"/><path d="M${f(p[2])}L${f([x, y])}L${f(p[3])}" fill="none" stroke="#b9c3d2" stroke-width=".7"/>`); } return o; })();
const FLECHE = (a, c1, c2) => `<g transform="rotate(${a})"><path d="M-3.300-6.900A7.600 7.600 0 0 1 5.700-5" fill="none" stroke="${c2}" stroke-width="4.100"/><path d="M-3.300-6.900A7.600 7.600 0 0 1 .600-7.580" fill="none" stroke="${c1}" stroke-width="4.100"/><path d="M8.900-7.800 2.700-2.200 9.100 .700z" fill="${c2}"/></g>`;
export function corbeille(plein = 0, avant = plein) {
  const n = plein > 0 ? Math.max(1, Math.round(plein * PAPIERS.length)) : 0, m = avant > 0 ? Math.max(1, Math.round(avant * PAPIERS.length)) : 0, u = 'c' + n;
  return `<svg class="art3 bac" viewBox="0 0 64 64" aria-hidden="true"><defs><clipPath id="${u}"><path d="M4-20H60V17L50.600 52.500 37 58.500 13.800 49.500 7.600 15 4 4z"/></clipPath><linearGradient id="bg1" x2="1" y2=".25"><stop stop-color="#fff" stop-opacity=".62"/><stop offset="1" stop-color="#dfe7f2" stop-opacity=".34"/></linearGradient><linearGradient id="bg2" x2="1"><stop stop-color="#c3cedd" stop-opacity=".66"/><stop offset=".45" stop-color="#f6f9fd" stop-opacity=".5"/><stop offset="1" stop-color="#dbe3ee" stop-opacity=".6"/></linearGradient></defs>
<path d="M7.600 15 26 6.800 57 16 37.500 24z" fill="#9fadc2" opacity=".5"/><path d="M26 6.800 57 16 50.800 51 27 43.500z" fill="#e9eef6" opacity=".5"/><path d="M7.600 15 26 6.800 27 43.500 13.800 48.500z" fill="#fff" opacity=".36"/><path d="M13.800 48.500 27 43.500 50.800 51 37.200 57z" fill="#8b97a9" opacity=".75"/>
${n ? `<g clip-path="url(#${u})">${PAPIERS.slice(0, n).map((p, i) => (i >= m ? `<g class="tombe" style="animation-delay:${Math.min(900, (i - m) * 45)}ms">${p}</g>` : p)).join('')}</g>` : ''}
<path d="M7.600 15 37.500 24 37.200 57 13.800 48.500z" fill="url(#bg1)"/><path d="M37.500 24 57 16 50.800 51 37.200 57z" fill="url(#bg2)"/><path d="M13.300 45.600 37.200 54.200V58.200L14 49.600zM37.200 54.200 51.400 47.800 50.700 51.600 37.200 58.200z" fill="#8e99a8" opacity=".92"/><path d="M26 6.800 7.600 15 37.500 24 57 16 26 6.800" fill="none" stroke="#fff" stroke-width="1.300" stroke-linejoin="round"/><path d="M37.500 24V54" stroke="#fff" stroke-opacity=".6" stroke-width=".8"/>
<g transform="matrix(.92 .28 .03 1 24 35.500)">${FLECHE(0, '#0a66c9', '#1b8ae6')}${FLECHE(120, '#0a66c9', '#1b8ae6')}${FLECHE(240, '#0a66c9', '#1b8ae6')}</g></svg>`;
}
/** À quel point la corbeille est pleine : quelques petits fichiers la garnissent peu à peu, un seul gros la remplit d'un coup. */
export const plein = (count, size) => { if (!count) return 0; const n = 0.08 + 0.92 * (Math.log(count) / Math.log(160)), mo = size / 1048576, g = mo > 1 ? Math.log10(mo) / Math.log10(4000) : 0; return Math.round(Math.max(0.06, Math.min(1, Math.max(n, g) + Math.min(n, g) * 0.12)) * 34) / 34; };
export const art = (n) => (n === 'trash' ? corbeille(0) : A3[n] ? `<svg class="art3" viewBox="0 0 64 64" aria-hidden="true">${FD}${A3[n]}</svg>` : icon(n, 30));
