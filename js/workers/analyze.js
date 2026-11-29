/* Tónica — análisis de audio en segundo plano.
   Entrada: audio mono a 22050 Hz. Salida: BPM, pulsos, tonalidad, acordes por pulso y melodía (opcional). */
'use strict';

function fft(re, im) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1; for (; j & bit; bit >>= 1) j ^= bit; j ^= bit;
    if (i < j) { let t = re[i]; re[i] = re[j]; re[j] = t; t = im[i]; im[i] = im[j]; im[j] = t; }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const ang = -2 * Math.PI / len, wr = Math.cos(ang), wi = Math.sin(ang), half = len >> 1;
    for (let i = 0; i < n; i += len) {
      let cr = 1, ci = 0;
      for (let k = 0; k < half; k++) {
        const a = i + k, b = a + half;
        const tr = re[b] * cr - im[b] * ci, ti = re[b] * ci + im[b] * cr;
        re[b] = re[a] - tr; im[b] = im[a] - ti; re[a] += tr; im[a] += ti;
        const t = cr * wr - ci * wi; ci = cr * wi + ci * wr; cr = t;
      }
    }
  }
}
const hann = n => { const w = new Float64Array(n); for (let i = 0; i < n; i++) w[i] = .5 - .5 * Math.cos(2 * Math.PI * i / (n - 1)); return w; };
let lastProg = 0;
function progress(p, stage) { const now = Date.now(); if (now - lastProg > 120 || p >= 1) { lastProg = now; postMessage({ type: 'progress', p, stage }); } }

/* ---------- Envolvente de ataques (spectral flux) ---------- */
function onsetEnvelope(x, sr) {
  const N = 1024, hop = 256, w = hann(N), nb = N / 2;
  const frames = Math.max(1, Math.floor((x.length - N) / hop));
  const re = new Float64Array(N), im = new Float64Array(N);
  let prev = new Float64Array(nb), cur = new Float64Array(nb);
  const env = new Float32Array(frames);
  const maxBin = Math.min(nb, Math.floor(8000 / (sr / N)));
  for (let f = 0; f < frames; f++) {
    const o = f * hop;
    for (let i = 0; i < N; i++) { re[i] = x[o + i] * w[i]; im[i] = 0; }
    fft(re, im);
    let flux = 0;
    for (let k = 1; k < maxBin; k++) {
      const m = Math.log(1 + 1000 * Math.hypot(re[k], im[k]));
      cur[k] = m; const d = m - prev[k]; if (d > 0) flux += d;
    }
    env[f] = flux; const t = prev; prev = cur; cur = t;
    if (f % 500 === 0) progress(.05 + .25 * f / frames, 'Detectando el pulso');
  }
  // quitar media local y rectificar
  const W = 43, out = new Float32Array(frames); let acc = 0;
  const pre = new Float64Array(frames + 1); for (let i = 0; i < frames; i++) pre[i + 1] = pre[i] + env[i];
  for (let i = 0; i < frames; i++) { const a = Math.max(0, i - W), b = Math.min(frames, i + W); const m = (pre[b] - pre[a]) / (b - a); out[i] = Math.max(0, env[i] - m); acc += out[i] * out[i]; }
  const sd = Math.sqrt(acc / frames) || 1; for (let i = 0; i < frames; i++) out[i] /= sd;
  return { env: out, fps: sr / hop, hop };
}

