// Loads the CC0 model packs (Quaternius, Kenney) and provides shared materials.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export const A = { geo: {}, chars: {}, kmats: {}, geoMat: {}, kenneyTrainMat: null, ready: false };

const FILES = [
  ['q_cars.json', 'static'], ['q_props.json', 'static'], ['q_nature.json', 'static'], ['q_buildings.json', 'static'],
  ...['building-garage', 'building-small-a', 'building-small-b', 'building-small-c', 'building-small-d'].map(n => ['kenney/' + n + '.json', 'kenney']),
  ...['vehicle-motorcycle', 'vehicle-truck-green', 'vehicle-truck-red'].map(n => ['kenney_racing/' + n + '.json', 'kenney']),
  ['q_man_casual.json', 'char'], ['q_man_longsleeve.json', 'char'], ['q_man_suit.json', 'char'], ['q_woman_dress.json', 'char'], ['q_woman_casual.json', 'char'],
];

// Shared night uniforms (set by the engine from the sun elevation)
export const NIGHT = { glow: { value: 0 }, fogD: { value: 0.0004 } };

// Additive camera-facing halo for lamps / vehicle lights (instanced; scale = size, colour = instanceColor)
let _glowTex = null;
function glowTex() {
  if (_glowTex) return _glowTex;
  const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d');
  const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.07, 'rgba(255,255,255,0.9)'); gr.addColorStop(0.2, 'rgba(255,255,255,0.32)'); gr.addColorStop(0.5, 'rgba(255,255,255,0.07)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
  _glowTex = new THREE.CanvasTexture(c); return _glowTex;
}
export function glowMaterial(o = {}) {
  return new THREE.ShaderMaterial({
    uniforms: { uGlow: NIGHT.glow, uFogD: NIGHT.fogD, uTex: { value: glowTex() }, uAlways: { value: o.always ? 1 : 0 }, uGain: { value: o.gain ?? 0.8 } },
    vertexShader: `varying vec2 vUv; varying vec3 vCol; varying float vFade;
      uniform float uFogD;
      void main() {
        vUv = uv;
        vec4 c = modelViewMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
        float s = length(instanceMatrix[0].xyz);
        float d = -c.z;
        c.xy += position.xy * s;
        c.z += s * 0.45;
        gl_Position = projectionMatrix * c;
        #ifdef USE_INSTANCING_COLOR
          vCol = instanceColor;
        #else
          vCol = vec3(1.0);
        #endif
        vFade = exp(-uFogD * uFogD * d * d * 0.35) * smoothstep(1.0, 6.0, d);
      }`,
    fragmentShader: `varying vec2 vUv; varying vec3 vCol; varying float vFade;
      uniform sampler2D uTex; uniform float uGlow, uAlways, uGain;
      void main() {
        float a = texture2D(uTex, vUv).a * vFade * max(uGlow, uAlways) * uGain;
        if (a < 0.003) discard;
        gl_FragColor = vec4(vCol * a, 1.0);
      }`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
  });
}
// flat light pool on the ground under a lamp
export function lightPoolMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: { uGlow: NIGHT.glow, uFogD: NIGHT.fogD },
    vertexShader: `varying vec2 vUv; varying vec3 vCol; varying float vFade; uniform float uFogD;
      void main() { vUv = uv; vec4 mv = modelViewMatrix * instanceMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mv;
        #ifdef USE_INSTANCING_COLOR
          vCol = instanceColor;
        #else
          vCol = vec3(1.0);
        #endif
        vFade = exp(-uFogD * uFogD * mv.z * mv.z * 0.6); }`,
    fragmentShader: `varying vec2 vUv; varying vec3 vCol; varying float vFade; uniform float uGlow;
      void main() { float r = length(vUv - 0.5) * 2.0; float a = 1.0 - smoothstep(0.0, 1.0, r); a = a * a * 0.42 * uGlow * vFade; if (a < 0.003) discard; gl_FragColor = vec4(vCol * a, 1.0); }`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
    polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4,
  });
}

