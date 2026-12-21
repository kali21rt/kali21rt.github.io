// Railway corridor: double track (left-hand running), ballast, sleepers, rails, overhead
// line, stations with high platforms, signals, level crossings, bridges, boundary walls.
import * as THREE from 'three';
import { Pool } from './world.js';
import { sweep, GB, col } from './geo.js';
import * as M from './models.js';
import { A, paintMat } from './assets.js';
import { makeBallastTex, makeConcreteTex, makeTileTex, makeSign, makeAsphaltTex, makeRoadTex } from './tex.js';
import { rng, clamp, smooth } from './util.js';

export const TRACK = 2.0;        // our track centre (left of route centre line)
export const RAIL_TOP = 0.62;    // rail head above formation level
export const WIRE_H = 5.55;      // contact wire above rail head
export const PLAT_EDGE = 1.62;   // platform edge from track centre
export const PLAT_H = 1.1;       // high platform above rail head

export class RailCorridor {
  constructor(route) {
    this.route = route;
    this.st = route.stations;       // [{s, name, code, len, side:'L', big, style}]
    this.xings = route.crossings || [];
    this.bridges = route.bridges || [];
    this.signals = route.signals || [];
    this.elevated = route.elevated || null; // viaduct ranges [[s0,s1]]
  }
  attach(W) {
    this.W = W; const S = W.scene;
    this.matBallast = new THREE.MeshLambertMaterial({ map: makeBallastTex(), vertexColors: true });
    this.matRail = new THREE.MeshStandardMaterial({ color: 0x6d6a66, metalness: 0.6, roughness: 0.45, vertexColors: true });
    this.matConc = new THREE.MeshLambertMaterial({ map: makeConcreteTex(), vertexColors: true });
    this.matTile = new THREE.MeshLambertMaterial({ map: makeTileTex(), vertexColors: true });
    this.matWire = new THREE.LineBasicMaterial({ color: 0x252525 });
    this.matVC = new THREE.MeshLambertMaterial({ vertexColors: true });
    this.matRoad = new THREE.MeshLambertMaterial({ map: makeAsphaltTex(), vertexColors: true, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    const sl = new GB().box(0, 0.08, 0, 2.0, 0.16, 0.22, col('#a8a49b'));
    this.pSleeper = new Pool(S, 'sleeper', sl.build(), this.matVC, 9000, { receive: true });
    this.pMast = new Pool(S, 'mast', M.catenaryMast(3.8), this.matVC, 600, { shadow: true });
    this.pPortal = new Pool(S, 'portal', M.catenaryPortal(16), this.matVC, 100, { shadow: true });
    this.pFence = new Pool(S, 'fence', M.fenceSeg(10, 2.2), this.matVC, 1600, {});
    this.pKm = new Pool(S, 'kmpost', M.kmPost(), this.matVC, 200, {});
    this.pBench = new Pool(S, 'bench', M.bench(), this.matVC, 300, {});
    for (const p of [this.pSleeper, this.pMast, this.pPortal, this.pFence, this.pKm, this.pBench]) W.pools[p.name] = p;
    this.signTex = new Map();
  }
  // ---------- layout queries ----------
  station(s, pad = 0) { for (const st of this.st) if (s > st.s - st.len / 2 - pad && s < st.s + st.len / 2 + pad) return st; return null; }
  crossing(s, pad = 0) { for (const c of this.xings) if (Math.abs(s - c.s) < c.w / 2 + pad) return c; return null; }
  bridge(s) { for (const b of this.bridges) if (s > b.s0 && s < b.s1) return b; return null; }
  frontage(s, side) {
    if (this.crossing(s, 12)) return null;
    const st = this.station(s, 30); if (st) return null;
    if (this.bridge(s)) return null;
    return 12;
  }
  blocked(s, d, ad, isTree) {
    if (ad < (isTree ? 10 : 11)) return true;
    const st = this.station(s, 40); if (st && ad < (st.big ? 60 : 38)) return true;
    const c = this.crossing(s, isTree ? 4 : 7); if (c) return true;
    const b = this.bridge(s); if (b && ad < b.riverW / 2 + 10) return true;
    return false;
  }
  groundColor(s, d, c) {
    const ad = Math.abs(d);
    if (ad < 9) { c.set('#8a8274'); return c; }
    const st = this.station(s, 20); if (st && ad < 30) { c.set('#9c978c'); return c; }
    return null;
  }
  groundDrop(s, d) {
    const b = this.bridge(s); if (!b) return 0;
    const t = Math.abs(s - (b.s0 + b.s1) / 2) / ((b.s1 - b.s0) / 2);
    return (1 - smooth(0.55, 1.0, t)) * b.depth;
  }
  // ---------- chunk building ----------
  buildChunk(ch, W) {
    const path = W.path, s0 = ch.s0, s1 = ch.s1, R = rng(ch.i * 131 + 7);
    const o = path.at((s0 + s1) / 2), ox = o.x, oz = o.z;
    const add = (geo, mat, o2 = {}) => { const m = new THREE.Mesh(geo, mat); m.position.set(ox, 0, oz); m.receiveShadow = o2.receive !== false; m.castShadow = !!o2.cast; ch.meshes.push(m); return m; };
    const elevAt = (s) => this.elevated && this.elevated.some(r => s > r[0] && s < r[1]) ? 8 : 0;
    const yfn = (s) => path.y(s) + elevAt(s);
    const br = this.bridge((s0 + s1) / 2);
    // ballast bed (both tracks)
    const B = col('#9a958c'), Bd = col('#7a7368');
    const bed = [[6.6, -0.05, Bd, 0], [4.5, 0.42, B, 0.9], [-4.5, 0.42, B, 3.6], [-6.6, -0.05, Bd, 4.5]];
    if (!br) add(sweep(path, s0, s1, 4, bed, ox, oz, 0.45, yfn), this.matBallast);
    // rails
    const railCols = col('#c9c6c0'), railSide = col('#6a5a4e');
    for (const td of [TRACK, -TRACK]) for (const g of [-0.5335, 0.5335]) {
      const d = td + g;
      const cr = [[d + 0.036, 0.42, railSide], [d + 0.036, RAIL_TOP, railCols], [d - 0.036, RAIL_TOP, railCols], [d - 0.036, 0.42, railSide]];
      add(sweep(path, s0, s1, 4, cr, ox, oz, 1, yfn), this.matRail, { receive: false });
    }
    // sleepers (near only) every 0.6 m
    const p = {};
    for (let s = Math.ceil(s0 / 0.6) * 0.6; s < s1; s += 0.6) {
      path.at(s, p);
      const rot = Math.atan2(p.tx, p.tz), y = yfn(s) + 0.36;
      for (const td of [TRACK, -TRACK]) ch.near.add(this.pSleeper, p.x + p.lx * td, y, p.z + p.lz * td, rot);
    }
    // overhead line: masts every 50 m (portals at stations), wires as line segments
    const wires = [];
    const st = this.station((s0 + s1) / 2, 30);
    for (let s = Math.ceil(s0 / 50) * 50; s < s1; s += 50) {
      path.at(s, p); const rot = Math.atan2(p.tx, p.tz), y = yfn(s);
      if (this.crossing(s, 6)) continue;
      if (st) {
        ch.always.add(this.pPortal, p.x, y, p.z, rot + Math.PI / 2, 1, 1, 1);
      } else {
        // mast on the left of our track, arm pointing toward the track (model -x = toward centre)
        ch.always.add(this.pMast, p.x + p.lx * 5.8, y, p.z + p.lz * 5.8, rot, 1);
        ch.always.add(this.pMast, p.x - p.lx * 5.8, y, p.z - p.lz * 5.8, rot + Math.PI, 1);
      }
    }
    const wy = RAIL_TOP + WIRE_H;
    for (const td of [TRACK, -TRACK]) {
      let prev = null, prevM = null;
      for (let s = s0; s <= s1 + 0.01; s += 10) {
        path.at(s, p); const y = yfn(s);
        const zig = Math.sin(s / 50 * Math.PI) * 0.2;
        const cw = [p.x + p.lx * (td + zig) - ox, y + wy, p.z + p.lz * (td + zig) - oz];
        const sag = Math.pow(Math.sin(((s % 50) / 50) * Math.PI), 1) * 0.55;
        const mw = [p.x + p.lx * td - ox, y + wy + 1.25 - sag, p.z + p.lz * td - oz];
        if (prev) { wires.push(...prev, ...cw); wires.push(...prevM, ...mw); }
        wires.push(...cw, ...mw);
        prev = cw; prevM = mw;
      }
    }
    // feeder line on the masts
    for (const side of [1, -1]) {
      let prev = null;
      for (let s = s0; s <= s1 + 0.01; s += 25) {
        path.at(s, p); const y = yfn(s);
        const sag = Math.sin(((s % 50) / 50) * Math.PI) * 0.6;
        const q = [p.x + p.lx * 6.0 * side - ox, y + 7.2 - sag, p.z + p.lz * 6.0 * side - oz];
        if (prev) wires.push(...prev, ...q); prev = q;
      }
    }
    const wg = new THREE.BufferGeometry(); wg.setAttribute('position', new THREE.Float32BufferAttribute(wires, 3));
    const wl = new THREE.LineSegments(wg, this.matWire); wl.position.set(ox, 0, oz); wl.frustumCulled = true; ch.meshes.push(wl);
    // km posts
    for (let s = Math.ceil(s0 / 100) * 100; s < s1; s += 100) {
      path.at(s, p); ch.near.add(this.pKm, p.x + p.lx * 3.8, yfn(s), p.z + p.lz * 3.8, Math.atan2(p.tx, p.tz), s % 1000 === 0 ? 1.6 : 0.8);
    }
    // boundary walls in urban zones
    for (const side of [1, -1]) {
      const z = W.zone((s0 + s1) / 2, side);
      if (z !== 'kota' && z !== 'kotaPinggir' && z !== 'industri') continue;
      for (let s = s0 + 5; s < s1; s += 10) {
        if (this.station(s, 20) || this.crossing(s, 8) || this.bridge(s)) continue;
        if (z === 'kotaPinggir' && R() < 0.4) continue;
        path.at(s, p); ch.always.add(this.pFence, p.x + p.lx * 9.6 * side, yfn(s) - 0.05, p.z + p.lz * 9.6 * side, Math.atan2(p.lx, p.lz) + Math.PI / 2, 1);
      }
    }
    if (br) this.buildBridge(ch, W, br, add, yfn, ox, oz);
    for (const stn of this.st) if (stn.s >= s0 && stn.s < s1) this.buildStation(ch, W, stn, add, yfn);
    for (const x of this.xings) if (x.s >= s0 && x.s < s1) this.buildCrossing(ch, W, x, add, yfn);
    for (const sg of this.signals) if (sg.s >= s0 && sg.s < s1) this.buildSignal(ch, W, sg, yfn);
    for (const b of (this.route.boards || [])) if (b.s >= s0 && b.s < s1) this.buildBoard(ch, W, b, yfn);
    if (this.elevated) this.buildViaduct(ch, W, add, yfn, ox, oz);
  }
  buildViaduct(ch, W, add, yfn, ox, oz) {
    const path = W.path, p = {};
    for (const [a, b] of this.elevated) {
      const s0 = Math.max(a, ch.s0), s1 = Math.min(b, ch.s1); if (s1 <= s0) continue;
      const c = col('#b9b5ad'), cd = col('#8f8b83');
      const deck = [[6.8, 0.0, c, 0], [6.8, -1.8, cd, 1], [-6.8, -1.8, cd, 2], [-6.8, 0.0, c, 3]];
      add(sweep(path, s0, s1, 5, deck, ox, oz, 0.2, (s) => yfn(s)), this.matConc, { cast: true });
      for (let s = Math.ceil(s0 / 30) * 30; s < s1; s += 30) {
        path.at(s, p);
        const g = new GB(); g.box(0, -4.4, 0, 2.2, 8.8, 2.2, c); g.box(0, -1.2, 0, 9, 1.0, 2.4, cd);
        const m = new THREE.Mesh(g.build(), this.matVC); m.position.set(p.x, yfn(s) - 0.2, p.z); m.rotation.y = Math.atan2(p.tx, p.tz); m.castShadow = true; ch.meshes.push(m);
      }
    }
  }
  buildBridge(ch, W, b, add, yfn, ox, oz) {
    const path = W.path, p = {}, s0 = Math.max(b.s0, ch.s0), s1 = Math.min(b.s1, ch.s1);
    // deck with ballast-less track base
    const c = col('#7d7a74');
    add(sweep(path, s0, s1, 4, [[5, 0.42, c, 0], [5, -0.6, c, 0.3], [-5, -0.6, c, 0.6], [-5, 0.42, c, 1]], ox, oz, 0.3, yfn), this.matConc, { cast: true });
    // steel truss girders on both sides
    const g = new GB(), red = col(b.color || '#5f6b73');
    const len = s1 - s0;
    for (let s = s0; s < s1; s += 6) {
      path.at(s, p); const y = yfn(s);
      for (const side of [1, -1]) {
        const x = p.x + p.lx * 4.6 * side, z = p.z + p.lz * 4.6 * side;
        g.box(x - ox, y + 2.5, z - oz, 0.3, 5.0, 0.3, red);
      }
    }
    for (const side of [1, -1]) {
      for (const h of [0.5, 5.0]) {
        const a = path.at(s0), e = path.at(s1);
        const pts = []; for (let s = s0; s <= s1; s += 6) { path.at(s, p); pts.push([p.x + p.lx * 4.6 * side - ox, yfn(s) + h, p.z + p.lz * 4.6 * side - oz]); }
        for (let k = 0; k < pts.length - 1; k++) {
          const A = pts[k], Bp = pts[k + 1];
          const mx = (A[0] + Bp[0]) / 2, mz = (A[2] + Bp[2]) / 2, L = Math.hypot(Bp[0] - A[0], Bp[2] - A[2]);
          g.box(mx, (A[1] + Bp[1]) / 2, mz, 0.35, 0.4, L + 0.1, red, { rotY: Math.atan2(Bp[0] - A[0], Bp[2] - A[2]) });
          // diagonal
          const dg = new GB().box(0, 0, 0, 0.2, Math.hypot(L, 4.5), 0.2, red);
          const m4 = new THREE.Matrix4().makeTranslation(mx, (A[1] + Bp[1]) / 2 + 2.2, mz)
            .multiply(new THREE.Matrix4().makeRotationY(Math.atan2(Bp[0] - A[0], Bp[2] - A[2])))
            .multiply(new THREE.Matrix4().makeRotationX((k % 2 ? 1 : -1) * Math.atan2(L, 4.5)));
          if (h === 0.5) g.append(dg, m4);
        }
      }
    }
    const tm = new THREE.Mesh(g.build(), this.matVC); tm.position.set(ox, 0, oz); tm.castShadow = true; ch.meshes.push(tm);
    // piers + water
    if (ch.s0 <= (b.s0 + b.s1) / 2 && (b.s0 + b.s1) / 2 < ch.s1) {
      const mid = path.at((b.s0 + b.s1) / 2);
      const water = new THREE.Mesh(new THREE.PlaneGeometry(b.riverW, 900).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ color: 0x6b6a4a, transparent: true, opacity: 0.92 }));
      water.position.set(mid.x, path.y((b.s0 + b.s1) / 2) - b.depth + 1.2, mid.z); water.rotation.y = Math.atan2(mid.tx, mid.tz);
      ch.meshes.push(water);
      for (let s = b.s0 + 20; s < b.s1 - 10; s += 20) {
        path.at(s, p);
        const pg = new GB().box(0, -b.depth / 2, 0, 3, b.depth, 9.5, col('#8d887e'));
        const m = new THREE.Mesh(pg.build(), this.matVC); m.position.set(p.x, yfn(s) - 0.6, p.z); m.rotation.y = Math.atan2(p.tx, p.tz); ch.meshes.push(m);
      }
    }
  }
  signTexture(key, text, o) { if (!this.signTex.has(key)) this.signTex.set(key, makeSign(text, o)); return this.signTex.get(key); }
  buildStation(ch, W, st, add, yfn) {
    const path = W.path, p = {}, L = st.len, sA = st.s - L / 2, sB = st.s + L / 2;
    const o = path.at(st.s), ox = o.x, oz = o.z;
    const tile = col('#d8d2c6'), edge = col('#f2c418'), wallc = col('#bdb6a8');
    const ph = RAIL_TOP + PLAT_H;
    const platW = st.big ? 9 : 6;
    for (const side of [1, -1]) {
      const e = TRACK + PLAT_EDGE, f = e + platW;
      const cross = side > 0
        ? [[f, ph, tile, 0], [e + 0.55, ph, tile, 1.5], [e + 0.55, ph + 0.005, edge, 1.6], [e, ph + 0.005, edge, 1.7], [e, 0.3, wallc, 1.9]]
        : [[-e, 0.3, wallc, 0], [-e, ph + 0.005, edge, 0.2], [-e - 0.55, ph + 0.005, edge, 0.3], [-e - 0.55, ph, tile, 0.4], [-f, ph, tile, 1.9]];
      add(sweep(path, sA, sB, 5, cross, ox, oz, 0.5, yfn), this.matTile, { receive: true });
      // platform back wall
      const back = side > 0 ? [[f + 0.2, 0, wallc], [f + 0.2, ph, wallc], [f, ph, wallc]] : [[-f, ph, wallc], [-f - 0.2, ph, wallc], [-f - 0.2, 0, wallc]];
      add(sweep(path, sA, sB, 10, back, ox, oz, 0.5, yfn), this.matConc);
      // canopy over middle part
      const cL = Math.min(L * 0.7, 110);
      const cm = new THREE.Mesh(this.buildCanopy(path, st, side, e, platW, ox, oz, yfn, ph, cL), this.matVC); cm.position.set(ox, 0, oz); cm.castShadow = true; cm.receiveShadow = true; ch.meshes.push(cm);
      // platform lamps under the canopy, plain pole lamps beyond it
      for (let s = sA + 4; s < sB - 3; s += 10) {
        const q = path.at(s), yy = yfn(s) + ph, under = Math.abs(s - st.s) < cL / 2 - 2;
        const dl = side * (e + platW * 0.38);
        W.lamp(ch, q.x + q.lx * dl, yy + (under ? 3.55 : 4.2), q.z + q.lz * dl, yy, under ? '#f2f6ff' : '#ffd49a', under ? 1.5 : 2.0, 4.6);
      }
      // name boards + benches + lamps
      for (let s = sA + 15; s < sB - 10; s += 38) {
        path.at(s, p); const rot = Math.atan2(p.tx, p.tz);
        const y = yfn(s) + ph;
        const bx = p.x + p.lx * side * (e + 2.6), bz = p.z + p.lz * side * (e + 2.6);
        const board = this.nameBoard(st, side);
        board.position.set(bx, y, bz); board.rotation.y = rot + (side > 0 ? -Math.PI / 2 : Math.PI / 2);
        ch.meshes.push(board);
        ch.always.add(this.pBench, p.x + p.lx * side * (e + platW - 1.0), y, p.z + p.lz * side * (e + platW - 1.0), rot + (side > 0 ? -Math.PI / 2 : Math.PI / 2));
      }
      // stop markers (car-count boards) near platform end for our track
      if (side > 0) {
        for (const nc of st.stopMarks || [8]) {
          const sm = st.stop + (nc === 8 ? 0 : 0);
          path.at(sm, p); const y = yfn(sm) + ph;
          const mk = this.stopMarker(nc);
          mk.position.set(p.x + p.lx * (e + 0.9), y, p.z + p.lz * (e + 0.9)); mk.rotation.y = Math.atan2(p.tx, p.tz) + Math.PI;
          ch.meshes.push(mk);
        }
      }
    }
    // station building on the left (side of our platform) behind the platform
    this.buildStationHouse(ch, W, st, yfn, TRACK + PLAT_EDGE + platW + 0.2);
    // tactile path & people are spawned by the game mode (crowd system)
  }
  buildCanopy(path, st, side, e, platW, ox, oz, yfn, ph, cL) {
    const roofC = col(st.roof || '#7d2b2b'), steel = col('#d9d9d6');
    const sweepRoof = sweep(path, st.s - cL / 2, st.s + cL / 2, 5,
      side > 0 ? [[e + platW + 0.6, ph + 3.95, roofC], [e - 0.1, ph + 3.7, roofC]] : [[-(e - 0.1), ph + 3.7, roofC], [-(e + platW + 0.6), ph + 3.95, roofC]], ox, oz, 1, yfn);
    const posts = new GB();
    const p = {};
    for (let s = st.s - cL / 2; s <= st.s + cL / 2 + 0.1; s += 10) {
      path.at(s, p); const y = yfn(s) + ph;
      posts.box(p.x + p.lx * side * (e + platW * 0.62) - ox, y + 1.9, p.z + p.lz * side * (e + platW * 0.62) - oz, 0.22, 3.9, 0.22, steel);
    }
    const pg = posts.build();
    // merge: underside of roof is visible from below, so add a flipped copy
    const under = sweepRoof.clone(); const ia = under.index.array; for (let i = 0; i < ia.length; i += 3) { const t = ia[i]; ia[i] = ia[i + 1]; ia[i + 1] = t; }
    under.computeVertexNormals();
    const toNI = (x) => (x.index ? x.toNonIndexed() : x);
    const parts = [toNI(sweepRoof), toNI(under), pg].map(x => { for (const k of Object.keys(x.attributes)) if (!['position', 'normal', 'color'].includes(k)) x.deleteAttribute(k); return x; });
    const out = mergeGeo(parts);
    return out;
  }
  nameBoard(st, side) {
    const tex = this.signTexture('st_' + st.name, st.name, { code: st.code, codeBg: st.lineColor || '#d71920', fg: '#14213d', w: 640, h: 128, border: '#14213d' });
    const g = new THREE.Group();
    const mat = new THREE.MeshLambertMaterial({ map: tex, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.15 });
    this.W.E.nightMats.push(mat); mat.userData.dayGlow = 0.15; mat.userData.nightGlow = 0.9;
    const plane = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 0.64), mat);
    plane.position.y = 2.75; g.add(plane);
    const back = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 0.64), mat); back.rotation.y = Math.PI; back.position.y = 2.75; g.add(back);
    const pm = this.matVC;
    const pole = new GB(); pole.box(-1.4, 1.4, 0, 0.08, 2.9, 0.08, col('#555')); pole.box(1.4, 1.4, 0, 0.08, 2.9, 0.08, col('#555')); pole.box(0, 2.75, 0, 3.3, 0.7, 0.05, col('#1b2a4a'));
    const pmesh = new THREE.Mesh(pole.build(), pm); g.add(pmesh);
    plane.position.z = 0.03; back.position.z = -0.03;
    return g;
  }
  stopMarker(n) {
    const tex = this.signTexture('stop' + n, String(n), { bg: '#ffffff', fg: '#d71920', w: 128, h: 128, border: '#d71920' });
    const g = new THREE.Group();
    const m = new THREE.Mesh(new THREE.PlaneGeometry(0.55, 0.55), new THREE.MeshBasicMaterial({ map: tex }));
    m.position.y = 1.9; g.add(m);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 1.9, 6), this.matVC); pole.position.y = 0.95; g.add(pole);
    return g;
  }
  buildStationHouse(ch, W, st, yfn, d0) {
    const path = W.path, p = path.at(st.s), rot = Math.atan2(p.tx, p.tz);
    const g = new GB(), wall = col(st.wall || '#efe8d8'), roof = col(st.roofHouse || '#8c3a24'), trim = col('#5b4636'), glass = col('#40505a');
    const w = st.big ? 60 : 26, d = st.big ? 18 : 10, h = st.big ? 7.5 : 5;
    // building along the platform (x = along track in local frame -> use z as along)
    g.box(0, h / 2, 0, d, h, w, wall);
    for (let k = -w / 2 + 3; k < w / 2 - 2; k += 4) { g.box(-d / 2 - 0.03, h * 0.45, k, 0.06, h * 0.5, 2.0, glass); g.box(d / 2 + 0.03, h * 0.45, k, 0.06, h * 0.5, 2.0, glass); }
    if (st.style === 'colonial') {
      g.hip(0, h, 0, w, d, 4.5, 1.2, roof, Math.PI / 2);
      g.box(0, h + 3.2, 0, d * 0.6, 3, 8, wall); g.hip(0, h + 6.2, 0, 8, d * 0.6, 2.2, 0.6, roof, Math.PI / 2);
      g.box(-d / 2 - 2.2, h * 0.5, 0, 4, h, 12, wall); g.gable(-d / 2 - 2.2, h, 0, 4, 12, 2.5, 0.4, roof, wall, 0);
    } else if (st.style === 'joglo') {
      g.pyr(0, h, 0, Math.max(w, d) * 0.55, 6, 2.8, roof); g.box(0, h + 0.2, 0, d + 2, 0.4, w + 2, trim);
      g.hip(0, h, 0, w + 2, d + 3, 2.2, 0.6, roof, Math.PI / 2);
    } else {
      g.box(0, h + 0.3, 0, d + 2, 0.6, w + 2, col('#d8d8d4'));
      g.box(0, h + 1.2, 0, d * 0.7, 1.2, w * 0.9, roof);
    }
    const geo = g.build();
    const m = new THREE.Mesh(geo, this.matVC);
    m.position.set(p.x + p.lx * (d0 + d / 2 + 0.5), yfn(st.s) + RAIL_TOP + PLAT_H - 0.05, p.z + p.lz * (d0 + d / 2 + 0.5));
    m.rotation.y = rot; m.castShadow = true; m.receiveShadow = true;
    ch.meshes.push(m);
    // big station name on the building facade facing the tracks
    const tex = this.signTexture('big_' + st.name, st.name.toUpperCase(), { bg: '#1b2a4a', fg: '#ffffff', w: 1024, h: 160, weight: 'bold' });
    const mat = new THREE.MeshLambertMaterial({ map: tex, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.2 });
    W.E.nightMats.push(mat); mat.userData.dayGlow = 0.2; mat.userData.nightGlow = 1.0;
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(Math.min(w * 0.6, 16), 2.4), mat);
    const sp = path.at(st.s);
    sign.position.set(sp.x + sp.lx * (d0 + 0.45), yfn(st.s) + RAIL_TOP + PLAT_H + h - 1.4, sp.z + sp.lz * (d0 + 0.45));
    sign.rotation.y = rot - Math.PI / 2;
    ch.meshes.push(sign);
  }
  buildCrossing(ch, W, x, add, yfn) {
    const path = W.path, p = path.at(x.s), rot = Math.atan2(p.tx, p.tz);
    const y = yfn(x.s);
    // road across: oriented perpendicular to the track (rotate by angle)
    const ang = rot + Math.PI / 2 + (x.angle || 0);
    const rw = x.w || 7, len = x.len || 420;
    const tex = makeRoadTex({ width: rw, rep: 12, marks: [{ d: rw / 2, w: 0.12, dash: [3, 5] }, { d: 0.25, w: 0.1 }, { d: rw - 0.25, w: 0.1 }], seed: 9 });
    const mat = new THREE.MeshLambertMaterial({ map: tex, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });
    const geo = new THREE.PlaneGeometry(rw, len, 1, 40).rotateX(-Math.PI / 2);
    const uv = geo.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setY(i, uv.getY(i) * len / 12);
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const lz = pos.getZ(i), ad = Math.abs(lz);
      // ramp up onto the track level near the rails
      pos.setY(i, ad < 7 ? 0.62 : ad < 18 ? 0.62 * (1 - (ad - 7) / 11) + 0.04 : 0.04);
    }
    geo.computeVertexNormals();
    const rm = new THREE.Mesh(geo, mat); rm.position.set(p.x, y, p.z); rm.rotation.y = rot + Math.PI / 2 + (x.angle || 0); rm.receiveShadow = true;
    ch.meshes.push(rm);
    // crossing panels between rails
    const pnl = new GB();
    for (const td of [TRACK, -TRACK]) pnl.box(td, RAIL_TOP - 0.02, 0, 1.0, 0.08, rw, col('#3c3c3c')), pnl.box(td + 0.9, RAIL_TOP - 0.02, 0, 0.6, 0.08, rw, col('#4a4a4a')), pnl.box(td - 0.9, RAIL_TOP - 0.02, 0, 0.6, 0.08, rw, col('#4a4a4a'));
    const pm = new THREE.Mesh(pnl.build(), this.matVC); pm.position.set(p.x, y, p.z); pm.rotation.y = rot; ch.meshes.push(pm);
    // gates (booms) on both sides + flashing lights
    const gates = [];
    const lamps = [];
    for (const side of [1, -1]) {
      const g = new THREE.Group();
      const base = new GB(); base.box(0, 0.6, 0, 0.5, 1.2, 0.5, col('#e8e8e8')); base.cyl(0.5, 0, 0, 0.07, 3.6, 6, col('#ddd'));
      base.box(0.5, 3.0, 0.1, 0.9, 0.05, 0.05, col('#222'));
      g.add(new THREE.Mesh(base.build(), this.matVC));
      for (const lx of [0.1, 0.9]) { const l = new THREE.Mesh(new THREE.CircleGeometry(0.14, 12), new THREE.MeshBasicMaterial({ color: 0x330000 })); l.position.set(lx, 3.0, 0.14); g.add(l); lamps.push(l); }
      const arm = new THREE.Group(); arm.position.set(0, 1.05, 0);
      const ag = new GB(); for (let k = 0; k < 8; k++) ag.box(0, 0, -0.45 - k * 0.8, 0.09, 0.09, 0.8, col(k % 2 ? '#ffffff' : '#e02020'));
      arm.add(new THREE.Mesh(ag.build(), this.matVC)); g.add(arm);
      // place: beside the road (t = distance along road from track centre), arm across the road
      const t = side * 7.8, edge = rw / 2 + 0.9;
      g.position.set(p.x + p.lx * t + p.tx * edge * side, y + 0.05, p.z + p.lz * t + p.tz * edge * side);
      g.rotation.y = rot + (side > 0 ? 0 : Math.PI);
      ch.meshes.push(g); gates.push(arm);
    }
    // guard house (pos jaga)
    const gh = new GB(); gh.box(0, 1.3, 0, 2.4, 2.6, 2.4, col('#f2f2f2')); gh.box(0, 2.7, 0, 2.9, 0.2, 2.9, col('#2f5f9f')); gh.box(0, 1.6, 1.22, 1.4, 0.8, 0.05, col('#40505a'));
    const ghm = new THREE.Mesh(gh.build(), this.matVC);
    ghm.position.set(p.x + p.lx * 10 + p.tx * 7, y, p.z + p.lz * 10 + p.tz * 7); ghm.rotation.y = rot; ghm.castShadow = true; ch.meshes.push(ghm);
    const dyn = { s: x.s, chunk: ch.i, x, gates, lamps, t: 0, update: (Wd) => {
      const closed = x.closed || 0; // 0..1 set by game mode
      for (const a of gates) a.rotation.set((1 - closed) * Math.PI * 0.47, 0, 0);
      const on = closed > 0.01 || x.warning;
      const ph = Math.floor(performance.now() / 450) % 2;
      lamps.forEach((l, k) => l.material.color.setHex(on && (k % 2) === ph ? 0xff2a1a : 0x2a0505));
    } };
    W.dyn.push(dyn);
  }
  buildSignal(ch, W, sg, yfn) {
    const path = W.path, p = path.at(sg.s), rot = Math.atan2(p.tx, p.tz);
    const g = new THREE.Group();
    const pole = new GB(); pole.cyl(0, 0, 0, 0.09, 4.4, 6, col('#d8d8d8')); pole.box(0, 4.7, 0, 0.42, 1.3, 0.3, col('#1a1a1a'));
    pole.box(0, 4.0, -0.12, 0.6, 0.06, 0.6, col('#1a1a1a'));
    const gp = new THREE.Mesh(pole.build(), this.matVC); g.add(gp);
    // target board behind the head (white with black border)
    const tb = new GB(); tb.box(0, 4.7, -0.18, 0.75, 1.6, 0.04, col('#f2f2f2')); g.add(new THREE.Mesh(tb.build(), this.matVC));
    const lamps = {};
    [['g', 5.08, 0x00ff66], ['y', 4.7, 0xffc400], ['r', 4.32, 0xff2200]].forEach(([k, yy, c]) => {
      const m = new THREE.Mesh(new THREE.CircleGeometry(0.13, 14), new THREE.MeshBasicMaterial({ color: 0x111111 }));
      m.position.set(0, yy, 0.16); g.add(m); lamps[k] = { m, c };
    });
    // place on the left of the track it controls, facing approaching trains
    const dd = sg.track > 0 ? TRACK + 2.1 : -(TRACK + 2.1);
    g.position.set(p.x + p.lx * dd, yfn(sg.s) + 0.3, p.z + p.lz * dd);
    g.rotation.y = sg.track > 0 ? rot + Math.PI : rot; // face toward oncoming (our trains come from -s)
    // label plate
    if (sg.label) {
      const tex = this.signTexture('sig_' + sg.label, sg.label, { bg: '#ffffff', fg: '#000', w: 256, h: 96 });
      const pl = new THREE.Mesh(new THREE.PlaneGeometry(0.6, 0.22), new THREE.MeshBasicMaterial({ map: tex })); pl.position.set(0, 3.6, 0.1); g.add(pl);
    }
    ch.meshes.push(g);
    W.dyn.push({ s: sg.s, chunk: ch.i, update: () => {
      const a = sg.aspect || 'r';
      for (const k of ['g', 'y', 'r']) lamps[k].m.material.color.setHex(k === a ? lamps[k].c : 0x151515);
    } });
  }
  buildBoard(ch, W, b, yfn) {
    const path = W.path, p = path.at(b.s), rot = Math.atan2(p.tx, p.tz);
    let tex;
    if (b.type === 'speed') tex = this.signTexture('spd' + b.v, String(b.v), { bg: '#ffffff', fg: '#111', w: 128, h: 128, border: '#d71920', size: 64 });
    else if (b.type === 's35') tex = this.signTexture('s35', 'S35', { bg: '#ffffff', fg: '#111', w: 128, h: 128, border: '#111', size: 44 });
    else if (b.type === 'km') tex = this.signTexture('km' + b.text, b.text, { bg: '#ffffff', fg: '#111', w: 160, h: 96 });
    else tex = this.signTexture('t_' + b.text, b.text, { bg: '#f2c418', fg: '#111', w: 256, h: 128 });
    const g = new THREE.Group();
    const m = new THREE.Mesh(new THREE.PlaneGeometry(0.7, 0.7), new THREE.MeshLambertMaterial({ map: tex })); m.position.y = 2.4; m.position.z = 0.03; g.add(m);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 2.4, 6), this.matVC); pole.position.y = 1.2; g.add(pole);
    const dd = TRACK + 2.2;
    g.position.set(p.x + p.lx * dd, yfn(b.s) + 0.3, p.z + p.lz * dd); g.rotation.y = rot + Math.PI;
    ch.meshes.push(g);
  }
}
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
function mergeGeo(parts) { return mergeGeometries(parts); }