/* ---------- Tempo ---------- */
function estimateTempo(o, fps) {
  const minL = Math.floor(60 * fps / 210), maxL = Math.ceil(60 * fps / 55);
  const ac = new Float64Array(maxL + 2);
  for (let l = minL - 1; l <= maxL + 1; l++) { let s = 0; for (let i = 0; i + l < o.length; i++) s += o[i] * o[i + l]; ac[l] = s / (o.length - l); }
  const l0 = 60 * fps / 115;
  let best = minL, bs = -1;
  for (let l = minL; l <= maxL; l++) {
    const w = Math.exp(-.5 * Math.pow(Math.log2(l / l0) / .9, 2));
    const s = (ac[l] + .5 * (ac[2 * l] || 0) + .25 * (ac[Math.round(l / 2)] || 0)) * w;
    if (s > bs) { bs = s; best = l; }
  }
  const y0 = ac[best - 1], y1 = ac[best], y2 = ac[best + 1], d = y0 - 2 * y1 + y2;
  const lag = best + (d ? .5 * (y0 - y2) / d : 0);
  let bpm = 60 * fps / lag;
  while (bpm < 70) bpm *= 2; while (bpm > 185) bpm /= 2;
  return bpm;
}

/* ---------- Seguimiento de pulsos (programación dinámica, Ellis 2007) ---------- */
function trackBeats(o, fps, bpm) {
  const P = 60 * fps / bpm, n = o.length, alpha = 120;
  const score = new Float64Array(n), back = new Int32Array(n).fill(-1);
  for (let t = 0; t < n; t++) {
    let best = -Infinity, bi = -1;
    const a = Math.max(0, Math.round(t - 2 * P)), b = Math.round(t - P / 2);
    for (let p = a; p <= b; p++) { const v = score[p] - alpha * Math.pow(Math.log((t - p) / P), 2); if (v > best) { best = v; bi = p; } }
    score[t] = o[t] + (bi >= 0 ? best : 0); back[t] = bi;
  }
  let t = n - 1, mx = -Infinity;
  for (let i = Math.max(0, n - Math.round(P)); i < n; i++) if (score[i] > mx) { mx = score[i]; t = i; }
  const beats = [];
  while (t >= 0) { beats.push(t); t = back[t]; }
  beats.reverse();
  return beats.map(f => f / fps);
}

/* ---------- Diezmado a 11025 Hz ---------- */
function decimate2(x) {
  const taps = 31, h = new Float64Array(taps), mid = (taps - 1) / 2, fc = .22;
  let sum = 0;
  for (let i = 0; i < taps; i++) { const k = i - mid; h[i] = (k === 0 ? 2 * fc : Math.sin(2 * Math.PI * fc * k) / (Math.PI * k)) * (.54 - .46 * Math.cos(2 * Math.PI * i / (taps - 1))); sum += h[i]; }
  for (let i = 0; i < taps; i++) h[i] /= sum;
  const out = new Float32Array(Math.floor(x.length / 2));
  for (let j = 0; j < out.length; j++) { const c = j * 2; let s = 0; for (let i = 0; i < taps; i++) { const idx = c + i - mid; if (idx >= 0 && idx < x.length) s += x[idx] * h[i]; } out[j] = s; }
  return out;
}

