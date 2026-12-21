// Train driver (masinis) mode: notch physics, automatic block signals, stations with stop
// accuracy, doors & dispatcher (semboyan 40/41/35), level crossings, AI trains, scoring.
import * as THREE from 'three';
import { World } from './world.js';
import { RailCorridor, TRACK, RAIL_TOP, PLAT_H, PLAT_EDGE } from './rail.js';
import { Trainset, TRAINS } from './trains.js';
import { Cab } from './cab.js';
import { Crowd } from './people.js';
import { buildRailRoute, makeTimetable, RAIL_ROUTES } from './routes.js';
import { placeLandmarks } from './landmarks.js';
import { audio } from './audio.js';
import { clamp, lerp, KMH, rng, fmtTime, fmtHM } from './util.js';

const NOTCH_NAMES = n => n > 0 ? 'P' + n : n === 0 ? 'N' : n <= -9 ? 'EB' : 'B' + (-n);

export class TrainMode {
  constructor(game, cfg) {
    this.G = game; this.E = game.engine; this.cfg = cfg;
    this.kind = 'train';
  }
  async init(progress) {
    const cfg = this.cfg, E = this.E;
    const def = RAIL_ROUTES.find(r => r.id === cfg.route);
    this.def = def;
    const route = this.route = buildRailRoute(def, cfg.reverse);
    this.path = route.path;
    this.corr = new RailCorridor(route);
    this.world = new World(E, route, this.corr);
    placeLandmarks(E.scene, route, this.path);
    const spec = this.spec = TRAINS[cfg.train];
    this.from = cfg.from ?? 0; this.to = cfg.to ?? route.stations.length - 1;
    const st = route.stations;
    this.train = new Trainset(E.scene, spec, { cars: cfg.cars || spec.cars, dest: st[this.to].name.toUpperCase(), setNo: 'K1 1 12 ' });
    this.train.setLights(true, true);
    this.elev = route.elevated ? 8 : 0;
    this.cab = new Cab(spec, this.train.cars[0]);
    this.len = this.train.length;
    // state
    this.sHead = st[this.from].stop; this.v = 0; this.notch = -8; this.trA = 0; this.bc = spec.dec; this.ebLatch = false;
    this.doors = { L: 1, R: 0, target: { L: 1, R: 0 } }; this.doorsClosed = false;
    this.tt = makeTimetable(route, spec, cfg.startSec, this.from, this.to);
    this.ti = this.from; // station index we are at / heading to
    this.clock = cfg.startSec - 75;
    this.phase = 'dwell'; this.dwellT = 0; this.cleared = new Set(); this.hornT = -99; this.lastHorn = -99;
    this.score = 0; this.events = []; this.log = []; this.stats = { stops: [], spad: 0, over: 0, eb: 0 };
    this.msgs = []; this.camMode = 'cab'; this.look = { yaw: 0, pitch: -0.05 };
    this.sigIdx = 0;
    this.trainNo = 'KA ' + (300 + (cfg.reverse ? 1 : 0) + 2 * Math.floor((cfg.startSec - 18000) / 3600));
    this.crowd = new Crowd(E.scene, E.q.people);
    this.ai = []; this.aiT = 30;
    this.R = rng(1234);
    // headlight for night
    this.spot = new THREE.SpotLight(0xfff2d8, 0, 180, 0.42, 0.5, 1.2);
    this.spot.position.set(0, 1.6, this.spec.len / 2); this.spot.target.position.set(0, 0, this.spec.len / 2 + 40);
    this.train.cars[0].group.add(this.spot, this.spot.target);
    // preload world around the start
    this.placeTrain(0);
    this.world.budget = 1e9;
    const cam = this.E.camera.position;
    let guard = 0;
    while (guard++ < 400) {
      this.world.update(this.sHead, cam);
      const n = this.world.pending(); progress && progress(1 - Math.min(1, n / 120));
      if (!n) break;
      await new Promise(r => setTimeout(r, 0));
    }
    this.world.budget = 6;
    this.spawnStationCrowd(this.from, true);
    this.spawnAI(true);
    audio.trainStart(spec.sound);
    audio.ambience('city', this.E.rain);
    this.msg('Selamat bertugas, Masinis! ' + this.trainNo + ' tujuan ' + st[this.to].name + '.', 6);
    this.msg('Penumpang naik. Tutup pintu (tombol A / PINTU KIRI) lalu tunggu PPKA.', 8);
  }
  msg(t, dur = 4, kind = '') { this.msgs.push({ t, dur, kind, at: performance.now() }); if (this.msgs.length > 4) this.msgs.shift(); }
  addScore(v, why) { this.score += v; this.events.push({ v, why, clock: this.clock }); if (why) this.msg((v > 0 ? '+' : '') + v + '  ' + why, 3.5, v > 0 ? 'good' : 'bad'); }

