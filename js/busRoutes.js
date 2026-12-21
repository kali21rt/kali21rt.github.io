// Bus fleets (liveries as colour schemes, no official logos) and corridors with real halte names.
// Geometry follows approximate coordinates of the real roads; routes are simplified.
export const BUS_MODELS = {
  tj_nucleus: { id: 'tj_nucleus', op: 'Trans Jogja', name: 'Hino FB 130 · bodi Laksana', len: 8.9, w: 2.45, h: 3.15, wb: 4.3, highDeck: true, doors: [{ z: 3.25, w: 0.9 }, { z: -0.6, w: 0.9 }],
    livery: { base: '#1f9d55', band: '#f2c230', roof: '#ffffff', skirt: '#167a42', text: 'TRANS JOGJA', textCol: '#ffffff', accent: '#f2c230' }, engine: 'diesel', maxV: 75, power: 1.05, brake: 5.5, swatch: ['#1f9d55', '#f2c230'], desc: 'Bus sedang lantai tinggi (pintu kiri setinggi halte). Hijau–kuning.' },
  tj_infinity: { id: 'tj_infinity', op: 'Trans Jogja', name: 'Hino GB 150 · bodi Tri Sakti', len: 9.3, w: 2.45, h: 3.2, wb: 4.6, highDeck: true, doors: [{ z: 3.4, w: 0.9 }, { z: -0.8, w: 0.9 }],
    livery: { base: '#f2c230', band: '#1f9d55', roof: '#ffffff', skirt: '#1f9d55', text: 'TRANS JOGJA', textCol: '#1d5f37', accent: '#1f9d55' }, engine: 'diesel', maxV: 80, power: 1.15, brake: 5.8, swatch: ['#f2c230', '#1f9d55'], desc: 'Armada 2023 koridor 1A/1B/15. Kuning–hijau.' },
  tj_ev: { id: 'tj_ev', op: 'Trans Jogja', name: 'Bus listrik · bodi New Armada', len: 9.0, w: 2.45, h: 3.1, wb: 4.4, highDeck: false, doors: [{ z: 3.3, w: 0.9 }, { z: -0.5, w: 1.2 }],
    livery: { base: '#6b3fa0', band: '#ffffff', roof: '#ffffff', skirt: '#4a2a75', text: 'TRANS JOGJA EV', textCol: '#ffffff', accent: '#c7a6ff' }, engine: 'electric', maxV: 70, power: 1.3, brake: 6.0, swatch: ['#6b3fa0', '#ffffff'], desc: 'Bus listrik ungu rute EV Jombor–Malioboro.' },
  ts_ebus: { id: 'ts_ebus', op: 'Trans Semarang', name: 'Bus listrik 12 m · VKTR–Laksana', len: 12.0, w: 2.5, h: 3.2, wb: 6.0, highDeck: false, doors: [{ z: 4.9, w: 1.0 }, { z: -0.3, w: 1.2 }],
    livery: { base: '#f4f6f8', band: '#1565c0', roof: '#f4f6f8', skirt: '#0d47a1', text: 'TRANS SEMARANG', textCol: '#0d47a1', accent: '#26a69a' }, engine: 'electric', maxV: 75, power: 1.25, brake: 6.0, swatch: ['#f4f6f8', '#1565c0', '#26a69a'], desc: 'Bus listrik lantai rendah Koridor 1 (2026). Warna perkiraan.' },
  ts_rk8: { id: 'ts_rk8', op: 'Trans Semarang', name: 'Hino RK8 · bodi Laksana (bus besar)', len: 12.0, w: 2.5, h: 3.5, wb: 6.0, highDeck: true, doors: [{ z: 4.9, w: 0.9 }, { z: -1.2, w: 1.0 }],
    livery: { base: '#1e5aa8', band: '#ffffff', roof: '#ffffff', skirt: '#163f78', text: 'TRANS SEMARANG', textCol: '#ffffff', accent: '#f39c12' }, engine: 'diesel', maxV: 80, power: 0.95, brake: 5.2, swatch: ['#1e5aa8', '#ffffff'], desc: 'Bus besar biru Koridor 1 (sebelum era listrik).' },
  ts_citouro: { id: 'ts_citouro', op: 'Trans Semarang', name: 'Mitsubishi FE84 · bodi New Armada', len: 7.8, w: 2.3, h: 3.0, wb: 3.8, highDeck: true, doors: [{ z: 2.8, w: 0.85 }, { z: -0.9, w: 0.85 }],
    livery: { base: '#c62828', band: '#ffffff', roof: '#ffffff', skirt: '#8e1c1c', text: 'TRANS SEMARANG', textCol: '#ffffff', accent: '#ffd54f' }, engine: 'diesel', maxV: 70, power: 1.0, brake: 5.6, swatch: ['#c62828', '#ffffff'], desc: 'Bus sedang merah untuk koridor pendukung.' },
  bst_velocity: { id: 'bst_velocity', op: 'Batik Solo Trans', name: 'Hino · bodi Tentrem Velocity', len: 9.6, w: 2.45, h: 3.2, wb: 4.8, highDeck: false, doors: [{ z: 3.6, w: 0.9 }, { z: -0.6, w: 1.1 }],
    livery: { base: '#c41e3a', band: '#ffffff', roof: '#ffffff', skirt: '#8a1428', text: 'BATIK SOLO TRANS', textCol: '#ffffff', accent: '#e8c07a', batik: true }, engine: 'diesel', maxV: 75, power: 1.1, brake: 5.8, swatch: ['#c41e3a', '#e8c07a'], desc: 'Armada Teman Bus koridor 1 (sejak 2020), merah dengan motif batik.' },
  bst_blue: { id: 'bst_blue', op: 'Batik Solo Trans', name: 'Bus sedang generasi lama', len: 8.6, w: 2.4, h: 3.1, wb: 4.2, highDeck: true, doors: [{ z: 3.0, w: 0.85 }, { z: -0.7, w: 0.85 }],
    livery: { base: '#1d63b8', band: '#ffffff', roof: '#ffffff', skirt: '#154a8a', text: 'BATIK SOLO TRANS', textCol: '#ffffff', accent: '#ffd54f', batik: true }, engine: 'diesel', maxV: 70, power: 0.95, brake: 5.4, swatch: ['#1d63b8', '#ffd54f'], desc: 'Livery biru BST sebelum armada merah.' },
  tjt_medium: { id: 'tjt_medium', op: 'Trans Jateng', name: 'Bus sedang aglomerasi', len: 9.4, w: 2.45, h: 3.2, wb: 4.7, highDeck: true, doors: [{ z: 3.5, w: 0.9 }, { z: -0.8, w: 0.9 }],
    livery: { base: '#8e1b2b', band: '#ffffff', roof: '#ffffff', skirt: '#5e1220', text: 'TRANS JATENG', textCol: '#ffffff', accent: '#f2c230' }, engine: 'diesel', maxV: 80, power: 1.1, brake: 5.6, swatch: ['#8e1b2b', '#ffffff'], desc: 'Bus sedang antarkota Semarang–Bawen (tanjakan Gombel!). Warna perkiraan.' },
  tjt_ebus: { id: 'tjt_ebus', op: 'Trans Jateng', name: 'Bus listrik (rencana peremajaan)', len: 9.6, w: 2.45, h: 3.2, wb: 4.8, highDeck: false, doors: [{ z: 3.6, w: 1.0 }, { z: -0.5, w: 1.2 }],
    livery: { base: '#ffffff', band: '#8e1b2b', roof: '#ffffff', skirt: '#8e1b2b', text: 'TRANS JATENG', textCol: '#8e1b2b', accent: '#26a69a' }, engine: 'electric', maxV: 75, power: 1.3, brake: 6.0, swatch: ['#ffffff', '#8e1b2b', '#26a69a'], desc: 'What-if: 14 bus listrik untuk peremajaan koridor Semarang–Bawen.' },
};

