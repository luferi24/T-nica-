// Procesamiento de señal: FFT, detección de tono (McLeod / MPM) y bandas de tercio de octava para el RTA.

/** FFT radix-2 iterativa in situ. re/im: Float64Array de longitud potencia de 2. */
export function fft(re, im, inverse = false) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) { let t = re[i]; re[i] = re[j]; re[j] = t; t = im[i]; im[i] = im[j]; im[j] = t; }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const ang = (inverse ? 2 : -2) * Math.PI / len;
    const wr = Math.cos(ang), wi = Math.sin(ang);
    for (let i = 0; i < n; i += len) {
      let cr = 1, ci = 0;
      const half = len >> 1;
      for (let k = 0; k < half; k++) {
        const a = i + k, b = a + half;
        const tr = re[b] * cr - im[b] * ci, ti = re[b] * ci + im[b] * cr;
        re[b] = re[a] - tr; im[b] = im[a] - ti; re[a] += tr; im[a] += ti;
        const ncr = cr * wr - ci * wi; ci = cr * wi + ci * wr; cr = ncr;
      }
    }
  }
  if (inverse) for (let i = 0; i < n; i++) { re[i] /= n; im[i] /= n; }
}

export function rms(buf) { let s = 0; for (let i = 0; i < buf.length; i++) s += buf[i] * buf[i]; return Math.sqrt(s / buf.length); }

/** Detector de tono McLeod (NSDF calculada con FFT). Preciso de ~25 Hz a ~2 kHz. */
export class PitchDetector {
  constructor(sampleRate, size = 4096) {
    this.sr = sampleRate; this.size = size;
    this.n2 = 1; while (this.n2 < size * 2) this.n2 <<= 1;
    this.re = new Float64Array(this.n2); this.im = new Float64Array(this.n2);
    this.nsdf = new Float64Array(size);
  }
  detect(buf, { minF = 27, maxF = 2000, k = .9, minClarity = .82 } = {}) {
    const N = Math.min(this.size, buf.length);
    const re = this.re, im = this.im, n2 = this.n2;
    re.fill(0); im.fill(0);
    let mean = 0; for (let i = 0; i < N; i++) mean += buf[i]; mean /= N;
    for (let i = 0; i < N; i++) re[i] = buf[i] - mean;
    fft(re, im);
    for (let i = 0; i < n2; i++) { re[i] = re[i] * re[i] + im[i] * im[i]; im[i] = 0; }
    fft(re, im, true); // autocorrelación r(τ) = re[τ]
    const maxTau = Math.min(N - 1, Math.floor(this.sr / minF));
    const minTau = Math.max(2, Math.floor(this.sr / maxF));
    // m(τ) = Σ x[i]² + x[i+τ]²
    let m = 0; const x = buf;
    for (let i = 0; i < N; i++) m += (x[i] - mean) ** 2;
    m *= 2;
    const nsdf = this.nsdf;
    for (let tau = 0; tau <= maxTau; tau++) {
      nsdf[tau] = m > 0 ? 2 * re[tau] / m : 0;
      const a = x[tau] - mean, b = x[N - 1 - tau] - mean;
      m -= a * a + b * b;
    }
    // picos positivos entre cruces por cero
    const peaks = [];
    let tau = 1;
    while (tau < maxTau && nsdf[tau] > 0) tau++;
    while (tau < maxTau) {
      while (tau < maxTau && nsdf[tau] <= 0) tau++;
      let best = tau;
      while (tau < maxTau && nsdf[tau] > 0) { if (nsdf[tau] > nsdf[best]) best = tau; tau++; }
      if (best >= minTau && best < maxTau) peaks.push(best);
    }
    if (!peaks.length) return { freq: 0, clarity: 0 };
    let maxV = 0; for (const p of peaks) maxV = Math.max(maxV, nsdf[p]);
    const thr = maxV * k;
    const p = peaks.find(t => nsdf[t] >= thr);
    const y0 = nsdf[p - 1], y1 = nsdf[p], y2 = nsdf[p + 1];
    const denom = y0 - 2 * y1 + y2;
    const shift = denom !== 0 ? .5 * (y0 - y2) / denom : 0;
    const clarity = y1 - .25 * (y0 - y2) * shift;
    const period = p + shift;
    if (clarity < minClarity) return { freq: 0, clarity };
    return { freq: this.sr / period, clarity };
  }
}