/* ---------- Cromagrama ----------
   1) afinación estimada antes (pre-pasada rápida)
   2) espectro por semitono ya compensado
   3) separación armónico/percusiva (medianas en tiempo y en altura) para que la batería no ensucie
   4) blanqueo espectral (resalta picos tonales) y compresión
*/
const M0 = 28, M1 = 92, NM = M1 - M0 + 1; // Mi1 … Sol#6
function median(buf, n) { // ordenación por inserción (n pequeño)
  for (let i = 1; i < n; i++) { const v = buf[i]; let j = i - 1; while (j >= 0 && buf[j] > v) { buf[j + 1] = buf[j]; j--; } buf[j + 1] = v; }
  return buf[n >> 1];
}
function chromagram(x, sr) {
  const N = 4096, hop = 1024, w = hann(N), nb = N / 2, binHz = sr / N;
  const frames = Math.max(1, Math.floor((x.length - N) / hop));
  const re = new Float64Array(N), im = new Float64Array(N), mag = new Float64Array(nb);
  const midiOf = k => 69 + 12 * Math.log2(k * binHz / 440);
  const lo = Math.ceil(55 / binHz), hi = Math.min(nb - 1, Math.floor(1800 / binHz)), kLo = Math.ceil(38 / binHz);
  const spec = (o) => { for (let i = 0; i < N; i++) { re[i] = (x[o + i] || 0) * w[i]; im[i] = 0; } fft(re, im); let e = 0; for (let k = 0; k < nb; k++) { mag[k] = Math.hypot(re[k], im[k]); e += mag[k] * mag[k]; } return e; };
  // 1) afinación (una de cada 6 ventanas)
  let tuneS = 0, tuneC = 0;
  for (let f = 0; f < frames; f += 6) {
    spec(f * hop);
    for (let k = lo + 1; k < hi; k++) if (mag[k] > mag[k - 1] && mag[k] > mag[k + 1] && mag[k] > 1) {
      const d = mag[k - 1] - 2 * mag[k] + mag[k + 1]; const sh = d ? .5 * (mag[k - 1] - mag[k + 1]) / d : 0;
      const m = midiOf(k + sh), dev = m - Math.round(m); tuneS += mag[k] * Math.sin(2 * Math.PI * dev); tuneC += mag[k] * Math.cos(2 * Math.PI * dev);
    }
    if (f % 120 === 0) progress(.3 + .06 * f / frames, 'Escuchando la armonía');
  }
  const tuning = Math.atan2(tuneS, tuneC) / (2 * Math.PI);
  // 2) espectro por semitono (con la afinación ya corregida)
  const P = new Float32Array(frames * NM), energy = new Float32Array(frames);
  const map = []; // bin → [semitono, peso]
  for (let k = kLo; k <= hi; k++) { const m = midiOf(k) - tuning, r = Math.round(m); if (r < M0 || r > M1) continue; map.push(k, r - M0, Math.exp(-Math.pow((m - r) / .32, 2))); }
  for (let f = 0; f < frames; f++) {
    energy[f] = spec(f * hop);
    const row = f * NM;
    for (let i = 0; i < map.length; i += 3) P[row + map[i + 1]] += mag[map[i]] * map[i + 2];
    if (f % 100 === 0) progress(.36 + .3 * f / frames, 'Escuchando la armonía');
  }
  // 3) máscara armónica: mediana en el tiempo (±8 ventanas) contra mediana en altura (±4 semitonos)
  const buf = new Float32Array(17), H = new Float32Array(frames * NM);
  for (let m = 0; m < NM; m++) for (let f = 0; f < frames; f++) {
    let n = 0; for (let j = Math.max(0, f - 8); j <= Math.min(frames - 1, f + 8); j++) buf[n++] = P[j * NM + m];
    H[f * NM + m] = median(buf, n);
  }
  const chroma = [], bass = [];
  const wT = m => { const mm = m + M0; return mm < 40 ? 0 : mm < 48 ? (mm - 40) / 8 : mm <= 84 ? 1 : Math.max(0, (92 - mm) / 8); };
  const wB = m => { const mm = m + M0; return mm > 55 ? 0 : mm < 31 ? .5 : 1; };
  const ph = new Float32Array(NM);
  for (let f = 0; f < frames; f++) {
    const row = f * NM;
    for (let m = 0; m < NM; m++) {
      let n = 0; for (let j = Math.max(0, m - 4); j <= Math.min(NM - 1, m + 4); j++) buf[n++] = P[row + j];
      const pc = median(buf, n), hh = H[row + m];
      ph[m] = P[row + m] * (hh * hh / (hh * hh + pc * pc * .6 + 1e-12));
    }
    // 4) blanqueo: resta el nivel medio vecino (±6 semitonos) y comprime
    const c = new Float32Array(12), b = new Float32Array(12);
    for (let m = 0; m < NM; m++) {
      let sum = 0, n = 0; for (let j = Math.max(0, m - 6); j <= Math.min(NM - 1, m + 6); j++) { sum += ph[j]; n++; }
      const v = Math.sqrt(Math.max(0, ph[m] - .55 * sum / n));
      const pcls = (m + M0) % 12;
      c[pcls] += v * wT(m); b[pcls] += v * wB(m);
    }
    chroma.push(c); bass.push(b);
  }
  return { chroma, bass, energy, fps: sr / hop, hop, N, tuning };
}

