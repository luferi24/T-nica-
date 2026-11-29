// Motor de audio: contexto compartido, síntesis de instrumentos, batería, metrónomo, micrófono y ruido rosa.
import { bus } from './store.js';

let ctx = null, master = null, comp = null;
export const engine = {
  get ctx() { return ensure(); },
  get out() { ensure(); return master; },
  get time() { return ensure().currentTime; },
  get existing() { return ctx; },
  ensure, unlock, setSession,
};
function ensure() {
  if (ctx) return ctx;
  const AC = window.AudioContext || window.webkitAudioContext;
  ctx = new AC({ latencyHint: 'interactive' });
  comp = ctx.createDynamicsCompressor();
  comp.threshold.value = -10; comp.knee.value = 8; comp.ratio.value = 4; comp.attack.value = .003; comp.release.value = .2;
  master = ctx.createGain(); master.gain.value = .9;
  master.connect(comp); comp.connect(ctx.destination);
  return ctx;
}
let unlocked = false;
export function unlock() {
  const c = ensure();
  if (c.state === 'suspended') c.resume();
  if (!unlocked) {
    unlocked = true;
    setSession('playback');
    // Sonido mudo para desbloquear el audio en iOS
    const b = c.createBuffer(1, 1, 22050), s = c.createBufferSource(); s.buffer = b; s.connect(c.destination); s.start(0);
  }
  return c;
}
/** En iOS 17+: 'playback' suena con el interruptor de silencio activado; 'play-and-record' para el micrófono. */
export function setSession(type) {
  try { if (navigator.audioSession) navigator.audioSession.type = type; } catch (e) { /* no compatible */ }
}
['pointerdown', 'touchend', 'keydown'].forEach(ev => window.addEventListener(ev, () => { if (ctx && ctx.state === 'suspended') ctx.resume(); }, { passive: true }));

/* ---------- Muestras sintetizadas (cacheadas) ---------- */
const cache = new Map();
const mtof = m => 440 * Math.pow(2, (m - 69) / 12);
function makeBuffer(len) { const c = ensure(); return c.createBuffer(1, Math.max(1, Math.floor(len * c.sampleRate)), c.sampleRate); }

/** Karplus-Strong: cuerda pulsada. */
function ksBuffer(midi, { dur = 2.6, bright = .5, decay = .996, body = 0 } = {}) {
  const c = ensure(), sr = c.sampleRate, f = mtof(midi);
  const buf = makeBuffer(dur), d = buf.getChannelData(0);
  const N = Math.max(2, Math.round(sr / f));
  const line = new Float32Array(N);
  let lp = 0;
  for (let i = 0; i < N; i++) { const r = Math.random() * 2 - 1; lp = lp + (r - lp) * (0.25 + bright * 0.7); line[i] = lp; }
  let idx = 0, prev = 0;
  const damp = Math.pow(decay, 440 / Math.max(60, f) * .25 + .75);
  for (let i = 0; i < d.length; i++) {
    const cur = line[idx];
    const nxt = .5 * (cur + prev) * damp;
    prev = cur; line[idx] = nxt; idx = (idx + 1) % N;
    d[i] = cur;
  }
  // cuerpo: leve resonancia y ataque
  let y1 = 0, y2 = 0; const w = 2 * Math.PI * (body || 110) / sr, r = .985, a1 = 2 * r * Math.cos(w), a2 = -r * r;
  for (let i = 0; i < d.length; i++) {
    const y = d[i] + a1 * y1 + a2 * y2; y2 = y1; y1 = y;
    d[i] = d[i] * .85 + y * .012;
  }
  normalize(d, .7); fadeOut(d, sr * .05);
  return buf;
}
/** Piano aditivo con inarmonicidad y martillo. */
function pianoBuffer(midi, { dur = 3, epiano = false } = {}) {
  const c = ensure(), sr = c.sampleRate, f = mtof(midi);
  const buf = makeBuffer(dur), d = buf.getChannelData(0);
  const B = 0.00025 * Math.pow(2, (midi - 60) / 24);
  const parts = epiano ? 6 : Math.min(18, Math.floor(10000 / f));
  const amps = [], freqs = [], decs = [];
  for (let n = 1; n <= parts; n++) {
    freqs.push(f * n * Math.sqrt(1 + B * n * n));
    amps.push(epiano ? (n === 1 ? 1 : n === 2 ? .35 : n === 3 ? .12 : .04 / n) : Math.pow(n, -1.15) * (n === 1 ? 1 : .85) * (1 - .4 * Math.exp(-midi / 40)));
    decs.push((epiano ? 1.2 : .9) * (1 + (88 - midi) / 30) / (1 + n * .35));
  }
  const det = 1.0007;
  for (let i = 0; i < d.length; i++) {
    const t = i / sr; let s = 0;
    for (let k = 0; k < parts; k++) {
      const env = Math.exp(-t / decs[k]);
      if (env < 1e-4) continue;
      s += amps[k] * env * (Math.sin(2 * Math.PI * freqs[k] * t) + .5 * Math.sin(2 * Math.PI * freqs[k] * det * t + k));
    }
    if (epiano) s += .25 * Math.exp(-t * 18) * Math.sin(2 * Math.PI * f * 14 * t);
    else if (t < .02) s += (Math.random() * 2 - 1) * .06 * (1 - t / .02);
    d[i] = s * Math.min(1, t * 400);
  }
  normalize(d, .6); fadeOut(d, sr * .08);
  return buf;
}
function normalize(d, peak) { let m = 0; for (let i = 0; i < d.length; i++) m = Math.max(m, Math.abs(d[i])); if (m > 0) { const g = peak / m; for (let i = 0; i < d.length; i++) d[i] *= g; } }
function fadeOut(d, n) { n = Math.floor(n); for (let i = 0; i < n; i++) d[d.length - 1 - i] *= i / n; }

