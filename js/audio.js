// Motor de audio: contexto compartido, síntesis de instrumentos, batería, metrónomo, micrófono y ruido rosa.
import { bus, settings } from './store.js';

let ctx = null, master = null, comp = null, verbIn = null;
export const engine = {
  get ctx() { return ensure(); },
  get out() { ensure(); return master; },
  get time() { return ensure().currentTime; },
  get existing() { return ctx; },
  ensure, unlock, setSession,
};
// Cadena de salida: master → corte de subgraves → compresor suave → limitador (sin recortes ásperos) → altavoz.
// Una reverb de sala compartida da aire a piano, guitarras y pads sin gastar una reverb por nota.
function ensure() {
  if (ctx) return ctx;
  const AC = window.AudioContext || window.webkitAudioContext;
  ctx = new AC({ latencyHint: 'interactive' });
  master = ctx.createGain(); master.gain.value = .9;
  const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 24;
  comp = ctx.createDynamicsCompressor();
  comp.threshold.value = -12; comp.knee.value = 10; comp.ratio.value = 3; comp.attack.value = .004; comp.release.value = .18;
  const pre = ctx.createGain(); pre.gain.value = .5;
  const lim = ctx.createWaveShaper(); lim.curve = softClipCurve(); lim.oversample = '2x';
  const post = ctx.createGain(); post.gain.value = 1;
  master.connect(hp); hp.connect(comp); comp.connect(pre); pre.connect(lim); lim.connect(post); post.connect(ctx.destination);
  try {
    verbIn = ctx.createGain();
    const conv = ctx.createConvolver(); conv.buffer = makeReverbIR(ctx, 1.7, { pre: .014, damp: .55 });
    const ret = ctx.createGain(); ret.gain.value = .55;
    verbIn.connect(conv); conv.connect(ret); ret.connect(master);
  } catch (e) { verbIn = null; }
  return ctx;
}
/** Curva del limitador: lineal hasta 0,8 y luego se dobla suavemente (la entrada llega a mitad de nivel). */
function softClipCurve(n = 2048) {
  const k = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const u = (i / (n - 1) * 2 - 1) * 2, a = Math.abs(u);
    const y = a <= .8 ? a : .8 + .2 * Math.tanh((a - .8) / .2);
    k[i] = Math.sign(u) * y;
  }
  return k;
}
/** Respuesta de sala estéreo: reflexiones tempranas + cola que se oscurece con el tiempo. */
export function makeReverbIR(c, secs = 1.7, { pre = .012, damp = .5, early = true } = {}) {
  const sr = c.sampleRate, p0 = Math.floor(sr * pre), len = p0 + Math.floor(sr * secs), ir = c.createBuffer(2, len, sr);
  const k = 6.9 / secs; // −60 dB al final
  for (let ch = 0; ch < 2; ch++) {
    const d = ir.getChannelData(ch); let lp = 0, seed = 1234 + ch * 777;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647) * 2 - 1;
    for (let i = p0; i < len; i++) {
      const t = (i - p0) / sr, x = t / secs;
      const a = Math.max(.04, (1 - damp * .8) - damp * .55 * x); // cada vez más oscura
      lp += a * (rnd() - lp);
      d[i] = lp * Math.exp(-k * t) * Math.min(1, t / .006);
    }
    if (early) [[.0071, .62], [.0113, .48], [.0167, .4], [.0229, .31], [.0301, .25], [.0383, .2], [.0467, .15]].forEach(([tt, v], j) => {
      const i = p0 + Math.floor(sr * tt * (1 + (ch ? .07 : -.05) * (j % 3)));
      if (i < len) d[i] += v * (j % 2 ? -1 : 1) * (ch ? .9 : 1);
    });
    // la energía la reparte el convolver (normalize), aquí solo evitamos el DC
    let m = 0; for (let i = 0; i < len; i++) m += d[i]; m /= len; for (let i = 0; i < len; i++) d[i] -= m;
  }
  return ir;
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
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
// Las notas se calculan a 32 kHz: suenan igual (todo lo útil está por debajo de 14 kHz), se generan antes y ocupan menos.
const SR_I = 32000;
function makeBuffer(len) {
  const c = ensure();
  try { return c.createBuffer(1, Math.max(1, Math.floor(len * SR_I)), SR_I); }
  catch (e) { return c.createBuffer(1, Math.max(1, Math.floor(len * c.sampleRate)), c.sampleRate); }
}
function seeded(n) { let s = (n * 2654435761) % 2147483647 || 1; return () => (s = (s * 16807) % 2147483647) / 2147483647; }
function normalize(d, peak) { let m = 0; for (let i = 0; i < d.length; i++) m = Math.max(m, Math.abs(d[i])); if (m > 0) { const g = peak / m; for (let i = 0; i < d.length; i++) d[i] *= g; } }
/** Nivela por volumen percibido (RMS del ataque) en lugar de por pico: todas las notas suenan parejas. */
function normLoud(d, sr, target, cap = .95, win = .4) {
  const N = Math.min(d.length, Math.floor(sr * win)); let s = 0, pk = 0;
  for (let i = 0; i < N; i++) s += d[i] * d[i];
  for (let i = 0; i < d.length; i++) pk = Math.max(pk, Math.abs(d[i]));
  const rms = Math.sqrt(s / Math.max(1, N)); if (!rms || !pk) return;
  const g = Math.min(target / rms, cap / pk); for (let i = 0; i < d.length; i++) d[i] *= g;
}
function fadeOut(d, n) { n = Math.floor(n); for (let i = 0; i < n; i++) d[d.length - 1 - i] *= i / n; }
function fadeIn(d, n) { n = Math.max(1, Math.floor(n)); for (let i = 0; i < n && i < d.length; i++) d[i] *= i / n; }
function dcBlock(d) { let x1 = 0, y1 = 0; for (let i = 0; i < d.length; i++) { const y = d[i] - x1 + .9985 * y1; x1 = d[i]; y1 = y; d[i] = y; } }
/** Filtro biquad (recetario RBJ) aplicado sobre la muestra ya calculada: lp, hp, peak, hs. */
function biquad(d, sr, type, f0, Q = .707, db = 0) {
  if (f0 >= sr * .49) return;
  const A = Math.pow(10, db / 40), w = 2 * Math.PI * f0 / sr, cs = Math.cos(w), sn = Math.sin(w), al = sn / (2 * Q);
  let b0, b1, b2, a0, a1, a2;
  if (type === 'lp') { b0 = (1 - cs) / 2; b1 = 1 - cs; b2 = b0; a0 = 1 + al; a1 = -2 * cs; a2 = 1 - al; }
  else if (type === 'hp') { b0 = (1 + cs) / 2; b1 = -(1 + cs); b2 = b0; a0 = 1 + al; a1 = -2 * cs; a2 = 1 - al; }
  else if (type === 'peak') { b0 = 1 + al * A; b1 = -2 * cs; b2 = 1 - al * A; a0 = 1 + al / A; a1 = -2 * cs; a2 = 1 - al / A; }
  else {
    const sq = 2 * Math.sqrt(A) * al;
    b0 = A * ((A + 1) + (A - 1) * cs + sq); b1 = -2 * A * ((A - 1) + (A + 1) * cs); b2 = A * ((A + 1) + (A - 1) * cs - sq);
    a0 = (A + 1) - (A - 1) * cs + sq; a1 = 2 * ((A - 1) - (A + 1) * cs); a2 = (A + 1) - (A - 1) * cs - sq;
  }
  b0 /= a0; b1 /= a0; b2 /= a0; a1 /= a0; a2 /= a0;
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  for (let i = 0; i < d.length; i++) { const x = d[i], y = b0 * x + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2; x2 = x1; x1 = x; y2 = y1; y1 = y; d[i] = y; }
}

