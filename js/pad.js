// Pad: colchón de ambiente por tonalidad + cuadrícula de muestras, con salida estéreo o dividida y grabación.
import { engine, unlock, click, Transport, mic } from './audio.js';
import { bus, blobs } from './store.js';
import { noteName } from './theory.js';

/* ---------- Configuración ---------- */
export const PRESETS = {
  warm: { name: 'Cálido' }, bright: { name: 'Brillante' }, strings: { name: 'Cuerdas' },
  choir: { name: 'Coro' }, shimmer: { name: 'Shimmer' }, custom: { name: 'Mi audio' },
};
export const VOICINGS = { fifth: { name: 'Raíz + 5ª', iv: [0, 7, 12, 19] }, major: { name: 'Mayor', iv: [0, 4, 7, 12] }, minor: { name: 'Menor', iv: [0, 3, 7, 12] }, root: { name: 'Solo raíz', iv: [0, 12, 24] } };
export const CELL_COLORS = ['#FF3B30', '#FF9500', '#FFCC00', '#34C759', '#00C7BE', '#32ADE6', '#5856D6', '#AF52DE', '#FF2D55', '#8E8E93'];
export const SOUND_CATS = [['drums', 'Batería'], ['latin', 'Percusión latina'], ['fx', 'Efectos y DJ'], ['music', 'Musicales'], ['loops', 'Loops (siguen el tempo)']];
export const BUILTIN = {
  kick: { name: 'Bombo', color: '#FF3B30', mode: 'oneshot', cat: 'drums' },
  snare: { name: 'Caja', color: '#FF9500', mode: 'oneshot', cat: 'drums' },
  clap: { name: 'Palmas', color: '#FFCC00', mode: 'oneshot', cat: 'drums' },
  hat: { name: 'Hi-hat', color: '#34C759', mode: 'oneshot', cat: 'drums' },
  crash: { name: 'Platillo', color: '#00C7BE', mode: 'oneshot', cat: 'drums' },
  tom: { name: 'Tom', color: '#32ADE6', mode: 'oneshot', cat: 'drums' },
  snap: { name: 'Chasquido', color: '#5856D6', mode: 'oneshot', cat: 'drums' },
  bell: { name: 'Campana', color: '#AF52DE', mode: 'oneshot', cat: 'music' },
  sub: { name: 'Sub 808', color: '#FF2D55', mode: 'oneshot', cat: 'drums' },
  impact: { name: 'Impacto', color: '#FF3B30', mode: 'oneshot', cat: 'fx' },
  riser: { name: 'Subida', color: '#FF9500', mode: 'oneshot', cat: 'fx' },
  reverse: { name: 'Platillo inverso', color: '#FFCC00', mode: 'oneshot', cat: 'fx' },
  swell: { name: 'Swell', color: '#34C759', mode: 'oneshot', cat: 'music' },
  drumloop: { name: 'Loop batería', color: '#00C7BE', mode: 'loop', cat: 'loops' },
  perc: { name: 'Loop percusión', color: '#32ADE6', mode: 'loop', cat: 'loops' },
  shaker: { name: 'Maracas', color: '#5856D6', mode: 'loop', cat: 'loops' },
  kick808: { name: 'Bombo 808', color: '#FF2D55', mode: 'oneshot', cat: 'drums' },
  rim: { name: 'Aro', color: '#FF9500', mode: 'oneshot', cat: 'drums' },
  ohat: { name: 'Hi-hat abierto', color: '#34C759', mode: 'oneshot', cat: 'drums' },
  ride: { name: 'Ride', color: '#00C7BE', mode: 'oneshot', cat: 'drums' },
  tomlo: { name: 'Tom grave', color: '#32ADE6', mode: 'oneshot', cat: 'drums' },
  congahi: { name: 'Conga alta', color: '#FF9500', mode: 'oneshot', cat: 'latin' },
  congalo: { name: 'Conga baja', color: '#FF3B30', mode: 'oneshot', cat: 'latin' },
  bongo: { name: 'Bongó', color: '#FFCC00', mode: 'oneshot', cat: 'latin' },
  timbal: { name: 'Timbal', color: '#FF2D55', mode: 'oneshot', cat: 'latin' },
  guiro: { name: 'Güiro', color: '#34C759', mode: 'oneshot', cat: 'latin' },
  cowbell: { name: 'Cencerro', color: '#00C7BE', mode: 'oneshot', cat: 'latin' },
  tamb: { name: 'Pandereta', color: '#32ADE6', mode: 'oneshot', cat: 'latin' },
  clave: { name: 'Clave', color: '#AF52DE', mode: 'oneshot', cat: 'latin' },
  airhorn: { name: 'Bocina DJ', color: '#FF3B30', mode: 'oneshot', cat: 'fx' },
  siren: { name: 'Sirena', color: '#FF9500', mode: 'oneshot', cat: 'fx' },
  laser: { name: 'Láser', color: '#FFCC00', mode: 'oneshot', cat: 'fx' },
  downlift: { name: 'Bajada', color: '#34C759', mode: 'oneshot', cat: 'fx' },
  tapestop: { name: 'Freno de cinta', color: '#5856D6', mode: 'oneshot', cat: 'fx' },
  gong: { name: 'Gong', color: '#AF52DE', mode: 'oneshot', cat: 'music' },
  chime: { name: 'Campanitas', color: '#00C7BE', mode: 'oneshot', cat: 'music' },
  stab: { name: 'Acorde stab', color: '#FF2D55', mode: 'oneshot', cat: 'music' },
  pluck: { name: 'Pluck', color: '#32ADE6', mode: 'oneshot', cat: 'music' },
  bass: { name: 'Bajo synth', color: '#5856D6', mode: 'oneshot', cat: 'music' },
  vox: { name: 'Voz «Ah»', color: '#FF9500', mode: 'oneshot', cat: 'music' },
  dembow: { name: 'Loop dembow', color: '#FF3B30', mode: 'loop', cat: 'loops' },
  bachata: { name: 'Loop bachata', color: '#FFCC00', mode: 'loop', cat: 'loops' },
  house: { name: 'Loop house', color: '#AF52DE', mode: 'loop', cat: 'loops' },
  hats: { name: 'Loop hi-hats', color: '#34C759', mode: 'loop', cat: 'loops' },
};
// Ajustes por celda (ecualizador, envolvente, efectos). Las celdas antiguas toman estos valores.
export const CELL_FX = { attack: 0, length: 0, release: .08, speed: 1, reverse: false, low: 0, mid: 0, high: 0, hpf: 20, lpf: 20000, rev: 0, revType: 'room', dly: 0, dlyDiv: '1/8', dlyFb: .35 };
export const REVERBS = { room: { name: 'Sala corta', secs: 1.1, pre: 0 }, hall: { name: 'Sala', secs: 2.6, pre: .02 }, cathedral: { name: 'Catedral', secs: 5.2, pre: .04 } };
export const DELAY_DIVS = { '1/2': 2, '1/4': 1, '1/8.': .75, '1/8': .5, '1/4t': 2 / 3, '1/16': .25 };
const ORDER = ['kick', 'snare', 'clap', 'hat', 'crash', 'tom', 'snap', 'bell', 'sub', 'impact', 'riser', 'reverse', 'swell', 'drumloop', 'perc', 'shaker'];
const ORDER_B = ['congahi', 'congalo', 'bongo', 'timbal', 'guiro', 'cowbell', 'tamb', 'clave', 'kick808', 'rim', 'ohat', 'ride', 'dembow', 'bachata', 'house', 'hats'];
const ORDER_C = ['airhorn', 'siren', 'laser', 'downlift', 'tapestop', 'gong', 'chime', 'stab', 'pluck', 'bass', 'vox', 'tomlo'];
const mkCell = (i, sound) => ({ id: 'c' + Date.now().toString(36) + i + Math.random().toString(36).slice(2, 5), name: sound ? BUILTIN[sound].name : '', color: sound ? BUILTIN[sound].color : CELL_COLORS[i % CELL_COLORS.length], sound: sound || null, custom: false, mode: sound ? BUILTIN[sound].mode : 'oneshot', vol: .9, pitch: 0 });
function defaultBanks() { return [ORDER.map((s, i) => mkCell(i, s)), ORDER_B.map((s, i) => mkCell(i, s)), ORDER_C.map((s, i) => mkCell(i, s)), []]; }
const DEFAULT = { preset: 'warm', voicing: 'fifth', octave: 0, attack: 3, release: 4, ambMode: 'latch', ambTime: 8, ambLow: 0, ambHigh: 0, padVol: .6, bright: .5, motion: .4, reverb: .55, cols: 4, rows: 4, size: 'm', bank: 0, bpm: 90, output: 'stereo', clickOn: false, clickVol: .8, master: .9, quantize: false };
function loadCfg() {
  try {
    const c = JSON.parse(localStorage.getItem('tonica.pad') || 'null');
    if (c && c.banks) {
      // versiones anteriores: un solo «fundido» para entrar y salir
      if (c.attack == null && c.fade != null) { c.attack = Math.min(6, c.fade); c.release = c.fade; }
      // los bancos B y C vacíos reciben los sonidos nuevos
      const def = defaultBanks();
      [1, 2].forEach(i => { const bk = c.banks[i]; if (!bk || !bk.some(x => x && (x.sound || x.custom))) c.banks[i] = def[i]; });
      return Object.assign({}, DEFAULT, c);
    }
  } catch (e) { /* nada */ }
  return Object.assign({}, DEFAULT, { banks: defaultBanks() });
}
const cfg = loadCfg();
let saveT = 0;
function save() { clearTimeout(saveT); saveT = setTimeout(() => { try { localStorage.setItem('tonica.pad', JSON.stringify(cfg)); } catch (e) { /* lleno */ } }, 200); }