export const INSTRUMENTS = {
  piano: { name: 'Piano', make: m => pianoBuffer(m) },
  epiano: { name: 'Piano eléctrico', make: m => pianoBuffer(m, { epiano: true, dur: 2.6 }) },
  guitar: { name: 'Guitarra acústica', make: m => ksBuffer(m, { bright: .62, decay: .997, body: 98 }) },
  nylon: { name: 'Guitarra clásica', make: m => ksBuffer(m, { bright: .28, decay: .995, body: 110 }) },
  electric: { name: 'Guitarra eléctrica', make: m => ksBuffer(m, { bright: .75, decay: .998, dur: 3 }) },
  bass: { name: 'Bajo', make: m => ksBuffer(m, { bright: .22, decay: .998, dur: 2.4, body: 60 }) },
  pad: { name: 'Pad', live: true },
  synth: { name: 'Sintetizador', live: true },
};
function sample(inst, midi) {
  const key = inst + ':' + midi;
  let b = cache.get(key);
  if (!b) { b = INSTRUMENTS[inst].make(midi); cache.set(key, b); }
  return b;
}
/** Precalcula muestras en segundo plano para que el primer golpe no tarde. */
export function warm(inst, midis) {
  if (!INSTRUMENTS[inst] || INSTRUMENTS[inst].live) return;
  let i = 0;
  const step = () => { const t0 = performance.now(); while (i < midis.length && performance.now() - t0 < 8) sample(inst, midis[i++]); if (i < midis.length) setTimeout(step, 16); };
  step();
}