/** Piano: parciales inarmónicos, 1–3 cuerdas por nota levemente desafinadas (el «batido» natural),
 *  caída en dos etapas (golpe y resonancia), espectro según el punto de golpe del martillo y ruido de martillo. */
function pianoBuffer(midi) {
  const f = mtof(midi), dur = clamp(4 - (midi - 36) * .04, 2.2, 4);
  const buf = makeBuffer(dur), sr = buf.sampleRate, d = buf.getChannelData(0), len = d.length;
  const rnd = seeded(midi * 31 + 7);
  const B = Math.min(.003, .00011 * Math.pow(2, (midi - 48) / 13));
  const x0 = 1 / (7.6 + (midi - 60) / 40);
  const tp0 = .8 * Math.pow(2, (60 - midi) / 22), ta0 = tp0 * 4.5;
  const strings = midi < 35 ? 1 : midi < 47 ? 2 : 3;
  const fmax = Math.min(sr * .45, 13000), roll = 2600 + f * 2.2;
  const ampOf = n => Math.abs(Math.sin(Math.PI * n * x0)) / Math.pow(n, .85) * Math.exp(-f * n / roll) * (n === 1 && midi < 45 ? .75 : 1);
  // la inarmonicidad «estira» la altura percibida: se compensa para que la nota quede afinada
  let sw2 = 0, sr2 = 0;
  for (let n = 1; n <= 40 && f * n < fmax; n++) { const a = ampOf(n) ** 2 * n, st = Math.sqrt(1 + B * n * n); sw2 += a * st; sr2 += a * st * st; }
  const f0 = f * sw2 / sr2;
  for (let n = 1; n <= 40; n++) {
    const fn = f0 * n * Math.sqrt(1 + B * n * n); if (fn > fmax) break;
    const amp = ampOf(n);
    if (amp < .002) continue;
    const tp = tp0 / (1 + .2 * (n - 1)), ta = ta0 / (1 + .12 * (n - 1));
    const kp = Math.exp(-1 / (tp * sr)), ka = Math.exp(-1 / (ta * sr));
    const ns = n <= 8 ? strings : 1;
    for (let s = 0; s < ns; s++) {
      const cents = ns === 1 ? 0 : (s - (ns - 1) / 2) * (.35 + rnd() * .5);
      const w = 2 * Math.PI * fn * Math.pow(2, cents / 1200) / sr, cw = Math.cos(w), sw = Math.sin(w);
      let cr = 1, si = 0, ep = .7 * amp / ns, ea = .3 * amp / ns;
      for (let i = 0; i < len; i++) {
        const nc = cr * cw - si * sw; si = cr * sw + si * cw; cr = nc;
        d[i] += si * (ep + ea); ep *= kp; ea *= ka;
        if ((i & 1023) === 0 && ep + ea < 2e-4) break;
      }
    }
  }
  // martillo: golpe corto de fieltro (ruido filtrado) al principio
  let m = 0; for (let i = 0; i < Math.min(len, sr * .03); i++) m = Math.max(m, Math.abs(d[i]));
  const hn = Math.floor(sr * .012), ac = clamp((f * 5 + 900) / sr * 6.283, .05, .9); let l1 = 0, l2 = 0;
  for (let i = 0; i < hn; i++) { l1 += ac * ((rnd() * 2 - 1) - l1); l2 += ac * (l1 - l2); d[i] += l2 * m * .5 * Math.pow(1 - i / hn, 2); }
  fadeIn(d, sr * .0012);
  normLoud(d, sr, .27 * (1 - .15 * clamp((midi - 64) / 30, 0, 1)));
  fadeOut(d, sr * .15);
  return buf;
}

