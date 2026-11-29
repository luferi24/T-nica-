// Reproductor multipista (estilo Moises): pistas sincronizadas, mezcla, velocidad, tono, bucle y metrónomo inteligente.
import { engine, unlock, click } from './audio.js';
import { bus, blobs, songsDB, settings } from './store.js';
import { cover } from './covers.js';
import { h } from './ui.js';

export const STEM_INFO = {
  vocals: { name: 'Voz', icon: 'voice' },
  drums: { name: 'Batería', icon: 'drums' },
  bass: { name: 'Bajo', icon: 'bass' },
  guitar: { name: 'Guitarra', icon: 'guitar' },
  piano: { name: 'Teclado', icon: 'keys' },
  other: { name: 'Otros', icon: 'layers' },
  original: { name: 'Original', icon: 'songs' },
  center: { name: 'Centro (voz)', icon: 'voice' },
  lows: { name: 'Graves', icon: 'bass' },
  highs: { name: 'Brillo', icon: 'sparkles' },
  sides: { name: 'Lados (ambiente)', icon: 'headphones' },
};
const STEM_ORDER = ['vocals', 'drums', 'bass', 'guitar', 'piano', 'other'];

let workletReady = null;
async function ensureWorklet(ctx) {
  if (!workletReady) workletReady = (ctx.audioWorklet ? ctx.audioWorklet.addModule('js/worklets/pitch-shift.js').then(() => true) : Promise.resolve(false)).catch(e => { console.warn('Sin worklet', e); return false; });
  return workletReady;
}

const st = {
  song: null, mode: 'original', tracks: [], playing: false, rate: 1, transpose: 0, loop: { a: null, b: null, on: false }, repeat: false,
  metro: { on: false, vol: .7, pan: 0, sub: 1 }, countIn: 0, ready: false, error: null,
};
let nodes = null, raf = 0, metroUpTo = 0, urls = [], countTimer = null;
const listeners = new Set();
function emit() {
  listeners.forEach(fn => fn(st));
  bus.emit('player', { song: st.song, playing: st.playing, coverEl: st.song ? () => songThumb(st.song) : null });
}
export function songThumb(song) {
  if (song.thumb) return h('div.cover', { style: `background:#222 url("${song.thumb}") center/cover` });
  return cover({ kind: 'song', seed: song.id, title: '', variant: 'glyph', glyph: song.source && song.source.type === 'link' ? 'link' : 'note', badge: false });
}

function master() { return st.tracks[0] && st.tracks[0].el; }

async function buildGraph() {
  const ctx = unlock();
  const hasW = await ensureWorklet(ctx);
  const sum = ctx.createGain();
  const out = ctx.createGain(); out.gain.value = 1;
  let pitch = null;
  if (hasW) { try { pitch = new AudioWorkletNode(ctx, 'tonica-pitch', { numberOfInputs: 1, numberOfOutputs: 1, outputChannelCount: [2] }); } catch (e) { pitch = null; } }
  if (pitch) { sum.connect(pitch); pitch.connect(out); } else sum.connect(out);
  out.connect(ctx.destination);
  const mBus = ctx.createGain(); mBus.gain.value = st.metro.vol;
  const mPan = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
  if (mPan) { mBus.connect(mPan); mPan.connect(ctx.destination); } else mBus.connect(ctx.destination);
  nodes = { ctx, sum, out, pitch, mBus, mPan };
}
function makeEl(url) {
  const el = new Audio();
  el.preload = 'auto'; el.src = url; el.playsInline = true;
  el.preservesPitch = true; el.mozPreservesPitch = true; el.webkitPreservesPitch = true;
  el.setAttribute('playsinline', '');
  return el;
}
function addTrack(id, el, srcNode) {
  const { ctx, sum } = nodes;
  const g = ctx.createGain();
  const p = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
  srcNode.connect(g);
  if (p) { g.connect(p); p.connect(sum); } else g.connect(sum);
  const s = (st.song.settings || {});
  const tr = { id, name: STEM_INFO[id] ? STEM_INFO[id].name : id, icon: STEM_INFO[id] ? STEM_INFO[id].icon : 'note', el, gain: g, panner: p, vol: s.volumes && s.volumes[id] != null ? s.volumes[id] : 1, pan: s.pans && s.pans[id] || 0, mute: !!(s.mutes && s.mutes[id]), solo: false };
  st.tracks.push(tr);
  return tr;
}

