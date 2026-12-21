// Route centre-line: a polyline with rounded corners (straights + circular arcs),
// resampled at a fixed step. Gives position/heading at arc length s and projects
// world points back to (s, d) where d > 0 is to the LEFT of the direction of travel.
import { clamp, lerp } from './util.js';

export class Path {
  constructor(ctrl, step = 2) {
    // ctrl: [{x, z, r}] r = corner radius at that vertex (m)
    const dense = [];
    const pts = ctrl.map(p => ({ x: p.x, z: p.z, r: p.r ?? 300 }));
    dense.push([pts[0].x, pts[0].z]);
    let cur = { x: pts[0].x, z: pts[0].z };
    const lineTo = (x, z) => {
      const dx = x - cur.x, dz = z - cur.z, L = Math.hypot(dx, dz);
      const n = Math.max(1, Math.ceil(L / 4));
      for (let i = 1; i <= n; i++) dense.push([cur.x + dx * i / n, cur.z + dz * i / n]);
      cur = { x, z };
    };
    for (let i = 1; i < pts.length - 1; i++) {
      const a = pts[i - 1], b = pts[i], c = pts[i + 1];
      let ix = b.x - a.x, iz = b.z - a.z; const li = Math.hypot(ix, iz); ix /= li; iz /= li;
      let ox = c.x - b.x, oz = c.z - b.z; const lo = Math.hypot(ox, oz); ox /= lo; oz /= lo;
      const cross = ix * oz - iz * ox, dot = clamp(ix * ox + iz * oz, -1, 1);
      const phi = Math.acos(dot);
      if (phi < 1e-3) { lineTo(b.x, b.z); continue; }
      let T = b.r * Math.tan(phi / 2);
      const Tmax = 0.48 * Math.min(li, lo);
      if (T > Tmax) T = Tmax;
      const r = T / Math.tan(phi / 2);
      const ax = b.x - ix * T, az = b.z - iz * T;
      lineTo(ax, az);
      // normal toward turn centre
      const sgn = cross > 0 ? 1 : -1; // cross>0 : turning toward +x rotated... handled generically
      const nx = -iz * sgn, nz = ix * sgn;
      const cx = ax + nx * r, cz = az + nz * r;
      const a0 = Math.atan2(az - cz, ax - cx);
      const sweep = phi * sgn;
      const n = Math.max(2, Math.ceil(r * phi / 1.0));
      for (let k = 1; k <= n; k++) {
        const ang = a0 + sweep * k / n;
        dense.push([cx + Math.cos(ang) * r, cz + Math.sin(ang) * r]);
      }
      cur = { x: dense[dense.length - 1][0], z: dense[dense.length - 1][1] };
    }
    const last = pts[pts.length - 1];
    lineTo(last.x, last.z);
    // cumulative length of dense polyline
    const m = dense.length, cl = new Float64Array(m);
    for (let i = 1; i < m; i++) cl[i] = cl[i - 1] + Math.hypot(dense[i][0] - dense[i - 1][0], dense[i][1] - dense[i - 1][1]);
    this.length = cl[m - 1];
    this.step = step;
    const n = Math.floor(this.length / step) + 1;
    this.n = n;
    this.px = new Float64Array(n); this.pz = new Float64Array(n);
    this.tx = new Float32Array(n); this.tz = new Float32Array(n);
    this.k = new Float32Array(n); // curvature (1/m), signed (+ = turning left)
    let j = 0;
    for (let i = 0; i < n; i++) {
      const s = Math.min(i * step, this.length);
      while (j < m - 2 && cl[j + 1] < s) j++;
      const t = (s - cl[j]) / Math.max(1e-9, cl[j + 1] - cl[j]);
      this.px[i] = lerp(dense[j][0], dense[j + 1][0], t);
      this.pz[i] = lerp(dense[j][1], dense[j + 1][1], t);
    }
    for (let i = 0; i < n; i++) {
      const a = Math.max(0, i - 1), b = Math.min(n - 1, i + 1);
      let dx = this.px[b] - this.px[a], dz = this.pz[b] - this.pz[a];
      const L = Math.hypot(dx, dz) || 1; this.tx[i] = dx / L; this.tz[i] = dz / L;
    }
    for (let i = 0; i < n; i++) {
      const a = Math.max(0, i - 3), b = Math.min(n - 1, i + 3);
      const h1 = Math.atan2(this.tz[a], this.tx[a]), h2 = Math.atan2(this.tz[b], this.tx[b]);
      let dh = h2 - h1; while (dh > Math.PI) dh -= 2 * Math.PI; while (dh < -Math.PI) dh += 2 * Math.PI;
      // left of travel is (tz, -tx); turning left decreases atan2(tz,tx) in this x/z frame
      this.k[i] = -dh / Math.max(1e-6, (b - a) * step);
    }
    // spatial hash for global projection
    this.cell = 100;
    this.grid = new Map();
    for (let i = 0; i < n; i += 2) {
      const key = Math.floor(this.px[i] / this.cell) + ',' + Math.floor(this.pz[i] / this.cell);
      let arr = this.grid.get(key); if (!arr) this.grid.set(key, arr = []); arr.push(i);
    }
    this.elevKeys = null;
  }
  setElevation(keys) { this.elevKeys = keys && keys.length ? keys : null; }
  y(s) {
    const k = this.elevKeys; if (!k) return 0;
    if (s <= k[0][0]) return k[0][1];
    if (s >= k[k.length - 1][0]) return k[k.length - 1][1];
    let i = 0; while (i < k.length - 2 && k[i + 1][0] < s) i++;
    const t = (s - k[i][0]) / (k[i + 1][0] - k[i][0]);
    const e = t * t * (3 - 2 * t) * 0.35 + t * 0.65; // softened ramps
    return lerp(k[i][1], k[i + 1][1], e);
  }
  grade(s) { return (this.y(s + 5) - this.y(s - 5)) / 10; }
  // fill out = {x,z,tx,tz,lx,lz,y}
  at(s, out = {}) {
    s = clamp(s, 0, this.length);
    const f = s / this.step; let i = Math.floor(f); if (i >= this.n - 1) i = this.n - 2; const t = f - i;
    out.x = lerp(this.px[i], this.px[i + 1], t);
    out.z = lerp(this.pz[i], this.pz[i + 1], t);
    let tx = lerp(this.tx[i], this.tx[i + 1], t), tz = lerp(this.tz[i], this.tz[i + 1], t);
    const L = Math.hypot(tx, tz) || 1; tx /= L; tz /= L;
    out.tx = tx; out.tz = tz; out.lx = tz; out.lz = -tx;
    out.y = this.y(s);
    return out;
  }
  // world position at (s, d) with optional height above route grade
  pos(s, d, out = {}) {
    this.at(s, out);
    out.x += out.lx * d; out.z += out.lz * d;
    return out;
  }
  heading(s) { const o = this.at(s); return Math.atan2(o.tx, o.tz); } // rotation.y so that +z model axis faces travel
  curvature(s) { const i = clamp(Math.round(s / this.step), 0, this.n - 1); return this.k[i]; }
  // nearest point: returns {s, d, dist}
  project(x, z, hint = -1, win = 400) {
    let best = -1, bd = Infinity;
    if (hint >= 0) {
      const c = clamp(Math.round(hint / this.step), 0, this.n - 1);
      const w = Math.ceil(win / this.step);
      const a = Math.max(0, c - w), b = Math.min(this.n - 1, c + w);
      for (let i = a; i <= b; i += 2) { const dx = this.px[i] - x, dz = this.pz[i] - z, dd = dx * dx + dz * dz; if (dd < bd) { bd = dd; best = i; } }
    } else {
      const cx = Math.floor(x / this.cell), cz = Math.floor(z / this.cell);
      for (let r = 0; r < 40 && best < 0; r++) {
        for (let ix = cx - r; ix <= cx + r; ix++) for (let iz = cz - r; iz <= cz + r; iz++) {
          if (Math.max(Math.abs(ix - cx), Math.abs(iz - cz)) !== r) continue;
          const arr = this.grid.get(ix + ',' + iz); if (!arr) continue;
          for (const i of arr) { const dx = this.px[i] - x, dz = this.pz[i] - z, dd = dx * dx + dz * dz; if (dd < bd) { bd = dd; best = i; } }
        }
        if (best >= 0) { // one more ring for safety
          const rr = r + 1;
          for (let ix = cx - rr; ix <= cx + rr; ix++) for (let iz = cz - rr; iz <= cz + rr; iz++) {
            if (Math.max(Math.abs(ix - cx), Math.abs(iz - cz)) !== rr) continue;
            const arr = this.grid.get(ix + ',' + iz); if (!arr) continue;
            for (const i of arr) { const dx = this.px[i] - x, dz = this.pz[i] - z, dd = dx * dx + dz * dz; if (dd < bd) { bd = dd; best = i; } }
          }
        }
      }
      if (best < 0) best = 0;
    }
    // refine on neighbouring samples
    let i0 = clamp(best - 2, 0, this.n - 2), i1 = clamp(best + 2, 1, this.n - 1);
    let bs = best * this.step, bdist = Infinity, bdd = 0;
    for (let i = i0; i < i1; i++) {
      const ax = this.px[i], az = this.pz[i], ex = this.px[i + 1] - ax, ez = this.pz[i + 1] - az;
      const L2 = ex * ex + ez * ez || 1;
      const t = clamp(((x - ax) * ex + (z - az) * ez) / L2, 0, 1);
      const qx = ax + ex * t, qz = az + ez * t, dist = Math.hypot(x - qx, z - qz);
      if (dist < bdist) {
        bdist = dist; bs = (i + t) * this.step;
        const lx = this.tz[i], lz = -this.tx[i];
        bdd = (x - qx) * lx + (z - qz) * lz;
      }
    }
    return { s: bs, d: bdd, dist: bdist };
  }
}
