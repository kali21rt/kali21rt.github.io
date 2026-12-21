// Procedural canvas textures (ground, roads, ballast, shop fronts, signs).
import * as THREE from 'three';
import { rng } from './util.js';

export let maxAniso = 4;
export function setAniso(a) { maxAniso = a; }

function canvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
export function toTex(c, o = {}) {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = o.linear ? THREE.NoColorSpace : THREE.SRGBColorSpace;
  t.wrapS = o.clampS ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
  t.wrapT = o.clampT ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
  t.anisotropy = o.aniso ?? maxAniso;
  if (o.nearest) { t.magFilter = THREE.NearestFilter; }
  t.needsUpdate = true;
  return t;
}
function speckle(g, w, h, n, cols, r0, r1, R) {
  for (let i = 0; i < n; i++) {
    g.fillStyle = cols[Math.floor(R() * cols.length)];
    const r = r0 + R() * (r1 - r0);
    g.globalAlpha = 0.25 + R() * 0.5;
    g.fillRect(R() * w, R() * h, r, r);
  }
  g.globalAlpha = 1;
}
// soft value-noise blotches, tileable by wrapping
function blotch(g, w, h, n, cols, rmin, rmax, alpha, R) {
  for (let i = 0; i < n; i++) {
    const x = R() * w, y = R() * h, r = rmin + R() * (rmax - rmin);
    const c = cols[Math.floor(R() * cols.length)];
    for (const ox of [-w, 0, w]) for (const oy of [-h, 0, h]) {
      const gr = g.createRadialGradient(x + ox, y + oy, 0, x + ox, y + oy, r);
      gr.addColorStop(0, c); gr.addColorStop(1, 'rgba(0,0,0,0)');
      g.globalAlpha = alpha; g.fillStyle = gr; g.fillRect(x + ox - r, y + oy - r, r * 2, r * 2);
    }
  }
  g.globalAlpha = 1;
}