// stops: name, lat, lon; turn: 'L'/'R' marks where the road turns (junction); y = elevation (m)
export const BUS_ROUTES = [
  { id: 'tj1a', op: 'Trans Jogja', code: '1A', name: 'Terminal Prambanan – Malioboro', real: true, city: 'jogja', colors: ['#1f9d55', '#f2c230'], ref: [-7.7829, 110.3671],
    models: ['tj_nucleus', 'tj_infinity', 'tj_ev'], lanes: 2, median: true, halteKind: 'brt', zone: 'kota',
    zonesKm: [[0, 'kotaPinggir'], [2.5, 'desa'], [4.2, 'kotaPinggir'], [6.8, { L: 'bandara', R: 'kotaPinggir' }], [8.2, 'kotaPinggir'], [9.6, 'kota']],
    pts: [[-7.7531, 110.4947], [-7.7545, 110.4880], [-7.7600, 110.4800], [-7.7672, 110.4713], [-7.7760, 110.4560], [-7.7837, 110.4335], [-7.7840, 110.4095], [-7.7833, 110.4013], [-7.7838, 110.3955], [-7.7832, 110.3880], [-7.7830, 110.3800], [-7.7829, 110.3671, 'L'], [-7.7889, 110.3660], [-7.7955, 110.3654], [-7.7992, 110.3650]],
    stops: [
      { name: 'Terminal Prambanan', lat: -7.7531, lon: 110.4945 }, { name: 'Candi Prambanan', lat: -7.7547, lon: 110.4872 }, { name: 'Kalasan', lat: -7.7668, lon: 110.4718 },
      { name: 'Bandara Adisucipto', lat: -7.7836, lon: 110.4340 }, { name: 'Janti (bawah)', lat: -7.7840, lon: 110.4100 }, { name: 'Ambarrukmo Plaza', lat: -7.7834, lon: 110.4016 },
      { name: 'UIN Sunan Kalijaga', lat: -7.7837, lon: 110.3958 }, { name: 'Urip Sumoharjo', lat: -7.7832, lon: 110.3885 }, { name: 'Galeria Mall', lat: -7.7830, lon: 110.3803 },
      { name: 'Tugu', lat: -7.7845, lon: 110.3668 }, { name: 'Malioboro 1', lat: -7.7915, lon: 110.3659 }, { name: 'Malioboro 2', lat: -7.7955, lon: 110.3655 }, { name: 'Malioboro 3', lat: -7.7988, lon: 110.3651 }],
    landmarks: [{ type: 'tuguJogja', lat: -7.7829, lon: 110.3671 }, { type: 'prambanan', lat: -7.7520, lon: 110.4915 }], railCross: [[-7.7889, 110.3660]] },
  { id: 'tsk1', op: 'Trans Semarang', code: 'K1', name: 'Terminal Mangkang – Terminal Penggaron', real: true, city: 'semarang', colors: ['#1565c0', '#f4f6f8', '#26a69a'], ref: [-6.9840, 110.4095],
    models: ['ts_ebus', 'ts_rk8', 'ts_citouro'], lanes: 2, median: true, halteKind: 'brt', zone: 'kota', coast: true,
    zonesKm: [[0, { L: 'industri', R: 'kotaPinggir' }], [4.5, 'kotaPinggir'], [8.5, 'kota'], [10.5, 'metro'], [14.5, 'kota'], [19, 'kotaPinggir']],
    pts: [[-6.9665, 110.3040], [-6.9720, 110.3300], [-6.9745, 110.3560], [-6.9800, 110.3760], [-6.9840, 110.3880], [-6.9860, 110.3980], [-6.9840, 110.4095, 'R'], [-6.9800, 110.4150, 'R'], [-6.9905, 110.4230, 'L'], [-6.9950, 110.4360], [-7.0000, 110.4560], [-7.0040, 110.4760], [-7.0070, 110.4950]],
    stops: [
      { name: 'Terminal Mangkang', lat: -6.9665, lon: 110.3045 }, { name: 'Tugu Industri', lat: -6.9718, lon: 110.3290 }, { name: 'Jerakah', lat: -6.9745, lon: 110.3555 }, { name: 'Kalibanteng', lat: -6.9838, lon: 110.3875 },
      { name: 'Karangayu', lat: -6.9858, lon: 110.3975 }, { name: 'Tugu Muda (Lawang Sewu)', lat: -6.9838, lon: 110.4110 }, { name: 'Balai Kota', lat: -6.9805, lon: 110.4148 }, { name: 'Simpang Lima', lat: -6.9908, lon: 110.4240 },
      { name: 'Kalicari', lat: -6.9950, lon: 110.4370 }, { name: 'Pedurungan', lat: -7.0002, lon: 110.4580 }, { name: 'Plamongan', lat: -7.0042, lon: 110.4780 }, { name: 'Terminal Penggaron', lat: -7.0068, lon: 110.4945 }],
    landmarks: [{ type: 'tuguMuda', lat: -6.9840, lon: 110.4095 }, { type: 'lawangSewu', lat: -6.9832, lon: 110.4118 }] },
  { id: 'bstk1', op: 'Batik Solo Trans', code: 'K1', name: 'Bandara Adi Soemarmo – Palur', real: true, city: 'solo', colors: ['#c41e3a', '#e8c07a'], ref: [-7.5660, 110.8200],
    models: ['bst_velocity', 'bst_blue'], lanes: 2, median: false, halteKind: 'brt', zone: 'kota',
    zonesKm: [[0, { L: 'bandara', R: 'kotaPinggir' }], [1.2, 'kotaPinggir'], [5.5, 'kota'], [13.5, 'kotaPinggir']],
    pts: [[-7.5160, 110.7560], [-7.5300, 110.7650], [-7.5450, 110.7760], [-7.5560, 110.7880], [-7.5620, 110.7960, 'L'], [-7.5680, 110.8140], [-7.5735, 110.8285, 'L'], [-7.5690, 110.8310, 'R'], [-7.5620, 110.8400], [-7.5590, 110.8560], [-7.5620, 110.8640], [-7.5640, 110.8760]],
    stops: [
      { name: 'Bandara Adi Soemarmo', lat: -7.5162, lon: 110.7562 }, { name: 'Colomadu', lat: -7.5302, lon: 110.7652 }, { name: 'Kerten', lat: -7.5455, lon: 110.7765 }, { name: 'Purwosari', lat: -7.5625, lon: 110.7975 },
      { name: 'Sriwedari', lat: -7.5680, lon: 110.8140 }, { name: 'Gladak', lat: -7.5733, lon: 110.8280 }, { name: 'Pasar Gede', lat: -7.5688, lon: 110.8315 }, { name: 'Jebres', lat: -7.5620, lon: 110.8405 },
      { name: 'UNS Kentingan', lat: -7.5592, lon: 110.8560 }, { name: 'Jurug', lat: -7.5620, lon: 110.8640 }, { name: 'Palur', lat: -7.5640, lon: 110.8755 }],
    landmarks: [] },
  { id: 'tjtk1', op: 'Trans Jateng', code: 'K1', name: 'Stasiun Tawang – Terminal Bawen', real: true, city: 'semarang', colors: ['#8e1b2b', '#ffffff'], ref: [-6.9840, 110.4095],
    models: ['tjt_medium', 'tjt_ebus'], lanes: 2, median: false, halteKind: 'brt', zone: 'kotaPinggir', hills: 60,
    zonesKm: [[0, 'kota'], [3.5, 'metro'], [5.0, 'kota'], [7.0, 'kotaPinggir'], [8.0, { L: 'hutan', R: 'kotaPinggir' }], [10.0, 'kotaPinggir'], [14, 'kota'], [17, 'kotaPinggir'], [19.5, 'kota'], [22, 'desa'], [24, 'kotaPinggir'], [27, 'desa'], [31, 'kotaPinggir']],
    pts: [[-6.9645, 110.4277], [-6.9700, 110.4220], [-6.9800, 110.4150], [-6.9840, 110.4095, 'L'], [-6.9950, 110.4070], [-7.0150, 110.4120], [-7.0300, 110.4180], [-7.0500, 110.4190], [-7.0650, 110.4190], [-7.0960, 110.4180], [-7.1360, 110.4050], [-7.1650, 110.4120], [-7.2070, 110.4220], [-7.2440, 110.4330]],
    elev: [[0, 4], [4.5, 10], [7.5, 70], [9.5, 190], [11.5, 250], [13, 265], [16.5, 300], [21, 320], [24.5, 360], [29, 420], [33.5, 460]],
    stops: [
      { name: 'Stasiun Tawang', lat: -6.9648, lon: 110.4272 }, { name: 'Pemuda', lat: -6.9800, lon: 110.4148 }, { name: 'Tugu Muda', lat: -6.9850, lon: 110.4092 }, { name: 'Kaliwiru', lat: -7.0000, lon: 110.4085 },
      { name: 'Jatingaleh', lat: -7.0300, lon: 110.4182 }, { name: 'Banyumanik', lat: -7.0650, lon: 110.4190 }, { name: 'Pudakpayung', lat: -7.0960, lon: 110.4180 }, { name: 'Ungaran', lat: -7.1360, lon: 110.4052 },
      { name: 'Karangjati', lat: -7.1650, lon: 110.4122 }, { name: 'Bergas', lat: -7.2070, lon: 110.4222 }, { name: 'Terminal Bawen', lat: -7.2438, lon: 110.4328 }],
    landmarks: [{ type: 'tuguMuda', lat: -6.9840, lon: 110.4095 }] },
];