/** Toca una nota. Devuelve un objeto con stop(). */
export function playNote(inst, midi, { when = 0, dur = 1.2, vel = .8, dest, pan = 0 } = {}) {
  const c = ensure(); const t = Math.max(c.currentTime, when || c.currentTime);
  const out = dest || master;
  const g = c.createGain();
  let node = g;
  if (pan && c.createStereoPanner) { const p = c.createStereoPanner(); p.pan.value = pan; g.connect(p); node = p; }
  node.connect(out);
  if (INSTRUMENTS[inst] && INSTRUMENTS[inst].live) return livePad(inst, midi, t, dur, vel, g);
  const src = c.createBufferSource(); src.buffer = sample(inst in INSTRUMENTS ? inst : 'piano', midi);
  src.connect(g);
  const v = vel * (inst === 'bass' ? 1.1 : 1);
  g.gain.setValueAtTime(v, t);
  const rel = inst === 'bass' || inst.includes('guitar') || inst === 'nylon' || inst === 'electric' ? .08 : .25;
  g.gain.setValueAtTime(v, t + dur);
  g.gain.exponentialRampToValueAtTime(.0008, t + dur + rel);
  src.start(t); src.stop(t + dur + rel + .05);
  return { stop: (at) => { const s = at || c.currentTime; try { g.gain.cancelScheduledValues(s); g.gain.setTargetAtTime(0, s, .03); src.stop(s + .2); } catch (e) { /* ya parado */ } } };
}
function livePad(inst, midi, t, dur, vel, g) {
  const c = ensure();
  const f = mtof(midi);
  const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = inst === 'pad' ? 1400 : 2600; lp.Q.value = inst === 'pad' ? .7 : 3;
  lp.connect(g);
  const oscs = (inst === 'pad' ? [-7, 0, 7] : [0, -5]).map(cents => { const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f; o.detune.value = cents; o.connect(lp); return o; });
  const a = inst === 'pad' ? .35 : .01, r = inst === 'pad' ? .9 : .2, v = vel * (inst === 'pad' ? .13 : .16);
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + a);
  g.gain.setValueAtTime(v, t + Math.max(a, dur)); g.gain.linearRampToValueAtTime(0, t + Math.max(a, dur) + r);
  if (inst === 'synth') { lp.frequency.setValueAtTime(3800, t); lp.frequency.exponentialRampToValueAtTime(900, t + .4); }
  oscs.forEach(o => { o.start(t); o.stop(t + Math.max(a, dur) + r + .1); });
  return { stop: (at) => { const s = at || c.currentTime; g.gain.cancelScheduledValues(s); g.gain.setTargetAtTime(0, s, .08); oscs.forEach(o => { try { o.stop(s + .5); } catch (e) { /* ok */ } }); } };
}
/** Rasgueo o acorde: midis de grave a agudo. dir: 'down' | 'up' | 'block' */
export function playChord(inst, midis, { when = 0, dur = 1.6, vel = .7, dir = 'down', spread, dest } = {}) {
  const c = ensure(); const t0 = Math.max(c.currentTime, when || c.currentTime);
  const sp = spread != null ? spread : (dir === 'block' ? 0 : (inst === 'piano' || inst === 'epiano' || inst === 'pad') ? .012 : .022);
  const order = dir === 'up' ? midis.slice().reverse() : midis;
  const vv = vel / Math.sqrt(Math.max(1, midis.length) * .6);
  return order.map((m, i) => playNote(inst, m, { when: t0 + i * sp, dur: dur - i * sp, vel: vv * (dir === 'up' ? .8 : 1), dest }));
}

