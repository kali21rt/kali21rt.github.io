// Procedural Indonesian trainsets: KRL EA202 (KfW i9000), JR 205, Tokyo Metro 6000/7000,
// MRT Jakarta-style, LRT (Rotem / INKA style), CC206-style locomotive + coaches, freight.
// Car frame: +z forward, +x left, y=0 at rail head.
import * as THREE from 'three';
import { GB, col } from './geo.js';
import { makeCanvas, toTex } from './tex.js';
import { rng } from './util.js';

// ---- specs ----------------------------------------------------------------
export const TRAINS = {
  ea202: { id: 'ea202', name: 'KRL EA202 (KfW i9000)', short: 'EA202', len: 19.5, w: 2.99, cars: 8, cabMid: [3, 4], doors: [-6.4, 0, 6.4], front: 'kfw', panto: 'single', pantoCars: [1, 2, 5, 6],
    maxV: 100, acc: 0.86, dec: 1.0, eb: 1.3, sound: 'igbt', livery: 'jogja', notches: 4, desc: 'KfW i9000 buatan INKA (seri resmi EA202), armada utama KRL Jogja–Solo. Rangkaian 4+4 kereta, livery merah bermotif parang.' },
  jr205: { id: 'jr205', name: 'KRL JR 205 (205-5000)', short: 'JR 205', len: 19.5, w: 2.8, cars: 8, doors: [-7.2, -2.4, 2.4, 7.2], front: 'jr205', panto: 'single', pantoCars: [1, 2, 5, 6],
    maxV: 100, acc: 0.69, dec: 0.97, eb: 1.25, sound: 'vvvf205', livery: 'kci', notches: 4, desc: 'Eks JR East (Musashino Line), bodi stainless, 4 pintu per sisi. Ditempatkan di Solo Jebres sejak 2025.' },
  m6000: { id: 'm6000', name: 'KRL Tokyo Metro 6000', short: 'Metro 6000', len: 19.5, w: 2.8, cars: 8, doors: [-7.2, -2.4, 2.4, 7.2], front: 'm6000', panto: 'lozenge', pantoCars: [1, 3, 5, 7],
    maxV: 100, acc: 0.92, dec: 1.0, eb: 1.3, sound: 'chopper', livery: 'kci6000', notches: 4, desc: 'Bodi aluminium dengan muka miring asimetris yang ikonik. Pernah melayani Jabodetabek.' },
  m7000: { id: 'm7000', name: 'KRL Tokyo Metro 7000', short: 'Metro 7000', len: 19.5, w: 2.8, cars: 8, doors: [-7.2, -2.4, 2.4, 7.2], front: 'm7000', panto: 'lozenge', pantoCars: [1, 3, 5, 7],
    maxV: 100, acc: 0.92, dec: 1.0, eb: 1.3, sound: 'chopper7', livery: 'kci7000', notches: 4, desc: 'Muka datar dengan pintu darurat di tengah. Pernah melayani Jabodetabek.' },
  mrtj: { id: 'mrtj', name: 'MRT (gaya MRT Jakarta)', short: 'MRT', len: 19.5, w: 2.9, cars: 6, doors: [-7.2, -2.4, 2.4, 7.2], front: 'mrt', panto: 'single', pantoCars: [1, 4],
    maxV: 100, acc: 0.92, dec: 1.0, eb: 1.3, sound: 'igbt2', livery: 'mrt', notches: 4, desc: 'Terinspirasi rangkaian Nippon Sharyo MRT Jakarta: 6 kereta, stainless dengan aksen biru.' },
  lrtj: { id: 'lrtj', name: 'LRT (gaya LRT Jakarta)', short: 'LRT Rotem', len: 14.5, w: 2.65, cars: 2, doors: [-3.5, 3.5], front: 'lrt', panto: 'none',
    maxV: 80, acc: 1.0, dec: 1.1, eb: 1.4, sound: 'igbt2', livery: 'lrtj', notches: 4, desc: 'Terinspirasi kereta Hyundai Rotem LRT Jakarta: 2 kereta, putih-merah, listrik rel ketiga.' },
  lrti: { id: 'lrti', name: 'LRT (gaya LRT Sumsel/INKA)', short: 'LRT INKA', len: 17.0, w: 2.65, cars: 3, doors: [-4.2, 0, 4.2], front: 'lrt2', panto: 'none',
    maxV: 85, acc: 1.0, dec: 1.1, eb: 1.4, sound: 'igbt', livery: 'lrti', notches: 4, desc: 'Terinspirasi LRT buatan INKA (Mc1–T–Mc2), 3 kereta.' },
};
export const AI_TRAINS = {
  krlOther: () => ({ ...TRAINS.ea202, cars: 8 }),
  intercity: { id: 'ic', loco: true, coaches: 8 },
  freight: { id: 'fr', loco: true, wagons: 14 },
};

