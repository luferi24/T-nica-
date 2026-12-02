// Afinar: afinador de instrumentos y RTA (analizador de frecuencias en tiempo real).
import { h, ic, segmented, chips, sheet, row, toast, tip, slider, clamp } from '../ui.js';
import { scaffold } from '../app.js';
import { settings, bus } from '../store.js';
import { noteName, freqToMidi, midiToFreq, midiName } from '../theory.js';
import { TUNER_INSTRUMENTS, getTunerInstrument } from '../instruments.js';
import { mic, unlock, playNote, pinkNoise, engine } from '../audio.js';
import { PitchDetector, rms, median, bandCenters, bandsFromSpectrum, ZONES, zoneOf, fmtHz, THIRD_OCT, weightA, weightC } from '../dsp.js';
import { micErrorMsg } from './widgets.js';
import { moreButton } from './common.js';

const NS = 'http://www.w3.org/2000/svg';
const s = (tag, a = {}, ...k) => { const e = document.createElementNS(NS, tag); for (const x in a) if (a[x] != null) e.setAttribute(x, a[x]); k.forEach(c => c && e.appendChild(typeof c === 'string' ? document.createTextNode(c) : c)); return e; };
const granted = () => localStorage.getItem('tonica.mic') === '1';

export function tunePage(params, nav) {
  let mode = params.modo === 'rta' ? 'rta' : 'afinador';
  const seg = segmented([{ value: 'afinador', label: 'Afinador' }, { value: 'rta', label: 'RTA' }], mode, v => { setMode(v); });
  seg.style.margin = '0';
  seg.style.width = 'min(260px, 60vw)';
  const getItem = () => ({ title: mode === 'rta' ? 'RTA' : 'Afinador', subtitle: 'Herramienta', route: 'afinar', params: { modo: mode }, kind: mode === 'rta' ? 'rta' : 'tuner' });
  const sc = scaffold({ title: 'Afinar', avatar: true });
  sc.body.appendChild(h('div', { style: 'display:flex;justify-content:center;padding:0 16px 14px' }, seg));
  const host = h('div');
  sc.body.appendChild(host);
  let current = null, visible = false;
  function setMode(m) {
    mode = m; seg.set(m);
    if (current) current.stop();
    current = m === 'rta' ? rtaView(params) : tunerView(params);
    host.replaceChildren(current.el);
    if (visible) current.start();
  }
  setMode(mode);
  // si el sistema corta el micrófono (llamada, Siri, salir de la app), reactivarlo solo
  const offEnded = bus.on('mic:ended', () => { if (visible && current) { current.stop(); setTimeout(() => visible && current.start(), 400); } });
  return {
    ...sc, title: 'Afinar',
    recent: null,
    update(p) { params = p || {}; if (p && p.modo && p.modo !== mode) setMode(p.modo); else if (p && (p.inst || p.tuning) && current && current.setInst) current.setInst(p.inst, p.tuning); },
    onShow() { visible = true; current && current.start(); },
    onHide() { visible = false; current && current.stop(); },
    destroy() { current && current.stop(); offEnded(); },
  };
}

