// Geometry builder for procedural low-poly models (vertex colours, optional UVs).
// Model convention: +z forward, +x left, +y up.
import * as THREE from 'three';

const _c = new THREE.Color();
export function col(hex) { _c.set(hex); return [_c.r, _c.g, _c.b]; } // linear working-space colour

export class GB {
  constructor() { this.p = []; this.n = []; this.c = []; this.uv = []; }
  tri(a, b, c, color = [1, 1, 1], ua, ub, uc) {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
    const vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const L = Math.hypot(nx, ny, nz) || 1; nx /= L; ny /= L; nz /= L;
    this.p.push(...a, ...b, ...c);
    this.n.push(nx, ny, nz, nx, ny, nz, nx, ny, nz);
    this.c.push(...color, ...color, ...color);
    if (ua) this.uv.push(...ua, ...ub, ...uc); else this.uv.push(0, 0, 0, 0, 0, 0);
    return this;
  }
  // quad a,b,c,d counter-clockwise seen from the front
  quad(a, b, c, d, color = [1, 1, 1], uv) {
    if (uv) { this.tri(a, b, c, color, uv[0], uv[1], uv[2]); this.tri(a, c, d, color, uv[0], uv[2], uv[3]); }
    else { this.tri(a, b, c, color); this.tri(a, c, d, color); }
    return this;
  }
  // axis-aligned box (optionally rotated about y around its centre). faces: colours or uv per face
  box(cx, cy, cz, sx, sy, sz, color, o = {}) {
    const hx = sx / 2, hy = sy / 2, hz = sz / 2, ry = o.rotY || 0;
    const cs = Math.cos(ry), sn = Math.sin(ry);
    const P = (x, y, z) => [cx + x * cs + z * sn, cy + y, cz - x * sn + z * cs];
    const v = [P(-hx, -hy, -hz), P(hx, -hy, -hz), P(hx, hy, -hz), P(-hx, hy, -hz), P(-hx, -hy, hz), P(hx, -hy, hz), P(hx, hy, hz), P(-hx, hy, hz)];
    const fc = o.faces || {};
    const C = k => fc[k] || color;
    const U = k => (o.uv ? o.uv(k) : null);
    const q = (a, b, c, d, k) => { if (o.skip && o.skip.includes(k)) return; const u = U(k); this.quad(v[a], v[b], v[c], v[d], C(k), u ? [[u[0], u[1]], [u[2], u[1]], [u[2], u[3]], [u[0], u[3]]] : null); };
    q(4, 5, 6, 7, 'front');  // +z
    q(1, 0, 3, 2, 'back');   // -z
    q(5, 1, 2, 6, 'left');   // +x
    q(0, 4, 7, 3, 'right');  // -x
    q(7, 6, 2, 3, 'top');    // +y
    q(0, 1, 5, 4, 'bottom'); // -y
    return this;
  }
  // cylinder / cone along an axis. axis: 'y' (default), 'x', 'z'
  cyl(cx, cy, cz, r, h, seg, color, o = {}) {
    const r2 = o.r2 ?? r, axis = o.axis || 'y', caps = o.caps ?? true;
    const M = (a, b, t) => axis === 'y' ? [cx + a, cy + t, cz + b] : axis === 'x' ? [cx + t, cy + a, cz + b] : [cx + a, cy + b, cz + t];
    const h0 = axis === 'y' ? 0 : -h / 2, h1 = axis === 'y' ? h : h / 2;
    for (let i = 0; i < seg; i++) {
      const a0 = (i / seg) * Math.PI * 2, a1 = ((i + 1) / seg) * Math.PI * 2;
      const p00 = M(Math.cos(a0) * r, Math.sin(a0) * r, h0), p01 = M(Math.cos(a1) * r, Math.sin(a1) * r, h0);
      const p10 = M(Math.cos(a0) * r2, Math.sin(a0) * r2, h1), p11 = M(Math.cos(a1) * r2, Math.sin(a1) * r2, h1);
      if (axis === 'y') this.quad(p00, p10, p11, p01, color); else this.quad(p00, p01, p11, p10, color);
      if (caps) {
        const c0 = M(0, 0, h0), c1 = M(0, 0, h1), cc = o.capColor || color;
        if (axis === 'y') { this.tri(c0, p00, p01, cc); if (r2 > 0) this.tri(c1, p11, p10, cc); }
        else { this.tri(c0, p01, p00, cc); if (r2 > 0) this.tri(c1, p10, p11, cc); }
      }
    }
    return this;
  }
  // extrude a closed 2D profile (x,y) along z from z0 to z1. Profile CCW seen from +z.
  extrude(prof, z0, z1, color, o = {}) {
    const n = prof.length;
    let perim = 0; const acc = [0];
    for (let i = 0; i < n; i++) { const a = prof[i], b = prof[(i + 1) % n]; perim += Math.hypot(b[0] - a[0], b[1] - a[1]); acc.push(perim); }
    for (let i = 0; i < n; i++) {
      const a = prof[i], b = prof[(i + 1) % n];
      const cc = o.colorFn ? o.colorFn(i, a, b) : color;
      if (!cc) continue;
      let uv = null;
      if (o.uvFn) uv = o.uvFn(i, a, b, acc[i] / perim, acc[i + 1] / perim);
      this.quad([a[0], a[1], z0], [b[0], b[1], z0], [b[0], b[1], z1], [a[0], a[1], z1], cc, uv);
    }
    if (o.caps !== false) {
      // fan caps (profile assumed convex-ish / star-shaped from centroid)
      let mx = 0, my = 0; for (const p of prof) { mx += p[0]; my += p[1]; } mx /= n; my /= n;
      const capC = o.capColor || color;
      for (let i = 0; i < n; i++) {
        const a = prof[i], b = prof[(i + 1) % n];
        if (o.cap1 !== false) this.tri([mx, my, z1], [a[0], a[1], z1], [b[0], b[1], z1], capC);
        if (o.cap0 !== false) this.tri([mx, my, z0], [b[0], b[1], z0], [a[0], a[1], z0], capC);
      }
    }
    return this;
  }
  // gable roof: ridge along x (w), slopes toward ±z; base at y, height h, overhang ov
  gable(cx, y, cz, w, d, h, ov, roofCol, wallCol, rotY = 0) {
    const cs = Math.cos(rotY), sn = Math.sin(rotY);
    const P = (x, yy, z) => [cx + x * cs + z * sn, yy, cz - x * sn + z * cs];
    const hw = w / 2 + ov, hd = d / 2 + ov, yb = y - ov * h / (d / 2);
    const A = P(-hw, yb, hd), B = P(hw, yb, hd), C = P(hw, y + h, 0), D = P(-hw, y + h, 0);
    const E = P(-hw, yb, -hd), F = P(hw, yb, -hd);
    this.quad(A, B, C, D, roofCol); this.quad(F, E, D, C, roofCol);
    // gable ends (walls)
    this.tri(P(-w / 2, y, d / 2), P(-w / 2, y + h, 0), P(-w / 2, y, -d / 2), wallCol);
    this.tri(P(w / 2, y, -d / 2), P(w / 2, y + h, 0), P(w / 2, y, d / 2), wallCol);
    return this;
  }
  // hip (limasan) roof over w x d footprint, ridge length w-d (if w>d)
  hip(cx, y, cz, w, d, h, ov, roofCol, rotY = 0, ridgeFrac = 1) {
    const cs = Math.cos(rotY), sn = Math.sin(rotY);
    const P = (x, yy, z) => [cx + x * cs + z * sn, yy, cz - x * sn + z * cs];
    const hw = w / 2 + ov, hd = d / 2 + ov, yb = y - ov * 0.5;
    const rl = Math.max(0, (w - d) / 2) * ridgeFrac;
    const R0 = P(-rl, y + h, 0), R1 = P(rl, y + h, 0);
    const a = P(-hw, yb, hd), b = P(hw, yb, hd), c = P(hw, yb, -hd), e = P(-hw, yb, -hd);
    this.quad(a, b, R1, R0, roofCol); this.quad(c, e, R0, R1, roofCol);
    this.tri(b, c, R1, roofCol); this.tri(e, a, R0, roofCol);
    return this;
  }
  // stacked pyramid roof (tajug / masjid) – n tiers
  tajug(cx, y, cz, w, h, tiers, roofCol, wallCol) {
    let yy = y, ww = w;
    for (let t = 0; t < tiers; t++) {
      const th = h / tiers;
      this.pyr(cx, yy, cz, ww * 1.15, ww * 0.55, th * 0.75, roofCol);
      yy += th * 0.75;
      if (t < tiers - 1) { this.box(cx, yy + th * 0.12, cz, ww * 0.55, th * 0.25, ww * 0.55, wallCol); yy += th * 0.25; }
      ww *= 0.55;
    }
    this.cyl(cx, yy, cz, 0.12, 1.2, 4, [0.55, 0.45, 0.2], { r2: 0.02 });
    return this;
  }
  pyr(cx, y, cz, wb, wt, h, color) { // truncated pyramid (square)
    const b = wb / 2, t = wt / 2;
    const B = [[cx - b, y, cz + b], [cx + b, y, cz + b], [cx + b, y, cz - b], [cx - b, y, cz - b]];
    const T = [[cx - t, y + h, cz + t], [cx + t, y + h, cz + t], [cx + t, y + h, cz - t], [cx - t, y + h, cz - t]];
    for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; this.quad(B[i], B[j], T[j], T[i], color); }
    if (t > 0) this.quad(T[0], T[1], T[2], T[3], color);
    return this;
  }
  append(g, m) { // append another GB with optional matrix (THREE.Matrix4)
    const p = g.p, n = g.n;
    if (!m) { this.p.push(...p); this.n.push(...n); }
    else {
      const v = new THREE.Vector3(), nm = new THREE.Matrix3().getNormalMatrix(m);
      for (let i = 0; i < p.length; i += 3) {
        v.set(p[i], p[i + 1], p[i + 2]).applyMatrix4(m); this.p.push(v.x, v.y, v.z);
        v.set(n[i], n[i + 1], n[i + 2]).applyMatrix3(nm).normalize(); this.n.push(v.x, v.y, v.z);
      }
    }
    this.c.push(...g.c); this.uv.push(...g.uv);
    return this;
  }
  translate(x, y, z) { for (let i = 0; i < this.p.length; i += 3) { this.p[i] += x; this.p[i + 1] += y; this.p[i + 2] += z; } return this; }
  get count() { return this.p.length / 3; }
  build(withUV = false) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    if (withUV) g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.computeBoundingSphere(); g.computeBoundingBox();
    return g;
  }
}

