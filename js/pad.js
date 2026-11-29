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
export const BUILTIN = {
  kick: { name: 'Bombo', color: '#FF3B30', mode: 'oneshot' },
  snare: { name: 'Caja', color: '#FF9500', mode: 'oneshot' },
  clap: { name: 'Palmas', color: '#FFCC00', mode: 'oneshot' },
  hat: { name: 'Hi-hat', color: '#34C759', mode: 'oneshot' },
  crash: { name: 'Platillo', color: '#00C7BE', mode: 'oneshot' },
  tom: { name: 'Tom', color: '#32ADE6', mode: 'oneshot' },
  snap: { name: 'Chasquido', color: '#5856D6', mode: 'oneshot' },
  bell: { name: 'Campana', color: '#AF52DE', mode: 'oneshot' },
  sub: { name: 'Sub 808', color: '#FF2D55', mode: 'oneshot' },
  impact: { name: 'Impacto', color: '#FF3B30', mode: 'oneshot' },
  riser: { name: 'Subida', color: '#FF9500', mode: 'oneshot' },
  reverse: { name: 'Platillo inverso', color: '#FFCC00', mode: 'oneshot' },
  swell: { name: 'Swell', color: '#34C759', mode: 'oneshot' },
  drumloop: { name: 'Loop batería', color: '#00C7BE', mode: 'loop' },
  perc: { name: 'Loop percusión', color: '#32ADE6', mode: 'loop' },
  shaker: { name: 'Maracas', color: '#5856D6', mode: 'loop' },
};
const ORDER = Object.keys(BUILTIN);
const mkCell = (i, sound) => ({ id: 'c' + Date.now().toString(36) + i + Math.random().toString(36).slice(2, 5), name: sound ? BUILTIN[sound].name : '', color: sound ? BUILTIN[sound].color : CELL_COLORS[i % CELL_COLORS.length], sound: sound || null, custom: false, mode: sound ? BUILTIN[sound].mode : 'oneshot', vol: .9, pitch: 0 });
function defaultBanks() { return [ORDER.map((s, i) => mkCell(i, s)), [], [], []]; }
const DEFAULT = { preset: 'warm', voicing: 'fifth', octave: 0, fade: 4, padVol: .8, bright: .5, motion: .4, reverb: .55, cols: 4, rows: 4, size: 'm', bank: 0, bpm: 90, output: 'stereo', clickOn: false, clickVol: .8, master: .9, quantize: false };
function loadCfg() {
  try { const c = JSON.parse(localStorage.getItem('tonica.pad') || 'null'); if (c && c.banks) return Object.assign({}, DEFAULT, c); } catch (e) { /* nada */ }
  return Object.assign({}, DEFAULT, { banks: defaultBanks() });
}
const cfg = loadCfg();
let saveT = 0;
function save() { clearTimeout(saveT); saveT = setTimeout(() => { try { localStorage.setItem('tonica.pad', JSON.stringify(cfg)); } catch (e) { /* lleno */ } }, 200); }