/** Mediana de una ventana pequeña (suaviza saltos de octava). */
export function median(arr) { const a = arr.slice().sort((x, y) => x - y); return a[a.length >> 1]; }

/* ---------- RTA ---------- */
export const THIRD_OCT = [20, 25, 31.5, 40, 50, 63, 80, 100, 125, 160, 200, 250, 315, 400, 500, 630, 800, 1000, 1250, 1600, 2000, 2500, 3150, 4000, 5000, 6300, 8000, 10000, 12500, 16000, 20000];
export const OCTAVE = [31.5, 63, 125, 250, 500, 1000, 2000, 4000, 8000, 16000];
export function bandCenters(res = 3) {
  if (res === 1) return OCTAVE;
  if (res === 3) return THIRD_OCT;
  const out = []; for (let f = 20; f <= 20500; f *= Math.pow(2, 1 / res)) out.push(+f.toFixed(1));
  return out;
}
/** Ponderaciones (dB) */
export function weightA(f) {
  const f2 = f * f;
  const ra = (12194 ** 2 * f2 * f2) / ((f2 + 20.6 ** 2) * Math.sqrt((f2 + 107.7 ** 2) * (f2 + 737.9 ** 2)) * (f2 + 12194 ** 2));
  return 20 * Math.log10(ra) + 2.0;
}
export function weightC(f) {
  const f2 = f * f;
  const rc = (12194 ** 2 * f2) / ((f2 + 20.6 ** 2) * (f2 + 12194 ** 2));
  return 20 * Math.log10(rc) + 0.06;
}
/** Suma de potencia por banda a partir de getFloatFrequencyData (dBFS por bin). */
export function bandsFromSpectrum(db, sampleRate, centers, res = 3, weighting = 'Z') {
  const nBins = db.length, binHz = sampleRate / 2 / nBins;
  const k = Math.pow(2, 1 / (2 * res));
  return centers.map(fc => {
    const lo = fc / k, hi = fc * k;
    let i0 = Math.max(1, Math.floor(lo / binHz)), i1 = Math.min(nBins - 1, Math.ceil(hi / binHz));
    let p = 0, cnt = 0;
    for (let i = i0; i <= i1; i++) {
      const f = i * binHz; if (f < lo || f > hi) { if (i1 - i0 > 1) continue; }
      p += Math.pow(10, db[i] / 10); cnt++;
    }
    if (!cnt) { const i = Math.round(fc / binHz); p = Math.pow(10, (db[i] || -140) / 10); }
    let v = 10 * Math.log10(p + 1e-14);
    if (weighting === 'A') v += weightA(fc); else if (weighting === 'C') v += weightC(fc);
    return v;
  });
}
export const ZONES = [
  { id: 'low', name: 'Graves', range: [20, 250], label: '20–250 Hz', color: 'var(--z-low)' },
  { id: 'lowmid', name: 'Medios graves', range: [250, 500], label: '250–500 Hz', color: 'var(--z-lowmid)' },
  { id: 'mid', name: 'Medios', range: [500, 2000], label: '500 Hz–2 kHz', color: 'var(--z-mid)' },
  { id: 'himid', name: 'Medios agudos', range: [2000, 6000], label: '2–6 kHz', color: 'var(--z-himid)' },
  { id: 'high', name: 'Agudos', range: [6000, 20000], label: '6–20 kHz', color: 'var(--z-high)' },
];
export const zoneOf = f => ZONES.find(z => f >= z.range[0] && f < z.range[1]) || ZONES[ZONES.length - 1];
export function fmtHz(f) { return f >= 1000 ? (f / 1000).toFixed(f >= 10000 ? 0 : 1).replace('.0', '') + ' k' : Math.round(f) + ''; }
