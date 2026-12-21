// Procedural city buses with operator liveries (colour schemes + lettering, no logos),
// LED destination signs, opening doors, steerable wheels, mirrors and a driver's cockpit.
// Model frame: +z forward, +x left, y up (ground = 0). Right-hand drive (driver at -x).
import * as THREE from 'three';
import { GB, col } from './geo.js';
import { makeCanvas, toTex } from './tex.js';

function kawung(g, x0, y0, w, h, c) { // simplified kawung batik motif
  g.save(); g.beginPath(); g.rect(x0, y0, w, h); g.clip(); g.fillStyle = c; g.globalAlpha = 0.55;
  const s = 18;
  for (let x = x0; x < x0 + w + s; x += s) for (let y = y0; y < y0 + h + s; y += s) {
    for (const [dx, dy, r] of [[0, -5, 0.6], [5, 0, 0], [0, 5, 0.6], [-5, 0, 0]]) { g.beginPath(); g.ellipse(x + dx, y + dy, 5, 3, r === 0 ? 0 : Math.PI / 2, 0, 7); g.fill(); }
  }
  g.restore(); g.globalAlpha = 1;
}
export function busSideTexture(m, side, o = {}) { // side: 'L' (door side) or 'R'
  const L = m.len, H = m.h, W = 1024, Ht = 256, c = makeCanvas(W, Ht), g = c.getContext('2d'), lv = m.livery;
  const y0 = 0.35;
  const X = z => side === 'L' ? (L / 2 - z) / L * W : (z + L / 2) / L * W; // front at left of the canvas on L side
  const Y = y => (H - y) / (H - y0) * Ht;
  const floor = m.highDeck ? 1.0 : 0.38;
  g.fillStyle = lv.base; g.fillRect(0, 0, W, Ht);
  // roof band
  g.fillStyle = lv.roof; g.fillRect(0, 0, W, Y(H - 0.25));
  // swoosh band
  g.fillStyle = lv.band; g.beginPath();
  g.moveTo(0, Y(1.35)); g.bezierCurveTo(W * 0.3, Y(1.25), W * 0.55, Y(0.85), W, Y(1.05)); g.lineTo(W, Y(0.75)); g.bezierCurveTo(W * 0.6, Y(0.55), W * 0.3, Y(0.95), 0, Y(1.0)); g.fill();
  if (lv.batik) kawung(g, 0, Y(1.0), W, Y(0.4) - Y(1.0), lv.accent);
  g.fillStyle = lv.skirt; g.fillRect(0, Y(0.62), W, Ht - Y(0.62));
  g.fillStyle = lv.accent; g.fillRect(0, Y(0.66), W, 5);
  // windows band
  const wy0 = floor + 0.85, wy1 = H - 0.35;
  const gr = g.createLinearGradient(0, Y(wy1), 0, Y(wy0)); gr.addColorStop(0, '#24323b'); gr.addColorStop(0.6, '#141c22'); gr.addColorStop(1, '#2e3d47');
  g.fillStyle = gr; g.fillRect(X(L / 2 - 0.3), Y(wy1), X(-L / 2 + 0.4) - X(L / 2 - 0.3), Y(wy0) - Y(wy1));
  // pillars
  g.fillStyle = lv.base;
  const nWin = Math.round(L / 1.25);
  for (let k = 1; k < nWin; k++) { const z = L / 2 - 0.3 - k * (L - 0.7) / nWin; g.fillRect(X(z) - 4, Y(wy1), 8, Y(wy0) - Y(wy1)); }
  g.fillStyle = 'rgba(255,255,255,0.08)'; for (let k = 0; k < nWin; k++) { const z = L / 2 - 0.3 - k * (L - 0.7) / nWin; g.beginPath(); g.moveTo(X(z) + (side === 'L' ? 10 : -10), Y(wy1)); g.lineTo(X(z) + (side === 'L' ? 34 : -34), Y(wy1)); g.lineTo(X(z) + (side === 'L' ? 14 : -14), Y(wy0)); g.lineTo(X(z), Y(wy0)); g.fill(); }
  // doors (left side only) -> dark openings; the leaves are separate meshes
  if (o.noDoors) return toTex(c);
  if (side === 'L') for (const d of m.doors) { g.fillStyle = '#0f1114'; g.fillRect(X(d.z + d.w / 2), Y(H - 0.32), X(d.z - d.w / 2) - X(d.z + d.w / 2), Y(floor - 0.62 + (m.highDeck ? 0.6 : 0)) - Y(H - 0.32)); }
  else { const z = L / 2 - 0.9; g.strokeStyle = 'rgba(0,0,0,0.5)'; g.lineWidth = 3; g.strokeRect(X(z + 0.4), Y(2.2), X(z - 0.4) - X(z + 0.4), Y(floor - 0.2) - Y(2.2)); }
  // lettering
  g.fillStyle = lv.textCol; g.font = `bold ${Math.round(Ht * 0.17)}px "Barlow Condensed", Arial, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
  let tz = -L * 0.12;
  { const edges = [L / 2 - 1.6, ...m.doors.flatMap(d => [d.z + d.w / 2 + 0.2, d.z - d.w / 2 - 0.2]), -L / 2 + 0.6].sort((a, b) => b - a); let best = 0; for (let i = 0; i < edges.length - 1; i += 2) { const span = edges[i] - edges[i + 1]; if (span > best) { best = span; tz = (edges[i] + edges[i + 1]) / 2; } } if (side === 'R') tz = -L * 0.08; }
  g.fillText(lv.text, X(tz), Y(floor + 0.35), W * 0.55);
  g.font = `bold ${Math.round(Ht * 0.1)}px Arial`; g.fillStyle = lv.textCol;
  g.fillText(m.id === 'tj_ev' || m.engine === 'electric' ? 'BUS LISTRIK' : m.op === 'Trans Jogja' ? 'Teman bus rakyat' : '', X(tz), Y(floor + 0.1), W * 0.5);
  // wheel arches
  g.fillStyle = '#111'; for (const z of [m.zF, m.zR]) { g.beginPath(); g.arc(X(z), Ht, (0.62 / (H - y0)) * Ht, Math.PI, 0); g.fill(); }
  return toTex(c);
}
function frontTexture(m) {
  const c = makeCanvas(512, 512), g = c.getContext('2d'), lv = m.livery;
  g.fillStyle = lv.base; g.fillRect(0, 0, 512, 512);
  g.fillStyle = lv.roof; g.fillRect(0, 0, 512, 40);
  g.fillStyle = lv.band; g.fillRect(0, 380, 512, 40);
  g.fillStyle = lv.skirt; g.fillRect(0, 440, 512, 72);
  g.fillStyle = lv.textCol; g.font = 'bold 34px "Barlow Condensed", Arial'; g.textAlign = 'center'; g.fillText(lv.text, 256, 405, 480);
  // headlights
  for (const x of [70, 442]) { g.fillStyle = '#f5f2e8'; g.beginPath(); g.ellipse(x, 465, 44, 18, 0, 0, 7); g.fill(); g.fillStyle = '#ffb000'; g.fillRect(x - 44, 486, 30, 10); }
  g.fillStyle = '#1b1b1b'; g.fillRect(150, 470, 212, 30);
  return toTex(c, { clampS: true, clampT: true });
}
export function destTexture(code, text, color = '#ffb000') {
  const c = makeCanvas(512, 64), g = c.getContext('2d');
  g.fillStyle = '#060606'; g.fillRect(0, 0, 512, 64);
  // LED dot grid look
  g.fillStyle = color; g.font = 'bold 40px "Courier New", monospace'; g.textBaseline = 'middle';
  g.textAlign = 'left'; g.fillText(code, 10, 34);
  g.textAlign = 'center'; g.fillText(text.toUpperCase(), 300, 34, 400);
  g.fillStyle = 'rgba(0,0,0,0.45)'; for (let x = 0; x < 512; x += 4) g.fillRect(x, 0, 1, 64); for (let y = 0; y < 64; y += 4) g.fillRect(0, y, 512, 1);
  return toTex(c, { clampS: true, clampT: true });
}

export function buildBus(m, o = {}) {
  const L = m.len, w = m.w, H = m.h, hw = w / 2;
  m.zF = L / 2 - 2.05; m.zR = m.zF - m.wb;
  const group = new THREE.Group();
  const body = new GB(), glass = new GB(), dark = new GB();
  const y0 = 0.35, ch = 0.22; // chamfer
  const zf = L / 2, zr = -L / 2;
  const roofC = col(m.livery.roof), base = col(m.livery.base), skirt = col(m.livery.skirt);
  // roof & chamfers
  body.quad([hw - ch, H, zr], [-hw + ch, H, zr], [-hw + ch, H, zf - 0.15], [hw - ch, H, zf - 0.15], roofC);
  body.quad([hw, H - ch, zr], [hw - ch, H, zr], [hw - ch, H, zf - 0.15], [hw, H - ch, zf - 0.2], roofC);
  body.quad([-hw + ch, H, zr], [-hw, H - ch, zr], [-hw, H - ch, zf - 0.2], [-hw + ch, H, zf - 0.15], roofC);
  // underside
  body.quad([-hw, y0, zr], [hw, y0, zr], [hw, y0, zf], [-hw, y0, zf], col('#222'));
  // textured sides
  const P = [], N = [], U = [];
  const sideQuad = (x, sgn) => {
    const pts = sgn > 0 ? [[x, y0, zf - 0.05], [x, y0, zr], [x, H - ch, zr], [x, H - ch, zf - 0.2]] : [[x, y0, zr], [x, y0, zf - 0.05], [x, H - ch, zf - 0.2], [x, H - ch, zr]];
    const v1 = (H - ch - y0) / (H - y0);
    const uv = sgn > 0 ? [[0, 0], [1, 0], [1, v1], [0, v1]] : [[0, 0], [1, 0], [1, v1], [0, v1]];
    for (const k of [0, 1, 2, 0, 2, 3]) { P.push(...pts[k]); N.push(sgn, 0, 0); U.push(...uv[k]); }
  };
  sideQuad(hw, 1);
  const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); sg.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); sg.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
  const P2 = [], N2 = [], U2 = []; P.length = 0; N.length = 0; U.length = 0; sideQuad(-hw, -1);
  const sg2 = new THREE.BufferGeometry(); sg2.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); sg2.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); sg2.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
  const matL = new THREE.MeshStandardMaterial({ map: busSideTexture(m, 'L'), roughness: 0.45, metalness: 0.15 });
  const matR = new THREE.MeshStandardMaterial({ map: busSideTexture(m, 'R'), roughness: 0.45, metalness: 0.15 });
  const sL = new THREE.Mesh(sg, matL), sR = new THREE.Mesh(sg2, matR); sL.castShadow = sR.castShadow = true;
  group.add(sL, sR);
  // front face (slightly raked windscreen)
  const fz = zf, rake = 0.18, wy0 = (m.highDeck ? 1.15 : 0.95), wy1 = H - 0.38;
  const ftex = frontTexture(m);
  const fm = new THREE.MeshStandardMaterial({ map: ftex, roughness: 0.5 });
  const fg = new THREE.BufferGeometry();
  {
    const pts = [[-hw, y0, fz], [hw, y0, fz], [hw, H - ch, fz - 0.2], [-hw, H - ch, fz - 0.2]];
    const uv = [[0, 0], [1, 0], [1, 1], [0, 1]];
    const PP = [], NN = [], UU = [];
    for (const k of [0, 1, 2, 0, 2, 3]) { PP.push(...pts[k]); NN.push(0, 0.1, 1); UU.push(...uv[k]); }
    fg.setAttribute('position', new THREE.Float32BufferAttribute(PP, 3)); fg.setAttribute('normal', new THREE.Float32BufferAttribute(NN, 3)); fg.setAttribute('uv', new THREE.Float32BufferAttribute(UU, 2));
  }
  group.add(new THREE.Mesh(fg, fm));
  const zAt = y => fz - 0.2 * (y - y0) / (H - ch - y0) + 0.012;
  glass.quad([-hw + 0.08, wy0, zAt(wy0)], [hw - 0.08, wy0, zAt(wy0)], [hw - 0.12, wy1, zAt(wy1)], [-hw + 0.12, wy1, zAt(wy1)]);
  dark.quad([-0.04, wy0, zAt(wy0) + 0.004], [0.04, wy0, zAt(wy0) + 0.004], [0.04, wy1, zAt(wy1) + 0.004], [-0.04, wy1, zAt(wy1) + 0.004], col('#111'));
  // destination sign
  const dt = destTexture(o.code || '', o.dest || '');
  const dm = new THREE.MeshBasicMaterial({ map: dt });
  const dsg = new THREE.Mesh(new THREE.PlaneGeometry(w * 0.78, 0.26), dm);
  dsg.position.set(0, H - 0.22, zAt(H - 0.22) + 0.01); dsg.rotation.x = -0.06; group.add(dsg);
  // rear face
  body.quad([hw, y0, zr], [-hw, y0, zr], [-hw, H - ch, zr], [hw, H - ch, zr], base);
  glass.quad([hw - 0.25, H - 1.15, zr - 0.012], [-hw + 0.25, H - 1.15, zr - 0.012], [-hw + 0.25, H - 0.4, zr - 0.012], [hw - 0.25, H - 0.4, zr - 0.012]);
  dark.quad([hw - 0.2, y0, zr - 0.01], [-hw + 0.2, y0, zr - 0.01], [-hw + 0.2, 0.75, zr - 0.01], [hw - 0.2, 0.75, zr - 0.01], skirt);
  // roof AC + equipment (electric: battery pods)
  body.box(0, H + 0.16, -L * 0.1, w * 0.7, 0.32, L * 0.32, col('#d8d8d6'));
  if (m.engine === 'electric') { body.box(0, H + 0.14, L * 0.22, w * 0.75, 0.28, L * 0.2, col('#b8bcbf')); body.box(0, H + 0.14, -L * 0.34, w * 0.75, 0.28, L * 0.18, col('#b8bcbf')); }
  // bumpers
  body.box(0, 0.5, zf + 0.06, w + 0.04, 0.32, 0.14, col('#2a2a2a'));
  body.box(0, 0.5, zr - 0.06, w + 0.04, 0.32, 0.14, col('#2a2a2a'));
  // mirrors (rabbit ears)
  for (const s of [1, -1]) {
    const arm = new GB().box(0, 0, 0, 0.05, 0.05, 0.85, col('#202020'));
    body.append(arm, new THREE.Matrix4().makeTranslation(s * (hw + 0.1), H - 0.55, zf + 0.3).multiply(new THREE.Matrix4().makeRotationX(0.5)));
    body.box(s * (hw + 0.1), H - 0.95, zf + 0.62, 0.32, 0.5, 0.06, col('#1a1a1a'));
  }
  // lights
  const head = new THREE.MeshBasicMaterial({ color: 0xfff3d8 }), tail = new THREE.MeshBasicMaterial({ color: 0x550808 });
  const lights = { head: [], tail: [], brake: tail, indL: [], indR: [] };
  for (const s of [1, -1]) {
    const hl = new THREE.Mesh(new THREE.CircleGeometry(0.13, 12), head); hl.position.set(s * (hw - 0.38), 0.72, zf + 0.014); group.add(hl); lights.head.push(hl);
    const tl = new THREE.Mesh(new THREE.PlaneGeometry(0.16, 0.5), tail); tl.position.set(s * (hw - 0.14), 1.1, zr - 0.02); tl.rotation.y = Math.PI; group.add(tl); lights.tail.push(tl);
    const im = new THREE.MeshBasicMaterial({ color: 0x553300 });
    for (const zz of [zf + 0.015, zr - 0.025]) { const il = new THREE.Mesh(new THREE.PlaneGeometry(0.14, 0.1), im); il.position.set(s * (hw - 0.14), zz > 0 ? 0.92 : 1.42, zz); if (zz < 0) il.rotation.y = Math.PI; group.add(il); (s > 0 ? lights.indL : lights.indR).push(il); }
  }
  // doors (left side): two leaves per door sliding outward-and-along (plug doors)
  const doorMat = new THREE.MeshStandardMaterial({ map: busSideTexture(m, 'L', { noDoors: true }), roughness: 0.45, metalness: 0.15 });
  const doorUV = (geo, zc, yc) => { // map the leaf onto the matching part of the livery so stripes continue across the door
    const P = geo.attributes.position, U = geo.attributes.uv;
    for (let i = 0; i < P.count; i++) { const z = zc + P.getZ(i), y = yc + P.getY(i); U.setXY(i, (L / 2 - z) / L, 1 - (H - y) / (H - 0.35)); }
    U.needsUpdate = true;
  };
  const dglass = new THREE.MeshStandardMaterial({ color: 0x1c262d, roughness: 0.15, metalness: 0.6 });
  const doors = [];
  const floor = m.highDeck ? 1.0 : 0.38;
  for (const d of m.doors) for (const leaf of [-1, 1]) {
    const dg = new THREE.Group();
    const lw = d.w / 2;
    const pnl = new THREE.Mesh(new THREE.BoxGeometry(0.04, H - 0.38 - (floor - 0.3), lw), doorMat); pnl.receiveShadow = true; pnl.castShadow = true;
    doorUV(pnl.geometry, d.z + leaf * lw / 2, (floor - 0.3 + H - 0.38) / 2);
    const win = new THREE.Mesh(new THREE.PlaneGeometry(lw - 0.12, (H - 0.38 - floor) * 0.55), dglass); win.rotation.y = Math.PI / 2; win.position.set(0.025, (H - 0.38 - (floor - 0.3)) * 0.12, 0);
    dg.add(pnl, win);
    const yc = (floor - 0.3 + H - 0.38) / 2;
    dg.position.set(hw + 0.01, yc, d.z + leaf * lw / 2);
    dg.userData = { z0: d.z + leaf * lw / 2, leaf, x0: hw + 0.01 };
    group.add(dg); doors.push(dg);
  }
  // steps / floor visible through open door
  for (const d of m.doors) body.box(hw - 0.35, floor - 0.02, d.z, 0.7, 0.04, d.w, col('#3a3a3a'));
  // wheels
  const wheels = [];
  const wr = L > 11 ? 0.52 : 0.47;
  const wg = new GB(); wg.cyl(0, 0, 0, wr, 0.3, 14, col('#1d1d1d'), { axis: 'x', capColor: col('#2a2a2a') }); wg.cyl(0, 0, 0, wr * 0.55, 0.32, 10, col('#9a9a9a'), { axis: 'x' });
  const wgeo = wg.build();
  const vcm = new THREE.MeshLambertMaterial({ vertexColors: true });
  for (const [z, front] of [[m.zF, true], [m.zR, false]]) for (const s of [1, -1]) {
    const pivot = new THREE.Group(); pivot.position.set(s * (hw - 0.22), wr, z);
    const wh = new THREE.Mesh(wgeo, vcm); pivot.add(wh);
    if (!front) { const w2 = new THREE.Mesh(wgeo, vcm); w2.position.x = -s * 0.32; pivot.add(w2); }
    group.add(pivot); wheels.push({ pivot, wh, front });
  }
  const bm = new THREE.Mesh(body.build(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0.1 })); bm.castShadow = true; group.add(bm);
  group.add(new THREE.Mesh(glass.build(), new THREE.MeshStandardMaterial({ color: 0x131c22, roughness: 0.1, metalness: 0.7, transparent: true, opacity: 0.88 })));
  group.add(new THREE.Mesh(dark.build(), vcm));
  return { group, doors, wheels, lights, dest: { mat: dm }, floor, wr };
}

// cockpit for the player's bus (right-hand drive)
export class BusCockpit {
  constructor(m, bus) {
    const L = m.len, hw = m.w / 2, H = m.h, zf = L / 2;
    const floor = m.highDeck ? 1.0 : 0.38;
    const g = new GB(), dash = col('#2b2f34'), trim = col('#596069'), shell = col('#9a9ea4');
    const zd = zf - 0.55;
    g.box(0, floor + 0.55, zd, m.w - 0.12, 1.0, 0.6, dash);
    g.box(-hw + 0.62, floor + 1.12, zd - 0.05, 0.9, 0.18, 0.5, col('#1f2226')); // instrument binnacle
    g.box(hw - 0.08, floor + 0.45, zf - 1.5, 0.06, 0.9, 2.6, shell); g.box(hw - 0.08, H - 0.25, zf - 1.5, 0.06, 0.3, 2.6, shell);
    g.box(-hw + 0.08, floor + 0.45, zf - 1.5, 0.06, 0.9, 2.6, shell); g.box(-hw + 0.08, H - 0.25, zf - 1.5, 0.06, 0.3, 2.6, shell);
    g.box(0, H - 0.18, zf - 1.5, m.w - 0.1, 0.06, 2.6, shell);
    g.box(0, H - 0.3, zf - 0.32, m.w - 0.1, 0.2, 0.22, col('#2a2e33'));
    for (const s of [1, -1]) g.box(s * (hw - 0.07), (floor + 1.0 + H) / 2, zf - 0.18, 0.1, H - floor - 1.1, 0.12, col('#202326'));
    g.box(-hw + 0.62, floor + 0.45, zf - 1.55, 0.55, 0.12, 0.55, col('#2f3a4a')); // seat
    g.box(-hw + 0.62, floor + 0.85, zf - 1.85, 0.55, 0.75, 0.12, col('#2f3a4a'));
    g.box(0.25, floor + 0.8, zf - 1.4, 0.06, 1.4, 0.06, col('#d8d8d8')); // grab pole
    g.box(-0.2, floor + 0.05, zf - 2.5, m.w - 0.6, 0.04, 4.5, col('#4a4d52'));
    this.mat = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide });
    this.group = new THREE.Group(); this.group.add(new THREE.Mesh(g.build(), this.mat));
    // steering wheel
    const sw = new THREE.Group();
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.025, 6, 24), new THREE.MeshBasicMaterial({ color: 0x1a1a1a }));
    const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.04, 0.03), new THREE.MeshBasicMaterial({ color: 0x222222 }));
    sw.add(ring, spoke);
    sw.position.set(-hw + 0.62, floor + 1.05, zf - 0.95); sw.rotation.x = -0.95;
    this.group.add(sw); this.wheel = sw;
    // gauges
    this.cv = makeCanvas(512, 160); this.tx = toTex(this.cv, { clampS: true, clampT: true });
    const gp = new THREE.Mesh(new THREE.PlaneGeometry(0.7, 0.22), new THREE.MeshBasicMaterial({ map: this.tx, toneMapped: false }));
    gp.position.set(-hw + 0.62, floor + 1.2, zd - 0.28); gp.rotation.set(-0.35, Math.PI, 0); gp.rotation.x = 0; gp.rotation.set(0.6, Math.PI, 0);
    this.group.add(gp);
    bus.group.add(this.group);
    this.eye = new THREE.Vector3(-hw + 0.62, floor + 1.55, zf - 1.5);
    this.t = 0;
  }
  update(dt, st) {
    this.wheel.rotation.z = st.wheel || 0;
    this.t += dt; if (this.t < 0.08) return; this.t = 0;
    const g = this.cv.getContext('2d');
    g.fillStyle = '#05080b'; g.fillRect(0, 0, 512, 160);
    const dial = (cx, val, max, label, red) => {
      g.strokeStyle = '#2b3a45'; g.lineWidth = 10; g.beginPath(); g.arc(cx, 92, 62, Math.PI * 0.8, Math.PI * 2.2); g.stroke();
      g.strokeStyle = red ? '#ff5a3a' : '#5ad1ff'; g.beginPath(); g.arc(cx, 92, 62, Math.PI * 0.8, Math.PI * 0.8 + Math.PI * 1.4 * Math.min(1, val / max)); g.stroke();
      g.fillStyle = '#e8f4ff'; g.font = 'bold 34px Arial'; g.textAlign = 'center'; g.fillText(String(Math.round(val)), cx, 104);
      g.font = '15px Arial'; g.fillStyle = '#8fb6cc'; g.fillText(label, cx, 132);
    };
    dial(110, Math.abs(st.v) * 3.6, 100, 'km/h');
    if (st.electric) dial(400, st.power * 100, 100, 'kW %');
    else dial(400, st.rpm || 0, 2800, 'rpm', (st.rpm || 0) > 2400);
    g.fillStyle = '#ffd24a'; g.font = 'bold 30px Arial'; g.textAlign = 'center'; g.fillText(st.gearStr || 'D', 256, 60);
    if (st.indicator) { const on = Math.floor(performance.now() / 400) % 2; g.fillStyle = on ? '#39ff7a' : '#123'; g.fillText(st.indicator > 0 ? '◀' : '▶', st.indicator > 0 ? 210 : 302, 110); }
    if (st.doorOpen) { g.fillStyle = '#ff5a3a'; g.font = 'bold 16px Arial'; g.fillText('PINTU', 256, 140); }
    this.tx.needsUpdate = true;
  }
  setNight(n) { const k = 0.8 - n * 0.32; this.mat.color.setRGB(k, k, k); }
}
