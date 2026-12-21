// Menus, setup screens, HUD rendering and touch controls.
import { RAIL_ROUTES } from './routes.js';
import { TRAINS } from './trains.js';
import { BUS_ROUTES, BUS_MODELS } from './busRoutes.js';
import { fmtTime, fmtHM, clamp } from './util.js';

// on touch screens, show button names instead of keyboard keys
const TOUCH_HINT = {
  'Tutup pintu: A': 'Tutup pintu: tombol PINTU KIRI', 'Buka pintu kiri: A': 'Buka pintu: tombol PINTU KIRI',
  'Klakson (Spasi) lalu tuas ke P (W/↑)': 'KLAKSON, lalu geser tuas ke P',
  'Tutup pintu: F': 'Tutup pintu: tombol PINTU', 'Buka pintu: F': 'Buka pintu: tombol PINTU', 'Sein kanan (E) lalu gas (W)': 'SEIN ▶ lalu injak GAS',
};
const touchText = s => s.replace(/\(tombol [A-Z] \/ ([^)]+)\)/g, '($1)').replace(/\s*\((?:[A-Z]|Spasi|W\/↑|S\/↓|[A-Z]\/[A-Z])\)/g, '');

const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const store = { get(k, d) { try { const v = localStorage.getItem('jts_' + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } }, set(k, v) { try { localStorage.setItem('jts_' + k, JSON.stringify(v)); } catch (e) { } } };
export { store };

const TIMES = [['pagi', 'Pagi', 6 * 3600 + 10 * 60], ['siang', 'Siang', 11 * 3600 + 40 * 60], ['sore', 'Sore', 16 * 3600 + 50 * 60], ['malam', 'Malam', 19 * 3600 + 15 * 60]];
const WEATHER = [['cerah', 'Cerah', 0], ['mendung', 'Berawan', 0.35], ['hujan', 'Hujan', 1]];

export class UI {
  constructor(game) {
    this.G = game;
    this.sel = store.get('sel', {});
    $('goTrain').onclick = () => this.trainSetup();
    $('goBus').onclick = () => this.busSetup();
    const toggle = (id) => { for (const s of ['setup', 'settings', 'help', 'credits']) $(s).classList.toggle('hidden', s !== id || !$(s).classList.contains('hidden')); };
    $('openSettings').onclick = () => toggle('settings');
    $('openHelp').onclick = () => toggle('help');
    $('openCredits').onclick = () => toggle('credits');
    const st = game.settings;
    $('qSel').value = st.quality; $('volSel').value = String(st.vol); $('ttsSel').value = st.tts ? '1' : '0'; $('touchSel').value = st.touch;
    $('qSel').onchange = e => { st.quality = e.target.value; game.saveSettings(); };
    $('volSel').onchange = e => { st.vol = +e.target.value; game.saveSettings(); };
    $('ttsSel').onchange = e => { st.tts = e.target.value === '1'; game.saveSettings(); };
    $('touchSel').onchange = e => { st.touch = e.target.value; game.saveSettings(); };
    $('resume').onclick = () => game.pause(false);
    $('pCam').onclick = () => { game.mode?.input('cam'); };
    $('quit').onclick = () => game.quit();
    $('hPause').onclick = () => game.pause(true);
  }
  showMenu() { $('menu').classList.remove('hidden'); $('hud').classList.add('hidden'); $('touch').classList.add('hidden'); $('result').classList.add('hidden'); $('pause').classList.add('hidden'); }
  seg(name, opts, cur, cb) {
    return `<div class="seg" data-seg="${name}">${opts.map(([v, l]) => `<button data-v="${esc(v)}" aria-pressed="${String(v) === String(cur)}">${esc(l)}</button>`).join('')}</div>`;
  }
  bindSeg(root, name, cb) {
    root.querySelectorAll(`[data-seg="${name}"] button`).forEach(b => b.onclick = () => { root.querySelectorAll(`[data-seg="${name}"] button`).forEach(x => x.setAttribute('aria-pressed', 'false')); b.setAttribute('aria-pressed', 'true'); cb(b.dataset.v); });
  }
  // ---------------- train setup ----------------
  trainSetup() {
    const root = $('setup'); for (const s of ['settings', 'help', 'credits']) $(s).classList.add('hidden'); root.classList.remove('hidden');
    const S = this.sel.train || (this.sel.train = { route: 'krl_yk', reverse: false, train: 'ea202', from: 0, to: 12, time: 'pagi', weather: 'cerah', cars: 8 });
    const render = () => {
      const def = RAIL_ROUTES.find(r => r.id === S.route) || RAIL_ROUTES[0];
      if (!def.trains.includes(S.train)) S.train = def.trains[0];
      const sts = S.reverse ? [...def.stations].reverse() : def.stations;
      S.from = clamp(S.from, 0, sts.length - 2); S.to = clamp(S.to, S.from + 1, sts.length - 1);
      const spec = TRAINS[S.train];
      const carOpts = spec.cars === 8 ? [[8, '8 kereta'], [4, '4 kereta']] : [[spec.cars, spec.cars + ' kereta']];
      if (!carOpts.some(c => c[0] == S.cars)) S.cars = carOpts[0][0];
      root.innerHTML = `
        <h2>Pilih jalur</h2><p class="lead">Rute nyata memakai nama stasiun asli; rute <i>what-if</i> adalah rekaan pengembangan Joglosemar.</p>
        <div class="cards">${RAIL_ROUTES.map(r => `<button class="card" data-route="${r.id}" aria-pressed="${r.id === S.route}"><span class="chip ${r.real ? 'real' : 'wi'}">${r.real ? 'Rute nyata' : 'What-if'}</span><span class="t">${esc(r.name)}</span><span class="s">${esc(r.sub)}</span><span class="swatch"><i style="background:${r.lineColor}"></i></span></button>`).join('')}</div>
        <h2>Rangkaian</h2>
        <div class="cards">${def.trains.map(id => { const t = TRAINS[id]; return `<button class="card" data-train="${id}" aria-pressed="${id === S.train}"><span class="t">${esc(t.name)}</span><span class="s">${esc(t.desc)}</span><span class="s">Maks ${t.maxV} km/h · ${t.cars} kereta · ${t.doors.length} pintu/sisi</span></button>`; }).join('')}</div>
        <h2>Perjalanan</h2>
        <div class="form">
          <label class="f">Arah${this.seg('dir', [['0', `${def.stations[0].name} → ${def.stations[def.stations.length - 1].name}`], ['1', `${def.stations[def.stations.length - 1].name} → ${def.stations[0].name}`]], S.reverse ? '1' : '0')}</label>
          <label class="f">Berangkat dari<select id="fromSel">${sts.slice(0, -1).map((s, i) => `<option value="${i}" ${i === S.from ? 'selected' : ''}>${s.code} ${esc(s.name)}</option>`).join('')}</select></label>
          <label class="f">Tujuan<select id="toSel">${sts.map((s, i) => i > S.from ? `<option value="${i}" ${i === S.to ? 'selected' : ''}>${s.code} ${esc(s.name)}</option>` : '').join('')}</select></label>
          <label class="f">Jumlah kereta${this.seg('cars', carOpts, S.cars)}</label>
          <label class="f">Waktu${this.seg('time', TIMES.map(t => [t[0], t[1]]), S.time)}</label>
          <label class="f">Cuaca${this.seg('weather', WEATHER.map(w => [w[0], w[1]]), S.weather)}</label>
        </div>
        <p class="note">${sts.length} stasiun · perjalanan ${S.to - S.from} stasiun. Tips: mulai dengan 2–3 stasiun dulu.</p>
        <div class="row"><button class="go red" id="startTrain">Mulai jadi masinis</button><button class="back" id="closeSetup">Tutup</button></div>`;
      root.querySelectorAll('[data-route]').forEach(b => b.onclick = () => { S.route = b.dataset.route; S.from = 0; S.to = 99; render(); });
      root.querySelectorAll('[data-train]').forEach(b => b.onclick = () => { S.train = b.dataset.train; render(); });
      this.bindSeg(root, 'dir', v => { S.reverse = v === '1'; S.from = 0; S.to = 99; render(); });
      this.bindSeg(root, 'cars', v => { S.cars = +v; });
      this.bindSeg(root, 'time', v => { S.time = v; });
      this.bindSeg(root, 'weather', v => { S.weather = v; });
      $('fromSel').onchange = e => { S.from = +e.target.value; if (S.to <= S.from) S.to = S.from + 1; render(); };
      $('toSel').onchange = e => { S.to = +e.target.value; };
      $('closeSetup').onclick = () => root.classList.add('hidden');
      $('startTrain').onclick = () => {
        store.set('sel', this.sel);
        const time = TIMES.find(t => t[0] === S.time), w = WEATHER.find(x => x[0] === S.weather);
        this.G.start({ mode: 'train', route: S.route, reverse: S.reverse, train: S.train, cars: S.cars, from: S.from, to: S.to, startSec: time[2], rain: w[2] });
      };
    };
    render();
    root.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
  // ---------------- bus setup ----------------
  busSetup() {
    const root = $('setup'); for (const s of ['settings', 'help', 'credits']) $(s).classList.add('hidden'); root.classList.remove('hidden');
    const S = this.sel.bus || (this.sel.bus = { route: BUS_ROUTES[0].id, model: null, from: 0, to: 99, time: 'pagi', weather: 'cerah', reverse: false });
    const render = () => {
      const def = BUS_ROUTES.find(r => r.id === S.route) || BUS_ROUTES[0];
      if (!def.models.includes(S.model)) S.model = def.models[0];
      const stops = S.reverse ? [...def.stops].reverse() : def.stops;
      S.from = clamp(S.from, 0, stops.length - 2); S.to = clamp(S.to, S.from + 1, stops.length - 1);
      root.innerHTML = `
        <h2>Pilih operator & koridor</h2><p class="lead">Livery mengikuti warna armada masing-masing operator (tanpa logo resmi).</p>
        <div class="cards">${BUS_ROUTES.map(r => `<button class="card" data-route="${r.id}" aria-pressed="${r.id === S.route}"><span class="chip ${r.real ? 'real' : 'wi'}">${r.real ? 'Rute nyata (disederhanakan)' : 'What-if'}</span><span class="t">${esc(r.op)} · ${esc(r.code)}</span><span class="s">${esc(r.name)}</span><span class="swatch">${r.colors.map(c => `<i style="background:${c}"></i>`).join('')}</span></button>`).join('')}</div>
        <h2>Armada</h2>
        <div class="cards">${def.models.map(id => { const m = BUS_MODELS[id]; return `<button class="card" data-model="${id}" aria-pressed="${id === S.model}"><span class="t">${esc(m.name)}</span><span class="s">${esc(m.desc)}</span><span class="swatch">${m.swatch.map(c => `<i style="background:${c}"></i>`).join('')}</span></button>`; }).join('')}</div>
        <h2>Perjalanan</h2>
        <div class="form">
          <label class="f">Arah${this.seg('dir', [['0', `${def.stops[0].name} → ${def.stops[def.stops.length - 1].name}`], ['1', `${def.stops[def.stops.length - 1].name} → ${def.stops[0].name}`]], S.reverse ? '1' : '0')}</label>
          <label class="f">Dari halte<select id="fromSel">${stops.slice(0, -1).map((s, i) => `<option value="${i}" ${i === S.from ? 'selected' : ''}>${esc(s.name)}</option>`).join('')}</select></label>
          <label class="f">Sampai halte<select id="toSel">${stops.map((s, i) => i > S.from ? `<option value="${i}" ${i === S.to ? 'selected' : ''}>${esc(s.name)}</option>` : '').join('')}</select></label>
          <label class="f">Waktu${this.seg('time', TIMES.map(t => [t[0], t[1]]), S.time)}</label>
          <label class="f">Cuaca${this.seg('weather', WEATHER.map(w => [w[0], w[1]]), S.weather)}</label>
        </div>
        <p class="note">${stops.length} halte di rute ini. Tips: pakai kamera luar (C) dulu untuk belajar ukuran bus.</p>
        <div class="row"><button class="go green" id="startBus">Mulai jadi sopir</button><button class="back" id="closeSetup">Tutup</button></div>`;
      root.querySelectorAll('[data-route]').forEach(b => b.onclick = () => { S.route = b.dataset.route; S.from = 0; S.to = 99; render(); });
      root.querySelectorAll('[data-model]').forEach(b => b.onclick = () => { S.model = b.dataset.model; render(); });
      this.bindSeg(root, 'dir', v => { S.reverse = v === '1'; S.from = 0; S.to = 99; render(); });
      this.bindSeg(root, 'time', v => { S.time = v; });
      this.bindSeg(root, 'weather', v => { S.weather = v; });
      $('fromSel').onchange = e => { S.from = +e.target.value; if (S.to <= S.from) S.to = S.from + 1; render(); };
      $('toSel').onchange = e => { S.to = +e.target.value; };
      $('closeSetup').onclick = () => root.classList.add('hidden');
      $('startBus').onclick = () => {
        store.set('sel', this.sel);
        const time = TIMES.find(t => t[0] === S.time), w = WEATHER.find(x => x[0] === S.weather);
        this.G.start({ mode: 'bus', route: S.route, model: S.model, reverse: S.reverse, from: S.from, to: S.to, startSec: time[2], rain: w[2] });
      };
    };
    render();
    root.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
  // ---------------- loading ----------------
  loading(on, title, tip) { $('loading').classList.toggle('hidden', !on); if (title) $('loadTitle').textContent = title; if (tip) $('loadTip').textContent = tip; if (on) this.progress(0); }
  progress(f) { $('loadBar').style.width = Math.round(f * 100) + '%'; }
  // ---------------- HUD ----------------
  startHud(kind) {
    $('menu').classList.add('hidden'); $('hud').classList.remove('hidden');
    this.kind = kind; this.lastHud = 0;
    $('hNotch').classList.toggle('hidden', kind !== 'train');
    $('hStop').classList.add('hidden');
    $('hMap').classList.toggle('hidden', kind !== 'bus');
    this.buildTouch(kind);
    this.progBuilt = false;
  }
  hud(h) {
    const now = performance.now();
    if (now - this.lastHud < 66) return; this.lastHud = now;
    document.documentElement.style.setProperty('--line', h.line?.color || '#d71920');
    // next stop
    if (h.next) {
      const dist = h.next.dist, ds = dist >= 1000 ? (dist / 1000).toFixed(2) + ' km' : Math.max(0, Math.round(dist)) + ' m';
      const at = h.next.arr != null ? 'tiba ' + fmtTime(h.next.arr) : h.next.dep != null ? 'berangkat ' + fmtTime(h.next.dep) : '';
      $('hNext').innerHTML = `<div class="code">${esc(h.next.code || '')}</div><div><div class="nm">${esc(h.next.name)}</div><div class="sub">${ds} · ${at}</div></div>`;
    }
    const late = h.next && h.next.arr != null ? h.clock - h.next.arr : 0;
    $('hClock').innerHTML = `<div class="c">${fmtTime(h.clock)}</div><div class="sc">Skor ${h.score}${h.passengers != null ? ' · 👥 ' + h.passengers : ''}</div>`;
    // progress line
    if (h.stations && !this.progBuilt) {
      this.progBuilt = true;
      $('hProg').innerHTML = `<div class="ln"></div>${h.stations.map(s => `<div class="dot" style="left:${(s.f * 100).toFixed(2)}%" title="${esc(s.name)}"></div>`).join('')}<div class="me" id="pMe"></div>`;
    }
    if ($('pMe')) $('pMe').style.left = (clamp(h.progress, 0, 1) * 100).toFixed(2) + '%';
    // messages
    const t = performance.now();
    $('hMsgs').innerHTML = h.msgs.filter(m => t - m.at < m.dur * 1000).map(m => `<div class="${m.kind}">${esc(this.touchOn ? touchText(m.t) : m.t)}</div>`).join('');
    // speed
    $('hSpeed').innerHTML = `<div class="v">${Math.round(h.speed)}</div><div class="u">km/h${h.gear ? '<br>Gigi ' + esc(h.gear) : ''}</div>${h.limit ? `<div class="lim">${h.limit}</div>` : ''}`;
    if (h.kind === 'train') {
      const ns = []; ns.push(['EB', -9]); for (let i = 8; i >= 1; i--) ns.push(['B' + i, -i]); ns.push(['N', 0]); for (let i = 1; i <= h.maxP; i++) ns.push(['P' + i, i]);
      $('hNotch').innerHTML = ns.map(([l, n]) => `<span class="${n === h.notchN ? 'on ' + (n > 0 ? 'p' : n < 0 ? (n === -9 ? 'eb' : 'b') : '') : ''}">${l}</span>`).join('');
      if (h.sig) {
        const c = { g: '#22ff66', y: '#ffc400', r: '#ff2a1a' }[h.sig.aspect];
        $('hSig').innerHTML = `<div class="lamp" style="background:${c};box-shadow:0 0 14px ${c},0 0 0 3px #111"></div><div class="t">Sinyal ${esc(h.sig.label)}<b>${h.sig.dist >= 1000 ? (h.sig.dist / 1000).toFixed(1) + ' km' : Math.round(h.sig.dist) + ' m'}</b></div>`;
      }
      // stop gauge
      const d = h.next ? h.next.dist : 999;
      const show = h.stopGauge && d < 250 && d > -30;
      $('hStop').classList.toggle('hidden', !show);
      if (show) {
        const scale = d > 50 ? 250 : d > 10 ? 50 : 10;
        const f = clamp(d / scale, -1, 1);
        $('hStop').style.setProperty('--p', (50 - f * 48).toFixed(1));
        document.querySelector('#hStop .d').textContent = (Math.abs(d) < 10 ? d.toFixed(2) : Math.round(d)) + ' m';
      }
      // timetable
      $('hTT').innerHTML = (h.timetable || []).map(r => `<div class="r ${r.cur ? 'cur' : ''}"><span>${esc(r.code)} ${esc(r.name)}</span><span>${r.arr != null ? fmtHM(r.arr) : ''}${r.dep != null ? ' → ' + fmtHM(r.dep) : ''}</span></div>`).join('');
      if (this.lever) this.setLever(h.notchN, h.maxP);
    } else {
      $('hSig').innerHTML = `<div class="t">Penumpang<b>${h.passengers ?? 0}</b></div><div class="t">Pintu<b>${h.doorOpen ? 'BUKA' : 'TUTUP'}</b></div><div class="t">Sein<b>${h.indicator ? (h.indicator > 0 ? '◀ KIRI' : 'KANAN ▶') : '–'}</b></div>`;
      $('hTT').innerHTML = (h.timetable || []).map(r => `<div class="r ${r.cur ? 'cur' : ''}"><span>${esc(r.name)}</span><span>${r.arr != null ? fmtHM(r.arr) : ''}</span></div>`).join('');
      if (h.map) this.drawMap(h.map);
      const d = h.next ? h.next.dist : 999;
      const show = d < 120 && d > -15;
      $('hStop').classList.toggle('hidden', !show);
      if (show) { const f = clamp(d / (d > 30 ? 120 : 30), -1, 1); $('hStop').style.setProperty('--p', (50 - f * 48).toFixed(1)); document.querySelector('#hStop .d').textContent = (Math.abs(d) < 10 ? d.toFixed(1) : Math.round(d)) + ' m'; }
    }
    $('hHint').classList.toggle('hidden', !h.hint); if (h.hint) $('hHint').textContent = this.touchOn ? (TOUCH_HINT[h.hint] || touchText(h.hint)) : h.hint;
  }
  drawMap(m) {
    const c = $('hMap'), g = c.getContext('2d'), W = c.width;
    g.fillStyle = '#20262d'; g.fillRect(0, 0, W, W);
    g.save(); g.translate(W / 2, W / 2); g.rotate(-m.heading); g.scale(W / 600, W / 600);
    g.strokeStyle = '#59626d'; g.lineWidth = 16; g.lineCap = 'round'; g.lineJoin = 'round';
    g.beginPath(); m.pts.forEach(([x, z], i) => i ? g.lineTo(x - m.x, z - m.z) : g.moveTo(x - m.x, z - m.z)); g.stroke();
    g.strokeStyle = '#1f9d55'; g.lineWidth = 8; g.beginPath(); m.ahead.forEach(([x, z], i) => i ? g.lineTo(x - m.x, z - m.z) : g.moveTo(x - m.x, z - m.z)); g.stroke();
    for (const s of m.stops) { g.fillStyle = s.next ? '#ffd24a' : '#fff'; g.beginPath(); g.arc(s.x - m.x, s.z - m.z, s.next ? 12 : 8, 0, 7); g.fill(); }
    g.restore();
    g.fillStyle = '#ffd24a'; g.beginPath(); g.moveTo(W / 2, W / 2 - 14); g.lineTo(W / 2 + 9, W / 2 + 10); g.lineTo(W / 2 - 9, W / 2 + 10); g.fill();
    if (m.turn) { g.fillStyle = '#fff'; g.font = 'bold 26px Barlow Condensed, sans-serif'; g.textAlign = 'center'; g.fillText(m.turn, W / 2, W - 16); }
  }
  // ---------------- touch ----------------
  buildTouch(kind) {
    const T = $('touch'); T.innerHTML = '';
    const mode = this.G.settings.touch;
    const isTouch = matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window;
    const show = mode === 'on' || (mode === 'auto' && isTouch);
    T.classList.toggle('hidden', !show);
    this.lever = null; this.touchOn = false;
    if (!show) { $('hud').classList.remove('t-train', 't-bus'); return; }
    const btn = (label, cls, down, up, extra = {}) => {
      const b = document.createElement('button'); b.className = 'b ' + cls; b.textContent = label; Object.assign(b.style, extra);
      b.addEventListener('pointerdown', e => { e.preventDefault(); b.classList.add('act'); down && down(); b.setPointerCapture(e.pointerId); });
      const end = e => { b.classList.remove('act'); up && up(); };
      b.addEventListener('pointerup', end); b.addEventListener('pointercancel', end);
      T.appendChild(b); return b;
    };
    const G = this.G;
    T.className = kind; $('hud').classList.toggle('t-train', kind === 'train'); $('hud').classList.toggle('t-bus', kind !== 'train');
    $('hSig').style.bottom = ''; $('hSig').style.left = '';
    if (kind === 'train') {
      const lv = document.createElement('div'); lv.id = 'lever'; lv.innerHTML = '<div class="slot"></div><div class="knob">N</div>';
      T.appendChild(lv); this.lever = lv;
      const set = (e) => {
        const r = lv.getBoundingClientRect(); const f = clamp((e.clientY - r.top - 14) / (r.height - 28), 0, 1);
        const maxP = G.mode?.spec?.notches || 4; const total = maxP + 10; // P..N..B8..EB
        const idx = Math.round(f * (total - 1)); const n = maxP - idx; G.mode?.setNotch(Math.max(-9, n));
      };
      lv.addEventListener('pointerdown', e => { e.preventDefault(); lv.setPointerCapture(e.pointerId); set(e); lv.onpointermove = set; });
      lv.addEventListener('pointerup', () => { lv.onpointermove = null; });
      btn('KLAKSON', 'k-horn', () => G.mode?.input('horn'), () => G.mode?.input('horn', false));
      btn('EB', 'k-eb', () => G.mode?.input('eb'), null, { background: 'rgba(200,30,30,.85)' });
      btn('KAMERA', 'k-cam', () => G.mode?.input('cam'));
      btn('PINTU KIRI', 'k-dl', () => G.mode?.input('doorL'));
      btn('PINTU KANAN', 'k-dr', () => G.mode?.input('doorR'));
    } else {
      const wh = document.createElement('div'); wh.id = 'wheel'; wh.innerHTML = '<div class="w"></div>'; T.appendChild(wh);
      let a0 = 0, base = 0, active = false;
      const ang = e => { const r = wh.getBoundingClientRect(); return Math.atan2(e.clientY - (r.top + r.height / 2), e.clientX - (r.left + r.width / 2)); };
      wh.addEventListener('pointerdown', e => { e.preventDefault(); wh.setPointerCapture(e.pointerId); active = true; a0 = ang(e); base = G.mode?.wheelAngle || 0; });
      wh.addEventListener('pointermove', e => { if (!active) return; let d = ang(e) - a0; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2; const v = clamp(base + d, -4.7, 4.7); G.mode?.setWheel(v); a0 = ang(e); base = v; wh.firstChild.style.transform = `rotate(${v}rad)`; });
      const up = () => { active = false; G.mode?.releaseWheel(); };
      wh.addEventListener('pointerup', up); wh.addEventListener('pointercancel', up);
      this.wheelEl = wh;
      const pd = document.createElement('div'); pd.id = 'pedals';
      pd.innerHTML = '<div class="p brk">REM</div><div class="p gas">GAS</div>'; T.appendChild(pd);
      const pedal = (el, key) => {
        const set = e => { const r = el.getBoundingClientRect(); const f = clamp(1 - (e.clientY - r.top) / r.height + 0.35, 0.25, 1); G.mode?.setPedal(key, f); };
        el.addEventListener('pointerdown', e => { e.preventDefault(); el.setPointerCapture(e.pointerId); el.classList.add('act'); set(e); el.onpointermove = set; });
        const end = () => { el.classList.remove('act'); el.onpointermove = null; G.mode?.setPedal(key, 0); };
        el.addEventListener('pointerup', end); el.addEventListener('pointercancel', end);
      };
      pedal(pd.querySelector('.gas'), 'throttle'); pedal(pd.querySelector('.brk'), 'brake');
      btn('◀ SEIN', 'k-il', () => G.mode?.input('indL'));
      btn('SEIN ▶', 'k-ir', () => G.mode?.input('indR'));
      btn('PINTU', 'k-door', () => G.mode?.input('door'));
      btn('KLAKSON', 'k-bhorn', () => G.mode?.input('horn'), () => G.mode?.input('horn', false));
      btn('KAMERA', 'k-bcam', () => G.mode?.input('cam'));
      btn('MUNDUR', 'k-rev', () => G.mode?.input('reverse'));
    }
    this.touchOn = true;
  }
  setLever(n, maxP) {
    const lv = this.lever; if (!lv) return;
    const total = maxP + 10, idx = maxP - Math.max(-9, n), f = idx / (total - 1);
    const k = lv.querySelector('.knob'); const h = lv.clientHeight - 28 - 34;
    k.style.top = (14 + f * h) + 'px'; k.textContent = n > 0 ? 'P' + n : n === 0 ? 'N' : n <= -9 ? 'EB' : 'B' + (-n);
    k.style.background = n > 0 ? '#39d47a' : n < 0 ? (n <= -9 ? '#ff4b3e' : '#ffb02e') : '#e9e9e9';
  }
  // ---------------- pause / results ----------------
  showPause(on, info) { $('pause').classList.toggle('hidden', !on); if (info) $('pauseInfo').textContent = info; }
  showResults(r, onMenu, onRetry) {
    const box = $('resultBox');
    const rows = (r.stops || []).map(s => `<tr><td>${esc(s.name)}</td><td>${s.err != null ? (s.err >= 0 ? '+' : '') + s.err.toFixed(2) + ' m' : ''}</td><td>${s.delay != null ? Math.round(s.delay) + ' dtk' : ''}</td><td>${s.pts}</td></tr>`).join('');
    box.innerHTML = `<h3>${r.kind === 'train' ? 'Perjalanan selesai' : 'Rit selesai'}</h3>
      <div style="display:flex;gap:18px;align-items:center"><div class="grade">${esc(r.grade)}</div><div><div style="font:700 28px 'Barlow Condensed'">Skor ${r.score}</div><div class="s">${esc(r.title)} · ${esc(r.train || r.bus || '')}</div><div class="s">${r.dist.toFixed(1)} km${r.passengers != null ? ' · ' + r.passengers + ' penumpang' : ''}</div></div></div>
      <table class="res"><thead><tr><th>${r.kind === 'train' ? 'Stasiun' : 'Halte'}</th><th>Selisih</th><th>Telat</th><th>Poin</th></tr></thead><tbody>${rows}</tbody></table>
      <p class="note">${r.kind === 'train' ? `Pelanggaran sinyal: ${r.spad} · Lewat batas: ${r.over} dtk · Rem darurat: ${r.eb}` : `Tabrakan: ${r.crash} · Lampu merah: ${r.red} · Tanpa sein: ${r.noInd}`}</p>
      <div class="btns"><button class="go" id="rRetry">Main lagi</button><button class="ghost" id="rMenu">Menu</button></div>`;
    $('result').classList.remove('hidden');
    $('rMenu').onclick = onMenu; $('rRetry').onclick = onRetry;
  }
}
