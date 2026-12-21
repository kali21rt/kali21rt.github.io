// Route definitions (rail + bus). Real station/halte names; geometry from approximate
// coordinates; "what-if" lines are marked as such.
import { Path } from './path.js';
import { geoProj, rng, KMH } from './util.js';

const MOUNTAINS_DIY = [
  { name: 'Merapi', lat: -7.5407, lon: 110.4457, h: 2930, r: 15000, top: 300, plume: true, seed: 3, c1: '#4d6a3c', c2: '#6f6a62' },
  { name: 'Merbabu', lat: -7.4550, lon: 110.4400, h: 3145, r: 14000, top: 600, seed: 5, c1: '#4f6d42', c2: '#6d7a5a' },
  { name: 'Lawu', lat: -7.6272, lon: 111.1940, h: 3265, r: 18000, top: 900, seed: 8, c1: '#4a6640', c2: '#6a7258' },
  { name: 'Sumbing', lat: -7.3840, lon: 110.0700, h: 3371, r: 13000, top: 400, seed: 11 },
  { name: 'Sindoro', lat: -7.3000, lon: 109.9920, h: 3150, r: 12000, top: 350, seed: 12 },
  { name: 'Menoreh', lat: -7.6800, lon: 110.1600, h: 900, r: 12000, top: 6000, seed: 14, c1: '#4f6a40', c2: '#5d7048' },
  { name: 'Gunungkidul', lat: -7.8800, lon: 110.6200, h: 520, r: 16000, top: 11000, seed: 15, c1: '#56703f', c2: '#617448' },
  { name: 'Ungaran', lat: -7.1830, lon: 110.3420, h: 2050, r: 11000, top: 500, seed: 16 },
  { name: 'Telomoyo', lat: -7.3700, lon: 110.4050, h: 1894, r: 7000, top: 300, seed: 17 },
];

// ---------------- KRL Yogyakarta – Palur (real line) ----------------
const KRL_YK = {
  id: 'krl_yk', kind: 'rail', name: 'KRL Commuter Line Yogyakarta', sub: 'Yogyakarta – Palur · 13 stasiun · ±65 km', real: true,
  line: 'Y', lineColor: '#d71920', ref: [-7.7892, 110.3634], lineSpeed: 90,
  trains: ['ea202', 'jr205', 'm6000', 'm7000'],
  stations: [
    { name: 'Yogyakarta', code: 'Y01', lat: -7.7892, lon: 110.3634, big: true, style: 'colonial', wall: '#f1ead8', dwell: 60 },
    { name: 'Lempuyangan', code: 'Y02', lat: -7.7904, lon: 110.3750, big: true, style: 'colonial', dwell: 40 },
    { name: 'Maguwo', code: 'Y03', lat: -7.7843, lon: 110.4336, style: 'modern', dwell: 35 },
    { name: 'Brambanan', code: 'Y04', lat: -7.7566, lon: 110.5005, style: 'joglo', dwell: 30 },
    { name: 'Srowot', code: 'Y05', lat: -7.7400, lon: 110.5440, style: 'modern', dwell: 25 },
    { name: 'Klaten', code: 'Y06', lat: -7.7110, lon: 110.6000, big: true, style: 'colonial', dwell: 40 },
    { name: 'Ceper', code: 'Y07', lat: -7.6720, lon: 110.6690, style: 'modern', dwell: 25 },
    { name: 'Delanggu', code: 'Y08', lat: -7.6180, lon: 110.6990, style: 'colonial', dwell: 25 },
    { name: 'Gawok', code: 'Y09', lat: -7.5840, lon: 110.7430, style: 'modern', dwell: 25 },
    { name: 'Purwosari', code: 'Y10', lat: -7.5617, lon: 110.7965, big: true, style: 'colonial', dwell: 40 },
    { name: 'Solo Balapan', code: 'Y11', lat: -7.5565, lon: 110.8212, big: true, style: 'colonial', wall: '#f4f0e4', dwell: 60 },
    { name: 'Solo Jebres', code: 'Y12', lat: -7.5612, lon: 110.8390, big: true, style: 'colonial', dwell: 35 },
    { name: 'Palur', code: 'Y13', lat: -7.5616, lon: 110.8736, style: 'modern', dwell: 60 },
  ],
  // zones by km from Yogyakarta: L = north side, R = south side
  zonesKm: [[0, 'kota'], [3.6, 'kotaPinggir'], [6.0, { L: 'bandara', R: 'kotaPinggir' }], [9.2, 'kotaPinggir'], [11, 'desa'], [12.5, 'sawah'], [14.8, 'desa'],
    [17.5, 'sawah'], [20.6, 'desa'], [22.2, 'sawah'], [27.4, 'kotaPinggir'], [28.4, 'kota'], [31.0, 'kotaPinggir'], [32.2, 'sawah'], [35.4, 'desa'], [37, 'sawah'],
    [40.6, 'desa'], [42.2, 'sawah'], [47.8, 'desa'], [49.8, { L: 'industri', R: 'desa' }], [51.5, 'kotaPinggir'], [54.2, 'kota'], [62.2, 'kotaPinggir'], [63.2, { L: 'hutan', R: 'kotaPinggir' }], [63.9, 'kotaPinggir']],
  bridgesKm: [[0.85, 30, 'Kali Code', 7], [4.6, 26, 'Kali Gajahwong', 6], [15.2, 70, 'Kali Opak', 9], [37.6, 22, 'Kali Dengkeng', 5], [63.55, 130, 'Bengawan Solo', 11]],
  landmarks: [{ type: 'prambanan', lat: -7.7520, lon: 110.4915 }, { type: 'runway', lat: -7.7810, lon: 110.4330 }],
  mountains: MOUNTAINS_DIY,
};