export const player = {
  get state() { return st; },
  get song() { return st.song; },
  get playing() { return st.playing; },
  on(fn) { listeners.add(fn); return () => listeners.delete(fn); },
  get time() { const m = master(); return m ? m.currentTime : 0; },
  get duration() { const m = master(); return (m && isFinite(m.duration) ? m.duration : 0) || (st.song && st.song.duration) || 0; },

  async load(song, { autoplay = false } = {}) {
    if (st.song && st.song.id === song.id && st.ready) { st.song = song; emit(); return; }
    this.unload();
    st.song = song; st.ready = false; st.error = null;
    const s = song.settings || {};
    st.rate = s.rate || 1; st.transpose = s.transpose || 0; st.loop = { a: null, b: null, on: false };
    emit();
    if (!song.source || song.source.type !== 'file') { st.mode = 'link'; st.ready = true; emit(); return; }
    await buildGraph();
    const stemsDone = song.stems && song.stems.status === 'done' && song.stems.names && song.stems.names.length;
    if (stemsDone) {
      st.mode = 'stems';
      for (const name of STEM_ORDER.filter(n => song.stems.names.includes(n)).concat(song.stems.names.filter(n => !STEM_ORDER.includes(n)))) {
        const b = await blobs.get(song.id + ':stem:' + name);
        if (!b) continue;
        const url = URL.createObjectURL(b); urls.push(url);
        const el = makeEl(url);
        addTrack(name, el, nodes.ctx.createMediaElementSource(el));
      }
      if (!st.tracks.length) st.mode = 'original';
    }
    if (!st.tracks.length) {
      const b = await blobs.get(song.id + ':original');
      if (!b) { st.error = 'No se encontró el audio de esta canción en el dispositivo.'; st.ready = true; emit(); return; }
      const url = URL.createObjectURL(b); urls.push(url);
      const el = makeEl(url);
      const src = nodes.ctx.createMediaElementSource(el);
      if (s.approx) this._buildApprox(el, src);
      else { st.mode = 'original'; addTrack('original', el, src); }
    }
    const m = master();
    m.addEventListener('ended', () => {
      if (st.repeat) { this.seek(st.loop.on && st.loop.a != null ? st.loop.a : 0); this.play(); }
      else { st.playing = false; this.pauseAll(); emit(); }
    });
    m.addEventListener('loadedmetadata', () => emit());
    this.applyMix(); this.setRate(st.rate, true); this.setTranspose(st.transpose, true);
    st.ready = true; emit();
    if (autoplay) this.play();
  },
  _buildApprox(el, src) {
    const { ctx } = nodes;
    st.mode = 'approx';
    const split = ctx.createChannelSplitter(2);
    src.connect(split);
    const mid = ctx.createGain(), side = ctx.createGain();
    const lM = ctx.createGain(); lM.gain.value = .5; const rM = ctx.createGain(); rM.gain.value = .5;
    const lS = ctx.createGain(); lS.gain.value = .5; const rS = ctx.createGain(); rS.gain.value = -.5;
    split.connect(lM, 0); split.connect(rM, 1); lM.connect(mid); rM.connect(mid);
    split.connect(lS, 0); split.connect(rS, 1); lS.connect(side); rS.connect(side);
    const filt = (type, f, q = .707) => { const b = ctx.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; return b; };
    const center = filt('highpass', 160); const c2 = filt('lowpass', 6500); mid.connect(center); center.connect(c2);
    const lows = filt('lowpass', 160); mid.connect(lows);
    const highs = filt('highpass', 6500); mid.connect(highs);
    // lados en estéreo: L = s, R = -s
    const merger = ctx.createChannelMerger(2); const inv = ctx.createGain(); inv.gain.value = -1;
    side.connect(merger, 0, 0); side.connect(inv); inv.connect(merger, 0, 1);
    addTrack('center', el, c2); addTrack('lows', el, lows); addTrack('highs', el, highs); addTrack('sides', el, merger);
    st.tracks.forEach((t, i) => { if (i > 0) t.shared = true; });
  },
  unload() {
    this.pauseAll(); cancelAnimationFrame(raf); clearTimeout(countTimer);
    st.tracks.forEach(t => { if (!t.shared) { try { t.el.pause(); t.el.removeAttribute('src'); t.el.load(); } catch (e) { /* ok */ } } });
    st.tracks = []; urls.forEach(u => URL.revokeObjectURL(u)); urls = [];
    if (nodes) { try { nodes.out.disconnect(); nodes.mBus.disconnect(); } catch (e) { /* ok */ } }
    nodes = null; st.playing = false; st.song = null; st.ready = false;
    emit();
  },
  elements() { const set = new Set(); st.tracks.forEach(t => set.add(t.el)); return [...set]; },
  pauseAll() { this.elements().forEach(e => { try { e.pause(); } catch (x) { /* ok */ } }); },
  async play() {
    if (!st.ready || !st.tracks.length) return;
    unlock();
    if (nodes && nodes.ctx.state === 'suspended') await nodes.ctx.resume();
    const els = this.elements();
    const t = this.time;
    els.forEach(e => { if (Math.abs(e.currentTime - t) > .02) e.currentTime = t; });
    const bars = st.countIn || 0;
    const bpm = st.song.analysis && st.song.analysis.bpm;
    st.playing = true; emit();
    const go = () => { Promise.all(els.map(e => e.play().catch(err => { console.warn(err); return null; }))).then(() => { metroUpTo = this.time; this._loop(); }); };
    if (bars && bpm) {
      const per = 60 / (bpm * st.rate), c = nodes.ctx, t0 = c.currentTime + .08;
      for (let i = 0; i < bars * 4; i++) click({ when: t0 + i * per, accent: i % 4 === 0, vol: .9 });
      countTimer = setTimeout(go, (bars * 4 * per + .08) * 1000);
    } else go();
  },
  pause() { clearTimeout(countTimer); st.playing = false; this.pauseAll(); cancelAnimationFrame(raf); this.persist(); emit(); },
  toggle() { st.playing ? this.pause() : this.play(); },
  seek(t) {
    t = Math.max(0, Math.min(this.duration || 0, t));
    this.elements().forEach(e => { try { e.currentTime = t; } catch (x) { /* ok */ } });
    metroUpTo = t; emit();
  },
  seekBy(d) { this.seek(this.time + d); },
  _loop() {
    cancelAnimationFrame(raf);
    let lastSync = 0;
    const tick = () => {
      if (!st.playing) return;
      raf = requestAnimationFrame(tick);
      const m = master(); if (!m) return;
      const t = m.currentTime;
      if (st.loop.on && st.loop.a != null && st.loop.b != null && t >= st.loop.b) { this.seek(st.loop.a); return; }
      const now = performance.now();
      if (now - lastSync > 300) {
        lastSync = now;
        for (const e of this.elements()) {
          if (e === m) continue;
          const d = e.currentTime - t;
          if (Math.abs(d) > .08) e.currentTime = t + .01;
          else e.playbackRate = st.rate * (1 - Math.max(-.03, Math.min(.03, d * 1.5)));
        }
      }
      this._metro(t);
      listeners.forEach(fn => fn(st, 'time'));
    };
    tick();
  },
  _metro(t) {
    const a = st.song && st.song.analysis;
    if (!st.metro.on || !a || !a.beats || !nodes) return;
    const ahead = .2 * st.rate, c = nodes.ctx;
    const list = [];
    const beats = a.beats;
    for (let i = 0; i < beats.length; i++) {
      const bt = beats[i];
      if (st.metro.sub === .5 && i % 2) continue;
      list.push([bt, i % 4 === 0]);
      if (st.metro.sub === 2 && i + 1 < beats.length) list.push([(bt + beats[i + 1]) / 2, false, true]);
    }
    for (const [bt, acc, sub] of list) {
      if (bt > metroUpTo && bt <= t + ahead) {
        const when = c.currentTime + Math.max(0, (bt - t) / st.rate);
        click({ when, accent: acc, level: sub ? .5 : 1, vol: .9, dest: nodes.mBus });
      }
    }
    metroUpTo = Math.max(metroUpTo, t + ahead);
  },
  setMetro(p) {
    Object.assign(st.metro, p);
    if (nodes) { nodes.mBus.gain.value = st.metro.vol; if (nodes.mPan) nodes.mPan.pan.value = st.metro.pan; }
    metroUpTo = this.time; emit();
  },
  setRate(r, silent) {
    st.rate = Math.max(.5, Math.min(1.5, r));
    this.elements().forEach(e => { e.playbackRate = st.rate; });
    if (!silent) { this.persist(); emit(); }
  },
  setTranspose(semis, silent) {
    st.transpose = Math.max(-12, Math.min(12, Math.round(semis)));
    if (nodes && nodes.pitch) nodes.pitch.parameters.get('pitch').value = Math.pow(2, st.transpose / 12);
    else if (st.transpose && st.mode !== 'link' && !silent) bus.emit('toast', 'Este navegador no permite cambiar el tono del audio; los acordes sí se transportan.');
    if (!silent) { this.persist(); emit(); }
  },
  get canTranspose() { return !!(nodes && nodes.pitch); },
  applyMix() {
    const anySolo = st.tracks.some(t => t.solo);
    st.tracks.forEach(t => {
      const on = anySolo ? t.solo : !t.mute;
      t.gain.gain.setTargetAtTime(on ? t.vol : 0, nodes.ctx.currentTime, .02);
      if (t.panner) t.panner.pan.value = t.pan;
    });
  },
  setTrack(id, p) {
    const t = st.tracks.find(x => x.id === id); if (!t) return;
    Object.assign(t, p); this.applyMix(); this.persist(); emit();
  },
  setLoop(a, b) { st.loop = { a, b, on: a != null && b != null }; emit(); },
  setRepeat(v) { st.repeat = v; emit(); },
  setCountIn(n) { st.countIn = n; settings.set('countIn', n); emit(); },
  tapNode() { return nodes ? nodes.out : null; },
  async persist() {
    if (!st.song) return;
    const s = st.song.settings || (st.song.settings = {});
    s.rate = st.rate; s.transpose = st.transpose;
    s.volumes = {}; s.mutes = {}; s.pans = {};
    st.tracks.forEach(t => { s.volumes[t.id] = t.vol; s.mutes[t.id] = t.mute; s.pans[t.id] = t.pan; });
    clearTimeout(this._pt); this._pt = setTimeout(() => songsDB.put(st.song).catch(() => {}), 400);
  },
  async reload() { const s = st.song; if (!s) return; const t = this.time, was = st.playing; st.song = null; st.ready = false; const fresh = await songsDB.get(s.id); await this.load(fresh || s); this.seek(t); if (was) this.play(); },
};
st.countIn = settings.get('countIn') || 0;