// ---- livery textures --------------------------------------------------------
const PXM = 102.4; // px per metre along car (2048 px = 20 m)
const SIDE_Y0 = 1.05, SIDE_Y1 = 3.15, PXY = 256 / (SIDE_Y1 - SIDE_Y0);
const Y = y => (SIDE_Y1 - y) * PXY;
function parang(g, x0, y0, w, h, c1, c2) { // simplified diagonal "parang" batik band
  g.save(); g.beginPath(); g.rect(x0, y0, w, h); g.clip();
  g.fillStyle = c1; g.fillRect(x0, y0, w, h);
  const step = 26;
  for (let x = x0 - h; x < x0 + w + h; x += step) {
    g.strokeStyle = c2; g.lineWidth = 7; g.beginPath(); g.moveTo(x, y0 + h); g.lineTo(x + h, y0); g.stroke();
    g.fillStyle = c2; for (let k = 0; k < h; k += 13) { g.beginPath(); g.ellipse(x + k + 9, y0 + h - k - 4, 4.5, 2.5, -0.8, 0, 7); g.fill(); }
  }
  g.restore();
}
export function liveryTexture(spec, num = '') {
  const L = spec.len, W = 2048, c = makeCanvas(W, 256), g = c.getContext('2d');
  const nc = makeCanvas(W, 256), ng = nc.getContext('2d'); ng.fillStyle = '#000'; ng.fillRect(0, 0, W, 256);
  const interior = spec.livery === 'jogja' ? ['#fff1cf', '#d8c08c'] : ['#f4f8ff', '#b9c8dc'];
  const X = z => (L / 2 - z) / L * W; // left side: z=+L/2 at u=0
  const lv = spec.livery;
  const stainless = (base = '#c9ccce') => {
    const gr = g.createLinearGradient(0, 0, 0, 256); gr.addColorStop(0, '#e6e8ea'); gr.addColorStop(0.5, base); gr.addColorStop(1, '#9fa3a6');
    g.fillStyle = gr; g.fillRect(0, 0, W, 256);
    g.globalAlpha = 0.07; g.fillStyle = '#000'; for (let x = 0; x < W; x += 6) g.fillRect(x, 0, 1, 256); g.globalAlpha = 1;
  };
  // base
  if (lv === 'jogja') { g.fillStyle = '#b5162b'; g.fillRect(0, 0, W, 256); parang(g, 0, Y(1.82), W, Y(1.12) - Y(1.82), '#9e1024', '#e9c79a'); g.fillStyle = '#1c1c1c'; g.fillRect(0, Y(3.0), W, Y(1.95) - Y(3.0)); g.fillStyle = '#f2c230'; g.fillRect(0, Y(1.95), W, 5); }
  else if (lv === 'kci' || lv === 'kci6000' || lv === 'kci7000') { stainless(lv === 'kci' ? '#c4c8cb' : '#cfd3d6'); g.fillStyle = '#d6262e'; g.fillRect(0, Y(1.9), W, Y(1.62) - Y(1.9)); g.fillStyle = '#f5c400'; g.fillRect(0, Y(1.96), W, Y(1.9) - Y(1.96)); if (lv !== 'kci') { g.fillStyle = '#d6262e'; g.fillRect(0, Y(3.08), W, 10); } }
  else if (lv === 'mrt') { stainless('#c9cdd1'); g.fillStyle = '#0f2f6b'; g.fillRect(0, Y(1.86), W, Y(1.55) - Y(1.86)); g.fillStyle = '#3fb4e6'; g.fillRect(0, Y(1.93), W, Y(1.86) - Y(1.93)); }
  else if (lv === 'lrtj') { g.fillStyle = '#f4f5f4'; g.fillRect(0, 0, W, 256); g.fillStyle = '#d0202a'; g.beginPath(); g.moveTo(0, Y(1.15)); for (let x = 0; x <= W; x += 32) g.lineTo(x, Y(1.45 + 0.18 * Math.sin(x / 260))); g.lineTo(W, Y(1.05)); g.lineTo(0, Y(1.05)); g.fill(); }
  else if (lv === 'lrti') { g.fillStyle = '#f2f2ef'; g.fillRect(0, 0, W, 256); g.fillStyle = '#8b1a1a'; g.fillRect(0, Y(1.55), W, Y(1.05) - Y(1.55)); g.fillStyle = '#d8a52a'; g.fillRect(0, Y(1.66), W, Y(1.55) - Y(1.66)); for (let x = 0; x < W; x += 40) { g.fillStyle = '#d8a52a'; g.beginPath(); g.moveTo(x, Y(1.3)); g.lineTo(x + 10, Y(1.4)); g.lineTo(x + 20, Y(1.3)); g.lineTo(x + 10, Y(1.2)); g.fill(); } }
  else if (lv === 'coach') { stainless('#c6cacd'); g.fillStyle = '#1e4f9c'; g.fillRect(0, Y(1.75), W, Y(1.5) - Y(1.75)); g.fillStyle = '#f07c1a'; g.fillRect(0, Y(1.83), W, Y(1.75) - Y(1.83)); }
  // windows between doors
  const doors = spec.doors || [];
  const dw = spec.doorW || 1.3;
  const winTop = lv === 'lrtj' || lv === 'lrti' ? 3.0 : 2.95, winBot = lv === 'lrtj' || lv === 'lrti' ? 1.75 : 2.0;
  const glass = (x0, x1, y0, y1) => {
    const gr = g.createLinearGradient(0, Y(y1), 0, Y(y0)); gr.addColorStop(0, '#2b3842'); gr.addColorStop(0.55, '#1a232a'); gr.addColorStop(1, '#3a4a55');
    g.fillStyle = gr; g.fillRect(Math.min(x0, x1), Y(y1), Math.abs(x1 - x0), Y(y0) - Y(y1));
    g.fillStyle = 'rgba(255,255,255,0.10)'; g.beginPath(); g.moveTo(Math.min(x0, x1) + 8, Y(y1)); g.lineTo(Math.min(x0, x1) + 40, Y(y1)); g.lineTo(Math.min(x0, x1) + 14, Y(y0)); g.lineTo(Math.min(x0, x1) - 10, Y(y0)); g.fill();
    g.strokeStyle = 'rgba(0,0,0,0.45)'; g.lineWidth = 3; g.strokeRect(Math.min(x0, x1), Y(y1), Math.abs(x1 - x0), Y(y0) - Y(y1));
    const ngr = ng.createLinearGradient(0, Y(y1), 0, Y(y0)); ngr.addColorStop(0, interior[0]); ngr.addColorStop(1, interior[1]);
    ng.fillStyle = ngr; ng.fillRect(Math.min(x0, x1) + 2, Y(y1) + 2, Math.abs(x1 - x0) - 4, Y(y0) - Y(y1) - 4);
    // a few standing passengers / seat backs as silhouettes
    ng.fillStyle = 'rgba(40,30,25,0.55)';
    for (let x = Math.min(x0, x1) + 10; x < Math.max(x0, x1) - 14; x += 17 + ((x * 7) % 13)) if (((x * 13) % 7) < 3) { ng.beginPath(); ng.arc(x, Y(y1) + (Y(y0) - Y(y1)) * 0.42, 5.5, 0, Math.PI * 2); ng.fill(); ng.fillRect(x - 7, Y(y1) + (Y(y0) - Y(y1)) * 0.52, 14, (Y(y0) - Y(y1)) * 0.5); }
  };
  const edges = [-L / 2 + 0.5, ...doors.flatMap(d => [d - dw / 2 - 0.35, d + dw / 2 + 0.35]), L / 2 - 0.5].sort((a, b) => a - b);
  for (let i = 0; i < edges.length - 1; i += 2) {
    const a = edges[i], b = edges[i + 1]; const span = b - a; if (span < 0.6) continue;
    const n = span > 3.2 ? 2 : 1;
    for (let k = 0; k < n; k++) { const wa = a + 0.25 + k * span / n, wb = a + (k + 1) * span / n - 0.25; glass(X(wa), X(wb), winBot, winTop); }
  }
  // doorways (dark; the leaves are separate meshes)
  for (const d of doors) { g.fillStyle = '#0d0d0d'; g.fillRect(X(d + dw / 2), Y(3.02), X(d - dw / 2) - X(d + dw / 2), Y(1.12) - Y(3.02)); }
  // number + small text
  g.fillStyle = lv === 'jogja' || lv === 'lrti' ? '#ffffff' : '#222'; g.font = 'bold 22px Arial'; g.textAlign = 'center';
  if (num) g.fillText(num, X(-L / 2 + 2.2), Y(1.35));
  if (lv === 'jogja') { g.fillStyle = '#f2c230'; g.font = 'bold 26px Arial'; g.fillText('KRL JOGJA – SOLO', X(0.0 + (doors.length === 3 ? 3.2 : 4.8)), Y(1.35)); }
  if (lv === 'mrt') { g.fillStyle = '#0f2f6b'; g.font = 'bold 26px Arial'; g.fillText('MRT', X(-4.8), Y(1.35)); }
  // rivets / lower edge shadow
  g.fillStyle = 'rgba(0,0,0,0.25)'; g.fillRect(0, 252, W, 4);
  const t = toTex(c); t.userData.night = toTex(nc);
  return t;
}
function doorTexture(spec) {
  const c = makeCanvas(128, 256), g = c.getContext('2d'), lv = spec.livery;
  const base = lv === 'jogja' ? '#b5162b' : lv === 'lrtj' || lv === 'lrti' ? '#f2f2ef' : '#c8ccd0';
  g.fillStyle = base; g.fillRect(0, 0, 128, 256);
  if (lv === 'mrt') { g.fillStyle = '#0f2f6b'; g.fillRect(0, 0, 128, 256); }
  if (lv === 'lrtj') { g.fillStyle = '#d0202a'; g.fillRect(0, 180, 128, 76); }
  // window
  g.fillStyle = '#1e2a33'; g.fillRect(22, 30, 84, 100); g.fillStyle = 'rgba(255,255,255,0.12)'; g.fillRect(26, 34, 20, 92);
  const nc = makeCanvas(128, 256), ng = nc.getContext('2d'); ng.fillStyle = '#000'; ng.fillRect(0, 0, 128, 256); ng.fillStyle = lv === 'jogja' ? '#f6e4bc' : '#e6eefa'; ng.fillRect(24, 32, 80, 96);
  g.strokeStyle = 'rgba(0,0,0,0.5)'; g.lineWidth = 4; g.strokeRect(1, 1, 126, 254);
  if (lv === 'kci' || lv === 'kci6000' || lv === 'kci7000') { g.fillStyle = '#d6262e'; g.fillRect(0, Y(1.9) * (256 / 256) - 0, 128, Y(1.62) - Y(1.9)); }
  const t = toTex(c); t.userData.night = toTex(nc);
  return t;
}
function frontTexture(spec, dest) { // destination LED sign
  const c = makeCanvas(256, 48), g = c.getContext('2d');
  g.fillStyle = '#050505'; g.fillRect(0, 0, 256, 48);
  g.fillStyle = '#ffb000'; g.font = 'bold 26px "Courier New", monospace'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(dest || 'KRL', 128, 25, 246);
  return toTex(c, { clampS: true, clampT: true });
}