/* ======================= AFINADOR ======================= */
function tunerView(params) {
  let inst = getTunerInstrument(params.inst || localStorage.getItem('tonica.tuner.inst') || (settings.get('mainInst') === 'bass' ? 'bass4' : 'gtr-ac'));
  let tuning = inst.tunings.find(t => t.id === (params.tuning || localStorage.getItem('tonica.tuner.tuning.' + inst.id))) || inst.tunings[0];
  let manual = null; // índice de cuerda fijado
  const okStrings = new Set();
  const root = h('div');
  const instBtn = h('button.chip', { type: 'button', onclick: pickInstrument });
  const tunBtn = h('button.chip', { type: 'button', onclick: pickTuning });
  const refBtn = h('button.chip', { type: 'button', onclick: pickRef });
  const autoBtn = h('button.chip', { type: 'button', onclick: () => { manual = null; paintStrings(); } }, 'Auto');
  const SENS = { baja: { gain: 3, clar: .86, floor: .004 }, media: { gain: 10, clar: .8, floor: .0015 }, alta: { gain: 30, clar: .74, floor: .0006 } };
  let sens = localStorage.getItem('tonica.tuner.sens') || 'alta';
  const levelBar = h('i', { style: 'display:block;height:100%;width:0;background:var(--green);border-radius:3px;transition:width 80ms' });
  const levelEl = h('div', { style: 'flex:1;max-width:220px;height:6px;border-radius:3px;background:var(--fill-2);overflow:hidden', 'aria-label': 'Nivel del micrófono' }, levelBar);
  const sensRow = h('div.flex.mt-12.pad.tuner-sens', { style: 'justify-content:center;gap:8px;flex-wrap:wrap' },
    h('div.flex', { style: 'flex-basis:100%;justify-content:center;gap:8px;margin-bottom:6px;color:var(--label-3)' }, ic('mic'), levelEl),
    h('span.small.muted', 'Sensibilidad'),
    ...['baja', 'media', 'alta'].map(k => { const b = h('button.chip.sm' + (k === sens ? '.on' : ''), { type: 'button', onclick: () => { sens = k; localStorage.setItem('tonica.tuner.sens', k); sensRow.querySelectorAll('.chip').forEach(c => c.classList.toggle('on', c === b)); if (boost) boost.gain.value = SENS[k].gain; } }, k[0].toUpperCase() + k.slice(1)); return b; }));
  const meta = h('div.chips', { style: 'justify-content:center;flex-wrap:wrap' }, instBtn, tunBtn, refBtn);
  const noteEl = h('div.tuner-note.idle', '–');
  const centsEl = h('div.tuner-cents', '');
  const statusEl = h('div.tuner-status', '');
  const freqEl = h('div.small.faint.tnum', '');
  const needle = s('g', { class: 'needle' });
  const gauge = buildGauge(needle);
  const head = h('div.headstock');
  const strBar = h('div.strings-bar');
  const gate = h('div.mic-gate',
    h('div.big-ic', ic('mic')),
    h('h3', { style: 'font-size:1.2em;margin-bottom:6px' }, 'Activa el micrófono'),
    h('p.small.muted', { style: 'line-height:1.45;max-width:320px;margin:0 auto 16px' }, 'Tónica escucha tu instrumento para decirte si cada cuerda está afinada. El audio no sale de tu teléfono.'),
    h('button.btn.filled', { type: 'button', onclick: () => start(true) }, ic('mic'), 'Activar micrófono'));
  const errEl = h('div.pad.mt-12.hidden');
  const tunerBox = h('div.tuner', noteEl, centsEl, statusEl, gauge, freqEl);
  root.append(meta, gate, tunerBox, sensRow, h('div.pad', head, strBar), h('div.chips.mt-12', { style: 'justify-content:center' }, autoBtn), errEl,
    h('div.pad.mt-16', tip('Toca una cuerda en el clavijero para fijarla y oír su nota de referencia. En «Auto», Tónica reconoce la cuerda que suena.')));

  function paintMeta() {
    instBtn.replaceChildren(ic(inst.id.startsWith('bass') ? 'bass' : inst.id === 'chromatic' ? 'tune' : 'guitar'), inst.short, ic('chevD'));
    tunBtn.hidden = !inst.tunings.length;
    if (inst.tunings.length) tunBtn.replaceChildren(tuning.name, ic('chevD'));
    refBtn.replaceChildren(noteName(9) + ' = ' + settings.get('refA') + ' Hz');
    [instBtn, tunBtn, refBtn].forEach(b => b.querySelectorAll('svg').forEach(x => { x.style.width = '15px'; x.style.height = '15px'; }));
  }
  function paintHead() { head.replaceChildren(inst.head ? headstock(inst, tuning, i => { manual = i; unlock(); playNote(inst.id.startsWith('bass') ? 'bass' : 'guitar', tuning.notes[i], { dur: 2.2 }); paintStrings(); }) : h('div')); paintStrings(); }
  function paintStrings() {
    const notes = inst.tunings.length ? tuning.notes : [];
    strBar.replaceChildren(...notes.map((m, i) => h('button.str-btn' + (manual === i ? '.on' : '') + (okStrings.has(i) ? '.ok' : ''), {
      type: 'button', 'aria-label': 'Cuerda ' + (notes.length - i) + ' ' + midiName(m), onclick: () => { manual = manual === i ? null : i; unlock(); playNote(inst.id.startsWith('bass') ? 'bass' : 'guitar', m, { dur: 2.2 }); paintStrings(); },
    }, h('div', noteName(m % 12, { flats: /♭|b/.test(tuning.name) }), h('small', (notes.length - i) + 'ª')))));
    autoBtn.classList.toggle('on', manual == null);
    autoBtn.hidden = !notes.length;
    head.querySelectorAll('.peg').forEach((p, idx) => {
      const i = +p.dataset.i; const bg = p.querySelector('.peg-bg');
      bg.setAttribute('fill', okStrings.has(i) ? 'var(--green)' : manual === i ? 'var(--accent)' : 'var(--surface-2)');
      p.querySelector('text').setAttribute('fill', okStrings.has(i) || manual === i ? '#fff' : 'currentColor');
    });
  }
  paintMeta(); paintHead();

  function pickInstrument() {
    const sh = sheet({ title: 'Instrumento', size: 'large' });
    const groups = [...new Set(TUNER_INSTRUMENTS.map(i => i.group))];
    sh.setContent(h('div', groups.map(g => h('div.group-wrap', h('div.group-h', g), h('div.group', TUNER_INSTRUMENTS.filter(i => i.group === g).map(i => row({
      icon: i.id.startsWith('bass') ? 'bass' : i.id === 'chromatic' ? 'tune' : 'guitar', title: i.name, chevron: false,
      trailing: i.id === inst.id ? h('span.check', ic('check')) : null, onClick: () => { sh.close(); setInst(i.id); },
    })))))));
  }
  function pickTuning() {
    const sh = sheet({ title: 'Afinación', size: 'medium' });
    sh.setContent(h('div.group-wrap', { style: 'margin-top:6px' }, h('div.group', inst.tunings.map(t => row({
      title: t.name, subtitle: t.notes.map(m => noteName(m % 12, { flats: /♭/.test(t.name) })).join(' '), chevron: false,
      trailing: t.id === tuning.id ? h('span.check', ic('check')) : null, onClick: () => { sh.close(); setInst(inst.id, t.id); },
    })))));
  }
  function pickRef() {
    const sh = sheet({ title: 'Afinación de referencia', size: 'medium' });
    const val = h('div.big-readout', settings.get('refA') + ' Hz');
    const set = v => { v = clamp(Math.round(v), 415, 466); settings.set('refA', v); val.textContent = v + ' Hz'; paintMeta(); };
    sh.setContent(h('div.pad', h('p.small.muted.center', { style: 'margin-bottom:8px' }, `Frecuencia del ${noteName(9)}4. El estándar es 440 Hz; algunos músicos prefieren 432 o 442.`), val,
      h('div.flex.mt-12', { style: 'justify-content:center' }, h('button.icon-btn.filled', { type: 'button', onclick: () => set(settings.get('refA') - 1) }, ic('minus')), h('button.icon-btn.filled', { type: 'button', onclick: () => set(settings.get('refA') + 1) }, ic('plus'))),
      h('div.chips.mt-16', { style: 'justify-content:center;flex-wrap:wrap' }, [432, 435, 438, 440, 442, 444].map(v => h('button.chip', { type: 'button', onclick: () => set(v) }, v + ' Hz'))),
      h('div.flex.mt-16', { style: 'justify-content:center' }, h('button.btn.tinted.sm', { type: 'button', onclick: () => { unlock(); playNote('piano', 69, { dur: 2.5 }); } }, ic('speaker'), 'Escuchar La4'))));
  }
  function setInst(id, tid) {
    if (id) { inst = getTunerInstrument(id); localStorage.setItem('tonica.tuner.inst', inst.id); }
    tuning = inst.tunings.find(t => t.id === (tid || localStorage.getItem('tonica.tuner.tuning.' + inst.id))) || inst.tunings[0];
    if (tuning) localStorage.setItem('tonica.tuner.tuning.' + inst.id, tuning.id);
    manual = null; okStrings.clear(); paintMeta(); paintHead();
    if (running) { stop(); start(); }
  }

  /* --- bucle de detección --- */
  let running = false, raf = 0, an = null, src = null, det = null, buf = null, hist = [], cSmooth = 0, lastHeard = 0, okTimer = 0, lastT = 0, boost = null, hp = null, lp = null, noise = .001;
  let starting = false;
  async function start(fromBtn) {
    if (running || starting) return;
    if ((!granted() || settings.get('micMode') === 'ask') && !fromBtn) { gate.hidden = false; tunerBox.style.opacity = .35; return; }
    starting = true;
    try {
      const m = await mic.open();
      localStorage.setItem('tonica.mic', '1');
      gate.hidden = true; tunerBox.style.opacity = 1; errEl.classList.add('hidden');
      src = m.source; an = m.ctx.createAnalyser();
      an.fftSize = inst.range[0] < 50 ? 8192 : 4096; an.smoothingTimeConstant = 0;
      // filtro al rango del instrumento + amplificación: capta cuerdas tocadas suave
      hp = m.ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = inst.range[0] * .7; hp.Q.value = .5;
      lp = m.ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = Math.min(4000, inst.range[1] * 1.4); lp.Q.value = .5;
      boost = m.ctx.createGain(); boost.gain.value = SENS[sens].gain;
      src.connect(hp); hp.connect(lp); lp.connect(boost); boost.connect(an);
      buf = new Float32Array(an.fftSize); det = new PitchDetector(m.ctx.sampleRate, an.fftSize);
      running = true; lastT = performance.now();
      loop();
    } catch (e) {
      gate.hidden = false; errEl.classList.remove('hidden'); errEl.replaceChildren(tip(micErrorMsg(e), { warn: true }));
    } finally { starting = false; }
  }
  function stop() {
    if (!running) return;
    running = false; cancelAnimationFrame(raf);
    try { src.disconnect(hp); } catch (e) { /* ok */ }
    mic.close(); an = null; boost = null; levelBar.style.width = '0';
  }
  function loop() {
    if (!running) return;
    raf = requestAnimationFrame(loop);
    const now = performance.now(), dt = now - lastT; lastT = now;
    an.getFloatTimeDomainData(buf);
    if (an.context.state !== 'running') { centsEl.textContent = 'Toca la pantalla para activar el micrófono'; an.context.resume().catch(() => {}); return; }
    const S = SENS[sens];
    const lvl = rms(buf) / S.gain; // nivel real del micrófono
    const gate = Math.max(S.floor, noise * 2.2);
    levelBar.style.width = Math.min(100, Math.sqrt(lvl / .05) * 100) + '%';
    levelBar.style.background = lvl > gate ? 'var(--green)' : 'var(--label-3)';
    let f = 0;
    if (lvl > gate) { const r = det.detect(buf, { minF: inst.range[0], maxF: inst.range[1], minClarity: S.clar }); f = r.freq; }
    if (!f) noise += (Math.min(lvl, .02) - noise) * (lvl < noise ? .2 : .01); // aprende el ruido de la sala
    if (f) { hist.push(f); if (hist.length > 5) hist.shift(); } else if (now - lastHeard > 400) hist = [];
    if (hist.length >= 2) { lastHeard = now; show(median(hist), dt); }
    else if (now - lastHeard > 2500) idle();
  }
  function show(freq, dt) {
    const ref = settings.get('refA');
    const m = freqToMidi(freq, ref);
    let target, idx = null;
    const notes = inst.tunings.length ? tuning.notes : null;
    if (notes) {
      if (manual != null) { idx = manual; target = notes[manual]; }
      else { let best = 1e9; notes.forEach((n, i) => { const d = Math.abs(m - n); if (d < best) { best = d; idx = i; } }); target = notes[idx]; if (Math.abs(m - target) > 3) { target = Math.round(m); idx = null; } }
    } else target = Math.round(m);
    const cents = (m - target) * 100;
    cSmooth += (clamp(cents, -60, 60) - cSmooth) * .3;
    const pc = ((Math.round(target) % 12) + 12) % 12;
    const nm = noteName(pc, { flats: notes && /♭/.test(tuning.name) });
    noteEl.classList.remove('idle');
    noteEl.replaceChildren(nm.replace(/[♯♭]/, ''), /[♯♭]/.test(nm) ? h('sup', nm.slice(-1)) : '', h('sub', String(Math.floor(Math.round(target) / 12) - 1)));
    centsEl.textContent = (cents > 0 ? '+' : '') + cents.toFixed(1) + ' cents';
    freqEl.textContent = freq.toFixed(2) + ' Hz → ' + midiToFreq(target, ref).toFixed(2) + ' Hz';
    needle.style.transform = `rotate(${clamp(cSmooth, -50, 50) * 1.1}deg)`;
    const inTune = Math.abs(cents) <= 4;
    root.classList.toggle('in-tune', inTune);
    statusEl.textContent = inTune ? '¡Afinado!' : Math.abs(cents) <= 12 ? (cents < 0 ? 'Un poco bajo · aprieta' : 'Un poco alto · afloja') : cents < 0 ? 'Bajo · aprieta la clavija' : 'Alto · afloja la clavija';
    statusEl.style.color = inTune ? 'var(--green)' : Math.abs(cents) <= 12 ? 'var(--orange)' : 'var(--red)';
    if (idx != null) {
      head.querySelectorAll('.peg').forEach(p => p.classList.toggle('near', +p.dataset.i === idx));
      strBar.querySelectorAll('.str-btn').forEach((b, i) => b.classList.toggle('near', i === idx));
      if (inTune) { okTimer += dt; if (okTimer > 700 && !okStrings.has(idx)) { okStrings.add(idx); paintStrings(); if (okStrings.size === notes.length) toast('¡Instrumento afinado!', { icon: 'checkCircle' }); } }
      else okTimer = 0;
    }
  }
  function idle() {
    noteEl.classList.add('idle'); noteEl.textContent = '–'; centsEl.textContent = 'Toca una cuerda'; statusEl.textContent = ''; freqEl.textContent = '';
    cSmooth *= .9; needle.style.transform = `rotate(${cSmooth * 1.1}deg)`; root.classList.remove('in-tune');
  }
  idle();
  return { el: root, start: () => start(false), stop, setInst: (i, t) => setInst(i, t) };
}

