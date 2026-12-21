// Road corridor for bus mode (left-hand traffic): carriageway with markings, kerbs,
// sidewalks, median, junctions with cross-street stubs, traffic lights, BRT halte,
// street lights, electric poles with sagging cables, level crossing.
import * as THREE from 'three';
import { Pool } from './world.js';
import { sweep, GB, col } from './geo.js';
import * as M from './models.js';
import { A } from './assets.js';
import { makeRoadTex, makeTileTex, makeConcreteTex, makeAsphaltTex, makeSign } from './tex.js';
import { rng, clamp, smooth } from './util.js';

export const LANE = 3.3;
export class RoadCorridor {
  constructor(route) {
    this.route = route; this.def = route.def;
    this.lanes = route.lanes || 2;
    this.med = route.median ? 0.7 : 0.12;
    this.kerb = this.med + this.lanes * LANE;      // kerb line (distance from centre)
    this.walk = this.kerb + 2.8;                   // back of sidewalk
    this.junctions = route.junctions; this.halte = route.halte;
  }
  attach(W) {
    this.W = W; const S = W.scene;
    const k = this.kerb, m = this.med, total = 2 * k;
    const marks = [];
    // lane lines (dashed) and edge lines, measured from the left edge (d = +k) across to d = -k
    const X = d => k - d;
    for (const side of [1, -1]) {
      for (let l = 1; l < this.lanes; l++) marks.push({ d: X(side * (m + l * LANE)), w: 0.12, dash: [3, 5] });
      marks.push({ d: X(side * (k - 0.35)), w: 0.12 });
    }
    if (!this.route.median) marks.push({ d: X(0.09), w: 0.1, dash: [3, 5] }, { d: X(-0.09), w: 0.1, dash: [3, 5] });
    this.texRoad = makeRoadTex({ width: total, rep: 8, marks, tracks: [X(m + 1.65), X(m + 4.95), X(-m - 1.65), X(-m - 4.95)], seed: 5 });
    this.texPlain = makeAsphaltTex();
    this.matRoad = new THREE.MeshLambertMaterial({ map: this.texRoad, vertexColors: true });
    this.matPlain = new THREE.MeshLambertMaterial({ map: this.texPlain, vertexColors: true, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 });
    this.matWalk = new THREE.MeshLambertMaterial({ map: makeTileTex(), vertexColors: true });
    this.matConc = new THREE.MeshLambertMaterial({ map: makeConcreteTex(33, '#c9c5bd'), vertexColors: true });
    this.matVC = new THREE.MeshLambertMaterial({ vertexColors: true });
    this.matLine = new THREE.LineBasicMaterial({ color: 0x1e1e1e });
    this.matMark = new THREE.MeshBasicMaterial({ color: 0xeeeeea, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -6 });
    this.pPole = W.pools.pole;
    this.pLight = W.pools.streetlight2 || W.pools.streetlight1;
    this.pLight1 = W.pools.streetlight1;
    this.pShrub = new Pool(S, 'shrub', (A.geo.bush2 || A.geo.bush1).clone(), W.mat.leafQ, 3000, { color: true });
    W.pools.shrub = this.pShrub;
    this.signs = new Map();
    // junction lookup by s
    this.jAt = (s, pad = 0) => { for (const j of this.junctions) if (Math.abs(s - j.s) < j.half + pad) return j; return null; };
  }
  // ---------- layout queries ----------
  frontage(s, side) {
    const j = this.jAt(s, 14); if (j) return null;
    const h = this.halteAt(s, 10, side); if (h) return null;
    return this.walk + 1.2;
  }
  halteAt(s, pad, side) { for (const h of this.halte) if (Math.abs(s - h.s) < h.len / 2 + pad && (side === undefined || side > 0)) return h; return null; }
  blocked(s, d, ad, isTree) {
    if (ad < this.walk + (isTree ? 0.4 : 1.0)) return true;
    const j = this.jAt(s, 40);
    if (j) { // cross-street corridors
      const p = this.W.path.pos(s, d);
      for (const arm of j.arms) {
        const dx = p.x - j.x, dz = p.z - j.z, along = dx * arm.dx + dz * arm.dz;
        if (along > -2 && along < arm.len + 5) { const lat = Math.abs(-dx * arm.dz + dz * arm.dx); if (lat < this.walk + 1) return true; }
      }
      if (Math.hypot(p.x - j.x, p.z - j.z) < this.walk + 6) return true;
    }
    for (const rc of this.route.railX || []) { if (Math.abs(s - rc.s) < 14) return true; }
    return false;
  }
  groundColor(s, d, c) { if (Math.abs(d) < this.walk + 0.5) { c.set('#8a8578'); return c; } return null; }
  // ---------- chunk ----------
  buildChunk(ch, W) {
    const path = W.path, s0 = ch.s0, s1 = ch.s1, R = rng(ch.i * 7 + 3);
    const o = path.at((s0 + s1) / 2), ox = o.x, oz = o.z;
    const add = (geo, mat, o2 = {}) => { const m = new THREE.Mesh(geo, mat); m.position.set(ox, 0, oz); m.receiveShadow = o2.receive !== false; m.castShadow = !!o2.cast; ch.meshes.push(m); return m; };
    const k = this.kerb, wk = this.walk, wht = col('#ffffff');
    const yfn = s => path.y(s);
    // split the chunk into segments: plain asphalt inside junction boxes, marked road elsewhere
    const cuts = [s0];
    for (const j of this.junctions) for (const e of [j.s - j.half, j.s + j.half]) if (e > s0 && e < s1) cuts.push(e);
    cuts.push(s1); cuts.sort((a, b) => a - b);
    for (let i = 0; i < cuts.length - 1; i++) {
      const a = cuts[i], b = cuts[i + 1]; if (b - a < 0.05) continue;
      const inJ = this.jAt((a + b) / 2);
      const cross = [[k, 0.0, wht, 0], [-k, 0.0, wht, 1]];
      add(sweep(path, a, b, 2, cross, ox, oz, 1 / 8, yfn), inJ ? this.matPlain : this.matRoad);
      if (!inJ) {
        // kerbs + sidewalks both sides
        const kc = col('#d9d6cf'), kd = col('#5c5a56');
        for (const side of [1, -1]) {
          const h = this.halteAt((a + b) / 2, 0);
          const walkW = side > 0 && h ? wk + 2.4 : wk;
          const cs = side > 0 ? [[walkW, 0.16, kc, 0], [k + 0.18, 0.16, kc, 1], [k, 0.16, kc, 1.05], [k, 0.0, kd, 1.1]] : [[-k, 0.0, kd, 0], [-k, 0.16, kc, 0.05], [-k - 0.18, 0.16, kc, 0.1], [-wk, 0.16, kc, 1]];
          add(sweep(path, a, b, 2, cs, ox, oz, 1 / 2, yfn), this.matWalk);
        }
        if (this.route.median) {
          const mc = col('#d8d4ca'), mg = col('#6a8a3a');
          add(sweep(path, a, b, 2, [[this.med, 0.0, mc], [this.med, 0.22, mc], [this.med - 0.1, 0.22, mg], [-this.med + 0.1, 0.22, mg], [-this.med, 0.22, mc], [-this.med, 0.0, mc]], ox, oz, 1, yfn), this.matVC);
        }
      }
    }
    // stop lines + zebra crossings before junctions (our side) and after (opposite side)
    for (const j of this.junctions) {
      if (j.s + j.half + 12 < s0 || j.s - j.half - 12 > s1) continue;
      for (const [sl, dir] of [[j.s - j.half - 1.5, 1], [j.s + j.half + 1.5, -1]]) {
        if (sl < s0 || sl >= s1) continue;
        const p = path.at(sl), rot = Math.atan2(p.tx, p.tz);
        const g = new GB();
        const side = dir;
        // stop line across our lanes (left side for dir 1)
        const dA = side > 0 ? this.med + 0.2 : -k + 0.2, dB = side > 0 ? k - 0.2 : -this.med - 0.2;
        g.box((dA + dB) / 2, 0.02, 0, dB - dA, 0.02, 0.45, wht);
        // zebra stripes across the full road, 3 m wide crossing beyond the stop line
        for (let d = -k + 0.4; d < k - 0.4; d += 1.0) g.box(d + 0.25, 0.02, dir * 2.6, 0.5, 0.02, 3.0, wht);
        const m = new THREE.Mesh(g.build(), this.matMark);
        m.position.set(p.x, yfn(sl) + 0.01, p.z); m.rotation.y = rot; ch.meshes.push(m);
      }
    }
    // junction contents (plate, arms, lights) built in the chunk containing its centre
    for (const j of this.junctions) if (j.s >= s0 && j.s < s1) this.buildJunction(ch, W, j);
    for (const h of this.halte) if (h.s >= s0 && h.s < s1) this.buildHalte(ch, W, h);
    for (const rc of this.route.railX || []) if (rc.s >= s0 && rc.s < s1) this.buildRailX(ch, W, rc);
    // street lights (median or both sides), poles + cables on the left side, shrubs on median
    const p = {};
    const wires = [];
    for (let s = Math.ceil(s0 / 30) * 30; s < s1; s += 30) {
      if (this.jAt(s, 6) || this.halteAt(s, 3)) continue;
      path.at(s, p); const rot = Math.atan2(p.tx, p.tz), y = yfn(s);
      const warm = this.route.lampColor || '#ffc77a';
      if (this.route.median) {
        ch.always.add(this.pLight, p.x, y + 0.22, p.z, rot + Math.PI / 2, 1);
        if (this.pLight === W.pools.streetlight2) for (const sd of [1, -1]) W.lamp(ch, p.x + p.lx * sd * 1.0, y + 7.55, p.z + p.lz * sd * 1.0, null, warm, 1.7, 0);
        else W.lamp(ch, p.x, y + 7.5, p.z, null, warm, 1.8, 0);
        for (const sd of [1, -1]) { const dd = sd * (this.med + LANE); W.lamp(ch, p.x + p.lx * dd, null, p.z + p.lz * dd, y, warm, 0.01, 8.5); }
      } else for (const side of [1, -1]) {
        const dd = side * (k + 0.6);
        ch.always.add(this.pLight1, p.x + p.lx * dd, y + 0.16, p.z + p.lz * dd, rot + (side > 0 ? -Math.PI / 2 : Math.PI / 2), 1);
        W.lamp(ch, p.x + p.lx * dd, y + 7.45, p.z + p.lz * dd, null, warm, 1.7, 0);
        const d2 = side * (k - 2.2); W.lamp(ch, p.x + p.lx * d2, null, p.z + p.lz * d2, y, warm, 0.01, 7.5);
      }
    }
    for (let s = Math.ceil(s0 / 40) * 40; s < s1; s += 40) {
      if (this.jAt(s, 4)) continue;
      path.at(s, p); const y = yfn(s);
      for (const side of [1, -1]) {
        const d = side * (k + 1.9);
        ch.always.add(this.pPole, p.x + p.lx * d, y + 0.16, p.z + p.lz * d, Math.atan2(p.tx, p.tz) + Math.PI / 2, 1);
      }
    }
    // cables between consecutive poles (sagging line strips)
    for (const side of [1, -1]) for (const hgt of [8.9, 8.6, 7.4]) {
      let prev = null;
      for (let s = Math.floor(s0 / 40) * 40; s <= s1 + 40; s += 40) {
        if (s < 0 || s > path.length) continue;
        path.at(s, p); const y = yfn(s);
        const q = [p.x + p.lx * side * (k + 1.9) - ox, y + hgt, p.z + p.lz * side * (k + 1.9) - oz];
        if (prev && !this.jAt(s - 20, 0)) {
          for (let t = 0; t < 4; t++) {
            const f0 = t / 4, f1 = (t + 1) / 4, sg = (f) => Math.sin(f * Math.PI) * 0.7;
            wires.push(prev[0] + (q[0] - prev[0]) * f0, prev[1] + (q[1] - prev[1]) * f0 - sg(f0), prev[2] + (q[2] - prev[2]) * f0,
              prev[0] + (q[0] - prev[0]) * f1, prev[1] + (q[1] - prev[1]) * f1 - sg(f1), prev[2] + (q[2] - prev[2]) * f1);
          }
        }
        prev = q;
      }
    }
    if (wires.length) { const wg = new THREE.BufferGeometry(); wg.setAttribute('position', new THREE.Float32BufferAttribute(wires, 3)); const wl = new THREE.LineSegments(wg, this.matLine); wl.position.set(ox, 0, oz); ch.meshes.push(wl); }
    if (this.route.median) for (let s = Math.ceil(s0 / 7) * 7; s < s1; s += 7) { if (this.jAt(s, 3)) continue; path.at(s, p); ch.near.add(this.pShrub, p.x, yfn(s) + 0.2, p.z, R() * 3, 0.55 + R() * 0.25, 0.45 + R() * 0.3, 0.55, R() < 0.5 ? '#4f7a2a' : '#5f8f35'); }
  }
  buildJunction(ch, W, j) {
    const path = W.path, y = path.y(j.s);
    const k = this.kerb, wk = this.walk;
    // central plate (plain asphalt) oriented along the incoming direction
    const size = 2 * wk + 2;
    const plate = new THREE.Mesh(new THREE.PlaneGeometry(size, size).rotateX(-Math.PI / 2), this.matPlain);
    plate.position.set(j.x, y + 0.005, j.z); plate.rotation.y = Math.atan2(j.tin[0], j.tin[1]); ch.meshes.push(plate);
    // arms: road stubs with markings, kerbs, sidewalks
    for (const arm of j.arms) {
      const L = arm.len;
      const g = new THREE.PlaneGeometry(2 * k, L, 1, 1).rotateX(-Math.PI / 2);
      const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setY(i, uv.getY(i) * L / 8);
      g.translate(0, 0, L / 2 + wk - 2);
      const m = new THREE.Mesh(g, this.matRoad);
      m.position.set(j.x, y + 0.003, j.z); m.rotation.y = Math.atan2(arm.dx, arm.dz); m.receiveShadow = true; ch.meshes.push(m);
      const sw = new GB(), kc = col('#d9d6cf');
      for (const side of [1, -1]) sw.box(side * (k + (wk - k) / 2), 0.08, L / 2 + wk - 2 + 2, wk - k, 0.16, L - 4, kc);
      const swm = new THREE.Mesh(sw.build(), this.matVC); swm.position.copy(m.position); swm.rotation.y = m.rotation.y; ch.meshes.push(swm);
      // zebra on the arm mouth
      const zg = new GB(); for (let d = -k + 0.4; d < k - 0.4; d += 1.0) zg.box(d + 0.25, 0.02, wk + 0.5, 0.5, 0.02, 3.0, col('#ffffff'));
      const zm = new THREE.Mesh(zg.build(), this.matMark); zm.position.copy(m.position); zm.position.y += 0.01; zm.rotation.y = m.rotation.y; ch.meshes.push(zm);
      // cross-street sign with its name
      if (arm.name) {
        const t = this.signTex('jn_' + arm.name, arm.name, { bg: '#1f5e3a', fg: '#ffffff', w: 512, h: 96 });
        const sgn = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 0.45), new THREE.MeshLambertMaterial({ map: t, side: THREE.DoubleSide }));
        sgn.position.set(j.x + arm.dx * (wk + 3) + arm.dz * (k + 1.2), y + 3.4, j.z + arm.dz * (wk + 3) - arm.dx * (k + 1.2)); sgn.rotation.y = Math.atan2(arm.dx, arm.dz) + Math.PI / 2; ch.meshes.push(sgn);
        const pl = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 3.4, 6), this.matVC); pl.position.set(sgn.position.x, y + 1.7, sgn.position.z); ch.meshes.push(pl);
      }
    }
    // traffic lights: one per approach (route in, route out reversed, each arm)
    if (j.signal) {
      const heads = [];
      const approaches = [{ dx: -j.tin[0], dz: -j.tin[1], phase: 0 }, { dx: j.tout[0], dz: j.tout[1], phase: 0 }, ...j.arms.map(a => ({ dx: a.dx, dz: a.dz, phase: 1 }))];
      for (const ap of approaches) {
        // pole on the left of traffic approaching the junction from direction ap (traffic moves -ap)
        const lx = -ap.dz, lz = ap.dx; // left of a vehicle travelling toward the junction along -ap
        const px = j.x + ap.dx * (wk + 1.0) - lx * (k + 1.0) * -1, pz = j.z + ap.dz * (wk + 1.0) - lz * (k + 1.0) * -1;
        const grp = new THREE.Group();
        const geo = A.geo.trafficlight_arm;
        if (geo) { const mm = new THREE.Mesh(geo, this.matVC); grp.add(mm); }
        // lamp discs facing approaching traffic
        const lamp = {};
        [['r', 4.95, 0xff2200], ['y', 4.55, 0xffb000], ['g', 4.15, 0x00e060]].forEach(([c, yy, hex]) => { const d = new THREE.Mesh(new THREE.CircleGeometry(0.15, 12), new THREE.MeshBasicMaterial({ color: 0x111111 })); d.position.set(0, yy, -2.7); d.rotation.y = Math.PI; lamp[c] = { m: d, hex }; grp.add(d); });
        grp.position.set(px, y + 0.16, pz);
        grp.rotation.y = Math.atan2(ap.dx, ap.dz);
        ch.meshes.push(grp);
        heads.push({ lamp, phase: ap.phase });
      }
      W.dyn.push({ s: j.s, chunk: ch.i, update: () => {
        for (const h of heads) { const st = j.state(h.phase); for (const c of ['r', 'y', 'g']) h.lamp[c].m.material.color.setHex(st === c ? h.lamp[c].hex : 0x151515); }
      } });
    }
    // landmark inside junction (e.g. Tugu Jogja) handled by placeLandmarks; leave a roundabout island
  }
  signTex(key, text, o) { if (!this.signs.has(key)) this.signs.set(key, makeSign(text, o)); return this.signs.get(key); }
  buildHalte(ch, W, h) {
    const path = W.path, p = path.at(h.s), rot = Math.atan2(p.tx, p.tz), y = path.y(h.s);
    const d = this.kerb + 1.55;
    const geo = h.high ? M.brtHalte(h.len, h.roof || '#1f9d55', 1.0) : M.brtHalte(h.len, h.roof || '#1f9d55', 0.16);
    const m = new THREE.Mesh(geo, this.matVC);
    m.position.set(p.x + p.lx * d, y + (h.high ? 0 : 0.0), p.z + p.lz * d);
    for (let u = -h.len / 2 + 2.5; u <= h.len / 2 - 2.4; u += 5) { const q = path.at(h.s + u); W.lamp(ch, q.x + q.lx * d, y + (h.high ? 3.45 : 2.6), q.z + q.lz * d, y + (h.high ? 0.99 : 0.13), '#eaf2ff', 1.1, 1.45); }
    m.rotation.y = rot - Math.PI / 2; // halte local x runs along the road, door side (+z) faces the road
    m.castShadow = true; m.receiveShadow = true; ch.meshes.push(m);
    // name board on the roof edge
    const t = this.signTex('h_' + h.name, h.name, { bg: h.signBg || '#1f9d55', fg: '#ffffff', w: 768, h: 96, sub: h.op });
    const sg = new THREE.Mesh(new THREE.PlaneGeometry(Math.min(h.len - 1, 9), 0.6), new THREE.MeshLambertMaterial({ map: t, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: 0.25 }));
    W.E.nightMats.push(sg.material); sg.material.userData.dayGlow = 0.25; sg.material.userData.nightGlow = 0.9;
    sg.position.set(p.x + p.lx * (d - 1.86), y + (h.high ? 1.0 : 0.16) + 3.05, p.z + p.lz * (d - 1.86));
    sg.rotation.y = rot - Math.PI / 2 + Math.PI / 2 * 0 - Math.PI / 2; ch.meshes.push(sg);
    // yellow door target box on the kerb edge
    const mk = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 0.5).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xf2c418 }));
    const q = path.pos(h.s, this.kerb - 0.4); mk.position.set(q.x, y + 0.025, q.z); mk.rotation.y = rot; ch.meshes.push(mk);
  }
  buildRailX(ch, W, rc) {
    const path = W.path, p = path.at(rc.s), rot = Math.atan2(p.tx, p.tz), y = path.y(rc.s);
    const g = new GB();
    for (const td of [-2, 2]) for (const gg of [-0.53, 0.53]) g.box(0, 0.03, td + gg, 60, 0.06, 0.07, col('#8a8580'));
    g.box(0, 0.01, 0, 2 * this.walk, 0.02, 7, col('#3b3b3b'));
    const m = new THREE.Mesh(g.build(), this.matVC); m.position.set(p.x, y, p.z); m.rotation.y = rot + Math.PI / 2 * 0; m.rotation.y = rot; ch.meshes.push(m);
    // rotate so rails run across the road: local x along road -> rails along local x need to be perpendicular to road
    m.rotation.y = rot + Math.PI / 2;
    const gates = [];
    for (const side of [1, -1]) {
      const grp = new THREE.Group();
      const b = new GB(); b.box(0, 0.6, 0, 0.5, 1.2, 0.5, col('#e8e8e8')); grp.add(new THREE.Mesh(b.build(), this.matVC));
      const arm = new THREE.Group(); arm.position.set(0, 1.05, 0);
      const ag = new GB(); for (let i = 0; i < 9; i++) ag.box(0, 0, -0.45 - i * 0.8, 0.09, 0.09, 0.8, col(i % 2 ? '#ffffff' : '#e02020'));
      arm.add(new THREE.Mesh(ag.build(), this.matVC)); grp.add(arm); gates.push(arm);
      const q = path.pos(rc.s - side * 6, side * (this.kerb + 0.5));
      grp.position.set(q.x, y + 0.16, q.z); grp.rotation.y = rot + (side > 0 ? -Math.PI / 2 : Math.PI / 2);
      ch.meshes.push(grp);
    }
    rc.gates = gates;
    W.dyn.push({ s: rc.s, chunk: ch.i, update: () => { for (const a of gates) a.rotation.set((1 - (rc.closed || 0)) * Math.PI * 0.47, 0, 0); } });
  }
}
