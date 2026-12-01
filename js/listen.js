// Reconocer canciones que suenan alrededor, al estilo Shazam:
// escucha de forma continua y prueba a identificar a los 3,5 s, 7 s y 11 s; se detiene en cuanto la encuentra.
// Si hay mucho ruido o no se oye música, no responde. Tono, tempo y acordes se calculan en el teléfono.
import { mic, unlock } from './audio.js';
import { settings } from './store.js';

/* ======================= Captura continua ======================= */
/** Abre el micrófono y va guardando el audio. Devuelve un grabador con slice() y stop(). */
export async function openStream({ onLevel } = {}) {
  unlock();
  const m = await mic.open();
  const ctx = m.ctx;
  if (ctx.state !== 'running') await ctx.resume().catch(() => {});
  const sr = ctx.sampleRate;
  const sp = ctx.createScriptProcessor(2048, 1, 1);
  const mute = ctx.createGain(); mute.gain.value = 0;
  const rec = {
    sr, chunks: [], total: 0, t0: 0, stopped: false,
    get seconds() { return this.total / this.sr; },
    /** Audio entre dos instantes (en segundos desde el inicio). */
    slice(from = 0, to = this.seconds) {
      const a = Math.max(0, Math.floor(from * sr)), b = Math.min(this.total, Math.floor(to * sr));
      const out = new Float32Array(Math.max(0, b - a));
      let pos = 0, o = 0;
      for (const c of this.chunks) {
        const s0 = pos, s1 = pos + c.length; pos = s1;
        if (s1 <= a || s0 >= b) continue;
        const i0 = Math.max(a, s0) - s0, i1 = Math.min(b, s1) - s0;
        out.set(c.subarray(i0, i1), o); o += i1 - i0;
      }
      return out;
    },
    /** Momento (performance.now) en que sonó el segundo «sec» de la grabación. */
    wallAt(sec) { return this.t0 + sec * 1000; },
    stop() {
      if (this.stopped) return; this.stopped = true;
      try { m.source.disconnect(sp); } catch (e) { /* ok */ }
      try { sp.disconnect(); mute.disconnect(); } catch (e) { /* ok */ }
      sp.onaudioprocess = null; mic.close();
    },
  };
  sp.onaudioprocess = e => {
    if (rec.stopped) return;
    const d = e.inputBuffer.getChannelData(0);
    if (!rec.total) rec.t0 = performance.now() - d.length / sr * 1000;
    rec.chunks.push(new Float32Array(d)); rec.total += d.length;
    if (onLevel) { let s = 0; for (let i = 0; i < d.length; i += 2) s += d[i] * d[i]; onLevel(Math.sqrt(s / (d.length / 2))); }
  };
  m.source.connect(sp); sp.connect(mute); mute.connect(ctx.destination);
  return rec;
}

/** Pasa a 22.050 Hz con un filtro que quita retumbos y golpes del teléfono (debajo de 70 Hz). */
export async function prep(samples, sr, target = 22050) {
  if (!samples.length) return new Float32Array(0);
  const OAC = window.OfflineAudioContext || window.webkitOfflineAudioContext;
  const oc = new OAC(1, Math.max(1, Math.ceil(samples.length * target / sr)), target);
  const buf = oc.createBuffer(1, samples.length, sr); buf.getChannelData(0).set(samples);
  const src = oc.createBufferSource(); src.buffer = buf;
  const hp = oc.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 70; hp.Q.value = .7;
  src.connect(hp); hp.connect(oc.destination); src.start();
  return (await oc.startRendering()).getChannelData(0);
}
export const resample = prep;

/* ======================= ¿Es música? ======================= */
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
 * Mide si el audio sirve: { verdict: 'ok' | 'quiet' | 'noisy', db, harmonic, flatness }.
 * «harmonic» = parte de la energía que se mantiene en el tiempo (notas), frente a golpes, voces sueltas y ruido.
 */