function buildGauge(needle) {
  const svg = s('svg', { viewBox: '0 0 400 230', role: 'img', 'aria-label': 'Indicador de afinación' });
  const cx = 200, cy = 214, R = 180;
  const pt = (a, r) => [cx + r * Math.sin(a * Math.PI / 180), cy - r * Math.cos(a * Math.PI / 180)];
  const arc = (a0, a1, r) => { const [x0, y0] = pt(a0, r), [x1, y1] = pt(a1, r); return `M${x0},${y0} A${r},${r} 0 0 1 ${x1},${y1}`; };
  svg.appendChild(s('path', { d: arc(-55, 55, R), stroke: 'var(--fill-2)', 'stroke-width': 14, fill: 'none', 'stroke-linecap': 'round' }));
  svg.appendChild(s('path', { class: 'g-zone', d: arc(-5.5, 5.5, R), fill: 'none' }));
  for (let c = -50; c <= 50; c += 5) {
    const a = c * 1.1, long = c % 25 === 0;
    const [x0, y0] = pt(a, R - 22), [x1, y1] = pt(a, R - (long ? 40 : 30));
    svg.appendChild(s('line', { x1: x0, y1: y0, x2: x1, y2: y1, stroke: 'var(--label-3)', 'stroke-width': long ? 2.5 : 1.5, 'stroke-linecap': 'round' }));
    if (long && c !== 0) { const [tx, ty] = pt(a, R - 56); svg.appendChild(s('text', { x: tx, y: ty + 4, 'text-anchor': 'middle', 'font-size': 13, fill: 'var(--label-2)', 'font-weight': 600 }, (c > 0 ? '+' : '') + c)); }
  }
  needle.appendChild(s('line', { x1: cx, y1: cy, x2: cx, y2: cy - R + 14, stroke: 'var(--accent)', 'stroke-width': 4, 'stroke-linecap': 'round' }));
  needle.appendChild(s('circle', { cx, cy, r: 9, fill: 'var(--accent)' }));
  svg.appendChild(needle);
  return h('div.gauge', svg);
}