  // ---------------- input ----------------
  input(a, down = true) {
    if (!down) { if (a === 'horn') { audio.horn(false); } return; }
    const maxP = this.spec.notches;
    switch (a) {
      case 'up': if (this.notch === -9) this.notch = -8; else this.notch = Math.min(maxP, this.notch + 1); if (this.notch > -9) this.ebLatch = this.ebLatch && this.v > 0.1; audio.whoosh(0.15, 0.2); break;
      case 'down': this.notch = Math.max(-9, this.notch - 1); audio.whoosh(0.15, 0.2); break;
      case 'eb': this.notch = -9; break;
      case 'neutral': this.notch = 0; break;
      case 'horn': audio.horn(true, 'krl'); this.lastHorn = this.clock; break;
      case 'doorL': this.toggleDoor('L'); break;
      case 'doorR': this.toggleDoor('R'); break;
      case 'auto': this.auto = !this.auto; this.msg(this.auto ? 'Mode otomatis (ATO) aktif' : 'Mode manual', 2.5); break;
      case 'cam': { const m = ['cab', 'luar', 'samping', 'drone', 'peron']; this.camMode = m[(m.indexOf(this.camMode) + 1) % m.length]; this.look = { yaw: 0, pitch: this.camMode === 'cab' ? -0.05 : 0 }; break; }
    }
  }
  setNotch(n) { this.notch = clamp(Math.round(n), -9, this.spec.notches); }
  lookDrag(dx, dy) { this.look.yaw = clamp(this.look.yaw - dx * 0.004, -2.2, 2.2); this.look.pitch = clamp(this.look.pitch - dy * 0.003, -0.6, 0.5); }

  toggleDoor(side) {
    const st = this.route.stations[this.ti];
    const tgt = this.doors.target;
    if (tgt[side] > 0) { // close
      tgt[side] = 0; audio.chime('door'); setTimeout(() => audio.whoosh(1.0, 0.5), 600);
      if (this.phase === 'dwell') this.msg('Pintu ditutup. Tunggu sinyal keluar hijau & semboyan 40 dari PPKA.', 5);
      return;
    }
    if (this.v > 0.05) { this.msg('Kereta masih berjalan!', 2, 'bad'); return; }
    const atPlat = st && Math.abs(this.sHead - st.stop) < st.len / 2 - 5;
    if (!atPlat) { this.addScore(-150, 'Membuka pintu di luar peron!'); return; }
    if (side !== st.side) { tgt[side] = 1; audio.whoosh(1.0, 0.5); this.addScore(-150, 'Pintu dibuka di sisi tanpa peron!'); setTimeout(() => { tgt[side] = 0; audio.chime('door'); }, 2500); return; }
    tgt[side] = 1; audio.whoosh(1.0, 0.5);
    if (this.phase === 'stopped') this.arrive();
  }