// ---- body profile ----------------------------------------------------------------
function profile(w, roofH = 3.72, lrt = false) {
  const hw = w / 2;
  if (lrt) return [[hw - 0.05, 0.95], [hw, 1.3], [hw, 3.0], [hw - 0.12, 3.35], [hw - 0.45, 3.55], [0, 3.62], [-(hw - 0.45), 3.55], [-(hw - 0.12), 3.35], [-hw, 3.0], [-hw, 1.3], [-(hw - 0.05), 0.95]];
  return [[hw - 0.02, 1.0], [hw, 1.2], [hw, 3.12], [hw - 0.1, 3.38], [hw - 0.35, 3.58], [hw - 0.8, 3.68], [0, roofH], [-(hw - 0.8), 3.68], [-(hw - 0.35), 3.58], [-(hw - 0.1), 3.38], [-hw, 3.12], [-hw, 1.2], [-(hw - 0.02), 1.0]];
}

const MATS = new Map();
function mats(spec) {
  if (MATS.has(spec.id)) return MATS.get(spec.id);
  const metal = ['kci', 'kci6000', 'kci7000', 'mrt', 'coach'].includes(spec.livery);
  const m = {
    vc: new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.25, roughness: 0.6 }),
    glass: new THREE.MeshStandardMaterial({ color: 0x0e1418, metalness: 0.8, roughness: 0.15 }),
    door: (() => { const t = doorTexture(spec); return new THREE.MeshStandardMaterial({ map: t, emissive: 0xffffff, emissiveMap: t.userData.night, emissiveIntensity: 0, metalness: metal ? 0.45 : 0.15, roughness: metal ? 0.35 : 0.5 }); })(),
    head: new THREE.MeshBasicMaterial({ color: 0xfff6dc }),
    tail: new THREE.MeshBasicMaterial({ color: 0x550000 }),
    dark: new THREE.MeshLambertMaterial({ color: 0x1c1c1e }),
    metal,
  };
  MATS.set(spec.id, m);
  return m;
}