// ---------------- what-if: KRL Semarang Raya (Tawang – Kendal) ----------------
const KRL_SMG = {
  id: 'krl_smg', kind: 'rail', name: 'KRL Semarang Raya (what-if)', sub: 'Semarang Tawang – Weleri · rencana masa depan', real: false,
  line: 'S', lineColor: '#0078c1', ref: [-6.9645, 110.4277], lineSpeed: 90,
  trains: ['ea202', 'jr205', 'm6000', 'm7000'],
  stations: [
    { name: 'Semarang Tawang', code: 'S01', lat: -6.9645, lon: 110.4277, big: true, style: 'colonial', dwell: 60 },
    { name: 'Semarang Poncol', code: 'S02', lat: -6.9718, lon: 110.4130, big: true, style: 'colonial', dwell: 40 },
    { name: 'Jerakah', code: 'S03', lat: -6.9710, lon: 110.3570, style: 'modern', dwell: 30 },
    { name: 'Mangkang', code: 'S04', lat: -6.9690, lon: 110.2990, style: 'modern', dwell: 30 },
    { name: 'Kaliwungu', code: 'S05', lat: -6.9590, lon: 110.2560, style: 'colonial', dwell: 30 },
    { name: 'Kendal', code: 'S06', lat: -6.9230, lon: 110.2050, big: true, style: 'joglo', dwell: 40 },
    { name: 'Kalibodri', code: 'S07', lat: -6.9370, lon: 110.1450, style: 'modern', dwell: 25 },
    { name: 'Weleri', code: 'S08', lat: -6.9700, lon: 110.0700, big: true, style: 'colonial', dwell: 60 },
  ],
  zonesKm: [[0, 'kota'], [5.5, { L: 'industri', R: 'kotaPinggir' }], [9, 'kotaPinggir'], [12, 'desa'], [14, 'sawah'], [18, 'desa'], [20.5, 'sawah'], [24.5, 'kotaPinggir'], [26.5, 'sawah'], [33, 'desa'], [35, 'sawah'], [40, 'kotaPinggir']],
  bridgesKm: [[1.6, 40, 'Kali Semarang', 6], [7.8, 60, 'Banjir Kanal Barat', 9], [13.2, 50, 'Kali Beringin', 6], [27.8, 60, 'Kali Bodri', 8]],
  landmarks: [],
  mountains: MOUNTAINS_DIY,
  coast: true,
};