function headstock(inst, tuning, onPick) {
  const n = tuning.notes.length;
  const lefty = settings.get('hand') === 'left';
  const inline = ['6', '4'].includes(inst.head);
  const W = 300, H = inline ? 64 + n * 42 : 236;
  const svg = s('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': 'Clavijero' });
  const cx = W / 2, top = 16, nutY = H - 16;
  const pegs = [];
  if (inline) {
    // Pala tipo eléctrica: todas las clavijas a un lado
    svg.appendChild(s('path', { d: `M${cx - 30},${nutY} L${cx - 34},${top + 34} Q${cx - 34},${top} ${cx + 4},${top + 2} Q${cx + 52},${top + 8} ${cx + 46},${top + 64} Q${cx + 40},${top + 96} ${cx + 30},${top + 130} L${cx + 30},${nutY} Z`, fill: 'var(--surface-2)', stroke: 'var(--sep-strong)', 'stroke-width': 1.5 }));
    const sp = (nutY - top - 74) / Math.max(1, n - 1);
    for (let i = 0; i < n; i++) pegs.push({ i, x: cx - 84, y: nutY - 44 - i * sp, post: cx - 14, sx: cx - 22 + i * 44 / Math.max(1, n - 1) });
  } else {
    const headW = n <= 4 ? 100 : 112, headX = cx - headW / 2;
    svg.appendChild(s('path', { d: `M${cx - 32},${nutY} L${headX},${top + 30} Q${headX + 4},${top} ${cx},${top + 4} Q${headX + headW - 4},${top} ${headX + headW},${top + 30} L${cx + 32},${nutY} Z`, fill: 'var(--surface-2)', stroke: 'var(--sep-strong)', 'stroke-width': 1.5 }));
    if (inst.head === 'classical') { svg.appendChild(s('rect', { x: cx - 26, y: top + 38, width: 14, height: 120, rx: 7, fill: 'var(--bg)' })); svg.appendChild(s('rect', { x: cx + 12, y: top + 38, width: 14, height: 120, rx: 7, fill: 'var(--bg)' })); }
    const left = Math.ceil(n / 2);
    for (let i = 0; i < n; i++) {
      const isLeft = i < left, k = isLeft ? left - 1 - i : i - left, count = isLeft ? left : n - left;
      const y = nutY - 46 - k * ((nutY - top - 96) / Math.max(1, count - 1));
      pegs.push({ i, x: isLeft ? headX - 42 : headX + headW + 42, y, post: isLeft ? headX + 16 : headX + headW - 16, sx: cx - 24 + i * 48 / Math.max(1, n - 1) });
    }
  }
  svg.appendChild(s('rect', { x: cx - 34, y: nutY - 4, width: 68, height: 8, rx: 3, fill: 'var(--label-3)' }));
  const fx = x => (lefty ? W - x : x);
  const r = inline && n > 4 ? 16 : 19;
  pegs.forEach(p => {
    svg.appendChild(s('line', { x1: fx(p.sx), y1: nutY, x2: fx(p.post), y2: p.y, stroke: 'var(--label-2)', 'stroke-width': .9 + (n - p.i) * .22 }));
    svg.appendChild(s('line', { x1: fx(p.post), y1: p.y, x2: fx(p.x), y2: p.y, stroke: 'var(--label-3)', 'stroke-width': 3, 'stroke-linecap': 'round' }));
    svg.appendChild(s('circle', { cx: fx(p.post), cy: p.y, r: 4.5, fill: 'var(--label-3)' }));
  });
  pegs.forEach(p => {
    const m = tuning.notes[p.i];
    const g = s('g', { class: 'peg', 'data-i': p.i, role: 'button', tabindex: 0, 'aria-label': 'Cuerda ' + (n - p.i) + ' ' + midiName(m) });
    g.appendChild(s('circle', { class: 'peg-bg', cx: fx(p.x), cy: p.y, r, fill: 'var(--surface-2)', stroke: 'var(--sep-strong)', 'stroke-width': 1.5 }));
    g.appendChild(s('text', { x: fx(p.x), y: p.y + 5, 'text-anchor': 'middle', 'font-size': r > 17 ? 14 : 12.5, 'font-weight': 700, fill: 'currentColor' }, noteName(m % 12, { flats: /♭/.test(tuning.name) })));
    g.addEventListener('click', () => onPick(p.i));
    g.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') onPick(p.i); });
    svg.appendChild(g);
  });
  return svg;
}