/* ---------- Grafo de audio ---------- */
let G = null;
function makeIR(c, secs, pre = 0, curve = 2.6) {
  const p0 = Math.floor(c.sampleRate * pre), len = Math.floor(c.sampleRate * secs) + p0, ir = c.createBuffer(2, len, c.sampleRate);
  for (let ch = 0; ch < 2; ch++) { const d = ir.getChannelData(ch); for (let i = p0; i < len; i++) { const t = (i - p0) / (len - p0); d[i] = (Math.random() * 2 - 1) * Math.pow(1 - t, curve) * (i - p0 < 400 ? (i - p0) / 400 : 1); } }
  return ir;
}
const volCurve = v => .85 * v * v; // volumen perceptual: los valores bajos son de verdad bajos
function graph() {
  if (G) return G;
  const c = unlock();
  const padBus = c.createGain(); padBus.gain.value = volCurve(cfg.padVol);
  const eqL = c.createBiquadFilter(); eqL.type = 'lowshelf'; eqL.frequency.value = 220;
  const eqH = c.createBiquadFilter(); eqH.type = 'highshelf'; eqH.frequency.value = 3500;
  const dry = c.createGain(), wet = c.createGain(), conv = c.createConvolver();
  conv.buffer = makeIR(c, 4.5);
  padBus.connect(eqL); eqL.connect(eqH); eqH.connect(dry); eqH.connect(conv); conv.connect(wet);
  const sampleBus = c.createGain();
  const mix = c.createGain(); dry.connect(mix); wet.connect(mix); sampleBus.connect(mix);
  // reverbs de las muestras (cada celda elige tipo y cantidad)
  const rev = {};
  for (const [k, r] of Object.entries(REVERBS)) { const cv = c.createConvolver(); cv.buffer = makeIR(c, r.secs, r.pre, k === 'room' ? 3.2 : 2.4); const rg = c.createGain(); rg.gain.value = .8; cv.connect(rg); rg.connect(mix); rev[k] = cv; }
  const lim = c.createDynamicsCompressor(); lim.threshold.value = -4; lim.knee.value = 2; lim.ratio.value = 18; lim.attack.value = .002; lim.release.value = .18;
  mix.connect(lim);
  const master = c.createGain(); master.gain.value = cfg.master; lim.connect(master);
  const recDest = c.createMediaStreamDestination ? c.createMediaStreamDestination() : null;
  const clickBus = c.createGain(); clickBus.gain.value = cfg.clickVol;
  // salida dividida: pad (mono) a la izquierda, clic a la derecha
  const splitter = c.createChannelSplitter(2), merger = c.createChannelMerger(2), sum = c.createGain();
  const hl = c.createGain(), hr = c.createGain(); hl.gain.value = .5; hr.gain.value = .5;
  splitter.connect(hl, 0); splitter.connect(hr, 1); hl.connect(sum); hr.connect(sum);
  sum.connect(merger, 0, 0);
  merger.connect(c.destination);
  G = { c, padBus, eqL, eqH, dry, wet, sampleBus, rev, master, recDest, clickBus, splitter, merger };
  applyMix(); applyRouting();
  return G;
}
function applyMix() {
  if (!G) return;
  const t = G.c.currentTime;
  G.padBus.gain.setTargetAtTime(volCurve(cfg.padVol), t, .05);
  G.eqL.gain.setTargetAtTime(cfg.ambLow, t, .05); G.eqH.gain.setTargetAtTime(cfg.ambHigh, t, .05);
  G.wet.gain.setTargetAtTime(cfg.reverb * .9, t, .05);
  G.dry.gain.setTargetAtTime(1 - cfg.reverb * .35, t, .05);
  G.master.gain.setTargetAtTime(cfg.master, t, .05);
  G.clickBus.gain.setTargetAtTime(cfg.clickVol, t, .05);
}
function applyRouting() {
  if (!G) return;
  try { G.master.disconnect(); } catch (e) { /* ok */ }
  try { G.clickBus.disconnect(); } catch (e) { /* ok */ }
  if (G.recDest) G.master.connect(G.recDest);
  if (cfg.output === 'split') { G.master.connect(G.splitter); G.clickBus.connect(G.merger, 0, 1); }
  else { G.master.connect(G.c.destination); G.clickBus.connect(G.c.destination); }
}

