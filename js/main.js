// Boot, game loop, input routing, session start/finish.
import { Engine } from './engine.js';
import { loadAssets } from './assets.js';
import { setAniso } from './tex.js';
import { audio } from './audio.js';
import { TrainMode } from './trainMode.js';
import { BusMode } from './busMode.js';
import { UI, store } from './ui.js';

const canvas = document.getElementById('gl');
const game = window.__game = {
  engine: null, mode: null, renderer: null, paused: false, lastCfg: null,
  settings: Object.assign({ quality: matchMedia('(pointer: coarse)').matches ? 'rendah' : 'sedang', vol: 0.8, tts: true, touch: 'auto' }, store.get('settings', {})),
  saveSettings() { store.set('settings', this.settings); audio.setVolume(this.settings.vol); audio.speech = this.settings.tts; },
  async start(cfg) {
    this.lastCfg = cfg;
    audio.start(); audio.setVolume(this.settings.vol); audio.speech = this.settings.tts;
    ui.loading(true, cfg.mode === 'train' ? 'Menyiapkan perjalanan…' : 'Menyiapkan bus…', cfg.mode === 'train' ? 'Membangun rel, stasiun, sinyal, dan kota di sepanjang jalur.' : 'Membangun jalan, halte, dan lalu lintas.');
    try {
      if (!assetsPromise) assetsPromise = loadAssets('assets/', (f) => ui.progress(f * 0.4));
      await assetsPromise;
      if (this.mode) { this.mode.dispose(); this.mode = null; }
      if (this.engine) this.engine.dispose();
      this.engine = new Engine(canvas, this.settings.quality, this.renderer); if (typeof perf !== "undefined") { perf.scale = 1; perf.warned = false; }
      this.renderer = this.engine.renderer;
      setAniso(Math.min(8, this.renderer.capabilities.getMaxAnisotropy()));
      this.engine.setWeather(cfg.rain || 0);
      this.engine.setClock(cfg.startSec);
      const M = cfg.mode === 'train' ? TrainMode : BusMode;
      const mode = new M(this, cfg);
      await mode.init((f) => ui.progress(0.4 + f * 0.6));
      this.mode = mode;
      ui.loading(false);
      ui.startHud(cfg.mode);
      this.paused = false;
      last = performance.now();
    } catch (e) {
      console.error(e);
      ui.loading(true, 'Gagal memuat', String(e && e.message || e));
      setTimeout(() => { ui.loading(false); ui.showMenu(); }, 4000);
    }
  },
  pause(on) {
    if (!this.mode) return;
    this.paused = on; this.mode.paused = on;
    ui.showPause(on, on ? 'Permainan dijeda. Skor saat ini: ' + Math.round(this.mode.score || 0) : '');
    if (on) { audio.horn(false); audio.ctx && audio.ctx.suspend(); } else { audio.ctx && audio.ctx.resume(); last = performance.now(); }
  },
  finish(res) {
    this.paused = true;
    ui.showResults(res, () => this.quit(), () => this.start(this.lastCfg));
  },
  quit() {
    if (this.mode) { this.mode.dispose(); this.mode = null; }
    audio.ctx && audio.ctx.resume();
    this.paused = false;
    ui.showMenu();
  },
};
let assetsPromise = null;
const ui = new UI(game);