/** Piano eléctrico de lengüeta (estilo FM): cuerpo dulce 1:1, «campanita» corta y un poco de calidez de pastilla. */
function epianoBuffer(midi) {
  const f = mtof(midi), dur = clamp(3.6 - (midi - 48) * .035, 1.8, 3.6);
  const buf = makeBuffer(dur), sr = buf.sampleRate, d = buf.getChannelData(0), len = d.length;
  const tau = 1.3 * Math.pow(2, (60 - midi) / 28), hi = clamp(1 - (midi - 60) / 48, .3, 1.2);
  const w = 2 * Math.PI * f / sr, r2 = 14 * f < sr * .42 ? 14 : 7;
  for (let i = 0; i < len; i++) {
    const t = i / sr;
    const I1 = (1.5 * Math.exp(-t / .22) + .28) * hi, mod = Math.sin(w * i);
    let s = Math.sin(w * i + I1 * mod) * Math.exp(-t / tau);
    s += .45 * Math.sin(w * 1.0011 * i + .6 * I1 * mod) * Math.exp(-t / (tau * .8));
    const I2 = 2.4 * Math.exp(-t / .028) * hi;
    s += .22 * Math.sin(w * i + I2 * Math.sin(w * r2 * i)) * Math.exp(-t / .3);
    d[i] = s + .2 * s * s;
  }
  dcBlock(d); fadeIn(d, sr * .001);
  normLoud(d, sr, .29); fadeOut(d, sr * .12);
  return buf;
}

/** Cuerda pulsada (Karplus-Strong afinado con retardo fraccional): excitación según dónde se pulsa,
 *  caída por nota, ataque de púa y resonancias de la caja. */