/* ---------- Colchón (ambiente) ---------- */
let voice = null, ambientKey = null, ambTimer = 0;
const cutoff = () => 380 + Math.pow(cfg.bright, 1.6) * 6200;
function makeVoice(key) {
  const c = graph().c, now = c.currentTime;
  const out = c.createGain(); out.gain.value = 0; out.connect(G.padBus);
  const base = 48 + key + cfg.octave * 12;
  const iv = VOICINGS[cfg.voicing].iv;
  const oscs = [];
  const filt = c.createBiquadFilter(); filt.type = 'lowpass'; filt.Q.value = .6; filt.frequency.value = cutoff(); filt.connect(out);
  const lfo = c.createOscillator(); lfo.frequency.value = .06 + cfg.motion * .14;
  const lfoG = c.createGain(); lfoG.gain.value = 120 + cfg.motion * 900; lfo.connect(lfoG); lfoG.connect(filt.frequency); lfo.start(now); oscs.push(lfo);
  const f = m => 440 * Math.pow(2, (m - 69) / 12);
  const osc = (type, freq, det, gain, dest = filt) => { const o = c.createOscillator(); o.type = type; o.frequency.value = freq; o.detune.value = det; const g = c.createGain(); g.gain.value = gain; o.connect(g); g.connect(dest); o.start(now); oscs.push(o); return { o, g }; };
  const p = cfg.preset;
  let level = .5;
  if (p === 'custom') {
    const buf = customAmbient;
    if (buf) {
      const s = c.createBufferSource(); s.buffer = buf; s.loop = true;
      if (buf.duration > 2) { s.loopStart = .5; s.loopEnd = buf.duration - .5; }
      let semis = key % 12; if (semis > 5) semis -= 12;
      s.playbackRate.value = Math.pow(2, (semis + cfg.octave * 12) / 12);
      s.connect(filt); s.start(now); oscs.push(s); level = .9;
    }
  } else if (p === 'warm') {
    iv.forEach((d, i) => { osc('sawtooth', f(base + d), -7, .16); osc('sawtooth', f(base + d), 7, .16); });
    osc('sine', f(base - 12), 0, .35);
  } else if (p === 'bright') {
    filt.Q.value = .9;
    iv.forEach(d => { osc('sawtooth', f(base + d), -10, .12); osc('sawtooth', f(base + d), 10, .12); osc('triangle', f(base + d + 12), 0, .1); });
    level = .42;
  } else if (p === 'strings') {
    const vib = c.createOscillator(); vib.frequency.value = 5.2; const vg = c.createGain(); vg.gain.value = 5 + cfg.motion * 10; vib.connect(vg); vib.start(now); oscs.push(vib);
    iv.forEach(d => [-6, 0, 6].forEach(det => { const { o } = osc('sawtooth', f(base + d), det, .1); vg.connect(o.detune); }));
    level = .45;
  } else if (p === 'choir') {
    const f1 = c.createBiquadFilter(); f1.type = 'bandpass'; f1.frequency.value = 650; f1.Q.value = 4;
    const f2 = c.createBiquadFilter(); f2.type = 'bandpass'; f2.frequency.value = 1100; f2.Q.value = 5;
    const fm = c.createGain(); fm.gain.value = 1.8; f1.connect(fm); f2.connect(fm); fm.connect(filt);
    const vib = c.createOscillator(); vib.frequency.value = 4.6; const vg = c.createGain(); vg.gain.value = 8; vib.connect(vg); vib.start(now); oscs.push(vib);
    iv.forEach(d => [-9, 9].forEach(det => { const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f(base + d + 12); o.detune.value = det; vg.connect(o.detune); const g = c.createGain(); g.gain.value = .14; o.connect(g); g.connect(f1); g.connect(f2); o.start(now); oscs.push(o); }));
    level = .6;
  } else if (p === 'shimmer') {
    filt.type = 'lowpass'; filt.frequency.value = 2500 + cfg.bright * 9000;
    [0, 7, 12, 19, 24].forEach((d, i) => {
      const { g } = osc(i === 0 ? 'triangle' : 'sine', f(base + d + 12), i * 3, .13);
      const trem = c.createOscillator(); trem.frequency.value = .3 + i * .17; const tg = c.createGain(); tg.gain.value = .07; trem.connect(tg); tg.connect(g.gain); trem.start(now); oscs.push(trem);
    });
    osc('sine', f(base), 0, .22);
    level = .55;
  }
  return {
    out, filt, oscs, level,
    fadeIn(sec) { const t = c.currentTime; out.gain.cancelScheduledValues(t); out.gain.setValueAtTime(out.gain.value, t); out.gain.linearRampToValueAtTime(level, t + Math.max(.05, sec)); },
    fadeOut(sec) {
      const t = c.currentTime; out.gain.cancelScheduledValues(t); out.gain.setValueAtTime(out.gain.value, t); out.gain.linearRampToValueAtTime(0, t + Math.max(.05, sec));
      oscs.forEach(o => { try { o.stop(t + sec + .1); } catch (e) { /* ok */ } });
      setTimeout(() => { try { out.disconnect(); } catch (e) { /* ok */ } }, (sec + .3) * 1000);
    },
  };
}
let customAmbient = null;
async function loadCustomAmbient() {
  const b = await blobs.get('pad:ambient').catch(() => null);
  if (!b) { customAmbient = null; return null; }
  customAmbient = await decodeBlob(b);
  return customAmbient;
}

