// Driver's cab interior with live gauges, master controller and monitor (canvas textures).
import * as THREE from 'three';
import { GB, col } from './geo.js';
import { makeCanvas, toTex } from './tex.js';

export class Cab {
  constructor(spec, car) {
    this.spec = spec; this.car = car;
    const L = spec.len, hw = spec.w / 2, zf = L / 2 - 0.35;
    const g = new GB();
    const shell = col(spec.id === 'jr205' ? '#9fb5a8' : spec.id === 'ea202' ? '#a9b2ba' : spec.id.startsWith('lrt') || spec.id === 'mrtj' ? '#c9ccd0' : '#b7bcbf');
    const desk = col(spec.id === 'jr205' ? '#6f8a7c' : '#4b535a'), dark = col('#1d2024'), floor = col('#3a3d40');
    const z0 = zf - 2.6, z1 = zf - 0.05;
    const fl = 1.15;
    // floor, ceiling, side walls (inside faces), back wall
    g.quad([hw - 0.08, fl, z1], [-hw + 0.08, fl, z1], [-hw + 0.08, fl, z0], [hw - 0.08, fl, z0], floor);
    g.quad([hw - 0.1, 3.4, z0], [-hw + 0.1, 3.4, z0], [-hw + 0.1, 3.4, z1], [hw - 0.1, 3.4, z1], shell);
    for (const s of [1, -1]) {
      const x = s * (hw - 0.08);
      const lower = [[x, fl, z0], [x, fl, z1], [x, 2.05, z1], [x, 2.05, z0]];
      const upper = [[x, 2.95, z0], [x, 2.95, z1], [x, 3.4, z1], [x, 3.4, z0]];
      if (s > 0) { g.quad(lower[1], lower[0], lower[3], lower[2], shell); g.quad(upper[1], upper[0], upper[3], upper[2], shell); }
      else { g.quad(...lower, shell); g.quad(...upper, shell); }
      // side window frame posts
      g.box(x - s * 0.02, 2.5, z0 + 0.4, 0.05, 0.9, 0.12, shell);
    }
    g.quad([-hw + 0.08, fl, z0], [hw - 0.08, fl, z0], [hw - 0.08, 3.4, z0], [-hw + 0.08, 3.4, z0], shell);
    g.box(-0.2, 2.1, z0 + 0.03, 0.8, 1.9, 0.05, col('#6d7479')); // back door
    // windscreen frame (inner): pillars + sill + header
    g.box(0, 3.08, z1 - 0.12, spec.w - 0.2, 0.28, 0.25, dark);
    for (const x of [hw - 0.08, -hw + 0.08]) g.box(x, 2.5, z1 - 0.1, 0.08, 1.2, 0.12, dark);
    if (spec.front === 'jr205' || spec.front === 'm6000' || spec.front === 'm7000') g.box(spec.front === 'm7000' ? 0.42 : 0.06, 2.5, z1 - 0.1, 0.08, 1.1, 0.12, dark);
    // desk: slanted top with gauges, from x=-hw..hw
    const dz0 = z1 - 0.95, dz1 = z1 - 0.18;
    g.box(0, 1.55, (dz0 + dz1) / 2, spec.w - 0.25, 0.8, dz1 - dz0, desk);
    g.quad([hw - 0.15, 1.95, dz0], [-hw + 0.15, 1.95, dz0], [-hw + 0.15, 2.12, dz1], [hw - 0.15, 2.12, dz1], desk);
    // driver seat (left, +x)
    g.box(0.72, 1.62, z1 - 1.75, 0.55, 0.12, 0.55, col('#2f3a4a')); g.box(0.72, 2.0, z1 - 2.05, 0.55, 0.7, 0.12, col('#2f3a4a')); g.box(0.72, 1.38, z1 - 1.75, 0.12, 0.45, 0.12, dark);
    // sun visor
    g.box(0.7, 3.12, z1 - 0.35, 0.8, 0.02, 0.35, col('#2a3b2f'));
    const mat = this.mat = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide });
    this.mesh = new THREE.Mesh(g.build(), mat);
    this.group = new THREE.Group(); this.group.add(this.mesh);
    // gauges: speedometer (left of driver centre) + brake gauge + monitor
    this.spdC = makeCanvas(256, 256); this.spdT = toTex(this.spdC, { clampS: true, clampT: true });
    this.brkC = makeCanvas(256, 256); this.brkT = toTex(this.brkC, { clampS: true, clampT: true });
    this.monC = makeCanvas(512, 320); this.monT = toTex(this.monC, { clampS: true, clampT: true });
    const deskAng = Math.atan2(2.12 - 1.95, dz1 - dz0);
    const mk = (tex, w, h, x, y, z, ang) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: tex, toneMapped: false })); m.position.set(x, y, z); m.rotation.x = -Math.PI / 2 + ang; this.group.add(m); return m; };
    // panel facing the driver, tilted
    const panel = (tex, w, h, x, y, z) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: tex, toneMapped: false })); m.position.set(x, y, z); m.rotation.y = Math.PI; m.rotation.x = -0.55; m.rotateY(0); this.group.add(m); return m; };
    // instrument hood box
    const hood = new GB(); hood.box(0.45, 2.17, dz1 - 0.06, 1.5, 0.28, 0.1, col('#2a2e33')); hood.box(0.45, 2.32, dz1 - 0.12, 1.5, 0.03, 0.24, col('#22262a'));
    this.group.add(new THREE.Mesh(hood.build(), mat));
    this.spd = panel(this.spdT, 0.25, 0.25, 0.86, 2.17, dz1 - 0.12);
    this.brk = panel(this.brkT, 0.22, 0.22, 0.54, 2.17, dz1 - 0.12);
    this.mon = panel(this.monT, 0.46, 0.29, -0.42, 2.18, dz1 - 0.22);
    for (const m of [this.spd, this.brk]) m.rotation.set(0.12, Math.PI, 0);
    this.mon.rotation.set(0.35, Math.PI + 0.25, 0);
    // master controller (one-handle) to the right of the driver: lever on a quadrant
    const mc = new GB(); mc.box(0, 0, 0, 0.18, 0.12, 0.42, dark);
    this.mcBase = new THREE.Mesh(mc.build(), mat); this.mcBase.position.set(0.25, 2.08, dz0 + 0.22); this.group.add(this.mcBase);
    const lev = new GB(); lev.box(0, 0.1, 0, 0.04, 0.2, 0.04, col('#888')); lev.box(0, 0.21, 0, 0.16, 0.05, 0.05, col('#111'));
    this.lever = new THREE.Mesh(lev.build(), mat); this.lever.position.set(0.25, 2.12, dz0 + 0.22); this.group.add(this.lever);
    // cab light
    this.light = new THREE.PointLight(0xfff0d0, 0, 4, 2); this.light.position.set(0, 3.2, z1 - 1.2); this.group.add(this.light);
    car.group.add(this.group);
    this.eye = new THREE.Vector3(0.66, 2.5, z1 - 1.05);
    this.t = 0;
    this.drawGauges(0, 0, 0, 0, {});
  }
  setNight(n) { this.light.intensity = n > 0.5 ? 1.2 : 0; const k = 0.9 - n * 0.45; this.mat.color.setRGB(k, k, k); }
  update(dt, st) {
    // lever: notch -9..+5 mapped to angle
    const n = st.notch, ang = n > 0 ? -n * 0.11 : -n * 0.07;
    this.lever.rotation.x += (ang - this.lever.rotation.x) * Math.min(1, dt * 12);
    this.t += dt;
    if (this.t > 0.07) { this.t = 0; this.drawGauges(st.v, st.bc, st.notch, st.amp, st); }
  }
  drawGauges(v, bc, notch, amp, st) {
    const kmh = v * 3.6;
    // speedometer
    let g = this.spdC.getContext('2d'); const W = 256;
    g.fillStyle = '#0d0f12'; g.fillRect(0, 0, W, W);
    g.beginPath(); g.arc(128, 128, 120, 0, 7); g.fillStyle = '#f3f3ee'; g.fill(); g.lineWidth = 6; g.strokeStyle = '#222'; g.stroke();
    const a0 = Math.PI * 0.75, span = Math.PI * 1.5, vmax = 120;
    g.lineCap = 'butt';
    for (let k = 0; k <= vmax; k += 5) {
      const a = a0 + span * k / vmax, r1 = 112, r0 = k % 10 ? 102 : 94;
      g.beginPath(); g.moveTo(128 + Math.cos(a) * r0, 128 + Math.sin(a) * r0); g.lineTo(128 + Math.cos(a) * r1, 128 + Math.sin(a) * r1); g.lineWidth = k % 10 ? 2 : 4; g.strokeStyle = '#111'; g.stroke();
      if (k % 20 === 0) { g.fillStyle = '#111'; g.font = 'bold 20px Arial'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(k, 128 + Math.cos(a) * 76, 128 + Math.sin(a) * 76); }
    }
    // limit marker
    if (st.limit) { const a = a0 + span * Math.min(st.limit, vmax) / vmax; g.beginPath(); g.arc(128, 128, 116, a - 0.03, a + 0.03); g.lineWidth = 10; g.strokeStyle = '#e02020'; g.stroke(); }
    g.fillStyle = '#333'; g.font = '14px Arial'; g.fillText('km/h', 128, 168);
    g.font = 'bold 26px "Courier New",monospace'; g.fillStyle = '#c01818'; g.fillText(String(Math.round(kmh)).padStart(3, ' '), 128, 200);
    const a = a0 + span * Math.min(kmh, vmax) / vmax;
    g.beginPath(); g.moveTo(128 - Math.cos(a) * 14, 128 - Math.sin(a) * 14); g.lineTo(128 + Math.cos(a) * 100, 128 + Math.sin(a) * 100); g.lineWidth = 5; g.strokeStyle = '#d01010'; g.stroke();
    g.beginPath(); g.arc(128, 128, 10, 0, 7); g.fillStyle = '#222'; g.fill();
    this.spdT.needsUpdate = true;
    // brake cylinder gauge (kPa) with two needles: BC (red) and MR (black)
    g = this.brkC.getContext('2d');
    g.fillStyle = '#0d0f12'; g.fillRect(0, 0, W, W);
    g.beginPath(); g.arc(128, 128, 120, 0, 7); g.fillStyle = '#f3f3ee'; g.fill(); g.lineWidth = 6; g.strokeStyle = '#222'; g.stroke();
    for (let k = 0; k <= 10; k++) { const aa = a0 + span * k / 10; g.beginPath(); g.moveTo(128 + Math.cos(aa) * 98, 128 + Math.sin(aa) * 98); g.lineTo(128 + Math.cos(aa) * 112, 128 + Math.sin(aa) * 112); g.lineWidth = 3; g.strokeStyle = '#111'; g.stroke(); if (k % 2 === 0) { g.fillStyle = '#111'; g.font = 'bold 18px Arial'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(k * 100, 128 + Math.cos(aa) * 76, 128 + Math.sin(aa) * 76); } }
    g.fillStyle = '#333'; g.font = '13px Arial'; g.fillText('kPa', 128, 170);
    const needle = (val, c) => { const aa = a0 + span * Math.min(val, 1000) / 1000; g.beginPath(); g.moveTo(128, 128); g.lineTo(128 + Math.cos(aa) * 96, 128 + Math.sin(aa) * 96); g.lineWidth = 4; g.strokeStyle = c; g.stroke(); };
    needle(780 + Math.sin(performance.now() / 4000) * 30, '#111'); needle(bc * 440, '#d01010');
    g.beginPath(); g.arc(128, 128, 8, 0, 7); g.fillStyle = '#222'; g.fill();
    this.brkT.needsUpdate = true;
    // monitor
    g = this.monC.getContext('2d');
    g.fillStyle = '#04121a'; g.fillRect(0, 0, 512, 320);
    g.fillStyle = '#0a3a52'; g.fillRect(0, 0, 512, 40);
    g.fillStyle = '#e8f6ff'; g.font = 'bold 22px Arial'; g.textAlign = 'left'; g.textBaseline = 'middle';
    g.fillText((st.trainNo || 'KA') + '  ' + (st.clockStr || ''), 12, 21);
    const nn = notch > 0 ? 'P' + notch : notch === 0 ? 'N' : notch <= -9 ? 'EB' : 'B' + (-notch);
    g.font = 'bold 72px Arial'; g.fillStyle = notch > 0 ? '#5dff8a' : notch < 0 ? '#ffb02e' : '#ffffff';
    g.fillText(nn, 20, 110);
    g.font = 'bold 22px Arial'; g.fillStyle = '#9fd3ef';
    g.fillText('Berikut: ' + (st.nextName || '-'), 20, 175);
    g.fillText('Jarak: ' + (st.nextDist != null ? (st.nextDist >= 1000 ? (st.nextDist / 1000).toFixed(2) + ' km' : Math.round(st.nextDist) + ' m') : '-'), 20, 210);
    g.fillText('Batas: ' + (st.limit || '-') + ' km/h', 20, 245);
    g.fillStyle = st.doorsClosed ? '#5dff8a' : '#ff5a5a'; g.fillText(st.doorsClosed ? '● PINTU TERTUTUP' : '● PINTU TERBUKA', 20, 285);
    // traction bar
    g.fillStyle = '#123'; g.fillRect(300, 60, 180, 30); g.fillStyle = amp >= 0 ? '#5dff8a' : '#ffb02e'; g.fillRect(390, 60, Math.max(-90, Math.min(90, amp * 90)), 30);
    g.strokeStyle = '#4a7a9a'; g.strokeRect(300, 60, 180, 30); g.fillStyle = '#9fd3ef'; g.font = '16px Arial'; g.fillText('Tarik / Rem', 330, 105);
    // signal aspect box
    if (st.sig) { g.fillStyle = '#123'; g.fillRect(380, 140, 100, 120); const cc = { g: '#22ff66', y: '#ffc400', r: '#ff2a1a' }[st.sig.aspect] || '#555'; g.beginPath(); g.arc(430, 185, 28, 0, 7); g.fillStyle = cc; g.fill(); g.fillStyle = '#cfe'; g.font = '16px Arial'; g.textAlign = 'center'; g.fillText(Math.round(st.sig.dist) + ' m', 430, 240); }
    this.monT.needsUpdate = true;
  }
  dispose() { this.car.group.remove(this.group); }
}