export function makeGroundTex() { // grey-ish detail, multiplied with vertex colour in shader
  const c = canvas(512, 512), g = c.getContext('2d'), R = rng(11);
  g.fillStyle = '#c8c8c8'; g.fillRect(0, 0, 512, 512);
  blotch(g, 512, 512, 90, ['#ffffff', '#9a9a9a', '#b5b5b5', '#e0e0e0'], 20, 90, 0.35, R);
  speckle(g, 512, 512, 9000, ['#808080', '#f0f0f0', '#a0a0a0', '#d8d8d8'], 1, 3, R);
  return toTex(c, { linear: true });
}
export function makePaddyTex() { // rice field plots with bunds; colour by plot. tile = 160 m
  const S = 1024, c = canvas(S, S), g = c.getContext('2d'), R = rng(5);
  g.fillStyle = '#6f8f3a'; g.fillRect(0, 0, S, S);
  const greens = ['#7fa83c', '#8cb845', '#6d9a33', '#a3bf52', '#93b04a', '#5f8f35', '#b9b85a', '#7c9b48', '#4f7f5f', '#6a8f6a'];
  // irregular strip plots
  let y = 0;
  while (y < S) {
    const hh = 40 + R() * 70; let x = 0;
    while (x < S) {
      const ww = 60 + R() * 160;
      const col = greens[Math.floor(R() * greens.length)];
      g.fillStyle = col; g.fillRect(x, y, ww, hh);
      // furrows
      g.globalAlpha = 0.18; g.strokeStyle = R() < 0.5 ? '#2f4a1c' : '#d9e6a0'; g.lineWidth = 1;
      for (let k = 2; k < hh; k += 4) { g.beginPath(); g.moveTo(x, y + k); g.lineTo(x + ww, y + k); g.stroke(); }
      g.globalAlpha = 1;
      // flooded plot sometimes (reflective water look)
      if (R() < 0.12) { g.fillStyle = 'rgba(120,150,150,0.55)'; g.fillRect(x + 2, y + 2, ww - 4, hh - 4); }
      // bund
      g.fillStyle = '#7a6a3c'; g.fillRect(x, y, ww, 3); g.fillRect(x, y, 3, hh);
      x += ww;
    }
    y += hh;
  }
  speckle(g, S, S, 12000, ['#3d5a22', '#b8cf6a', '#58803a'], 1, 2, R);
  return toTex(c);
}
export function makeAsphaltTex() {
  const c = canvas(512, 512), g = c.getContext('2d'), R = rng(3);
  g.fillStyle = '#5b5c5e'; g.fillRect(0, 0, 512, 512);
  blotch(g, 512, 512, 60, ['#6a6b6d', '#4a4b4d', '#55575a'], 20, 80, 0.45, R);
  speckle(g, 512, 512, 22000, ['#3e3f41', '#7a7b7d', '#68696b', '#2f3031'], 1, 2, R);
  // patches and cracks
  for (let i = 0; i < 6; i++) { g.fillStyle = R() < 0.5 ? 'rgba(40,40,42,0.45)' : 'rgba(110,110,112,0.3)'; g.fillRect(R() * 512, R() * 512, 30 + R() * 90, 20 + R() * 60); }
  g.strokeStyle = 'rgba(30,30,30,0.5)'; g.lineWidth = 1;
  for (let i = 0; i < 14; i++) { g.beginPath(); let x = R() * 512, y = R() * 512; g.moveTo(x, y); for (let k = 0; k < 6; k++) { x += (R() - 0.5) * 40; y += R() * 30; g.lineTo(x, y); } g.stroke(); }
  return toTex(c);
}
// Road surface with markings. u spans the full width (0..1), v repeats every `rep` metres.
// spec: {lanes:[...lane widths left..right], median:{at,w}, edge:true, type}
export function makeRoadTex(spec) {
  const W = 512, H = 512, c = canvas(W, H), g = c.getContext('2d'), R = rng(spec.seed || 7);
  const total = spec.width;
  const px = d => (d / total) * W; // d measured from left edge
  g.fillStyle = spec.base || '#5d5e60'; g.fillRect(0, 0, W, H);
  blotch(g, W, H, 50, ['#6c6d70', '#4c4d50', '#56585a'], 20, 70, 0.4, R);
  speckle(g, W, H, 16000, ['#3e3f41', '#7c7d80', '#2f3031', '#6a6b6e'], 1, 2, R);
  // wheel tracks
  for (const t of spec.tracks || []) { g.fillStyle = 'rgba(30,30,32,0.18)'; g.fillRect(px(t) - 10, 0, 20, H); }
  for (const m of spec.marks || []) {
    const x = px(m.d);
    g.fillStyle = m.color || '#f2f2ee';
    const lw = Math.max(2, (m.w || 0.12) / total * W);
    if (m.dash) { const dl = m.dash[0] / spec.rep * H, gl = m.dash[1] / spec.rep * H; for (let y = 0; y < H; y += dl + gl) g.fillRect(x - lw / 2, y, lw, dl); }
    else g.fillRect(x - lw / 2, 0, lw, H);
  }
  for (const b of spec.bus || []) { g.fillStyle = 'rgba(190,60,40,0.55)'; g.fillRect(px(b[0]), 0, px(b[1]) - px(b[0]), H); }
  const t = toTex(c); t.wrapS = THREE.ClampToEdgeWrapping; return t;
}
export function makeBallastTex() {
  const c = canvas(256, 256), g = c.getContext('2d'), R = rng(21);
  g.fillStyle = '#7d7a75'; g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 2600; i++) {
    const x = R() * 256, y = R() * 256, r = 1.5 + R() * 3.5, v = 90 + R() * 90 | 0;
    g.fillStyle = `rgb(${v},${v - 4},${v - 10})`; g.beginPath(); g.ellipse(x, y, r, r * (0.6 + R() * 0.4), R() * 3, 0, 7); g.fill();
  }
  blotch(g, 256, 256, 14, ['#4a3a2a', '#6a5a4a'], 10, 40, 0.35, R); // rust/oil stains
  return toTex(c);
}
export function makeConcreteTex(seed = 31, base = '#b8b4ac') {
  const c = canvas(256, 256), g = c.getContext('2d'), R = rng(seed);
  g.fillStyle = base; g.fillRect(0, 0, 256, 256);
  blotch(g, 256, 256, 30, ['#ffffff', '#8f8b85', '#a7a39b'], 10, 50, 0.25, R);
  speckle(g, 256, 256, 5000, ['#8a867f', '#d2cec6'], 1, 2, R);
  return toTex(c);
}
export function makeTileTex() { // platform tactile + tiles
  const c = canvas(256, 256), g = c.getContext('2d'), R = rng(41);
  g.fillStyle = '#c9c4bb'; g.fillRect(0, 0, 256, 256);
  g.strokeStyle = 'rgba(90,85,80,0.35)'; g.lineWidth = 2;
  for (let i = 0; i <= 256; i += 32) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i, 256); g.stroke(); g.beginPath(); g.moveTo(0, i); g.lineTo(256, i); g.stroke(); }
  speckle(g, 256, 256, 2500, ['#a8a39a', '#e2ddd4'], 1, 2, R);
  return toTex(c);
}

