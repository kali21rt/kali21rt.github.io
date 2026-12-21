// Renderer, cameras, sky dome with clouds, sun/time-of-day lighting, rain, quality presets.
import * as THREE from 'three';
import { clamp, lerp, smooth } from './util.js';
import { NIGHT } from './assets.js';

export const QUALITY = {
  rendah: { pr: 0.8, shadows: 0, density: 0.45, far: 1200, people: 14, traffic: 0.5 },
  sedang: { pr: 1.25, shadows: 1024, density: 0.75, far: 1800, people: 26, traffic: 0.8 },
  tinggi: { pr: 2.0, shadows: 2048, density: 1.0, far: 2600, people: 40, traffic: 1.0 },
};

const SKY_VS = `varying vec3 vDir; void main(){ vDir = position; vec4 p = modelViewMatrix*vec4(position,1.); gl_Position = projectionMatrix*p; gl_Position.z = gl_Position.w*0.9999; }`;
const SKY_FS = `
uniform vec3 uZenith, uHorizon, uGround, uSunDir, uSunCol, uCloudCol, uCloudDark;
uniform float uTime, uCloud, uNight, uRain;
varying vec3 vDir;
float hash(vec2 p){ p = fract(p*vec2(123.34, 456.21)); p += dot(p, p+45.32); return fract(p.x*p.y); }
float noise(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(hash(i),hash(i+vec2(1,0)),f.x), mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x), f.y); }
float fbm(vec2 p){ float s=0., a=.5; for(int i=0;i<5;i++){ s+=a*noise(p); p*=2.03; a*=.5; } return s; }
void main(){
  vec3 d = normalize(vDir);
  float h = d.y;
  vec3 col = mix(uHorizon, uZenith, pow(clamp(h,0.,1.), .5));
  col = mix(col, uGround, smoothstep(0.0, -0.06, h));
  float sd = max(dot(d, uSunDir), 0.);
  col += uSunCol * (pow(sd, 1400.)*18. + pow(sd, 18.)*0.28 + pow(sd, 3.)*0.10);
  // stars
  if (uNight > 0.01 && h > 0.) { vec2 sp = d.xz/(h+0.3)*220.; float st = step(0.9975, hash(floor(sp))); col += vec3(st)*uNight*0.9*smoothstep(0.05,0.3,h); }
  if (h > -0.02) {
    vec2 uv = d.xz/(h+0.10)*1.25 + vec2(uTime*0.0035, uTime*0.0016);
    float n = fbm(uv*1.4);
    float n2 = fbm(uv*1.4 + vec2(0.07, 0.05) + uSunDir.xz*0.05);
    float cov = mix(0.62, 0.30, uCloud);
    float cl = smoothstep(cov, cov + 0.22, n);
    float shade = clamp((n2 - n)*4. + 0.55, 0., 1.);
    vec3 cc = mix(uCloudDark, uCloudCol, shade);
    cc += uSunCol * pow(sd, 6.) * 0.35;
    float fade = smoothstep(-0.02, 0.18, h);
    col = mix(col, cc, cl*fade*(0.92));
  }
  col = mix(col, vec3(dot(col, vec3(.33))), uRain*0.5);
  gl_FragColor = vec4(col, 1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

// Palette keyframes by sun elevation (degrees)
const PAL = [
  { e: -12, zen: 0x05081a, hor: 0x111a30, gnd: 0x0c0f14, sun: 0x000000, si: 0.0, hs: 0x4a5c88, hg: 0x22222a, hi: 0.62, fog: 0x141c2c, cl: 0x2a3348, cd: 0x10141e },
  { e: -4, zen: 0x1a2a55, hor: 0x8a5a58, gnd: 0x1a1a1e, sun: 0xff6a30, si: 0.15, hs: 0x6a7aa8, hg: 0x3a3430, hi: 0.62, fog: 0x6a5a62, cl: 0xc08070, cd: 0x3a3848 },
  { e: 2, zen: 0x3a64a8, hor: 0xf0a870, gnd: 0x4a4038, sun: 0xff9a50, si: 0.9, hs: 0x90a8d0, hg: 0x5a4a38, hi: 0.6, fog: 0xd8b8a0, cl: 0xffd0a8, cd: 0x7a6a78 },
  { e: 10, zen: 0x4a7cc8, hor: 0xe8d4b8, gnd: 0x6a6050, sun: 0xffd2a0, si: 2.2, hs: 0xa8c0e0, hg: 0x6a5a44, hi: 0.75, fog: 0xd0d0c8, cl: 0xfff0e0, cd: 0x9a9aa8 },
  { e: 30, zen: 0x3f78d0, hor: 0xc8dcea, gnd: 0x7a7060, sun: 0xfff2e0, si: 3.0, hs: 0xb8d0f0, hg: 0x7a6a50, hi: 0.85, fog: 0xc4d4e0, cl: 0xffffff, cd: 0xb0b8c8 },
  { e: 80, zen: 0x2f6cd0, hor: 0xbcd6ee, gnd: 0x807460, sun: 0xffffff, si: 3.2, hs: 0xbcd4f4, hg: 0x7c6c52, hi: 0.9, fog: 0xbfd2e2, cl: 0xffffff, cd: 0xb8c0d0 },
];
const _a = new THREE.Color(), _b = new THREE.Color();
function palAt(e) {
  let i = 0; while (i < PAL.length - 2 && PAL[i + 1].e < e) i++;
  const A = PAL[i], B = PAL[i + 1], t = clamp((e - A.e) / (B.e - A.e), 0, 1);
  const mixc = k => _a.setHex(A[k]).lerp(_b.setHex(B[k]), t).clone();
  return { zen: mixc('zen'), hor: mixc('hor'), gnd: mixc('gnd'), sun: mixc('sun'), si: lerp(A.si, B.si, t), hs: mixc('hs'), hg: mixc('hg'), hi: lerp(A.hi, B.hi, t), fog: mixc('fog'), cl: mixc('cl'), cd: mixc('cd') };
}

export class Engine {
  constructor(canvas, qualityName = 'sedang', renderer = null) {
    this.canvas = canvas;
    this.q = QUALITY[qualityName] || QUALITY.sedang;
    this.qualityName = qualityName;
    const r = this.renderer = renderer || new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance', preserveDrawingBuffer: !!window.__TEST__ });
    r.setPixelRatio(Math.min(window.devicePixelRatio || 1, this.q.pr));
    r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1.0;
    r.outputColorSpace = THREE.SRGBColorSpace;
    r.shadowMap.enabled = this.q.shadows > 0; r.shadowMap.type = THREE.PCFSoftShadowMap;
    r.autoClear = false;
    this.scene = new THREE.Scene();
    this.bg = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(60, 1, 0.15, this.q.far + 400);
    this.bgCam = new THREE.PerspectiveCamera(60, 1, 50, 90000);
    this.fog = new THREE.FogExp2(0xc4d4e0, 0.00045);
    this.scene.fog = this.fog;
    // sky
    this.skyU = {
      uZenith: { value: new THREE.Color() }, uHorizon: { value: new THREE.Color() }, uGround: { value: new THREE.Color() },
      uSunDir: { value: new THREE.Vector3(0, 1, 0) }, uSunCol: { value: new THREE.Color() }, uCloudCol: { value: new THREE.Color() }, uCloudDark: { value: new THREE.Color() },
      uTime: { value: 0 }, uCloud: { value: 0.45 }, uNight: { value: 0 }, uRain: { value: 0 },
    };
    const sky = this.sky = new THREE.Mesh(new THREE.SphereGeometry(80000, 32, 16), new THREE.ShaderMaterial({ uniforms: this.skyU, vertexShader: SKY_VS, fragmentShader: SKY_FS, side: THREE.BackSide, depthWrite: false, fog: false }));
    sky.frustumCulled = false; this.bg.add(sky);
    // lights
    this.hemi = new THREE.HemisphereLight(0xbcd4f4, 0x7c6c52, 0.9); this.scene.add(this.hemi);
    this.sun = new THREE.DirectionalLight(0xffffff, 3);
    this.sun.castShadow = this.q.shadows > 0;
    if (this.sun.castShadow) {
      const s = this.sun.shadow; s.mapSize.set(this.q.shadows, this.q.shadows);
      const R = this.q.shadows > 1024 ? 70 : 55;
      s.camera.left = -R; s.camera.right = R; s.camera.top = R; s.camera.bottom = -R; s.camera.near = 10; s.camera.far = 600;
      s.bias = -0.0004; s.normalBias = 0.04;
    }
    this.scene.add(this.sun); this.scene.add(this.sun.target);
    this.bgHemi = new THREE.HemisphereLight(0xbcd4f4, 0x7c6c52, 1.0); this.bg.add(this.bgHemi);
    this.bgSun = new THREE.DirectionalLight(0xffffff, 2); this.bg.add(this.bgSun);
    this.sunDir = new THREE.Vector3(0, 1, 0);
    this.night = 0; this.rain = 0; this.clock = 7 * 3600; this.time = 0;
    this.nightMats = []; // materials with emissive that brighten at night
    this.resize();
    this._onResize = () => this.resize();
    window.addEventListener('resize', this._onResize);
  }
  dispose() {
    window.removeEventListener('resize', this._onResize);
    const seen = new Set();
    const free = (o) => {
      if (o.geometry && !seen.has(o.geometry)) { seen.add(o.geometry); o.geometry.dispose(); }
      const ms = Array.isArray(o.material) ? o.material : o.material ? [o.material] : [];
      for (const m of ms) { if (seen.has(m)) continue; seen.add(m); for (const k in m) { const v = m[k]; if (v && v.isTexture && !seen.has(v)) { seen.add(v); v.dispose(); } } m.dispose(); }
    };
    this.scene.traverse(free); this.bg.traverse(free);
    this.renderer.renderLists.dispose();
  }
  resize() {
    const w = this.canvas.clientWidth || window.innerWidth, h = this.canvas.clientHeight || window.innerHeight;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h; this.camera.updateProjectionMatrix();
    this.bgCam.aspect = w / h; this.bgCam.updateProjectionMatrix();
  }
  setQualityFar(f) { this.camera.far = f; this.camera.updateProjectionMatrix(); }
  // Sun path for ~7.7°S in December: rise ~05:15, set ~17:45, noon altitude ~74° to the south
  setClock(sec) {
    this.clock = sec;
    const rise = 5.25 * 3600, set = 17.75 * 3600, day = set - rise;
    const t = (sec - rise) / day; // 0..1 during day
    const elev = Math.sin(t * Math.PI) * 74 * Math.PI / 180 - (t < 0 || t > 1 ? 0 : 0);
    let e = (t >= 0 && t <= 1) ? elev : -Math.min(0.35, Math.min(Math.abs(t), Math.abs(t - 1)) * 2.2);
    const az = (110 + 140 * clamp(t, -0.2, 1.2)) * Math.PI / 180; // ESE -> WSW via south
    const ce = Math.cos(e);
    this.sunDir.set(Math.sin(az) * ce, Math.sin(e), -Math.cos(az) * ce).normalize();
    this.elevDeg = e * 180 / Math.PI;
    this.applyPalette();
  }
  setWeather(rain) { this.rain = rain; this.applyPalette(); }
  applyPalette() {
    const p = palAt(this.elevDeg ?? 30);
    const rain = this.rain;
    const grey = c => c.lerp(new THREE.Color(c.r * 0.3 + c.g * 0.59 + c.b * 0.11, c.r * 0.3 + c.g * 0.59 + c.b * 0.11, c.r * 0.3 + c.g * 0.59 + c.b * 0.11).multiplyScalar(0.8), rain * 0.7);
    const U = this.skyU;
    U.uZenith.value.copy(grey(p.zen)); U.uHorizon.value.copy(grey(p.hor)); U.uGround.value.copy(p.gnd);
    U.uSunCol.value.copy(p.sun).multiplyScalar(1 - rain * 0.85); U.uSunDir.value.copy(this.sunDir);
    U.uCloudCol.value.copy(grey(p.cl)); U.uCloudDark.value.copy(grey(p.cd));
    U.uCloud.value = 0.45 + rain * 0.55; U.uRain.value = rain;
    this.night = clamp((2 - this.elevDeg) / 12, 0, 1);
    U.uNight.value = this.night * (1 - rain);
    const fogC = grey(p.fog);
    this.fog.color.copy(fogC);
    if (this.bg.fog) this.bg.fog.color.copy(fogC).lerp(U.uHorizon.value, 0.5);
    this.fog.density = 0.00042 + rain * 0.0016 + (this.elevDeg < 8 && this.elevDeg > -5 ? 0.00015 : 0);
    this.hemi.color.copy(p.hs); this.hemi.groundColor.copy(p.hg); this.hemi.intensity = p.hi * (1 - rain * 0.25);
    this.sun.color.copy(p.sun); this.sun.intensity = p.si * (1 - rain * 0.8) * (this.sunDir.y > 0 ? 1 : 0);
    this.bgHemi.color.copy(p.hs); this.bgHemi.groundColor.copy(p.hg); this.bgHemi.intensity = p.hi;
    this.bgSun.color.copy(p.sun); this.bgSun.intensity = p.si * 0.7 * (1 - rain * 0.7);
    this.bgSun.position.copy(this.sunDir).multiplyScalar(1000);
    this.renderer.toneMappingExposure = lerp(1.0, 1.6, this.night);
    for (const m of this.nightMats) m.emissiveIntensity = (m.userData.dayGlow || 0) + this.night * (m.userData.nightGlow ?? 1);
    this.fogColor = fogC;
    NIGHT.glow.value = clamp((4 - this.elevDeg) / 9, 0, 1); NIGHT.fogD.value = this.fog.density;
    this.horizon = U.uHorizon.value;
  }
  initRain() {
    const N = 5000, pos = new Float32Array(N * 6), end = new Float32Array(N * 2), rnd = new Float32Array(N * 2);
    for (let i = 0; i < N; i++) {
      const x = Math.random() * 80, y = Math.random() * 34, z = Math.random() * 80, r = Math.random();
      for (let k = 0; k < 2; k++) { pos[(i * 2 + k) * 3] = x; pos[(i * 2 + k) * 3 + 1] = y; pos[(i * 2 + k) * 3 + 2] = z; end[i * 2 + k] = k; rnd[i * 2 + k] = r; }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('aEnd', new THREE.BufferAttribute(end, 1)); g.setAttribute('aRnd', new THREE.BufferAttribute(rnd, 1));
    this.rainU = { uTime: { value: 0 }, uCam: { value: new THREE.Vector3() }, uAmt: { value: 0 }, uCol: { value: new THREE.Color(0xaab4c0) } };
    const m = new THREE.ShaderMaterial({
      uniforms: this.rainU, transparent: true, depthWrite: false, fog: false,
      vertexShader: `attribute float aEnd, aRnd; uniform float uTime, uAmt; uniform vec3 uCam; varying float vA;
        void main() {
          vec3 p = position;
          float fall = 24.0 + aRnd * 8.0;
          p.y = mod(p.y - uTime * fall, 34.0);
          vec3 w = vec3(uCam.x + mod(p.x - uCam.x, 80.0) - 40.0, uCam.y - 12.0 + p.y, uCam.z + mod(p.z - uCam.z, 80.0) - 40.0);
          w += vec3(0.9, 1.0, 0.35) * aEnd * (0.55 + aRnd * 0.35);
          vA = step(aRnd, uAmt) * (0.18 + 0.22 * aEnd);
          gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0);
        }`,
      fragmentShader: `uniform vec3 uCol; varying float vA; void main() { if (vA < 0.01) discard; gl_FragColor = vec4(uCol, vA); }`,
    });
    this.rainMesh = new THREE.LineSegments(g, m); this.rainMesh.frustumCulled = false; this.rainMesh.renderOrder = 9;
    this.scene.add(this.rainMesh);
  }
  update(dt, focus) {
    this.time += dt; this.skyU.uTime.value = this.time;
    this.sky.position.copy(this.camera.position);
    if (this.rain > 0.02) {
      if (!this.rainMesh) this.initRain();
      this.rainMesh.visible = true; this.rainU.uTime.value = this.time; this.rainU.uCam.value.copy(this.camera.position); this.rainU.uAmt.value = Math.min(1, this.rain * 1.2);
      this.rainU.uCol.value.setRGB(0.62, 0.68, 0.75).multiplyScalar(1 - this.night * 0.55);
    } else if (this.rainMesh) this.rainMesh.visible = false;
    if (focus) {
      const sd = this.sunDir.y > 0.05 ? this.sunDir : new THREE.Vector3(0.3, 0.5, 0.2).normalize();
      // snap shadow camera to texel grid to avoid shimmering
      const R = this.sun.shadow.camera.right, ts = (2 * R) / (this.q.shadows || 1024);
      const fx = Math.round(focus.x / ts) * ts, fz = Math.round(focus.z / ts) * ts;
      this.sun.position.set(fx + sd.x * 250, focus.y + sd.y * 250, fz + sd.z * 250);
      this.sun.target.position.set(fx, focus.y, fz);
      this.sun.target.updateMatrixWorld();
    }
  }
  render() {
    const r = this.renderer;
    this.bgCam.position.copy(this.camera.position); this.bgCam.quaternion.copy(this.camera.quaternion);
    this.bgCam.fov = this.camera.fov; this.bgCam.updateProjectionMatrix();
    r.clear();
    r.render(this.bg, this.bgCam);
    r.clearDepth();
    r.render(this.scene, this.camera);
  }
}
