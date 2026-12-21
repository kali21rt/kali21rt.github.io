// Streaming world along a route: instanced pools, world-aligned ground tiles with
// paddy fields, land-use zoning, building/tree scatter, distant mountains.
import * as THREE from 'three';
import { A, paintMat, glowMaterial, lightPoolMaterial } from './assets.js';
import * as M from './models.js';
import { rng, hash2, fbm, clamp, smooth, lerp } from './util.js';
import { makeGroundTex, makePaddyTex, makeFacadeAtlas, FACADE } from './tex.js';
import { GB, col } from './geo.js';

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _e = new THREE.Euler(), _c = new THREE.Color();
const UP = new THREE.Vector3(0, 1, 0);

// ---------- instanced pool ----------
export class Pool {
  constructor(scene, name, geo, mat, cap, o = {}) {
    this.name = name; this.cap = cap;
    const m = this.mesh = new THREE.InstancedMesh(geo, mat, cap);
    m.count = 0; m.frustumCulled = false; m.castShadow = !!o.shadow; m.receiveShadow = o.receive !== false;
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    if (o.color) { m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3), 3); m.instanceColor.setUsage(THREE.DynamicDrawUsage); }
    if (o.tile) { this.tile = new THREE.InstancedBufferAttribute(new Float32Array(cap), 1); this.tile.setUsage(THREE.DynamicDrawUsage); geo.setAttribute('aTile', this.tile); }
    m.name = name;
    scene.add(m);
    this.lists = new Map();
  }
  rebuild(keys) {
    const m = this.mesh; let n = 0;
    const arr = m.instanceMatrix.array, carr = m.instanceColor ? m.instanceColor.array : null, tarr = this.tile ? this.tile.array : null;
    for (const k of keys) {
      const L = this.lists.get(k); if (!L) continue;
      const cnt = Math.min(L.n, this.cap - n); if (cnt <= 0) break;
      arr.set(L.m.subarray(0, cnt * 16), n * 16);
      if (carr && L.c) carr.set(L.c.subarray(0, cnt * 3), n * 3);
      if (tarr && L.t) tarr.set(L.t.subarray(0, cnt), n);
      n += cnt;
    }
    m.count = n;
    m.instanceMatrix.needsUpdate = true; m.instanceMatrix.clearUpdateRanges();
    if (carr) m.instanceColor.needsUpdate = true;
    if (tarr) this.tile.needsUpdate = true;
  }
}
// collects instances for one chunk
export class Batch {
  constructor() { this.map = new Map(); }
  add(pool, x, y, z, rotY, sx = 1, sy = sx, sz = sx, color = null, tile = 0) {
    let L = this.map.get(pool);
    if (!L) { L = { n: 0, m: new Float32Array(64 * 16), c: new Float32Array(64 * 3), t: new Float32Array(64) }; this.map.set(pool, L); }
    if (L.n * 16 >= L.m.length) { const g = (a, k) => { const b = new Float32Array(a.length * 2); b.set(a); return b; }; L.m = g(L.m); L.c = g(L.c); L.t = g(L.t); }
    _e.set(0, rotY, 0); _q.setFromEuler(_e); _p.set(x, y, z); _s.set(sx, sy, sz);
    _m.compose(_p, _q, _s); _m.toArray(L.m, L.n * 16);
    if (color !== null) { _c.set(color); L.c[L.n * 3] = _c.r; L.c[L.n * 3 + 1] = _c.g; L.c[L.n * 3 + 2] = _c.b; }
    else { L.c[L.n * 3] = 1; L.c[L.n * 3 + 1] = 1; L.c[L.n * 3 + 2] = 1; }
    L.t[L.n] = tile;
    L.n++;
  }
  addMatrix(pool, mat, color = null) {
    let L = this.map.get(pool);
    if (!L) { L = { n: 0, m: new Float32Array(64 * 16), c: new Float32Array(64 * 3), t: new Float32Array(64) }; this.map.set(pool, L); }
    if (L.n * 16 >= L.m.length) { const g = (a) => { const b = new Float32Array(a.length * 2); b.set(a); return b; }; L.m = g(L.m); L.c = g(L.c); L.t = g(L.t); }
    mat.toArray(L.m, L.n * 16);
    if (color !== null) { _c.set(color); L.c[L.n * 3] = _c.r; L.c[L.n * 3 + 1] = _c.g; L.c[L.n * 3 + 2] = _c.b; } else { L.c[L.n * 3] = L.c[L.n * 3 + 1] = L.c[L.n * 3 + 2] = 1; }
    L.n++;
  }
}