// Front/cab end shapes: returns GB of the cab nose in car-local coords (z >= zEnd)
function buildFront(spec, zEnd, g, glass, extras) {
  const hw = spec.w / 2, f = spec.front;
  const C = (h) => col(h);
  let face, lower, frame;
  if (f === 'jr205') { face = C('#c4c8cb'); lower = C('#d6262e'); frame = C('#151515'); }
  else if (f === 'kfw') { face = C('#b5162b'); lower = C('#9e1024'); frame = C('#151515'); }
  else if (f === 'm6000') { face = C('#cfd3d6'); lower = C('#d6262e'); frame = C('#141414'); }
  else if (f === 'm7000') { face = C('#cfd3d6'); lower = C('#d6262e'); frame = C('#141414'); }
  else if (f === 'mrt') { face = C('#0f2f6b'); lower = C('#0f2f6b'); frame = C('#0a0a0a'); }
  else if (f === 'lrt') { face = C('#f4f5f4'); lower = C('#d0202a'); frame = C('#101010'); }
  else if (f === 'lrt2') { face = C('#f2f2ef'); lower = C('#8b1a1a'); frame = C('#101010'); }
  else { face = C('#c6cacd'); lower = C('#1e4f9c'); frame = C('#151515'); }
  const prof = profile(spec.w, 3.72, f.startsWith('lrt'));
  // nose rings: depth offset as function of height, slant/round factor
  const slant = { jr205: 0.05, kfw: 0.55, m6000: 0.45, m7000: 0.08, mrt: 0.9, lrt: 1.3, lrt2: 1.1, coach: 0.02 }[f] ?? 0.1;
  const rounded = f === 'mrt' || f.startsWith('lrt');
  const nose = (y) => { // forward offset of the front surface at height y
    if (y < 1.95) return 0.32 + (rounded ? 0.1 * Math.sin((y - 1) * 1.5) : 0);
    const t = Math.min(1, (y - 1.95) / 1.75);
    return 0.32 - slant * t * t * (rounded ? 1 : 1.25) - (rounded ? 0.1 * t : 0);
  };
  const shrink = (x, y) => rounded ? x * (1 - 0.1 * Math.max(0, (y - 2.6) / 1.1)) : x;
  // connect body end ring (zEnd) -> front ring (zEnd+nose)
  const n = prof.length;
  const ring0 = prof.map(([x, y]) => [x, y, zEnd]);
  const ring1 = prof.map(([x, y]) => [shrink(x, y) * (rounded ? 0.93 : 0.99), y, zEnd + nose(y)]);
  for (let i = 0; i < n - 1; i++) {
    const a = ring0[i], b = ring0[i + 1], c = ring1[i + 1], d = ring1[i];
    const yy = (a[1] + b[1]) / 2;
    g.quad(a, b, c, d, yy < 1.9 ? lower : face);
  }
  // front cap built as horizontal strips across the face
  const levels = [1.0, 1.25, 1.55, 1.9, 2.0, 2.3, 2.6, 2.95, 3.12, 3.38, 3.58];
  const xAt = (y) => { // half width of profile at height y
    for (let i = 0; i < prof.length - 1; i++) { const [x0, y0] = prof[i], [x1, y1] = prof[i + 1]; if (x0 > 0 && ((y >= y0 && y <= y1) || (y <= y0 && y >= y1))) { const t = (y - y0) / ((y1 - y0) || 1); return x0 + (x1 - x0) * t; } }
    return 0.3;
  };
  for (let k = 0; k < levels.length - 1; k++) {
    const y0 = levels[k], y1 = levels[k + 1];
    const x0 = shrink(xAt(y0), y0) * (rounded ? 0.93 : 0.99), x1 = shrink(xAt(y1), y1) * (rounded ? 0.93 : 0.99);
    const z0 = zEnd + nose(y0), z1 = zEnd + nose(y1);
    const c = y1 <= 1.9 ? lower : (y0 >= 2.0 && y1 <= 3.12) ? frame : face;
    g.quad([-x0, y0, z0], [x0, y0, z0], [x1, y1, z1], [-x1, y1, z1], c);
  }
  // top cap above 3.58 to roof
  g.tri([-shrink(xAt(3.58), 3.58) * 0.97, 3.58, zEnd + nose(3.58)], [shrink(xAt(3.58), 3.58) * 0.97, 3.58, zEnd + nose(3.58)], [0, 3.72, zEnd + nose(3.7) - 0.05], face);
  // windscreen glass (slightly proud of frame)
  const wz = (y) => zEnd + nose(y) + 0.015;
  const ww = hw * (f === 'm6000' ? 0.86 : 0.8);
  if (f === 'm6000') { // asymmetric: big driver window + door offset to right (-x)
    glass.quad([0.15, 2.05, wz(2.05)], [ww, 2.05, wz(2.05)], [ww * 0.95, 2.95, wz(2.95)], [0.15, 2.95, wz(2.95)]);
    glass.quad([-ww, 2.15, wz(2.15)], [-0.75, 2.15, wz(2.15)], [-0.75, 2.92, wz(2.92)], [-ww * 0.95, 2.92, wz(2.92)]);
    extras.quad([-0.65, 1.0, wz(1.0)], [0.05, 1.0, wz(1.0)], [0.05, 2.12, wz(2.12)], [-0.65, 2.12, wz(2.12)], col('#bfc3c6')); // offset door
  } else if (f === 'm7000') {
    glass.quad([0.5, 2.05, wz(2.05)], [ww, 2.05, wz(2.05)], [ww, 2.95, wz(2.95)], [0.5, 2.95, wz(2.95)]);
    glass.quad([-ww, 2.05, wz(2.05)], [-0.5, 2.05, wz(2.05)], [-0.5, 2.95, wz(2.95)], [-ww, 2.95, wz(2.95)]);
    glass.quad([-0.32, 2.1, wz(2.1)], [0.32, 2.1, wz(2.1)], [0.32, 2.9, wz(2.9)], [-0.32, 2.9, wz(2.9)]);
    extras.quad([-0.38, 1.0, wz(1.0)], [0.38, 1.0, wz(1.0)], [0.38, 2.05, wz(2.05)], [-0.38, 2.05, wz(2.05)], col('#c7cbce'));
  } else if (f === 'jr205') {
    glass.quad([0.12, 2.05, wz(2.05)], [ww, 2.05, wz(2.05)], [ww, 2.95, wz(2.95)], [0.12, 2.95, wz(2.95)]);
    glass.quad([-ww, 2.05, wz(2.05)], [-0.62, 2.05, wz(2.05)], [-0.62, 2.95, wz(2.95)], [-ww, 2.95, wz(2.95)]);
    extras.quad([-0.62, 2.08, wz(2.08)], [0.12, 2.08, wz(2.08)], [0.12, 2.92, wz(2.92)], [-0.62, 2.92, wz(2.92)], col('#1a1a1a'));
  } else {
    glass.quad([-ww, 2.05, wz(2.05)], [ww, 2.05, wz(2.05)], [ww * 0.96, 2.95, wz(2.95)], [-ww * 0.96, 2.95, wz(2.95)]);
  }
  return { nose, xAt, shrink };
}