/* ---------- Tonalidad ---------- */
const KK_MAJ = [6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88];
const KK_MIN = [6.33, 2.68, 3.52, 5.38, 2.60, 3.53, 2.54, 4.75, 3.98, 2.69, 3.34, 3.17];
function corr(a, b) { const n = 12; let ma = 0, mb = 0; for (let i = 0; i < n; i++) { ma += a[i]; mb += b[i]; } ma /= n; mb /= n; let s = 0, da = 0, db = 0; for (let i = 0; i < n; i++) { s += (a[i] - ma) * (b[i] - mb); da += (a[i] - ma) ** 2; db += (b[i] - mb) ** 2; } return s / Math.sqrt(da * db || 1); }
function keyScores(ch) {
  const out = [];
  for (let r = 0; r < 12; r++) { const rot = Array.from({ length: 12 }, (_, i) => ch[(i + r) % 12]); out.push({ root: r, mode: 'major', score: corr(rot, KK_MAJ) }, { root: r, mode: 'minor', score: corr(rot, KK_MIN) }); }
  return out;
}

/* ---------- Acordes ---------- */
const TYPES = [
  { id: '', iv: [0, 4, 7], w: [1, .9, .8], bias: 0 },
  { id: 'm', iv: [0, 3, 7], w: [1, .9, .8], bias: 0 },
  { id: '7', iv: [0, 4, 7, 10], w: [1, .8, .7, .5], bias: -.07, sev: 3 },
  { id: 'm7', iv: [0, 3, 7, 10], w: [1, .8, .7, .5], bias: -.07, sev: 3 },
  { id: 'maj7', iv: [0, 4, 7, 11], w: [1, .8, .7, .45], bias: -.07, sev: 3 },
  { id: 'sus4', iv: [0, 5, 7], w: [1, .8, .8], bias: -.07 },
  { id: 'dim', iv: [0, 3, 6], w: [1, .9, .8], bias: -.08 },
];
// cada nota de la plantilla aporta también sus armónicos (octava, 5.ª, 2 octavas), como un instrumento real
const HARM = [[0, 1], [12, .55], [19, .3], [24, .17]];
function templates() {
  const T = [];
  for (let r = 0; r < 12; r++) for (const t of TYPES) {
    const v = new Float32Array(12);
    t.iv.forEach((iv, i) => HARM.forEach(([st, a]) => { v[(r + iv + st) % 12] += t.w[i] * a; }));
    let n = 0; for (let i = 0; i < 12; i++) n += v[i] * v[i]; n = Math.sqrt(n); for (let i = 0; i < 12; i++) v[i] /= n;
    T.push({ root: r, type: t.id, v, bias: t.bias, pcs: t.iv.map(i => (r + i) % 12), sev: t.sev != null ? (r + t.iv[t.sev]) % 12 : -1 });
  }
  return T;
}
function emissions(T, beatChroma, beatBass, beatEnergy, key) {
  const S = T.length + 1, nB = beatChroma.length;
  const majScale = [0, 2, 4, 5, 7, 9, 11], minScale = [0, 2, 3, 5, 7, 8, 10];
  const scale = new Set((key.mode === 'minor' ? minScale : majScale).map(i => (key.root + i) % 12));
  if (key.mode === 'minor') scale.add((key.root + 11) % 12); // V mayor en menor
  const emaxE = Math.max(...beatEnergy, 1e-9);
  const emis = [];
  for (let b = 0; b < nB; b++) {
    const c = beatChroma[b]; let n = 0, cm = 0; for (let i = 0; i < 12; i++) { n += c[i] * c[i]; cm = Math.max(cm, c[i]); } n = Math.sqrt(n) || 1; cm = cm || 1;
    const bs = beatBass[b]; let bm = 0; for (let i = 0; i < 12; i++) bm = Math.max(bm, bs[i]); bm = bm || 1;
    const row = new Float64Array(S);
    for (let s = 0; s < T.length; s++) {
      const t = T[s]; let dot = 0; for (let i = 0; i < 12; i++) dot += t.v[i] * c[i] / n;
      let sc = dot + t.bias + .12 * bs[t.root] / bm;
      if (t.sev >= 0 && c[t.sev] / cm < .38) sc -= .07; // la 7.ª tiene que sonar de verdad
      if (t.pcs.every(p => scale.has(p))) sc += .045;
      row[s] = sc;
    }
    row[T.length] = beatEnergy[b] / emaxE < .004 ? 1 : .2; // sin acorde
    emis.push(row);
  }
  return emis;
}
function viterbi(emis, S, changeW) {
  const nB = emis.length, beta = 14, stay = Math.log(.88), change = Math.log(.12 / (S - 1));
  let prev = new Float64Array(S); const back = [];
  for (let s = 0; s < S; s++) prev[s] = beta * emis[0][s];
  for (let b = 1; b < nB; b++) {
    let bestPrev = 0; for (let s = 1; s < S; s++) if (prev[s] > prev[bestPrev]) bestPrev = s;
    const cw = changeW ? changeW[b] : 0;
    const cur = new Float64Array(S), bk = new Int32Array(S);
    for (let s = 0; s < S; s++) {
      const a = prev[s] + stay, c = prev[bestPrev] + change + cw;
      if (a >= c) { cur[s] = a; bk[s] = s; } else { cur[s] = c; bk[s] = bestPrev; }
      cur[s] += beta * emis[b][s];
    }
    back.push(bk); prev = cur;
  }
  let s = 0; for (let k = 1; k < S; k++) if (prev[k] > prev[s]) s = k;
  const path = new Int32Array(nB); path[nB - 1] = s;
  for (let b = nB - 2; b >= 0; b--) { s = back[b][s]; path[b] = s; }
  return path;
}
// ¿En qué pulso empieza el compás? Se mira dónde cambian más los acordes (compás de 4 o de 3).
function barPhase(path) {
  const ch = []; for (let b = 1; b < path.length; b++) if (path[b] !== path[b - 1]) ch.push(b);
  if (ch.length < 6) return null;
  let best = null;
  for (const per of [4, 3]) {
    const cnt = new Array(per).fill(0); ch.forEach(b => cnt[b % per]++);
    const mx = Math.max(...cnt), ph = cnt.indexOf(mx), conc = mx / ch.length * (per === 4 ? 1 : .88);
    if (!best || conc > best.conc) best = { per, ph, conc };
  }
  return best.conc > .42 ? best : null;
}
function recognize(beatChroma, beatBass, beatEnergy, key) {
  const T = templates(), S = T.length + 1;
  const emis = emissions(T, beatChroma, beatBass, beatEnergy, key);
  let path = viterbi(emis, S, null);
  const bar = barPhase(path);
  if (bar) {
    // los cambios en el primer tiempo son más probables; a mitad de compás, normales; en el resto, menos
    const cw = new Float64Array(emis.length);
    for (let b = 0; b < cw.length; b++) { const pos = ((b - bar.ph) % bar.per + bar.per) % bar.per; cw[b] = pos === 0 ? Math.log(2.2) : (bar.per === 4 && pos === 2) ? 0 : Math.log(.55); }
    path = viterbi(emis, S, cw);
  }
  const out = Array.from(path, p => (p === T.length ? null : { root: T[p].root, type: T[p].type }));
  out.bar = bar;
  return out;
}