/* ---------- Batería y percusión ---------- */
let noiseBuf;
function noise() {
  if (noiseBuf) return noiseBuf;
  const c = ensure(); noiseBuf = c.createBuffer(1, c.sampleRate * 1.5, c.sampleRate);
  const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  return noiseBuf;
}
function env(g, t, v, a, d) { g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + d); }
function osc(type, f, t, d, dest) { const c = ensure(); const o = c.createOscillator(); o.type = type; o.frequency.setValueAtTime(f, t); o.connect(dest); o.start(t); o.stop(t + d + .05); return o; }
function nz(t, d, dest, filt) {
  const c = ensure(); const s = c.createBufferSource(); s.buffer = noise(); s.loopStart = 0;
  let last = s; for (const f of (filt || [])) { const b = c.createBiquadFilter(); b.type = f[0]; b.frequency.value = f[1]; if (f[2]) b.Q.value = f[2]; last.connect(b); last = b; }
  last.connect(dest); s.start(t, Math.random() * .5); s.stop(t + d + .05); return s;
}
export const DRUM_NAMES = {
  kick: 'Bombo', snare: 'Caja', rim: 'Aro', hh: 'Hi-hat', oh: 'Hi-hat abierto', ride: 'Ride', crash: 'Crash',
  tomH: 'Tom agudo', tomM: 'Tom medio', tomL: 'Tom de piso', clap: 'Palmas', cow: 'Cencerro', clave: 'Clave',
  guira: 'Güira', congaH: 'Conga (quinto)', congaL: 'Conga (tumba)', bongoH: 'Bongó macho', bongoL: 'Bongó hembra', shaker: 'Maracas', tamb: 'Pandereta',
};
export function drum(name, { when = 0, vel = .9, dest } = {}) {
  const c = ensure(); const t = Math.max(c.currentTime, when || c.currentTime);
  const out = c.createGain(); out.gain.value = vel; out.connect(dest || master);
  const g = c.createGain(); g.connect(out);
  switch (name) {
    case 'kick': {
      const o = osc('sine', 150, t, .5, g); o.frequency.exponentialRampToValueAtTime(42, t + .13);
      env(g, t, 1.2, .002, .42);
      const cg = c.createGain(); cg.connect(out); env(cg, t, .25, .001, .02); nz(t, .03, cg, [['highpass', 1500]]);
      break;
    }
    case 'snare': {
      const tg = c.createGain(); tg.connect(out); env(tg, t, .5, .001, .12); const o = osc('triangle', 190, t, .15, tg); o.frequency.exponentialRampToValueAtTime(150, t + .1);
      env(g, t, .75, .001, .2); nz(t, .25, g, [['highpass', 1100], ['peaking', 3500, 1]]);
      break;
    }
    case 'rim': { env(g, t, .7, .001, .05); osc('triangle', 1650, t, .06, g); const n = c.createGain(); n.connect(out); env(n, t, .3, .001, .02); nz(t, .03, n, [['bandpass', 4000, 2]]); break; }
    case 'hh': env(g, t, .35, .001, .045); nz(t, .07, g, [['highpass', 7500], ['peaking', 10000, 1]]); break;
    case 'oh': env(g, t, .3, .002, .35); nz(t, .4, g, [['highpass', 7000]]); break;
    case 'ride': {
      env(g, t, .18, .001, 1.1); nz(t, 1.2, g, [['highpass', 5000], ['peaking', 8000, 2]]);
      const m = c.createGain(); m.connect(out); env(m, t, .07, .001, .9); [523, 787, 1320].forEach(f => osc('square', f * 2.1, t, 1, m));
      break;
    }
    case 'crash': env(g, t, .45, .002, 1.6); nz(t, 1.7, g, [['highpass', 4200]]); break;
    case 'tomH': case 'tomM': case 'tomL': {
      const f = { tomH: 230, tomM: 165, tomL: 110 }[name];
      const o = osc('sine', f * 1.6, t, .6, g); o.frequency.exponentialRampToValueAtTime(f, t + .08);
      env(g, t, .9, .002, .5); break;
    }
    case 'clap': {
      for (let i = 0; i < 3; i++) { const gg = c.createGain(); gg.connect(out); env(gg, t + i * .011, .55, .001, i === 2 ? .16 : .012); nz(t + i * .011, .2, gg, [['bandpass', 1300, 1.2]]); }
      break;
    }
    case 'cow': { env(g, t, .35, .001, .28); const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 900; bp.Q.value = 1.5; bp.connect(g); osc('square', 587, t, .3, bp); osc('square', 845, t, .3, bp); break; }
    case 'clave': env(g, t, .7, .001, .06); osc('sine', 2500, t, .08, g); break;
    case 'guira': env(g, t, .22, .002, .06); nz(t, .08, g, [['bandpass', 6500, 1.4]]); break;
    case 'shaker': env(g, t, .18, .008, .05); nz(t, .07, g, [['bandpass', 7500, 1]]); break;
    case 'tamb': { env(g, t, .25, .001, .18); nz(t, .2, g, [['highpass', 8000]]); break; }
    case 'congaH': case 'congaL': case 'bongoH': case 'bongoL': {
      const f = { congaH: 330, congaL: 220, bongoH: 520, bongoL: 400 }[name];
      const o = osc('sine', f * 1.25, t, .3, g); o.frequency.exponentialRampToValueAtTime(f, t + .03);
      env(g, t, .8, .001, name.startsWith('bongo') ? .12 : .22);
      const s = c.createGain(); s.connect(out); env(s, t, .12, .001, .02); nz(t, .03, s, [['bandpass', 2500, 1]]);
      break;
    }
    default: break;
  }
}

/* ---------- Clic de metrónomo ---------- */
export const CLICK_SOUNDS = { click: 'Clic', wood: 'Madera', beep: 'Pitido', cow: 'Cencerro', voice: 'Rimshot' };
export function click({ when = 0, accent = false, level = 1, sound = 'click', vol = .8, dest } = {}) {
  const c = ensure(); const t = Math.max(c.currentTime, when || c.currentTime);
  const g = c.createGain(); g.connect(dest || master);
  const v = vol * (accent ? 1 : level < 1 ? .45 : .75);
  if (sound === 'cow') { drum('cow', { when: t, vel: v * 1.4, dest: dest || master }); return; }
  if (sound === 'voice') { drum('rim', { when: t, vel: v * 1.2, dest: dest || master }); return; }
  if (sound === 'wood') {
    env(g, t, v, .001, .05);
    const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = accent ? 1250 : 900; bp.Q.value = 6; bp.connect(g);
    nz(t, .06, bp); osc('sine', accent ? 1250 : 900, t, .05, g);
    return;
  }
  const f = sound === 'beep' ? (accent ? 1320 : 880) : (accent ? 1800 : level < 1 ? 1000 : 1250);
  env(g, t, v, .001, sound === 'beep' ? .08 : .028);
  osc(sound === 'beep' ? 'sine' : 'square', f, t, .1, g);
}