  // ---------------- station logic ----------------
  arrive() {
    const st = this.route.stations[this.ti], tt = this.tt.find(t => t.idx === this.ti);
    const err = this.sHead - st.stop;
    let pts = 0, txt;
    const ae = Math.abs(err);
    if (ae < 0.5) { pts = 300; txt = 'SEMPURNA'; } else if (ae < 1) { pts = 250; txt = 'Hebat'; } else if (ae < 2) { pts = 180; txt = 'Bagus'; } else if (ae < 5) { pts = 100; txt = 'Cukup'; } else { pts = 20; txt = 'Meleset'; }
    const delay = tt && tt.arr != null ? this.clock - tt.arr : 0;
    let pp = 0;
    if (Math.abs(delay) <= 20) pp = 200; else if (delay < -20) pp = 120; else pp = Math.max(0, 200 - Math.floor((delay - 20) / 15) * 25);
    this.addScore(pts, `Berhenti ${err >= 0 ? '+' : ''}${err.toFixed(2)} m — ${txt}`);
    this.addScore(pp, delay > 20 ? `Terlambat ${Math.round(delay)} dtk` : delay < -20 ? 'Datang lebih awal' : 'Tepat waktu');
    this.stats.stops.push({ name: st.name, err, delay, pts: pts + pp });
    this.phase = 'dwell'; this.dwellT = 0;
    audio.chime('station');
    if (this.ti === this.to) {
      setTimeout(() => audio.say(`Kereta telah tiba di stasiun akhir, ${st.name}. Periksa kembali barang bawaan Anda. Terima kasih telah menggunakan Commuter Line.`), 600);
      this.finishT = 6;
    } else setTimeout(() => audio.say(`Stasiun ${st.name}.`), 700);
    this.boardAlight();
  }
  boardAlight() {
    const st = this.route.stations[this.ti];
    const crowd = this.crowd, R = this.R;
    // waiting people walk to the nearest door
    const doors = this.doorWorldPositions();
    for (const p of crowd.list) {
      if (!p.waiting) continue;
      let best = null, bd = 1e9;
      for (const d of doors) { const dd = (d.x - p.root.position.x) ** 2 + (d.z - p.root.position.z) ** 2; if (dd < bd) { bd = dd; best = d; } }
      if (best && bd < 70 * 70) {
        p.waiting = false;
        setTimeout(() => crowd.walkTo(p, best.x, best.z, (q) => { crowd.remove(q); this.boarded = (this.boarded || 0) + 1; }), 300 + R() * 3500);
      }
    }
    // alighting
    const n = Math.min(12, Math.floor(doors.length * 0.6));
    for (let k = 0; k < n; k++) {
      const d = doors[Math.floor(R() * doors.length)];
      setTimeout(() => {
        if (this.doors.L < 0.5) return;
        const p = crowd.make(); if (!p) return;
        crowd.place(p, d.ix, d.y, d.iz, 0);
        const ox = d.x + (d.x - d.ix) * 3 + (R() - 0.5) * 6, oz = d.z + (d.z - d.iz) * 3 + (R() - 0.5) * 6;
        crowd.walkTo(p, ox, oz, (q) => { const e = this.platformExit(st, q.root.position); crowd.walkTo(q, e.x, e.z, (r) => crowd.remove(r)); });
      }, 400 + k * 600 + R() * 1500);
    }
  }
  doorWorldPositions() {
    const out = [], v = new THREE.Vector3(), vi = new THREE.Vector3();
    const hw = this.spec.w / 2;
    for (const c of this.train.cars) {
      c.group.updateMatrixWorld();
      for (const dz of this.spec.doors) {
        v.set(hw + 0.9, RAIL_TOP + PLAT_H, dz); c.group.localToWorld(v);
        vi.set(hw - 0.4, RAIL_TOP + PLAT_H, dz); c.group.localToWorld(vi);
        out.push({ x: v.x, y: v.y, z: v.z, ix: vi.x, iz: vi.z });
      }
    }
    return out;
  }
  platformExit(st, pos) {
    const pr = this.path.project(pos.x, pos.z, st.s, 200);
    const p = this.path.pos(st.s - st.len * 0.1, TRACK + PLAT_EDGE + 6.5);
    return { x: p.x + (Math.random() - 0.5) * 6, z: p.z + (Math.random() - 0.5) * 6 };
  }
  spawnStationCrowd(i, startPhase = false) {
    const st = this.route.stations[i], crowd = this.crowd, R = this.R, path = this.path;
    crowd.clear();
    const y = path.y(st.s) + RAIL_TOP + PLAT_H + this.elev;
    const n = Math.min(crowd.max, Math.round(crowd.max * (st.big ? 1 : 0.65)));
    const sA = st.stop - Math.min(this.len, st.len) + 6, sB = st.stop - 4;
    for (let k = 0; k < n; k++) {
      const p = crowd.make(); if (!p) break;
      const s = lerp(sA, sB, R()), d = TRACK + PLAT_EDGE + 1.3 + R() * 3.2;
      const pp = path.pos(s, d);
      crowd.place(p, pp.x, y, pp.z, path.heading(s) + Math.PI / 2 + (R() - 0.5) * 1.2);
      p.waiting = true;
    }
    // opposite platform loiterers
    for (let k = 0; k < Math.round(n * 0.35); k++) {
      const p = crowd.make(); if (!p) break;
      const s = lerp(st.s - st.len * 0.4, st.s + st.len * 0.4, R()), d = -(TRACK + PLAT_EDGE + 1.3 + R() * 3);
      const pp = path.pos(s, d); crowd.place(p, pp.x, y, pp.z, path.heading(s) - Math.PI / 2 + (R() - 0.5));
    }
    // PPKA near the head of the train
    const pk = crowd.make({ kind: 'man_suit', ppka: true, top: '#f2f2f2', bottom: '#1b2a4a', hijab: false });
    if (pk) { const pp = path.pos(st.stop + 6, TRACK + PLAT_EDGE + 2.2); crowd.place(pk, pp.x, y, pp.z, path.heading(st.s) - Math.PI / 2 - 0.6 + Math.PI); this.ppka = pk; }
    if (startPhase) { this.boardAlightAtStart = true; }
  }