/* ---------- Melodía (MPM sobre la voz) ---------- */
// filtro biquad (RBJ) para quedarnos con el rango de la voz cuando no hay pista separada
function biquad(x, sr, type, f0, q = .707) {
  const w0 = 2 * Math.PI * f0 / sr, cs = Math.cos(w0), al = Math.sin(w0) / (2 * q);
  let b0, b1, b2; const a0 = 1 + al, a1 = -2 * cs, a2 = 1 - al;
  if (type === 'hp') { b0 = (1 + cs) / 2; b1 = -(1 + cs); b2 = b0; } else { b0 = (1 - cs) / 2; b1 = 1 - cs; b2 = b0; }
  const y = new Float32Array(x.length); let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  for (let i = 0; i < x.length; i++) { const v = (b0 * x[i] + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2) / a0; x2 = x1; x1 = x[i]; y2 = y1; y1 = v; y[i] = v; }
  return y;
}
function melody(x, sr, mix) {
  if (mix) x = biquad(biquad(biquad(x, sr, 'hp', 160), sr, 'hp', 160), sr, 'lp', 1100);
  const N = 2048, hop = 256, n2 = 4096;
  const re = new Float64Array(n2), im = new Float64Array(n2);
  const frames = Math.max(0, Math.floor((x.length - N) / hop));
  const track = new Float32Array(frames);
  const minTau = Math.floor(sr / 1100), maxTau = Math.floor(sr / (mix ? 125 : 75)); // en la mezcla, el bajo no cuenta como melodía
  for (let f = 0; f < frames; f++) {
    const o = f * hop; let e = 0, mean = 0;
    for (let i = 0; i < N; i++) mean += x[o + i]; mean /= N;
    for (let i = 0; i < N; i++) { const v = x[o + i] - mean; re[i] = v; e += v * v; }
    if (e / N < 1e-5) { track[f] = 0; continue; }
    for (let i = N; i < n2; i++) re[i] = 0; im.fill(0);
    fft(re, im);
    for (let i = 0; i < n2; i++) { re[i] = re[i] * re[i] + im[i] * im[i]; im[i] = 0; }
    // inversa = fft de conjugado / n
    for (let i = 0; i < n2; i++) im[i] = -im[i];
    fft(re, im);
    let m = 2 * e; const nsdf = new Float64Array(maxTau + 2);
    for (let t = 0; t <= maxTau + 1 && t < N; t++) { nsdf[t] = m > 0 ? 2 * (re[t] / n2) / m : 0; const a = x[o + t] - mean, b = x[o + N - 1 - t] - mean; m -= a * a + b * b; }
    let best = -1, bv = 0, t = minTau;
    while (t < maxTau && nsdf[t] > 0) t++;
    let maxV = 0; const peaks = [];
    while (t < maxTau) { while (t < maxTau && nsdf[t] <= 0) t++; let p = t; while (t < maxTau && nsdf[t] > 0) { if (nsdf[t] > nsdf[p]) p = t; t++; } if (p < maxTau) { peaks.push(p); maxV = Math.max(maxV, nsdf[p]); } }
    for (const p of peaks) if (nsdf[p] >= maxV * .88) { best = p; bv = nsdf[p]; break; }
    if (best < 0 || bv < (mix ? .8 : .7)) { track[f] = 0; continue; }
    const y0 = nsdf[best - 1], y1 = nsdf[best], y2 = nsdf[best + 1], d = y0 - 2 * y1 + y2;
    track[f] = 69 + 12 * Math.log2((sr / (best + (d ? .5 * (y0 - y2) / d : 0))) / 440);
    if (f % 400 === 0) progress(.75 + .2 * f / frames, 'Transcribiendo la melodía');
  }
  // mediana y segmentación en notas
  const med = new Float32Array(frames);
  for (let i = 0; i < frames; i++) { const w = []; for (let k = -2; k <= 2; k++) { const v = track[i + k]; if (v) w.push(v); } med[i] = w.length >= 3 ? w.sort((a, b) => a - b)[w.length >> 1] : 0; }
  const notes = []; let cur = null;
  const fps = sr / hop;
  for (let i = 0; i < frames; i++) {
    const v = med[i], r = v ? Math.round(v) : 0;
    if (cur && r === cur.midi) { cur.end = i; continue; }
    if (cur && !r && i - cur.end <= 2) continue;
    if (cur && cur.end - cur.start >= 5) notes.push({ t: cur.start / fps, dur: (cur.end - cur.start + 1) / fps, midi: cur.midi });
    cur = r ? { start: i, end: i, midi: r } : null;
  }
  if (cur && cur.end - cur.start >= 5) notes.push({ t: cur.start / fps, dur: (cur.end - cur.start + 1) / fps, midi: cur.midi });
  // errores de octava: si una nota salta una octava respecto a sus vecinas (±2 s), se devuelve a su lugar
  for (let i = 0; i < notes.length; i++) {
    const nb = []; for (let j = i - 1; j >= 0 && notes[i].t - notes[j].t < 2; j--) nb.push(notes[j].midi);
    for (let j = i + 1; j < notes.length && notes[j].t - notes[i].t < 2; j++) nb.push(notes[j].midi);
    if (nb.length < 3) continue;
    nb.sort((a, b) => a - b); const med = nb[nb.length >> 1], d = notes[i].midi - med;
    if (Math.abs(d) > 8) { const fixed = notes[i].midi - 12 * Math.round(d / 12); if (Math.abs(fixed - med) <= 7) notes[i].midi = fixed; }
  }
  // unir repeticiones pegadas de la misma nota creadas por la corrección
  for (let i = 1; i < notes.length; i++) { const a = notes[i - 1], b = notes[i]; if (a.midi === b.midi && b.t - (a.t + a.dur) < .04) { a.dur = b.t + b.dur - a.t; notes.splice(i, 1); i--; } }
  return notes;
}