// ---------------- what-if: LRT Semarang (elevated) ----------------
const LRT_SMG = {
  id: 'lrt_smg', kind: 'rail', name: 'LRT Semarang (what-if)', sub: 'Tawang – Simpang Lima – Tembalang · layang', real: false, lrt: true,
  line: 'L1', lineColor: '#e4002b', ref: [-6.9645, 110.4277], lineSpeed: 70, elevatedAll: true,
  trains: ['lrtj', 'lrti', 'mrtj'],
  stations: [
    { name: 'Tawang', code: 'L01', lat: -6.9650, lon: 110.4270, style: 'modern', dwell: 30 },
    { name: 'Kota Lama', code: 'L02', lat: -6.9690, lon: 110.4210, style: 'modern', dwell: 25 },
    { name: 'Pemuda', code: 'L03', lat: -6.9780, lon: 110.4140, style: 'modern', dwell: 25 },
    { name: 'Tugu Muda', code: 'L04', lat: -6.9840, lon: 110.4090, style: 'modern', dwell: 25 },
    { name: 'Pandanaran', code: 'L05', lat: -6.9880, lon: 110.4170, style: 'modern', dwell: 25 },
    { name: 'Simpang Lima', code: 'L06', lat: -6.9900, lon: 110.4230, big: true, style: 'modern', dwell: 35 },
    { name: 'Kedungmundu', code: 'L07', lat: -7.0060, lon: 110.4470, style: 'modern', dwell: 25 },
    { name: 'Tembalang', code: 'L08', lat: -7.0500, lon: 110.4400, style: 'modern', dwell: 40 },
  ],
  zonesKm: [[0, 'kota'], [7, 'kotaPinggir'], [9, 'kota']],
  bridgesKm: [],
  landmarks: [],
  mountains: MOUNTAINS_DIY,
};

// ---------------- what-if: KA Patukan – Borobudur ----------------
const KA_BORO = {
  id: 'ka_boro', kind: 'rail', name: 'KRL Yogyakarta – Borobudur (what-if)', sub: 'via Patukan · rencana jalur ke Candi Borobudur', real: false,
  line: 'B', lineColor: '#2d9a4e', ref: [-7.7892, 110.3634], lineSpeed: 90,
  trains: ['ea202', 'jr205', 'm6000', 'm7000'],
  stations: [
    { name: 'Yogyakarta', code: 'B01', lat: -7.7892, lon: 110.3634, big: true, style: 'colonial', dwell: 60 },
    { name: 'Patukan', code: 'B02', lat: -7.7930, lon: 110.3200, style: 'colonial', dwell: 30 },
    { name: 'Godean', code: 'B03', lat: -7.7600, lon: 110.2950, style: 'modern', dwell: 25 },
    { name: 'Seyegan', code: 'B04', lat: -7.7200, lon: 110.2800, style: 'joglo', dwell: 25 },
    { name: 'Tempel', code: 'B05', lat: -7.6650, lon: 110.2850, style: 'modern', dwell: 25 },
    { name: 'Salam', code: 'B06', lat: -7.6150, lon: 110.2600, style: 'joglo', dwell: 25 },
    { name: 'Muntilan', code: 'B07', lat: -7.5810, lon: 110.2860, big: true, style: 'colonial', dwell: 35 },
    { name: 'Mendut', code: 'B08', lat: -7.6050, lon: 110.2300, style: 'joglo', dwell: 25 },
    { name: 'Candi Borobudur', code: 'B09', lat: -7.6040, lon: 110.2060, big: true, style: 'joglo', dwell: 60 },
  ],
  zonesKm: [[0, 'kota'], [3, 'kotaPinggir'], [6, 'desa'], [8, 'sawah'], [13, 'desa'], [15, 'sawah'], [21, 'desa'], [24, 'kotaPinggir'], [26, 'sawah'], [30, 'desa']],
  bridgesKm: [[9.5, 60, 'Kali Progo (anak)', 7], [21.5, 90, 'Kali Krasak', 10], [27, 60, 'Kali Blongkeng', 8]],
  landmarks: [{ type: 'borobudur', lat: -7.6079, lon: 110.2038 }],
  mountains: MOUNTAINS_DIY,
};