  // ---------------- AI trains ----------------
  spawnAI(initial = false) {
    const R = this.R, L = this.path.length;
    const mk = (type, s, dir, track) => {
      let spec, o = {};
      if (type === 'krl') { spec = { ...TRAINS[R() < 0.7 ? 'ea202' : 'jr205'] }; o = { cars: 8, dest: this.route.stations[dir > 0 ? this.route.stations.length - 1 : 0].name.toUpperCase() }; }
      else if (type === 'ic') spec = { id: 'ic', loco: true, coaches: 7 + Math.floor(R() * 3) };
      else spec = { id: 'fr', loco: true, wagons: 12 + Math.floor(R() * 10) };
      if (this.route.lrt) { spec = { ...TRAINS[this.spec.id] }; o = { cars: spec.cars }; type = 'krl'; }
      const t = new Trainset(this.E.scene, spec, o);
      t.setLights(true, true);
      const vmax = type === 'krl' ? (this.route.lrt ? 70 : 85) : type === 'ic' ? 90 : 60;
      const a = { t, type, s, dir, track, v: vmax * KMH * 0.9, vmax: vmax * KMH, dwell: 0, stopped: -1 };
      this.ai.push(a);
      return a;
    };
    if (initial) {
      // a long-distance or freight train running ahead of us on our track
      if (!this.route.lrt) this.ahead = mk(this.R() < 0.6 ? 'ic' : 'fr', this.sHead + 2600, 1, TRACK);
      // an opposite-direction KRL approaching
      mk('krl', Math.min(L - 50, this.sHead + 2200), -1, -TRACK);
    }
  }
  updateAI(dt) {
    const L = this.path.length, st = this.route.stations;
    this.aiT -= dt;
    if (this.aiT < 0) {
      this.aiT = 150 + this.R() * 200;
      const sp = this.sHead + 2800 + this.R() * 600;
      if (sp < L - 100) {
        const r = this.R();
        const type = r < 0.62 ? 'krl' : r < 0.85 ? 'ic' : 'fr';
        this.spawnAITrain(type, sp);
      }
    }
    for (const a of [...this.ai]) {
      // stations for opposite KRLs: stop at the opposite platform
      let target = a.vmax;
      if (a.type === 'krl' && a.dir < 0) {
        for (const s of st) {
          const stopS = s.s - s.len / 2 + 10; // front of opposite train stops near platform start (it travels -s)
          const dist = a.s - stopS;
          if (dist > 0 && dist < 600 && a.stopped !== s.idx) { target = Math.min(target, Math.sqrt(2 * 0.7 * Math.max(0, dist - 2))); if (dist < 3 && a.v < 0.5) { a.stopped = s.idx; a.dwell = 25; } }
        }
      }
      if (a.dwell > 0) { a.dwell -= dt; target = 0; if (a.dwell <= 0) a.dwell = 0; }
      // speed limits
      target = Math.min(target, this.route.speedLimit(a.s) * KMH);
      // keep distance to our train if on our track (simple)
      if (a.track > 0) { const gap = a.s - a.t.length - this.sHead; if (gap < 400) target = Math.min(target, a.vmax * 1.05); }
      a.v += clamp(target - a.v, -0.9 * dt, 0.5 * dt);
      a.s += a.v * a.dir * dt;
      a.t.place(this.path, a.s, a.track, a.dir, this.elev);
      a.t.spin(a.v * dt);
      if ((a.dir < 0 && a.s < this.sHead - 1800) || (a.dir > 0 && a.s - a.t.length > this.sHead + 7000) || a.s < -50 || a.s > L + 300) {
        a.t.dispose(this.E.scene); this.ai = this.ai.filter(x => x !== a); if (a === this.ahead) this.ahead = null;
      }
    }
  }
  spawnAITrain(type, s) {
    const R = this.R;
    let spec, o = {};
    if (this.route.lrt) { spec = { ...TRAINS[this.spec.id] }; o = { cars: spec.cars }; type = 'krl'; }
    else if (type === 'krl') { spec = { ...TRAINS[R() < 0.7 ? 'ea202' : 'jr205'] }; o = { cars: 8, dest: this.route.stations[0].name.toUpperCase() }; }
    else if (type === 'ic') spec = { id: 'ic', loco: true, coaches: 7 + Math.floor(R() * 3) };
    else spec = { id: 'fr', loco: true, wagons: 12 + Math.floor(R() * 10) };
    const t = new Trainset(this.E.scene, spec, o); t.setLights(true, true);
    const vmax = type === 'krl' ? (this.route.lrt ? 70 : 85) : type === 'ic' ? 90 : 60;
    this.ai.push({ t, type, s, dir: -1, track: -TRACK, v: vmax * KMH * 0.9, vmax: vmax * KMH, dwell: 0, stopped: -1 });
  }

  // ---------------- signals ----------------
  updateSignals() {
    const sigs = this.route.signals, n = sigs.length;
    const occ = [[this.sHead - this.len, this.sHead]];
    for (const a of this.ai) if (a.track > 0) occ.push([a.s - a.t.length, a.s]);
    let nextAspect = 'g';
    for (let i = n - 1; i >= 0; i--) {
      const sg = sigs[i], s0 = sg.s, s1 = i + 1 < n ? sigs[i + 1].s : this.path.length;
      let occupied = occ.some(([a, b]) => b > s0 + 1 && a < s1);
      let asp;
      if (occupied) asp = 'r';
      else if (sg.kind === 'exit' && !this.cleared.has(sg.station)) asp = 'r';
      else asp = nextAspect === 'r' ? 'y' : 'g';
      sg.aspect = asp; nextAspect = asp;
    }
  }
  nextSignal() {
    for (const sg of this.route.signals) if (sg.s > this.sHead + 0.5) return sg;
    return null;
  }