// ---------------- input ----------------
const KEYMAP_TRAIN = { KeyO: 'auto', ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down', KeyE: 'eb', Space: 'horn', KeyH: 'horn', KeyA: 'doorL', KeyD: 'doorR', KeyC: 'cam', KeyN: 'neutral' };
const KEYMAP_BUS = { KeyO: 'auto', KeyQ: 'indL', KeyE: 'indR', KeyF: 'door', Space: 'horn', KeyH: 'horn', KeyR: 'reverse', KeyC: 'cam', KeyG: 'hazard' };
addEventListener('keydown', (e) => {
  const m = game.mode; if (!m) return;
  if (e.code === 'Escape' || e.code === 'KeyP') { game.pause(!game.paused); e.preventDefault(); return; }
  if (game.paused) return;
  const map = m.kind === 'train' ? KEYMAP_TRAIN : KEYMAP_BUS;
  if (m.kind === 'bus' && m.key) m.key(e.code, true);
  const a = map[e.code];
  if (a) { e.preventDefault(); if (e.repeat && a !== 'up' && a !== 'down') return; m.input(a, true); }
});
addEventListener('keyup', (e) => {
  const m = game.mode; if (!m) return;
  if (m.kind === 'bus' && m.key) m.key(e.code, false);
  const map = m.kind === 'train' ? KEYMAP_TRAIN : KEYMAP_BUS;
  const a = map[e.code]; if (a === 'horn') m.input('horn', false);
});
let drag = null;
canvas.addEventListener('pointerdown', (e) => { drag = { x: e.clientX, y: e.clientY }; canvas.setPointerCapture(e.pointerId); });
canvas.addEventListener('pointermove', (e) => { if (!drag || !game.mode) return; game.mode.lookDrag?.(e.clientX - drag.x, e.clientY - drag.y); drag = { x: e.clientX, y: e.clientY }; });
canvas.addEventListener('pointerup', () => { drag = null; });
canvas.addEventListener('wheel', (e) => { game.mode?.zoom?.(e.deltaY); }, { passive: true });
document.addEventListener('visibilitychange', () => { if (document.hidden && game.mode && !game.paused) game.pause(true); });

// ---------------- loop ----------------
let last = performance.now(), clockAcc = 0;
// adaptive resolution: keep the frame time near 30-60 fps on slower phones
const perf = { acc: 0, n: 0, t: 0, scale: 1, warned: false };
function adapt(rawDt) {
  const E = game.engine; if (!E || game.paused) return;
  perf.acc += rawDt; perf.n++; perf.t += rawDt;
  if (perf.t < 2.5) return;
  const avg = perf.acc / perf.n; perf.acc = 0; perf.n = 0; perf.t = 0;
  const base = Math.min(window.devicePixelRatio || 1, E.q.pr);
  let sc = perf.scale;
  if (avg > 0.036) sc = Math.max(0.55, sc - 0.12); else if (avg < 0.02) sc = Math.min(1, sc + 0.08);
  if (sc !== perf.scale) { perf.scale = sc; E.renderer.setPixelRatio(base * sc); E.resize(); }
  if (avg > 0.05 && sc <= 0.56 && !perf.warned && game.settings.quality !== 'rendah' && game.mode?.msg) { perf.warned = true; game.mode.msg('Grafis terasa berat? Pilih kualitas "Rendah" di Pengaturan.', 6); }
}
function frame(now) {
  requestAnimationFrame(frame);
  if (window.__TEST__) { last = now; return; }
  const raw = (now - last) / 1000;
  const dt = Math.min(0.05, raw); last = now;
  step(dt);
  if (raw < 0.5) adapt(raw);
}
function step(dt) {
  const m = game.mode, E = game.engine;
  if (!m || !E) return;
  if (!game.paused) {
    m.update(dt);
    clockAcc += dt;
    if (clockAcc > 0.5) { clockAcc = 0; E.setClock(m.clock); }
  }
  E.update(dt, m.focus ? m.focus() : E.camera.position);
  E.render();
  ui.hud(m.hud());
}
requestAnimationFrame(frame);
// test hooks
window.__step = (n = 1, dt = 1 / 30) => { for (let i = 0; i < n; i++) { const m = game.mode; if (m && !game.paused) { m.update(dt); } } const E = game.engine; if (E && game.mode) { E.setClock(game.mode.clock); E.update(dt, game.mode.focus ? game.mode.focus() : E.camera.position); E.render(); ui.lastHud = 0; ui.hud(game.mode.hud()); } };
window.__ready = true; document.getElementById("bootErr")?.remove();

// Keep settings and the last route/vehicle choice across artifact republishes (plain JSON, no secrets).
try {
  const hot = window.claude?.hot;
  if (hot) {
    hot.snapshot?.(() => ({ settings: game.settings, sel: store.get('sel', null) }));
    const apply = (d) => { if (d && d.settings) { Object.assign(game.settings, d.settings); game.saveSettings?.(); } if (d && d.sel) store.set('sel', d.sel); };
    if (hot.ready) hot.ready(apply); else apply(hot.data || {});
  }
} catch (e) { /* not in the artifact viewer */ }

// Installable / offline when self-hosted (e.g. GitHub Pages). Silently skipped where service workers are not allowed.
try {
  if ('serviceWorker' in navigator && location.protocol === 'https:' && !window.__TEST__) {
    window.addEventListener('load', () => { navigator.serviceWorker.register('sw.js').catch(() => {}); });
  }
} catch (e) { /* not available here */ }