/* ---------- Grafo de audio ---------- */
let G = null;
function makeIR(c, secs) {
  const len = Math.floor(c.sampleRate * secs), ir = c.createBuffer(2, len, c.sampleRate);
  for (let ch = 0; ch < 2; ch++) { const d = ir.getChannelData(ch); for (let i = 0; i < len; i++) { const t = i / len; d[i] = (Math.random() * 2 - 1) * Math.pow(1 - t, 2.6) * (i < 400 ? i / 400 : 1); } }
  return ir;
}
function graph() {
  if (G) return G;
  const c = unlock();
  const padBus = c.createGain(); padBus.gain.value = cfg.padVol;
  const dry = c.createGain(), wet = c.createGain(), conv = c.createConvolver();
  conv.buffer = makeIR(c, 4.5);
  padBus.connect(dry); padBus.connect(conv); conv.connect(wet);
  const sampleBus = c.createGain();
  const mix = c.createGain(); dry.connect(mix); wet.connect(mix); sampleBus.connect(mix);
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
  G = { c, padBus, dry, wet, sampleBus, master, recDest, clickBus, splitter, merger };
  applyMix(); applyRouting();
  return G;
}
function applyMix() {
  if (!G) return;
  const t = G.c.currentTime;
  G.padBus.gain.setTargetAtTime(cfg.padVol, t, .05);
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
let voice = null, ambientKey = null;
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
const playing = new Map(); // cellId → {src, gain, start, dur, loop}
function stopCell(id, fade = .04) {
  const p = playing.get(id); if (!p) return;
  const t = G.c.currentTime; p.gain.gain.cancelScheduledValues(t); p.gain.gain.setValueAtTime(p.gain.gain.value, t); p.gain.gain.linearRampToValueAtTime(0, t + fade);
  try { p.src.stop(t + fade + .02); } catch (e) { /* ok */ }
  playing.delete(id); emit();
}
async function trigger(cell, phase = 'down') {
  const g0 = graph();
  if (g0.c.state !== 'running') g0.c.resume().catch(() => {});
  if (cell.mode === 'hold' && phase === 'up') { stopCell(cell.id, .12); return; }
  if (phase === 'up') return;
  if (cell.mode === 'loop' && playing.has(cell.id)) { stopCell(cell.id, .06); return; }
  const buf = await cellBuffer(cell); if (!buf) return false;
  const c = g0.c;
  if (playing.has(cell.id) && (cell.mode !== 'oneshot' || buf.duration > 1.5)) stopCell(cell.id, .02);
  const src = c.createBufferSource(); src.buffer = buf; src.playbackRate.value = Math.pow(2, (cell.pitch || 0) / 12);
  const gain = c.createGain(); gain.gain.value = cell.vol;
  src.connect(gain); gain.connect(G.sampleBus);
  let when = c.currentTime + .005;
  if (cell.mode === 'loop') {
    src.loop = true;
    if (cfg.quantize) { const firstLoop = [...playing.values()].find(p => p.loop); if (firstLoop) { const L = firstLoop.dur; const el = (c.currentTime - firstLoop.start) % L; when = c.currentTime + (L - el) % L; } }
  }
  src.start(when);
  const rec = { src, gain, start: when, dur: buf.duration / src.playbackRate.value, loop: cell.mode === 'loop' };
  playing.set(cell.id, rec);
  src.onended = () => { if (playing.get(cell.id) === rec) { playing.delete(cell.id); emit(); } };
  emit();
  return true;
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
  async playKey(k) {
    graph();
    if (cfg.preset === 'custom' && !customAmbient) await loadCustomAmbient();
    if (ambientKey === k) { this.stopAmbient(); return; }
    const old = voice;
    voice = makeVoice(k); voice.fadeIn(cfg.fade);
    if (old) old.fadeOut(cfg.fade);
    ambientKey = k; emit();
  },
  stopAmbient(fast) { if (voice) voice.fadeOut(fast ? .15 : cfg.fade); voice = null; ambientKey = null; emit(); },
  refreshVoice() { if (ambientKey != null) { const k = ambientKey; const old = voice; voice = makeVoice(k); voice.fadeIn(Math.min(1.5, cfg.fade)); if (old) old.fadeOut(Math.min(1.5, cfg.fade)); } },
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
  updateCell(cell, p) { Object.assign(cell, p); bufCache.delete('pad:cell:' + cell.id); save(); emit(); },
  async setCellAudio(cell, blob, name) { await blobs.put('pad:cell:' + cell.id, blob); bufCache.delete('pad:cell:' + cell.id); Object.assign(cell, { custom: true, sound: null, name: cell.name || name || 'Mi audio' }); save(); emit(); },
  async clearCell(cell) { stopCell(cell.id); await blobs.del('pad:cell:' + cell.id).catch(() => {}); bufCache.delete('pad:cell:' + cell.id); Object.assign(cell, { custom: false, sound: null, name: '' }); save(); emit(); },
  setBuiltin(cell, id) { stopCell(cell.id); Object.assign(cell, { custom: false, sound: id, name: BUILTIN[id].name, color: BUILTIN[id].color, mode: BUILTIN[id].mode }); save(); emit(); },
  async setAmbientAudio(blob) { await blobs.put('pad:ambient', blob); await loadCustomAmbient(); if (cfg.preset === 'custom') this.refreshVoice(); emit(); },
  async loadAmbient() { return loadCustomAmbient(); },
  resetBank(bank) { (cfg.banks[bank] || []).forEach(c => blobs.del('pad:cell:' + c.id).catch(() => {})); cfg.banks[bank] = bank === 0 ? defaultBanks()[0] : []; save(); emit(); },
  recordPerformance, stopPerformance, recordInput, emit,
};
bus.on('app:hidden', () => pad.stopAll());