/* ---------- Muestras ---------- */
const bufCache = new Map();
async function decodeBlob(b) {
  const c = engine.ctx; const ab = await b.arrayBuffer();
  return new Promise((res, rej) => { const p = c.decodeAudioData(ab, res, rej); if (p && p.then) p.then(res, rej); });
}
function env(c, g, t, v, a, d) { g.gain.setValueAtTime(.0001, t); g.gain.linearRampToValueAtTime(v, t + a); g.gain.exponentialRampToValueAtTime(.0001, t + a + d); }
function noiseSrc(c, dur) { const b = c.createBuffer(1, Math.ceil(c.sampleRate * dur), c.sampleRate); const d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; const s = c.createBufferSource(); s.buffer = b; return s; }
function filt(c, type, f, q = .7) { const b = c.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; return b; }
const HIT = {
  kick(c, d, t) { const o = c.createOscillator(); o.frequency.setValueAtTime(150, t); o.frequency.exponentialRampToValueAtTime(42, t + .13); const g = c.createGain(); env(c, g, t, 1.1, .002, .45); o.connect(g); g.connect(d); o.start(t); o.stop(t + .6); const n = noiseSrc(c, .03), ng = c.createGain(); env(c, ng, t, .25, .001, .02); n.connect(filt(c, 'highpass', 1500)).connect(ng); ng.connect(d); n.start(t); },
  snare(c, d, t) { const o = c.createOscillator(); o.type = 'triangle'; o.frequency.setValueAtTime(190, t); o.frequency.exponentialRampToValueAtTime(150, t + .1); const g = c.createGain(); env(c, g, t, .5, .001, .12); o.connect(g); g.connect(d); o.start(t); o.stop(t + .2); const n = noiseSrc(c, .3), ng = c.createGain(); env(c, ng, t, .8, .001, .2); n.connect(filt(c, 'highpass', 1100)).connect(ng); ng.connect(d); n.start(t); },
  clap(c, d, t) { for (let i = 0; i < 3; i++) { const n = noiseSrc(c, .25), g = c.createGain(); env(c, g, t + i * .011, .6, .001, i === 2 ? .18 : .012); n.connect(filt(c, 'bandpass', 1300, 1.2)).connect(g); g.connect(d); n.start(t + i * .011); } },
  hat(c, d, t) { const n = noiseSrc(c, .1), g = c.createGain(); env(c, g, t, .35, .001, .05); n.connect(filt(c, 'highpass', 7500)).connect(g); g.connect(d); n.start(t); },
  shk(c, d, t, v = .2) { const n = noiseSrc(c, .08), g = c.createGain(); env(c, g, t, v, .008, .05); n.connect(filt(c, 'bandpass', 7000, 1)).connect(g); g.connect(d); n.start(t); },
  ohat(c, d, t, v = .26) { const n = noiseSrc(c, .5), g = c.createGain(); env(c, g, t, v, .001, .32); n.connect(filt(c, 'highpass', 6500)).connect(g); g.connect(d); n.start(t); },
  scrape(c, d, t, len = .06, v = .25) { const n = noiseSrc(c, len + .05), g = c.createGain(); g.gain.setValueAtTime(.0001, t); g.gain.linearRampToValueAtTime(v, t + len * .7); g.gain.exponentialRampToValueAtTime(.0001, t + len); n.connect(filt(c, 'bandpass', 4200, 1.6)).connect(g); g.connect(d); n.start(t); },
  conga(c, d, t, f = 300) { const o = c.createOscillator(); o.frequency.setValueAtTime(f * 1.25, t); o.frequency.exponentialRampToValueAtTime(f, t + .03); const g = c.createGain(); env(c, g, t, .7, .001, .2); o.connect(g); g.connect(d); o.start(t); o.stop(t + .3); },
};
function renderSpec(id, bpm) {
  const beat = 60 / bpm;
  switch (id) {
    case 'kick': case 'snare': case 'clap': case 'hat': return { dur: id === 'kick' ? .7 : .45, fn: (c, d) => HIT[id](c, d, 0) };
    case 'crash': return { dur: 2.6, fn: (c, d) => { const n = noiseSrc(c, 2.6), g = c.createGain(); env(c, g, 0, .5, .002, 2.4); n.connect(filt(c, 'highpass', 4200)).connect(g); g.connect(d); n.start(0); } };
    case 'tom': return { dur: .7, fn: (c, d) => { const o = c.createOscillator(); o.frequency.setValueAtTime(260, 0); o.frequency.exponentialRampToValueAtTime(130, .1); const g = c.createGain(); env(c, g, 0, .9, .002, .55); o.connect(g); g.connect(d); o.start(0); o.stop(.7); } };
    case 'snap': return { dur: .3, fn: (c, d) => { const n = noiseSrc(c, .05), g = c.createGain(); env(c, g, 0, .8, .001, .03); n.connect(filt(c, 'bandpass', 2400, 2)).connect(g); g.connect(d); n.start(0); } };
    case 'bell': return { dur: 2.6, fn: (c, d) => { [[880, .5, 2.4], [2650, .2, 1.2], [1760, .15, 1.8], [4400, .06, .6]].forEach(([fq, v, dd]) => { const o = c.createOscillator(); o.frequency.value = fq; const g = c.createGain(); env(c, g, 0, v, .002, dd); o.connect(g); g.connect(d); o.start(0); o.stop(2.6); }); } };
    case 'sub': return { dur: 2, fn: (c, d) => { const o = c.createOscillator(); o.frequency.setValueAtTime(75, 0); o.frequency.exponentialRampToValueAtTime(44, .25); const g = c.createGain(); env(c, g, 0, 1, .004, 1.8); const sh = c.createWaveShaper(); const cv = new Float32Array(256); for (let i = 0; i < 256; i++) { const x = i / 128 - 1; cv[i] = Math.tanh(x * 2.2); } sh.curve = cv; o.connect(sh); sh.connect(g); g.connect(d); o.start(0); o.stop(2); } };
    case 'impact': return { dur: 3.2, fn: (c, d) => { const o = c.createOscillator(); o.frequency.setValueAtTime(90, 0); o.frequency.exponentialRampToValueAtTime(32, .8); const g = c.createGain(); env(c, g, 0, 1, .003, 2.6); o.connect(g); g.connect(d); o.start(0); o.stop(3.2); const n = noiseSrc(c, 3), ng = c.createGain(); env(c, ng, 0, .5, .002, 2.2); n.connect(filt(c, 'lowpass', 2600)).connect(ng); ng.connect(d); n.start(0); } };
    case 'riser': return { dur: 6.5, fn: (c, d) => { const n = noiseSrc(c, 6.5), bp = filt(c, 'bandpass', 300, 3), g = c.createGain(); bp.frequency.setValueAtTime(300, 0); bp.frequency.exponentialRampToValueAtTime(9000, 6); g.gain.setValueAtTime(.001, 0); g.gain.exponentialRampToValueAtTime(.7, 6); g.gain.linearRampToValueAtTime(0, 6.4); n.connect(bp).connect(g); g.connect(d); n.start(0); const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.setValueAtTime(110, 0); o.frequency.exponentialRampToValueAtTime(880, 6); const og = c.createGain(); og.gain.setValueAtTime(.001, 0); og.gain.exponentialRampToValueAtTime(.12, 6); og.gain.linearRampToValueAtTime(0, 6.4); o.connect(filt(c, 'lowpass', 3000)).connect(og); og.connect(d); o.start(0); o.stop(6.5); } };
    case 'reverse': return { dur: 2.6, reverse: true, fn: (c, d) => { const n = noiseSrc(c, 2.6), g = c.createGain(); env(c, g, 0, .5, .002, 2.4); n.connect(filt(c, 'highpass', 4200)).connect(g); g.connect(d); n.start(0); } };
    case 'swell': return { dur: 5, fn: (c, d) => { const f = m => 440 * Math.pow(2, (m - 69) / 12); const lp = filt(c, 'lowpass', 400); lp.frequency.setValueAtTime(300, 0); lp.frequency.exponentialRampToValueAtTime(4000, 4.2); const g = c.createGain(); g.gain.setValueAtTime(.001, 0); g.gain.exponentialRampToValueAtTime(.35, 4.2); g.gain.linearRampToValueAtTime(0, 4.9); lp.connect(g); g.connect(d); [48, 55, 60, 64, 67].forEach(m => [-8, 8].forEach(det => { const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f(m); o.detune.value = det; o.connect(lp); o.start(0); o.stop(5); })); } };
    case 'drumloop': return { dur: beat * 8, loop: true, fn: (c, d) => { for (let i = 0; i < 16; i++) { const t = i * beat / 2; HIT.hat(c, d, t); if (i % 8 === 0 || i === 5 || i === 13 || i === 10) HIT.kick(c, d, t); if (i % 4 === 2) HIT.snare(c, d, t); } } };
    case 'perc': return { dur: beat * 8, loop: true, fn: (c, d) => { for (let i = 0; i < 32; i++) { const t = i * beat / 4; HIT.shk(c, d, t, i % 2 ? .12 : .2); } [[0, 330], [3, 220], [6, 220], [8, 330], [11, 220], [14, 220], [16, 330], [19, 220], [22, 220], [24, 330], [27, 220], [29, 330], [30, 220]].forEach(([s, f]) => HIT.conga(c, d, s * beat / 4, f)); } };
    case 'shaker': return { dur: beat * 4, loop: true, fn: (c, d) => { for (let i = 0; i < 16; i++) HIT.shk(c, d, i * beat / 4, i % 4 === 0 ? .26 : i % 2 ? .12 : .18); } };
    case 'kick808': return { dur: 1.9, fn: (c, d) => { const o = c.createOscillator(); o.frequency.setValueAtTime(125, 0); o.frequency.exponentialRampToValueAtTime(47, .09); const g = c.createGain(); env(c, g, 0, .95, .002, 1.6); const sh = c.createWaveShaper(); const cv = new Float32Array(256); for (let i = 0; i < 256; i++) cv[i] = Math.tanh((i / 128 - 1) * 1.7); sh.curve = cv; o.connect(sh); sh.connect(g); g.connect(d); o.start(0); o.stop(1.9); } };
    case 'rim': return { dur: .25, fn: (c, d) => { const o = c.createOscillator(); o.type = 'triangle'; o.frequency.value = 1750; const g = c.createGain(); env(c, g, 0, .5, .001, .035); o.connect(g); g.connect(d); o.start(0); o.stop(.1); const n = noiseSrc(c, .05), ng = c.createGain(); env(c, ng, 0, .4, .001, .025); n.connect(filt(c, 'bandpass', 2600, 3)).connect(ng); ng.connect(d); n.start(0); } };
    case 'ohat': return { dur: .8, fn: (c, d) => HIT.ohat(c, d, 0, .32) };
    case 'ride': return { dur: 2.8, fn: (c, d) => { const hp = filt(c, 'highpass', 4500), g = c.createGain(); env(c, g, 0, .45, .002, 2.4); hp.connect(g); g.connect(d); [2, 3, 4.16, 5.43, 6.79, 8.21].forEach(r => { const o = c.createOscillator(); o.type = 'square'; o.frequency.value = 380 * r; const og = c.createGain(); og.gain.value = .06; o.connect(og); og.connect(hp); o.start(0); o.stop(2.8); }); const n = noiseSrc(c, 1.6), ng = c.createGain(); env(c, ng, 0, .1, .001, 1.2); n.connect(filt(c, 'highpass', 8000)).connect(ng); ng.connect(d); n.start(0); } };
    case 'tomlo': return { dur: .9, fn: (c, d) => { const o = c.createOscillator(); o.frequency.setValueAtTime(175, 0); o.frequency.exponentialRampToValueAtTime(82, .12); const g = c.createGain(); env(c, g, 0, .95, .002, .7); o.connect(g); g.connect(d); o.start(0); o.stop(.9); } };
    case 'congahi': return { dur: .5, fn: (c, d) => HIT.conga(c, d, 0, 330) };
    case 'congalo': return { dur: .55, fn: (c, d) => HIT.conga(c, d, 0, 215) };
    case 'bongo': return { dur: .3, fn: (c, d) => { const o = c.createOscillator(); o.frequency.setValueAtTime(640, 0); o.frequency.exponentialRampToValueAtTime(520, .02); const g = c.createGain(); env(c, g, 0, .65, .001, .11); o.connect(g); g.connect(d); o.start(0); o.stop(.3); } };
    case 'timbal': return { dur: .6, fn: (c, d) => { const o = c.createOscillator(); o.type = 'triangle'; o.frequency.setValueAtTime(440, 0); o.frequency.exponentialRampToValueAtTime(380, .03); const g = c.createGain(); env(c, g, 0, .6, .001, .36); o.connect(g); g.connect(d); o.start(0); o.stop(.6); const r = c.createOscillator(); r.frequency.value = 870; const rg = c.createGain(); env(c, rg, 0, .18, .001, .32); r.connect(rg); rg.connect(d); r.start(0); r.stop(.6); const n = noiseSrc(c, .2), ng = c.createGain(); env(c, ng, 0, .35, .001, .14); n.connect(filt(c, 'bandpass', 3500, 1.4)).connect(ng); ng.connect(d); n.start(0); } };
    case 'guiro': return { dur: .5, fn: (c, d) => { for (let i = 0; i < 14; i++) { const t = i * .026, n = noiseSrc(c, .03), g = c.createGain(); env(c, g, t, .32, .002, .018); n.connect(filt(c, 'bandpass', 3800, 2)).connect(g); g.connect(d); n.start(t); } } };
    case 'cowbell': return { dur: .5, fn: (c, d) => { const bp = filt(c, 'bandpass', 1000, 1.2), g = c.createGain(); env(c, g, 0, .55, .001, .36); bp.connect(g); g.connect(d); [540, 800].forEach(f => { const o = c.createOscillator(); o.type = 'square'; o.frequency.value = f; o.connect(bp); o.start(0); o.stop(.5); }); } };
    case 'tamb': return { dur: .5, fn: (c, d) => { const n = noiseSrc(c, .4), g = c.createGain(); env(c, g, 0, .32, .001, .2); n.connect(filt(c, 'highpass', 7000)).connect(g); g.connect(d); n.start(0); [0, .015, .03].forEach(t => { const m = noiseSrc(c, .2), mg = c.createGain(); env(c, mg, t, .22, .001, .12); m.connect(filt(c, 'bandpass', 9000, 4)).connect(mg); mg.connect(d); m.start(t); }); } };
    case 'clave': return { dur: .2, fn: (c, d) => { [[2500, .6, .06], [5000, .1, .03]].forEach(([f, v, dd]) => { const o = c.createOscillator(); o.frequency.value = f; const g = c.createGain(); env(c, g, 0, v, .001, dd); o.connect(g); g.connect(d); o.start(0); o.stop(.2); }); } };
    case 'airhorn': return { dur: 2, fn: (c, d) => { const lp = filt(c, 'lowpass', 2600), g = c.createGain(); g.gain.value = 0; lp.connect(g); g.connect(d); [[0, .16], [.22, .38], [.44, 1.6]].forEach(([a, b]) => { g.gain.setValueAtTime(0, a); g.gain.linearRampToValueAtTime(.32, a + .012); g.gain.setValueAtTime(.32, b - .03); g.gain.linearRampToValueAtTime(0, b); }); [[466, .5], [471, .5], [932, .25]].forEach(([f, v]) => { const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.setValueAtTime(f, 0); o.frequency.setValueAtTime(f, 1.2); o.frequency.linearRampToValueAtTime(f * .92, 1.6); const og = c.createGain(); og.gain.value = v; o.connect(og); og.connect(lp); o.start(0); o.stop(2); }); } };
    case 'siren': return { dur: 3.3, fn: (c, d) => { const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.setValueAtTime(600, 0); [[.8, 1500], [1.6, 600], [2.4, 1500], [3.2, 600]].forEach(([t, f]) => o.frequency.linearRampToValueAtTime(f, t)); const g = c.createGain(); g.gain.setValueAtTime(0, 0); g.gain.linearRampToValueAtTime(.22, .05); g.gain.setValueAtTime(.22, 3); g.gain.linearRampToValueAtTime(0, 3.25); o.connect(filt(c, 'lowpass', 3000)).connect(g); g.connect(d); o.start(0); o.stop(3.3); } };
    case 'laser': return { dur: .9, fn: (c, d) => { [0, .25, .5].forEach(t => { const o = c.createOscillator(); o.frequency.setValueAtTime(3200, t); o.frequency.exponentialRampToValueAtTime(180, t + .22); const g = c.createGain(); env(c, g, t, .38, .002, .22); o.connect(g); g.connect(d); o.start(t); o.stop(t + .26); }); } };
    case 'downlift': return { dur: 4.6, fn: (c, d) => { const n = noiseSrc(c, 4.5), bp = filt(c, 'bandpass', 9000, 3), g = c.createGain(); bp.frequency.setValueAtTime(9000, 0); bp.frequency.exponentialRampToValueAtTime(200, 4); g.gain.setValueAtTime(.65, 0); g.gain.exponentialRampToValueAtTime(.001, 4.4); n.connect(bp).connect(g); g.connect(d); n.start(0); const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.setValueAtTime(880, 0); o.frequency.exponentialRampToValueAtTime(110, 4); const og = c.createGain(); og.gain.setValueAtTime(.12, 0); og.gain.exponentialRampToValueAtTime(.001, 4.3); o.connect(filt(c, 'lowpass', 3000)).connect(og); og.connect(d); o.start(0); o.stop(4.5); } };
    case 'tapestop': return { dur: 1.6, fn: (c, d) => { const lp = filt(c, 'lowpass', 4000), g = c.createGain(); lp.frequency.setValueAtTime(4000, .2); lp.frequency.exponentialRampToValueAtTime(300, 1.4); g.gain.setValueAtTime(.25, 0); g.gain.setValueAtTime(.25, .9); g.gain.linearRampToValueAtTime(0, 1.5); lp.connect(g); g.connect(d); [261.6, 329.6, 392].forEach(f => [-6, 6].forEach(det => { const o = c.createOscillator(); o.type = 'sawtooth'; o.detune.value = det; o.frequency.setValueAtTime(f, 0); o.frequency.setValueAtTime(f, .2); o.frequency.exponentialRampToValueAtTime(f * .15, 1.4); o.connect(lp); o.start(0); o.stop(1.6); })); } };
    case 'gong': return { dur: 7, fn: (c, d) => { [[1, .5, 6.5], [1.52, .3, 5], [2.03, .22, 4.5], [2.48, .16, 3.8], [3.15, .12, 3], [3.94, .08, 2.4], [4.7, .05, 1.8]].forEach(([r, v, dd], i) => { const o = c.createOscillator(); o.frequency.value = 98 * r; o.detune.value = i % 2 ? 4 : -4; const g = c.createGain(); g.gain.setValueAtTime(.0001, 0); g.gain.linearRampToValueAtTime(v, .03 + i * .01); g.gain.exponentialRampToValueAtTime(.0001, dd); o.connect(g); g.connect(d); o.start(0); o.stop(7); }); const n = noiseSrc(c, 3), ng = c.createGain(); env(c, ng, 0, .16, .01, 2.4); n.connect(filt(c, 'lowpass', 900)).connect(ng); ng.connect(d); n.start(0); } };
    case 'chime': return { dur: 4.2, fn: (c, d) => { let sd = 7; const rnd = () => (sd = (sd * 16807) % 2147483647) / 2147483647; const notes = [72, 74, 76, 79, 81, 84, 86, 88]; for (let i = 0; i < 11; i++) { const t = i * .2 + rnd() * .12, f = 440 * Math.pow(2, (notes[Math.floor(rnd() * notes.length)] - 69) / 12); [[1, .16], [2.76, .05]].forEach(([r, v]) => { const o = c.createOscillator(); o.frequency.value = f * r; const g = c.createGain(); env(c, g, t, v, .002, 1.7); o.connect(g); g.connect(d); o.start(t); o.stop(t + 1.8); }); } } };
    case 'stab': return { dur: 1, fn: (c, d) => { const lp = filt(c, 'lowpass', 5000, 1.2), g = c.createGain(); lp.frequency.setValueAtTime(5000, 0); lp.frequency.exponentialRampToValueAtTime(600, .35); env(c, g, 0, .32, .003, .6); lp.connect(g); g.connect(d); [60, 64, 67, 72].forEach(m => [-8, 8].forEach(det => { const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = 440 * Math.pow(2, (m - 69) / 12); o.detune.value = det; o.connect(lp); o.start(0); o.stop(1); })); } };
    case 'pluck': return { dur: 1.4, fn: (c, d) => { const lp = filt(c, 'lowpass', 6000, 2), g = c.createGain(); lp.frequency.setValueAtTime(6000, 0); lp.frequency.exponentialRampToValueAtTime(250, .5); env(c, g, 0, .5, .002, 1.1); lp.connect(g); g.connect(d); [-5, 5].forEach(det => { const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = 220; o.detune.value = det; o.connect(lp); o.start(0); o.stop(1.4); }); } };
    case 'bass': return { dur: 1.6, fn: (c, d) => { const lp = filt(c, 'lowpass', 700), g = c.createGain(); env(c, g, 0, .8, .005, 1.3); lp.connect(g); g.connect(d); [['sine', .6], ['square', .15]].forEach(([t, v]) => { const o = c.createOscillator(); o.type = t; o.frequency.value = 55; const og = c.createGain(); og.gain.value = v; o.connect(og); og.connect(lp); o.start(0); o.stop(1.6); }); } };
    case 'vox': return { dur: 1.9, fn: (c, d) => { const g = c.createGain(); g.gain.setValueAtTime(0, 0); g.gain.linearRampToValueAtTime(.5, .1); g.gain.setValueAtTime(.5, 1.3); g.gain.linearRampToValueAtTime(0, 1.8); g.connect(d); const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = 261.6; const vib = c.createOscillator(); vib.frequency.value = 5; const vg = c.createGain(); vg.gain.value = 6; vib.connect(vg); vg.connect(o.detune); vib.start(0); vib.stop(1.9); [[800, 6, 1], [1150, 8, .6], [2900, 10, .25]].forEach(([f, q, v]) => { const bp = filt(c, 'bandpass', f, q), bg = c.createGain(); bg.gain.value = v * 2.2; o.connect(bp); bp.connect(bg); bg.connect(g); }); o.start(0); o.stop(1.9); } };
    case 'dembow': return { dur: beat * 8, loop: true, fn: (c, d) => { for (let i = 0; i < 32; i++) { const t = i * beat / 4, s16 = i % 16; if (s16 % 4 === 0) HIT.kick(c, d, t); if ([3, 6, 11, 14].includes(s16)) HIT.snare(c, d, t); if (s16 % 2 === 0) HIT.hat(c, d, t); } } };
    case 'house': return { dur: beat * 8, loop: true, fn: (c, d) => { for (let i = 0; i < 32; i++) { const t = i * beat / 4, s16 = i % 16; if (s16 % 4 === 0) HIT.kick(c, d, t); if (s16 === 4 || s16 === 12) HIT.clap(c, d, t); if (s16 % 4 === 2) HIT.ohat(c, d, t, .18); else if (s16 % 2) HIT.shk(c, d, t, .1); } } };
    case 'bachata': return { dur: beat * 8, loop: true, fn: (c, d) => { for (let i = 0; i < 32; i++) { const t = i * beat / 4, s16 = i % 16; if (s16 % 2 === 0) HIT.scrape(c, d, t, s16 % 4 === 0 ? .1 : .05, s16 % 4 === 0 ? .3 : .2); if ([0, 2, 4, 8, 10, 12].includes(s16)) HIT.conga(c, d, t, 520); if (s16 === 6 || s16 === 14) HIT.conga(c, d, t, 360); } } };
    case 'hats': return { dur: beat * 8, loop: true, fn: (c, d) => { for (let i = 0; i < 32; i++) { const t = i * beat / 4; HIT.hat(c, d, t); if (i % 16 === 14 || i % 16 === 15) HIT.hat(c, d, t + beat / 8); } } };
    default: return null;
  }
}
async function builtinBuffer(id) {
  const spec0 = renderSpec(id, cfg.bpm); if (!spec0) return null;
  const key = id + (spec0.loop ? '@' + cfg.bpm : '');
  if (bufCache.has(key)) return bufCache.get(key);
  const sr = 44100;
  const OAC = window.OfflineAudioContext || window.webkitOfflineAudioContext;
  const oc = new OAC(2, Math.ceil(sr * spec0.dur), sr);
  const out = oc.createGain(); out.connect(oc.destination);
  spec0.fn(oc, out);
  const buf = await oc.startRendering();
  if (spec0.reverse) for (let ch = 0; ch < buf.numberOfChannels; ch++) buf.getChannelData(ch).reverse();
  bufCache.set(key, buf);
  return buf;
}
async function cellBuffer(cell) {
  if (cell.custom) {
    const key = 'pad:cell:' + cell.id;
    if (bufCache.has(key)) return bufCache.get(key);
    const b = await blobs.get(key).catch(() => null);
    if (!b) return null;
    const buf = await decodeBlob(b); bufCache.set(key, buf); return buf;
  }
  return cell.sound ? builtinBuffer(cell.sound) : null;
}
const fxOf = cell => Object.assign({}, CELL_FX, cell.fx || {});
function reversed(buf, key) {
  const k = key + ':rev'; if (bufCache.has(k)) return bufCache.get(k);
  const c = engine.ctx, r = c.createBuffer(buf.numberOfChannels, buf.length, buf.sampleRate);
  for (let ch = 0; ch < buf.numberOfChannels; ch++) { const d = r.getChannelData(ch); d.set(buf.getChannelData(ch)); d.reverse(); }
  bufCache.set(k, r); return r;
}
const delaySecs = fx => Math.min(2.9, (DELAY_DIVS[fx.dlyDiv] || .5) * 60 / cfg.bpm);
const playing = new Map(); // cellId → {src, env, nodes, start, dur, loop, release}
function cleanup(rec, after) { setTimeout(() => rec.nodes.forEach(n => { try { n.disconnect(); } catch (e) { /* ok */ } }), Math.max(0, after) * 1000); }
function stopCell(id, fade) {
  const p = playing.get(id); if (!p) return;
  const f = fade != null ? fade : p.release;
  const t = G.c.currentTime; p.env.gain.cancelScheduledValues(t); p.env.gain.setValueAtTime(p.env.gain.value, t); p.env.gain.linearRampToValueAtTime(0, t + f);
  try { p.src.stop(t + f + .02); } catch (e) { /* ok */ }
  playing.delete(id); cleanup(p, f + p.tail + .3); emit();
}
async function trigger(cell, phase = 'down') {
  const g0 = graph();
  if (g0.c.state !== 'running') g0.c.resume().catch(() => {});
  const fx = fxOf(cell);
  if (cell.mode === 'hold' && phase === 'up') { stopCell(cell.id, Math.max(.03, fx.release)); return; }
  if (phase === 'up') return;
  if (cell.mode === 'loop' && playing.has(cell.id)) { stopCell(cell.id, Math.max(.06, fx.release)); return; }
  let buf = await cellBuffer(cell); if (!buf) return false;
  if (fx.reverse) buf = reversed(buf, cell.custom ? 'pad:cell:' + cell.id : cell.sound + '@' + cfg.bpm);
  const c = g0.c;
  if (playing.has(cell.id) && (cell.mode !== 'oneshot' || buf.duration > 1.5)) stopCell(cell.id, .02);
  const src = c.createBufferSource(); src.buffer = buf; src.playbackRate.value = Math.pow(2, (cell.pitch || 0) / 12) * (fx.speed || 1);
  // cadena: fuente → pasa-altos → graves → medios → agudos → pasa-bajos → envolvente → volumen → (seco · reverb · delay)
  const bq = (type, f, gain = 0, q = .707) => { const n = c.createBiquadFilter(); n.type = type; n.frequency.value = f; n.gain.value = gain; n.Q.value = q; return n; };
  const hpf = bq('highpass', fx.hpf), low = bq('lowshelf', 180, fx.low), mid = bq('peaking', 1000, fx.mid, .9), high = bq('highshelf', 5000, fx.high), lpf = bq('lowpass', fx.lpf);
  const envG = c.createGain(), vol = c.createGain(); vol.gain.value = cell.vol;
  src.connect(hpf); hpf.connect(low); low.connect(mid); mid.connect(high); high.connect(lpf); lpf.connect(envG); envG.connect(vol); vol.connect(G.sampleBus);
  const revS = c.createGain(); revS.gain.value = fx.rev; vol.connect(revS); revS.connect(G.rev[fx.revType] || G.rev.room);
  const nodes = [src, hpf, low, mid, high, lpf, envG, vol, revS];
  let dly = null, tail = REVERBS[fx.revType] ? REVERBS[fx.revType].secs * (fx.rev > 0 ? 1 : 0) : 0;
  if (fx.dly > 0) {
    const d = c.createDelay(3); d.delayTime.value = delaySecs(fx);
    const fb = c.createGain(); fb.gain.value = Math.min(.9, fx.dlyFb);
    const send = c.createGain(); send.gain.value = fx.dly;
    const tone = bq('lowpass', 5200);
    vol.connect(send); send.connect(d); d.connect(tone); tone.connect(fb); fb.connect(d); tone.connect(G.sampleBus);
    nodes.push(d, fb, send, tone); dly = { d, fb, send };
    tail = Math.max(tail, Math.min(20, d.delayTime.value * Math.log(.001) / Math.log(Math.max(.05, fb.gain.value))));
  }
  let when = c.currentTime + .005;
  if (cell.mode === 'loop') {
    src.loop = true;
    if (cfg.quantize) { const firstLoop = [...playing.values()].find(p => p.loop); if (firstLoop) { const L = firstLoop.dur; const el = (c.currentTime - firstLoop.start) % L; when = c.currentTime + (L - el) % L; } }
  }
  // envolvente: entrada, largo (0 = completo) y salida
  if (fx.attack > .001) { envG.gain.setValueAtTime(0, when); envG.gain.linearRampToValueAtTime(1, when + fx.attack); } else envG.gain.setValueAtTime(1, when);
  const natural = buf.duration / src.playbackRate.value;
  let endAt = null;
  if (fx.length > 0) { const s0 = when + Math.max(fx.length, fx.attack); envG.gain.setValueAtTime(1, s0); envG.gain.linearRampToValueAtTime(0, s0 + fx.release); endAt = s0 + fx.release; }
  src.start(when);
  if (endAt) src.stop(endAt + .02);
  const rec = { src, env: envG, vol, eq: { hpf, low, mid, high, lpf }, revS, dly, nodes, start: when, dur: natural, loop: cell.mode === 'loop', release: Math.max(.02, fx.release), tail };
  playing.set(cell.id, rec);
  src.onended = () => { if (playing.get(cell.id) === rec) { playing.delete(cell.id); emit(); } cleanup(rec, tail + .3); };
  emit();
  return true;
}
// Cambios en vivo sobre lo que está sonando (sirve para ajustar un bucle mientras suena)
function liveFx(cell) {
  const p = playing.get(cell.id); if (!p) return;
  const fx = fxOf(cell), t = G.c.currentTime, set = (prm, v) => prm.setTargetAtTime(v, t, .03);
  set(p.vol.gain, cell.vol); set(p.eq.hpf.frequency, fx.hpf); set(p.eq.lpf.frequency, fx.lpf);
  set(p.eq.low.gain, fx.low); set(p.eq.mid.gain, fx.mid); set(p.eq.high.gain, fx.high); set(p.revS.gain, fx.rev);
  if (p.dly) { set(p.dly.send.gain, fx.dly); set(p.dly.fb.gain, Math.min(.9, fx.dlyFb)); set(p.dly.d.delayTime, delaySecs(fx)); }
  set(p.src.playbackRate, Math.pow(2, (cell.pitch || 0) / 12) * (fx.speed || 1));
}