export function assess(x, sr = 22050) {
  const N = 2048, hop = 1024, kLo = Math.ceil(120 / (sr / N)), kHi = Math.floor(5000 / (sr / N)), K = kHi - kLo;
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

/* ======================= Análisis musical local ======================= */
export function analyze(samples22k) {
  return new Promise((resolve, reject) => {
    const w = new Worker('js/workers/analyze.js');
    w.onmessage = e => { const d = e.data; if (d.type === 'progress') return; w.terminate(); d.type === 'error' ? reject(new Error(d.message)) : resolve(d); };
    w.onerror = e => { w.terminate(); reject(new Error(e.message || 'Error en el análisis')); };
    const copy = new Float32Array(samples22k);
    w.postMessage({ type: 'analyze', samples: copy, sr: 22050 }, [copy.buffer]);
  });
}
/** Progresión que más se repite (sin repeticiones seguidas). */
export function progression(chords, max = 8) {
  const seq = [];
  (chords || []).filter(c => c.root != null).forEach(c => { const l = seq[seq.length - 1]; if (!l || l.root !== c.root || l.type !== c.type) seq.push({ root: c.root, type: c.type }); });
  for (let L = 2; L <= Math.min(6, seq.length / 2); L++) {
    let ok = true; for (let i = L; i < seq.length; i++) if (seq[i].root !== seq[i - L].root || seq[i].type !== seq[i - L].type) { ok = false; break; }
    if (ok) return seq.slice(0, L);
  }
  return seq.slice(0, max);
}

/* ======================= Audio para el servicio ======================= */
/** WAV mono de 16 bits, con volumen normalizado (sin saturar). */
export function toWav(x, sr = 22050) {
  let s = 0, pk = 0; for (let i = 0; i < x.length; i++) { s += x[i] * x[i]; pk = Math.max(pk, Math.abs(x[i])); }
  const rms = Math.sqrt(s / Math.max(1, x.length));
  const g = rms > 0 ? Math.min(30, .12 / rms, .97 / (pk || 1)) : 1;
  const buf = new ArrayBuffer(44 + x.length * 2), v = new DataView(buf);
  const w = (o, str) => { for (let i = 0; i < str.length; i++) v.setUint8(o + i, str.charCodeAt(i)); };
  w(0, 'RIFF'); v.setUint32(4, 36 + x.length * 2, true); w(8, 'WAVE'); w(12, 'fmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, sr, true); v.setUint32(28, sr * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); w(36, 'data'); v.setUint32(40, x.length * 2, true);
  for (let i = 0; i < x.length; i++) v.setInt16(44 + i * 2, Math.max(-1, Math.min(1, x[i] * g)) * 32767, true);
  return new Blob([buf], { type: 'audio/wav' });
}

/* ======================= Servicios de reconocimiento ======================= */
const secs = t => { const p = String(t || '').split(':').map(Number); return p.length === 2 ? p[0] * 60 + p[1] : p.length === 3 ? p[0] * 3600 + p[1] * 60 + p[2] : null; };
function fromAudd(j) {
  if (!j) return { found: false };
  if (j.status === 'error') throw new Error((j.error && (j.error.error_message || j.error.message)) || 'AudD respondió con un error');
  const r = j.result; if (!r) return { found: false };
  const am = r.apple_music || {}, sp = r.spotify || {};
  const art = am.artwork && am.artwork.url ? am.artwork.url.replace('{w}', '600').replace('{h}', '600') : (sp.album && sp.album.images && sp.album.images[0] ? sp.album.images[0].url : null);
  return {
    found: true, provider: 'AudD', title: r.title || am.name || '', artist: r.artist || am.artistName || '', album: r.album || am.albumName || '', year: String(r.release_date || '').slice(0, 4),
    art, preview: (am.previews && am.previews[0] && am.previews[0].url) || sp.preview_url || null,
    duration: am.durationInMillis ? am.durationInMillis / 1000 : sp.duration_ms ? sp.duration_ms / 1000 : null,
    isrc: am.isrc || (sp.external_ids && sp.external_ids.isrc) || null,
    pos: secs(r.timecode), anchor: 'start',
    links: { apple: am.url || null, spotify: (sp.external_urls && sp.external_urls.spotify) || null, songlink: r.song_link || null },
  };
}
async function audd(wav, token, signal) {
  const fd = new FormData(); fd.append('api_token', token); fd.append('file', wav, 'fragmento.wav'); fd.append('return', 'apple_music,spotify');
  const r = await fetch('https://api.audd.io/', { method: 'POST', body: fd, signal });
  return fromAudd(await r.json());
}
async function acrcloud(wav, { host, key, secret }, signal) {
  const ts = Math.floor(Date.now() / 1000), enc = new TextEncoder();
  const k = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-1' }, false, ['sign']);
  const sig = btoa(String.fromCharCode(...new Uint8Array(await crypto.subtle.sign('HMAC', k, enc.encode(['POST', '/v1/identify', key, 'audio', '1', ts].join('\n'))))));
  const fd = new FormData();
  fd.append('sample', wav, 'fragmento.wav'); fd.append('sample_bytes', String(wav.size)); fd.append('access_key', key);
  fd.append('data_type', 'audio'); fd.append('signature_version', '1'); fd.append('signature', sig); fd.append('timestamp', String(ts));
  const r = await fetch('https://' + host.replace(/^https?:\/\//, '').replace(/\/.*$/, '') + '/v1/identify', { method: 'POST', body: fd, signal });
  const j = await r.json();
  if (!j.status) throw new Error('ACRCloud no respondió bien');
  if (j.status.code === 1001) return { found: false };
  if (j.status.code !== 0) throw new Error('ACRCloud: ' + j.status.msg);
  const m = j.metadata && j.metadata.music && j.metadata.music[0]; if (!m) return { found: false };
  const sp = m.external_metadata && m.external_metadata.spotify && m.external_metadata.spotify.track;
  return {
    found: true, provider: 'ACRCloud', title: m.title || '', artist: (m.artists || []).map(a => a.name).join(', '), album: m.album && m.album.name || '', year: String(m.release_date || '').slice(0, 4),
    art: null, preview: null, duration: m.duration_ms ? m.duration_ms / 1000 : null, isrc: m.external_ids && m.external_ids.isrc || null,
    pos: m.play_offset_ms != null ? m.play_offset_ms / 1000 : null, anchor: 'end',
    links: { apple: null, spotify: sp && sp.id ? 'https://open.spotify.com/track/' + sp.id : null, songlink: null },
  };
}
async function server(wav, signal) {
  const srv = String(settings.get('serverUrl') || '').replace(/\/$/, '');
  const fd = new FormData(); fd.append('file', wav, 'fragmento.wav');
  const hdr = settings.get('serverToken') ? { 'X-Tonica-Token': settings.get('serverToken') } : {};
  const r = await fetch(srv + '/identify', { method: 'POST', body: fd, headers: hdr, signal });
  if (r.status === 404 || r.status === 501) return { found: false, unconfigured: true };
  if (!r.ok) throw new Error('Tu servidor respondió ' + r.status);
  return fromAudd(await r.json());
}
const acrCfg = () => ({ host: String(settings.get('acrHost') || '').trim(), key: String(settings.get('acrKey') || '').trim(), secret: String(settings.get('acrSecret') || '').trim() });
export const recognitionConfigured = () => { const a = acrCfg(); return !!(String(settings.get('auddToken') || '').trim() || (a.host && a.key && a.secret) || settings.get('serverUrl')); };
/**
 * Pregunta a los servicios configurados a la vez y se queda con el primero que encuentre la canción.
 * Devuelve { configured, found, ...canción } o lanza si todos fallaron con error.
 */
export async function identify(wav, signal) {
  const tok = String(settings.get('auddToken') || '').trim(), a = acrCfg();
  const jobs = [];
  if (tok) jobs.push(audd(wav, tok, signal));
  if (a.host && a.key && a.secret) jobs.push(acrcloud(wav, a, signal));
  if (!tok && settings.get('serverUrl')) jobs.push(server(wav, signal)); // el servidor usa su propia clave de AudD
  if (!jobs.length) return { configured: false, found: false };
  return new Promise((resolve, reject) => {
    let left = jobs.length, errs = [], unconf = 0;
    jobs.forEach(p => p.then(r => {
      if (r.found) { resolve({ configured: true, ...r }); return; }
      if (r.unconfigured) unconf++;
      if (--left === 0) resolve({ configured: unconf < jobs.length, found: false });
    }, e => { errs.push(e); if (--left === 0) { if (errs.length === jobs.length) reject(errs[0]); else resolve({ configured: true, found: false }); } }));
  });
}

/* ======================= Datos extra: portada, vista previa y letra ======================= */
export const cleanTitle = t => String(t || '').replace(/\s*[([](?:en vivo|live|ao vivo|feat\.?[^)\]]*|ft\.?[^)\]]*|remaster(?:ed)?[^)\]]*|versi[oó]n[^)\]]*|radio edit|ac[uú]stic[oa]|acoustic)[)\]]/gi, '').replace(/\s+-\s+(?:en vivo|live|remaster.*)$/i, '').trim();
/** Completa portada, vista previa y enlace de Apple Music con la búsqueda pública de iTunes. */
export async function enrich(r) {
  if (!r || !r.found || (r.art && r.preview && r.links.apple)) return r;
  try {
    const q = encodeURIComponent((r.artist + ' ' + cleanTitle(r.title)).trim());
    const j = await (await fetch(`https://itunes.apple.com/search?term=${q}&entity=song&limit=5`)).json();
    const ct = cleanTitle(r.title).toLowerCase();
    const it = (j.results || []).find(x => cleanTitle(x.trackName).toLowerCase() === ct) || (j.results || [])[0];
    if (it) {
      r.art = r.art || (it.artworkUrl100 || '').replace('100x100bb', '600x600bb') || null;
      r.preview = r.preview || it.previewUrl || null;
      r.links.apple = r.links.apple || it.trackViewUrl || null;
      r.duration = r.duration || (it.trackTimeMillis ? it.trackTimeMillis / 1000 : null);
      r.album = r.album || it.collectionName || '';
    }
  } catch (e) { /* sin datos extra */ }
  return r;
}
function parseLRC(lrc) {
  const lines = [];
  for (const raw of String(lrc || '').split(/\r?\n/)) {
    const tags = [...raw.matchAll(/\[(\d{1,2}):(\d{1,2}(?:[.:]\d{1,3})?)\]/g)];
    if (!tags.length) continue;
    const text = raw.replace(/\[[^\]]*\]/g, '').trim();
    for (const t of tags) lines.push({ t: +t[1] * 60 + parseFloat(t[2].replace(':', '.')), text });
  }
  return lines.sort((a, b) => a.t - b.t);
}
/** Letra de LRCLIB: sincronizada (si coincide la duración de la versión) y en texto. */
export async function findLyrics(title, artist, duration) {
  const tries = [{ track_name: cleanTitle(title), artist_name: artist }, { q: `${artist} ${cleanTitle(title)}` }];
  let list = [];
  for (const t of tries) {
    try { list = await (await fetch('https://lrclib.net/api/search?' + new URLSearchParams(t))).json(); } catch (e) { list = []; }
    if (list && list.length) break;
  }
  if (!list || !list.length) return { synced: null, plain: '' };
  const ct = cleanTitle(title).toLowerCase();
  const same = list.filter(x => cleanTitle(x.trackName).toLowerCase() === ct);
  const pool = same.length ? same : list;
  const syncedPool = pool.filter(x => x.syncedLyrics);
  let best = null;
  if (syncedPool.length) {
    best = duration ? syncedPool.slice().sort((a, b) => Math.abs(a.duration - duration) - Math.abs(b.duration - duration))[0] : syncedPool[0];
    if (duration && Math.abs(best.duration - duration) > 8) best = null; // otra versión: la sincronía no coincidiría
  }
  const plainSrc = best || pool.find(x => x.plainLyrics) || pool[0];
  return { synced: best ? parseLRC(best.syncedLyrics) : null, plain: plainSrc ? (plainSrc.plainLyrics || '') : '' };
}