// ---------- land-use zones ----------
// type params: front building row, back-fill density, trees, paddy share
export const ZT = {
  kota: { front: 'ruko', frontP: 0.92, floors: [2, 2, 2, 3, 3], back: 0.86, depth: 420, tree: 0.16, tower: 0.004, paddy: 0, ground: '#a59d8a' },
  metro: { front: 'ruko', frontP: 0.95, floors: [2, 3, 3, 4], back: 0.9, depth: 460, tree: 0.1, tower: 0.03, paddy: 0, ground: '#a8a090' },
  kotaPinggir: { front: 'mix', frontP: 0.7, floors: [2, 2, 3], back: 0.62, depth: 320, tree: 0.3, tower: 0.006, paddy: 0.12, ground: '#97967a' },
  desa: { front: 'houses', frontP: 0.45, floors: [2], back: 0.42, depth: 260, tree: 0.75, tower: 0, paddy: 0.45, ground: '#7f8a5a' },
  sawah: { front: 'none', frontP: 0.04, floors: [2], back: 0.0, depth: 0, tree: 0.2, tower: 0, paddy: 1, ground: '#7a8f4a' },
  industri: { front: 'factory', frontP: 0.6, floors: [2], back: 0.3, depth: 300, tree: 0.2, tower: 0, paddy: 0.1, ground: '#9a9280' },
  bandara: { front: 'none', frontP: 0, floors: [2], back: 0, depth: 0, tree: 0.05, tower: 0, paddy: 0, ground: '#8f9a68', airport: true },
  hutan: { front: 'none', frontP: 0.05, floors: [2], back: 0.05, depth: 120, tree: 1.6, tower: 0, paddy: 0, ground: '#5d7040' },
};

const WALLS = ['#efe9dc', '#f3efe4', '#e6d9b8', '#d8e2d0', '#e9cfae', '#d4dde4', '#f2e2b6', '#e2c2a6', '#cfd8c0', '#f4dcc4', '#ffffff', '#dcd3c0', '#bfd5d0', '#e8d5e0', '#f0e6a8'];
const LEAF = ['#4f7a2a', '#5a8a30', '#3f6a24', '#6a9136', '#4a7d3a', '#557b2e', '#3a6630', '#66903a'];