  // ---------------- automatic train operation (ATO) ----------------
  autoDrive(dt) {
    const st = this.route.stations, S = st[this.ti], sp = this.spec;
    this.autoT = (this.autoT || 0) + dt;
    if (this.phase === 'dwell') {
      if (this.ti >= this.to || this.finishT) { this.notch = -6; return; } // terminus: stay put
      if (this.doors.target.L && this.dwellT > 12 && !this.finishT && this.ti < this.to) this.toggleDoor('L');
      if (this.cleared.has(this.ti) && this.v < 0.1) {
        if (this.lastHorn < this.clearedAt) { this.input('horn'); setTimeout(() => this.input('horn', false), 700); }
        else if (this.clock - this.lastHorn > 1.2) this.notch = sp.notches;
      } else if (this.v < 0.1) this.notch = -4;
      return;
    }
    if (this.phase === 'stopped') {
      const dd = S ? S.stop - this.sHead : 0;
      if (dd > 8) { this.notch = 1; return; } // stopped short: creep up to the mark
      this.notch = -6; if (!this.doors.target.L && this.v < 0.01) this.toggleDoor('L');
      return;
    }
    // run: target speed from limit, next stop and red signals
    let dist = S ? S.stop - this.sHead : 1e9;
    const sg = this.nextSignal();
    if (sg && sg.aspect === 'r') dist = Math.min(dist, sg.s - this.sHead - 15);
    // look ahead for lower limits
    let vLim = this.limit * KMH - 1.2;
    for (let d = 20; d < 700; d += 20) { const l = this.route.speedLimit(this.sHead + d) * KMH - 1.2; vLim = Math.min(vLim, Math.sqrt(l * l + 2 * 0.55 * Math.max(0, d - 60))); }
    const v = this.v;
    // braking curve with an allowance for brake build-up (air brake + jerk limit)
    const b = sp.dec * 0.62, dEff = Math.max(0, dist - 0.25 - v * 0.9);
    const vStop = Math.sqrt(2 * b * dEff);
    const vt = Math.min(vLim, vStop), braking = vStop <= vLim + 0.01;
    if (dist < 0.5 && v < 1.0) { this.notch = -7; return; }
    if (v > vt + 0.2) {
      const need = (v * v - Math.max(0, vt) ** 2) / (2 * Math.max(0.5, Math.min(dEff || 0.5, 300))) + 0.04;
      const ng = Math.min(8, Math.max(1, Math.ceil(need / (sp.dec / 8) + (v > vt + 1.5 ? 1 : 0))));
      this.notch = braking ? -ng : -Math.min(3, ng);
    } else if (v < vt - 2.0) this.notch = v < vt - 8 ? sp.notches : Math.max(1, sp.notches - 2);
    else this.notch = braking && dist < 500 ? (v > 1.5 ? -1 : 0) : 0;
  }
  // ---------------- main update ----------------
  update(dt) {
    if (this.paused) return;
    this.clock += dt;
    { const ik = Math.round(Math.min(1, this.E.night * 1.3) * 20) / 20 * 0.95; this.train.setInterior(ik); for (const a of this.ai) a.t.setInterior(ik); }
    if (this.auto) this.autoDrive(dt);
    const sp = this.spec, st = this.route.stations;
    // doors animation
    for (const side of ['L', 'R']) {
      const tg = this.doors.target[side];
      this.doors[side] = clamp(this.doors[side] + (tg > this.doors[side] ? dt / 2.2 : -dt / 2.8), 0, 1);
      this.train.setDoors(side === 'L' ? 1 : -1, this.doors[side]);
    }
    this.doorsClosed = this.doors.L === 0 && this.doors.R === 0 && this.doors.target.L === 0 && this.doors.target.R === 0;
    // physics
    let tr = 0;
    const n = this.notch;
    if (n > 0 && this.doorsClosed && !this.ebLatch) {
      const vb = 36 * KMH;
      tr = sp.acc * (n / sp.notches) * (this.v < vb ? 1 : Math.pow(vb / Math.max(this.v, 0.1), 1.1));
      if (this.v > sp.maxV * KMH) tr = 0;
    }
    let br = n < 0 ? (n <= -9 ? sp.eb : sp.dec * (-n) / 8) : 0;
    if (this.ebLatch) br = sp.eb;
    if (n > 0 && !this.doorsClosed && this.v < 0.1) br = Math.max(br, sp.dec * 0.5); // door interlock holds brake
    this.trA += clamp(tr - this.trA, -1.4 * dt, 0.9 * dt);
    this.bc += clamp(br - this.bc, -2.0 * dt, (br >= sp.eb ? 3.0 : 1.5) * dt);
    const v = this.v, res = 0.006 + 0.0002 * v + 0.00009 * v * v;
    const grade = this.path.grade(this.sHead - this.len / 2);
    let a = this.trA - 9.81 * grade - (v > 0.001 ? this.bc + res : 0);
    if (v < 0.001 && a < 0) a = 0;
    if (v < 0.001 && this.bc > 0.05 && this.trA < this.bc) a = 0;
    const prevA = this.accel || 0;
    this.accel = a;
    this.jerk = (a - prevA) / dt;
    this.v = Math.max(0, v + a * dt);
    const ds = this.v * dt;
    const prevS = this.sHead;
    this.sHead += ds;
    this.odometer = (this.odometer || 0) + ds;
    this.train.spin(ds);
    this.placeTrain(dt);
    // signals: check the aspect shown before we entered the block, then update
    for (const sg of this.route.signals) {
      if (prevS < sg.s && this.sHead >= sg.s) {
        if (sg.aspect === 'r') { this.stats.spad++; this.ebLatch = true; this.notch = -9; this.addScore(-500, 'MELANGGAR SINYAL MERAH (' + sg.label + ')!'); }
        else if (sg.aspect === 'y' && this.v > 65 * KMH) this.addScore(-40, 'Melewati sinyal kuning terlalu cepat');
      }
    }
    this.updateSignals();
    // speed limit / ATP
    const lim = Math.min(this.route.speedLimit(this.sHead), sp.maxV);
    this.limit = lim;
    const kmh = this.v * 3.6;
    this.warn = false;
    if (kmh > lim + 3) { this.warn = true; this.overT = (this.overT || 0) + dt; if (this.overT > 1) { this.overT = 0; this.score -= 5; this.stats.over++; } if (!this.overMsg) { this.msg('Kecepatan melebihi batas ' + lim + ' km/h!', 2.5, 'bad'); this.overMsg = true; } }
    else this.overMsg = false;
    if (kmh > lim + 12 && !this.ebLatch) { this.ebLatch = true; this.notch = -9; this.addScore(-100, 'ATP: pengereman darurat otomatis'); }
    if (this.ebLatch && this.v < 0.05) { this.ebLatch = false; this.msg('Pengereman darurat selesai. Kembalikan tuas ke rem/netral.', 4); }
    if (n === -9 && !this.ebUsed && this.v > 5) { this.ebUsed = true; this.stats.eb++; this.score -= 30; }
    if (n > -9) this.ebUsed = false;
    // stations
    this.updateStation(dt);
    // crossings
    this.updateCrossings(dt);
    // AI
    this.updateAI(dt);
    this.crowd.update(dt, this.E.camera.position);
    // world streaming & engine
    this.world.update(this.sHead - this.len / 2, this.E.camera.position);
    // camera
    this.updateCamera(dt);
    this.cab.update(dt, this.cabState());
    this.cab.setNight(this.E.night);
    this.spot.intensity = this.E.night > 0.4 ? 60 : 0;
    // audio
    const eff = this.trA > 0.01 ? this.trA / sp.acc : this.bc > 0.05 && this.v > 0.5 ? -Math.min(1, this.bc / sp.dec) * 0.6 : 0;
    this.joint = false;
    const jointStep = 25;
    if (Math.floor(prevS / jointStep) !== Math.floor(this.sHead / jointStep)) this.joint = (this.R() < 0.35) || !!this.corr.station(this.sHead, 160) || !!this.corr.crossing(this.sHead, 3);
    audio.trainUpdate({ v: this.v, effort: eff, curv: Math.abs(this.path.curvature(this.sHead)), braking: this.bc > 0.1, warn: this.warn || (this.ebLatch && this.v > 0.1), joint: this.joint, cab: this.camMode === 'cab' });
    audio.ambTick(dt, this.world.zone(this.sHead, 1) === 'kota' ? 'city' : 'rural');
    if (this.finishT !== undefined) { this.finishT -= dt; if (this.finishT <= 0 && !this.finished) { this.finished = true; this.G.finish(this.results()); } }
  }
  updateStation(dt) {
    const st = this.route.stations, i = this.ti, S = st[i];
    const tt = this.tt.find(t => t.idx === i);
    if (this.phase === 'dwell') {
      this.dwellT += dt;
      if (this.boardAlightAtStart && this.dwellT > 1) { this.boardAlightAtStart = false; this.boardAlight(); }
      if (this.doorsClosed && i < this.to && !this.cleared.has(i)) {
        if (this.clock >= (tt?.dep ?? 0) - 5) {
          this.cleared.add(i); audio.whistle();
          if (this.ppka?.disc) this.ppka.disc.visible = true;
          this.msg('Semboyan 40: PPKA mengizinkan berangkat. Bunyikan klakson (S35) lalu tarik tuas!', 6, 'good');
          this.clearedAt = this.clock;
        } else if (!this.waitMsg) { this.waitMsg = true; this.msg('Menunggu jam berangkat ' + fmtHM(tt.dep) + '.', 4); }
      }
      if (this.v > 0.3) {
        if (!this.cleared.has(i) && i < this.to) { /* will pass the red exit signal -> penalised there */ }
        if (this.cleared.has(i)) {
          if (this.lastHorn < (this.clearedAt ?? 0) - 1) this.addScore(-30, 'Lupa semboyan 35 (klakson) saat berangkat');
          const dep = tt?.dep ?? this.clock;
          const late = this.clock - dep;
          if (late > 60) this.addScore(-Math.min(150, Math.floor(late / 30) * 15), 'Berangkat terlambat ' + Math.round(late) + ' dtk');
        }
        this.phase = 'run'; this.ti = i + 1; this.waitMsg = false; this.arriveMsg = false;
        if (this.ppka?.disc) this.ppka.disc.visible = false;
        const nx = st[this.ti];
        setTimeout(() => audio.say(`Stasiun berikutnya, ${nx.name}.`), 3000);
        this.spawnedNext = false;
      }
    } else if (this.phase === 'run') {
      const dist = S.stop - this.sHead;
      if (dist < 700 && !this.spawnedNext) { this.spawnedNext = true; this.spawnStationCrowd(i); }
      if (dist < 450 && !this.arriveMsg) { this.arriveMsg = true; audio.say(`Sesaat lagi, kereta Anda akan tiba di Stasiun ${S.name}. Periksa kembali barang bawaan Anda.`); this.msg('Bersiap berhenti di ' + S.name + ' (peron kiri).', 4); }
      if (this.v < 0.01 && Math.abs(dist) < S.len / 2) {
        this.phase = 'stopped';
        if (dist > 8) this.msg('Masih kurang ' + dist.toFixed(1) + ' m dari tanda berhenti. Maju pelan.', 3);
        else this.msg('Berhenti. Buka pintu kiri (A).', 3);
      }
      if (dist < -S.len / 2 && i < this.to) { // overran the whole platform
        this.addScore(-200, 'Melewati stasiun ' + S.name + '!');
        this.ti = i + 1; this.spawnedNext = false; this.arriveMsg = false;
      }
    } else if (this.phase === 'stopped') {
      if (this.v > 0.2) this.phase = 'run';
    }
  }
  updateCrossings(dt) {
    const cam = this.E.camera.position;
    for (const c of this.route.crossings) {
      let near = false;
      const check = (head, len, dir) => {
        const dHead = dir > 0 ? c.s - head : head - c.s; // distance before reaching
        if (dHead < 750 && dHead > -len - 15) near = true;
      };
      check(this.sHead, this.len, 1);
      for (const a of this.ai) check(a.s, a.t.length, a.dir);
      const tgt = near ? 1 : 0;
      c.warning = near;
      c.closed = clamp((c.closed || 0) + (tgt ? dt / 6 : -dt / 5), 0, 1);
      if (near) {
        c.bellT = (c.bellT || 0) - dt;
        if (c.bellT <= 0) {
          c.bellT = 0.5;
          const p = this.path.at(c.s), d = Math.hypot(p.x - cam.x, p.z - cam.z);
          audio.bell(Math.max(0, 1 - d / 260));
        }
      }
    }
  }
  placeTrain() { this.train.place(this.path, this.sHead, TRACK, 1, this.elev); }
  focus() { return this.train.cars[0].group.position; }
  cabState() {
    const st = this.route.stations[this.ti];
    const sg = this.nextSignal();
    return {
      v: this.v, bc: this.bc, notch: this.notch, amp: this.trA > 0.01 ? this.trA / this.spec.acc : -this.bc / this.spec.eb,
      limit: this.limit, nextName: st?.name, nextDist: st ? st.stop - this.sHead : null, doorsClosed: this.doorsClosed,
      trainNo: this.trainNo, clockStr: fmtTime(this.clock), sig: sg ? { aspect: sg.aspect, dist: sg.s - this.sHead } : null,
    };
  }
  // ---------------- camera ----------------
  updateCamera(dt) {
    const cam = this.E.camera, lead = this.train.cars[0].group;
    lead.updateMatrixWorld();
    const yawQ = new THREE.Quaternion().setFromEuler(new THREE.Euler(this.look.pitch, this.look.yaw, 0, 'YXZ'));
    this.cab.group.visible = this.camMode === 'cab';
    if (this.camMode === 'cab') {
      const e = this.cab.eye.clone(); lead.localToWorld(e);
      cam.position.copy(e);
      const q = new THREE.Quaternion(); lead.getWorldQuaternion(q);
      cam.quaternion.copy(q).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI)).multiply(yawQ);
      cam.fov = 62; cam.near = 0.1;
    } else {
      const p = lead.position, h = lead.rotation.y;
      let tgt = new THREE.Vector3(p.x, p.y + 2.5, p.z), pos;
      const yaw = this.look.yaw;
      if (this.camMode === 'luar') pos = new THREE.Vector3(p.x - Math.sin(h + yaw) * 28 + Math.cos(h + yaw) * 0, p.y + 9 + this.look.pitch * 20, p.z - Math.cos(h + yaw) * 28);
      else if (this.camMode === 'samping') { pos = new THREE.Vector3(p.x + Math.cos(h) * 12 + Math.sin(h) * 14, p.y + 2.4, p.z - Math.sin(h) * 12 + Math.cos(h) * 14); tgt = new THREE.Vector3(p.x - Math.sin(h) * 4, p.y + 2.2, p.z - Math.cos(h) * 4); }
      else if (this.camMode === 'drone') pos = new THREE.Vector3(p.x - Math.sin(h + yaw) * 70, p.y + 55, p.z - Math.cos(h + yaw) * 70);
      else { // platform cam at the station ahead
        const st = this.route.stations[this.ti];
        const sp = this.path.pos(st.stop + 30, TRACK + PLAT_EDGE + 4.5);
        pos = new THREE.Vector3(sp.x, this.path.y(st.stop) + RAIL_TOP + PLAT_H + 1.7 + this.elev, sp.z);
      }
      if (!this.camPos || this.camModePrev !== this.camMode) this.camPos = pos.clone();
      this.camPos.lerp(pos, 1 - Math.exp(-dt * 4));
      cam.position.copy(this.camPos);
      cam.lookAt(tgt);
      cam.fov = 55; cam.near = 0.3;
    }
    this.camModePrev = this.camMode;
    cam.updateProjectionMatrix();
  }
  hud() {
    const st = this.route.stations, S = st[this.ti], tt = this.tt.find(t => t.idx === this.ti);
    const sg = this.nextSignal();
    const nxt = this.tt.filter(t => t.idx >= this.ti).slice(0, 4).map(t => ({ name: st[t.idx].name, code: st[t.idx].code, arr: t.arr, dep: t.dep, cur: t.idx === this.ti }));
    let hint = '';
    if (this.phase === 'dwell' && !this.doorsClosed && this.doors.target.L) hint = 'Tutup pintu: A';
    else if (this.phase === 'dwell' && this.cleared.has(this.ti) && this.v < 0.1) hint = 'Klakson (Spasi) lalu tuas ke P (W/↑)';
    else if (this.phase === 'stopped') hint = 'Buka pintu kiri: A';
    return {
      kind: 'train', speed: this.v * 3.6, limit: this.limit, notch: NOTCH_NAMES(this.notch), notchN: this.notch, maxP: this.spec.notches,
      next: S ? { name: S.name, code: S.code, dist: S.stop - this.sHead, arr: tt?.arr, dep: tt?.dep } : null,
      clock: this.clock, sig: sg ? { aspect: sg.aspect, dist: sg.s - this.sHead, label: sg.label } : null,
      score: Math.round(this.score), msgs: this.msgs, doors: this.doors, hint, timetable: nxt, stopGauge: this.phase !== 'dwell', cam: this.camMode, accel: this.accel,
      line: { color: this.def.lineColor, code: this.def.line, name: this.def.name },
      progress: (this.sHead - st[this.from].stop) / (st[this.to].stop - st[this.from].stop),
      stations: st.slice(Math.min(this.from, this.to), Math.max(this.from, this.to) + 1).map(s => ({ name: s.name, f: (s.stop - st[this.from].stop) / (st[this.to].stop - st[this.from].stop) })),
    };
  }
  results() {
    const n = this.stats.stops.length;
    const maxPts = Math.max(1, (this.to - this.from) * 500);
    const pct = clamp(this.score / maxPts, 0, 1.2);
    const grade = pct > 0.92 ? 'S' : pct > 0.8 ? 'A' : pct > 0.62 ? 'B' : pct > 0.4 ? 'C' : 'D';
    return { kind: 'train', title: this.def.name, train: this.spec.name, score: Math.round(this.score), grade, stops: this.stats.stops, spad: this.stats.spad, over: this.stats.over, eb: this.stats.eb, dist: (this.odometer || 0) / 1000 };
  }
  dispose() {
    audio.stopLoops(); audio.silence();
    this.crowd.clear();
    for (const a of this.ai) a.t.dispose(this.E.scene);
  }
}
