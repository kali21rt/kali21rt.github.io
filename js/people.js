// Animated people (Quaternius CC0 characters) with outfit colours, hijab variants,
// simple walk-to targets for boarding / alighting, plus a PPKA (station master) figure.
import * as THREE from 'three';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import { A, personMat } from './assets.js';
import { rng } from './util.js';

const SKIN = ['#8d5a3b', '#a06a45', '#7a4a30', '#b07a52', '#6b4128', '#c08a5e'];
const TOPS = ['#ffffff', '#1b4f9c', '#c62828', '#2e7d32', '#f9a825', '#6a1b9a', '#37474f', '#e91e63', '#00838f', '#5d4037', '#9e9e9e', '#ff7043', '#3949ab', '#f5f5dc'];
const BOTTOMS = ['#22252a', '#2b3a55', '#4e342e', '#37474f', '#1a1a1a', '#5d6b7a', '#3e2723'];
const HAIR = ['#151210', '#1d1612', '#0e0c0b', '#2a1d16'];
const HIJAB = ['#f2e6d0', '#1b4f9c', '#7b1f3a', '#2e7d32', '#d8a7b1', '#111111', '#6d4c41', '#c9b27c', '#5c6bc0', '#e57373', '#ffffff'];
const KINDS = ['man_casual', 'man_longsleeve', 'man_suit', 'woman_dress', 'woman_casual'];

export class Crowd {
  constructor(scene, max = 30) {
    this.scene = scene; this.max = max; this.list = []; this.R = rng(99);
    this.hijabGeo = (() => { const g = new THREE.SphereGeometry(0.135, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.62); g.scale(1, 1.15, 1.05); const c = new THREE.CylinderGeometry(0.16, 0.24, 0.22, 12, 1, true); c.translate(0, -0.15, 0); return mergeTwo(g, c); })();
    this.capGeo = new THREE.CylinderGeometry(0.115, 0.12, 0.09, 12); this.capGeo.translate(0, 0.12, 0);
    this.discGeo = new THREE.CircleGeometry(0.11, 14);
    this.tmpV = new THREE.Vector3(); this.tmpQ = new THREE.Quaternion();
  }
  make(o = {}) {
    const R = this.R;
    const kind = o.kind || KINDS[Math.floor(R() * KINDS.length)];
    const src = A.chars[kind]; if (!src) return null;
    const root = SkeletonUtils.clone(src.scene);
    const female = kind.startsWith('woman');
    const colors = { top: o.top || TOPS[Math.floor(R() * TOPS.length)], bottom: o.bottom || BOTTOMS[Math.floor(R() * BOTTOMS.length)], hair: HAIR[Math.floor(R() * HAIR.length)], skin: SKIN[Math.floor(R() * SKIN.length)], shoes: R() < 0.5 ? '#1a1a1a' : '#5b4636' };
    const mat = personMat(colors);
    let head = null;
    root.traverse(c => { if (c.isSkinnedMesh) { c.material = mat; c.castShadow = true; c.frustumCulled = false; } if (c.isBone && c.name === 'Head') head = c; });
    const mixer = new THREE.AnimationMixer(root);
    const clips = {}; for (const cl of src.clips) clips[cl.name] = cl;
    const p = { root, mixer, clips, head, kind, female, acts: {}, state: 'idle', speed: 1.25 + R() * 0.35, target: null, extras: [] };
    const hijab = o.hijab ?? (female && R() < 0.62);
    if (hijab && head) { const hm = new THREE.Mesh(this.hijabGeo, new THREE.MeshLambertMaterial({ color: HIJAB[Math.floor(R() * HIJAB.length)] })); hm.castShadow = true; this.scene.add(hm); p.extras.push({ m: hm, dy: 0.0 }); }
    if (o.ppka && head) { // red cap + green disc (semboyan 40)
      const cap = new THREE.Mesh(this.capGeo, new THREE.MeshLambertMaterial({ color: 0xd01818 })); this.scene.add(cap); p.extras.push({ m: cap, dy: 0.02 });
      const disc = new THREE.Mesh(this.discGeo, new THREE.MeshBasicMaterial({ color: 0x18c040, side: THREE.DoubleSide })); disc.visible = false; this.scene.add(disc); p.disc = disc;
    }
    this.play(p, o.anim || 'Idle', R() * 3);
    this.scene.add(root);
    this.list.push(p);
    return p;
  }
  play(p, name, t0 = 0) {
    const clip = p.clips[name]; if (!clip) return;
    if (p.cur === name) return;
    const a = p.acts[name] || (p.acts[name] = p.mixer.clipAction(clip));
    a.reset(); a.time = t0 % clip.duration; a.play();
    if (p.cur && p.acts[p.cur]) p.acts[p.cur].crossFadeTo(a, 0.25, false);
    p.cur = name;
  }
  place(p, x, y, z, rot) { p.root.position.set(x, y, z); p.root.rotation.y = rot; }
  walkTo(p, x, z, onArrive, run = false) { p.target = { x, z, cb: onArrive }; p.running = run; this.play(p, run ? 'Run' : 'Walk'); }
  remove(p) {
    this.scene.remove(p.root); for (const e of p.extras) this.scene.remove(e.m); if (p.disc) this.scene.remove(p.disc);
    p.root.traverse(c => { if (c.isSkinnedMesh) c.material.dispose(); });
    this.list = this.list.filter(q => q !== p);
  }
  clear() { for (const p of [...this.list]) this.remove(p); }
  update(dt, cam) {
    for (const p of this.list) {
      const far = cam && p.root.position.distanceToSquared(cam) > 160 * 160;
      if (p.target) {
        const dx = p.target.x - p.root.position.x, dz = p.target.z - p.root.position.z, d = Math.hypot(dx, dz);
        const sp = p.speed * (p.running ? 2.2 : 1);
        if (d < 0.25) { const cb = p.target.cb; p.target = null; this.play(p, 'Idle'); cb && cb(p); }
        else { p.root.position.x += dx / d * Math.min(d, sp * dt); p.root.position.z += dz / d * Math.min(d, sp * dt); p.root.rotation.y = Math.atan2(dx, dz); }
      }
      if (!far) p.mixer.update(dt);
      if (p.head && (p.extras.length || p.disc)) {
        p.head.getWorldPosition(this.tmpV); p.head.getWorldQuaternion(this.tmpQ);
        for (const e of p.extras) { e.m.position.copy(this.tmpV); e.m.position.y += e.dy + 0.09; e.m.rotation.set(0, p.root.rotation.y, 0); }
        if (p.disc) {
          p.disc.position.copy(this.tmpV); p.disc.position.y += 0.25;
          const r = p.root.rotation.y; p.disc.position.x += Math.sin(r) * 0.25 + Math.cos(r) * 0.22; p.disc.position.z += Math.cos(r) * 0.25 - Math.sin(r) * 0.22; p.disc.rotation.y = r;
        }
      }
    }
  }
}
function mergeTwo(a, b) {
  const ai = a.index ? a.toNonIndexed() : a, bi = b.index ? b.toNonIndexed() : b;
  const g = new THREE.BufferGeometry();
  for (const k of ['position', 'normal']) {
    const A1 = ai.attributes[k].array, B1 = bi.attributes[k].array, out = new Float32Array(A1.length + B1.length);
    out.set(A1); out.set(B1, A1.length); g.setAttribute(k, new THREE.BufferAttribute(out, 3));
  }
  return g;
}