/* ======================= RTA ======================= */
const REF_CURVES = { flat: { name: 'Plana (ruido rosa)', z: [0, 0, 0, 0, 0] }, music: { name: 'Mezcla moderna', z: [3, 1, 0, -1.5, -4.5] }, voice: { name: 'Voz hablada', z: [-4, 1, 3, 1, -4] } };
const ADVICE = {
  low: { hi: 'Graves altos: retumba o «bombea». Recorta 2–4 dB entre 60 y 120 Hz, aleja el subwoofer o el bajo de las paredes y esquinas.', lo: 'Faltan graves: sonido delgado. Sube 2–3 dB alrededor de 80–100 Hz o revisa la fase entre subwoofer y altavoces.' },
  lowmid: { hi: 'Medios graves altos: sonido embarrado o «de caja». Recorta 2–3 dB en 250–400 Hz, sobre todo en guitarras acústicas y teclados.', lo: 'Faltan medios graves: falta calidez y cuerpo. Sube un poco en 200–300 Hz.' },
  mid: { hi: 'Medios altos: sonido nasal o de teléfono. Recorta en 800 Hz – 1,2 kHz.', lo: 'Faltan medios: las voces e instrumentos suenan lejanos. Sube 1–2 dB en 1 kHz.' },
  himid: { hi: 'Medios agudos altos: chillón y fatigante (zona típica de acoples). Recorta en 2,5–4 kHz.', lo: 'Falta presencia: la voz no se entiende. Sube 2 dB alrededor de 3 kHz.' },
  high: { hi: 'Agudos altos: sibilancias y brillo excesivo. Recorta en 6–10 kHz o usa un de-esser en la voz.', lo: 'Sonido opaco: sube un filtro shelving desde 8–10 kHz.' },
};
function rtaView() {
  const root = h('div');
  let mode = localStorage.getItem('tonica.rta.mode') || 'curve';
  let res = 3, avgMode = 'slow', weight = 'Z', ref = 'flat', frozen = false, source = 'mic', pink = null, snapshot = null, showNotes = true, cursor = null, tall = false;
  const canvas = h('canvas', { 'aria-label': 'Analizador de espectro en tiempo real' });
  const noSignal = h('div.rta-nosignal', { hidden: true }, h('div.semibold', 'Sin señal del micrófono'), h('div.small', { style: 'opacity:.75;margin:4px 0 10px' }, 'El sistema pausó el micrófono (por ejemplo, al salir de la app).'),
    h('button.btn.filled.sm', { type: 'button', onclick: () => { stop(); start(true); } }, ic('mic'), 'Reactivar'));
  const wrap = h('div.rta-canvas-wrap.rta-pro', canvas, noSignal);
  const zonesEl = h('div.zones');
  const adviceEl = h('div.advice');
  const gate = h('div.mic-gate', h('div.big-ic', ic('rta')), h('h3', { style: 'font-size:1.2em;margin-bottom:6px' }, 'Analizador en tiempo real'),
    h('p.small.muted', { style: 'line-height:1.45;max-width:340px;margin:0 auto 16px' }, 'Mide qué frecuencias están altas o bajas: graves, medios graves, medios, medios agudos y agudos. Usa el micrófono o la canción que estás reproduciendo.'),
    h('button.btn.filled', { type: 'button', onclick: () => start(true) }, ic('mic'), 'Empezar a medir'));
  const errEl = h('div.pad.mt-12.hidden');
  const freezeBtn = h('button.icon-btn.sm.filled', { type: 'button', 'aria-label': 'Congelar', onclick: () => { frozen = !frozen; freezeBtn.classList.toggle('on', frozen); } }, ic('snowflake'));
  const snapBtn = h('button.icon-btn.sm.filled', { type: 'button', 'aria-label': 'Guardar captura para comparar', onclick: () => {
    snapshot = snapshot ? null : { curve: live && live.slice(), bands: bLive && bLive.slice() };
    snapBtn.classList.toggle('on', !!snapshot); toast(snapshot ? 'Captura guardada: se muestra en verde para comparar' : 'Captura borrada', { icon: 'pin' });
  } }, ic('pin'));
  const tallBtn = h('button.icon-btn.sm.filled', { type: 'button', 'aria-label': 'Ampliar gráfico', onclick: () => { tall = !tall; wrap.classList.toggle('tall', tall); tallBtn.classList.toggle('on', tall); sizeDirty = true; } }, ic('grid'));
  const pinkBtn = h('button.chip.sm', { type: 'button', onclick: togglePink }, ic('noise'), 'Ruido rosa');
  const srcCh = chips([{ value: 'mic', label: 'Micrófono', icon: 'mic' }, { value: 'song', label: 'Canción', icon: 'note' }], source, v => { source = v; if (running) { stop(); start(); } });
  srcCh.style.padding = '0';
  const resChips = chips([{ value: 1, label: '1/1', sm: true }, { value: 3, label: '1/3', sm: true }, { value: 6, label: '1/6', sm: true }], res, v => { res = v; centers = bandCenters(res); bLive = bPeak = null; });
  resChips.style.padding = '0';
  const notesChip = h('button.chip.sm.on', { type: 'button', onclick: () => { showNotes = !showNotes; notesChip.classList.toggle('on', showNotes); } }, ic('notes'), 'Notas');
  const modeSeg = segmented([{ value: 'curve', label: 'Curva' }, { value: 'bands', label: 'Bandas' }], mode, v => { mode = v; localStorage.setItem('tonica.rta.mode', v); paintModeRow(); }, 'flush');
  modeSeg.style.width = '170px';
  const modeRow = h('div.flex.between.pad.mt-8', modeSeg, h('div', notesChip, resChips));
  function paintModeRow() { notesChip.hidden = mode !== 'curve'; resChips.hidden = mode !== 'bands'; }
  paintModeRow();
  root.append(
    h('div.flex.between.pad', { style: 'margin-bottom:10px;gap:8px' }, srcCh, h('div.flex', { style: 'gap:6px' }, tallBtn, freezeBtn, snapBtn)),
    gate, wrap, modeRow,
    h('p.small.muted.pad', { style: 'margin-top:6px' }, 'Toca o arrastra sobre el gráfico para leer la frecuencia, el nivel y la nota. Toca dos veces para quitar el cursor.'),
    h('div.zones-title.pad.mt-16', h('div.flex.between', h('div.semibold', 'Zonas de frecuencia'), h('button.chip.sm', { type: 'button', onclick: pickRef }, h('span.refl', REF_CURVES[ref].name), ic('chevD')))),
    zonesEl, adviceEl, errEl,
    h('div.pad.mt-16', h('div.card', h('div.flex.between', h('div', h('div.semibold', 'Ajustes de medición'), h('div.small.muted', 'Promedio y ponderación')), pinkBtn),
      h('div.mt-12', segmented([{ value: 'fast', label: 'Promedio rápido' }, { value: 'slow', label: 'Lento' }, { value: 'inf', label: 'Largo' }], avgMode, v => { avgMode = v; avgFrames = 0; }, 'flush')),
      h('div.mt-8', segmented([{ value: 'Z', label: 'Z (plana)' }, { value: 'A', label: 'Ponderación A' }, { value: 'C', label: 'C' }], weight, v => { weight = v; wtab = null; }, 'flush')),
      h('div.flex.wrap.mt-12', { style: 'gap:12px;font-size:.78em;color:var(--label-2)' },
        h('span.flex', { style: 'gap:5px' }, h('i.rta-key', { style: 'background:#fff' }), 'En vivo'), h('span.flex', { style: 'gap:5px' }, h('i.rta-key', { style: 'background:#2f6fe4' }), 'Picos'),
        h('span.flex', { style: 'gap:5px' }, h('i.rta-key', { style: 'background:#facc15' }), 'Promedio'), h('span.flex', { style: 'gap:5px' }, h('i.rta-key', { style: 'background:#4ade80' }), 'Captura')))),
    h('div.pad.mt-12', tip('El micrófono del teléfono no es de medición: úsalo como guía. Para afinar una sala, reproduce ruido rosa por los altavoces y mide desde el lugar del público.')));
  function pickRef() {
    const sh = sheet({ title: 'Curva de referencia', size: 'medium' });
    sh.setContent(h('div.group-wrap', { style: 'margin-top:6px' }, h('div.group', Object.entries(REF_CURVES).map(([k, v]) => row({ title: v.name, subtitle: k === 'flat' ? 'Para medir salas y equipos con ruido rosa' : k === 'music' ? 'Comparar mezclas de música actual' : 'Para micrófonos de voz y predicaciones', chevron: false, trailing: k === ref ? h('span.check', ic('check')) : null, onClick: () => { ref = k; root.querySelector('.refl').textContent = v.name; sh.close(); } })))));
  }
  function togglePink() {
    unlock();
    if (pink) { pink.stop(); pink = null; pinkBtn.classList.remove('on'); return; }
    pink = pinkNoise({ level: .2 }); pinkBtn.classList.add('on');
    toast('Ruido rosa activo: baja el volumen antes de subirlo poco a poco', { icon: 'warn', ms: 3500 });
  }

  // ---- cursor táctil
  let lastTap = 0;
  const setCursor = e => { const r = canvas.getBoundingClientRect(); cursor = clamp(e.clientX - r.left, P.l, P.r); };
  canvas.addEventListener('pointerdown', e => {
    const now = performance.now();
    if (now - lastTap < 300) { cursor = null; lastTap = 0; return; }
    lastTap = now; try { canvas.setPointerCapture(e.pointerId); } catch (x) { /* ok */ } setCursor(e);
  });
  canvas.addEventListener('pointermove', e => { if (e.buttons || e.pointerType === 'touch') { if (canvas.hasPointerCapture(e.pointerId)) setCursor(e); } });

  // ---- estado de medición
  let running = false, raf = 0, an = null, srcNode = null, spec = null, tbuf = null, usingMic = false, centers = bandCenters(3);
  let live = null, peak = null, avg = null, bLive = null, bPeak = null, avgFrames = 0, silentFrames = 0, lastZones = 0, lastT = 0;
  let rmsDb = -100, pkDb = -100, pkHold = -100, pkHoldT = 0, wtab = null, sizeDirty = true, plotFreqs = null, plotW = 0;
  const P = { l: 34, r: 0, t: 46, b: 0 };
  const DB_TOP = 0, DB_BOT = -100;

  let starting = false;
  async function start(fromBtn) {
    if (running || starting) return;
    if ((!granted() || settings.get('micMode') === 'ask') && !fromBtn && source === 'mic') { gate.hidden = false; wrap.style.display = 'none'; modeRow.hidden = true; return; }
    starting = true;
    try {
      const c = unlock();
      if (source === 'song') {
        const { player } = await import('../player.js');
        if (!player.song || !player.tapNode()) { toast('Abre una canción en Canciones para medirla', { icon: 'note' }); source = 'mic'; srcCh.set('mic'); }
        else { srcNode = player.tapNode(); usingMic = false; }
      }
      if (source === 'mic') { const m = await mic.open(); localStorage.setItem('tonica.mic', '1'); srcNode = m.source; usingMic = true; }
      an = c.createAnalyser(); an.fftSize = 8192; an.smoothingTimeConstant = 0; an.minDecibels = -140; an.maxDecibels = 0;
      srcNode.connect(an);
      spec = new Float32Array(an.frequencyBinCount); tbuf = new Float32Array(2048);
      gate.hidden = true; wrap.style.display = ''; modeRow.hidden = false; errEl.classList.add('hidden'); noSignal.hidden = true;
      running = true; silentFrames = 0; lastT = performance.now(); sizeDirty = true;
      loop();
    } catch (e) { errEl.classList.remove('hidden'); errEl.replaceChildren(tip(micErrorMsg(e), { warn: true })); gate.hidden = false; }
    finally { starting = false; }
  }
  function stop() {
    if (pink) { pink.stop(); pink = null; pinkBtn.classList.remove('on'); }
    if (!running) return;
    running = false; cancelAnimationFrame(raf);
    try { srcNode.disconnect(an); } catch (e) { /* ok */ }
    if (usingMic) mic.close();
    an = null;
  }

  const xOfF = f => P.l + (Math.log10(f / 20) / 3) * (P.r - P.l);
  const fOfX = x => 20 * Math.pow(1000, (x - P.l) / (P.r - P.l));
  const yOfDb = v => P.t + (DB_TOP - clamp(v, DB_BOT, DB_TOP)) / (DB_TOP - DB_BOT) * (P.b - P.t);
  const toP = d => Math.pow(10, d / 10), toDb = p => 10 * Math.log10(p + 1e-14);

  function resize() {
    const dpr = Math.min(2, devicePixelRatio || 1), W = canvas.clientWidth, H = canvas.clientHeight;
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    P.r = W - 10; P.b = H - 24;
    plotW = Math.max(60, Math.round((P.r - P.l) / 2));
    plotFreqs = Float32Array.from({ length: plotW }, (_, i) => 20 * Math.pow(1000, i / (plotW - 1)));
    live = peak = avg = null; wtab = null; sizeDirty = false;
  }
  function weightTable() {
    wtab = Float32Array.from(plotFreqs, f => weight === 'A' ? weightA(f) : weight === 'C' ? weightC(f) : 0);
  }
  function computeCurve() {
    const binHz = an.context.sampleRate / an.fftSize, nb = spec.length;
    const out = new Float32Array(plotW);
    for (let i = 0; i < plotW; i++) {
      const f = plotFreqs[i];
      const fLo = f * Math.pow(2, -1 / 24), fHi = f * Math.pow(2, 1 / 24); // ventana de 1/12 de octava
      const b0 = fLo / binHz, b1 = fHi / binHz;
      let v;
      if (b1 - b0 < 1.5) { // pocos bins: interpolación
        const b = f / binHz, k = Math.min(nb - 2, Math.floor(b)), t = b - k;
        v = toDb(toP(spec[k]) * (1 - t) + toP(spec[k + 1]) * t);
      } else {
        let p = 0, n = 0; for (let k = Math.ceil(b0); k <= Math.min(nb - 1, Math.floor(b1)); k++) { p += toP(spec[k]); n++; }
        v = toDb(p / Math.max(1, n));
      }
      out[i] = v + wtab[i];
    }
    // suavizado ligero entre puntos vecinos
    const sm = new Float32Array(plotW);
    for (let i = 0; i < plotW; i++) { let p = 0, w = 0; for (let k = -2; k <= 2; k++) { const j = i + k; if (j < 0 || j >= plotW) continue; const ww = 3 - Math.abs(k); p += toP(out[j]) * ww; w += ww; } sm[i] = toDb(p / w); }
    return sm;
  }
  function loop() {
    if (!running) return;
    raf = requestAnimationFrame(loop);
    if (sizeDirty || !plotFreqs || canvas.width !== Math.round(canvas.clientWidth * Math.min(2, devicePixelRatio || 1))) resize();
    if (!wtab) weightTable();
    const now = performance.now(), dt = Math.min(.1, (now - lastT) / 1000); lastT = now;
    if (!frozen) {
      an.getFloatFrequencyData(spec);
      an.getFloatTimeDomainData(tbuf);
      // medidores
      let s2 = 0, pk = 0; for (let i = 0; i < tbuf.length; i++) { const v = tbuf[i]; s2 += v * v; const a = Math.abs(v); if (a > pk) pk = a; }
      const r = 10 * Math.log10(s2 / tbuf.length + 1e-14), pd = 20 * Math.log10(pk + 1e-9);
      rmsDb += (r - rmsDb) * (r > rmsDb ? .5 : .12); pkDb = Math.max(pd, pkDb - 30 * dt);
      if (pd >= pkHold || now - pkHoldT > 1500) { pkHold = pd; pkHoldT = now; }
      // pérdida de señal (micrófono pausado por el sistema)
      let mx = -200; for (let i = 4; i < spec.length; i += 8) if (spec[i] > mx) mx = spec[i];
      if (usingMic && (mx <= -139 || !isFinite(mx))) { if (++silentFrames === 90) noSignal.hidden = false; }
      else { silentFrames = 0; if (!noSignal.hidden) noSignal.hidden = true; }
      // curva
      const cur = computeCurve();
      if (!live) { live = cur.slice(); peak = cur.slice(); avg = cur.slice(); avgFrames = 1; }
      const aAvg = avgMode === 'fast' ? .08 : avgMode === 'slow' ? .025 : 1 / Math.min(1800, ++avgFrames);
      for (let i = 0; i < plotW; i++) {
        const v = cur[i];
        live[i] += (v - live[i]) * (v > live[i] ? .55 : .22);
        peak[i] = Math.max(live[i], peak[i] - 9 * dt);
        avg[i] = toDb((1 - aAvg) * toP(avg[i]) + aAvg * toP(v));
      }
      // bandas
      const bands = bandsFromSpectrum(spec, an.context.sampleRate, centers, res, weight);
      if (!bLive || bLive.length !== bands.length) { bLive = bands.slice(); bPeak = bands.slice(); }
      for (let i = 0; i < bands.length; i++) { bLive[i] += (bands[i] - bLive[i]) * (bands[i] > bLive[i] ? .5 : .18); bPeak[i] = Math.max(bLive[i], bPeak[i] - 9 * dt); }
    }
    draw();
    if (now - lastZones > 250) { lastZones = now; analyze(); }
  }
  function draw() {
    const g = canvas.getContext('2d'), dpr = canvas.width / canvas.clientWidth, W = canvas.clientWidth, H = canvas.clientHeight;
    g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H);
    g.font = '10px -apple-system, system-ui, sans-serif';
    // medidores (arriba)
    const mL = P.l, mR = P.r - 48, mx = v => mL + (clamp(v, -80, 0) + 80) / 80 * (mR - mL);
    g.fillStyle = 'rgba(255,255,255,.08)'; g.fillRect(mL, 8, mR - mL, 7); g.fillRect(mL, 18, mR - mL, 7);
    const grad = g.createLinearGradient(mL, 0, mR, 0); grad.addColorStop(0, '#22c55e'); grad.addColorStop(.75, '#a3e635'); grad.addColorStop(.9, '#facc15'); grad.addColorStop(1, '#ef4444');
    g.fillStyle = grad; g.fillRect(mL, 8, mx(rmsDb) - mL, 7);
    g.globalAlpha = .75; g.fillRect(mL, 18, mx(pkDb) - mL, 7); g.globalAlpha = 1;
    g.fillStyle = '#fff'; g.fillRect(mx(pkHold) - 1, 17, 2, 9);
    g.fillStyle = 'rgba(255,255,255,.55)'; g.textAlign = 'right';
    g.fillText('RMS', mL - 4, 15); g.fillText('PICO', mL - 4, 25);
    g.textAlign = 'center';
    for (let d = -80; d <= 0; d += 20) g.fillText(String(d), mx(d), 37);
    g.textAlign = 'left'; g.fillStyle = '#fff'; g.font = '600 10px -apple-system, system-ui, sans-serif';
    g.fillText(Math.max(-99, rmsDb).toFixed(0) + ' dB', mR + 6, 15); g.fillStyle = 'rgba(255,255,255,.7)'; g.fillText(Math.max(-99, pkHold).toFixed(0) + ' dB', mR + 6, 25);
    g.font = '10px -apple-system, system-ui, sans-serif';
    // rejilla
    g.strokeStyle = 'rgba(255,255,255,.07)'; g.lineWidth = 1; g.fillStyle = 'rgba(255,255,255,.45)';
    for (let d = DB_TOP - 10; d >= DB_BOT; d -= 10) { const y = Math.round(yOfDb(d)) + .5; g.beginPath(); g.moveTo(P.l, y); g.lineTo(P.r, y); g.stroke(); g.textAlign = 'right'; g.fillText(String(d), P.l - 5, y + 3); }
    const FL = (P.r - P.l) > 560 ? [32, 50, 80, 125, 200, 320, 500, 800, 1200, 2000, 3200, 5000, 8000, 12000] : [32, 63, 125, 250, 500, 1000, 2000, 4000, 8000, 16000];
    g.textAlign = 'center';
    for (const f of FL) { const x = Math.round(xOfF(f)) + .5; g.beginPath(); g.moveTo(x, P.t); g.lineTo(x, P.b); g.stroke(); g.fillText(fmtHz(f).replace(' ', ''), x, H - 8); }
    if (mode === 'curve') {
      if (showNotes) {
        g.fillStyle = 'rgba(160,190,255,.55)'; g.strokeStyle = 'rgba(120,160,255,.10)';
        for (let o = 1; o <= 8; o++) { const f = 440 * Math.pow(2, (12 * (o + 1) - 69) / 12) * (settings.get('refA') / 440); const x = Math.round(xOfF(f)) + .5; g.beginPath(); g.moveTo(x, P.t + 12); g.lineTo(x, P.b); g.stroke(); g.fillText(noteName(0) + o, x, P.t + 9); }
      }
      if (live) {
        const xs = i => P.l + i / (plotW - 1) * (P.r - P.l);
        // picos (área)
        const pg = g.createLinearGradient(0, P.t, 0, P.b); pg.addColorStop(0, 'rgba(47,111,228,.85)'); pg.addColorStop(1, 'rgba(20,50,120,.35)');
        g.beginPath(); g.moveTo(P.l, P.b); for (let i = 0; i < plotW; i++) g.lineTo(xs(i), yOfDb(peak[i])); g.lineTo(P.r, P.b); g.closePath(); g.fillStyle = pg; g.fill();
        // vivo (relleno suave)
        const lg = g.createLinearGradient(0, P.t, 0, P.b); lg.addColorStop(0, 'rgba(60,214,226,.35)'); lg.addColorStop(1, 'rgba(60,214,226,.04)');
        g.beginPath(); g.moveTo(P.l, P.b); for (let i = 0; i < plotW; i++) g.lineTo(xs(i), yOfDb(live[i])); g.lineTo(P.r, P.b); g.closePath(); g.fillStyle = lg; g.fill();
        const line = (arr, color, w, dash) => { g.beginPath(); for (let i = 0; i < plotW; i++) { const y = yOfDb(arr[i]); i ? g.lineTo(xs(i), y) : g.moveTo(xs(i), y); } g.strokeStyle = color; g.lineWidth = w; g.setLineDash(dash || []); g.lineJoin = 'round'; g.stroke(); g.setLineDash([]); };
        if (snapshot && snapshot.curve && snapshot.curve.length === plotW) line(snapshot.curve, '#4ade80', 1.4, [5, 4]);
        line(avg, '#facc15', 1.4);
        line(live, '#ffffff', 1.8);
      }
    } else if (bLive) {
      const n = bLive.length, bw = (P.r - P.l) / n;
      const zc = ['#FF6B3D', '#FFB020', '#34C759', '#32ADE6', '#AF52DE'];
      for (let i = 0; i < n; i++) {
        const zi = ZONES.indexOf(zoneOf(centers[i]));
        const x = P.l + i * bw + bw * .12, w = bw * .76, y = yOfDb(bLive[i]);
        const bg = g.createLinearGradient(0, y, 0, P.b); bg.addColorStop(0, zc[zi]); bg.addColorStop(1, zc[zi] + '55');
        g.fillStyle = bg; roundRect(g, x, y, w, P.b - y, Math.min(3, w / 3)); g.fill();
        g.fillStyle = '#fff'; g.fillRect(x, yOfDb(bPeak[i]) - 1, w, 2);
      }
      if (snapshot && snapshot.bands && snapshot.bands.length === n) {
        g.beginPath(); snapshot.bands.forEach((v, i) => { const x = P.l + i * bw + bw / 2, y = yOfDb(v); i ? g.lineTo(x, y) : g.moveTo(x, y); });
        g.strokeStyle = '#4ade80'; g.lineWidth = 1.6; g.setLineDash([5, 4]); g.stroke(); g.setLineDash([]);
      }
    }
    // cursor
    if (cursor != null) {
      const f = fOfX(cursor);
      let v;
      if (mode === 'curve' && live) v = live[Math.round((cursor - P.l) / (P.r - P.l) * (plotW - 1))];
      else if (bLive) { const n = bLive.length, i = clamp(Math.floor((cursor - P.l) / ((P.r - P.l) / n)), 0, n - 1); v = bLive[i]; }
      g.strokeStyle = '#ff3b5c'; g.lineWidth = 1.2; g.setLineDash([4, 4]); g.beginPath(); g.moveTo(cursor + .5, P.t); g.lineTo(cursor + .5, P.b); g.stroke(); g.setLineDash([]);
      if (v != null) { g.fillStyle = '#ff3b5c'; g.beginPath(); g.arc(cursor, yOfDb(v), 4, 0, Math.PI * 2); g.fill(); }
      const m = freqToMidi(f), mi = Math.round(m), nt = midiName(mi) + (Math.abs(m - mi) > .05 ? ` ${m - mi > 0 ? '+' : ''}${Math.round((m - mi) * 100)}¢` : '');
      const txt1 = (f >= 1000 ? (f / 1000).toFixed(2) + ' kHz' : f.toFixed(0) + ' Hz'), txt2 = (v != null ? v.toFixed(0) : '–') + ' dB · ' + nt;
      g.font = '600 11px -apple-system, system-ui, sans-serif';
      const bwid = Math.max(g.measureText(txt1).width, g.measureText(txt2).width) + 16;
      const bx = cursor + 8 + bwid > P.r ? cursor - 8 - bwid : cursor + 8, by = P.t + 16;
      g.fillStyle = 'rgba(10,14,24,.88)'; g.strokeStyle = '#ff3b5c'; g.lineWidth = 1;
      roundRect(g, bx, by, bwid, 34, 6); g.fill(); g.stroke();
      g.fillStyle = '#fff'; g.textAlign = 'left'; g.fillText(txt1, bx + 8, by + 14); g.fillStyle = 'rgba(255,255,255,.75)'; g.font = '10.5px -apple-system, system-ui, sans-serif'; g.fillText(txt2, bx + 8, by + 27);
    }
    if (frozen) { g.fillStyle = 'rgba(255,255,255,.7)'; g.textAlign = 'left'; g.font = '600 10px -apple-system, system-ui, sans-serif'; g.fillText('CONGELADO', P.l + 4, P.t + 22); }
  }
  // zonas (se actualizan 4 veces por segundo, sin reconstruir el DOM)
  const zoneEls = ZONES.map(zn => {
    const v = h('div.zv', '—'), st = h('div.zs', '·');
    const el = h('div.zone', { style: `--zc:${zn.color}` }, h('div.zn', zn.name), v, st, h('div.zr', zn.label));
    zonesEl.appendChild(el); return { el, v, st };
  });
  let zoneSm = null, lastAdvice = '';
  function analyze() {
    if (!bLive) return;
    const third = bandsFromSpectrum(spec, an.context.sampleRate, THIRD_OCT, 3, weight);
    const z = ZONES.map(zn => { const idx = THIRD_OCT.map((c, i) => c >= zn.range[0] && c < zn.range[1] ? i : -1).filter(i => i >= 0); return toDb(idx.reduce((s, i) => s + toP(third[i]), 0) / Math.max(1, idx.length)); });
    if (!zoneSm) zoneSm = z.slice(); else z.forEach((v, i) => { zoneSm[i] += (v - zoneSm[i]) * .25; });
    const mean = zoneSm.reduce((a, b) => a + b) / zoneSm.length;
    const curve = REF_CURVES[ref].z;
    const total = toDb(third.reduce((s, v) => s + toP(v), 0));
    const signal = total > -80;
    const rel = zoneSm.map((v, i) => v - mean - curve[i]);
    ZONES.forEach((zn, i) => {
      const st = !signal ? '' : rel[i] > 3 ? 'hi' : rel[i] < -3 ? 'lo' : 'ok';
      const E = zoneEls[i];
      E.el.className = 'zone' + (st ? ' ' + st : '');
      E.v.textContent = signal ? (rel[i] > 0 ? '+' : '') + rel[i].toFixed(1) : '—';
      E.st.textContent = st === 'hi' ? 'Alto' : st === 'lo' ? 'Bajo' : st === 'ok' ? 'Bien' : '·';
    });
    const items = [];
    if (!signal) items.push(['var(--label-3)', 'Esperando señal… haz sonar música, tu instrumento o el ruido rosa.']);
    else {
      ZONES.forEach((zn, i) => { if (rel[i] > 3) items.push([zn.color, ADVICE[zn.id].hi]); else if (rel[i] < -3) items.push([zn.color, ADVICE[zn.id].lo]); });
      for (let i = 2; i < third.length - 2; i++) {
        const nb = (third[i - 2] + third[i - 1] + third[i + 1] + third[i + 2]) / 4;
        if (third[i] - nb > 9 && third[i] > total - 25) items.push([zoneOf(THIRD_OCT[i]).color, `Pico en ${fmtHz(THIRD_OCT[i])}Hz (+${(third[i] - nb).toFixed(0)} dB sobre sus vecinas): posible resonancia o acople. Recórtalo con un EQ estrecho (Q alto).`]);
      }
      if (!items.length) items.push(['var(--green)', 'Respuesta equilibrada respecto a la curva elegida. ¡Buen sonido!']);
    }
    const key = items.slice(0, 5).map(x => x[1]).join('|');
    if (key !== lastAdvice) { lastAdvice = key; adviceEl.replaceChildren(...items.slice(0, 5).map(([c, t]) => h('div.adv', h('i', { style: `--zc:${c}` }), h('span', t)))); }
  }
  return { el: root, start: () => start(false), stop };
}
function roundRect(g, x, y, w, hh, r) { g.beginPath(); g.moveTo(x + r, y); g.lineTo(x + w - r, y); g.quadraticCurveTo(x + w, y, x + w, y + r); g.lineTo(x + w, y + hh); g.lineTo(x, y + hh); g.lineTo(x, y + r); g.quadraticCurveTo(x, y, x + r, y); g.closePath(); }