// Material whose vertex colour sentinels are replaced (paint -> instanceColor / uniform).
// Window glass (#3a4650) lights up at night in a random pattern; lamp bulbs glow.
export function paintMat(o = {}) {
  const m = new (o.standard ? THREE.MeshStandardMaterial : THREE.MeshLambertMaterial)({ vertexColors: true, ...(o.params || {}) });
  const tint = o.tint ? 1 : 0;
  m.userData.uPaint = { value: new THREE.Color(o.paint ?? 0xcccccc) };
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uPaint = m.userData.uPaint; sh.uniforms.uNightGlow = NIGHT.glow;
    sh.vertexShader = 'uniform vec3 uPaint;\nvarying float vWin, vLamp;\nvarying vec3 vWinP;\n' + sh.vertexShader.replace('#include <color_vertex>', `
      vColor = vec3(1.0); vWin = 0.0; vLamp = 0.0;
      #ifdef USE_COLOR
        vec3 dW = abs(color - vec3(0.0423, 0.0612, 0.0802)); vWin = step(max(max(dW.x, dW.y), dW.z), 0.004);
        vec3 dL = abs(color - vec3(0.6, 0.26, 0.0)); vLamp = step(max(max(dL.x, dL.y), dL.z), 0.02);
        float isPaint = step(0.97, color.r) * step(color.g, 0.03) * step(0.97, color.b);
        vec3 base = color;
        #ifdef USE_INSTANCING_COLOR
          vColor = mix(base * mix(vec3(1.0), instanceColor.xyz, ${tint}.0), instanceColor.xyz, isPaint);
        #else
          vColor = mix(base, uPaint, isPaint);
        #endif
      #endif
    `).replace('#include <project_vertex>', `#include <project_vertex>
      vec4 wpG = vec4(transformed, 1.0);
      #ifdef USE_INSTANCING
        wpG = instanceMatrix * wpG;
      #endif
      vWinP = (modelMatrix * wpG).xyz;`);
    sh.fragmentShader = 'uniform float uNightGlow;\nvarying float vWin, vLamp;\nvarying vec3 vWinP;\n' + sh.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      if (uNightGlow > 0.001) {
        float hW = fract(sin(dot(floor(vWinP.xz / 2.4) + floor(vWinP.y / 2.8) * vec2(7.13, 3.71), vec2(12.9898, 78.233))) * 43758.5453);
        vec3 wc = mix(vec3(1.0, 0.70, 0.36), vec3(0.78, 0.88, 1.0), step(0.82, hW));
        totalEmissiveRadiance += (step(0.42, hW) * vWin * wc * 0.85 + vLamp * vec3(1.0, 0.78, 0.42) * 2.2) * uNightGlow;
      }`);
  };
  m.customProgramCacheKey = () => 'paint' + tint + (o.standard ? 's' : 'l');
  return m;
}

// Character material: replaces sentinel colours with per-person outfit colours
export function personMat(colors) {
  const m = new THREE.MeshLambertMaterial({ vertexColors: true });
  const U = {
    uTop: { value: new THREE.Color(colors.top) }, uBottom: { value: new THREE.Color(colors.bottom) },
    uHair: { value: new THREE.Color(colors.hair) }, uSkin: { value: new THREE.Color(colors.skin) }, uShoes: { value: new THREE.Color(colors.shoes) },
  };
  m.userData.U = U;
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = 'uniform vec3 uTop,uBottom,uHair,uSkin,uShoes;\n' + sh.vertexShader.replace('#include <color_vertex>', `
      vColor = color;
      if (distance(color, vec3(1.,0.,1.)) < 0.05) vColor = uTop;
      else if (distance(color, vec3(0.,1.,1.)) < 0.05) vColor = uBottom;
      else if (distance(color, vec3(1.,1.,0.)) < 0.05) vColor = uHair;
      else if (distance(color, vec3(1.,0.,0.5)) < 0.05) vColor = uSkin;
      else if (distance(color, vec3(0.,0.5,1.)) < 0.05) vColor = uShoes;
    `);
  };
  m.customProgramCacheKey = () => 'person';
  return m;
}

// Models are stored as standard embedded glTF (JSON, base64 buffer). They are re-packed into a binary glTF
// in memory, so the loader never has to fetch a data: URI.
async function loadModel(loader, url) {
  const res = await fetch(url); if (!res.ok) throw new Error('Gagal memuat ' + url + ' (' + res.status + ')');
  const js = await res.json();
  let bin = new Uint8Array(0);
  const b0 = js.buffers && js.buffers[0];
  if (b0 && typeof b0.uri === 'string' && b0.uri.startsWith('data:')) {
    const str = atob(b0.uri.slice(b0.uri.indexOf(',') + 1));
    bin = new Uint8Array(str.length); for (let i = 0; i < str.length; i++) bin[i] = str.charCodeAt(i);
    delete b0.uri;
  }
  const enc = new TextEncoder().encode(JSON.stringify(js));
  const jl = (enc.length + 3) & ~3, bl = (bin.length + 3) & ~3;
  const ab = new ArrayBuffer(12 + 8 + jl + (bl ? 8 + bl : 0)), dv = new DataView(ab), u8 = new Uint8Array(ab);
  dv.setUint32(0, 0x46546C67, true); dv.setUint32(4, 2, true); dv.setUint32(8, ab.byteLength, true);
  dv.setUint32(12, jl, true); dv.setUint32(16, 0x4E4F534A, true); u8.fill(0x20, 20, 20 + jl); u8.set(enc, 20);
  if (bl) { dv.setUint32(20 + jl, bl, true); dv.setUint32(24 + jl, 0x004E4942, true); u8.set(bin, 28 + jl); }
  const dir = url.slice(0, url.lastIndexOf('/') + 1);
  return new Promise((resolve, reject) => loader.parse(ab, dir, resolve, reject));
}

export async function loadAssets(base, onProgress) {
  const loader = new GLTFLoader();
  let done = 0;
  const total = FILES.length;
  const tasks = FILES.map(async ([f, kind]) => {
    const gltf = await loadModel(loader, base + f);
    if (kind === 'static') {
      gltf.scene.traverse(o => { if (o.isMesh) { const g = o.geometry; g.computeBoundingBox(); A.geo[o.name] = g; } });
    } else if (kind === 'ktrain') {
      gltf.scene.updateMatrixWorld(true);
      gltf.scene.traverse(o => {
        if (!o.isMesh) return;
        const g = o.geometry.clone(); g.applyMatrix4(o.matrixWorld); g.computeBoundingBox();
        A.geo['kt_' + o.name.replace(/[^a-z0-9_-]/gi, '_')] = g;
        if (o.material.map && !A.kenneyTrainMat) { const map = o.material.map; map.colorSpace = THREE.SRGBColorSpace; map.magFilter = THREE.NearestFilter; A.kenneyTrainMat = new THREE.MeshLambertMaterial({ map }); }
      });
    } else if (kind === 'kenney') {
      // merge every mesh of the file into one geometry (for instancing)
      gltf.scene.updateMatrixWorld(true);
      const parts = []; let map = null;
      gltf.scene.traverse(o => { if (o.isMesh) { const g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone(); g.applyMatrix4(o.matrixWorld); for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k); parts.push(g); map = map || o.material.map; } });
      const g = mergeGeometries(parts); g.computeBoundingBox();
      const key = 'k_' + f.split('/').pop().replace('.json', '');
      A.geo[key] = g;
      const folder = f.split('/')[0];
      if (map && !A.kmats[folder]) { map.colorSpace = THREE.SRGBColorSpace; map.magFilter = THREE.NearestFilter; A.kmats[folder] = new THREE.MeshLambertMaterial({ map }); }
      A.geoMat[key] = folder;
    } else if (kind === 'char') {
      const root = gltf.scene.children[0] || gltf.scene;
      let skinned = null; gltf.scene.traverse(o => { if (o.isSkinnedMesh) skinned = o; });
      A.chars[f.replace('q_', '').replace('.json', '')] = { scene: gltf.scene, clips: gltf.animations, skinned };
    }
    done++; onProgress && onProgress(done / total, f);
  });
  await Promise.all(tasks);
  A.ready = true;
  return A;
}
