// Afinar: afinador de instrumentos y RTA (analizador de frecuencias en tiempo real).
import { h, ic, segmented, chips, sheet, row, toast, tip, slider, clamp } from '../ui.js';
import { scaffold } from '../app.js';
import { settings, bus } from '../store.js';
import { noteName, freqToMidi, midiToFreq, midiName } from '../theory.js';
import { TUNER_INSTRUMENTS, getTunerInstrument } from '../instruments.js';
import { mic, unlock, playNote, pinkNoise, engine } from '../audio.js';
import { PitchDetector, rms, median, bandCenters, bandsFromSpectrum, ZONES, zoneOf, fmtHz } from '../dsp.js';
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
  return {
    ...sc, title: 'Afinar',
    recent: null,
    update(p) { params = p || {}; if (p && p.modo && p.modo !== mode) setMode(p.modo); else if (p && (p.inst || p.tuning) && current && current.setInst) current.setInst(p.inst, p.tuning); },
    onShow() { visible = true; current && current.start(); },
    onHide() { visible = false; current && current.stop(); },
    destroy() { current && current.stop(); },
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
  const levelEl = h('div', { style: 'width:120px;height:6px;border-radius:3px;background:var(--fill-2);overflow:hidden', 'aria-label': 'Nivel del micrófono' }, levelBar);
  const sensRow = h('div.flex.mt-12', { style: 'justify-content:center;gap:8px;flex-wrap:wrap' },
    h('span.small.muted', 'Sensibilidad'),
    ...['baja', 'media', 'alta'].map(k => { const b = h('button.chip.sm' + (k === sens ? '.on' : ''), { type: 'button', onclick: () => { sens = k; localStorage.setItem('tonica.tuner.sens', k); sensRow.querySelectorAll('.chip').forEach(c => c.classList.toggle('on', c === b)); if (boost) boost.gain.value = SENS[k].gain; } }, k[0].toUpperCase() + k.slice(1)); return b; }),
    levelEl);
  const meta = h('div.chips', { style: 'justify-content:center;flex-wrap:wrap' }, instBtn, tunBtn, refBtn);
  const noteEl = h('div.tuner-note', '—');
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
  async function start(fromBtn) {
    if (running) return;
    if (!granted() && !fromBtn) { gate.hidden = false; tunerBox.style.opacity = .35; return; }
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
    }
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
    noteEl.replaceChildren(nm.replace(/[♯♭]/, ''), /[♯♭]/.test(nm) ? h('sup', nm.slice(-1)) : '', h('sub', String(Math.floor(Math.round(target) / 12) - 1)));
    centsEl.textContent = (cents > 0 ? '+' : '') + cents.toFixed(1) + ' cents';
    freqEl.textContent = freq.toFixed(2) + ' Hz → ' + midiToFreq(target, ref).toFixed(2) + ' Hz';
    needle.style.transform = `rotate(${clamp(cSmooth, -50, 50) * 1.1}deg)`;
    const inTune = Math.abs(cents) <= 4;
    root.classList.toggle('in-tune', inTune);
    statusEl.textContent = inTune ? '¡Afinado!' : Math.abs(cents) <= 12 ? (cents < 0 ? 'Un poco bajo · aprieta' : 'Un poco alto · afloja') : cents < 0 ? 'Bajo · aprieta la clavija' : 'Alto · afloja la clavija';
    statusEl.style.color = inTune ? 'var(--green)' : Math.abs(cents) <= 12 ? 'var(--orange)' : 'var(--red)';
    gauge.querySelector('.g-zone').setAttribute('fill', inTune ? 'var(--green)' : 'var(--fill-2)');
    if (idx != null) {
      head.querySelectorAll('.peg').forEach(p => p.classList.toggle('near', +p.dataset.i === idx));
      strBar.querySelectorAll('.str-btn').forEach((b, i) => b.classList.toggle('near', i === idx));
      if (inTune) { okTimer += dt; if (okTimer > 700 && !okStrings.has(idx)) { okStrings.add(idx); paintStrings(); if (okStrings.size === notes.length) toast('¡Instrumento afinado!', { icon: 'checkCircle' }); } }
      else okTimer = 0;
    }
  }
  function idle() {
    noteEl.textContent = '—'; centsEl.textContent = 'Toca una cuerda'; statusEl.textContent = ''; freqEl.textContent = '';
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
  const zone = s('path', { class: 'g-zone', d: arc(-4.4, 4.4, R) + ` L${pt(4.4, R - 7)[0]},${pt(4.4, R - 7)[1]}`, fill: 'var(--fill-2)' });
  svg.appendChild(s('path', { d: arc(-5.5, 5.5, R), stroke: 'color-mix(in srgb, var(--green) 55%, transparent)', 'stroke-width': 14, fill: 'none' }));
  svg.appendChild(zone);
  for (let c = -50; c <= 50; c += 5) {
    const a = c * 1.1, long = c % 25 === 0;
    const [x0, y0] = pt(a, R - 22), [x1, y1] = pt(a, R - (long ? 40 : 30));
    svg.appendChild(s('line', { x1: x0, y1: y0, x2: x1, y2: y1, stroke: 'var(--label-3)', 'stroke-width': long ? 2.5 : 1.5, 'stroke-linecap': 'round' }));
    if (long) { const [tx, ty] = pt(a, R - 56); svg.appendChild(s('text', { x: tx, y: ty + 4, 'text-anchor': 'middle', 'font-size': 13, fill: 'var(--label-2)', 'font-weight': 600 }, (c > 0 ? '+' : '') + c)); }
  }
  needle.appendChild(s('line', { x1: cx, y1: cy, x2: cx, y2: cy - R + 14, stroke: 'var(--accent)', 'stroke-width': 4, 'stroke-linecap': 'round' }));
  needle.appendChild(s('circle', { cx, cy, r: 9, fill: 'var(--accent)' }));
  svg.appendChild(needle);
  return h('div.gauge', svg);
}