/* ---------- Clic propio (para la salida dividida) ---------- */
let clickTr = null;
function startClick() { stopClick(); graph(); clickTr = new Transport({ bpm: cfg.bpm, spb: 1, onStep: (i, t) => click({ when: t, accent: i % 4 === 0, vol: 1, dest: G.clickBus }) }); clickTr.start(); }
function stopClick() { if (clickTr) clickTr.stop(); clickTr = null; }

/* ---------- Grabación ---------- */
const pickMime = () => { const opts = ['audio/mp4', 'audio/webm;codecs=opus', 'audio/webm', 'audio/ogg']; return (window.MediaRecorder && opts.find(m => MediaRecorder.isTypeSupported && MediaRecorder.isTypeSupported(m))) || ''; };
export function extFor(mime) { return /mp4|m4a|aac/.test(mime) ? 'm4a' : /ogg/.test(mime) ? 'ogg' : 'webm'; }
let perfRec = null;
function recordPerformance() {
  const g0 = graph(); if (!g0.recDest || !window.MediaRecorder) throw new Error('Este navegador no permite grabar el audio de la app');
  const mime = pickMime(); const chunks = [];
  const r = new MediaRecorder(g0.recDest.stream, mime ? { mimeType: mime } : undefined);
  r.ondataavailable = e => { if (e.data && e.data.size) chunks.push(e.data); };
  const done = new Promise(res => { r.onstop = () => res(new Blob(chunks, { type: r.mimeType || mime || 'audio/webm' })); });
  r.start(250); perfRec = { r, done, t0: performance.now() }; emit();
  return perfRec;
}
async function stopPerformance() { if (!perfRec) return null; const p = perfRec; perfRec = null; p.r.stop(); const b = await p.done; emit(); return b; }
/** Graba desde la entrada (micrófono, interfaz o consola conectada). Devuelve un control con stop() → Blob. */
async function recordInput({ maxSec = 60, onLevel } = {}) {
  if (!window.MediaRecorder) throw new Error('Este navegador no permite grabar');
  const m = await mic.open();
  const mime = pickMime(); const chunks = [];
  const r = new MediaRecorder(m.stream, mime ? { mimeType: mime } : undefined);
  r.ondataavailable = e => { if (e.data && e.data.size) chunks.push(e.data); };
  const an = m.ctx.createAnalyser(); an.fftSize = 1024; m.source.connect(an); const buf = new Float32Array(an.fftSize);
  let raf = 0; const loop = () => { an.getFloatTimeDomainData(buf); let pk = 0; for (const v of buf) pk = Math.max(pk, Math.abs(v)); onLevel && onLevel(pk); raf = requestAnimationFrame(loop); }; loop();
  const done = new Promise(res => { r.onstop = () => { cancelAnimationFrame(raf); try { m.source.disconnect(an); } catch (e) { /* ok */ } mic.close(); res(new Blob(chunks, { type: r.mimeType || mime || 'audio/webm' })); }; });
  r.start(250);
  const timer = setTimeout(() => { if (r.state === 'recording') r.stop(); }, maxSec * 1000);
  return { stop() { clearTimeout(timer); if (r.state === 'recording') r.stop(); return done; }, done, t0: performance.now() };
}