/* ---------- Principal ---------- */
self.onmessage = e => {
  const { type, samples, sr } = e.data;
  try {
    if (type === 'melody') { const notes = melody(samples, sr, !!e.data.mix); progress(1, 'Listo'); postMessage({ type: 'melody', notes }); return; }
    progress(.02, 'Preparando');
    const { env, fps } = onsetEnvelope(samples, sr);
    let bpm = estimateTempo(env, fps);
    let beats = trackBeats(env, fps, bpm);
    if (beats.length > 8) { const iv = []; for (let i = 1; i < beats.length; i++) iv.push(beats[i] - beats[i - 1]); iv.sort((a, b) => a - b); bpm = 60 / iv[iv.length >> 1]; }
    const dur = samples.length / sr;
    if (beats.length < 4) { beats = []; for (let t = 0; t < dur; t += 60 / bpm) beats.push(t); }
    const x2 = decimate2(samples);
    const cg = chromagram(x2, sr / 2);
    const chroma = cg.chroma, bassC = cg.bass; // ya vienen con la afinación compensada
    progress(.74, 'Reconociendo acordes');
    // cromagrama por pulso
    const frameT = i => (i * cg.hop + cg.N / 2) / (sr / 2);
    const bounds = beats.concat([dur]);
    const bc = [], bb = [], be = [];
    let fi = 0;
    for (let b = 0; b < beats.length; b++) {
      const c = new Float32Array(12), bs = new Float32Array(12); let e = 0, n = 0;
      while (fi < chroma.length && frameT(fi) < bounds[b]) fi++;
      let j = fi;
      while (j < chroma.length && frameT(j) < bounds[b + 1]) { for (let k = 0; k < 12; k++) { c[k] += chroma[j][k]; bs[k] += bassC[j][k]; } e += cg.energy[j]; n++; j++; }
      if (!n && chroma.length) { const k0 = Math.min(chroma.length - 1, fi); for (let k = 0; k < 12; k++) { c[k] = chroma[k0][k]; bs[k] = bassC[k0][k]; } e = cg.energy[k0]; n = 1; }
      bc.push(c); bb.push(bs); be.push(e / Math.max(1, n));
    }
    const total = new Float32Array(12); bc.forEach((c, i) => { let s = 0; for (let k = 0; k < 12; k++) s += c[k]; for (let k = 0; k < 12; k++) total[k] += s ? c[k] / s * Math.sqrt(be[i]) : 0; });
    const ks = keyScores(total).sort((a, b) => b.score - a.score);
    let key = ks[0];
    let path = recognize(bc, bb, be, key);
    // reforzar la tonalidad con los acordes encontrados
    const cc = new Float32Array(12);
    path.forEach(ch => { if (!ch) return; const t = TYPES.find(x => x.id === ch.type); t.iv.forEach((iv, i) => { cc[(ch.root + iv) % 12] += i === 0 ? 1.5 : 1; }); });
    const ks2 = keyScores(cc);
    const comb = ks.map(k => ({ ...k, score: k.score * .5 + ks2.find(x => x.root === k.root && x.mode === k.mode).score * .5 })).sort((a, b) => b.score - a.score);
    if (comb[0].root !== key.root || comb[0].mode !== key.mode) { key = comb[0]; path = recognize(bc, bb, be, key); }
    // segmentos
    const segs = [];
    for (let b = 0; b < path.length; b++) {
      const ch = path[b], last = segs[segs.length - 1];
      if (last && ((!ch && !last.root && last.root !== 0) || (ch && last.root === ch.root && last.type === ch.type))) { last.endBeat = b + 1; continue; }
      segs.push(ch ? { root: ch.root, type: ch.type, startBeat: b, endBeat: b + 1 } : { root: null, type: null, startBeat: b, endBeat: b + 1 });
    }
    // fusionar acordes de un solo pulso rodeados por el mismo acorde
    for (let i = 1; i < segs.length - 1; i++) {
      const a = segs[i - 1], m = segs[i], c = segs[i + 1];
      if (m.endBeat - m.startBeat === 1 && a.root === c.root && a.type === c.type) { a.endBeat = c.endBeat; segs.splice(i, 2); i--; }
    }
    // un acorde de un solo pulso que no cae en el primer tiempo suele ser ruido: se une al anterior
    const bar = path.bar;
    for (let i = 1; i < segs.length; i++) {
      const m = segs[i];
      const onDown = bar && ((m.startBeat - bar.ph) % bar.per + bar.per) % bar.per === 0;
      if (m.endBeat - m.startBeat === 1 && !onDown && m.root != null && segs[i - 1].root != null) {
        segs[i - 1].endBeat = m.endBeat; segs.splice(i, 1); i--;
        const a = segs[i], c = segs[i + 1];
        if (c && a.root === c.root && a.type === c.type) { a.endBeat = c.endBeat; segs.splice(i + 1, 1); }
      }
    }
    const chords = segs.map(s => ({ t: beats[s.startBeat], end: s.endBeat < beats.length ? beats[s.endBeat] : dur, beat: s.startBeat, beats: s.endBeat - s.startBeat, root: s.root, type: s.type }));
    let notes = null;
    if (e.data.melody) notes = melody(samples, sr, true);
    progress(1, 'Listo');
    postMessage({ type: 'result', bpm: Math.round(bpm * 10) / 10, beats, key: { root: key.root, mode: key.mode, score: key.score, alt: comb.slice(1, 3).map(k => ({ root: k.root, mode: k.mode })) }, chords, meter: path.bar ? { per: path.bar.per, phase: path.bar.ph } : null, tuning: Math.round(cg.tuning * 100), duration: dur, notes });
  } catch (err) {
    postMessage({ type: 'error', message: String(err && err.message || err) });
  }
};