function headstock(inst, tuning, onPick) {
  const n = tuning.notes.length;
  const lefty = settings.get('hand') === 'left';
  const W = 300, H = 230;
  const svg = s('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': 'Clavijero' });
  const inline = ['6', '4'].includes(inst.head);
  const cx = W / 2;
  const headW = inline ? 92 : n <= 4 ? 96 : 110, top = 18, nutY = H - 18;
  const headX = inline ? cx - 60 : cx - headW / 2;
  const shape = inline
    ? `M${cx - 20},${nutY} L${cx - 26},${top + 40} Q${cx - 30},${top} ${cx + 10},${top + 6} Q${cx + 60},${top + 14} ${cx + 40},${top + 60} L${cx + 22},${nutY} Z`
    : `M${cx - 32},${nutY} L${headX},${top + 28} Q${headX + 4},${top} ${cx},${top + 4} Q${headX + headW - 4},${top} ${headX + headW},${top + 28} L${cx + 32},${nutY} Z`;
  svg.appendChild(s('path', { d: shape, fill: 'var(--surface-2)', stroke: 'var(--sep-strong)', 'stroke-width': 1.5 }));
  if (inst.head === 'classical') { svg.appendChild(s('rect', { x: cx - 26, y: top + 36, width: 14, height: 120, rx: 7, fill: 'var(--bg)' })); svg.appendChild(s('rect', { x: cx + 12, y: top + 36, width: 14, height: 120, rx: 7, fill: 'var(--bg)' })); }
  svg.appendChild(s('rect', { x: cx - 34, y: nutY - 4, width: 68, height: 8, rx: 3, fill: 'var(--label-3)' }));
  // posiciones de clavijas
  const pegs = [];
  if (inline) {
    for (let i = 0; i < n; i++) { const y = nutY - 34 - i * ((nutY - top - 70) / Math.max(1, n - 1)); pegs.push({ i, x: cx - 70, y, side: -1, sx: cx - 14 + (i * 28 / Math.max(1, n - 1)) }); }
  } else {
    const left = Math.ceil(n / 2);
    for (let i = 0; i < n; i++) {
      const isLeft = i < left;
      const k = isLeft ? (left - 1 - i) : (i - left);
      const count = isLeft ? left : n - left;
      const y = nutY - 44 - k * ((nutY - top - 90) / Math.max(1, count - 1 || 1));
      pegs.push({ i, x: isLeft ? headX - 40 : headX + headW + 40, y, side: isLeft ? -1 : 1, sx: cx - 24 + (i * 48 / Math.max(1, n - 1)) });
    }
  }
  if (lefty) pegs.forEach(p => { p.x = W - p.x; p.side *= -1; p.sx = W - p.sx; });
  // cuerdas
  pegs.forEach(p => {
    const postX = p.side < 0 ? (inline ? cx - 10 : headX + 14) : headX + headW - 14;
    const px = inline ? (lefty ? W - (cx - 6) : cx - 6) : (lefty ? W - postX : postX);
    svg.appendChild(s('line', { x1: p.sx, y1: nutY, x2: px, y2: p.y, stroke: 'var(--label-2)', 'stroke-width': 1 + (n - p.i) * .25 }));
    svg.appendChild(s('circle', { cx: px, cy: p.y, r: 4.5, fill: 'var(--label-3)' }));
    svg.appendChild(s('line', { x1: px, y1: p.y, x2: p.x - p.side * 18, y2: p.y, stroke: 'var(--label-3)', 'stroke-width': 3 }));
  });
  pegs.forEach(p => {
    const m = tuning.notes[p.i];
    const g = s('g', { class: 'peg', 'data-i': p.i, role: 'button', tabindex: 0, 'aria-label': 'Cuerda ' + (n - p.i) + ' ' + midiName(m) });
    g.appendChild(s('circle', { class: 'peg-bg', cx: p.x, cy: p.y, r: 19, fill: 'var(--surface-2)', stroke: 'var(--sep-strong)', 'stroke-width': 1.5 }));
    const t = s('text', { x: p.x, y: p.y + 5, 'text-anchor': 'middle', 'font-size': 14, 'font-weight': 700, fill: 'currentColor' }, noteName(m % 12, { flats: /♭/.test(tuning.name) }));
    g.appendChild(t);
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
  let res = 3, avgMode = 'fast', weight = 'Z', ref = 'flat', frozen = false, source = 'mic', pink = null, snapshot = null;
  const canvas = h('canvas', { 'aria-label': 'Espectro en bandas' });
  const wrap = h('div.rta-canvas-wrap', canvas);
  const zonesEl = h('div.zones');
  const adviceEl = h('div.advice');
  const levelEl = h('span.pill-badge.tnum', '— dBFS');
  const gate = h('div.mic-gate', h('div.big-ic', ic('rta')), h('h3', { style: 'font-size:1.2em;margin-bottom:6px' }, 'Analizador en tiempo real'),
    h('p.small.muted', { style: 'line-height:1.45;max-width:340px;margin:0 auto 16px' }, 'Mide qué frecuencias están altas o bajas: graves, medios graves, medios, medios agudos y agudos. Usa el micrófono o la canción que estás reproduciendo.'),
    h('button.btn.filled', { type: 'button', onclick: () => start(true) }, ic('mic'), 'Empezar a medir'));
  const errEl = h('div.pad.mt-12.hidden');
  const freezeBtn = h('button.icon-btn.sm.filled', { type: 'button', 'aria-label': 'Congelar', onclick: () => { frozen = !frozen; freezeBtn.classList.toggle('on', frozen); } }, ic('snowflake'));
  const snapBtn = h('button.icon-btn.sm.filled', { type: 'button', 'aria-label': 'Guardar captura para comparar', onclick: () => { snapshot = snapshot ? null : smooth.slice(); snapBtn.classList.toggle('on', !!snapshot); toast(snapshot ? 'Captura guardada: se muestra como línea para comparar' : 'Captura borrada', { icon: 'pin' }); } }, ic('pin'));
  const pinkBtn = h('button.chip.sm', { type: 'button', onclick: togglePink }, ic('noise'), 'Ruido rosa');
  const srcCh = chips([{ value: 'mic', label: 'Micrófono', icon: 'mic' }, { value: 'song', label: 'Canción', icon: 'note' }], source, v => { source = v; if (running) { stop(); start(); } });
  root.append(
    h('div.flex.between.pad', { style: 'margin-bottom:10px' }, srcCh, h('div.flex', { style: 'gap:6px' }, freezeBtn, snapBtn)),
    gate, wrap,
    h('div.flex.between.pad.mt-8', h('div.chips', { style: 'padding:0' },
      ...[[1, '1/1'], [3, '1/3'], [6, '1/6']].map(([v, l]) => { const b = h('button.chip.sm' + (v === res ? '.on' : ''), { type: 'button', onclick: () => { res = v; centers = bandCenters(res); smooth = null; peaks = null; root.querySelectorAll('.resb').forEach(x => x.classList.toggle('on', x === b)); } }, l); b.classList.add('resb'); return b; })), levelEl),
    h('div.zones-title.pad.mt-16', h('div.flex.between', h('div.semibold', 'Zonas de frecuencia'), h('button.chip.sm', { type: 'button', onclick: pickRef }, h('span.refl', REF_CURVES[ref].name), ic('chevD')))),
    zonesEl, adviceEl, errEl,
    h('div.pad.mt-16', h('div.card', h('div.flex.between', h('div', h('div.semibold', 'Ajustes de medición'), h('div.small.muted', 'Promedio y ponderación')),
      pinkBtn),
      h('div.mt-12', segmented([{ value: 'fast', label: 'Rápido' }, { value: 'slow', label: 'Lento' }, { value: 'inf', label: 'Promedio largo' }], avgMode, v => { avgMode = v; }, 'flush')),
      h('div.mt-8', segmented([{ value: 'Z', label: 'Z (plana)' }, { value: 'A', label: 'Ponderación A' }, { value: 'C', label: 'C' }], weight, v => { weight = v; }, 'flush')))),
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

  let running = false, raf = 0, an = null, srcNode = null, spec = null, centers = bandCenters(3), smooth = null, peaks = null, zoneSm = null, frames = 0, usingMic = false;
  async function start(fromBtn) {
    if (running) return;
    if (!granted() && !fromBtn && source === 'mic') { gate.hidden = false; wrap.style.display = 'none'; return; }
    try {
      const c = unlock();
      if (source === 'song') {
        const { player } = await import('../player.js');
        if (!player.song) { toast('Abre una canción en Canciones para medirla', { icon: 'note' }); source = 'mic'; srcCh.set('mic'); }
        else { srcNode = player.tapNode(); usingMic = false; }
      }
      if (source === 'mic') { const m = await mic.open(); localStorage.setItem('tonica.mic', '1'); srcNode = m.source; usingMic = true; }
      an = c.createAnalyser(); an.fftSize = 16384; an.smoothingTimeConstant = 0; an.minDecibels = -140; an.maxDecibels = 0;
      srcNode.connect(an);
      spec = new Float32Array(an.frequencyBinCount);
      gate.hidden = true; wrap.style.display = ''; errEl.classList.add('hidden');
      running = true; loop();
    } catch (e) { errEl.classList.remove('hidden'); errEl.replaceChildren(tip(micErrorMsg(e), { warn: true })); gate.hidden = false; }
  }
  function stop() {
    if (pink) { pink.stop(); pink = null; pinkBtn.classList.remove('on'); }
    if (!running) return;
    running = false; cancelAnimationFrame(raf);
    try { srcNode.disconnect(an); } catch (e) { /* ok */ }
    if (usingMic) mic.close();
    an = null;
  }
  function loop() {
    if (!running) return;
    raf = requestAnimationFrame(loop);
    if (frozen) return;
    an.getFloatFrequencyData(spec);
    const bands = bandsFromSpectrum(spec, an.context.sampleRate, centers, res, weight);
    const a = avgMode === 'fast' ? .35 : avgMode === 'slow' ? .08 : 1 / Math.min(600, ++frames);
    if (!smooth || smooth.length !== bands.length) { smooth = bands.slice(); peaks = bands.slice(); frames = 1; }
    else for (let i = 0; i < bands.length; i++) {
      smooth[i] = 10 * Math.log10((1 - a) * Math.pow(10, smooth[i] / 10) + a * Math.pow(10, bands[i] / 10));
      peaks[i] = Math.max(smooth[i], peaks[i] - .25);
    }
    draw(); analyze();
  }
  function draw() {
    const dpr = Math.min(2, devicePixelRatio || 1);
    const W = canvas.clientWidth, H = canvas.clientHeight;
    if (canvas.width !== W * dpr) { canvas.width = W * dpr; canvas.height = H * dpr; }
    const g = canvas.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H);
    const cs = getComputedStyle(root);
    const lab2 = cs.getPropertyValue('--label-2'), sep = cs.getPropertyValue('--sep');
    const maxV = Math.max(...peaks);
    const top = Math.min(0, Math.ceil((maxV + 6) / 10) * 10), range = 60, bottom = top - range;
    const padL = 30, padB = 20, pw = W - padL - 6, ph = H - padB - 10;
    g.font = '10px -apple-system, system-ui, sans-serif'; g.fillStyle = lab2; g.strokeStyle = sep; g.lineWidth = 1;
    for (let d = 0; d <= range; d += 10) { const y = 10 + ph * d / range; g.beginPath(); g.moveTo(padL, y); g.lineTo(W - 6, y); g.stroke(); g.fillText(String(top - d), 2, y + 3); }
    const n = smooth.length, bw = pw / n;
    for (let i = 0; i < n; i++) {
      const z = zoneOf(centers[i]);
      const col = cs.getPropertyValue('--z-' + z.id).trim();
      const v = clamp((smooth[i] - bottom) / range, 0, 1), y = 10 + ph * (1 - v);
      g.fillStyle = col; g.globalAlpha = .9;
      const r = Math.min(3, bw / 4);
      roundRect(g, padL + i * bw + bw * .12, y, bw * .76, 10 + ph - y, r); g.fill();
      g.globalAlpha = 1;
      const pv = clamp((peaks[i] - bottom) / range, 0, 1), py = 10 + ph * (1 - pv);
      g.fillStyle = cs.getPropertyValue('--label').trim(); g.fillRect(padL + i * bw + bw * .12, py - 1, bw * .76, 2);
    }
    if (snapshot && snapshot.length === n) {
      g.strokeStyle = cs.getPropertyValue('--label').trim(); g.lineWidth = 2; g.setLineDash([4, 3]); g.beginPath();
      snapshot.forEach((v, i) => { const y = 10 + ph * (1 - clamp((v - bottom) / range, 0, 1)); const x = padL + i * bw + bw / 2; i ? g.lineTo(x, y) : g.moveTo(x, y); });
      g.stroke(); g.setLineDash([]);
    }
    g.fillStyle = lab2;
    const labels = [31.5, 63, 125, 250, 500, 1000, 2000, 4000, 8000, 16000];
    for (const f of labels) { const i = centers.findIndex(c => Math.abs(c - f) / f < .06); if (i >= 0) { const x = padL + i * bw + bw / 2; g.textAlign = 'center'; g.fillText(fmtHz(f).replace(' ', ''), x, H - 6); } }
    g.textAlign = 'left';
    const total = 10 * Math.log10(smooth.reduce((s, v) => s + Math.pow(10, v / 10), 0));
    levelEl.textContent = total.toFixed(0) + ' dBFS';
  }
  function analyze() {
    const z = ZONES.map(zn => {
      const idx = centers.map((c, i) => c >= zn.range[0] && c < zn.range[1] ? i : -1).filter(i => i >= 0);
      const p = idx.reduce((s, i) => s + Math.pow(10, smooth[i] / 10), 0) / Math.max(1, idx.length);
      return 10 * Math.log10(p + 1e-14);
    });
    if (!zoneSm) zoneSm = z.slice(); else z.forEach((v, i) => { zoneSm[i] += (v - zoneSm[i]) * .06; });
    const mean = zoneSm.reduce((a, b) => a + b) / zoneSm.length;
    const curve = REF_CURVES[ref].z;
    const total = 10 * Math.log10(smooth.reduce((s, v) => s + Math.pow(10, v / 10), 0));
    const signal = total > -75;
    const rel = zoneSm.map((v, i) => v - mean - curve[i]);
    zonesEl.replaceChildren(...ZONES.map((zn, i) => {
      const st = !signal ? '' : rel[i] > 3 ? 'hi' : rel[i] < -3 ? 'lo' : 'ok';
      return h('div.zone' + (st ? '.' + st : ''), { style: `--zc:${zn.color}` }, h('div.zn', zn.name), h('div.zv', signal ? (rel[i] > 0 ? '+' : '') + rel[i].toFixed(1) : '—'), h('div.zs', st === 'hi' ? 'Alto' : st === 'lo' ? 'Bajo' : st === 'ok' ? 'Bien' : '·'), h('div.zr', zn.label));
    }));
    if (!signal) { adviceEl.replaceChildren(h('div.adv', h('i', { style: '--zc:var(--label-3)' }), h('span.muted', 'Esperando señal… haz sonar música, tu instrumento o el ruido rosa.'))); return; }
    const items = [];
    ZONES.forEach((zn, i) => { if (rel[i] > 3) items.push([zn, ADVICE[zn.id].hi]); else if (rel[i] < -3) items.push([zn, ADVICE[zn.id].lo]); });
    // resonancias / posibles acoples
    for (let i = 2; i < smooth.length - 2; i++) {
      const nb = (smooth[i - 2] + smooth[i - 1] + smooth[i + 1] + smooth[i + 2]) / 4;
      if (smooth[i] - nb > 9 && smooth[i] > total - 25) items.push([zoneOf(centers[i]), `Pico en ${fmtHz(centers[i])}Hz (+${(smooth[i] - nb).toFixed(0)} dB sobre sus vecinas): posible resonancia o acople. Recórtalo con un EQ estrecho (Q alto).`]);
    }
    if (!items.length) items.push([{ color: 'var(--green)' }, 'Respuesta equilibrada respecto a la curva elegida. ¡Buen sonido!']);
    adviceEl.replaceChildren(...items.slice(0, 5).map(([zn, t]) => h('div.adv', h('i', { style: `--zc:${zn.color}` }), h('span', t))));
  }
  return { el: root, start: () => start(false), stop };
}
function roundRect(g, x, y, w, hh, r) { g.beginPath(); g.moveTo(x + r, y); g.lineTo(x + w - r, y); g.quadraticCurveTo(x + w, y, x + w, y + r); g.lineTo(x + w, y + hh); g.lineTo(x, y + hh); g.lineTo(x, y + r); g.quadraticCurveTo(x, y, x + r, y); g.closePath(); }
