// Reconocer canciones que suenan alrededor.
// 1) escucha unos segundos, 2) comprueba que de verdad sea música (si hay mucho ruido, no responde),
// 3) analiza en el teléfono tono, tempo y acordes, 4) si hay clave de reconocimiento, busca el nombre de la canción.
import { mic, unlock } from './audio.js';
import { settings } from './store.js';

/** Graba el micrófono (o la entrada conectada) durante «seconds» segundos. */
export async function capture({ seconds = 10, onLevel, onProgress, cancelled } = {}) {
  unlock();
  const m = await mic.open();
  const ctx = m.ctx, sr = ctx.sampleRate;
  if (ctx.state !== 'running') await ctx.resume().catch(() => {});
  const sp = ctx.createScriptProcessor(4096, 1, 1);
  const mute = ctx.createGain(); mute.gain.value = 0;
  const chunks = []; let total = 0; const need = Math.round(seconds * sr);
  return new Promise((resolve, reject) => {
    let done = false;
    const finish = cancel => {
      if (done) return; done = true;
      try { m.source.disconnect(sp); } catch (e) { /* ok */ }
      try { sp.disconnect(); mute.disconnect(); } catch (e) { /* ok */ }
      sp.onaudioprocess = null; mic.close();
      if (cancel) { reject(new Error('cancelado')); return; }
      const out = new Float32Array(total); let o = 0; for (const c of chunks) { out.set(c, o); o += c.length; }
      resolve({ samples: out, sr });
    };
    sp.onaudioprocess = e => {
      const d = e.inputBuffer.getChannelData(0);
      chunks.push(new Float32Array(d)); total += d.length;
      let s = 0; for (let i = 0; i < d.length; i++) s += d[i] * d[i];
      onLevel && onLevel(Math.sqrt(s / d.length));
      onProgress && onProgress(Math.min(1, total / need));
      if (cancelled && cancelled()) finish(true); else if (total >= need) finish(false);
    };
    m.source.connect(sp); sp.connect(mute); mute.connect(ctx.destination);
    setTimeout(() => { if (!done && !total) finish(true); }, (seconds + 4) * 1000);
  });
}

/** Cambia la frecuencia de muestreo con la calidad del navegador. */
export async function resample(samples, sr, target = 22050) {
  if (sr === target) return samples;
  const OAC = window.OfflineAudioContext || window.webkitOfflineAudioContext;
  const oc = new OAC(1, Math.ceil(samples.length * target / sr), target);
  const buf = oc.createBuffer(1, samples.length, sr); buf.getChannelData(0).set(samples);
  const src = oc.createBufferSource(); src.buffer = buf; src.connect(oc.destination); src.start();
  return (await oc.startRendering()).getChannelData(0);
}

/* ---------- ¿Es música? (nivel, ruido y contenido tonal) ---------- */
function fft(re, im) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) { let bit = n >> 1; for (; j & bit; bit >>= 1) j ^= bit; j ^= bit; if (i < j) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]]; } }
  for (let len = 2; len <= n; len <<= 1) {
    const ang = -2 * Math.PI / len, wr = Math.cos(ang), wi = Math.sin(ang);
    for (let i = 0; i < n; i += len) { let cr = 1, ci = 0; for (let j = 0; j < len / 2; j++) { const a = i + j, b = a + len / 2, xr = re[b] * cr - im[b] * ci, xi = re[b] * ci + im[b] * cr; re[b] = re[a] - xr; im[b] = im[a] - xi; re[a] += xr; im[a] += xi; const t = cr * wr - ci * wi; ci = cr * wi + ci * wr; cr = t; } }
  }
}
const median = (buf, n) => { for (let i = 1; i < n; i++) { const v = buf[i]; let j = i - 1; while (j >= 0 && buf[j] > v) { buf[j + 1] = buf[j]; j--; } buf[j + 1] = v; } return buf[n >> 1]; };
/**
 * Mide si el audio sirve: devuelve { verdict: 'ok' | 'quiet' | 'noisy', db, harmonic, flatness }.
 * «harmonic» = parte de la energía que se mantiene en el tiempo (notas), frente a golpes y ruido.
 */