/* ---------- Transporte (planificador con anticipación) ---------- */
export class Transport {
  constructor({ bpm = 90, spb = 4, onStep, lookahead = .12 } = {}) {
    this.bpm = bpm; this.spb = spb; this.onStep = onStep; this.lookahead = lookahead;
    this.running = false; this.step = 0; this.next = 0; this.timer = null; this.rate = 1;
  }
  get stepDur() { return 60 / this.bpm / this.spb; }
  start(at) {
    const c = unlock();
    if (this.running) return;
    this.running = true; this.step = 0; this.next = (at || c.currentTime) + .06;
    this.startedAt = this.next;
    const tick = () => {
      if (!this.running) return;
      while (this.next < c.currentTime + this.lookahead) {
        try { this.onStep && this.onStep(this.step, this.next, this.stepDur); } catch (e) { console.error(e); }
        this.next += this.stepDur; this.step++;
      }
    };
    tick();
    this.timer = setInterval(tick, 25);
  }
  stop() { this.running = false; clearInterval(this.timer); this.timer = null; }
  setBpm(b) { this.bpm = Math.max(20, Math.min(320, b)); }
}

/* ---------- Metrónomo global ---------- */
export const TIME_SIGS = {
  '2/4': { beats: 2, unit: 4, accents: [1, 0] }, '3/4': { beats: 3, unit: 4, accents: [1, 0, 0] }, '4/4': { beats: 4, unit: 4, accents: [1, 0, 0, 0] },
  '5/4': { beats: 5, unit: 4, accents: [1, 0, 0, .5, 0] }, '6/8': { beats: 6, unit: 8, accents: [1, 0, 0, .5, 0, 0] },
  '7/8': { beats: 7, unit: 8, accents: [1, 0, .5, 0, .5, 0, 0] }, '12/8': { beats: 12, unit: 8, accents: [1, 0, 0, .5, 0, 0, .5, 0, 0, .5, 0, 0] },
};
export const SUBDIVS = [{ id: 1, name: 'Negra', label: '♩' }, { id: 2, name: 'Corcheas', label: '♫' }, { id: 3, name: 'Tresillos', label: '3' }, { id: 4, name: 'Semicorcheas', label: '♬' }];
export const metronome = (() => {
  const st = { bpm: 90, ts: '4/4', sub: 1, sound: 'click', vol: .8, accent: true, running: false, beat: -1, trainer: null, silent: null, bar: 0 };
  const listeners = new Set();
  const emit = () => listeners.forEach(fn => fn(st));
  let tr = null; let taps = [];
  function onStep(step, time) {
    const sig = TIME_SIGS[st.ts];
    const per = st.sub;
    const beat = Math.floor(step / per) % sig.beats;
    const subIdx = step % per;
    const bar = Math.floor(step / per / sig.beats);
    if (subIdx === 0 && beat === 0 && step > 0 && st.trainer) {
      const t = st.trainer;
      if (bar % t.every === 0 && st.bpm < t.to) { st.bpm = Math.min(t.to, st.bpm + t.inc); tr.setBpm(st.bpm); setTimeout(emit, 0); }
    }
    let mute = false;
    if (st.silent) { const cyc = st.silent.play + st.silent.mute; mute = (bar % cyc) >= st.silent.play; }
    if (!mute) {
      if (subIdx === 0) click({ when: time, accent: st.accent && sig.accents[beat] === 1, level: sig.accents[beat] === .5 ? 1 : 1, sound: st.sound, vol: st.vol });
      else click({ when: time, level: .5, sound: st.sound, vol: st.vol * .8 });
    }
    if (subIdx === 0) {
      const delay = Math.max(0, (time - ensure().currentTime) * 1000);
      setTimeout(() => { st.beat = beat; st.bar = bar; st.muted = mute; emit(); }, delay);
    }
  }
  return {
    state: st,
    on(fn) { listeners.add(fn); return () => listeners.delete(fn); },
    start() {
      if (st.running) return;
      tr = new Transport({ bpm: st.bpm, spb: st.sub, onStep });
      tr.start(); st.running = true; emit(); bus.emit('metronome', st);
    },
    stop() { if (tr) tr.stop(); tr = null; st.running = false; st.beat = -1; emit(); bus.emit('metronome', st); },
    toggle() { st.running ? this.stop() : this.start(); },
    set(p) {
      const restart = st.running && (p.sub != null && p.sub !== st.sub || p.ts != null && p.ts !== st.ts);
      Object.assign(st, p);
      st.bpm = Math.max(20, Math.min(300, Math.round(st.bpm)));
      if (tr) tr.setBpm(st.bpm);
      if (restart) { this.stop(); this.start(); }
      emit(); bus.emit('metronome', st);
    },
    tap() {
      const now = performance.now();
      taps = taps.filter(t => now - t < 2500); taps.push(now);
      if (taps.length >= 2) {
        const iv = []; for (let i = 1; i < taps.length; i++) iv.push(taps[i] - taps[i - 1]);
        const avg = iv.reduce((a, b) => a + b) / iv.length;
        this.set({ bpm: 60000 / avg });
      }
      return st.bpm;
    },
  };
})();