// ---------------- builder ----------------
import { Path } from './path.js';
import { geoProj, rng } from './util.js';
import { RAIL_ROUTES } from './routes.js';

export function buildBusRoute(def, reverse = false, model) {
  const proj = geoProj(def.ref[0], def.ref[1]);
  let pts = def.pts.map(([lat, lon, turn]) => ({ ...proj(lat, lon), turn }));
  let stops = def.stops.map(st => ({ ...st, ...proj(st.lat, st.lon) }));
  if (reverse) { pts = pts.reverse().map(p => ({ ...p, turn: p.turn ? (p.turn === 'L' ? 'R' : 'L') : null })); stops = stops.reverse(); }
  const ext = (a, b, L = 260) => { const dx = a.x - b.x, dz = a.z - b.z, n = Math.hypot(dx, dz); return { x: a.x + dx / n * L, z: a.z + dz / n * L }; };
  const ctrl = [ext(pts[0], pts[1]), ...pts, ext(pts[pts.length - 1], pts[pts.length - 2])].map(p => ({ x: p.x, z: p.z, r: p.turn ? 17 : 260, turn: p.turn }));
  const path = new Path(ctrl, 1);
  const L = path.length;
  // elevation keyed by km along the def's stop order
  const firstS = path.project(stops[0].x, stops[0].z).s;
  const defFirstS = reverse ? path.project(stops[stops.length - 1].x, stops[stops.length - 1].z).s : firstS;
  if (def.elev) path.setElevation(def.elev.map(([km, y]) => [reverse ? defFirstS - km * 1000 : defFirstS + km * 1000, y]).sort((a, b) => a[0] - b[0]));
  // stops -> s
  const halte = stops.map((st, i) => { const pr = path.project(st.x, st.z); return { name: st.name, s: pr.s, idx: i, len: model.highDeck ? 12 : 8, high: !!model.highDeck, roof: def.colors[0], signBg: def.colors[0], op: def.op }; });
  halte.sort((a, b) => a.s - b.s);
  for (let i = 1; i < halte.length; i++) if (halte[i].s - halte[i - 1].s < 60) halte[i].s = halte[i - 1].s + 60;
  // junctions: at turns + procedural straight junctions
  const junctions = [];
  const R = rng(def.id.length * 101 + (reverse ? 9 : 0));
  const tan = (s) => { const p = path.at(s); return [p.tx, p.tz]; };
  for (const c of ctrl) if (c.turn) {
    const pr = path.project(c.x, c.z); const s = pr.s;
    const tin = tan(s - 35), tout = tan(s + 35);
    junctions.push({ s, x: c.x, z: c.z, tin, tout, turn: c.turn, signal: true, arms: [{ dx: tin[0], dz: tin[1], len: 160 }, { dx: -tout[0], dz: -tout[1], len: 160 }], leftOnRed: c.turn === 'L' });
  }
  for (let s = 220; s < L - 220;) {
    s += 300 + R() * 450;
    if (junctions.some(j => Math.abs(j.s - s) < 110)) continue;
    if (halte.some(h => Math.abs(h.s - s) < 45)) continue;
    const p = path.at(s); const k = Math.abs(path.curvature(s)); if (k > 1 / 150) continue;
    const big = R() < 0.55;
    junctions.push({ s, x: p.x, z: p.z, tin: [p.tx, p.tz], tout: [p.tx, p.tz], turn: null, signal: big, arms: [{ dx: p.lx, dz: p.lz, len: big ? 170 : 110 }, { dx: -p.lx, dz: -p.lz, len: big ? 170 : 110 }], leftOnRed: true });
  }
  junctions.sort((a, b) => a.s - b.s);
  const lanes = def.lanes || 2, med = def.median ? 0.7 : 0.12, walk = med + lanes * 3.3 + 2.8;
  const clock = { t: 0 };
  for (const j of junctions) {
    j.half = walk + 1;
    j.cycle = 64; j.offset = R() * 64;
    j.state = (phase) => {
      const t = ((clock.t + j.offset) % j.cycle + j.cycle) % j.cycle;
      if (phase === 0) return t < 30 ? 'g' : t < 33 ? 'y' : 'r';
      return t >= 35 && t < 59 ? 'g' : t >= 59 && t < 62 ? 'y' : 'r';
    };
    // stop line positions for our direction and opposite direction
    j.stopIn = j.s - j.half - 1.5; j.stopOut = j.s + j.half + 1.5;
  }
  // zones
  const zones = [];
  const zk = def.zonesKm || [[0, def.zone]];
  const defFirst = defFirstS;
  for (const [km, z] of zk) {
    const sz = reverse ? defFirst - km * 1000 : defFirst + km * 1000;
    let o = typeof z === 'string' ? { t: z } : { L: z.L, R: z.R, t: z.L };
    if (reverse && typeof z !== 'string') o = { L: z.R, R: z.L, t: z.R };
    zones.push({ s0: sz, ...o });
  }
  if (reverse) { const so = zones.map((z, i) => ({ ...z, s1: i + 1 < zones.length ? zones[i + 1].s0 : -1e9 })); zones.length = 0; for (const z of so) zones.push({ ...z, s0: z.s1 }); }
  zones.sort((a, b) => a.s0 - b.s0); zones[0].s0 = -1e9;
  const railX = (def.railCross || []).map(([lat, lon]) => { const q = proj(lat, lon); return { s: path.project(q.x, q.z).s, closed: 0 }; });
  const mountains = (RAIL_ROUTES.find(r => r.id === 'krl_yk').mountains).map(m => ({ ...m, ...proj(m.lat, m.lon) }));
  const landmarks = (def.landmarks || []).map(l => ({ ...l, ...proj(l.lat, l.lon) }));
  return { def, kind: 'road', path, halte, junctions, zones, railX, mountains, landmarks, lanes, median: !!def.median, clock, hills: def.hills || 0, seed: def.id.length * 17 + (reverse ? 3 : 0), reverse, limit: 50 };
}