export function assess(x, sr = 22050) {
  const N = 2048, hop = 1024, nb = N / 2, kLo = Math.ceil(120 / (sr / N)), kHi = Math.floor(5000 / (sr / N)), K = kHi - kLo;
  const frames = Math.max(0, Math.floor((x.length - N) / hop));
  if (frames < 8) return { verdict: 'quiet', db: -99, harmonic: 0, flatness: 1 };
  const win = new Float64Array(N); for (let i = 0; i < N; i++) win[i] = .5 - .5 * Math.cos(2 * Math.PI * i / (N - 1));
  const S = new Float32Array(frames * K), rms = new Float32Array(frames), flat = [];
  const re = new Float64Array(N), im = new Float64Array(N);
  let tot = 0;
  for (let f = 0; f < frames; f++) {
    let e = 0; for (let i = 0; i < N; i++) { const v = x[f * hop + i]; re[i] = v * win[i]; im[i] = 0; e += v * v; }
    rms[f] = Math.sqrt(e / N); tot += e;
    fft(re, im);
    let lg = 0, ar = 0;
    for (let k = kLo; k < kHi; k++) { const p = re[k] * re[k] + im[k] * im[k]; S[f * K + k - kLo] = Math.sqrt(p); lg += Math.log(p + 1e-12); ar += p; }
    if (rms[f] > .003) flat.push(Math.exp(lg / K) / (ar / K + 1e-12));
  }
  const db = 10 * Math.log10(tot / (frames * N) + 1e-12);
  const loud = [...rms].filter(v => v > .003).length / frames;
  // separación armónico / percusivo con medianas (tiempo vs frecuencia)
  const buf = new Float32Array(17); let eh = 0, ep = 0;
  for (let f = 0; f < frames; f += 2) for (let k = 0; k < K; k += 2) {
    let n = 0; for (let j = Math.max(0, f - 8); j <= Math.min(frames - 1, f + 8); j++) buf[n++] = S[j * K + k];
    const H = median(buf, n);
    n = 0; for (let j = Math.max(0, k - 8); j <= Math.min(K - 1, k + 8); j++) buf[n++] = S[f * K + j];
    const P = median(buf, n);
    eh += H * H; ep += P * P;
  }
  const harmonic = eh / (eh + ep + 1e-12);
  flat.sort((a, b) => a - b);
  const flatness = flat.length ? flat[flat.length >> 1] : 1;
  let verdict = 'ok';
  if (db < -50 || loud < .35) verdict = 'quiet';
  // calibrado: música con ruido moderado pasa; ruido, multitud o música tapada por la gente no
  else if (harmonic < .58 || flatness > .26 || (harmonic < .63 && flatness > .15)) verdict = 'noisy';
  return { verdict, db: Math.round(db), harmonic: +harmonic.toFixed(3), flatness: +flatness.toFixed(3) };
}

/* ---------- Análisis musical local (mismo motor que Canciones) ---------- */
export function analyze(samples22k) {
  return new Promise((resolve, reject) => {
    const w = new Worker('js/workers/analyze.js');
    w.onmessage = e => { const d = e.data; if (d.type === 'progress') return; w.terminate(); d.type === 'error' ? reject(new Error(d.message)) : resolve(d); };
    w.onerror = e => { w.terminate(); reject(new Error(e.message || 'Error en el análisis')); };
    const copy = new Float32Array(samples22k);
    w.postMessage({ type: 'analyze', samples: copy, sr: 22050 }, [copy.buffer]);
  });
}
/** Progresión que más se repite (secuencia de acordes sin repeticiones seguidas). */
export function progression(chords, max = 8) {
  const seq = [];
  (chords || []).filter(c => c.root != null && (c.beats || 1) >= 1).forEach(c => { const l = seq[seq.length - 1]; if (!l || l.root !== c.root || l.type !== c.type) seq.push({ root: c.root, type: c.type }); });
  // si hay un ciclo que se repite, mostrar solo el ciclo
  for (let L = 2; L <= Math.min(6, seq.length / 2); L++) {
    let ok = true; for (let i = L; i < seq.length; i++) if (seq[i].root !== seq[i - L].root || seq[i].type !== seq[i - L].type) { ok = false; break; }
    if (ok) return seq.slice(0, L);
  }
  return seq.slice(0, max);
}