/* ---------- Micrófono ---------- */
export const mic = (() => {
  let stream = null, source = null, users = 0, keep = false, opening = null;
  const alive = () => !!stream && stream.getAudioTracks().length > 0 && stream.getAudioTracks().every(t => t.readyState === 'live');
  function teardown() {
    if (stream) stream.getTracks().forEach(t => { try { t.stop(); } catch (e) { /* ok */ } });
    try { source && source.disconnect(); } catch (e) { /* ok */ }
    stream = null; source = null; setSession('playback');
  }
  return {
    get active() { return alive(); },
    get keep() { return keep; },
    get users() { return users; },
    /** Abre (o reutiliza) el micrófono. Si el sistema lo había cortado, lo vuelve a pedir. */
    async open() {
      const c = unlock();
      if (stream && !alive()) teardown();
      if (!stream) {
        if (!opening) opening = (async () => {
          setSession('play-and-record');
          const st = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
          st.getAudioTracks().forEach(t => t.addEventListener('ended', () => { if (stream === st) { teardown(); bus.emit('mic:ended'); } }));
          stream = st; source = c.createMediaStreamSource(st);
        })().finally(() => { opening = null; });
        await opening;
      }
      if (c.state !== 'running') c.resume().catch(() => {});
      users++;
      return { ctx: c, source, stream };
    },
    close() {
      users = Math.max(0, users - 1);
      if (users === 0 && stream && !keep) teardown();
    },
    /** Mantener el micrófono abierto aunque ninguna pantalla lo use (modo «Siempre activo»). */
    setKeep(v) { keep = !!v; if (!keep && users === 0 && stream) teardown(); },
    release() { users = 0; teardown(); },
    supported: () => !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia),
  };
})();

/* ---------- Ruido rosa (para medir la sala con el RTA) ---------- */
export function pinkNoise({ level = .25, dest } = {}) {
  const c = unlock();
  const len = c.sampleRate * 6, buf = c.createBuffer(2, len, c.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const d = buf.getChannelData(ch);
    let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
    for (let i = 0; i < len; i++) {
      const w = Math.random() * 2 - 1;
      b0 = .99886 * b0 + w * .0555179; b1 = .99332 * b1 + w * .0750759; b2 = .969 * b2 + w * .153852;
      b3 = .8665 * b3 + w * .3104856; b4 = .55 * b4 + w * .5329522; b5 = -.7616 * b5 - w * .016898;
      d[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * .5362) * .11; b6 = w * .115926;
    }
  }
  const s = c.createBufferSource(); s.buffer = buf; s.loop = true;
  const g = c.createGain(); g.gain.value = 0; g.gain.linearRampToValueAtTime(level, c.currentTime + .4);
  s.connect(g); g.connect(dest || c.destination); s.start();
  return { stop() { g.gain.setTargetAtTime(0, c.currentTime, .1); s.stop(c.currentTime + .5); }, gain: g };
}