export class World {
  constructor(engine, route, corridor) {
    this.E = engine; this.route = route; this.path = route.path; this.corr = corridor;
    this.scene = engine.scene; this.q = engine.q;
    this.C = 100; // chunk length
    this.chunks = new Map(); this.tiles = new Map();
    this.queue = []; this.dyn = [];
    this.seed = route.seed || 1;
    this.density = this.q.density;
    this.ahead = route.kind === 'rail' ? this.q.far * 0.85 : this.q.far * 0.6;
    this.behind = route.kind === 'rail' ? 380 : 260;
    this.lat = route.kind === 'rail' ? 900 : 650;
    this.lastKey = '';
    this.initMaterials();
    this.initPools();
    this.initFar();
    this.initMountains();
    corridor.attach(this);
  }
  initMaterials() {
    const E = this.E;
    this.mat = {};
    this.mat.house = paintMat({ tint: 0 });
    this.mat.leaf = paintMat({ tint: 0 });
    this.mat.leafQ = paintMat({ tint: 0 });
    this.mat.vc = paintMat({ tint: 0 });
    this.mat.tint = paintMat({ tint: 1 });
    // ruko facade: atlas tile per instance via aTile attribute; faces with uv<0 are vertex-coloured walls
    const atlas = this.facadeTex = makeFacadeAtlas();
    const fm = this.mat.facade = new THREE.MeshLambertMaterial({ vertexColors: true, map: atlas, emissive: 0xffffff, emissiveMap: atlas.userData.night, emissiveIntensity: 0 });
    fm.userData.dayGlow = 0; fm.userData.nightGlow = 1.0; this.E.nightMats.push(fm);
    fm.onBeforeCompile = (sh) => {
      sh.vertexShader = 'attribute float aTile;\nvarying float vNoTex;\n' + sh.vertexShader
        .replace('#include <uv_vertex>', `#include <uv_vertex>
          vNoTex = uv.x < -0.5 ? 1.0 : 0.0;
          float col_ = mod(aTile, ${FACADE.cols}.0), row_ = floor(aTile / ${FACADE.cols}.0);
          vMapUv = vec2((col_ + clamp(uv.x,0.,1.)) / ${FACADE.cols}.0, 1.0 - (row_ + 1.0 - clamp(uv.y,0.,1.)) / ${FACADE.rows}.0);
          #ifdef USE_EMISSIVEMAP
            vEmissiveMapUv = vMapUv;
          #endif`)
        .replace('#include <color_vertex>', `vColor = vec3(1.0);
          #ifdef USE_COLOR
            float isPaint = step(0.97, color.r) * step(color.g, 0.03) * step(0.97, color.b);
            vColor = mix(color, instanceColor.xyz, isPaint);
          #endif`);
      sh.fragmentShader = 'varying float vNoTex;\n' + sh.fragmentShader.replace('#include <map_fragment>', `
          #ifdef USE_MAP
            vec4 sampledDiffuseColor = texture2D( map, vMapUv );
            diffuseColor *= mix(sampledDiffuseColor, vec4(1.0), vNoTex);
          #endif`).replace('#include <emissivemap_fragment>', `
          #ifdef USE_EMISSIVEMAP
            vec4 emissiveColor = texture2D( emissiveMap, vEmissiveMapUv );
            totalEmissiveRadiance *= emissiveColor.rgb * (1.0 - vNoTex);
          #endif`);
    };
    fm.customProgramCacheKey = () => 'facade';
    // ground material: vertex colour * detail texture, blended with paddy pattern by aPaddy
    const gt = makeGroundTex(), pt = makePaddyTex();
    const gm = this.mat.ground = new THREE.MeshLambertMaterial({ vertexColors: true });
    gm.userData.U = { tGround: { value: gt }, tPaddy: { value: pt } };
    gm.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, gm.userData.U);
      sh.vertexShader = 'attribute float aPaddy;\nvarying float vPaddy;\nvarying vec2 vW;\n' + sh.vertexShader.replace('#include <worldpos_vertex>', `#include <worldpos_vertex>
        vec4 wp_ = modelMatrix * vec4(transformed, 1.0); vW = wp_.xz; vPaddy = aPaddy;`);
      sh.fragmentShader = 'uniform sampler2D tGround, tPaddy;\nvarying float vPaddy;\nvarying vec2 vW;\n' + sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
        float dg = texture2D(tGround, vW / 9.0).r * 0.55 + texture2D(tGround, vW / 61.0).r * 0.45;
        vec3 pad = texture2D(tPaddy, vW / 190.0 + vec2(0.37, 0.11)).rgb;
        vec3 base = diffuseColor.rgb * (0.55 + 0.7 * dg);
        diffuseColor.rgb = mix(base, pad * (0.8 + 0.35 * dg), clamp(vPaddy, 0.0, 1.0));`);
    };
    gm.customProgramCacheKey = () => 'ground';
  }
  // lamp: halo (visible far, night only) + light pool on the ground (near chunks)
  lamp(ch, x, y, z, gy, color = '#ffc77a', size = 2.4, poolR = 7) {
    if (y !== null && size > 0.05) ch.always.add(this.pools.glow, x, y, z, 0, size, size, size, color);
    if (poolR > 0 && gy !== null) ch.near.add(this.pools.lpool, x, gy + 0.07, z, 0, poolR * 2, 1, poolR * 2, color);
  }
  initPools() {
    const S = this.scene, d = this.density;
    const P = this.pools = {};
    P.glow = new Pool(S, 'glow', new THREE.PlaneGeometry(1, 1), glowMaterial(), 6000, { color: true });
    P.glow.mesh.renderOrder = 5;
    const lq = new THREE.PlaneGeometry(1, 1); lq.rotateX(-Math.PI / 2);
    P.lpool = new Pool(S, 'lpool', lq, lightPoolMaterial(), 3000, { color: true });
    P.lpool.mesh.renderOrder = 4;
    const mk = (name, geo, mat, cap, o) => (P[name] = new Pool(S, name, geo, mat, Math.ceil(cap), o));
    const g = A.geo;
    // buildings (near detail)
    mk('houseA', M.houseA(), this.mat.house, 2500 * d, { color: true, shadow: true });
    mk('houseB', M.houseB(), this.mat.house, 2500 * d, { color: true, shadow: true });
    mk('houseC', M.houseC(), this.mat.house, 1200 * d, { color: true, shadow: true });
    mk('houseD', M.houseD(), this.mat.house, 1500 * d, { color: true, shadow: true });
    mk('joglo', M.joglo(), this.mat.house, 60, { color: true, shadow: true });
    mk('ruko2', M.ruko(2), this.mat.facade, 1600 * d, { color: true, tile: true, shadow: true });
    mk('ruko3', M.ruko(3), this.mat.facade, 1000 * d, { color: true, tile: true, shadow: true });
    mk('ruko4', M.ruko(4), this.mat.facade, 400 * d, { color: true, tile: true, shadow: true });
    mk('mosque', M.mosque(), this.mat.house, 60, { color: true, shadow: true });
    mk('warung', M.warung(), this.mat.vc, 300, { shadow: true });
    mk('factory', M.factory(), this.mat.house, 120, { color: true, shadow: true });
    mk('tower10', M.tower(10), this.mat.house, 80, { color: true, shadow: true });
    mk('tower18', M.tower(18), this.mat.house, 50, { color: true, shadow: true });
    mk('kiosk', M.kioskGreen(), this.mat.vc, 200, {});
    mk('billboard', M.billboard(), this.mat.house, 120, { color: true });
    for (const k of ['bld_apt_a', 'bld_apt_b', 'bld_apt_c', 'bld_apt_d']) if (g[k]) mk(k, g[k], this.mat.tint, 60, { color: true, shadow: true });
    for (const k of ['k_building-small-a', 'k_building-small-b', 'k_building-small-c', 'k_building-small-d', 'k_building-garage'])
      if (g[k]) mk(k, g[k], A.kmats[A.geoMat[k]], 500 * d, { shadow: true });
    // LOD buildings: simple box + roof
    const lodH = new GB(); lodH.box(0, 1.6, 0, 7, 3.2, 8, M.PAINT); lodH.pyr(0, 3.2, 0, 8.2, 2.5, 2.0, col('#94482c'));
    mk('lodHouse', lodH.build(), this.mat.house, 16000 * d, { color: true });
    const lodR = new GB(); lodR.box(0, 0.5, 0, 1, 1, 1, M.PAINT);
    mk('lodBox', lodR.build(), this.mat.house, 6000 * d, { color: true });
    // vegetation
    for (const k of ['tree1', 'tree2', 'tree3', 'tree4']) mk(k, g[k], this.mat.leafQ, 2200 * d, { color: true, shadow: true });
    mk('palm', M.palm(1), this.mat.leaf, 3500 * d, { color: true, shadow: true });
    mk('palm2', M.palm(2), this.mat.leaf, 2500 * d, { color: true, shadow: true });
    mk('banana', M.banana(), this.mat.leaf, 2500 * d, { color: true });
    for (const k of ['bush1', 'bush2', 'bush3']) mk(k, g[k], this.mat.leafQ, 1500 * d, { color: true });
    const lt = new GB(); lt.cyl(0, 0, 0, 0.25, 3, 5, col('#5a4632')); lt.pyr(0, 2.2, 0, 4.2, 1.2, 4.5, M.PAINT);
    mk('lodTree', lt.build(), this.mat.leaf, 26000 * d, { color: true });
    // street furniture
    mk('pole', M.pole(), this.mat.vc, 1500, {});
    if (g.streetlight1) mk('streetlight1', g.streetlight1, this.mat.vc, 900, { shadow: true });
    if (g.streetlight2) mk('streetlight2', g.streetlight2, this.mat.vc, 600, { shadow: true });
  }
  initFar() {
    const far = this.far = new THREE.Mesh(new THREE.PlaneGeometry(60000, 60000).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ color: new THREE.Color('#6f7f4a') }));
    far.receiveShadow = false; this.scene.add(far);
  }
  initMountains() {
    const list = this.route.mountains || [];
    const mat = new THREE.MeshLambertMaterial({ vertexColors: true, fog: true });
    this.mtnMat = mat;
    this.mtns = [];
    for (const mt of list) {
      const geo = new THREE.CylinderGeometry(mt.top || 120, mt.r, mt.h, 48, 10, true);
      geo.translate(0, mt.h / 2, 0);
      const pos = geo.attributes.position, colr = new Float32Array(pos.count * 3);
      const R = rng(mt.seed || 3);
      const c1 = new THREE.Color(mt.c1 || '#4f6a3e'), c2 = new THREE.Color(mt.c2 || '#7a7468');
      for (let i = 0; i < pos.count; i++) {
        let x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
        const a = Math.atan2(z, x), t = y / mt.h;
        const ridge = fbm(a * 3 + 10, t * 4, 4, mt.seed || 3);
        const rr = 1 + (ridge - 0.5) * 0.35 * (1 - t * 0.6) + Math.pow(Math.abs(Math.sin(a * 7 + ridge * 4)), 6) * 0.08;
        x *= rr; z *= rr;
        // concave volcano profile
        const prof = Math.pow(t, 0.75);
        y = mt.h * prof * (0.92 + ridge * 0.16);
        pos.setXYZ(i, x, y, z);
        const cc = c1.clone().lerp(c2, smooth(0.45, 0.95, t) + (ridge - 0.5) * 0.3);
        colr[i * 3] = cc.r; colr[i * 3 + 1] = cc.g; colr[i * 3 + 2] = cc.b;
      }
      geo.setAttribute('color', new THREE.BufferAttribute(colr, 3));
      geo.computeVertexNormals();
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(mt.x, (mt.y0 || 0) - 40, mt.z);
      this.E.bg.add(mesh); this.mtns.push(mesh);
      if (mt.plume) { // Merapi's gentle steam
        const pm = new THREE.MeshBasicMaterial({ color: 0xf2f2f2, transparent: true, opacity: 0.35, depthWrite: false, fog: true });
        for (let k = 0; k < 6; k++) { const s = new THREE.Mesh(new THREE.SphereGeometry(220 + k * 60, 10, 8), pm); s.position.set(mt.x + k * 140, mt.h + 120 + k * 90, mt.z - k * 60); s.scale.y = 0.6; this.E.bg.add(s); }
      }
    }
    // atmospheric haze for the background scene
    this.E.bg.fog = new THREE.Fog(0xc4d4e0, 2000, 60000);
  }

  // ---------- land use ----------
  zone(s, side) {
    const zs = this.route.zones;
    let z = zs[0];
    for (const q of zs) if (s >= q.s0) z = q; else break;
    const t = side > 0 ? (z.L || z.t) : (z.R || z.t);
    return ZT[t] ? t : 'desa';
  }
  // landuse at world point given its (s,d) : 'urban' | 'village' | 'paddy' | 'open' | 'forest'
  landUse(x, z, s, d) {
    const side = d >= 0 ? 1 : -1, zt = ZT[this.zone(s, side)], ad = Math.abs(d);
    if (zt.airport) return 'open';
    const n = fbm(x / 340 + 31, z / 340 - 17, 3, this.seed);
    const n2 = fbm(x / 120 - 5, z / 120 + 8, 2, this.seed + 3);
    if (zt === ZT.hutan) return n2 > 0.35 ? 'forest' : 'open';
    if (zt.paddy >= 1) { // fields with village islands
      if (n > 0.6 + smooth(200, 900, ad) * -0.05) return 'village';
      return n2 > 0.86 ? 'open' : 'paddy';
    }
    const depth = zt.depth * (0.8 + n * 0.5);
    if (ad < depth) {
      if (zt.paddy > 0 && n < zt.paddy * 0.6 && ad > 60) return 'paddy';
      return zt.back > 0.6 ? 'urban' : 'village';
    }
    // beyond zone depth: villages scattered among fields
    if (n > 0.55) return 'village';
    return zt.paddy > 0.05 || n2 < 0.6 ? 'paddy' : 'open';
  }
  groundY(x, z, s) {
    const base = this.path.y(s);
    const amp = this.route.hills || 0;
    if (!amp) return base - 0.05;
    const pr = this.path.project(x, z, s, 600);
    const t = smooth(40, 700, Math.abs(pr.d));
    return base + (fbm(x / 700, z / 700, 3, 9) - 0.45) * amp * t - 0.05;
  }

  // ---------- streaming ----------
  update(sPlayer, cam) {
    this.sPlayer = sPlayer;
    const C = this.C, L = this.path.length;
    const i0 = Math.max(0, Math.floor((sPlayer - this.behind) / C)), i1 = Math.min(Math.floor(L / C), Math.floor((sPlayer + this.ahead) / C));
    // queue missing chunks (nearest first)
    const want = [];
    for (let i = i0; i <= i1; i++) if (!this.chunks.has(i)) want.push(i);
    want.sort((a, b) => Math.abs(a * C - sPlayer) - Math.abs(b * C - sPlayer));
    this.queue = want;
    // unload far chunks
    let changed = false;
    for (const [i, ch] of this.chunks) if (i < i0 - 1 || i > i1 + 1) { this.unloadChunk(i, ch); changed = true; }
    // tiles (recomputed every 25 m of travel)
    const T = 200;
    if (this.tileS !== undefined && Math.abs(this.tileS - sPlayer) < 25 && !changed) { this.genStep(changed, sPlayer, cam); return; }
    this.tileS = sPlayer;
    const need = new Set();
    for (let s = Math.max(0, sPlayer - this.behind); s <= Math.min(L, sPlayer + this.ahead); s += 60) {
      const p = this.path.at(s);
      const latR = s < sPlayer + 900 ? this.lat : this.lat * 0.6;
      for (let dd = -latR; dd <= latR; dd += 100) {
        const x = p.x + p.lx * dd, z = p.z + p.lz * dd;
        need.add(Math.floor(x / T) + ',' + Math.floor(z / T));
      }
    }
    for (const [k, t] of this.tiles) if (!need.has(k)) { this.scene.remove(t); t.geometry.dispose(); this.tiles.delete(k); }
    this.tileQueue = [...need].filter(k => !this.tiles.has(k));
    this.tileNeed = need;
    const pc = this.path.at(sPlayer);
    this.tileQueue.sort((a, b) => { const [ax, az] = a.split(',').map(Number), [bx, bz] = b.split(',').map(Number); return Math.hypot(ax * T + 100 - pc.x, az * T + 100 - pc.z) - Math.hypot(bx * T + 100 - pc.x, bz * T + 100 - pc.z); });
    this.genStep(changed, sPlayer, cam);
  }
  genStep(changed, sPlayer, cam) {
    const L = this.path.length;
    // time-sliced generation
    const t0 = performance.now(), budget = this.budget ?? 7;
    let made = 0;
    while (performance.now() - t0 < budget && (this.queue.length || this.tileQueue.length)) {
      if (this.queue.length && (made % 2 === 0 || !this.tileQueue.length)) { const i = this.queue.shift(); this.loadChunk(i); changed = true; }
      else if (this.tileQueue.length) this.makeTile(this.tileQueue.shift());
      made++;
    }
    // re-bin pools on change or LOD shift
    const key = Math.floor(sPlayer / 150);
    if (changed || key !== this.lastKey) { this.lastKey = key; this.rebuildPools(); }
    // far plane
    let ymin = Infinity; for (let s = sPlayer - 300; s < sPlayer + 2500; s += 250) ymin = Math.min(ymin, this.path.y(clamp(s, 0, L)));
    this.far.position.set(Math.round(cam.x / 100) * 100, ymin - 2.5, Math.round(cam.z / 100) * 100);
    // dynamic objects near the player
    for (const d of this.dyn) if (d.update && Math.abs(d.s - sPlayer) < 1500) d.update(this);
  }
  pending() { return this.queue.length + (this.tileQueue ? this.tileQueue.length : 0); }
  rebuildPools() {
    const sP = this.sPlayer ?? 0;
    const keysNear = [], keysFar = [];
    for (const [i, ch] of this.chunks) { const dist = Math.abs((i + 0.5) * this.C - sP); (dist < 650 ? keysNear : keysFar).push(i); }
    // each chunk stores near/far variants under keys i and 'f'+i
    for (const name in this.pools) {
      const pool = this.pools[name];
      const keys = [];
      for (const i of keysNear) keys.push(i, 'a' + i);
      for (const i of keysFar) keys.push('f' + i, 'a' + i);
      pool.rebuild(keys);
    }
  }
  unloadChunk(i, ch) {
    for (const m of ch.meshes) { this.scene.remove(m); m.geometry?.dispose?.(); }
    for (const name in this.pools) { const L = this.pools[name].lists; L.delete(i); L.delete('f' + i); L.delete('a' + i); }
    this.dyn = this.dyn.filter(d => d.chunk !== i);
    ch.dispose && ch.dispose();
    this.chunks.delete(i);
  }
  loadChunk(i) {
    const C = this.C, s0 = i * C, s1 = Math.min(this.path.length, s0 + C);
    const near = new Batch(), far = new Batch(), always = new Batch();
    const ch = { i, s0, s1, meshes: [], near, far, always };
    this.chunks.set(i, ch);
    // corridor (rail/road) first, it registers exclusion info
    this.corr.buildChunk(ch, this);
    this.scatter(ch);
    for (const [pool, L] of near.map) pool.lists.set(i, L);
    for (const [pool, L] of far.map) pool.lists.set('f' + i, L);
    for (const [pool, L] of always.map) pool.lists.set('a' + i, L);
    for (const m of ch.meshes) this.scene.add(m);
  }

  // ---------- scatter buildings & vegetation ----------
  scatter(ch) {
    const P = this.pools, path = this.path, R = rng((ch.i + 1) * 7919 + this.seed * 104729);
    const dens = this.density;
    const p = {}, near = ch.near, far = ch.far, always = ch.always;
    const corr = this.corr;
    const place = (pool, s, d, face, scale = 1, color = null, tile = 0, lodPool = null, lodScale = null, far2 = null) => {
      path.at(s, p);
      const x = p.x + p.lx * d, z = p.z + p.lz * d;
      // validate against corridor (inner curves / other corridor parts)
      const pr = path.project(x, z, s, 250);
      if (corr.blocked(pr.s, pr.d, Math.abs(d))) return false;
      const y = this.groundY(x, z, s);
      let rot = 0;
      if (face === 'path') rot = Math.atan2(-p.lx * Math.sign(d), -p.lz * Math.sign(d));
      else rot = face;
      near.add(pool, x, y, z, rot, scale, scale, scale, color, tile);
      if (lodPool) (far2 || far).add(lodPool, x, y + (lodScale?.y0 || 0), z, rot, lodScale?.x || scale, lodScale?.y || scale, lodScale?.z || scale, color);
      else (far2 || far).add(pool, x, y, z, rot, scale, scale, scale, color, tile);
      return true;
    };
    const wall = () => WALLS[Math.floor(R() * WALLS.length)];
    const leaf = () => LEAF[Math.floor(R() * LEAF.length)];
    for (const side of [1, -1]) {
      const zname = this.zone((ch.s0 + ch.s1) / 2, side), zt = ZT[zname];
      // 1) frontage row
      const clear = corr.frontage(ch.s0, side);
      let s = ch.s0 + R() * 3;
      while (s < ch.s1 && zt.front !== 'none') {
        const c0 = corr.frontage(s, side);
        if (c0 === null) { s += 8; continue; }
        path.at(s, p);
        const lu = this.landUse(p.x + p.lx * side * (c0 + 8), p.z + p.lz * side * (c0 + 8), s, side * (c0 + 8));
        if (lu === 'paddy' || lu === 'open' || R() > zt.frontP) { s += 6 + R() * 10; continue; }
        if (zt.front === 'ruko' || (zt.front === 'mix' && R() < 0.55)) {
          const fl = zt.floors[Math.floor(R() * zt.floors.length)];
          const pool = fl >= 4 ? P.ruko4 : fl === 3 ? P.ruko3 : P.ruko2;
          const n = 2 + Math.floor(R() * 6), w = 4.6;
          const colr = wall();
          for (let k = 0; k < n && s < ch.s1; k++) {
            const tile = Math.floor(R() * FACADE.cols * FACADE.rows);
            place(pool, s + w / 2, side * (c0 + 7.4), 'path', 1, colr, tile, P.lodBox, { x: 4.6, y: fl * 3.6 + 0.8, z: 14 });
            s += w;
          }
          s += 1 + R() * 3;
        } else if (zt.front === 'factory') {
          place(P.factory, s + 18, side * (c0 + 24), 'path', 1, wall(), 0, P.lodBox, { x: 30, y: 9, z: 40 });
          s += 40 + R() * 20;
        } else {
          const r = R();
          if (r < 0.08) { place(P.warung, s + 3, side * (c0 + 3), 'path'); s += 7; }
          else if (r < 0.12 && P['k_building-small-a']) { place(P[R.pick(['k_building-small-a', 'k_building-small-b', 'k_building-small-c', 'k_building-small-d'])], s + 5, side * (c0 + 7), 'path', 5.2); s += 12; }
          else { const pool = R.pick([P.houseA, P.houseB, P.houseC, P.houseD]); place(pool, s + 4.5, side * (c0 + 8), 'path', 1, wall(), 0, P.lodHouse); s += 10 + R() * 6; }
        }
      }
      // 2) back fill grid
      const depth = Math.max(zt.depth, 0);
      const d0 = (clear ?? 12) + (zt.front === 'none' ? 4 : 22);
      const cellS = zt === ZT.kota ? 12 : 15, cellD = zt === ZT.kota ? 15 : 17;
      const maxD = Math.max(depth, 380);
      for (let dd = d0; dd < maxD; dd += cellD) {
        const farBand = dd > 160;
        for (let ss = ch.s0; ss < ch.s1; ss += cellS) {
          const sj = ss + R() * cellS * 0.6, dj = dd + R() * cellD * 0.4;
          path.at(sj, p);
          const x = p.x + p.lx * side * dj, z = p.z + p.lz * side * dj;
          const lu = this.landUse(x, z, sj, side * dj);
          const r = R();
          if (lu === 'urban' || lu === 'village') {
            const pBuild = (lu === 'urban' ? Math.max(zt.back, 0.55) : 0.42) * dens;
            if (r < pBuild) {
              const tr = R();
              if (zt.tower && tr < zt.tower && dd > 40) place(R() < 0.6 ? P.tower10 : P.tower18, sj, side * dj, 'path', 1, R.pick(['#d8dde2', '#c9c2b4', '#e8e4da', '#9fb0bf', '#d6cbb4']), 0, P.lodBox, { x: 22, y: R() < 0.6 ? 34 : 61, z: 18 });
              else if (tr < 0.012) place(P.mosque, sj, side * dj, 'path', 1, '#f2efe6', 0, P.lodBox, { x: 14, y: 12, z: 14 });
              else if (tr < 0.02 && lu === 'village') place(P.joglo, sj, side * dj, R() * 6.28, 1, wall(), 0, P.lodHouse, { x: 1.3, y: 1.4, z: 1.3 });
              else if (lu === 'urban' && tr < 0.3 && zt === ZT.kota) { const fl = R.pick([2, 3]); place(fl === 3 ? P.ruko3 : P.ruko2, sj, side * dj, 'path', 1, wall(), Math.floor(R() * 32), P.lodBox, { x: 4.6, y: fl * 3.6 + 0.8, z: 14 }); }
              else if (tr < 0.05 && P.bld_apt_a && zt === ZT.kota) place(P[R.pick(['bld_apt_a', 'bld_apt_b', 'bld_apt_c', 'bld_apt_d'])], sj, side * dj, 'path', 1, R.pick(['#ffffff', '#f0e8d8', '#e8eef0']), 0, P.lodBox, { x: 12, y: 16, z: 12 });
              else {
                const pool = R.pick([P.houseA, P.houseB, P.houseA, P.houseB, P.houseC, P.houseD]);
                const rot = R() < 0.6 ? 'path' : R.pick([0, Math.PI / 2, Math.PI, -Math.PI / 2]) + path.heading(sj);
                if (farBand) always.add(P.lodHouse, x, this.groundY(x, z, sj), z, typeof rot === 'number' ? rot : path.heading(sj), 1, 1, 1, wall());
                else place(pool, sj, side * dj, rot, 1, wall(), 0, P.lodHouse);
              }
            } else if (r < pBuild + zt.tree * 0.5 + (lu === 'village' ? 0.25 : 0)) this.tree(ch, sj, side * dj, R, farBand, leaf);
          } else if (lu === 'paddy') {
            if (r < 0.012 * dens) this.tree(ch, sj, side * dj, R, farBand, leaf, 'palm');
          } else if (lu === 'forest' || lu === 'open') {
            if (r < (lu === 'forest' ? 0.85 : 0.08 + zt.tree * 0.15) * dens) this.tree(ch, sj, side * dj, R, farBand, leaf);
          }
        }
      }
      // 3) far ring (coarse villages and tree clusters)
      for (let dd = maxD; dd < this.lat; dd += 34) {
        for (let ss = ch.s0; ss < ch.s1; ss += 34) {
          const sj = ss + R() * 20, dj = dd + R() * 20;
          path.at(sj, p);
          const x = p.x + p.lx * side * dj, z = p.z + p.lz * side * dj;
          const lu = this.landUse(x, z, sj, side * dj);
          if (lu === 'village' || lu === 'urban') {
            const y = this.groundY(x, z, sj);
            const k = R();
            if (k < 0.55 * dens) always.add(P.lodHouse, x, y, z, R() * 6.3, 1.1, 1, 1.1, wall());
            if (k > 0.35) always.add(P.lodTree, x + R() * 14 - 7, y, z + R() * 14 - 7, R() * 6.3, 1.2 + R() * 0.8, 1.2 + R(), 1.2 + R() * 0.8, leaf());
            if (k > 0.75) always.add(P.lodTree, x + R() * 14 - 7, y, z + R() * 14 - 7, R() * 6.3, 1.5, 1.6, 1.5, leaf());
          } else if (lu === 'forest') {
            always.add(P.lodTree, x, this.groundY(x, z, sj), z, R() * 6.3, 1.6, 2, 1.6, leaf());
          } else if (lu === 'paddy' && R() < 0.05) {
            always.add(P.lodTree, x, this.groundY(x, z, sj), z, R() * 6.3, 0.9, 2.2, 0.9, '#5e7d30');
          }
        }
      }
    }
  }
  tree(ch, s, d, R, farBand, leaf, kind) {
    const P = this.pools, p = this.path.at(s), x = p.x + p.lx * d, z = p.z + p.lz * d;
    const pr = this.path.project(x, z, s, 250);
    if (this.corr.blocked(pr.s, pr.d, Math.abs(d), true)) return;
    const y = this.groundY(x, z, s);
    const r = R(), sc = 0.8 + R() * 0.5, rot = R() * 6.283;
    if (farBand) { ch.always.add(P.lodTree, x, y, z, rot, 1.2 * sc, 1.4 * sc, 1.2 * sc, leaf()); return; }
    let pool;
    if (kind === 'palm' || r < 0.34) pool = R() < 0.5 ? P.palm : P.palm2;
    else if (r < 0.5) pool = P.banana;
    else if (r < 0.62) pool = P[R.pick(['bush1', 'bush2', 'bush3'])];
    else pool = P[R.pick(['tree1', 'tree2', 'tree3', 'tree4'])];
    ch.near.add(pool, x, y, z, rot, sc, sc, sc, leaf());
    ch.far.add(P.lodTree, x, y, z, rot, 1.2 * sc, 1.4 * sc, 1.2 * sc, leaf());
  }

  // ---------- ground tiles ----------
  makeTile(key) {
    const T = 200, N = 26, [ix, iz] = key.split(',').map(Number);
    const ox = ix * T, oz = iz * T;
    const geo = new THREE.PlaneGeometry(T, T, N - 1, N - 1).rotateX(-Math.PI / 2);
    const pos = geo.attributes.position;
    const colr = new Float32Array(pos.count * 3), pad = new Float32Array(pos.count);
    let hint = -1;
    const cA = new THREE.Color(), cB = new THREE.Color();
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i) + ox + T / 2, z = pos.getZ(i) + oz + T / 2;
      const pr = this.path.project(x, z, hint, hint < 0 ? 400 : 260); hint = pr.s;
      const side = pr.d >= 0 ? 1 : -1;
      const zt = ZT[this.zone(pr.s, side)];
      const lu = this.landUse(x, z, pr.s, pr.d);
      let paddy = 0;
      cA.set(zt.ground);
      if (lu === 'paddy') { paddy = smooth(14, 34, Math.abs(pr.d)); }
      else if (lu === 'village') cA.lerp(cB.set('#6f7f45'), 0.6);
      else if (lu === 'forest') cA.set('#4d6235');
      else if (lu === 'open') cA.lerp(cB.set('#879a55'), 0.6);
      const cc = this.corr.groundColor ? this.corr.groundColor(pr.s, pr.d, cA) : null;
      if (cc) { paddy = 0; }
      const n = fbm(x / 60, z / 60, 2, 4);
      cA.multiplyScalar(0.88 + n * 0.26);
      colr[i * 3] = cA.r; colr[i * 3 + 1] = cA.g; colr[i * 3 + 2] = cA.b; pad[i] = paddy;
      pos.setY(i, this.groundY(x, z, pr.s) - (this.corr.groundDrop ? this.corr.groundDrop(pr.s, pr.d) : 0));
    }
    geo.setAttribute('color', new THREE.BufferAttribute(colr, 3));
    geo.setAttribute('aPaddy', new THREE.BufferAttribute(pad, 1));
    geo.computeVertexNormals();
    const mesh = new THREE.Mesh(geo, this.mat.ground);
    mesh.position.set(ox + T / 2, 0, oz + T / 2);
    mesh.receiveShadow = true;
    this.scene.add(mesh); this.tiles.set(key, mesh);
  }
}