/* ---------- Audio para el servicio de reconocimiento ---------- */
export function toWav(x, sr) {
  let pk = 0; for (let i = 0; i < x.length; i++) pk = Math.max(pk, Math.abs(x[i]));
  const g = pk > 0 ? Math.min(8, .9 / pk) : 1;
  const buf = new ArrayBuffer(44 + x.length * 2), v = new DataView(buf);
  const w = (o, s) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
  w(0, 'RIFF'); v.setUint32(4, 36 + x.length * 2, true); w(8, 'WAVE'); w(12, 'fmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, sr, true); v.setUint32(28, sr * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); w(36, 'data'); v.setUint32(40, x.length * 2, true);
  for (let i = 0; i < x.length; i++) v.setInt16(44 + i * 2, Math.max(-1, Math.min(1, x[i] * g)) * 32767, true);
  return new Blob([buf], { type: 'audio/wav' });
}
function normalize(j) {
  if (!j) return { configured: true, found: false };
  if (j.status === 'error') throw new Error((j.error && (j.error.error_message || j.error.message)) || 'El servicio de reconocimiento respondió con un error');
  const r = j.result;
  if (!r) return { configured: true, found: false };
  const am = r.apple_music || {}, sp = r.spotify || {};
  const art = (am.artwork && am.artwork.url ? am.artwork.url.replace('{w}', '400').replace('{h}', '400') : null) || (sp.album && sp.album.images && sp.album.images[0] ? sp.album.images[0].url : null);
  return {
    configured: true, found: true, title: r.title || '', artist: r.artist || '', album: r.album || '', year: String(r.release_date || '').slice(0, 4), art,
    links: { spotify: sp.external_urls && sp.external_urls.spotify, apple: am.url, songlink: r.song_link },
  };
}
export const recognitionConfigured = () => !!(String(settings.get('auddToken') || '').trim() || settings.get('serverUrl'));
/** Busca el nombre de la canción: primero en tu servidor (si tiene clave), si no con tu clave de AudD. */
export async function identify(wav) {
  const srv = String(settings.get('serverUrl') || '').replace(/\/$/, ''), tok = String(settings.get('auddToken') || '').trim();
  let lastErr = null;
  if (srv) {
    try {
      const fd = new FormData(); fd.append('file', wav, 'fragmento.wav');
      const hdr = settings.get('serverToken') ? { 'X-Tonica-Token': settings.get('serverToken') } : {};
      const r = await fetch(srv + '/identify', { method: 'POST', body: fd, headers: hdr });
      if (r.ok) return normalize(await r.json());
      if (r.status !== 404 && r.status !== 501) lastErr = new Error('Tu servidor respondió ' + r.status);
    } catch (e) { lastErr = e; }
  }
  if (tok) {
    const fd = new FormData(); fd.append('api_token', tok); fd.append('file', wav, 'fragmento.wav'); fd.append('return', 'apple_music,spotify');
    let r;
    try { r = await fetch('https://api.audd.io/', { method: 'POST', body: fd }); } catch (e) { throw new Error('No hay conexión con el servicio de reconocimiento'); }
    return normalize(await r.json());
  }
  if (lastErr) throw lastErr;
  return { configured: false, found: false };
}