// ---- car builder ------------------------------------------------------------------
export function buildCar(spec, o = {}) {
  const L = spec.len, hw = spec.w / 2, m = mats(spec);
  const group = new THREE.Group();
  const g = new GB(), glass = new GB(), extras = new GB();
  const prof = profile(spec.w, 3.72, spec.front?.startsWith('lrt'));
  const zf = L / 2 - (o.cabFront ? 0.35 : 0.05), zr = -L / 2 + (o.cabRear ? 0.35 : 0.05);
  // roof & lower body (vertex colours) from profile (excluding the textured side band)
  const roofC = col(spec.livery === 'jogja' ? '#7d1222' : spec.livery === 'lrtj' || spec.livery === 'lrti' ? '#e8e8e6' : '#9aa0a4');
  const under = col('#2a2a2c');
  g.extrude(prof, zr, zf, null, {
    caps: false,
    colorFn: (i, a, b) => {
      const ya = a[1], yb = b[1];
      if ((Math.abs(a[0]) >= hw - 0.001 && Math.abs(b[0]) >= hw - 0.001 && ya >= 1.19 && yb >= 1.19)) return null; // side band textured separately
      if (ya >= 3.1 && yb >= 3.1) return roofC;
      return under;
    },
  });
  // textured sides
  const tex = o.tex || liveryTexture(spec, o.num);
  const sideMat = new THREE.MeshStandardMaterial({ map: tex, emissive: 0xffffff, emissiveMap: tex.userData.night || null, emissiveIntensity: 0, metalness: m.metal ? 0.45 : 0.15, roughness: m.metal ? 0.38 : 0.5 });
  const sg = new THREE.BufferGeometry();
  {
    const P = [], N = [], U = [];
    const uz = z => (L / 2 - z) / L;
    // left (+x): u from front(+z)=0
    const quad = (pts, n, uvs) => { for (const k of [0, 1, 2, 0, 2, 3]) { P.push(...pts[k]); N.push(...n); U.push(...uvs[k]); } };
    quad([[hw, 1.2, zf], [hw, 1.2, zr], [hw, 3.12, zr], [hw, 3.12, zf]], [1, 0, 0], [[uz(zf), (1.2 - SIDE_Y0) / (SIDE_Y1 - SIDE_Y0)], [uz(zr), (1.2 - SIDE_Y0) / (SIDE_Y1 - SIDE_Y0)], [uz(zr), (3.12 - SIDE_Y0) / (SIDE_Y1 - SIDE_Y0)], [uz(zf), (3.12 - SIDE_Y0) / (SIDE_Y1 - SIDE_Y0)]]);
    // right (-x): u from rear(-z)=0 so text reads correctly
    const ur = z => (z + L / 2) / L;
    quad([[-hw, 1.2, zr], [-hw, 1.2, zf], [-hw, 3.12, zf], [-hw, 3.12, zr]], [-1, 0, 0], [[ur(zr), (1.2 - SIDE_Y0) / (SIDE_Y1 - SIDE_Y0)], [ur(zf), (1.2 - SIDE_Y0) / (SIDE_Y1 - SIDE_Y0)], [ur(zf), (3.12 - SIDE_Y0) / (SIDE_Y1 - SIDE_Y0)], [ur(zr), (3.12 - SIDE_Y0) / (SIDE_Y1 - SIDE_Y0)]]);
    sg.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); sg.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); sg.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
  }
  const side = new THREE.Mesh(sg, sideMat); side.castShadow = true; group.add(side);
  // ends
  const lights = { head: [], tail: [] };
  let dest = null;
  const endWall = (z, dir) => { // gangway end
    const c = spec.livery === 'jogja' ? col('#9e1024') : col('#a9adb0');
    for (let i = 0; i < prof.length - 1; i++) { const a = prof[i], b = prof[i + 1]; const ctr = [0, 2.2, z]; if (dir > 0) g.tri(ctr, [a[0], a[1], z], [b[0], b[1], z], c); else g.tri(ctr, [b[0], b[1], z], [a[0], a[1], z], c); }
    g.box(0, 2.1, z + dir * 0.18, 1.3, 2.2, 0.36, col('#222'));
  };
  if (o.cabFront) {
    const fr = buildFront(spec, zf, g, glass, extras);
    const zN = zf + fr.nose(1.5);
    // lights: headlights low (white), tail lights (red)
    const hm = new THREE.MeshBasicMaterial({ color: 0xfff6dc }), tm = new THREE.MeshBasicMaterial({ color: 0x330000 });
    const hl = new THREE.Mesh(new THREE.CircleGeometry(0.12, 12), hm), hr = new THREE.Mesh(hl.geometry, hm);
    hl.position.set(hw * 0.72, 1.45, zN + 0.02); hr.position.set(-hw * 0.72, 1.45, zN + 0.02); group.add(hl, hr); lights.head.push(hl, hr);
    const tl = new THREE.Mesh(new THREE.CircleGeometry(0.09, 10), tm), tr = new THREE.Mesh(tl.geometry, tm);
    tl.position.set(hw * 0.5, 1.45, zN + 0.02); tr.position.set(-hw * 0.5, 1.45, zN + 0.02); group.add(tl, tr); lights.tail.push(tl, tr);
    // destination sign
    const dt = frontTexture(spec, o.dest);
    const dm = new THREE.MeshBasicMaterial({ map: dt });
    const dsg = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 0.22), dm);
    dsg.position.set(spec.front === 'jr205' ? -0.25 : 0, spec.front === 'jr205' ? 2.72 : 3.04, zf + fr.nose(3.04) + 0.03);
    dsg.rotation.x = -Math.atan2(fr.nose(3.1) - fr.nose(2.9), 0.2);
    group.add(dsg); dest = { mesh: dsg, mat: dm, tex: dt };
    // coupler + skirt
    extras.box(0, 0.75, zN + 0.25, 0.35, 0.3, 0.6, col('#333'));
    extras.box(0, 0.55, zN + 0.05, spec.w * 0.86, 0.5, 0.08, col('#3a3a3a'));
    // wipers
    extras.box(hw * 0.45, 2.1, zf + fr.nose(2.1) + 0.04, 0.03, 0.75, 0.02, col('#111'));
  } else endWall(zf, 1);
  if (o.cabRear) {
    // rear cab: mirror of the front, built by building a front and flipping z
    const g2 = new GB(), gl2 = new GB(), ex2 = new GB();
    const fr = buildFront(spec, zf, g2, gl2, ex2);
    const flip = new THREE.Matrix4().makeRotationY(Math.PI);
    g.append(g2, flip); glass.append(gl2, flip); extras.append(ex2, flip);
    const zN = -(zf + fr.nose(1.5));
    const tm = new THREE.MeshBasicMaterial({ color: 0x330000 }), hm = new THREE.MeshBasicMaterial({ color: 0x222222 });
    const tl = new THREE.Mesh(new THREE.CircleGeometry(0.09, 10), tm), tr = new THREE.Mesh(tl.geometry, tm);
    tl.position.set(-hw * 0.5, 1.45, zN - 0.02); tr.position.set(hw * 0.5, 1.45, zN - 0.02); tl.rotation.y = tr.rotation.y = Math.PI;
    group.add(tl, tr); lights.tail.push(tl, tr);
    const hl = new THREE.Mesh(new THREE.CircleGeometry(0.12, 12), hm), hr = new THREE.Mesh(hl.geometry, hm);
    hl.position.set(-hw * 0.72, 1.45, zN - 0.02); hr.position.set(hw * 0.72, 1.45, zN - 0.02); hl.rotation.y = hr.rotation.y = Math.PI; group.add(hl, hr); lights.head.push(hl, hr);
  } else endWall(zr, -1);
  // underfloor equipment
  const R = rng((o.idx || 0) * 13 + 5);
  for (let z = -L / 2 + 3; z < L / 2 - 3; z += 1.6) {
    if (Math.abs(z - 6.9) < 1.7 || Math.abs(z + 6.9) < 1.7) continue;
    if (R() < 0.75) g.box(0, 0.78, z, spec.w * (0.55 + R() * 0.25), 0.36 + R() * 0.12, 1.3, col(R() < 0.5 ? '#2e2f31' : '#3b3d40'));
  }
  // roof equipment: AC units, pantograph
  const ac = col('#c9cccf');
  if (!spec.front?.startsWith('lrt')) { g.box(0, 3.82, L * 0.22, 1.9, 0.3, 3.2, ac); g.box(0, 3.82, -L * 0.22, 1.9, 0.3, 3.2, ac); }
  else g.box(0, 3.75, 0, 1.6, 0.28, 4.5, ac);
  let panto = null;
  if (o.panto && spec.panto !== 'none') {
    panto = new THREE.Group();
    const pg = new GB(), pc = col('#4a4d50'), ins = col('#7a3a2a');
    pg.box(0, 0, 0, 1.6, 0.08, 1.6, pc);
    for (const x of [-0.6, 0.6]) for (const z of [-0.6, 0.6]) pg.cyl(x, -0.25, z, 0.06, 0.25, 6, ins);
    if (spec.panto === 'single') {
      pg.box(0, 0.62, -0.45, 0.08, 1.3, 0.08, pc); // lower arm (approximation)
    } else {
      pg.box(0.55, 0.55, 0, 0.06, 1.1, 0.06, pc); pg.box(-0.55, 0.55, 0, 0.06, 1.1, 0.06, pc);
    }
    const base = new THREE.Mesh(pg.build(), m.vc); panto.add(base);
    const arm = new THREE.Group();
    const ag = new GB();
    if (spec.panto === 'single') { ag.box(0, 0.6, 0.3, 0.06, 1.25, 0.06, pc); ag.box(0, 1.22, 0.55, 1.75, 0.06, 0.14, col('#3a3a3a')); ag.box(0, 1.2, 0.55, 1.95, 0.03, 0.06, col('#888')); }
    else { ag.box(0, 0.6, 0, 1.4, 0.06, 0.06, pc); ag.box(0, 1.2, 0, 1.85, 0.06, 0.18, col('#3a3a3a')); for (const s of [-1, 1]) { ag.box(s * 0.55, 0.9, 0.3, 0.05, 0.7, 0.05, pc); ag.box(s * 0.55, 0.9, -0.3, 0.05, 0.7, 0.05, pc); } }
    arm.add(new THREE.Mesh(ag.build(), m.vc)); panto.add(arm);
    panto.position.set(0, 3.98, L * 0.3); panto.userData.arm = arm;
    group.add(panto);
  }
  // doors: 4 meshes (L-a, L-b, R-a, R-b)
  const doors = [];
  const dw = spec.doorW || 1.3;
  for (const sideSign of [1, -1]) for (const leaf of [-1, 1]) {
    const dg = new THREE.BufferGeometry(); const P = [], N = [], U = [];
    for (const dz of spec.doors || []) {
      const zc = dz + leaf * dw / 4, x = sideSign * (hw + 0.012), z0 = zc - dw / 4, z1 = zc + dw / 4;
      const pts = sideSign > 0 ? [[x, 1.12, z1], [x, 1.12, z0], [x, 3.02, z0], [x, 3.02, z1]] : [[x, 1.12, z0], [x, 1.12, z1], [x, 3.02, z1], [x, 3.02, z0]];
      const uvs = [[0, 0], [1, 0], [1, 1], [0, 1]];
      for (const k of [0, 1, 2, 0, 2, 3]) { P.push(...pts[k]); N.push(sideSign, 0, 0); U.push(...uvs[k]); }
    }
    dg.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); dg.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); dg.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
    const dm = new THREE.Mesh(dg, m.door); dm.userData = { side: sideSign, leaf }; group.add(dm); doors.push(dm);
  }
  // bogies (with wheel groups that can spin)
  const wheels = [];
  const bg = new GB(), frameC = col('#2b2b2d'), springC = col('#4a4a4a');
  for (const bz of [-6.9, 6.9]) {
    bg.box(0, 0.62, bz, 2.1, 0.32, 2.7, frameC);
    for (const x of [-0.95, 0.95]) { bg.box(x, 0.5, bz, 0.18, 0.4, 2.9, frameC); bg.cyl(x * 1.04, 0.6, bz, 0.13, 0.32, 6, springC); }
    bg.box(0, 0.9, bz, 2.6, 0.12, 0.5, frameC);
  }
  group.add(new THREE.Mesh(bg.build(), m.vc));
  const wg = new GB(); wg.cyl(0, 0, 0, 0.43, 0.13, 12, col('#555452'), { axis: 'x', capColor: col('#6a6866') }); wg.cyl(0, 0, 0, 0.12, 1.3, 6, col('#333'), { axis: 'x' });
  const wgeo = wg.build();
  for (const bz of [-6.9, 6.9]) for (const az of [-1.05, 1.05]) {
    const wl = new THREE.Group();
    const a = new THREE.Mesh(wgeo, m.vc); a.position.x = 0.6; const b = new THREE.Mesh(wgeo, m.vc); b.position.x = -0.6;
    wl.add(a, b); wl.position.set(0, 0.43, bz + az); group.add(wl); wheels.push(wl);
  }
  const body = new THREE.Mesh(g.build(), m.vc); body.castShadow = true; body.receiveShadow = true; group.add(body);
  const gl = new THREE.Mesh(glass.build(), m.glass); group.add(gl);
  if (extras.count) group.add(new THREE.Mesh(extras.build(), m.vc));
  return { group, doors, lights, dest, wheels, panto, len: L, sideMat };
}