function ksBuffer(midi, o) {
  const f = mtof(midi);
  const T60 = clamp(o.t60 * Math.pow(2, (o.ref - midi) / 24), .8, 8);
  const dur = clamp(o.dur || T60 * .85, 1.2, 4.2);
  const buf = makeBuffer(dur), sr = buf.sampleRate, d = buf.getChannelData(0), len = d.length;
  const rnd = seeded(midi * 13 + o.seed);
  const S = o.S, w0 = 2 * Math.PI * f / sr;
  // afinación exacta: el filtro del lazo retrasa pdH muestras y un pasa-todo cubre la fracción que falta
  const pdH = Math.atan2(S * Math.sin(w0), (1 - S) + S * Math.cos(w0)) / w0;
  const P = sr / f; const N = Math.max(2, Math.floor(P - pdH - .1)); const D = P - pdH - N;
  const C = Math.sin(w0 * (1 - D) / 2) / Math.sin(w0 * (1 + D) / 2);
  const magH = Math.sqrt((1 - S) * (1 - S) + S * S + 2 * S * (1 - S) * Math.cos(w0));
  const g = Math.min(.99985, Math.pow(10, -3 / (T60 * f)) / magH);
  // excitación: forma de triángulo con el pico donde se pulsa + ruido filtrado con el «peine» de esa posición
  const line = new Float32Array(N), nzz = new Float32Array(N), bN = clamp(Math.round(o.beta * N), 1, N - 1);
  let lp = 0; for (let i = 0; i < N; i++) { lp += o.exc * ((rnd() * 2 - 1) - lp); nzz[i] = lp; }
  let mean = 0;
  for (let i = 0; i < N; i++) { const tri = i < bN ? i / bN : (N - i) / (N - bN); line[i] = .65 * tri + .5 * (nzz[i] - nzz[(i - bN + N) % N]); mean += line[i]; }
  mean /= N; for (let i = 0; i < N; i++) line[i] -= mean;
  let idx = 0, x1 = 0, apx = 0, apy = 0;
  for (let i = 0; i < len; i++) {
    const x = line[idx];
    const y = g * ((1 - S) * x + S * x1); x1 = x;
    const a = C * y + apx - C * apy; apx = y; apy = a;
    line[idx] = a; idx = idx + 1 === N ? 0 : idx + 1;
    d[i] = x;
  }
  // púa: un chasquido muy corto y agudo
  if (o.pick) { const pn = Math.floor(sr * .004); let pv = 0; for (let i = 0; i < pn; i++) { const r = rnd() * 2 - 1; d[i] += (r - pv) * o.pick * Math.pow(1 - i / pn, 2); pv = r; } }
  // bajo: refuerzo de la fundamental para que tenga peso en auriculares
  if (o.sub) { const k = 6.9 / T60, ws = 2 * Math.PI * f / sr; for (let i = 0; i < len; i++) d[i] += o.sub * Math.sin(ws * i) * Math.exp(-k * i / sr) * Math.min(1, i / (sr * .006)); }
  dcBlock(d);
  for (const [type, fq, Q, db] of o.body) biquad(d, sr, type, fq, Q, db);
  if (o.drive) { normalize(d, 1); const k = o.drive, n = Math.tanh(k); for (let i = 0; i < len; i++) d[i] = Math.tanh(d[i] * k) / n; }
  normLoud(d, sr, o.loud || .28, .95, clamp(T60 * .12, .12, .4)); fadeOut(d, sr * .06);
  return buf;
}
const STRINGS = {
  guitar: { t60: 3.6, ref: 52, S: .42, beta: .14, exc: .55, pick: .28, seed: 1, body: [['hp', 75, .7], ['peak', 100, 2.5, 5], ['peak', 210, 2, 3.5], ['peak', 430, 1.4, 1.5], ['peak', 2800, 1, 2], ['hs', 6500, .7, -4]] },
  nylon: { t60: 2.8, ref: 52, loud: .29, S: .5, beta: .19, exc: .3, pick: .08, seed: 2, body: [['hp', 70, .7], ['peak', 105, 2.5, 5], ['peak', 220, 2, 3], ['peak', 1200, 1, -2], ['lp', 5200, .7]] },
  electric: { t60: 5, ref: 55, loud: .29, S: .38, beta: .12, exc: .6, pick: .15, seed: 3, drive: 1.6, body: [['hp', 90, .7], ['peak', 3200, 1.3, 4], ['lp', 5600, .8]] },
  bass: { t60: 4, ref: 36, loud: .3, S: .5, beta: .22, exc: .25, pick: .05, sub: .35, dur: 2.6, seed: 4, body: [['hp', 35, .7], ['peak', 90, 1.2, 3], ['peak', 800, 1, 2], ['lp', 3200, .7]] },
};

