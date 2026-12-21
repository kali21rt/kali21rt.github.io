// Landmarks placed at fixed positions: Prambanan temple compound, Borobudur, airport runway,
// Tugu Jogja, Tugu Muda, Lawang Sewu (simplified, recognisable silhouettes).
import * as THREE from 'three';
import { GB, col } from './geo.js';

function candi(g, x, z, base, h, stone) {
  // stacked square tiers with a pointed crown (ratna)
  let y = 0, w = base;
  g.box(x, h * 0.06, z, w * 1.35, h * 0.12, w * 1.35, stone); y = h * 0.12;
  g.box(x, y + h * 0.17, z, w, h * 0.34, w, stone);
  // porches on 4 sides
  for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) g.box(x + dx * w * 0.6, y + h * 0.12, z + dz * w * 0.6, dx ? w * 0.25 : w * 0.35, h * 0.24, dz ? w * 0.25 : w * 0.35, stone);
  y += h * 0.34;
  for (let t = 0; t < 5; t++) {
    const ww = w * (0.9 - t * 0.14), th = h * 0.075;
    g.box(x, y + th / 2, z, ww, th, ww, stone);
    // little spires at the corners of each tier
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) g.cyl(x + sx * ww * 0.45, y + th, z + sz * ww * 0.45, ww * 0.06, th * 1.2, 5, stone, { r2: 0.01 });
    y += th;
  }
  g.cyl(x, y, z, w * 0.14, h - y, 8, stone, { r2: w * 0.015 });
}
export function prambanan() {
  const g = new GB(), stone = col('#77736c'), dark = col('#5c5852');
  // central courtyard platform
  g.box(0, 0.6, 0, 110, 1.2, 110, col('#8d897f'));
  candi(g, 0, 0, 34, 47, stone); // Siwa
  candi(g, 0, 32, 22, 33, dark); candi(g, 0, -32, 22, 33, dark); // Brahma, Wisnu (north-south line)
  candi(g, 30, 0, 14, 25, stone); candi(g, 30, 30, 12, 22, stone); candi(g, 30, -30, 12, 22, stone); // vahana temples
  for (const z of [-48, 48]) candi(g, 0, z * 0.0 + z, 8, 16, stone);
  // perimeter wall + perwara shrines (sparse)
  for (let k = -5; k <= 5; k++) for (const s of [-1, 1]) { candi(g, k * 20, s * 95, 5, 10, dark); candi(g, s * 95, k * 20, 5, 10, dark); }
  return g.build();
}
export function borobudur() {
  const g = new GB(), stone = col('#6f6b63');
  let y = 0, w = 123;
  for (let t = 0; t < 6; t++) { const th = 4.2; g.box(0, y + th / 2, 0, w, th, w, stone); y += th; w -= 13; }
  for (let r = 0; r < 3; r++) { const rad = 26 - r * 7, n = [32, 24, 16][r]; g.cyl(0, y, 0, rad + 3, 1.2, 24, stone); y += 1.2;
    for (let k = 0; k < n; k++) { const a = k / n * Math.PI * 2; const x = Math.cos(a) * rad, z = Math.sin(a) * rad; g.cyl(x, y, z, 1.6, 2.2, 8, stone, { r2: 1.2 }); g.cyl(x, y + 2.2, z, 0.5, 1.4, 6, stone, { r2: 0.05 }); }
    y += 1.0; }
  g.cyl(0, y, 0, 5.5, 7, 12, stone, { r2: 3.5 }); g.cyl(0, y + 7, 0, 1.2, 5, 8, stone, { r2: 0.1 });
  return g.build();
}
export function runway() {
  const g = new GB(), asphalt = col('#4e5052'), mark = col('#e8e8e0'), grass = col('#7d915a');
  g.box(0, 0.02, 0, 45, 0.04, 2200, asphalt);
  for (let z = -1050; z < 1050; z += 60) g.box(0, 0.05, z, 0.9, 0.02, 30, mark);
  g.box(-90, 0.02, 0, 25, 0.04, 1600, asphalt); // taxiway
  // terminal & apron
  g.box(-190, 6, 300, 40, 12, 180, col('#d9d9d2')); g.box(-190, 12.5, 300, 46, 1, 186, col('#2a5a8a'));
  g.box(-140, 0.03, 300, 60, 0.04, 220, col('#6a6c6e'));
  // a couple of parked airliners (simple)
  for (const z of [240, 330]) {
    g.cyl(-135, 3.4, z, 2.0, 36, 10, col('#f2f2f2'), { axis: 'z' });
    g.box(-135, 3.0, z, 34, 0.5, 6, col('#d8d8d8'));
    g.box(-135, 6.5, z - 16, 0.4, 6, 4, col('#c8202a'));
  }
  // control tower
  g.cyl(-230, 0, 120, 3, 28, 10, col('#e0e0d8')); g.cyl(-230, 28, 120, 6, 4, 10, col('#3a5060'));
  return g.build();
}
export function tuguJogja() {
  const g = new GB(), white = col('#f4f1e8'), gold = col('#d6a84a'), green = col('#3f7a4a');
  g.cyl(0, 0, 0, 11, 0.5, 24, col('#9a9a94')); g.cyl(0, 0.5, 0, 9, 0.3, 24, green);
  g.box(0, 2.2, 0, 4.2, 4.4, 4.2, white);
  g.box(0, 5.2, 0, 3.3, 1.6, 3.3, white);
  g.cyl(0, 6.0, 0, 1.25, 7.5, 8, white, { r2: 0.75 });
  g.cyl(0, 13.5, 0, 0.9, 1.2, 8, gold, { r2: 0.6 });
  g.cyl(0, 14.7, 0, 0.5, 1.3, 8, gold, { r2: 0.02 });
  return g.build();
}
export function tuguMuda() {
  const g = new GB(), stone = col('#d8d4c8'), dark = col('#6c6860');
  g.cyl(0, 0, 0, 16, 0.6, 32, col('#5d8a4a')); g.cyl(0, 0.6, 0, 6, 0.8, 5, dark);
  g.cyl(0, 1.4, 0, 2.6, 2.5, 5, stone, { r2: 2.2 });
  g.cyl(0, 3.9, 0, 1.4, 12, 5, stone, { r2: 0.8 });
  g.cyl(0, 15.9, 0, 1.1, 2.2, 5, dark, { r2: 0.05 });
  return g.build();
}
export function lawangSewu() {
  const g = new GB(), wall = col('#efe9d8'), roof = col('#8a3a26'), win = col('#4a3a2a');
  g.box(0, 7, 0, 80, 14, 16, wall); g.hip(0, 14, 0, 80, 16, 6, 0.8, roof, 0);
  g.box(-42, 7, 30, 16, 14, 60, wall); g.hip(-42, 14, 30, 60, 16, 6, 0.8, roof, Math.PI / 2);
  for (const x of [-6, 6]) { g.box(x, 11, 9, 6, 22, 6, wall); g.cyl(x, 22, 9, 3.6, 5, 8, roof, { r2: 0.2 }); }
  for (let x = -36; x <= 36; x += 4) { g.box(x, 4.5, 8.05, 2, 5, 0.1, win); g.box(x, 10.5, 8.05, 2, 4, 0.1, win); }
  return g.build();
}
const BUILDERS = { prambanan, borobudur, runway, tuguJogja, tuguMuda, lawangSewu };
const CLEAR = { tuguJogja: 19, tuguMuda: 24, lawangSewu: 45, prambanan: 160, borobudur: 120 };
export function placeLandmarks(scene, route, path) {
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true });
  const out = [];
  for (const lm of route.landmarks || []) {
    const fn = BUILDERS[lm.type === 'prambanan' ? 'prambanan' : lm.type]; if (!fn) continue;
    const m = new THREE.Mesh(fn(), mat);
    const pr = path.project(lm.x, lm.z);
    let x = lm.x, z = lm.z;
    const clear = lm.clear ?? CLEAR[lm.type] ?? 0;
    if (clear && Math.abs(pr.d) < clear) { // push the landmark sideways so it does not stand on the road
      const p = path.at(pr.s), sg = pr.d >= 0 ? 1 : -1, need = clear - Math.abs(pr.d);
      x += p.lx * sg * need; z += p.lz * sg * need;
    }
    m.position.set(x, path.y(pr.s) - 0.3, z);
    if (lm.type === 'runway') m.rotation.y = path.heading(pr.s) + (lm.rot || 0);
    else m.rotation.y = lm.rot || 0;
    m.castShadow = true; m.receiveShadow = true;
    scene.add(m); out.push(m);
  }
  return out;
}
