// Bus driver (sopir) mode: bicycle-model steering, diesel/electric drive, kerb & traffic
// collisions, traffic lights (left turn on red allowed where signed), BRT halte stops with
// door alignment, passengers, indicators, timetable, railway crossing with passing KRL.
import * as THREE from 'three';
import { World } from './world.js';
import { RoadCorridor, LANE } from './road.js';
import { buildBus, BusCockpit, destTexture } from './buses.js';
import { Traffic } from './traffic.js';
import { Crowd } from './people.js';
import { BUS_ROUTES, BUS_MODELS, buildBusRoute } from './busRoutes.js';
import { placeLandmarks } from './landmarks.js';
import { Trainset, TRAINS } from './trains.js';
import { Path } from './path.js';
import { audio } from './audio.js';
import { clamp, lerp, KMH, rng, fmtTime, fmtHM, angleWrap } from './util.js';

export class BusMode {
  constructor(game, cfg) { this.G = game; this.E = game.engine; this.cfg = cfg; this.kind = 'bus'; }
  async init(progress) {
    const cfg = this.cfg, E = this.E;
    const def = this.def = BUS_ROUTES.find(r => r.id === cfg.route) || BUS_ROUTES[0];
    const m = this.m = BUS_MODELS[cfg.model] || BUS_MODELS[def.models[0]];
    const route = this.route = buildBusRoute(def, cfg.reverse, m);
    this.path = route.path;
    this.corr = new RoadCorridor(route);
    this.world = new World(E, route, this.corr);
    placeLandmarks(E.scene, route, this.path);
    const H = route.halte;
    this.from = clamp(cfg.from ?? 0, 0, H.length - 2); this.to = clamp(cfg.to ?? H.length - 1, this.from + 1, H.length - 1);
    // player bus
    const dest = H[this.to].name;
    this.bus = buildBus(m, { code: def.code, dest });
    E.scene.add(this.bus.group);
    this.cockpit = new BusCockpit(m, this.bus);
    // initial pose: front door at the first halte, close to the kerb
    const k = this.corr.kerb;
    this.d0 = k - m.w / 2 - 0.35;
    const hs = H[this.from].s;
    const s0 = hs - m.doors[0].z; // bus centre s so that front door aligns
    const p = this.path.at(s0);
    this.x = p.x + p.lx * this.d0; this.z = p.z + p.lz * this.d0; this.h = Math.atan2(p.tx, p.tz);
    this.sC = s0; this.dC = this.d0;
    this.v = 0; this.steer = 0; this.steerT = 0; this.throttle = 0; this.brake = 0; this.gear = 1; this.rpm = 700; this.gi = 1;
    this.keys = {}; this.pedal = { throttle: 0, brake: 0 }; this.wheelAngle = 0; this.touchWheel = false;
    this.doorOpen = 1; this.doorT = 1; this.indicator = 0; this.hazard = false;
    this.hi = this.from; this.phase = 'dwell'; this.dwellT = 0;
    this.clock = cfg.startSec - 40;
    this.route.clock.t = this.clock;
    this.score = 0; this.events = []; this.msgs = []; this.stats = { stops: [], crash: 0, red: 0, noInd: 0, kerb: 0 };
    this.passengers = 8 + Math.floor(Math.random() * 10); this.carried = 0;
    this.camMode = 'kabin'; this.look = { yaw: 0, pitch: -0.06 };
    this.R = rng(55);
    // timetable (avg 24 km/h incl. stops)
    this.tt = [];
    let t = cfg.startSec;
    for (let i = this.from; i <= this.to; i++) {
      if (i > this.from) t += (H[i].s - H[i - 1].s) / (24 * KMH);
      this.tt.push({ idx: i, arr: i === this.from ? null : Math.round(t / 15) * 15 });
      t += i === this.from ? 0 : 25;
    }
    // traffic & people
    const angkot = def.city === 'semarang' ? ['#ff8f00', '#f9a825', '#1565c0'] : def.city === 'solo' ? ['#1565c0', '#c62828', '#2e7d32'] : ['#ff8f00', '#c62828'];
    this.traffic = new Traffic(this.world, route, this.corr, { density: E.q.traffic, angkotCol: angkot, busCol: def.colors });
    this.traffic.camPos = E.camera.position;
    this.crowd = new Crowd(E.scene, E.q.people);
    this.walkers = [];
    for (let i = 0; i < 46 * E.q.traffic; i++) { const ds = -180 + this.R() * 580; if (Math.abs(ds) > 25) this.traffic.spawn(this.sC + ds, this.R() < 0.5 ? 1 : -1); }
    // railway crossing with passing trains
    this.rail = null;
    if (route.railX.length) this.setupRail(route.railX[0]);
    // preload
    this.place();
    this.world.budget = 1e9;
    let guard = 0;
    while (guard++ < 400) { this.world.update(this.sC, this.E.camera.position); const n = this.world.pending(); progress && progress(1 - Math.min(1, n / 120)); if (!n) break; await new Promise(r => setTimeout(r, 0)); }
    this.world.budget = 6;
    this.spawnHalteCrowd(this.from, true);
    audio.busStart(m.engine === 'electric');
    audio.ambience('city', E.rain);
    this.msg(`${def.op} ${def.code} · ${H[this.from].name} → ${dest}`, 6);
    this.msg('Penumpang naik. Tutup pintu (F), sein kanan (E), lalu jalan.', 7);
  }
  msg(t, dur = 4, kind = '') { this.msgs.push({ t, dur, kind, at: performance.now() }); if (this.msgs.length > 4) this.msgs.shift(); }
  addScore(v, why) { this.score += v; this.events.push({ v, why }); if (why) this.msg((v > 0 ? '+' : '') + v + '  ' + why, 3.5, v > 0 ? 'good' : 'bad'); }
  // ---------------- input ----------------
  key(code, down) { this.keys[code] = down; if (code === 'Space' || code === 'KeyH') { if (down && !this.hornDown) { this.hornDown = performance.now(); } } }
  input(a, down = true) {
    if (a === 'horn') {
      if (down) { if (!this.hornAt) { this.hornAt = performance.now(); audio.horn(true, 'bus'); this.honked = this.clock; } }
      else { const held = performance.now() - (this.hornAt || performance.now()); audio.horn(false); this.hornAt = 0; if (held > 650) audio.telolet(); }
      return;
    }
    if (!down) return;
    switch (a) {
      case 'indL': this.indicator = this.indicator === 1 ? 0 : 1; this.indAt = this.clock; break;
      case 'indR': this.indicator = this.indicator === -1 ? 0 : -1; this.indAt = this.clock; break;
      case 'hazard': this.hazard = !this.hazard; break;
      case 'door': this.toggleDoor(); break;
      case 'reverse': if (Math.abs(this.v) < 0.3) { this.gear = this.gear > 0 ? -1 : 1; this.msg(this.gear > 0 ? 'Gigi maju (D)' : 'Gigi mundur (R) — tiiit tiiit', 2); } else this.msg('Berhenti dulu untuk ganti gigi', 2, 'bad'); break;
      case 'auto': this.auto = !this.auto; if (!this.auto) { this.touchWheel = false; this.pedal.throttle = 0; this.pedal.brake = 0; } this.msg(this.auto ? 'Autopilot (demo) aktif' : 'Kendali manual', 2.5); break;
      case 'cam': { const mm = ['kabin', 'luar', 'samping', 'atas', 'halte']; this.camMode = mm[(mm.indexOf(this.camMode) + 1) % mm.length]; this.look = { yaw: 0, pitch: this.camMode === 'kabin' ? -0.06 : 0 }; break; }
    }
  }
  setPedal(k, v) { this.pedal[k] = v; }
  setWheel(a) { this.touchWheel = true; this.wheelAngle = a; }
  releaseWheel() { this.touchWheel = false; }
  lookDrag(dx, dy) { this.look.yaw = clamp(this.look.yaw - dx * 0.004, -2.6, 2.6); this.look.pitch = clamp(this.look.pitch - dy * 0.003, -0.7, 0.5); }
  toggleDoor() {
    if (this.doorOpen) { this.doorOpen = 0; audio.whoosh(1.2, 0.6); audio.chime('door'); return; }
    if (Math.abs(this.v) > 0.2) { this.msg('Bus masih berjalan!', 2, 'bad'); return; }
    this.doorOpen = 1; audio.whoosh(1.2, 0.6);
    const H = this.route.halte, h = H[this.hi];
    if (this.phase !== 'dwell' && h) {
      const doorS = this.sC + this.m.doors[0].z, err = doorS - h.s;
      if (Math.abs(err) < 12) this.arriveHalte(err);
      else this.addScore(-80, 'Membuka pintu di luar halte');
    }
  }
  // ---------------- halte ----------------
  arriveHalte(err) {
    const H = this.route.halte, h = H[this.hi], tt = this.tt.find(t => t.idx === this.hi);
    const gap = this.corr.kerb - (this.dC + this.m.w / 2);
    const ae = Math.abs(err);
    let pts = ae < 0.5 ? 250 : ae < 1 ? 200 : ae < 2 ? 140 : ae < 4 ? 80 : 30;
    let gtxt = '';
    if (this.m.highDeck) { if (gap < 0.25) { pts += 100; gtxt = 'rapat'; } else if (gap < 0.6) { pts += 50; gtxt = 'cukup rapat'; } else gtxt = 'terlalu jauh dari halte'; }
    else { if (gap < 0.6) pts += 80; }
    const delay = tt?.arr != null ? this.clock - tt.arr : 0;
    const pp = Math.abs(delay) <= 30 ? 150 : delay < -30 ? 80 : Math.max(0, 150 - Math.floor((delay - 30) / 20) * 20);
    this.addScore(pts, `Halte ${h.name}: pintu ${err >= 0 ? '+' : ''}${err.toFixed(1)} m${gtxt ? ', ' + gtxt : ''}`);
    this.addScore(pp, delay > 30 ? 'Terlambat ' + Math.round(delay) + ' dtk' : 'Tepat waktu');
    this.stats.stops.push({ name: h.name, err, delay, pts: pts + pp });
    this.phase = 'dwell'; this.dwellT = 0; this.indUsedDepart = false;
    audio.say(`Halte ${h.name}.`);
    this.boardAlight();
    if (this.hi === this.to) { this.finishT = 6; setTimeout(() => audio.say(`Halte terakhir, ${h.name}. Terima kasih telah menggunakan ${this.def.op}.`), 1500); }
  }
  doorWorld() { const v = new THREE.Vector3(this.m.w / 2 + 0.7, this.bus.floor, this.m.doors[0].z); this.bus.group.localToWorld(v); const vi = new THREE.Vector3(this.m.w / 2 - 0.3, this.bus.floor, this.m.doors[0].z); this.bus.group.localToWorld(vi); return { x: v.x, z: v.z, ix: vi.x, iz: vi.z }; }
  boardAlight() {
    const crowd = this.crowd, R = this.R, h = this.route.halte[this.hi];
    this.bus.group.updateMatrixWorld();
    const door = this.doorWorld();
    let nb = 0;
    for (const p of crowd.list) if (p.waiting) {
      p.waiting = false; nb++;
      setTimeout(() => crowd.walkTo(p, door.x, door.z, (q) => { crowd.remove(q); this.passengers++; this.carried++; }), 300 + R() * 2500);
    }
    const na = this.hi === this.to ? this.passengers : Math.min(this.passengers, Math.floor(R() * 6));
    for (let i = 0; i < na; i++) setTimeout(() => {
      if (!this.doorOpen) return;
      const q = crowd.make(); if (!q) return;
      const y = this.path.y(h.s) + (h.high ? 1.0 : 0.16);
      crowd.place(q, door.ix, y, door.iz, this.h + Math.PI / 2);
      this.passengers = Math.max(0, this.passengers - 1);
      const t = this.path.pos(h.s + (R() - 0.5) * 8, this.corr.kerb + 1.6);
      crowd.walkTo(q, t.x, t.z, (r) => { const e = this.path.pos(h.s + (R() < 0.5 ? -1 : 1) * (h.len / 2 + 6), this.corr.kerb + 1.4); crowd.walkTo(r, e.x, e.z, (z) => crowd.remove(z)); });
    }, 500 + i * 700);
  }
  spawnHalteCrowd(i) {
    const crowd = this.crowd, R = this.R, h = this.route.halte[i]; if (!h) return;
    for (const p of [...crowd.list]) if (p.waiting) crowd.remove(p);
    const n = 3 + Math.floor(R() * (crowd.max * 0.4));
    const y = this.path.y(h.s) + (h.high ? 1.0 : 0.16);
    for (let k = 0; k < n; k++) {
      const p = crowd.make(); if (!p) break;
      const pp = this.path.pos(h.s + (R() - 0.5) * (h.len - 2), this.corr.kerb + 1.0 + R() * 1.2);
      crowd.place(p, pp.x, y, pp.z, this.path.heading(h.s) + Math.PI / 2 + (R() - 0.5));
      p.waiting = true;
    }
  }
  // ---------------- railway crossing ----------------
  setupRail(rc) {
    const p = this.path.at(rc.s);
    const ctrl = [{ x: p.x - p.lx * 900, z: p.z - p.lz * 900 }, { x: p.x + p.lx * 900, z: p.z + p.lz * 900 }];
    this.rail = { rc, path: new Path(ctrl, 2), t: 40 + this.R() * 60, train: null };
  }
  updateRail(dt) {
    const r = this.rail; if (!r) return;
    r.t -= dt;
    if (!r.train && r.t < 0 && Math.abs(r.rc.s - this.sC) < 600) {
      const spec = TRAINS[this.R() < 0.6 ? 'ea202' : 'jr205'];
      r.train = new Trainset(this.E.scene, spec, { cars: 8, dest: 'PALUR' }); r.train.setLights(true, true);
      r.dir = this.R() < 0.5 ? 1 : -1; r.s = r.dir > 0 ? 0 : r.path.length; r.v = 0; r.track = r.dir > 0 ? 2 : -2;
      r.warn = true;
    }
    const closeTarget = r.train ? 1 : 0;
    r.rc.closed = clamp((r.rc.closed || 0) + (closeTarget ? dt / 5 : -dt / 4), 0, 1);
    if (r.train) {
      r.v = Math.min(14, r.v + dt * 1.2);
      if (r.rc.closed > 0.95) r.s += r.v * r.dir * dt; else r.s += Math.min(r.v, 3) * r.dir * dt * 0.0;
      r.train.place(r.path, r.s, r.track, r.dir);
      const done = r.dir > 0 ? r.s - r.train.length > r.path.length * 0.5 + 400 : r.s + r.train.length < r.path.length * 0.5 - 400;
      if (done) { r.train.dispose(this.E.scene); r.train = null; r.t = 120 + this.R() * 120; }
      r.bellT = (r.bellT || 0) - dt;
      if (r.bellT < 0) { r.bellT = 0.5; const d = Math.hypot(this.x - r.path.at(r.path.length / 2).x, this.z - r.path.at(r.path.length / 2).z); audio.bell(Math.max(0, 1 - d / 250)); }
    }
  }
  // ---------------- autopilot (demo / testing) ----------------
  autoDrive(dt) {
    const m = this.m, H = this.route.halte, h = H[this.hi];
    // lateral: pure pursuit toward the left lane (kerb lane near halte)
    const doorS = this.sC + m.doors[0].z;
    const nearHalte = h && h.s - doorS < 120 && h.s - doorS > -5;
    const laneD = nearHalte ? this.corr.kerb - m.w / 2 - 0.3 : this.corr.med + LANE * (this.corr.lanes - 0.5);
    const look = 8 + Math.abs(this.v) * 0.9;
    const tp = this.path.pos(this.sC + look, laneD);
    const dx = tp.x - this.x, dz = tp.z - this.z;
    const alpha = angleWrap(Math.atan2(dx, dz) - this.h);
    const steer = Math.atan2(2 * m.wb * Math.sin(alpha), Math.hypot(dx, dz));
    this.touchWheel = true; this.wheelAngle = clamp(-steer / 0.62 * 4.7, -4.7, 4.7);
    // longitudinal
    let vt = (this.limit || 50) * KMH * 0.85;
    if (this.phase === 'dwell') {
      this.pedal.throttle = 0; this.pedal.brake = 1;
      if (this.doorOpen && this.dwellT > 10 && this.hi < this.to) this.toggleDoor();
      if (!this.doorOpen && this.dwellT > 12) { if (this.indicator !== -1) this.input('indR'); if (this.dwellT > 14) { this.pedal.brake = 0; this.pedal.throttle = 0.7; } }
      return;
    }
    let dist = 1e9;
    if (h) dist = Math.min(dist, h.s - doorS);
    for (const j of this.route.junctions) { if (j.signal && j.stopIn > this.sC + m.len / 2 - 1 && j.stopIn - (this.sC + m.len / 2) < 80) { const st = j.state(0); if (st !== 'g' && !(j.turn === 'L')) dist = Math.min(dist, j.stopIn - (this.sC + m.len / 2) - 1); } if (j.turn && Math.abs(j.s - this.sC) < 60) vt = Math.min(vt, 18 * KMH); if (j.turn && j.s > this.sC && j.s - this.sC < 90) { const need = j.turn === 'L' ? 1 : -1; if (this.indicator !== need) this.input(need > 0 ? 'indL' : 'indR'); } }
    for (const o of this.traffic.list) { if (o.dir > 0 && Math.abs(o.d - this.dC) < (o.w + m.w) / 2 + 0.45) { const g = o.s - this.sC - (o.len + m.len) / 2; if (g > -1 && g < 60) dist = Math.min(dist, g - 5 + o.v * 1.2); } }
    for (const c of this.traffic.cross) { const dx = c.x - this.x, dz = c.z - this.z, fwd = dx * Math.sin(this.h) + dz * Math.cos(this.h), lat = Math.abs(dx * Math.cos(this.h) - dz * Math.sin(this.h)); if (fwd > 0 && fwd < 45 && lat < 5) dist = Math.min(dist, fwd - m.len / 2 - 6); }
    vt = Math.min(vt, Math.sqrt(2 * 2.2 * Math.max(0, dist)));
    if (this.v < vt - 0.5) { this.pedal.throttle = clamp((vt - this.v) * 0.4, 0.2, 1); this.pedal.brake = 0; }
    else if (this.v > vt + 0.3) { this.pedal.throttle = 0; this.pedal.brake = clamp((this.v - vt) * 0.35 + (dist < 15 ? 0.2 : 0), 0.1, 1); }
    else { this.pedal.throttle = 0.05; this.pedal.brake = 0; }
    if (h && Math.abs(h.s - doorS) < 0.8 && Math.abs(this.v) < 0.15 && !this.doorOpen) { this.pedal.brake = 1; this.toggleDoor(); }
  }
  zcOff() { return 0; }
  // ---------------- physics ----------------
  update(dt) {
    if (this.auto) this.autoDrive(dt);
    if (this.paused) return;
    this.clock += dt; this.route.clock.t = this.clock;
    const m = this.m, K = this.keys;
    // inputs
    const kThr = (K.KeyW || K.ArrowUp) ? 1 : 0, kBrk = (K.KeyS || K.ArrowDown) ? 1 : 0;
    const thrIn = Math.max(kThr, this.pedal.throttle), brkIn = Math.max(kBrk, this.pedal.brake);
    this.throttle += clamp(thrIn - this.throttle, -3 * dt, 1.6 * dt);
    this.brake += clamp(brkIn - this.brake, -4 * dt, 3 * dt);
    const maxSteer = 0.6 / (1 + Math.abs(this.v) / 14);
    if (this.touchWheel) this.steerT = clamp(-this.wheelAngle / 4.7 * 0.62, -maxSteer, maxSteer);
    else {
      const kl = (K.KeyA || K.ArrowLeft) ? 1 : 0, kr = (K.KeyD || K.ArrowRight) ? 1 : 0;
      if (kl || kr) this.steerT = clamp(this.steerT + (kl - kr) * 0.9 * dt, -maxSteer, maxSteer);
      else this.steerT += clamp(-this.steerT, -1.0 * dt, 1.0 * dt);
    }
    this.steer += clamp(this.steerT - this.steer, -1.4 * dt, 1.4 * dt);
    // drive
    const vmax = m.maxV * KMH;
    let aDrive = 0;
    const doorInterlock = this.doorOpen && Math.abs(this.v) < 0.5;
    if (!doorInterlock) {
      if (m.engine === 'electric') aDrive = this.throttle * m.power * 1.25 * (Math.abs(this.v) < 10 ? 1 : 10 / Math.abs(this.v)) * (Math.abs(this.v) < vmax ? 1 : 0);
      else {
        const ratios = [0, 3.4, 2.2, 1.45, 1.0, 0.78], fd = 34;
        const sp = Math.abs(this.v);
        this.rpm = clamp(sp * ratios[this.gi] * fd + 650, 650, 2900);
        if (this.rpm > 2300 && this.gi < 5 && this.throttle > 0.1) { this.gi++; this.shiftT = 0.5; }
        if (this.rpm < 1100 && this.gi > 1) this.gi--;
        this.shiftT = Math.max(0, (this.shiftT || 0) - dt);
        const torque = 1 - Math.abs(this.rpm - 1500) / 3200;
        aDrive = this.shiftT > 0 ? 0 : this.throttle * m.power * ratios[this.gi] * 0.38 * torque * (sp < vmax ? 1 : 0);
      }
    }
    const sgn = Math.sign(this.v) || this.gear;
    const grade = this.path.grade(this.sC) * (Math.cos(angleWrap(this.h - this.path.heading(this.sC))) > 0 ? 1 : -1);
    let a = aDrive * this.gear - this.brake * m.brake * sgn - (0.12 + 0.0009 * this.v * this.v) * sgn - 9.81 * grade * 0.92;
    if (doorInterlock || (Math.abs(this.v) < 0.05 && (this.brake > 0.05 || this.throttle < 0.05) && Math.abs(9.81 * grade) < 2.5)) { if (Math.abs(aDrive) < 0.01) { a = 0; this.v *= 0.5; } }
    const prevV = this.v;
    this.v += a * dt;
    if (this.gear > 0 && prevV >= 0 && this.v < 0 && aDrive * this.gear <= 0.01) this.v = 0;
    if (this.gear < 0 && prevV <= 0 && this.v > 0) this.v = 0;
    if (this.gear < 0) this.v = Math.max(this.v, -3);
    this.accel = (this.v - prevV) / dt;
    // kinematics around the rear axle
    const fx = Math.sin(this.h), fz = Math.cos(this.h);
    let rx = this.x + fx * m.zR, rz = this.z + fz * m.zR;
    rx += fx * this.v * dt; rz += fz * this.v * dt;
    this.h += this.v / m.wb * Math.tan(this.steer) * dt;
    const nfx = Math.sin(this.h), nfz = Math.cos(this.h);
    this.x = rx - nfx * m.zR; this.z = rz - nfz * m.zR;
    this.odo = (this.odo || 0) + Math.abs(this.v * dt);
    // road projection & kerb collision
    const pr = this.path.project(this.x, this.z, this.sC, 80);
    this.sC = pr.s; this.dC = pr.d;
    this.kerbCheck(dt);
    // traffic
    this.traffic.update(dt, this.sC, [{ s: this.sC, d: this.dC, len: m.len, w: m.w, v: Math.max(0, this.v), dir: Math.cos(angleWrap(this.h - this.path.heading(this.sC))) > 0 ? 1 : -1, T: {} }]);
    const hits = this.traffic.collide({ x: this.x, z: this.z, h: this.h, w: m.w, len: m.len, zc: 0 });
    for (const hit of hits) {
      const o = hit.obj;
      if (!o.hitAt || this.clock - o.hitAt > 4) {
        o.hitAt = this.clock;
        // who is at fault? the bus when it drives into the object (front while moving forward, rear while reversing, or steering into it)
        const front = hit.lz > m.len / 2 - 2.2 + this.zcOff(), rear = hit.lz < -m.len / 2 + 2.2 + this.zcOff();
        const steerInto = Math.abs(hit.lx) > m.w / 2 - 0.4 && Math.sign(hit.lx) === Math.sign(this.steer || 0) && Math.abs(this.steer || 0) > 0.06 && Math.abs(this.v) > 1;
        const fault = (front && this.v > 0.8) || (rear && this.v < -0.3) || steerInto;
        audio.thud(Math.min(1, Math.abs(this.v) / 8 + 0.3));
        if (fault) { this.stats.crash++; this.addScore(-120, 'Tabrakan!'); }
        else this.msg('Kendaraan lain menyenggol bus — bukan kesalahanmu.', 3);
      }
      o.v = 0; o.stopT = 4; if (o.cur !== undefined) o.cur = 0;
      if (hit.lz > 0 && this.v > 0) this.v *= 0.3; else if (hit.lz < 0 && this.v < 0) this.v *= 0.3;
    }
    this.updateRules(dt);
    this.updateRail(dt);
    this.crowd.update(dt, this.E.camera.position);
    this.updateWalkers(dt);
    this.place(dt);
    this.world.update(this.sC, this.E.camera.position);
    this.updateCamera(dt);
    this.cockpit.update(dt, { v: this.v, wheel: -this.steer / 0.62 * 4.7, rpm: this.rpm, electric: m.engine === 'electric', power: Math.max(0, aDrive / 2), gearStr: this.gear < 0 ? 'R' : m.engine === 'electric' ? 'D' : 'D' + this.gi, indicator: this.indicator, doorOpen: this.doorOpen });
    this.cockpit.setNight(this.E.night);
    audio.busUpdate({ v: this.v, throttle: this.throttle, rpm: this.rpm, indicator: this.indicator || this.hazard }, dt);
    audio.ambTick(dt, 'city');
    if (this.finishT !== undefined) { this.finishT -= dt; if (this.finishT <= 0 && !this.finished) { this.finished = true; this.G.finish(this.results()); } }
  }
  kerbCheck(dt) {
    const m = this.m, j = this.corr.jAt(this.sC, 6);
    if (j) return;
    // check the four corners in road coordinates
    const fx = Math.sin(this.h), fz = Math.cos(this.h), lx = fz, lz = -fx;
    const corners = [[m.len / 2, m.w / 2], [m.len / 2, -m.w / 2], [-m.len / 2, m.w / 2], [-m.len / 2, -m.w / 2]];
    const kerb = this.corr.kerb, inner = this.route.median ? this.corr.med : -kerb;
    let push = 0;
    for (const [cz, cx] of corners) {
      const x = this.x + fx * cz + lx * cx, z = this.z + fz * cz + lz * cx;
      const q = this.path.project(x, z, this.sC, 40);
      if (this.corr.jAt(q.s, 4)) continue;
      if (q.d > kerb + 0.05) push = Math.min(push, kerb - q.d);
      if (q.d < inner - 0.05 && this.route.median) push = Math.max(push, inner - q.d);
    }
    if (push !== 0) {
      const p = this.path.at(this.sC);
      this.x += p.lx * push * 1.05; this.z += p.lz * push * 1.05;
      if (Math.abs(this.v) > 2) { this.v *= 0.55; if (!this.kerbAt || this.clock - this.kerbAt > 3) { this.kerbAt = this.clock; this.stats.kerb++; this.addScore(-40, push < 0 ? 'Menabrak trotoar' : 'Menabrak median'); audio.thud(0.6); } }
      else this.v *= 0.9;
    }
  }
  updateRules(dt) {
    const m = this.m, H = this.route.halte;
    const front = this.sC + m.len / 2 * (this.gear > 0 ? 1 : -1);
    // traffic lights / turn indicators
    for (const j of this.route.junctions) {
      const prev = this.prevFront ?? front;
      if (prev < j.stopIn && front >= j.stopIn && this.v > 0.5) {
        const st = j.signal ? j.state(0) : 'g';
        const leftFree = j.turn === 'L' && j.leftOnRed;
        if (st === 'r' && !leftFree) { this.stats.red++; this.addScore(-150, 'Menerobos lampu merah!'); }
        if (j.turn) { const need = j.turn === 'L' ? 1 : -1; if (this.indicator !== need) { this.stats.noInd++; this.addScore(-30, 'Lupa sein ' + (need > 0 ? 'kiri' : 'kanan') + ' saat belok'); } }
      }
      if (j.turn && prev < j.s + j.half && front >= j.s + j.half && this.indicator) { this.indicator = 0; } // self-cancel after turn
    }
    this.prevFront = front;
    // overspeed (city 50, suburbs 60)
    const zone = this.world.zone(this.sC, 1);
    this.limit = zone === 'kota' || zone === 'metro' ? 50 : 60;
    const kmh = this.v * 3.6;
    if (kmh > this.limit + 4) { this.overT = (this.overT || 0) + dt; if (this.overT > 1) { this.overT = 0; this.score -= 5; } }
    // halte logic
    const h = H[this.hi];
    if (this.phase === 'dwell') {
      this.dwellT += dt;
      if (this.dwellT > 1 && !this.firstBoard && this.hi === this.from) { this.firstBoard = true; this.boardAlight(); }
      if (this.indicator === -1 && !this.doorOpen) this.indUsedDepart = true;
      if (Math.abs(this.v) > 1.0 && !this.doorOpen) {
        if (!this.indUsedDepart) { this.stats.noInd++; this.addScore(-20, 'Keluar halte tanpa sein kanan'); }
        this.phase = 'run'; this.hi++; this.spawned = false; this.annc = false;
        const nx = H[this.hi]; if (nx) setTimeout(() => audio.say(`Halte berikutnya, ${nx.name}.`), 2500);
        if (this.indicator === -1) setTimeout(() => { if (this.indicator === -1) this.indicator = 0; }, 4000);
      }
      if (Math.abs(this.v) > 1.0 && this.doorOpen) { this.addScore(-100, 'Berjalan dengan pintu terbuka!'); this.doorOpen = 0; }
    } else if (h) {
      const doorS = this.sC + m.doors[0].z, dist = h.s - doorS;
      if (dist < 320 && !this.spawned) { this.spawned = true; this.spawnHalteCrowd(this.hi); }
      if (dist < 150 && !this.annc) { this.annc = true; this.msg('Halte ' + h.name + ' — rapatkan ke kiri.', 4); }
      if (dist < -25 && this.hi < this.to) { this.addScore(-150, 'Melewati halte ' + h.name + '!'); this.hi++; this.spawned = false; this.annc = false; }
    }
  }
  updateWalkers(dt) {
    // a few pedestrians strolling on sidewalks near the bus
    this.walkT = (this.walkT || 0) - dt;
    if (this.walkT < 0 && this.walkers.length < Math.round(this.crowd.max * 0.3)) {
      this.walkT = 1.2;
      const s = this.sC + (this.R() < 0.5 ? -1 : 1) * (40 + this.R() * 120), side = this.R() < 0.5 ? 1 : -1;
      if (!this.corr.jAt(s, 10) && !this.corr.halteAt(s, 6)) {
        const p = this.crowd.make(); if (p) {
          const d = side * (this.corr.kerb + 1.2 + this.R() * 1.2), pp = this.path.pos(s, d);
          this.crowd.place(p, pp.x, this.path.y(s) + 0.16, pp.z, 0);
          const dir = this.R() < 0.5 ? 1 : -1, t = this.path.pos(s + dir * 60, d);
          this.crowd.walkTo(p, t.x, t.z, (q) => { this.crowd.remove(q); this.walkers = this.walkers.filter(w => w !== q); });
          this.walkers.push(p);
        }
      }
    }
    for (const w of [...this.walkers]) if (Math.abs(this.path.project(w.root.position.x, w.root.position.z, this.sC, 300).s - this.sC) > 260) { this.crowd.remove(w); this.walkers = this.walkers.filter(x => x !== w); }
  }
  place(dt = 0) {
    const g = this.bus.group, m = this.m;
    const y = this.path.y(this.sC);
    const pitch = Math.atan(this.path.grade(this.sC)) * (Math.cos(angleWrap(this.h - this.path.heading(this.sC))) > 0 ? 1 : -1);
    this.bodyRoll = lerp(this.bodyRoll || 0, clamp(this.v * this.v / m.wb * Math.tan(this.steer) * 0.012, -0.05, 0.05), Math.min(1, dt * 3));
    this.bodyPitch = lerp(this.bodyPitch || 0, clamp(-(this.accel || 0) * 0.006, -0.03, 0.03), Math.min(1, dt * 3));
    g.position.set(this.x, y, this.z);
    g.rotation.set(0, 0, 0); g.rotation.y = this.h; g.rotateX(-pitch + this.bodyPitch); g.rotateZ(this.bodyRoll);
    // doors
    this.doorT = clamp(this.doorT + (this.doorOpen ? dt / 1.6 : -dt / 2.0), 0, 1);
    for (const d of this.bus.doors) { const u = d.userData; d.position.x = u.x0 + Math.min(1, this.doorT * 2) * 0.12; d.position.z = u.z0 + u.leaf * Math.max(0, this.doorT * 2 - 1) * 0.42; }
    // wheels
    this.wheelRot = (this.wheelRot || 0) + this.v * dt / this.bus.wr;
    for (const w of this.bus.wheels) { w.wh.rotation.x = this.wheelRot; if (w.front) w.pivot.rotation.y = this.steer; }
    // lights
    const blink = Math.floor(performance.now() / 400) % 2;
    const L = this.bus.lights;
    for (const l of L.indL) l.material.color.setHex((this.indicator === 1 || this.hazard) && blink ? 0xffb300 : 0x553300);
    for (const l of L.indR) l.material.color.setHex((this.indicator === -1 || this.hazard) && blink ? 0xffb300 : 0x553300);
    L.brake.color.setHex(this.brake > 0.1 ? 0xff1a00 : this.E.night > 0.4 ? 0x991010 : 0x550808);
    for (const h of L.head) h.material.color.setHex(this.E.night > 0.4 ? 0xffffff : 0xfff3d8);
    if (!this.spot) { this.spot = new THREE.SpotLight(0xfff2d8, 0, 90, 0.6, 0.5, 1.2); this.spot.position.set(0, 0.8, m.len / 2); this.spot.target.position.set(0, 0, m.len / 2 + 30); g.add(this.spot, this.spot.target); }
    this.spot.intensity = this.E.night > 0.4 ? 40 : 0;
  }
  focus() { return this.bus.group.position; }
  updateCamera(dt) {
    const cam = this.E.camera, g = this.bus.group;
    g.updateMatrixWorld();
    this.cockpit.group.visible = this.camMode === 'kabin';
    if (this.camMode === 'kabin') {
      const e = this.cockpit.eye.clone(); g.localToWorld(e); cam.position.copy(e);
      const q = new THREE.Quaternion(); g.getWorldQuaternion(q);
      cam.quaternion.copy(q).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI)).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(this.look.pitch, this.look.yaw, 0, 'YXZ')));
      cam.fov = 68; cam.near = 0.1;
    } else {
      const p = g.position, h = this.h, yaw = this.look.yaw;
      let pos, tgt = new THREE.Vector3(p.x, p.y + 2, p.z);
      if (this.camMode === 'luar') pos = new THREE.Vector3(p.x - Math.sin(h + yaw) * 17, p.y + 6.5 + this.look.pitch * 12, p.z - Math.cos(h + yaw) * 17);
      else if (this.camMode === 'samping') pos = new THREE.Vector3(p.x + Math.cos(h) * 9.5 + Math.sin(h) * 3, p.y + 2.3, p.z - Math.sin(h) * 9.5 + Math.cos(h) * 3);
      else if (this.camMode === 'atas') { pos = new THREE.Vector3(p.x - Math.sin(h) * 4, p.y + 34, p.z - Math.cos(h) * 4); }
      else { const hh = this.route.halte[this.hi] || this.route.halte[this.to]; const q = this.path.pos(hh.s + 18, this.corr.kerb + 2.5); pos = new THREE.Vector3(q.x, this.path.y(hh.s) + 2.6, q.z); }
      if (!this.camPos || this.camPrev !== this.camMode) this.camPos = pos.clone();
      this.camPos.lerp(pos, 1 - Math.exp(-dt * 5));
      cam.position.copy(this.camPos); cam.lookAt(tgt); cam.fov = 58; cam.near = 0.3;
    }
    this.camPrev = this.camMode;
    cam.updateProjectionMatrix();
  }
  hud() {
    const H = this.route.halte, h = H[this.hi], tt = this.tt.find(t => t.idx === this.hi);
    const doorS = this.sC + this.m.doors[0].z;
    // next turn instruction
    let turn = '';
    for (const j of this.route.junctions) if (j.turn && j.s > this.sC && j.s - this.sC < 400) { turn = (j.turn === 'L' ? '↰ Belok kiri ' : '↱ Belok kanan ') + Math.round(j.s - this.sC) + ' m'; break; }
    let sig = '';
    for (const j of this.route.junctions) if (j.signal && j.stopIn > this.sC && j.stopIn - this.sC < 150) { sig = j.state(0); break; }
    // minimap data (throttled)
    this.mapT = (this.mapT || 0) + 1;
    if (!this.mapCache || this.mapT % 6 === 0) {
      const pts = [], ahead = [];
      for (let s = Math.max(0, this.sC - 500); s < Math.min(this.path.length, this.sC + 900); s += 20) { const p = this.path.at(s); pts.push([p.x, p.z]); if (s >= this.sC) ahead.push([p.x, p.z]); }
      this.mapCache = { pts, ahead, stops: H.filter(x => Math.abs(x.s - this.sC) < 900).map(x => { const p = this.path.at(x.s); return { x: p.x, z: p.z, next: x === h }; }) };
    }
    const hint = this.phase === 'dwell' && this.doorOpen && this.hi < this.to ? 'Tutup pintu: F' : this.phase === 'dwell' && !this.doorOpen && Math.abs(this.v) < 0.5 ? 'Sein kanan (E) lalu gas (W)' : (h && Math.abs(h.s - doorS) < 3 && Math.abs(this.v) < 0.3 && !this.doorOpen) ? 'Buka pintu: F' : '';
    return {
      kind: 'bus', speed: Math.abs(this.v) * 3.6, limit: this.limit, gear: this.gear < 0 ? 'R' : this.m.engine === 'electric' ? 'D' : String(this.gi),
      next: h ? { name: h.name, code: this.def.code, dist: h.s - doorS, arr: tt?.arr } : null,
      clock: this.clock, score: Math.round(this.score), msgs: this.msgs, hint: hint || turn, stopGauge: this.phase !== 'dwell', passengers: this.passengers, doorOpen: !!this.doorOpen, indicator: this.indicator,
      timetable: this.tt.filter(t => t.idx >= this.hi).slice(0, 4).map(t => ({ name: H[t.idx].name, arr: t.arr, cur: t.idx === this.hi })),
      line: { color: this.def.colors[0], code: this.def.code, name: this.def.name },
      progress: (this.sC - H[this.from].s) / (H[this.to].s - H[this.from].s),
      stations: H.slice(this.from, this.to + 1).map(x => ({ name: x.name, f: (x.s - H[this.from].s) / (H[this.to].s - H[this.from].s) })),
      map: { ...this.mapCache, x: this.x, z: this.z, heading: Math.PI - this.h, turn }, light: sig,
    };
  }
  results() {
    const maxPts = Math.max(1, (this.to - this.from) * 500);
    const pct = clamp(this.score / maxPts, 0, 1.2);
    const grade = pct > 0.9 ? 'S' : pct > 0.75 ? 'A' : pct > 0.55 ? 'B' : pct > 0.35 ? 'C' : 'D';
    return { kind: 'bus', title: this.def.op + ' ' + this.def.code + ' · ' + this.def.name, bus: this.m.name, score: Math.round(this.score), grade, stops: this.stats.stops, crash: this.stats.crash, red: this.stats.red, noInd: this.stats.noInd, dist: (this.odo || 0) / 1000, passengers: this.carried };
  }
  dispose() { audio.stopLoops(); audio.silence(); this.crowd.clear(); this.traffic.dispose(); if (this.rail?.train) this.rail.train.dispose(this.E.scene); }
}