export const INSTRUMENTS = {
  piano: { name: 'Piano', make: m => pianoBuffer(m) },
  epiano: { name: 'Piano eléctrico', make: m => epianoBuffer(m) },
  guitar: { name: 'Guitarra acústica', make: m => ksBuffer(m, STRINGS.guitar) },
  nylon: { name: 'Guitarra clásica', make: m => ksBuffer(m, STRINGS.nylon) },
  electric: { name: 'Guitarra eléctrica', make: m => ksBuffer(m, STRINGS.electric) },
  bass: { name: 'Bajo', make: m => ksBuffer(m, STRINGS.bass) },
  pad: { name: 'Pad', live: true },
  synth: { name: 'Sintetizador', live: true },
};
// Por instrumento: reverb, apagado al soltar y brillo según la fuerza (más fuerte = más brillante, como en el real)
const VOICE = {
  piano: { verb: .2, rel: .32, pan: .3, gain: 1.6, bright: (f, v) => 900 + f * 3 + Math.pow(v, 1.5) * 14000 },
  epiano: { verb: .2, rel: .28, pan: .25, gain: 1.5, bright: (f, v) => 800 + f * 2.5 + Math.pow(v, 1.5) * 9000 },
  guitar: { verb: .15, rel: .12, gain: 1.75, bright: (f, v) => 1400 + f * 3 + Math.pow(v, 1.5) * 13000 },
  nylon: { verb: .2, rel: .14, gain: 1.6, bright: (f, v) => 1000 + f * 2.5 + Math.pow(v, 1.5) * 8000 },
  electric: { verb: .18, rel: .12, gain: 1.6, bright: (f, v) => 1600 + Math.pow(v, 1.5) * 10000 },
  bass: { verb: .03, rel: .09, gain: 1.8, bright: (f, v) => 600 + f * 6 + Math.pow(v, 1.5) * 4500 },
  pad: { verb: .42, gain: 1.4 },
  synth: { verb: .22, gain: 2.8 },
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
/** Envía una parte de la señal a la sala compartida (respeta el volumen del bus de destino). */
function sendVerb(c, node, amt, dest) {
  if (!verbIn || !amt) return;
  const lvl = dest && dest.gain && typeof dest.gain.value === 'number' ? dest.gain.value : 1;
  if (amt * lvl < .002) return;
  const s = c.createGain(); s.gain.value = amt * lvl; node.connect(s); s.connect(verbIn);
}

/** Toca una nota. Devuelve un objeto con stop(). */
export function playNote(inst, midi, { when = 0, dur = 1.2, vel = .8, dest, pan = null, tone = null } = {}) {
  const c = ensure(); const t = Math.max(c.currentTime, when || c.currentTime);
  if (!INSTRUMENTS[inst]) inst = 'piano';
  const V = VOICE[inst], out = dest || master;
  const g = c.createGain();
  let node = g;
  if (pan == null && V.pan) pan = clamp((midi - 64) / 40, -1, 1) * V.pan; // teclado abierto en estéreo: graves a la izquierda
  if (pan && c.createStereoPanner) { const p = c.createStereoPanner(); p.pan.value = clamp(pan, -1, 1); g.connect(p); node = p; }
  node.connect(out);
  sendVerb(c, node, V.verb, dest);
  if (INSTRUMENTS[inst].live) return liveVoice(inst, midi, t, dur, vel * (V.gain || 1), g);
  const src = c.createBufferSource(); src.buffer = sample(inst, midi);
  const f = mtof(midi), lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.Q.value = 0;
  lp.frequency.value = Math.min(18000, V.bright(f, clamp(tone != null ? tone : vel, 0, 1)));
  src.connect(lp); lp.connect(g);
  const amp = vel * (V.gain || 1), end = t + Math.max(.02, dur);
  g.gain.setValueAtTime(amp, t);
  g.gain.setValueAtTime(amp, end);
  g.gain.exponentialRampToValueAtTime(.0006, end + V.rel);
  lp.frequency.setTargetAtTime(Math.max(250, f * 1.5), end, V.rel / 3); // al soltar se apagan antes los agudos
  src.start(t); src.stop(end + V.rel + .05);
  return { stop: (at) => { const s = at || c.currentTime; try { g.gain.cancelScheduledValues(s); g.gain.setTargetAtTime(0, s, .03); src.stop(s + .2); } catch (e) { /* ya parado */ } } };
}
let WAVES = null;
/** Ondas suaves (sierra y cuadrada con los agudos redondeados) para pads y sintes sin aspereza. */
export function softWaves(c) {
  if (WAVES) return WAVES;
  const N = 40, z = new Float32Array(N), saw = new Float32Array(N), sq = new Float32Array(N);
  for (let n = 1; n < N; n++) { saw[n] = Math.exp(-n / 16) / n; sq[n] = n % 2 ? Math.exp(-n / 12) / n : 0; }
  WAVES = { saw: c.createPeriodicWave(z, saw), sq: c.createPeriodicWave(z.slice(), sq) };
  return WAVES;
}
/** Pad y sintetizador en vivo: osciladores desafinados abiertos en estéreo, coro lento y filtro con envolvente. */
function liveVoice(inst, midi, t, dur, vel, g) {
  const c = ensure(), f = mtof(midi), W = softWaves(c), pad = inst === 'pad';
  const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.connect(g);
  const end = t + Math.max(pad ? .4 : .02, dur), rel = pad ? 1.2 : .25;
  const srcs = [];
  const mk = (wave, freq, det, level, pan) => {
    const o = c.createOscillator();
    if (wave === 'saw') o.setPeriodicWave(W.saw); else if (wave === 'sq') o.setPeriodicWave(W.sq); else o.type = wave;
    o.frequency.value = freq; o.detune.value = det;
    const og = c.createGain(); og.gain.value = level; o.connect(og);
    if (pan && c.createStereoPanner) { const p = c.createStereoPanner(); p.pan.value = pan; og.connect(p); p.connect(lp); } else og.connect(lp);
    srcs.push(o); return o;
  };
  const lfo = c.createOscillator(); srcs.push(lfo);
  const up = c.createGain(), down = c.createGain(); lfo.connect(up); lfo.connect(down);
  if (pad) {
    lfo.frequency.value = .17 + Math.random() * .12; up.gain.value = 7; down.gain.value = -7;
    up.connect(mk('saw', f, -11, .5, -.7).detune); down.connect(mk('saw', f, 11, .5, .7).detune);
    mk('saw', f, 0, .3, 0); mk('triangle', f / 2, 0, .4, 0);
    lp.Q.value = 1;
    const lo = Math.min(4000, 260 + f * 1.5), hi = Math.min(7500, 900 + f * 4 + vel * 1500);
    lp.frequency.setValueAtTime(lo, t); lp.frequency.setTargetAtTime(hi, t, .35); lp.frequency.setTargetAtTime(lo, end, .5);
    const v = vel * .16;
    g.gain.setValueAtTime(0, t); g.gain.setTargetAtTime(v, t, .16); g.gain.setTargetAtTime(0, end, rel / 4.5);
  } else {
    lfo.frequency.value = 5.3; up.gain.setValueAtTime(0, t); up.gain.linearRampToValueAtTime(9, t + .45); down.gain.value = 0;
    up.connect(mk('sawtooth', f, 0, .5, -.15).detune); up.connect(mk('sq', f, 7, .35, .15).detune); mk('sine', f / 2, 0, .3, 0);
    lp.Q.value = 4;
    const peak = Math.min(12000, 1200 + f * 10 + vel * 3000), sus = Math.min(6000, 500 + f * 3);
    lp.frequency.setValueAtTime(peak, t); lp.frequency.setTargetAtTime(sus, t + .01, .12);
    const v = vel * .15;
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + .006); g.gain.setTargetAtTime(v * .75, t + .01, .15); g.gain.setTargetAtTime(0, end, rel / 4);
  }
  srcs.forEach(o => { o.start(t); o.stop(end + rel + .2); });
  return { stop: (at) => { const s = at || c.currentTime; g.gain.cancelScheduledValues(s); g.gain.setTargetAtTime(0, s, pad ? .12 : .05); srcs.forEach(o => { try { o.stop(s + .7); } catch (e) { /* ok */ } }); } };
}
/** Rasgueo o acorde: midis de grave a agudo. dir: 'down' | 'up' | 'block'.
 *  Humanizado: el rasgueo se acelera, cada cuerda cae con un poco de variación y se abre en estéreo. */