// --- Shop / house facade atlas: 8 x 4 tiles. Each tile = one ruko unit front (2 floors) ---
const SHOPS = ['TOKO SUMBER REJEKI', 'WARUNG MAKAN BU SRI', 'FOTOKOPI & ATK', 'APOTEK SEHAT', 'BENGKEL MOTOR', 'TOKO BANGUNAN', 'SATE KAMBING', 'GUDEG BU DARMI',
  'MIE AYAM BAKSO', 'PULSA & KUOTA', 'LAUNDRY KILOAN', 'SALON AYU', 'KONTER HP', 'TOKO EMAS', 'BAKMI JAWA', 'ES TEH JUMBO', 'SOTO AYAM', 'ANGKRINGAN',
  'PERCETAKAN', 'TOKO KUE', 'BATIK TULIS', 'OPTIK', 'KLINIK GIGI', 'TOKO BESI', 'NASI PADANG', 'WARMINDO', 'TOKO PLASTIK', 'JAMU GENDONG', 'BENGKEL LAS', 'TOKO SEPATU', 'TOKO KELONTONG', 'RUMAH MAKAN'];
export const FACADE = { cols: 8, rows: 4 };
export function makeFacadeAtlas() {
  const T = 256, C = canvas(T * FACADE.cols, T * FACADE.rows), g = C.getContext('2d'), R = rng(77);
  // night emissive atlas: same layout, only light sources drawn (lit windows, signs, open shops)
  const NC = canvas(T * FACADE.cols, T * FACADE.rows), n = NC.getContext('2d'), RN = rng(991);
  n.fillStyle = '#000'; n.fillRect(0, 0, NC.width, NC.height);
  const litWin = (x, y, w, h) => {
    if (RN() < 0.38) return;
    const warm = RN() < 0.78;
    const gr = n.createLinearGradient(x, y, x, y + h);
    gr.addColorStop(0, warm ? '#ffd890' : '#dbe8ff'); gr.addColorStop(1, warm ? '#d9902e' : '#9ab4dc');
    n.fillStyle = gr; n.fillRect(x, y, w, h);
    if (RN() < 0.5) { n.fillStyle = 'rgba(0,0,0,0.55)'; n.fillRect(x + w * (0.1 + RN() * 0.5), y + h * 0.25, w * 0.25, h * 0.75); } // curtain / silhouette
  };
  const walls = ['#e9e2d0', '#f2efe6', '#d8c9a3', '#c9d6c4', '#e3c9a8', '#cfd8de', '#efe0b8', '#d9b8a0', '#bcc7b0', '#f0d9c0', '#e6e6e6', '#c4b59a'];
  const signs = ['#c62828', '#1565c0', '#2e7d32', '#f9a825', '#6a1b9a', '#00838f', '#ef6c00', '#37474f', '#ad1457', '#4e342e'];
  for (let i = 0; i < FACADE.cols * FACADE.rows; i++) {
    const ox = (i % FACADE.cols) * T, oy = Math.floor(i / FACADE.cols) * T;
    const wall = walls[i % walls.length];
    g.save(); g.translate(ox, oy); n.save(); n.translate(ox, oy);
    // upper floor (0..118)
    g.fillStyle = wall; g.fillRect(0, 0, T, T);
    // weather stains
    const gr = g.createLinearGradient(0, 0, 0, 120); gr.addColorStop(0, 'rgba(0,0,0,0.05)'); gr.addColorStop(1, 'rgba(60,50,40,0.18)'); g.fillStyle = gr; g.fillRect(0, 0, T, 120);
    // windows upper floor
    const style = i % 4;
    if (style === 0) { g.fillStyle = '#3d4a55'; g.fillRect(30, 26, 80, 62); g.fillRect(146, 26, 80, 62); g.strokeStyle = '#f5f5f0'; g.lineWidth = 4; g.strokeRect(30, 26, 80, 62); g.strokeRect(146, 26, 80, 62); g.beginPath(); g.moveTo(70, 26); g.lineTo(70, 88); g.moveTo(186, 26); g.lineTo(186, 88); g.stroke(); litWin(32, 28, 76, 58); litWin(148, 28, 76, 58); }
    else if (style === 1) { g.fillStyle = '#5a6670'; for (let k = 0; k < 4; k++) { g.fillRect(20 + k * 58, 30, 40, 56); litWin(20 + k * 58, 30, 40, 56); } g.fillStyle = '#2b2b2b'; g.fillRect(10, 92, T - 20, 6); for (let k = 0; k < 24; k++) g.fillRect(14 + k * 10, 78, 3, 16); }
    else if (style === 2) { g.fillStyle = '#7b8c96'; g.fillRect(24, 22, T - 48, 70); g.strokeStyle = '#ddd'; g.lineWidth = 3; for (let k = 1; k < 6; k++) { g.beginPath(); g.moveTo(24 + k * (T - 48) / 6, 22); g.lineTo(24 + k * (T - 48) / 6, 92); g.stroke(); } for (let k = 0; k < 6; k++) litWin(26 + k * (T - 48) / 6, 24, (T - 48) / 6 - 4, 66); }
    else { g.fillStyle = '#44505a'; g.fillRect(40, 30, 70, 58); g.fillRect(146, 30, 70, 58); g.fillStyle = '#9aa'; g.fillRect(150, 34, 20, 50); g.fillStyle = '#e8e8e8'; g.fillRect(60, 66, 32, 18); litWin(40, 30, 70, 58); litWin(146, 30, 70, 58); }
    // AC unit sometimes
    if (R() < 0.5) { g.fillStyle = '#eeeeea'; g.fillRect(180 - (i % 2) * 120, 60, 40, 24); g.fillStyle = '#999'; g.fillRect(186 - (i % 2) * 120, 66, 28, 2); g.fillRect(186 - (i % 2) * 120, 72, 28, 2); n.fillStyle = '#000'; n.fillRect(180 - (i % 2) * 120, 60, 40, 24); }
    // sign board (lit at night)
    const sc = signs[(i * 7) % signs.length];
    g.fillStyle = sc; g.fillRect(4, 104, T - 8, 34);
    g.fillStyle = i % 3 === 0 ? '#ffeb3b' : '#ffffff';
    g.font = 'bold 21px Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    const name = SHOPS[i % SHOPS.length];
    g.fillText(name.length > 18 ? name.slice(0, 18) : name, T / 2, 121, T - 16);
    if (i % 5 !== 3) {
      n.globalAlpha = 0.55; n.fillStyle = sc; n.fillRect(4, 104, T - 8, 34); n.globalAlpha = 1;
      n.fillStyle = i % 3 === 0 ? '#fff176' : '#ffffff'; n.font = 'bold 21px Arial, sans-serif'; n.textAlign = 'center'; n.textBaseline = 'middle';
      n.fillText(name.length > 18 ? name.slice(0, 18) : name, T / 2, 121, T - 16);
    }
    // ground floor (138..256)
    g.fillStyle = '#d6d2c8'; g.fillRect(0, 138, T, 118);
    const kind = (i * 5) % 6;
    if (kind < 2) { // rolling shutter (closed / half)
      g.fillStyle = '#9aa0a3'; g.fillRect(14, 146, T - 28, kind === 0 ? 106 : 50);
      g.strokeStyle = 'rgba(40,40,40,0.35)'; g.lineWidth = 1;
      for (let y = 150; y < (kind === 0 ? 252 : 196); y += 5) { g.beginPath(); g.moveTo(14, y); g.lineTo(T - 14, y); g.stroke(); }
      if (kind === 1) { g.fillStyle = '#2a2622'; g.fillRect(14, 196, T - 28, 56); g.fillStyle = '#d9a441'; for (let k = 0; k < 8; k++) g.fillRect(24 + k * 27, 214 + (k % 2) * 8, 18, 30);
        n.fillStyle = '#7a5a2a'; n.fillRect(14, 196, T - 28, 56); n.fillStyle = '#e0b060'; for (let k = 0; k < 8; k++) n.fillRect(24 + k * 27, 214 + (k % 2) * 8, 18, 30); }
    } else if (kind < 4) { // open shop with goods
      g.fillStyle = '#2d2a26'; g.fillRect(14, 146, T - 28, 106);
      n.fillStyle = '#a8865a'; n.fillRect(14, 146, T - 28, 106);
      const gc = ['#e53935', '#fdd835', '#43a047', '#1e88e5', '#fb8c00', '#f5f5f5', '#8e24aa'];
      for (let r = 0; r < 4; r++) for (let k = 0; k < 10; k++) { const cc = gc[Math.floor(R() * gc.length)]; g.fillStyle = cc; g.fillRect(20 + k * 22, 152 + r * 24, 16, 16); n.fillStyle = cc; n.globalAlpha = 0.8; n.fillRect(20 + k * 22, 152 + r * 24, 16, 16); n.globalAlpha = 1; }
      g.fillStyle = '#6d4c41'; g.fillRect(14, 236, T - 28, 16);
      n.fillStyle = '#fff3c4'; n.fillRect(14, 146, T - 28, 4);
    } else if (kind === 4) { // glass shop front
      g.fillStyle = '#5f7682'; g.fillRect(14, 146, T - 28, 106); g.fillStyle = 'rgba(255,255,255,0.25)'; g.beginPath(); g.moveTo(30, 146); g.lineTo(80, 146); g.lineTo(40, 252); g.lineTo(14, 252); g.fill();
      g.strokeStyle = '#ccc'; g.lineWidth = 4; g.strokeRect(14, 146, T - 28, 106); g.beginPath(); g.moveTo(T / 2, 146); g.lineTo(T / 2, 252); g.stroke();
      n.fillStyle = '#cfe0ea'; n.fillRect(16, 148, T - 32, 102); n.fillStyle = '#000'; n.fillRect(T / 2 - 2, 146, 4, 106);
    } else { // warung with awning + table
      g.fillStyle = '#2b2b2b'; g.fillRect(14, 160, T - 28, 92);
      for (let k = 0; k < 8; k++) { g.fillStyle = k % 2 ? '#e53935' : '#f5f5f5'; g.fillRect(k * 32, 140, 32, 18); }
      g.fillStyle = '#8d6e63'; g.fillRect(30, 212, T - 60, 10); g.fillStyle = '#cfd8dc'; for (let k = 0; k < 6; k++) g.fillRect(40 + k * 32, 196, 18, 16);
      n.fillStyle = '#b07a3a'; n.fillRect(14, 160, T - 28, 92); n.fillStyle = '#ffe0a0'; for (let k = 0; k < 6; k++) n.fillRect(40 + k * 32, 196, 18, 16);
    }
    g.restore(); n.restore();
  }
  const tex = toTex(C, { clampS: false });
  tex.userData.night = toTex(NC, { clampS: false });
  return tex;
}
// simple text sign texture
export function makeSign(text, o = {}) {
  const w = o.w || 512, h = o.h || 128, c = canvas(w, h), g = c.getContext('2d');
  g.fillStyle = o.bg || '#ffffff'; g.fillRect(0, 0, w, h);
  if (o.border) { g.strokeStyle = o.border; g.lineWidth = h * 0.06; g.strokeRect(h * 0.03, h * 0.03, w - h * 0.06, h - h * 0.06); }
  let x = w / 2;
  if (o.code) { // coloured station code bubble (e.g. Y04)
    const r = h * 0.36; g.fillStyle = o.codeBg || '#d71920'; g.beginPath(); g.arc(h * 0.55, h / 2, r, 0, 7); g.fill();
    g.fillStyle = '#fff'; g.font = `bold ${h * 0.3}px Arial`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(o.code, h * 0.55, h / 2 + 1);
    x = w / 2 + h * 0.4;
  }
  g.fillStyle = o.fg || '#1b2a4a'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.font = `${o.weight || 'bold'} ${o.size || h * 0.5}px ${o.font || 'Arial, sans-serif'}`;
  g.fillText(text, x, h * (o.sub ? 0.4 : 0.52), w - (o.code ? h * 1.2 : 20));
  if (o.sub) { g.font = `${h * 0.2}px Arial`; g.fillStyle = o.subColor || g.fillStyle; g.fillText(o.sub, x, h * 0.78, w - 20); }
  return toTex(c, { clampS: true, clampT: true });
}
export { canvas as makeCanvas };