// ---- locomotive & coaches (AI long-distance train) ---------------------------------
export function buildLoco(livery = 'kai') {
  const group = new THREE.Group(), g = new GB(), glass = new GB();
  const L = 15.8, hw = 1.4;
  const white = col('#f1f1ef'), blue = col('#1e4f9c'), orange = col('#f07c1a'), dark = col('#2a2a2c'), grey = col('#8b8f92');
  // frame & walkways
  g.box(0, 1.35, 0, 2.9, 0.35, L, dark);
  // long hood
  g.box(0, 2.6, -1.2, 2.1, 2.2, L - 4.6, white);
  g.box(1.06, 2.05, -1.2, 0.02, 0.35, L - 4.6, blue); g.box(-1.06, 2.05, -1.2, 0.02, 0.35, L - 4.6, blue);
  g.box(1.06, 2.28, -1.2, 0.02, 0.1, L - 4.6, orange); g.box(-1.06, 2.28, -1.2, 0.02, 0.1, L - 4.6, orange);
  for (let z = -L / 2 + 1.5; z < L / 2 - 5; z += 1.2) { g.box(1.07, 3.05, z, 0.02, 0.6, 0.9, grey); g.box(-1.07, 3.05, z, 0.02, 0.6, 0.9, grey); }
  g.cyl(0, 3.7, -L / 2 + 2.2, 0.55, 0.15, 10, dark); g.cyl(0, 3.7, -2.5, 0.55, 0.15, 10, dark);
  // cab (front, +z)
  const cz = L / 2 - 2.2;
  g.box(0, 2.7, cz, 2.9, 2.4, 2.6, white);
  g.box(0, 4.0, cz, 2.9, 0.2, 2.6, white);
  g.box(0, 1.95, cz + 1.3, 2.9, 0.9, 0.05, blue); g.box(0, 2.45, cz + 1.31, 2.9, 0.12, 0.05, orange);
  glass.quad([-1.25, 3.0, cz + 1.33], [-0.1, 3.0, cz + 1.33], [-0.1, 3.75, cz + 1.33], [-1.25, 3.75, cz + 1.33]);
  glass.quad([0.1, 3.0, cz + 1.33], [1.25, 3.0, cz + 1.33], [1.25, 3.75, cz + 1.33], [0.1, 3.75, cz + 1.33]);
  glass.quad([1.46, 3.0, cz + 0.9], [1.46, 3.0, cz - 0.6], [1.46, 3.7, cz - 0.6], [1.46, 3.7, cz + 0.9]);
  glass.quad([-1.46, 3.0, cz - 0.6], [-1.46, 3.0, cz + 0.9], [-1.46, 3.7, cz + 0.9], [-1.46, 3.7, cz - 0.6]);
  // short nose
  g.box(0, 2.0, L / 2 - 0.45, 2.2, 1.0, 0.9, white);
  g.box(0, 1.05, L / 2 + 0.2, 2.6, 0.5, 0.3, dark);
  // bogies C-C
  const wheels = [];
  const bg = new GB();
  for (const bz of [-L / 2 + 3, L / 2 - 3]) { bg.box(0, 0.65, bz, 2.3, 0.45, 4.0, dark); }
  group.add(new THREE.Mesh(bg.build(), mats({ id: 'loco', livery: 'coach' }).vc));
  const wg = new GB(); wg.cyl(0, 0, 0, 0.45, 1.35, 10, col('#444'), { axis: 'x' }); const wgeo = wg.build();
  for (const bz of [-L / 2 + 3, L / 2 - 3]) for (const dz of [-1.4, 0, 1.4]) { const w = new THREE.Mesh(wgeo, mats({ id: 'loco', livery: 'coach' }).vc); w.position.set(0, 0.45, bz + dz); group.add(w); wheels.push(w); }
  const m = mats({ id: 'loco', livery: 'coach' });
  const body = new THREE.Mesh(g.build(), m.vc); body.castShadow = true; group.add(body);
  group.add(new THREE.Mesh(glass.build(), m.glass));
  const hl = new THREE.Mesh(new THREE.CircleGeometry(0.14, 12), new THREE.MeshBasicMaterial({ color: 0xfff4d0 })); hl.position.set(0, 3.95, cz + 1.34); group.add(hl);
  return { group, len: L, wheels, doors: [], lights: { head: [hl], tail: [] } };
}
export function buildCoach(i) {
  const spec = { id: 'coach', len: 20.9, w: 2.99, doors: [], livery: 'coach', front: 'coach' };
  // coaches have end doors only: big windows along the side
  const car = buildCar({ ...spec, doors: [-9.4, 9.4], doorW: 0.8 }, { num: 'EKS 1-' + (20 + i), idx: i });
  return car;
}
const CONT = ['#2f6fb0', '#b8322a', '#2f8f4f', '#d8a32a', '#6b4fa0', '#e07020', '#7a7a7a', '#1f6f7a'];
export function buildWagon(i) {
  const group = new THREE.Group(), g = new GB(), R = rng(i * 37 + 1);
  const L = 14;
  g.box(0, 1.05, 0, 2.7, 0.3, L, col('#3a3a3c'));
  const type = R();
  if (type < 0.6) { // container flat
    const n = R() < 0.5 ? 1 : 2, cl = n === 1 ? 12.2 : 6.0;
    for (let k = 0; k < n; k++) {
      const z = n === 1 ? 0 : (k ? 3.2 : -3.2), c = col(CONT[Math.floor(R() * CONT.length)]);
      g.box(0, 2.5, z, 2.44, 2.6, cl, c);
      for (let zz = -cl / 2 + 0.3; zz < cl / 2; zz += 0.35) { g.box(1.23, 2.5, z + zz, 0.02, 2.4, 0.12, c.map(v => v * 0.8)); g.box(-1.23, 2.5, z + zz, 0.02, 2.4, 0.12, c.map(v => v * 0.8)); }
    }
  } else if (type < 0.85) { // tank wagon (BBM)
    g.cyl(0, 2.45, 0, 1.35, L - 1.5, 14, col('#2c2c2e'), { axis: 'z' }); g.box(0, 3.85, 0, 1, 0.3, 1.2, col('#555'));
  } else { // covered wagon (semen / box)
    g.box(0, 2.4, 0, 2.8, 2.4, L - 0.6, col('#6a6d70')); g.box(0, 3.65, 0, 2.6, 0.1, L - 0.8, col('#8a8d90'));
  }
  const m = mats({ id: 'loco', livery: 'coach' });
  const body = new THREE.Mesh(g.build(), m.vc); body.castShadow = true; group.add(body);
  const bg = new GB(); for (const bz of [-L / 2 + 2, L / 2 - 2]) bg.box(0, 0.6, bz, 2.1, 0.4, 2.4, col('#222'));
  group.add(new THREE.Mesh(bg.build(), m.vc));
  return { group, len: L, wheels: [], doors: [], lights: { head: [], tail: [] } };
}