export function playChord(inst, midis, { when = 0, dur = 1.6, vel = .7, dir = 'down', spread, dest } = {}) {
  const c = ensure(); const t0 = Math.max(c.currentTime, when || c.currentTime);
  const n = midis.length; if (!n) return [];
  const keys = inst === 'piano' || inst === 'epiano', strum = inst === 'guitar' || inst === 'nylon' || inst === 'electric';
  const base = spread != null ? spread : dir === 'block' ? 0 : keys || inst === 'pad' || inst === 'synth' ? .012 : .022;
  const sp = spread != null ? spread : base * (1.2 - clamp(vel, 0, 1) * .35); // más fuerte = rasgueo más rápido
  const order = dir === 'up' ? midis.slice().reverse() : midis;
  const vv = vel / Math.sqrt(Math.max(1, n) * .6);
  const lo = Math.min(...midis), hi = Math.max(...midis);
  let acc = 0;
  return order.map((m, i) => {
    const jit = dir === 'block' ? Math.random() * .005 : (Math.random() - .5) * .004;
    const tt = t0 + Math.max(0, acc + jit);
    acc += sp * (strum ? 1 - i / (n * 2.4) : 1);
    let v = vv * (1 + (Math.random() - .5) * .1);
    if (dir === 'up') v *= .82 * (1.08 - i * .05);
    else if (strum) v *= 1 - i * .025;
    if (keys && n > 2) { if (m === hi) v *= 1.1; else if (m === lo) v *= 1.04; else v *= .95; }
    const k = dir === 'up' ? n - 1 - i : i;
    const pan = strum && n > 1 ? -.24 + .48 * k / (n - 1) : null;
    return playNote(inst, m, { when: tt, dur: Math.max(.04, dur - (tt - t0)), vel: v, dest, pan, tone: vel * (dir === 'up' ? .85 : 1) });
  });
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
// Ruido «metálico» (seis osciladores cuadrados inarmónicos, como en las cajas de ritmos clásicas) para platillos y hi-hats
let metalBuf;
function metal() {
  if (metalBuf) return metalBuf;
  const c = ensure(), sr = c.sampleRate; metalBuf = c.createBuffer(1, Math.floor(sr * 1.8), sr);
  const d = metalBuf.getChannelData(0), fs = [205.3, 304.4, 369.6, 522.7, 540, 800].map(f => f * 2.1);
  for (let i = 0; i < d.length; i++) { let v = 0; for (const f of fs) v += Math.sin(2 * Math.PI * f * i / sr) >= 0 ? 1 : -1; d[i] = v / 6 * .7 + (Math.random() * 2 - 1) * .3; }
  return metalBuf;
}
function nz(t, d, dest, filt, buf) {
  const c = ensure(); const s = c.createBufferSource(); s.buffer = buf || noise(); s.loopStart = 0;
  let last = s; for (const f of (filt || [])) { const b = c.createBiquadFilter(); b.type = f[0]; b.frequency.value = f[1]; if (f[2]) b.Q.value = f[2]; if (f[3]) b.gain.value = f[3]; last.connect(b); last = b; }
  last.connect(dest); s.start(t, Math.random() * .3); s.stop(t + d + .05); return s;
}
const DRUM_VERB = { snare: .1, clap: .12, rim: .06, tomH: .08, tomM: .08, tomL: .08, crash: .12, ride: .06, congaH: .06, congaL: .06, bongoH: .05, bongoL: .05 };
export const DRUM_NAMES = {
  kick: 'Bombo', snare: 'Caja', rim: 'Aro', hh: 'Hi-hat', oh: 'Hi-hat abierto', ride: 'Ride', crash: 'Crash',
  tomH: 'Tom agudo', tomM: 'Tom medio', tomL: 'Tom de piso', clap: 'Palmas', cow: 'Cencerro', clave: 'Clave',
  guira: 'Güira', congaH: 'Conga (quinto)', congaL: 'Conga (tumba)', bongoH: 'Bongó macho', bongoL: 'Bongó hembra', shaker: 'Maracas', tamb: 'Pandereta',
};
export function drum(name, { when = 0, vel = .9, dest } = {}) {
  const c = ensure(); const t = Math.max(c.currentTime, when || c.currentTime);
  const out = c.createGain(); out.gain.value = vel; out.connect(dest || master);
  sendVerb(c, out, DRUM_VERB[name], dest);
  const g = c.createGain(); g.connect(out);
  switch (name) {
    case 'kick': {
      // cuerpo con caída de tono + armónico para que se oiga en altavoces pequeños + chasquido del parche
      const o = osc('sine', 165, t, .55, g); o.frequency.exponentialRampToValueAtTime(52, t + .07); o.frequency.exponentialRampToValueAtTime(43, t + .3);
      env(g, t, 1.15, .002, .44);
      const hg = c.createGain(); hg.connect(out); env(hg, t, .22, .002, .1); const o2 = osc('sine', 330, t, .16, hg); o2.frequency.exponentialRampToValueAtTime(104, t + .06);
      const cg = c.createGain(); cg.connect(out); env(cg, t, .3, .0005, .012); nz(t, .025, cg, [['bandpass', 3200, .8]]);
      break;
    }
    case 'snare': {
      const tg = c.createGain(); tg.connect(out); env(tg, t, .55, .001, .1);
      const o = osc('triangle', 225, t, .15, tg); o.frequency.exponentialRampToValueAtTime(178, t + .05);
      const o2 = osc('sine', 335, t, .1, tg); o2.frequency.exponentialRampToValueAtTime(285, t + .04);
      env(g, t, .78, .001, .19); nz(t, .25, g, [['highpass', 1400], ['peaking', 4200, 1, 4], ['highshelf', 9000, 0, -4]]);
      break;
    }
    case 'rim': { env(g, t, .7, .001, .05); osc('triangle', 1650, t, .06, g); const n = c.createGain(); n.connect(out); env(n, t, .3, .001, .02); nz(t, .03, n, [['bandpass', 4000, 2]]); break; }
    case 'hh': env(g, t, .38, .001, .045); nz(t, .07, g, [['highpass', 7200], ['peaking', 10000, 1, 3]], metal()); break;
    case 'oh': env(g, t, .3, .002, .34); nz(t, .4, g, [['highpass', 6800], ['peaking', 9500, 1, 2]], metal()); break;
    case 'ride': {
      env(g, t, .2, .001, 1.2); nz(t, 1.3, g, [['highpass', 4200], ['peaking', 6500, 2, 5]], metal());
      const m = c.createGain(); m.connect(out); env(m, t, .06, .001, .9); [523, 787, 1320].forEach(f => osc('triangle', f * 2.1, t, 1, m));
      break;
    }
    case 'crash': {
      env(g, t, .42, .002, 1.7); nz(t, 1.8, g, [['highpass', 3800]], metal());
      const n = c.createGain(); n.connect(out); env(n, t, .2, .002, 1.2); nz(t, 1.3, n, [['highpass', 6000]]);
      break;
    }
    case 'tomH': case 'tomM': case 'tomL': {
      const f = { tomH: 230, tomM: 165, tomL: 110 }[name];
      const o = osc('sine', f * 1.6, t, .6, g); o.frequency.exponentialRampToValueAtTime(f, t + .08);
      env(g, t, .9, .002, .5);
      const s = c.createGain(); s.connect(out); env(s, t, .12, .001, .03); nz(t, .04, s, [['bandpass', 1800, 1]]);
      break;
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
// Captura limpia: sin cancelación de eco, supresión de ruido ni control automático de ganancia (que deforman
// la afinación y el espectro), en mono y con la menor latencia posible. La señal pasa por una ganancia de entrada
// ajustable y un nodo de salida fijo: si cambias de micrófono, quien lo está usando no se corta.
const dbToGain = db => Math.pow(10, (+db || 0) / 20);
export const mic = (() => {
  let stream = null, raw = null, inGain = null, users = 0, keep = false, opening = null;
  const alive = () => !!stream && stream.getAudioTracks().length > 0 && stream.getAudioTracks().every(t => t.readyState === 'live');
  const chain = c => { if (!inGain) { inGain = c.createGain(); inGain.gain.value = dbToGain(settings.get('micGain')); } return inGain; };
  function dropStream() {
    if (stream) stream.getTracks().forEach(t => { try { t.stop(); } catch (e) { /* ok */ } });
    try { raw && raw.disconnect(); } catch (e) { /* ok */ }
    stream = null; raw = null;
  }
  function teardown() { dropStream(); setSession('playback'); }
  const gum = audio => navigator.mediaDevices.getUserMedia({ audio });
  async function getStream() {
    const base = { echoCancellation: false, noiseSuppression: false, autoGainControl: false, channelCount: { ideal: 1 }, sampleRate: { ideal: 48000 }, latency: { ideal: 0 } };
    const id = settings.get('micDevice');
    if (id) {
      try { return await gum({ ...base, deviceId: { exact: id } }); }
      catch (e) { if (!/Overconstrained|NotFound|NotReadable|Abort/.test(e.name)) throw e; } // la entrada elegida ya no está: usa la del sistema
    }
    try { return await gum(base); }
    catch (e) { if (/Overconstrained|TypeError/.test(e.name)) return gum({ echoCancellation: false, noiseSuppression: false, autoGainControl: false }); throw e; }
  }
  async function acquire(c) {
    setSession('play-and-record');
    const st = await getStream();
    st.getAudioTracks().forEach(t => t.addEventListener('ended', () => { if (stream === st) { teardown(); bus.emit('mic:ended'); } }));
    const r = c.createMediaStreamSource(st); r.connect(chain(c));
    stream = st; raw = r;
  }
  bus.on && bus.on('settings', ch => { if (ch && 'micGain' in ch && inGain) inGain.gain.setTargetAtTime(dbToGain(ch.micGain), inGain.context.currentTime, .03); });
  return {
    get active() { return alive(); },
    get keep() { return keep; },
    get users() { return users; },
    /** Nombre de la entrada que se está usando (si el sistema lo informa). */
    get label() { const t = stream && stream.getAudioTracks()[0]; return t ? t.label : ''; },
    /** Abre (o reutiliza) el micrófono. Si el sistema lo había cortado, lo vuelve a pedir. */
    async open() {
      const c = unlock();
      if (stream && !alive()) teardown();
      if (!stream) {
        if (!opening) opening = acquire(c).finally(() => { opening = null; });
        await opening;
      }
      if (c.state !== 'running') c.resume().catch(() => {});
      users++;
      return { ctx: c, source: chain(c), stream, raw };
    },
    close() {
      users = Math.max(0, users - 1);
      if (users === 0 && stream && !keep) teardown();
    },
    /** Cambia de entrada (micrófono, auriculares, interfaz) sin cortar a quien la está usando. */
    async switchDevice() {
      if (!stream) return;
      const c = unlock(); dropStream();
      try { await acquire(c); } catch (e) { settings.set('micDevice', ''); await acquire(c); }
    },
    /** Entradas de audio disponibles. Los nombres solo aparecen después de dar permiso al micrófono. */
    async devices() {
      if (!navigator.mediaDevices || !navigator.mediaDevices.enumerateDevices) return [];
      return (await navigator.mediaDevices.enumerateDevices()).filter(d => d.kind === 'audioinput' && d.deviceId !== 'communications');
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
