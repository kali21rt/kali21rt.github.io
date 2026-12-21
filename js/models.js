// Procedural low-poly models for things no free asset pack covers:
// Javanese houses, ruko shophouses, mosques, warung, factories, palms, banana trees,
// electric poles, catenary masts, BRT shelters. Wall colour uses the paint sentinel
// (1,0,1) so each instance gets its own wall colour.
import * as THREE from 'three';
import { GB, col } from './geo.js';
import { FACADE } from './tex.js';

export const PAINT = [1, 0, 1];
const ROOF = col('#9a4a2c'), ROOF2 = col('#7d3a24'), ROOF_D = col('#5a2c1e'), DARK = col('#2a2622'), WIN = col('#3a4650'),
  WOOD = col('#6b4a30'), CONC = col('#b5b0a6'), WHITE = col('#ecebe6'), GREY = col('#8a8c8e'), ZINC = col('#9aa3a8');

function doorWin(g, w, d, floors = 1, h = 3) {
  // door + two windows on the front (+z) face
  const z = d / 2 + 0.03;
  g.box(0, 1.05, z, 0.95, 2.1, 0.06, WOOD);
  for (let f = 0; f < floors; f++) {
    const y = 1.6 + f * h;
    g.box(-w * 0.3, y, z, 1.0, 1.1, 0.06, WIN); g.box(w * 0.3, y, z, 1.0, 1.1, 0.06, WIN);
    if (f > 0) g.box(0, y, z, 1.0, 1.1, 0.06, WIN);
  }
}
export function houseA() { // kampung house, gable roof
  const g = new GB(), w = 7, d = 8, h = 3.1;
  g.box(0, h / 2, 0, w, h, d, PAINT);
  g.box(0, 0.15, 0, w + 0.3, 0.3, d + 0.3, CONC);
  doorWin(g, w, d);
  g.gable(0, h, 0, w, d, 2.0, 0.6, ROOF, PAINT, Math.PI / 2);
  g.box(0, 2.6, d / 2 + 1.2, w, 0.12, 2.2, ROOF2); // front porch roof
  g.box(-w / 2 + 0.3, 1.3, d / 2 + 2.1, 0.18, 2.6, 0.18, WOOD); g.box(w / 2 - 0.3, 1.3, d / 2 + 2.1, 0.18, 2.6, 0.18, WOOD);
  return g.build();
}
export function houseB() { // limasan (hip) roof house
  const g = new GB(), w = 8, d = 7, h = 3.2;
  g.box(0, h / 2, 0, w, h, d, PAINT);
  g.box(0, 0.15, 0, w + 0.3, 0.3, d + 0.3, CONC);
  doorWin(g, w, d);
  g.hip(0, h, 0, w, d, 2.4, 0.7, ROOF);
  return g.build();
}
export function houseC() { // two-storey modern house, hip roof, balcony
  const g = new GB(), w = 8, d = 9, h = 6.2;
  g.box(0, h / 2, 0, w, h, d, PAINT);
  doorWin(g, w, d, 2, 3);
  g.box(0, 3.1, d / 2 + 0.7, w * 0.6, 0.15, 1.4, CONC);
  g.box(0, 3.6, d / 2 + 1.35, w * 0.6, 0.9, 0.08, WHITE);
  g.hip(0, h, 0, w, d, 2.2, 0.6, ROOF_D);
  g.box(w / 2 - 0.6, 1.2, d / 2 + 3, 0.15, 2.4, 0.15, GREY); // gate post
  return g.build();
}
export function houseD() { // small house with lean-to and fence wall
  const g = new GB(), w = 6, d = 7, h = 2.9;
  g.box(0, h / 2, 0, w, h, d, PAINT);
  doorWin(g, w, d);
  g.gable(0, h, 0, w, d, 1.7, 0.5, ROOF2, PAINT, 0);
  g.box(w / 2 + 1.5, 1.2, 0, 3, 2.4, d * 0.8, CONC);
  g.box(w / 2 + 1.5, 2.45, 0, 3.4, 0.1, d * 0.9, ZINC);
  g.box(0, 0.6, d / 2 + 2.5, w + 3, 1.2, 0.15, CONC);
  return g.build();
}
export function joglo() { // traditional joglo (stacked tiered roof)
  const g = new GB(), w = 10, d = 10, h = 3.0;
  g.box(0, h / 2, 0, w - 2, h, d - 2, PAINT);
  g.pyr(0, h, 0, w + 2.4, 5.2, 1.4, ROOF);
  g.pyr(0, h + 1.4, 0, 5.2, 2.2, 2.6, ROOF2);
  g.box(0, h + 4.05, 0, 2.2, 0.2, 0.6, ROOF_D);
  for (const x of [-w / 2, w / 2]) for (const z of [-d / 2, d / 2]) g.box(x, h / 2, z, 0.25, h, 0.25, WOOD);
  return g.build();
}
// Ruko shophouse unit: front face textured from facade atlas (uv), rest vertex coloured.
export function ruko(floors = 2) {
  const g = new GB(), w = 4.6, d = 14, fh = 3.6, h = fh * floors + 0.6;
  // body without front face
  g.box(0, h / 2, 0, w, h, d, PAINT, { skip: ['front'], uv: () => [-1, -1, -1, -1] });
  // textured front: lower two floors map one atlas tile; upper extra floors repeat the upper half
  const z = d / 2;
  const frontQuad = (y0, y1, v0, v1) => g.quad([-w / 2, y0, z], [w / 2, y0, z], [w / 2, y1, z], [-w / 2, y1, z], [1, 1, 1], [[0, v0], [1, v0], [1, v1], [0, v1]]);
  frontQuad(0, 7.6, 0, 1);
  for (let f = 2; f < floors; f++) frontQuad(f * fh + 0.4, f * fh + 0.4 + fh, 0.54, 1);
  // parapet + roof
  g.box(0, h + 0.4, z - 0.2, w, 0.8, 0.4, PAINT, { uv: () => [-1, -1, -1, -1] });
  g.box(0, h - 0.05, 0, w - 0.1, 0.1, d - 0.4, col('#8c8a84'), { uv: () => [-1, -1, -1, -1] });
  // canopy over the shop
  g.box(0, 3.7, z + 0.9, w, 0.12, 1.8, ZINC, { uv: () => [-1, -1, -1, -1] });
  // water tank on roof sometimes baked in (every unit; cheap)
  g.cyl(-1, h, -3, 0.6, 1.1, 8, col('#2f6fb0'), {});
  for (let i = g.uv.length - 3 * 2 * 8 * 4; i < g.uv.length; i++) g.uv[i] = -1;
  return g.build(true);
}
export function mosque() {
  const g = new GB(), w = 14;
  g.box(0, 2, 0, w, 4, w, PAINT);
  g.box(0, 0.25, 0, w + 4, 0.5, w + 4, CONC);
  for (let k = -2; k <= 2; k++) g.box(k * 2.6, 2, w / 2 + 0.05, 1.4, 2.6, 0.1, col('#5a7a6a'));
  g.tajug(0, 4, 0, w + 2, 8, 3, col('#2f6b4f'), PAINT);
  // minaret
  g.box(w / 2 + 2.5, 7, -w / 2 + 2, 1.6, 14, 1.6, WHITE);
  g.box(w / 2 + 2.5, 13, -w / 2 + 2, 2.4, 0.6, 2.4, col('#2f6b4f'));
  g.cyl(w / 2 + 2.5, 14, -w / 2 + 2, 0.9, 2, 8, col('#2f6b4f'), { r2: 0.05 });
  return g.build();
}
export function warung() {
  const g = new GB();
  g.box(0, 1.2, 0, 4, 2.4, 3, col('#c9b08a'));
  g.box(0, 2.5, 1.4, 4.6, 0.1, 3.2, col('#d23c2c'));
  g.box(0, 0.9, 2.2, 3.4, 0.1, 0.7, WOOD); g.box(0, 0.45, 2.2, 3.2, 0.9, 0.08, WOOD);
  for (const x of [-2.1, 2.1]) g.box(x, 1.25, 2.9, 0.1, 2.5, 0.1, WOOD);
  g.box(-1.2, 1.05, 2.1, 0.6, 0.3, 0.4, col('#e8e0c8'));
  return g.build();
}
export function factory() {
  const g = new GB(), w = 30, d = 40, h = 8;
  g.box(0, h / 2, 0, w, h, d, PAINT);
  g.gable(0, h, 0, w, d, 3, 0.5, ZINC, PAINT, Math.PI / 2);
  for (let k = 0; k < 4; k++) g.box(-w / 2 + 4 + k * 7, 2.2, d / 2 + 0.05, 4, 4.4, 0.1, col('#5c6670'));
  g.cyl(w / 2 - 3, h, -d / 2 + 4, 0.9, 10, 8, CONC);
  return g.build();
}
export function tower(floors = 12) { // office/apartment block (vertex colours, banded windows)
  const g = new GB(), w = 22, d = 18, fh = 3.4, h = floors * fh;
  g.box(0, h / 2, 0, w, h, d, PAINT);
  for (let f = 1; f < floors; f++) {
    const y = f * fh + 1.5;
    g.box(0, y, d / 2 + 0.02, w - 1.2, 1.6, 0.06, WIN); g.box(0, y, -d / 2 - 0.02, w - 1.2, 1.6, 0.06, WIN);
    g.box(w / 2 + 0.02, y, 0, 0.06, 1.6, d - 1.2, WIN); g.box(-w / 2 - 0.02, y, 0, 0.06, 1.6, d - 1.2, WIN);
  }
  g.box(0, 1.6, d / 2 + 0.05, w - 2, 3, 0.1, col('#4a5560'));
  g.box(0, h + 1.5, 0, w * 0.4, 3, d * 0.4, CONC);
  return g.build();
}
export function kioskGreen() { // small roadside kiosk / pos ronda
  const g = new GB();
  g.box(0, 0.4, 0, 3, 0.8, 3, WOOD);
  for (const x of [-1.4, 1.4]) for (const z of [-1.4, 1.4]) g.box(x, 1.4, z, 0.12, 2.4, 0.12, WOOD);
  g.pyr(0, 2.6, 0, 3.8, 0.2, 1.1, ROOF);
  return g.build();
}
// coconut palm: slightly curved trunk + 9 fronds. Leaves use paint sentinel (instance colour).
export function palm(seed = 0) {
  const g = new GB(), trunk = col('#7a6a55'), segs = 7, H = 11;
  let x = 0, z = 0; const lean = 0.08 + (seed % 3) * 0.04;
  for (let i = 0; i < segs; i++) {
    const y0 = (i / segs) * H, y1 = ((i + 1) / segs) * H;
    const x1 = Math.pow((i + 1) / segs, 2) * H * lean;
    g.cyl(x, y0, z, 0.22 - i * 0.012, y1 - y0, 6, trunk, { caps: false, r2: 0.21 - i * 0.012 });
    x = x1;
  }
  const top = [x, H, z];
  for (let k = 0; k < 9; k++) {
    const a = (k / 9) * Math.PI * 2 + seed, L = 4.2 + (k % 3) * 0.5, droop = 1.6 + (k % 2) * 0.8;
    const dx = Math.cos(a), dz = Math.sin(a);
    const mid = [top[0] + dx * L * 0.5, top[1] + 0.6, top[2] + dz * L * 0.5];
    const tip = [top[0] + dx * L, top[1] - droop, top[2] + dz * L];
    const px = -dz * 0.7, pz = dx * 0.7;
    // two-sided frond made of 2 quads each side
    const A = top, B = [mid[0] + px, mid[1], mid[2] + pz], C = tip, D = [mid[0] - px, mid[1], mid[2] - pz];
    g.tri(A, B, mid, PAINT); g.tri(mid, B, C, PAINT); g.tri(A, mid, D, PAINT); g.tri(mid, C, D, PAINT);
    g.tri(A, mid, B, PAINT); g.tri(mid, C, B, PAINT); g.tri(A, D, mid, PAINT); g.tri(mid, D, C, PAINT);
  }
  g.cyl(top[0], top[1] - 0.6, top[2], 0.4, 0.6, 5, col('#6a7a2a'));
  return g.build();
}
export function banana() {
  const g = new GB(), H = 3.2;
  g.cyl(0, 0, 0, 0.16, H, 6, col('#7c8a4a'), { caps: false, r2: 0.12 });
  for (let k = 0; k < 7; k++) {
    const a = k * 2.4, dx = Math.cos(a), dz = Math.sin(a), L = 2.4;
    const base = [0, H - 0.2, 0], tip = [dx * L, H + 0.4 - (k % 2) * 0.8, dz * L];
    const px = -dz * 0.45, pz = dx * 0.45;
    const m1 = [dx * L * 0.5 + px, H + 0.5, dz * L * 0.5 + pz], m2 = [dx * L * 0.5 - px, H + 0.5, dz * L * 0.5 - pz];
    g.tri(base, m1, tip, PAINT); g.tri(base, tip, m2, PAINT); g.tri(base, tip, m1, PAINT); g.tri(base, m2, tip, PAINT);
  }
  return g.build();
}
// Concrete electricity pole with cross arm (power lines strung between them separately)
export function pole() {
  const g = new GB(), c = col('#a9a59c');
  g.cyl(0, 0, 0, 0.16, 9.5, 6, c, { r2: 0.1 });
  g.box(0, 8.9, 0, 0.12, 0.12, 2.0, col('#6f6f6f'));
  g.box(0, 7.4, 0, 0.1, 0.1, 1.2, col('#6f6f6f'));
  g.cyl(0.2, 7.0, 0, 0.18, 0.5, 6, col('#7d8a86')); // transformer-ish box
  return g.build();
}
// Catenary mast on the outer side of a track: model origin at mast foot, arm points toward -x (over track)
export function catenaryMast(reach = 3.4) {
  const g = new GB(), steel = col('#8e9396'), conc = col('#9d9a92');
  g.box(0, 0.3, 0, 0.7, 0.6, 0.7, conc);
  g.box(0, 3.9, 0, 0.32, 7.2, 0.26, steel); // H-beam
  g.box(0, 3.9, 0, 0.12, 7.2, 0.4, steel);
  // cantilever: diagonal tube + horizontal stay
  const top = 6.9, low = 5.9;
  g.box(-reach / 2, top, 0, reach + 0.3, 0.08, 0.08, steel);
  const L = Math.hypot(reach, top - low);
  const m = new THREE.Matrix4().makeRotationZ(Math.atan2(top - low, reach));
  const arm = new GB().box(0, 0, 0, L, 0.09, 0.09, steel);
  g.append(arm, new THREE.Matrix4().makeTranslation(-reach / 2, (top + low) / 2, 0).multiply(m.invert()));
  g.box(-reach, 5.95, 0, 0.9, 0.05, 0.05, steel); // registration arm
  // insulators
  g.cyl(-0.35, top, 0, 0.07, 0.35, 5, col('#6b4a2a'), { axis: 'x' });
  return g.build();
}
// Portal (gantry) across both tracks for stations / big spans: origin centre, span along x
export function catenaryPortal(span = 14) {
  const g = new GB(), steel = col('#8e9396');
  for (const x of [-span / 2, span / 2]) { g.box(x, 3.8, 0, 0.35, 7.6, 0.35, steel); g.box(x, 0.3, 0, 0.8, 0.6, 0.8, col('#9d9a92')); }
  g.box(0, 7.4, 0, span + 0.4, 0.4, 0.35, steel);
  g.box(0, 6.95, 0, span, 0.06, 0.06, steel);
  return g.build();
}
// BRT halte (raised shelter, door on +z side facing the road). length along x.
export function brtHalte(len = 12, colorRoof = '#1f9d55', platformH = 1.05) {
  const g = new GB(), roof = col(colorRoof), steel = col('#c9ccce'), glass = col('#8fb3c4'), floor = col('#b8b2a5');
  g.box(0, platformH / 2, 0, len, platformH, 3.0, floor);
  g.box(0, platformH + 0.02, 1.35, len, 0.04, 0.3, col('#e8c22a'));
  // ramp on one end
  const ramp = new GB().box(0, 0, 0, 6, 0.12, 1.6, floor);
  g.append(ramp, new THREE.Matrix4().makeTranslation(-len / 2 - 2.9, platformH / 2, -0.4).multiply(new THREE.Matrix4().makeRotationZ(Math.atan2(platformH, 6))));
  for (const x of [-len / 2 + 0.3, -len / 6, len / 6, len / 2 - 0.3]) for (const z of [-1.4, 1.4]) g.box(x, platformH + 1.3, z, 0.1, 2.6, 0.1, steel);
  g.box(0, platformH + 2.65, 0, len + 0.8, 0.18, 3.6, roof);
  g.box(0, platformH + 2.8, 0, len + 0.4, 0.15, 3.2, col('#f0f0f0'));
  g.box(0, platformH + 1.2, -1.45, len - 0.4, 2.2, 0.05, glass);
  // door gap marker on road side: two short glass panels with gap in the middle
  g.box(-len / 4 - 1.2, platformH + 1.2, 1.45, len / 2 - 2.4, 2.2, 0.05, glass);
  g.box(len / 4 + 1.2, platformH + 1.2, 1.45, len / 2 - 2.4, 2.2, 0.05, glass);
  return g.build();
}
// Kerbside bus stop sign (TPB/feeder stop)
export function busStopPole() {
  const g = new GB();
  g.cyl(0, 0, 0, 0.05, 2.6, 6, col('#9a9ea0'));
  g.box(0, 2.4, 0, 0.05, 0.6, 0.6, col('#1f9d55'));
  g.box(0, 2.4, 0.03, 0.02, 0.45, 0.45, col('#ffffff'));
  return g.build();
}
export function bench() {
  const g = new GB(), s = col('#5b6b75');
  g.box(0, 0.45, 0, 2.0, 0.06, 0.45, s); g.box(0, 0.75, -0.2, 2.0, 0.4, 0.05, s);
  for (const x of [-0.85, 0.85]) g.box(x, 0.22, 0, 0.06, 0.45, 0.4, col('#333'));
  return g.build();
}
export function fenceSeg(len = 10, h = 2.0, c = '#a7a39a') { // concrete wall segment (railway boundary)
  const g = new GB(), cc = col(c);
  g.box(0, h / 2, 0, len, h, 0.18, cc);
  for (let k = 0; k <= len / 2.5; k++) g.box(-len / 2 + k * 2.5, h / 2 + 0.05, 0, 0.3, h + 0.1, 0.3, col('#8d897f'));
  return g.build();
}
export function kmPost() {
  const g = new GB();
  g.box(0, 0.5, 0, 0.18, 1.0, 0.18, col('#f2f2f2'));
  g.box(0, 0.85, 0, 0.19, 0.12, 0.19, col('#222'));
  return g.build();
}
// generic billboard (paint = board face)
export function billboard() {
  const g = new GB(), s = col('#666a6e');
  g.box(0, 5, 0, 0.4, 10, 0.4, s);
  g.box(0, 10.5, 0, 8, 4, 0.3, s);
  g.box(0, 10.5, 0.17, 7.6, 3.6, 0.04, PAINT);
  return g.build();
}
export { FACADE };