export const RAIL_ROUTES = [KRL_YK, KRL_SMG, KA_BORO, LRT_SMG];

// ---------- builder: path, stations s, zones, bridges, crossings, signals, timetable ----------
export function buildRailRoute(def, reverse = false, opts = {}) {
  const proj = geoProj(def.ref[0], def.ref[1]);
  let st = def.stations.map(s => ({ ...s, ...proj(s.lat, s.lon) }));
  // control points: stations plus gentle intermediate points
  let ctrl = [];
  for (let i = 0; i < st.length; i++) {
    ctrl.push({ x: st[i].x, z: st[i].z, r: def.lrt ? 220 : 1100 });
  }
  if (reverse) { ctrl.reverse(); st = st.slice().reverse(); }
  // extend 400 m beyond both ends so the termini have track + space
  const ext = (a, b) => { const dx = a.x - b.x, dz = a.z - b.z, L = Math.hypot(dx, dz); return { x: a.x + dx / L * 450, z: a.z + dz / L * 450, r: 0 }; };
  ctrl = [ext(ctrl[0], ctrl[1]), ...ctrl, ext(ctrl[ctrl.length - 1], ctrl[ctrl.length - 2])];
  const path = new Path(ctrl, 2);
  const L = path.length;
  // station s positions
  const lenPlat = def.lrt ? 50 : 170;
  st.forEach((s, i) => {
    const pr = path.project(s.x, s.z);
    s.s = pr.s; s.len = s.big ? lenPlat + 20 : lenPlat; s.idx = i;
    s.lineColor = def.lineColor;
  });
  // km mapping: def km is measured from the first station in def order
  const kmToS = (km) => {
    const s0 = reverse ? st[st.length - 1].s : st[0].s;
    return reverse ? s0 - km * 1000 : s0 + km * 1000;
  };
  // zones (sorted by s)
  const zones = [];
  for (const [km, z] of def.zonesKm) {
    const s = kmToS(km);
    let o = typeof z === 'string' ? { t: z } : { L: z.L, R: z.R, t: z.L };
    if (reverse && typeof z !== 'string') o = { L: z.R, R: z.L, t: z.R };
    zones.push({ s0: s, ...o });
  }
  if (reverse) { // zone starting points become ends: shift so each zone covers the same km band
    const sorted = zones.map((z, i) => ({ ...z, s1: i + 1 < zones.length ? zones[i + 1].s0 : -1e9 }));
    zones.length = 0;
    for (const z of sorted) zones.push({ ...z, s0: z.s1 });
  }
  zones.sort((a, b) => a.s0 - b.s0);
  zones[0].s0 = -1e9;
  const bridges = (def.bridgesKm || []).map(([km, len, name, depth]) => { const s = kmToS(km); return { s0: s - len / 2, s1: s + len / 2, name, riverW: Math.max(20, len - 8), depth }; });
  // stop positions: front of train stops near the platform end (in direction of travel)
  for (const s of st) { s.stop = s.s + s.len / 2 - 10; s.side = 'L'; }
  // level crossings (seeded), avoiding stations and bridges
  const R = rng(def.id.length * 977 + 3);
  const crossings = [];
  if (!def.lrt && !def.elevatedAll) {
    for (let s = 600; s < L - 600;) {
      s += 700 + R() * 1700;
      if (st.some(x => Math.abs(x.s - s) < 450)) continue;
      if (bridges.some(b => s > b.s0 - 80 && s < b.s1 + 80)) continue;
      crossings.push({ s, w: 7 + (R() < 0.3 ? 3 : 0), len: 520, angle: (R() - 0.5) * 0.3, closed: 0 });
    }
  }
  // signals for our direction: entrance (home) & exit (starter) per station + automatic block between
  const signals = [];
  for (let i = 0; i < st.length; i++) {
    const s = st[i];
    if (i > 0) signals.push({ s: s.s - s.len / 2 - 260, kind: 'home', station: i, track: 1, label: 'J' + (10 + i), aspect: 'g' });
    if (i < st.length - 1) signals.push({ s: s.stop + 25, kind: 'exit', station: i, track: 1, label: 'J' + (30 + i), aspect: 'r' });
    if (i < st.length - 1) {
      const a = s.stop + 25, b = st[i + 1].s - st[i + 1].len / 2 - 260;
      const n = Math.floor((b - a) / 1700);
      for (let k = 1; k <= n; k++) signals.push({ s: a + (b - a) * k / (n + 1), kind: 'block', track: 1, label: 'B' + (100 + i * 10 + k), aspect: 'g' });
    }
  }
  signals.sort((a, b) => a.s - b.s);
  // boards: S35 before crossings, speed limits
  const boards = [];
  for (const c of crossings) boards.push({ s: c.s - 350, type: 's35' });
  for (const b of bridges) boards.push({ s: b.s0 - 250, type: 'speed', v: 70 });
  // speed profile
  const limits = [];
  const line = def.lineSpeed;
  for (const s of st) { if (s.big) limits.push({ s0: s.s - s.len / 2 - 150, s1: s.s + s.len / 2 + 150, v: 50 }); }
  for (const b of bridges) limits.push({ s0: b.s0 - 20, s1: b.s1 + 20, v: 70 });
  // curves: tight curvature -> lower limit
  for (let s = 0; s < L; s += 50) {
    const k = Math.abs(path.curvature(s)); if (k < 1e-5) continue;
    const r = 1 / k; const v = Math.min(line, Math.floor(Math.sqrt(r * 0.95) * 3.6 / 5) * 5 + 10);
    if (v < line) limits.push({ s0: s - 25, s1: s + 25, v });
  }
  const route = {
    def, kind: 'rail', path, stations: st, zones, bridges, crossings, signals, boards, limits, lineSpeed: line,
    mountains: def.mountains.map(m => ({ ...m, ...proj(m.lat, m.lon) })),
    landmarks: (def.landmarks || []).map(l => ({ ...l, ...proj(l.lat, l.lon) })),
    seed: def.id.length * 31 + (reverse ? 7 : 0), reverse,
    elevated: def.elevatedAll ? [[-1e9, 1e9]] : null,
    lrt: !!def.lrt,
  };
  route.speedLimit = (s) => { let v = line; for (const l of limits) if (s > l.s0 && s < l.s1) v = Math.min(v, l.v); return v; };
  return route;
}

// Timetable: estimate run times with the train's performance
export function makeTimetable(route, spec, startSec, fromIdx, toIdx) {
  const st = route.stations, out = [];
  let t = startSec;
  const a = spec.acc * 0.75, b = spec.dec * 0.7;
  for (let i = fromIdx; i <= toIdx; i++) {
    const S = st[i];
    if (i === fromIdx) { out.push({ idx: i, arr: null, dep: t }); continue; }
    const D = S.stop - st[i - 1].stop;
    const v = Math.min(route.lineSpeed, spec.maxV) * KMH * 0.92;
    let run = D > v * v / (2 * a) + v * v / (2 * b) ? D / v + v / (2 * a) + v / (2 * b) : 2 * Math.sqrt(D / a);
    run = run * 1.08 + 25;
    t += run;
    const arr = Math.round(t / 15) * 15;
    const dwell = i === toIdx ? 0 : (S.dwell || 30);
    t = arr + dwell;
    out.push({ idx: i, arr, dep: i === toIdx ? null : arr + dwell });
  }
  return out;
}