/* ---------- Estado y API ---------- */
function emit() {
  bus.emit('pad', { active: ambientKey != null || [...playing.values()].some(p => p.loop), key: ambientKey, keyName: ambientKey != null ? noteName(ambientKey, { flats: [3, 8, 10].includes(ambientKey) }) : '', label: ambientKey != null ? PRESETS[cfg.preset].name : (playing.size ? 'Muestras' : ''), playing: new Set(playing.keys()), recording: !!perfRec });
}
export const pad = {
  cfg, save,
  get key() { return ambientKey; },
  get playing() { return playing; },
  get recording() { return perfRec; },
  get hasCustomAmbient() { return !!customAmbient; },
  /** Disparo del colchón. Modos: «latch» (sostenido hasta volver a tocar), «press» (mientras mantienes) y «timed» (por tiempo). */
  async playKey(k) {
    graph();
    if (cfg.preset === 'custom' && !customAmbient) await loadCustomAmbient();
    if (cfg.ambMode !== 'press' && ambientKey === k) { this.stopAmbient(); return; }
    const old = voice;
    voice = makeVoice(k); voice.fadeIn(cfg.attack);
    if (old) old.fadeOut(cfg.release);
    ambientKey = k;
    clearTimeout(ambTimer);
    if (cfg.ambMode === 'timed') { const v = voice; ambTimer = setTimeout(() => { if (voice === v) this.stopAmbient(); }, cfg.ambTime * 1000); }
    emit();
  },
  releaseKey(k) { if (cfg.ambMode === 'press' && ambientKey === k) this.stopAmbient(); },
  stopAmbient(fast) { clearTimeout(ambTimer); if (voice) voice.fadeOut(fast ? .15 : cfg.release); voice = null; ambientKey = null; emit(); },
  refreshVoice() { if (ambientKey != null) { const k = ambientKey; const old = voice; voice = makeVoice(k); voice.fadeIn(Math.min(1.5, cfg.attack)); if (old) old.fadeOut(Math.min(1.5, cfg.release)); } },
  set(p) {
    const needVoice = ['preset', 'voicing', 'octave', 'motion'].some(k => k in p && p[k] !== cfg[k]);
    const needLoops = 'bpm' in p && p.bpm !== cfg.bpm;
    Object.assign(cfg, p); save();
    applyMix();
    if ('bright' in p && voice) voice.filt.frequency.setTargetAtTime(cfg.preset === 'shimmer' ? 2500 + cfg.bright * 9000 : cutoff(), G.c.currentTime, .1);
    if ('output' in p) applyRouting();
    if ('bpm' in p && clickTr) clickTr.setBpm(cfg.bpm);
    if ('clickOn' in p) cfg.clickOn ? startClick() : stopClick();
    if (needLoops) [...playing.keys()].forEach(id => stopCell(id));
    if (needVoice) this.refreshVoice();
    emit();
  },
  trigger, stopCell,
  stopAll() { this.stopAmbient(true); [...playing.keys()].forEach(id => stopCell(id, .05)); stopClick(); if (cfg.clickOn) { cfg.clickOn = false; save(); } emit(); },
  bankCells(bank = cfg.bank) {
    const n = cfg.cols * cfg.rows, arr = cfg.banks[bank] || (cfg.banks[bank] = []);
    while (arr.length < n) arr.push(mkCell(arr.length, null));
    return arr.slice(0, n);
  },
  updateCell(cell, p) { Object.assign(cell, p); save(); liveFx(cell); emit(); },
  fx: fxOf,
  setFx(cell, p) { cell.fx = Object.assign({}, cell.fx || {}, p); save(); liveFx(cell); },
  resetFx(cell) { delete cell.fx; cell.vol = .9; cell.pitch = 0; save(); liveFx(cell); },
  async setCellAudio(cell, blob, name) { await blobs.put('pad:cell:' + cell.id, blob); bufCache.delete('pad:cell:' + cell.id); Object.assign(cell, { custom: true, sound: null, name: cell.name || name || 'Mi audio' }); save(); emit(); },
  async clearCell(cell) { stopCell(cell.id); await blobs.del('pad:cell:' + cell.id).catch(() => {}); bufCache.delete('pad:cell:' + cell.id); Object.assign(cell, { custom: false, sound: null, name: '' }); save(); emit(); },
  setBuiltin(cell, id) { stopCell(cell.id); Object.assign(cell, { custom: false, sound: id, name: BUILTIN[id].name, color: BUILTIN[id].color, mode: BUILTIN[id].mode }); save(); emit(); },
  async setAmbientAudio(blob) { await blobs.put('pad:ambient', blob); await loadCustomAmbient(); if (cfg.preset === 'custom') this.refreshVoice(); emit(); },
  async loadAmbient() { return loadCustomAmbient(); },
  resetBank(bank) { (cfg.banks[bank] || []).forEach(c => blobs.del('pad:cell:' + c.id).catch(() => {})); cfg.banks[bank] = bank === 0 ? defaultBanks()[0] : []; save(); emit(); },
  recordPerformance, stopPerformance, recordInput, emit,
};
bus.on('app:hidden', () => pad.stopAll());
