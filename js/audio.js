// Synthesised audio (Web Audio): traction motors (VVVF / chopper), rolling noise, horns,
// door chimes, level-crossing bells, bus diesel/electric engine, telolet horn, ambience,
// plus station announcements via the browser's speech synthesis (Indonesian voice if present).
export class Audio {
  constructor() { this.ctx = null; this.enabled = true; this.vol = 0.8; this.speech = true; this.nodes = {}; }
  start() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    try { this.ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { this.ctx = null; return; }
    const c = this.ctx;
    this.master = c.createGain(); this.master.gain.value = this.vol;
    const comp = c.createDynamicsCompressor(); comp.threshold.value = -16; comp.ratio.value = 4;
    this.master.connect(comp); comp.connect(c.destination);
    const len = c.sampleRate * 2, buf = c.createBuffer(1, len, c.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    this.noiseBuf = buf;
    // brown noise for rumble
    const bb = c.createBuffer(1, len, c.sampleRate), bd = bb.getChannelData(0); let last = 0;
    for (let i = 0; i < len; i++) { last = (last + 0.02 * (Math.random() * 2 - 1)) / 1.02; bd[i] = last * 3.5; }
    this.brownBuf = bb;
  }
  setVolume(v) { this.vol = v; if (this.master) this.master.gain.value = v; }
  noise(brown = false) { const s = this.ctx.createBufferSource(); s.buffer = brown ? this.brownBuf : this.noiseBuf; s.loop = true; s.start(); return s; }
  gain(v = 0, dest = this.master) { const g = this.ctx.createGain(); g.gain.value = v; g.connect(dest); return g; }
  filt(type, f, q = 1) { const b = this.ctx.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; return b; }
  osc(type, f) { const o = this.ctx.createOscillator(); o.type = type; o.frequency.value = f; o.start(); return o; }
  set(param, v, tc = 0.05) { if (!this.ctx) return; param.setTargetAtTime(v, this.ctx.currentTime, tc); }

  // ---------------- train ----------------
  trainStart(kind) {
    if (!this.ctx) return; this.stopLoops();
    const N = this.nodes = { kind };
    // traction
    N.motorG = this.gain(0); N.motorF = this.filt('bandpass', 400, 2.5); N.motorF.connect(N.motorG);
    N.motor = this.osc('sawtooth', 60); N.motor.connect(N.motorF);
    N.carG = this.gain(0); N.carF = this.filt('bandpass', 1200, 6); N.carF.connect(N.carG);
    N.car = this.osc(kind.startsWith('chopper') ? 'sine' : 'square', 1000); N.car.connect(N.carF);
    N.car2 = this.osc('sawtooth', 500); const c2g = this.ctx.createGain(); c2g.gain.value = 0.35; N.car2.connect(c2g); c2g.connect(N.carF);
    // rolling + wind
    N.rollG = this.gain(0); N.rollF = this.filt('lowpass', 300, 0.7); N.rollF.connect(N.rollG); this.noise(true).connect(N.rollF);
    N.windG = this.gain(0); N.windF = this.filt('bandpass', 900, 0.5); N.windF.connect(N.windG); this.noise().connect(N.windF);
    // flange squeal & brake squeal
    N.sqG = this.gain(0); N.sq = this.osc('sine', 2900); N.sq.connect(N.sqG);
    N.bsG = this.gain(0); N.bs = this.osc('triangle', 1650); N.bs.connect(N.bsG);
    // compressor (idle chug)
    N.compG = this.gain(0); N.compF = this.filt('lowpass', 180, 1); N.compF.connect(N.compG); this.noise(true).connect(N.compF);
    N.compLfo = this.osc('square', 7); const lg = this.ctx.createGain(); lg.gain.value = 0.5; N.compLfo.connect(lg); lg.connect(N.compG.gain);
    // ATS warning bell
    N.atsG = this.gain(0); N.ats = this.osc('square', 1300); const atsF = this.filt('bandpass', 1300, 8); N.ats.connect(atsF); atsF.connect(N.atsG);
    N.atsLfo = this.osc('square', 12); const alg = this.ctx.createGain(); alg.gain.value = 0; N.atsLfo.connect(alg); alg.connect(N.atsG.gain); N.atsAmp = alg;
    N.horn = null; N.lastJoint = 0;
  }
  trainUpdate(st) {
    const N = this.nodes; if (!this.ctx || !N.motor) return;
    const kmh = st.v * 3.6, eff = Math.abs(st.effort); // effort -1..1 (neg = braking/regen)
    const kind = N.kind;
    const fm = 8 + kmh * 7.5; // motor fundamental
    this.set(N.motor.frequency, fm, 0.05);
    this.set(N.motorF.frequency, Math.max(120, fm * 2.2), 0.05);
    let carrier;
    if (kind.startsWith('chopper')) carrier = kind === 'chopper7' ? 520 : 660;
    else if (kind === 'vvvf205') carrier = kmh < 25 ? 1400 + kmh * 6 : kmh < 45 ? fm * 7 : kmh < 62 ? fm * 3 : fm * 1.5;
    else if (kind === 'igbt2') carrier = kmh < 20 ? 1050 : kmh < 40 ? fm * 9 : kmh < 60 ? fm * 5 : fm * 3;
    else carrier = kmh < 18 ? 780 + kmh * 18 : kmh < 38 ? fm * 9 : kmh < 58 ? fm * 3 : fm * 1.3;
    this.set(N.car.frequency, Math.min(4500, carrier), 0.03);
    this.set(N.car2.frequency, Math.min(3000, carrier * 0.5), 0.03);
    this.set(N.carF.frequency, Math.min(5000, carrier), 0.05);
    const moving = st.v > 0.05 ? 1 : 0;
    const traction = eff * moving * (kmh < 95 ? 1 : 0.5);
    this.set(N.motorG.gain, 0.10 * traction + 0.01 * moving, 0.08);
    this.set(N.carG.gain, (kind.startsWith('chopper') ? 0.05 : 0.07) * traction * (kmh < 80 ? 1 : 0.6), 0.08);
    this.set(N.rollG.gain, Math.min(0.55, kmh / 160), 0.2);
    this.set(N.rollF.frequency, 160 + kmh * 6, 0.2);
    this.set(N.windG.gain, Math.min(0.12, (kmh / 100) ** 2 * 0.12) * (st.cab ? 0.5 : 1), 0.3);
    this.set(N.sqG.gain, Math.min(0.05, Math.max(0, st.curv * 900 - 0.4) * 0.02) * moving * (kmh > 10 ? 1 : 0), 0.2);
    this.set(N.bsG.gain, st.braking && kmh < 14 && kmh > 0.5 ? 0.035 * (1 - kmh / 14) : 0, 0.1);
    this.set(N.compG.gain, st.v < 0.1 ? 0.05 : 0.0, 0.5);
    this.set(N.atsAmp.gain, st.warn ? 0.06 : 0, 0.02);
    // joint clacks
    if (st.joint && kmh > 3) this.clack(Math.min(1, kmh / 80));
  }
  clack(v) {
    const c = this.ctx, t = c.currentTime;
    for (const dt of [0, 0.07]) {
      const s = c.createBufferSource(); s.buffer = this.noiseBuf; const f = this.filt('bandpass', 380, 1.4); const g = c.createGain();
      g.gain.setValueAtTime(0, t + dt); g.gain.linearRampToValueAtTime(0.25 * v, t + dt + 0.004); g.gain.exponentialRampToValueAtTime(0.001, t + dt + 0.12);
      s.connect(f); f.connect(g); g.connect(this.master); s.start(t + dt, Math.random()); s.stop(t + dt + 0.15);
    }
  }
  horn(on, kind = 'krl') {
    if (!this.ctx) return;
    const c = this.ctx;
    if (on && !this.hornN) {
      const g = this.gain(0); const f = this.filt('lowpass', 2600, 0.8); f.connect(g);
      const freqs = kind === 'loco' ? [277, 349, 415] : kind === 'bus' ? [370, 466] : [311, 392];
      const os = freqs.map(fr => { const o = this.osc('sawtooth', fr); o.connect(f); return o; });
      g.gain.setTargetAtTime(0.16, c.currentTime, 0.03);
      this.hornN = { g, os };
    } else if (!on && this.hornN) {
      const h = this.hornN; this.hornN = null;
      h.g.gain.setTargetAtTime(0, c.currentTime, 0.06);
      setTimeout(() => h.os.forEach(o => o.stop()), 400);
    }
  }
  telolet() { // classic Indonesian multi-tone bus horn melody
    if (!this.ctx) return;
    const c = this.ctx, t0 = c.currentTime;
    const seq = [[523, 0.16], [659, 0.16], [784, 0.16], [659, 0.16], [880, 0.34], [784, 0.16], [659, 0.4]];
    let t = t0;
    const g = this.gain(0); const f = this.filt('lowpass', 3500, 0.7); f.connect(g);
    for (const [fr, d] of seq) {
      const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = fr; o.connect(f);
      o.start(t); o.stop(t + d * 0.95);
      g.gain.setValueAtTime(0.13, t); g.gain.setValueAtTime(0.13, t + d * 0.85); g.gain.linearRampToValueAtTime(0.02, t + d * 0.95);
      t += d;
    }
    g.gain.setValueAtTime(0, t + 0.05);
  }
  chime(kind = 'door') {
    if (!this.ctx) return;
    const c = this.ctx, t = c.currentTime;
    const notes = kind === 'door' ? [[880, 0], [698, 0.32]] : kind === 'station' ? [[784, 0], [988, 0.25], [1175, 0.5], [988, 0.75], [784, 1.0]] : [[1046, 0]];
    for (const [f, dt] of notes) {
      const o = c.createOscillator(); o.type = 'sine'; o.frequency.value = f; const g = c.createGain();
      g.gain.setValueAtTime(0, t + dt); g.gain.linearRampToValueAtTime(0.14, t + dt + 0.01); g.gain.exponentialRampToValueAtTime(0.001, t + dt + 0.9);
      o.connect(g); g.connect(this.master); o.start(t + dt); o.stop(t + dt + 1);
    }
  }
  whoosh(dur = 1.2, v = 0.3) { // door motor / air release
    if (!this.ctx) return;
    const c = this.ctx, t = c.currentTime, s = c.createBufferSource(); s.buffer = this.noiseBuf;
    const f = this.filt('highpass', 1500, 0.7), g = c.createGain();
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v * 0.25, t + 0.05); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    s.connect(f); f.connect(g); g.connect(this.master); s.start(t, Math.random()); s.stop(t + dur + 0.1);
  }
  whistle() { // conductor's whistle
    if (!this.ctx) return;
    const c = this.ctx, t = c.currentTime, o = c.createOscillator(), g = c.createGain(), lfo = c.createOscillator(), lg = c.createGain();
    o.type = 'sine'; o.frequency.value = 2900; lfo.frequency.value = 28; lg.gain.value = 120; lfo.connect(lg); lg.connect(o.frequency);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.08, t + 0.03); g.gain.setValueAtTime(0.08, t + 0.9); g.gain.linearRampToValueAtTime(0, t + 1.0);
    o.connect(g); g.connect(this.master); o.start(t); lfo.start(t); o.stop(t + 1.05); lfo.stop(t + 1.05);
  }
  bell(gain) { // level crossing bell (call ~2 Hz)
    if (!this.ctx || gain < 0.01) return;
    const c = this.ctx, t = c.currentTime;
    for (const [f, a] of [[1240, 1], [2480, 0.4], [3720, 0.2]]) {
      const o = c.createOscillator(); o.type = 'sine'; o.frequency.value = f; const g = c.createGain();
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.12 * a * gain, t + 0.003); g.gain.exponentialRampToValueAtTime(0.001, t + 0.35);
      o.connect(g); g.connect(this.master); o.start(t); o.stop(t + 0.4);
    }
  }
  // ---------------- bus ----------------
  busStart(electric) {
    if (!this.ctx) return; this.stopLoops();
    const N = this.nodes = { kind: electric ? 'ebus' : 'diesel' };
    if (electric) {
      N.eG = this.gain(0); N.e = this.osc('sawtooth', 200); N.eF = this.filt('bandpass', 800, 5); N.e.connect(N.eF); N.eF.connect(N.eG);
    } else {
      N.engG = this.gain(0.05); N.engF = this.filt('lowpass', 420, 1.2); N.engF.connect(N.engG);
      N.eng = this.osc('sawtooth', 40); N.eng.connect(N.engF); N.eng2 = this.osc('square', 20); const g2 = this.ctx.createGain(); g2.gain.value = 0.4; N.eng2.connect(g2); g2.connect(N.engF);
      N.rumble = this.noise(true); const rf = this.filt('lowpass', 120, 1); N.rumble.connect(rf); rf.connect(N.engG);
      N.turbo = this.osc('sine', 2400); N.turboG = this.gain(0); N.turbo.connect(N.turboG);
    }
    N.rollG = this.gain(0); N.rollF = this.filt('lowpass', 500, 0.7); N.rollF.connect(N.rollG); this.noise(true).connect(N.rollF);
    N.tickT = 0;
  }
  busUpdate(st, dt) {
    const N = this.nodes; if (!this.ctx) return;
    const kmh = st.v * 3.6;
    if (N.kind === 'ebus') {
      this.set(N.e.frequency, 120 + kmh * 28, 0.05); this.set(N.eF.frequency, 400 + kmh * 40, 0.05);
      this.set(N.eG.gain, 0.02 + st.throttle * 0.06 * (kmh < 70 ? 1 : 0.5), 0.1);
    } else if (N.eng) {
      const rpm = st.rpm || 700, f = rpm / 60 * 3;
      this.set(N.eng.frequency, f, 0.05); this.set(N.eng2.frequency, f / 2, 0.05);
      this.set(N.engF.frequency, 260 + st.throttle * 700, 0.08);
      this.set(N.engG.gain, 0.05 + st.throttle * 0.12, 0.08);
      this.set(N.turboG.gain, st.throttle * Math.min(1, rpm / 2200) * 0.012, 0.2); this.set(N.turbo.frequency, 1800 + rpm * 0.8, 0.2);
    }
    this.set(N.rollG.gain, Math.min(0.35, kmh / 140), 0.2);
    if (st.indicator) { N.tickT += dt; if (N.tickT > 0.4) { N.tickT = 0; this.tick(); } }
  }
  tick() { const c = this.ctx, t = c.currentTime, o = c.createOscillator(), g = c.createGain(); o.type = 'square'; o.frequency.value = 1800; g.gain.setValueAtTime(0.05, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.03); o.connect(g); g.connect(this.master); o.start(t); o.stop(t + 0.04); }
  thud(v = 1) { if (!this.ctx) return; const c = this.ctx, t = c.currentTime, s = c.createBufferSource(); s.buffer = this.brownBuf; const g = c.createGain(); g.gain.setValueAtTime(0.9 * v, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.4); s.connect(g); g.connect(this.master); s.start(t); s.stop(t + 0.45); }
  // ---------------- ambience ----------------
  ambience(kind, rain = 0) {
    if (!this.ctx) return;
    if (!this.amb) {
      this.amb = { cityG: this.gain(0), rainG: this.gain(0), birdT: 0, motoT: 0 };
      const cf = this.filt('bandpass', 500, 0.4); cf.connect(this.amb.cityG); this.noise(true).connect(cf);
      const rf = this.filt('highpass', 2500, 0.3); rf.connect(this.amb.rainG); this.noise().connect(rf);
    }
    this.set(this.amb.cityG.gain, kind === 'city' ? 0.06 : 0.015, 1);
    this.set(this.amb.rainG.gain, rain * 0.12, 1);
  }
  ambTick(dt, kind) {
    if (!this.ctx || !this.amb) return;
    this.amb.birdT -= dt; this.amb.motoT -= dt;
    if (kind !== 'city' && this.amb.birdT < 0) { this.amb.birdT = 2 + Math.random() * 6; this.bird(); }
    if (kind === 'city' && this.amb.motoT < 0) { this.amb.motoT = 1.5 + Math.random() * 4; this.moto(); }
  }
  bird() { const c = this.ctx, t = c.currentTime; for (let k = 0; k < 3; k++) { const o = c.createOscillator(), g = c.createGain(); o.type = 'sine'; const f = 2800 + Math.random() * 1500; o.frequency.setValueAtTime(f, t + k * 0.12); o.frequency.exponentialRampToValueAtTime(f * 1.3, t + k * 0.12 + 0.08); g.gain.setValueAtTime(0, t + k * 0.12); g.gain.linearRampToValueAtTime(0.015, t + k * 0.12 + 0.02); g.gain.linearRampToValueAtTime(0, t + k * 0.12 + 0.09); o.connect(g); g.connect(this.master); o.start(t + k * 0.12); o.stop(t + k * 0.12 + 0.1); } }
  moto() { const c = this.ctx, t = c.currentTime, o = c.createOscillator(), g = c.createGain(), f = this.filt('lowpass', 900, 1); o.type = 'sawtooth'; const b = 90 + Math.random() * 60; o.frequency.setValueAtTime(b, t); o.frequency.linearRampToValueAtTime(b * 1.6, t + 1.2); o.frequency.linearRampToValueAtTime(b * 1.2, t + 2.2); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.025, t + 0.8); g.gain.linearRampToValueAtTime(0, t + 2.3); o.connect(f); f.connect(g); g.connect(this.master); o.start(t); o.stop(t + 2.4); }
  stopLoops() {
    const N = this.nodes;
    for (const k in N) { const n = N[k]; if (n && n.disconnect && n !== this.master) { try { n.stop && n.stop(); } catch (e) { } try { n.disconnect(); } catch (e) { } } }
    this.nodes = {};
  }
  // ---------------- speech ----------------
  say(text) {
    if (!this.speech || !window.speechSynthesis) return;
    try {
      const u = new SpeechSynthesisUtterance(text);
      const vs = speechSynthesis.getVoices();
      const v = vs.find(v => /id[-_]ID/i.test(v.lang)) || vs.find(v => /^id/i.test(v.lang));
      if (v) u.voice = v; u.lang = 'id-ID'; u.rate = 1.0; u.pitch = 1.05; u.volume = Math.min(1, this.vol * 1.1);
      speechSynthesis.cancel(); speechSynthesis.speak(u);
    } catch (e) { }
  }
  silence() { try { window.speechSynthesis && speechSynthesis.cancel(); } catch (e) { } }
}
export const audio = new Audio();
