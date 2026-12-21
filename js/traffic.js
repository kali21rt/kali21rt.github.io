// AI road traffic for bus mode: cars, motorbikes (lots), angkot, trucks and other buses.
// Intelligent-driver car following per lane, traffic lights, lane changes around
// stopped vehicles, cross traffic at junctions, collision tests against the player bus.
import * as THREE from 'three';
import { A, paintMat, glowMaterial, NIGHT } from './assets.js';
import { GB, col } from './geo.js';
import { PAINT } from './models.js';
import { rng, clamp, KMH } from './util.js';
import { LANE } from './road.js';

const CAR_COL = ['#f2f2f2', '#d9d9d9', '#1b1b1b', '#9a9ea3', '#b71c1c', '#1e3f8a', '#5a5f66', '#f2f2f2', '#c8c8c8', '#7a1f1f', '#2f4f4f', '#e8e0cc'];
const JACKET = ['#1b1b1b', '#263a5e', '#7a1f1f', '#2e7d32', '#e0e0e0', '#3e2723', '#455a64', '#c2185b', '#f57f17'];
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3(1, 1, 1), _c = new THREE.Color();

function riderGeo() {
  const g = new GB();
  g.box(0, 1.05, -0.05, 0.42, 0.55, 0.3, PAINT); // torso (jacket)
  g.box(0, 0.75, 0.12, 0.36, 0.18, 0.5, col('#2a2f36')); // thighs
  g.box(0, 1.45, -0.02, 0.26, 0.28, 0.3, col('#1d1f22')); // helmet
  g.box(0, 1.42, 0.13, 0.2, 0.1, 0.02, col('#88aacc'));
  for (const s of [1, -1]) g.box(s * 0.2, 1.05, 0.2, 0.08, 0.08, 0.45, PAINT); // arms
  return g.build();
}
function angkotGeo() {
  const g = new GB(), glass = col('#25313a');
  g.box(0, 0.95, 0, 1.62, 1.35, 3.9, PAINT);
  g.box(0, 1.25, 1.96, 1.5, 0.55, 0.02, glass);
  for (const s of [1, -1]) g.box(s * 0.815, 1.3, -0.3, 0.02, 0.5, 2.6, glass);
  g.box(0, 0.38, 0, 1.66, 0.26, 3.95, col('#2a2a2a'));
  for (const z of [1.3, -1.2]) for (const s of [1, -1]) g.cyl(s * 0.7, 0.3, z, 0.3, 0.2, 10, col('#151515'), { axis: 'x' });
  g.box(0, 1.7, -0.4, 1.3, 0.1, 2.2, col('#3a3a3a'));
  return g.build();
}
function busGeo(len) { // generic AI bus body (paint = livery base)
  const g = new GB(), glass = col('#1c262e');
  g.box(0, 1.85, 0, 2.45, 3.0, len, PAINT);
  for (const s of [1, -1]) g.box(s * 1.235, 2.3, -0.2, 0.02, 1.0, len - 1.2, glass);
  g.box(0, 2.1, len / 2 + 0.01, 2.2, 1.5, 0.02, glass);
  g.box(0, 0.62, 0, 2.47, 0.5, len, col('#2a2a2a'));
  for (const z of [len / 2 - 2, -len / 2 + 2.5]) for (const s of [1, -1]) g.cyl(s * 1.0, 0.48, z, 0.48, 0.3, 12, col('#151515'), { axis: 'x' });
  g.box(0, 3.45, -0.5, 1.8, 0.3, len * 0.3, col('#d8d8d6'));
  return g.build();
}

const TYPES = {
  sedan: { geo: 'car_sedan', len: 4.5, w: 1.95, vmax: [38, 55], paint: true },
  hatch: { geo: 'car_hatch', len: 3.9, w: 1.9, vmax: [35, 50], paint: true },
  suv: { geo: 'car_suv', len: 4.7, w: 2.2, vmax: [38, 55], paint: true },
  taxi: { geo: 'car_taxi', len: 4.5, w: 1.95, vmax: [35, 50], color: '#1f5fbf' },
  moto: { geo: 'k_vehicle-motorcycle', len: 1.9, w: 0.8, vmax: [30, 52], moto: true },
  truck: { geo: 'k_vehicle-truck-red', len: 6.5, w: 2.3, vmax: [28, 42], scale: 1 },
  truck2: { geo: 'k_vehicle-truck-green', len: 6.5, w: 2.3, vmax: [28, 42], scale: 1 },
  angkot: { geo: 'angkot', len: 3.95, w: 1.66, vmax: [28, 42], paint: true },
  bus: { geo: 'aibus', len: 9.5, w: 2.45, vmax: [30, 45], paint: true },
};

