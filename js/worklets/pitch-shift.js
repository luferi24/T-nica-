/* Tónica — cambio de tono en tiempo real (vocoder de fase, algoritmo de S. M. Bernsee).
   Parámetro «pitch»: relación de frecuencia (1 = sin cambio, 2^(n/12) = n semitonos). */
const N = 2048, OSAMP = 4, STEP = N / OSAMP, LAT = N - STEP, HALF = N / 2;
const WIN = new Float32Array(N); for (let i = 0; i < N; i++) WIN[i] = -.5 * Math.cos(2 * Math.PI * i / N) + .5;
const EXPCT = 2 * Math.PI * STEP / N;

function fft(re, im, sign) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1; for (; j & bit; bit >>= 1) j ^= bit; j ^= bit;
    if (i < j) { let t = re[i]; re[i] = re[j]; re[j] = t; t = im[i]; im[i] = im[j]; im[j] = t; }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const ang = sign * 2 * Math.PI / len, wr = Math.cos(ang), wi = Math.sin(ang), h = len >> 1;
    for (let i = 0; i < n; i += len) {
      let cr = 1, ci = 0;
      for (let k = 0; k < h; k++) {
        const a = i + k, b = a + h, tr = re[b] * cr - im[b] * ci, ti = re[b] * ci + im[b] * cr;
        re[b] = re[a] - tr; im[b] = im[a] - ti; re[a] += tr; im[a] += ti;
        const t = cr * wr - ci * wi; ci = cr * wi + ci * wr; cr = t;
      }
    }
  }
}

class Channel {
  constructor() {
    this.inF = new Float32Array(N); this.outF = new Float32Array(N); this.acc = new Float32Array(2 * N);
    this.lastPh = new Float32Array(HALF + 1); this.sumPh = new Float32Array(HALF + 1);
    this.aMag = new Float32Array(HALF + 1); this.aFrq = new Float32Array(HALF + 1);
    this.sMag = new Float32Array(HALF + 1); this.sFrq = new Float32Array(HALF + 1);
    this.re = new Float64Array(N); this.im = new Float64Array(N); this.rover = LAT;
  }
  process(input, output, shift, sr) {
    const fpb = sr / N;
    for (let i = 0; i < input.length; i++) {
      this.inF[this.rover] = input[i];
      output[i] = this.outF[this.rover - LAT];
      this.rover++;
      if (this.rover >= N) { this.rover = LAT; this.frame(shift, fpb); }
    }
  }
  frame(shift, fpb) {
    const { re, im, inF, aMag, aFrq, sMag, sFrq, lastPh, sumPh, acc, outF } = this;
    for (let k = 0; k < N; k++) { re[k] = inF[k] * WIN[k]; im[k] = 0; }
    fft(re, im, -1);
    for (let k = 0; k <= HALF; k++) {
      const mag = 2 * Math.sqrt(re[k] * re[k] + im[k] * im[k]);
      const ph = Math.atan2(im[k], re[k]);
      let t = ph - lastPh[k]; lastPh[k] = ph;
      t -= k * EXPCT;
      let qpd = Math.trunc(t / Math.PI);
      if (qpd >= 0) qpd += qpd & 1; else qpd -= qpd & 1;
      t -= Math.PI * qpd;
      t = OSAMP * t / (2 * Math.PI);
      aMag[k] = mag; aFrq[k] = k * fpb + t * fpb;
    }
    sMag.fill(0); sFrq.fill(0);
    for (let k = 0; k <= HALF; k++) {
      const idx = Math.round(k * shift);
      if (idx <= HALF) { sMag[idx] += aMag[k]; sFrq[idx] = aFrq[k] * shift; }
    }
    for (let k = 0; k <= HALF; k++) {
      let t = sFrq[k] - k * fpb; t /= fpb; t = 2 * Math.PI * t / OSAMP; t += k * EXPCT;
      sumPh[k] += t;
      re[k] = sMag[k] * Math.cos(sumPh[k]); im[k] = sMag[k] * Math.sin(sumPh[k]);
    }
    for (let k = HALF + 1; k < N; k++) { re[k] = 0; im[k] = 0; }
    fft(re, im, 1);
    for (let k = 0; k < N; k++) acc[k] += 2 * WIN[k] * re[k] / (HALF * OSAMP);
    for (let k = 0; k < STEP; k++) outF[k] = acc[k];
    acc.copyWithin(0, STEP, STEP + N); acc.fill(0, N, 2 * N);
    inF.copyWithin(0, STEP, N);
  }
}

class PitchShifter extends AudioWorkletProcessor {
  static get parameterDescriptors() { return [{ name: 'pitch', defaultValue: 1, minValue: .25, maxValue: 4, automationRate: 'k-rate' }]; }
  constructor() { super(); this.ch = []; }
  process(inputs, outputs, params) {
    const inp = inputs[0], out = outputs[0];
    if (!inp || !inp.length) return true;
    const shift = params.pitch[0];
    for (let c = 0; c < out.length; c++) {
      const src = inp[c] || inp[0];
      if (Math.abs(shift - 1) < 1e-4) { out[c].set(src); continue; }
      if (!this.ch[c]) this.ch[c] = new Channel();
      this.ch[c].process(src, out[c], shift, sampleRate);
    }
    return true;
  }
}
registerProcessor('tonica-pitch', PitchShifter);