// ---- trainset -----------------------------------------------------------------------
export class Trainset {
  constructor(scene, spec, o = {}) {
    this.spec = spec; this.cars = []; this.group = new THREE.Group(); scene.add(this.group);
    this.gap = 0.55;
    if (spec.loco) {
      const lc = buildLoco(); this.cars.push(lc);
      const n = spec.coaches || spec.wagons || 8;
      for (let i = 0; i < n; i++) this.cars.push(spec.coaches ? buildCoach(i) : buildWagon(i));
    } else {
      const n = o.cars || spec.cars;
      const mid = spec.cabMid && n === 8 ? spec.cabMid : [];
      for (let i = 0; i < n; i++) {
        const cabF = i === 0 || mid[1] === i, cabR = i === n - 1 || mid[0] === i;
        const pan = (spec.pantoCars || []).includes(i);
        this.cars.push(buildCar(spec, { cabFront: cabF, cabRear: cabR, panto: pan, idx: i, num: (spec.short || '') + ' ' + (o.setNo || 'K1 1 11') + (i + 1), dest: o.dest || spec.short }));
      }
    }
    for (const c of this.cars) this.group.add(c.group);
    this.length = this.cars.reduce((a, c) => a + c.len + this.gap, -this.gap);
    this.doorOpen = { L: 0, R: 0 };
    this.wheelRot = 0;
    this._p = {}; this._q = {};
  }
  setDest(text) { for (const c of this.cars) if (c.dest) { const t = frontTexture(this.spec, text); c.dest.mat.map = t; c.dest.mat.needsUpdate = true; } }
  // place along path: headS = s of the front coupler, trackD lateral offset, dir +1 travelling +s, -1 travelling -s
  place(path, headS, trackD, dir = 1, yOff = 0) {
    let s = headS;
    const a = this._p, b = this._q;
    for (const c of this.cars) {
      const half = c.len / 2;
      const sc = s - dir * half;
      const sb1 = sc + dir * 6.9, sb2 = sc - dir * 6.9;
      path.pos(sb1, trackD, a); const y1 = path.y(sb1) + yOff;
      path.pos(sb2, trackD, b); const y2 = path.y(sb2) + yOff;
      const g = c.group;
      g.position.set((a.x + b.x) / 2, (y1 + y2) / 2, (a.z + b.z) / 2);
      const dx = a.x - b.x, dz = a.z - b.z;
      g.rotation.set(0, Math.atan2(dx, dz), 0);
      g.rotateX(-Math.atan2(y1 - y2, Math.hypot(dx, dz)));
      s -= dir * (c.len + this.gap);
    }
  }
  setDoors(side, t) { // side 1 = left, -1 = right, t 0..1
    for (const c of this.cars) for (const d of c.doors) if (d.userData.side === side) d.position.z = d.userData.leaf * t * 0.62;
  }
  spin(dist) { this.wheelRot += dist / 0.43; for (const c of this.cars) for (const w of c.wheels) w.rotation.x = this.wheelRot; }
  setLights(headOn, tailOn) {
    const lead = this.cars[0];
    for (const c of this.cars) {
      for (const h of c.lights.head) h.material.color.setHex(0x222222);
      for (const t of c.lights.tail) t.material.color.setHex(0x330000);
    }
    if (lead.lights.head[0]) lead.lights.head[0].material.color.setHex(headOn ? 0xfff6dc : 0x333333);
    const last = this.cars[this.cars.length - 1];
    const rt = last.lights.tail[last.lights.tail.length - 1]; if (rt) rt.material.color.setHex(tailOn ? 0xff1a00 : 0x330000);
  }
  setInterior(k) {
    if (this._ik === k) return; this._ik = k;
    for (const c of this.cars) { if (c.sideMat) c.sideMat.emissiveIntensity = k; for (const d of c.doors || []) if (d.material && d.material.emissiveMap) d.material.emissiveIntensity = k; }
  }
  setPanto(h) { for (const c of this.cars) if (c.panto) { c.panto.userData.arm.scale.y = h; c.panto.userData.arm.position.y = (h - 1) * 0.2; } }
  dispose(scene) { scene.remove(this.group); }
}