// Sweep a 2D cross-section (x across, y up) along a Path between s0..s1 (chunk-local origin ox,oz).
// cross: [[d, y, colour, v]] points left->right ordered; builds strips between consecutive points.
export function sweep(path, s0, s1, step, cross, ox, oz, uvScale = 1, yfn = null) {
  const pos = [], nor = [], colr = [], uv = [], idx = [];
  const rows = Math.max(1, Math.ceil((s1 - s0) / step));
  const m = cross.length;
  const p = {};
  for (let r = 0; r <= rows; r++) {
    const s = s0 + (s1 - s0) * r / rows;
    path.at(s, p);
    const by = yfn ? yfn(s) : p.y;
    for (let k = 0; k < m; k++) {
      const [d, y, c, v] = cross[k];
      pos.push(p.x + p.lx * d - ox, by + y, p.z + p.lz * d - oz);
      nor.push(0, 1, 0);
      colr.push(c[0], c[1], c[2]);
      uv.push(v ?? 0, s * uvScale);
    }
  }
  for (let r = 0; r < rows; r++) for (let k = 0; k < m - 1; k++) {
    if (cross[k][4] === 'gap') continue;
    const a = r * m + k, b = a + 1, c = a + m, d = c + 1;
    // left side has larger d (left). Facing up: order so normal points +y
    idx.push(a, b, c, b, d, c);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(colr, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  g.computeBoundingSphere();
  return g;
}