/* ---------- Exportar la mezcla actual como WAV ---------- */
export async function exportMix(onProgress) {
  const song = st.song; if (!song) throw new Error('No hay canción');
  const c = engine.ctx;
  const parts = [];
  if (st.mode === 'stems') {
    const anySolo = st.tracks.some(t => t.solo);
    for (const t of st.tracks) {
      const on = anySolo ? t.solo : !t.mute; if (!on || t.vol <= 0) continue;
      const b = await blobs.get(song.id + ':stem:' + t.id); if (!b) continue;
      parts.push({ blob: b, vol: t.vol, pan: t.pan });
    }
  } else { const b = await blobs.get(song.id + ':original'); parts.push({ blob: b, vol: 1, pan: 0 }); }
  if (!parts.length) throw new Error('Todas las pistas están silenciadas');
  let L = null, R = null, sr = c.sampleRate;
  for (let i = 0; i < parts.length; i++) {
    onProgress && onProgress(i / parts.length * .7);
    const buf = await c.decodeAudioData(await parts[i].blob.arrayBuffer());
    if (!L) { L = new Float32Array(buf.length); R = new Float32Array(buf.length); sr = buf.sampleRate; }
    const l = buf.getChannelData(0), r = buf.numberOfChannels > 1 ? buf.getChannelData(1) : l;
    const gl = parts[i].vol * Math.min(1, 1 - parts[i].pan), gr = parts[i].vol * Math.min(1, 1 + parts[i].pan);
    const n = Math.min(L.length, buf.length);
    for (let k = 0; k < n; k++) { L[k] += l[k] * gl; R[k] += r[k] * gr; }
  }
  if (st.transpose) {
    onProgress && onProgress(.75);
    const off = new OfflineAudioContext(2, L.length, sr);
    try {
      await off.audioWorklet.addModule('js/worklets/pitch-shift.js');
      const b = off.createBuffer(2, L.length, sr); b.copyToChannel(L, 0); b.copyToChannel(R, 1);
      const s = off.createBufferSource(); s.buffer = b;
      const p = new AudioWorkletNode(off, 'tonica-pitch', { outputChannelCount: [2] }); p.parameters.get('pitch').value = Math.pow(2, st.transpose / 12);
      s.connect(p); p.connect(off.destination); s.start();
      const res = await off.startRendering(); L = res.getChannelData(0); R = res.getChannelData(1);
    } catch (e) { console.warn('Sin cambio de tono en la exportación', e); }
  }
  onProgress && onProgress(.95);
  return encodeWav(L, R, sr);
}
export function encodeWav(L, R, sr) {
  let peak = 0; for (let i = 0; i < L.length; i++) peak = Math.max(peak, Math.abs(L[i]), Math.abs(R[i]));
  const g = peak > .99 ? .99 / peak : 1;
  const n = L.length, buf = new ArrayBuffer(44 + n * 4), v = new DataView(buf);
  const w = (o, s) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
  w(0, 'RIFF'); v.setUint32(4, 36 + n * 4, true); w(8, 'WAVE'); w(12, 'fmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 2, true);
  v.setUint32(24, sr, true); v.setUint32(28, sr * 4, true); v.setUint16(32, 4, true); v.setUint16(34, 16, true); w(36, 'data'); v.setUint32(40, n * 4, true);
  let o = 44; for (let i = 0; i < n; i++) { v.setInt16(o, Math.max(-1, Math.min(1, L[i] * g)) * 32767, true); v.setInt16(o + 2, Math.max(-1, Math.min(1, R[i] * g)) * 32767, true); o += 4; }
  return new Blob([buf], { type: 'audio/wav' });
}