export class Traffic {
  constructor(W, route, corr, o = {}) {
    this.W = W; this.route = route; this.path = route.path; this.corr = corr; this.scene = W.scene;
    this.R = rng(77); this.list = []; this.cross = [];
    this.density = o.density ?? 1;
    this.angkotCol = o.angkotCol || ['#ff8f00', '#1565c0', '#2e7d32', '#c62828'];
    this.busCol = o.busCol || ['#1f9d55'];
    const S = this.scene;
    this.pools = {};
    const mkPool = (key, geo, mat, cap) => {
      const m = new THREE.InstancedMesh(geo, mat, cap); m.count = 0; m.frustumCulled = false; m.castShadow = true; m.receiveShadow = true;
      m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3), 3);
      m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); S.add(m); this.pools[key] = { m, n: 0 };
    };
    const paint = paintMat({ standard: true, params: { roughness: 0.45, metalness: 0.25 } });
    for (const k of ['car_sedan', 'car_hatch', 'car_suv', 'car_taxi']) if (A.geo[k]) mkPool(k, A.geo[k], paint, 80);
    const km = A.kmats.kenney_racing;
    if (A.geo['k_vehicle-motorcycle']) {
      // Kenney motorcycle is a toy-ish racing bike; scale to a 1.9 m scooter footprint
      const g = A.geo['k_vehicle-motorcycle'].clone(); g.computeBoundingBox(); const bb = g.boundingBox, sz = new THREE.Vector3(); bb.getSize(sz);
      const k = 1.9 / Math.max(sz.z, sz.x); g.translate(-(bb.min.x + bb.max.x) / 2, -bb.min.y, -(bb.min.z + bb.max.z) / 2); g.scale(k * 0.75, k * 0.9, k);
      if (sz.x > sz.z) g.rotateY(Math.PI / 2);
      mkPool('k_vehicle-motorcycle', g, km, 160);
    }
    for (const k of ['k_vehicle-truck-red', 'k_vehicle-truck-green']) if (A.geo[k]) {
      const g = A.geo[k].clone(); g.computeBoundingBox(); const bb = g.boundingBox, sz = new THREE.Vector3(); bb.getSize(sz);
      const kk = 6.5 / Math.max(sz.z, sz.x); g.translate(-(bb.min.x + bb.max.x) / 2, -bb.min.y, -(bb.min.z + bb.max.z) / 2); g.scale(kk * 1.05, kk * 1.25, kk);
      if (sz.x > sz.z) g.rotateY(Math.PI / 2);
      mkPool(k, g, km, 20);
    }
    mkPool('rider', riderGeo(), paintMat({ tint: 0 }), 180);
    mkPool('angkot', angkotGeo(), paintMat({ tint: 0 }), 30);
    mkPool('aibus', busGeo(9.5), paintMat({ tint: 0 }), 10);
    this.types = Object.keys(TYPES).filter(t => this.pools[TYPES[t].geo]);
    // vehicle lights: head/tail (night) and brake lights (always)
    const mkGlow = (always, cap) => { const m = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), glowMaterial({ always, gain: always ? 0.9 : 1 }), cap); m.count = 0; m.frustumCulled = false; m.renderOrder = 6; m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3), 3); m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); S.add(m); return { m, n: 0 }; };
    this.gNight = mkGlow(false, 900); this.gBrake = mkGlow(true, 300);
    this.k = corr.kerb; this.med = corr.med;
  }
  laneD(dir, lane) { return dir * (this.med + LANE * (lane + 0.5)); }
  pickType() {
    const r = this.R();
    if (r < 0.45) return 'moto';
    if (r < 0.62) return 'sedan'; if (r < 0.72) return 'hatch'; if (r < 0.8) return 'suv'; if (r < 0.85) return 'taxi';
    if (r < 0.9) return 'angkot'; if (r < 0.95) return this.R() < 0.5 ? 'truck' : 'truck2';
    return 'bus';
  }
  spawn(s, dir, v0 = null) {
    const t = this.pickType(); const T = TYPES[t]; if (!this.pools[T.geo]) return;
    const lanes = this.corr.lanes;
    let lane = this.R() < 0.6 ? lanes - 1 : 0; // most traffic keeps left (outer lane)
    if (t === 'truck' || t === 'truck2' || t === 'angkot' || t === 'bus') lane = lanes - 1;
    let d = this.laneD(dir, lane);
    if (T.moto) d = dir * (this.k - 0.7 - this.R() * 1.6) * (this.R() < 0.25 ? 0.55 : 1);
    const vmax = (T.vmax[0] + this.R() * (T.vmax[1] - T.vmax[0])) * KMH;
    const color = T.color || (t === 'angkot' ? this.angkotCol[Math.floor(this.R() * this.angkotCol.length)] : t === 'bus' ? this.busCol[Math.floor(this.R() * this.busCol.length)] : CAR_COL[Math.floor(this.R() * CAR_COL.length)]);
    // avoid spawning on top of another vehicle
    for (const o of this.list) if (o.dir === dir && Math.abs(o.s - s) < (o.len + T.len) * 0.8 + 3 && Math.abs(o.d - d) < 1.8) return;
    this.list.push({ t, T, s, d, d0: d, dir, lane, v: v0 ?? vmax * 0.8, vmax, len: T.len, w: T.w, color, jacket: JACKET[Math.floor(this.R() * JACKET.length)], wob: this.R() * 10, stopT: 0, honk: 0 });
  }
  // obstacles: {s, d, len, v, dir} e.g. the player bus
  update(dt, sP, obstacles) {
    const L = this.path.length, dens = this.density;
    const ahead = 420, behind = 220;
    const nOur = this.list.filter(v => v.dir > 0).length, nOpp = this.list.length - nOur;
    const target = Math.round(26 * dens);
    if (nOur < target && this.R() < 0.25) { const s = this.R() < 0.6 ? sP + ahead * (0.7 + this.R() * 0.3) : sP - behind * (0.85 + this.R() * 0.15); if (s > 30 && s < L - 30) this.spawn(s, 1); }
    if (nOpp < target && this.R() < 0.25) { const s = sP + ahead * (0.75 + this.R() * 0.25); if (s < L - 30) this.spawn(s, -1); }
    // per-direction sorted lists for leader search
    const all = this.list;
    const leaderOf = (v) => {
      let best = null, bg = 1e9;
      const cand = all.concat(obstacles);
      for (const o of cand) {
        if (o === v || o.dir !== v.dir) continue;
        const ds = (o.s - v.s) * v.dir; if (ds <= 0) continue;
        const lat = Math.abs(o.d - v.d), need = (o.w + v.w) / 2 + (v.T.moto ? 0.1 : 0.35);
        if (lat > need) continue;
        const gap = ds - (o.len + v.len) / 2;
        if (gap < bg) { bg = gap; best = o; }
      }
      return [best, bg];
    };
    const clock = this.route.clock.t;
    for (const v of all) {
      // traffic lights & stop lines
      let stopGap = 1e9;
      for (const j of this.route.junctions) {
        const stopS = v.dir > 0 ? j.stopIn : j.stopOut;
        const ds = (stopS - v.s) * v.dir;
        if (ds < -2 || ds > 70) continue;
        if (j.signal) { const st = j.state(0); if (st === 'r' || (st === 'y' && ds > 12)) stopGap = Math.min(stopGap, ds - v.len / 2 - 0.5); }
      }
      for (const rc of this.route.railX || []) { const ds = (rc.s - v.s) * v.dir - 7; if (rc.closed > 0.2 && ds > -1 && ds < 60) stopGap = Math.min(stopGap, ds - v.len / 2); }
      const [ld, gap] = leaderOf(v);
      let a;
      const vmax = v.vmax, aMax = v.T.moto ? 1.8 : 1.3, b = 2.5, s0 = v.T.moto ? 1.0 : 2.0, Th = v.T.moto ? 0.8 : 1.4;
      const g = Math.min(gap, stopGap);
      const lv = gap <= stopGap && ld ? ld.v : 0;
      const sStar = s0 + Math.max(0, v.v * Th + v.v * (v.v - lv) / (2 * Math.sqrt(aMax * b)));
      a = aMax * (1 - Math.pow(v.v / vmax, 4) - (g < 1e8 ? (sStar / Math.max(0.1, g)) ** 2 : 0));
      if (v.stopT > 0) { v.stopT -= dt; a = -4; }
      v.brk = a < -0.6 || v.v < 0.3;
      v.v = clamp(v.v + clamp(a, -7, aMax) * dt, 0, vmax * 1.1);
      v.s += v.v * v.dir * dt;
      // lane change around slow/stopped leaders (cars) or weaving (motorbikes)
      if (ld && gap < 18 && ld.v < 2 && !v.T.moto && v.v < 4 && this.corr.lanes > 1) {
        const other = v.lane === 0 ? 1 : 0, nd = this.laneD(v.dir, other);
        if (!all.some(o => o !== v && o.dir === v.dir && Math.abs(o.d - nd) < 1.8 && Math.abs(o.s - v.s) < 12) && !obstacles.some(o => o.dir === v.dir && Math.abs(o.d - nd) < (o.w + v.w) / 2 + 0.5 && Math.abs(o.s - v.s) < (o.len + v.len) / 2 + 8)) { v.lane = other; v.d0 = nd; }
      }
      if (v.T.moto) { v.wob += dt; if (ld && gap < 6) v.d0 = clamp(v.d0 - v.dir * 0.8 * dt * 2, v.dir > 0 ? this.med + 0.6 : -this.k + 0.5, v.dir > 0 ? this.k - 0.5 : -this.med - 0.6); }
      // keep clear of the player's bus sideways (no squeezing into it)
      for (const o of obstacles) {
        if (o.dir !== v.dir || Math.abs(o.s - v.s) > (o.len + v.len) / 2 + 3) continue;
        const need = (o.w + v.w) / 2 + 0.35, side = Math.sign(v.d - o.d) || 1;
        if (Math.abs(v.d0 - o.d) < need) v.d0 = o.d + side * need;
      }
      v.d += clamp(v.d0 - v.d, -1.2 * dt, 1.2 * dt);
    }
    // despawn
    this.list = all.filter(v => { const rel = (v.s - sP); return rel < ahead + 80 && rel > -behind - 60 && v.s > 0 && v.s < L; });
    this.updateCross(dt, sP);
    this.render();
  }
  updateCross(dt, sP) {
    const route = this.route;
    // spawn cross traffic at the nearest junctions with stubs
    for (const j of route.junctions) {
      if (Math.abs(j.s - sP) > 260) continue;
      const green = !j.signal || j.state(1) === 'g';
      j.crossT = (j.crossT || 0) - dt;
      if (green && j.crossT < 0 && this.cross.length < 16 * this.density) {
        j.crossT = 1.5 + this.R() * 2.5;
        if (j.arms.length >= 2) {
          const [a1, a2] = this.R() < 0.5 ? [j.arms[0], j.arms[1]] : [j.arms[1], j.arms[0]];
          const type = this.R() < 0.55 ? 'moto' : this.R() < 0.85 ? 'sedan' : 'angkot';
          const T = TYPES[type]; if (!this.pools[T.geo]) continue;
          // keep left: offset to the left of travel direction
          const start = { x: j.x + a1.dx * a1.len, z: j.z + a1.dz * a1.len }, end = { x: j.x + a2.dx * a2.len, z: j.z + a2.dz * a2.len };
          const off = (T.moto ? this.k - 1.2 : this.med + LANE * 1.5) * (0.85 + this.R() * 0.2);
          const pts = [start, { x: j.x, z: j.z }, end].map((p, i, arr) => p);
          this.cross.push({ type, T, j, pts, off, t: 0, v: 9 + this.R() * 4, len: T.len, color: T.color || CAR_COL[Math.floor(this.R() * CAR_COL.length)], jacket: JACKET[Math.floor(this.R() * JACKET.length)], seg: 0 });
        }
      }
    }
    for (const c of this.cross) {
      const [A1, B, C] = c.pts;
      const L1 = Math.hypot(B.x - A1.x, B.z - A1.z), L2 = Math.hypot(C.x - B.x, C.z - B.z);
      // stop before junction mouth if red
      const green = !c.j.signal || c.j.state(1) !== 'r';
      const mouth = L1 - this.corr.walk - 4;
      let vt = c.v;
      if (!green && c.t < mouth && c.t > mouth - 30) vt = Math.max(0, Math.min(vt, (mouth - c.t) * 0.6));
      c.cur = (c.cur ?? c.v) + clamp(vt - (c.cur ?? c.v), -5 * dt, 2 * dt);
      c.t += c.cur * dt;
      const along = c.t;
      let x, z, hx, hz;
      if (along < L1) { const f = along / L1; x = A1.x + (B.x - A1.x) * f; z = A1.z + (B.z - A1.z) * f; hx = (B.x - A1.x) / L1; hz = (B.z - A1.z) / L1; }
      else { const f = Math.min(1, (along - L1) / L2); x = B.x + (C.x - B.x) * f; z = B.z + (C.z - B.z) * f; hx = (C.x - B.x) / L2; hz = (C.z - B.z) / L2; }
      // keep-left lateral offset (left of heading = (hz, -hx))
      c.x = x + hz * c.off; c.z = z - hx * c.off; c.h = Math.atan2(hx, hz);
      c.done = along > L1 + L2;
    }
    this.cross = this.cross.filter(c => !c.done && Math.abs(c.j.s - sP) < 400);
  }
  render() {
    for (const k in this.pools) this.pools[k].n = 0;
    const path = this.path, p = {};
    const put = (geoKey, x, y, z, rot, color, pitch = 0, roll = 0) => {
      const P = this.pools[geoKey]; if (!P || P.n >= P.m.instanceMatrix.count) return;
      _e.set(pitch, rot, roll, 'YXZ'); _q.setFromEuler(_e); _p.set(x, y, z);
      _m.compose(_p, _q, _s); _m.toArray(P.m.instanceMatrix.array, P.n * 16);
      _c.set(color || '#ffffff'); P.m.instanceColor.array[P.n * 3] = _c.r; P.m.instanceColor.array[P.n * 3 + 1] = _c.g; P.m.instanceColor.array[P.n * 3 + 2] = _c.b;
      P.n++;
    };
    for (const v of this.list) {
      path.at(v.s, p);
      const x = p.x + p.lx * v.d, z = p.z + p.lz * v.d, y = path.y(v.s);
      const rot = Math.atan2(p.tx * v.dir, p.tz * v.dir) + (v.T.moto ? Math.sin(v.wob * 1.3) * 0.04 : 0);
      put(v.T.geo, x, y, z, rot, v.color, 0, v.T.moto ? Math.sin(v.wob) * 0.05 : 0);
      if (v.T.moto) put('rider', x, y, z, rot, v.jacket, 0, Math.sin(v.wob) * 0.05);
      v.x = x; v.z = z; v.h = rot;
    }
    for (const c of this.cross) {
      const y = this.path.y(c.j.s);
      put(c.T.geo, c.x, y, c.z, c.h, c.color);
      if (c.T.moto) put('rider', c.x, y, c.z, c.h, c.jacket);
    }
    for (const k in this.pools) { const P = this.pools[k]; P.m.count = P.n; P.m.instanceMatrix.needsUpdate = true; P.m.instanceColor.needsUpdate = true; }
    this.renderLights();
  }
  renderLights() {
    const night = NIGHT.glow.value > 0.02, GN = this.gNight, GB_ = this.gBrake;
    GN.n = 0; GB_.n = 0;
    const put = (G, x, y, z, size, hex) => {
      if (G.n >= G.m.instanceMatrix.count) return;
      _m.makeScale(size, size, size); _m.setPosition(x, y, z); _m.toArray(G.m.instanceMatrix.array, G.n * 16);
      _c.setHex(hex); G.m.instanceColor.array[G.n * 3] = _c.r; G.m.instanceColor.array[G.n * 3 + 1] = _c.g; G.m.instanceColor.array[G.n * 3 + 2] = _c.b; G.n++;
    };
    const cp = this.camPos;
    const veh = (x, y, z, h, T, v, brk) => {
      const fx = Math.sin(h), fz = Math.cos(h), lx = fz, lz = -fx, hl = T.len / 2, hw = T.w / 2;
      // headlights only towards the viewer, tail lights only from behind
      const facing = cp ? (cp.x - x) * fx + (cp.z - z) * fz : 1;
      const front = facing > -hl * 0.2, rear = facing < hl * 0.2;
      if (T.moto) {
        if (night && front) put(GN, x + fx * (hl - 0.1), y + 1.05, z + fz * (hl - 0.1), 0.95, 0xfff2d0);
        if (night && rear) put(GN, x - fx * (hl - 0.05), y + 0.85, z - fz * (hl - 0.05), 0.32, 0xff2010);
        if (brk && rear) put(GB_, x - fx * hl, y + 0.85, z - fz * hl, 0.4, 0xff1a0a);
        return;
      }
      const hy = T.len > 6 ? 0.95 : 0.72, ty = T.len > 6 ? 1.0 : 0.85;
      for (const sd of [1, -1]) {
        const ox = lx * sd * (hw - 0.32), oz = lz * sd * (hw - 0.32);
        if (night && front) put(GN, x + fx * (hl + 0.05) + ox, y + hy, z + fz * (hl + 0.05) + oz, 1.05, 0xfff4dc);
        if (night && rear) put(GN, x - fx * (hl + 0.05) + ox, y + ty, z - fz * (hl + 0.05) + oz, 0.34, 0xff2414);
        if (brk && rear) put(GB_, x - fx * (hl + 0.06) + ox, y + ty, z - fz * (hl + 0.06) + oz, 0.5, 0xff1a0a);
      }
    };
    for (const v of this.list) veh(v.x, this.path.y(v.s), v.z, v.h, v.T, v.v, v.brk && v.v < 14);
    for (const c of this.cross) veh(c.x, this.path.y(c.j.s), c.z, c.h, c.T, c.v, false);
    for (const G of [GN, GB_]) { G.m.count = G.n; G.m.instanceMatrix.needsUpdate = true; G.m.instanceColor.needsUpdate = true; }
  }
  // collisions with the player bus (oriented rectangle vs circles along each vehicle)
  collide(bus) {
    const hits = [];
    const cs = Math.cos(bus.h), sn = Math.sin(bus.h);
    const test = (x, z, h, len, w, obj) => {
      const n = len > 3 ? 3 : 1;
      for (let i = 0; i < n; i++) {
        const f = n === 1 ? 0 : (i / (n - 1) - 0.5) * (len - w);
        const cx = x + Math.sin(h) * f, cz = z + Math.cos(h) * f;
        const dx = cx - bus.x, dz = cz - bus.z;
        const lz = dx * sn + dz * cs, lx = dx * cs - dz * sn; // local: z forward, x left
        const ex = Math.abs(lx) - bus.w / 2, ez = Math.abs(lz - bus.zc) - bus.len / 2;
        const r = w / 2;
        const ox = Math.max(ex, 0), oz = Math.max(ez, 0);
        if (Math.hypot(ox, oz) < r && !(ex > r || ez > r)) { hits.push({ obj, lx, lz, depth: r - Math.hypot(ox, oz) }); return; }
      }
    };
    for (const v of this.list) if (Math.abs(v.x - bus.x) < 20 && Math.abs(v.z - bus.z) < 20) test(v.x, v.z, v.h, v.len, v.w, v);
    for (const c of this.cross) if (Math.abs(c.x - bus.x) < 20 && Math.abs(c.z - bus.z) < 20) test(c.x, c.z, c.h, c.len, c.T.w, c);
    return hits;
  }
  dispose() { for (const k in this.pools) this.scene.remove(this.pools[k].m); this.scene.remove(this.gNight.m); this.scene.remove(this.gBrake.m); }
}
