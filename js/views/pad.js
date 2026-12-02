// Pantalla del Pad: colchón por tonalidad, cuadrícula de muestras, salida y grabación.
import { h, ic, segmented, chips, slider, sheet, toast, tip, onLongPress, pickFile, saveFile, confirmDialog, row, fmtTime } from '../ui.js';
import { bus, settings } from '../store.js';
import { noteName } from '../theory.js';
import { unlock } from '../audio.js';
import { pad, PRESETS, VOICINGS, BUILTIN, CELL_COLORS, SOUND_CATS, REVERBS, DELAY_DIVS, extFor } from '../pad.js';

const stepper = (value, { min, max, step = 1, fmt = v => v, onChange }) => {
  const val = h('span.semibold.tnum', { style: 'min-width:48px;text-align:center' }, fmt(value));
  const set = v => { value = Math.max(min, Math.min(max, v)); val.textContent = fmt(value); onChange(value); };
  return h('div.flex', { style: 'gap:6px' }, h('button.icon-btn.sm.filled', { type: 'button', 'aria-label': 'Menos', onclick: () => set(value - step) }, ic('minus')), val, h('button.icon-btn.sm.filled', { type: 'button', 'aria-label': 'Más', onclick: () => set(value + step) }, ic('plus')));
};

/* ---------- Controles de equipo: perilla, botón con LED, pantalla ---------- */
// Perilla: se gira deslizando el dedo hacia arriba/abajo (o a los lados). Con teclado: flechas.
export function knob({ label, value, min = 0, max = 1, fmt, onInput, log = false, bipolar = false }) {
  const toT = v => log ? Math.log(v / min) / Math.log(max / min) : (v - min) / (max - min);
  const toV = t => log ? min * Math.pow(max / min, t) : min + t * (max - min);
  const C = 32, R = 25, A0 = -135, A1 = 135;
  const xy = (deg, r) => { const a = (deg - 90) * Math.PI / 180; return [C + r * Math.cos(a), C + r * Math.sin(a)]; };
  const arc = (a0, a1, r) => { const [x0, y0] = xy(a0, r), [x1, y1] = xy(a1, r); return `M${x0.toFixed(2)} ${y0.toFixed(2)} A${r} ${r} 0 ${a1 - a0 > 180 ? 1 : 0} 1 ${x1.toFixed(2)} ${y1.toFixed(2)}`; };
  let ticks = ''; for (let i = 0; i <= 10; i++) { const a = A0 + i * 27, [x0, y0] = xy(a, 29.5), [x1, y1] = xy(a, i % 5 ? 31 : 32); ticks += `<line x1="${x0.toFixed(2)}" y1="${y0.toFixed(2)}" x2="${x1.toFixed(2)}" y2="${y1.toFixed(2)}"/>`; }
  const dial = h('div.kn-dial', { html: `<svg viewBox="0 0 64 64" aria-hidden="true"><g class="kn-ticks">${ticks}</g><path class="kn-track" d="${arc(A0, A1, R)}"/><path class="kn-arc" d=""/></svg>` }, h('div.kn-cap', h('div.kn-rot')));
  const out = h('div.kn-out.tnum');
  const el = h('div.knob', { role: 'slider', tabindex: '0', 'aria-label': label, 'aria-valuemin': min, 'aria-valuemax': max }, dial, out, h('div.kn-label', label));
  const arcEl = dial.querySelector('.kn-arc'), rot = dial.querySelector('.kn-rot');
  const show = v => fmt ? fmt(v) : Math.round(toT(v) * 100);
  const paint = () => {
    const t = toT(value), a = A0 + t * (A1 - A0);
    if (bipolar) arcEl.setAttribute('d', Math.abs(a) > 1 ? arc(Math.min(0, a), Math.max(0, a), R) : ''); // desde el centro (0 dB)
    else arcEl.setAttribute('d', t > .004 ? arc(A0, a, R) : '');
    rot.style.transform = `rotate(${a}deg)`;
    out.textContent = show(value); el.setAttribute('aria-valuenow', value.toFixed(2)); el.setAttribute('aria-valuetext', String(show(value)));
  };
  const set = v => { const nv = Math.max(min, Math.min(max, v)); if (nv === value) return; value = nv; paint(); onInput(value); };
  let drag = null;
  el.addEventListener('pointerdown', e => { e.preventDefault(); try { el.setPointerCapture(e.pointerId); } catch (x) { /* ok */ } drag = { x: e.clientX, y: e.clientY, v: value }; el.classList.add('turning'); });
  el.addEventListener('pointermove', e => { if (!drag) return; set(toV(Math.max(0, Math.min(1, toT(drag.v) + ((drag.y - e.clientY) + (e.clientX - drag.x) * .6) / 170)))); });
  const end = () => { drag = null; el.classList.remove('turning'); };
  el.addEventListener('pointerup', end); el.addEventListener('pointercancel', end); el.addEventListener('lostpointercapture', end);
  el.addEventListener('keydown', e => { const d = e.key === 'ArrowUp' || e.key === 'ArrowRight' ? .05 : e.key === 'ArrowDown' || e.key === 'ArrowLeft' ? -.05 : 0; if (d) { set(toV(Math.max(0, Math.min(1, toT(value) + d)))); e.preventDefault(); } });
  el.addEventListener('dblclick', () => { if (el.dataset.def != null) set(+el.dataset.def); });
  paint();
  el.set = v => { value = v; paint(); };
  return el;
}
// Grupo de botones de equipo con LED (uno encendido a la vez)
function hwGroup(options, value, onChange, cls = '') {
  const el = h('div.hw-group' + (cls ? '.' + cls : ''));
  const btns = options.map(o => { const b = h('button.hw-btn', { type: 'button', onclick: () => { el.set(o.value); onChange(o.value); } }, h('i.led'), h('span', o.label)); b._v = o.value; return b; });
  el.append(...btns);
  el.set = v => btns.forEach(b => b.classList.toggle('on', b._v === v));
  el.set(value);
  return el;
}
function hwStep(label, value, { min, max, step = 1, values, fmt = v => v, onChange }) {
  const val = h('span.hs-val.tnum', fmt(value));
  const move = dir => {
    if (values) { let i = values.findIndex(x => x >= value); if (i < 0) i = values.length - 1; if (values[i] !== value && dir < 0) i++; return values[Math.max(0, Math.min(values.length - 1, i + dir))]; }
    return Math.max(min, Math.min(max, value + dir * step));
  };
  const set = v => { value = v; val.textContent = fmt(value); onChange(value); };
  const el = h('div.hw-step', h('span.hs-l', label), h('button.hw-btn.sq', { type: 'button', 'aria-label': label + ' menos', onclick: () => set(move(-1)) }, ic('minus')), val, h('button.hw-btn.sq', { type: 'button', 'aria-label': label + ' más', onclick: () => set(move(1)) }, ic('plus')));
  return el;
}
const keyColor = k => `hsl(${(k * 7 % 12) * 30} 88% 62%)`; // un color por nota, en el orden del círculo de quintas

export function padView(ctx) {
  const cfg = pad.cfg;
  const root = h('div.padview');
  const kn = k => noteName(k, { flats: [3, 8, 10].includes(k) });
  const fmtT = v => v < 1 ? Math.round(v * 1000) + ' ms' : (v < 10 && v % 1 ? v.toFixed(1) : Math.round(v)) + ' s';

  /* ====== Equipo 1: colchón ====== */
  const led1 = h('i.dev-led');
  const stopAmb = h('button.hw-btn.sm', { type: 'button', hidden: true, onclick: () => pad.stopAmbient() }, ic('stop'), h('span', 'Parar'));
  const lcdKey = h('div.lcd-big'), lcdL1 = h('div.lcd-line'), lcdL2 = h('div.lcd-line');
  const paintLcd = () => {
    lcdKey.textContent = pad.key != null ? kn(pad.key) : '—';
    lcdL1.textContent = PRESETS[cfg.preset].name.toUpperCase() + ' · ' + VOICINGS[cfg.voicing].name.toUpperCase();
    const mode = cfg.ambMode === 'press' ? 'MANTENER' : cfg.ambMode === 'timed' ? 'POR TIEMPO ' + fmtT(cfg.ambTime) : 'SOSTENIDO';
    lcdL2.textContent = mode + ' · OCT ' + (cfg.octave > 0 ? '+' : '') + cfg.octave;
  };
  const keysEl = h('div.pad-keys');
  const keyBtns = [...Array(12).keys()].map(k => {
    const b = h('button.pad-key', { type: 'button', style: `--pc:${keyColor(k)}`, 'aria-label': 'Colchón en ' + noteName(k) }, h('span.pk-num', String(k + 1)), h('span.pk-n', kn(k)));
    b.addEventListener('pointerdown', e => { e.preventDefault(); unlock(); pad.playKey(k); });
    const rel = () => pad.releaseKey(k); // en modo «Mantener» suena solo mientras lo tienes presionado
    b.addEventListener('pointerup', rel); b.addEventListener('pointercancel', rel); b.addEventListener('pointerleave', rel);
    keysEl.appendChild(b); return b;
  });
  const set = (patch) => { pad.set(patch); paintLcd(); };
  const presetG = hwGroup(Object.entries(PRESETS).map(([k, v]) => ({ value: k, label: v.name })), cfg.preset, v => { set({ preset: v }); paintCustom(); if (v === 'custom' && !pad.hasCustomAmbient) pad.loadAmbient().then(b => { if (!b) toast('Carga o graba un colchón en Do para usar «Mi audio»', { icon: 'pad' }); }); }, 'g3');
  const voicingG = hwGroup(Object.entries(VOICINGS).map(([k, v]) => ({ value: k, label: v.name })), cfg.voicing, v => set({ voicing: v }), 'g4');
  const customRow = h('div.hw-group.g2.mt-8',
    h('button.hw-btn', { type: 'button', onclick: async () => { const f = await pickFile('audio/*'); if (f) { await pad.setAmbientAudio(f); toast('Colchón cargado', { icon: 'pad' }); } } }, ic('upload'), h('span', 'Cargar audio')),
    h('button.hw-btn', { type: 'button', onclick: () => recordSheet('Grabar colchón', blob => pad.setAmbientAudio(blob)) }, ic('record'), h('span', 'Grabar entrada')));
  const customHint = h('div.dev-hint', 'Usa un colchón en Do: Tónica lo lleva a las demás tonalidades.');
  const MODE_HINT = { latch: 'Toca una nota y queda sonando; tócala otra vez para pararla.', press: 'Suena solo mientras mantienes presionado el pad.', timed: 'Suena el tiempo que elijas en «Duración» y se apaga sola con la salida.' };
  const modeHint = h('div.dev-hint');
  const durStep = hwStep('Duración', cfg.ambTime, { values: [1, 2, 3, 4, 5, 6, 8, 10, 12, 15, 20, 30, 45, 60, 90, 120], fmt: fmtT, onChange: v => set({ ambTime: v }) });
  const paintMode = () => { modeHint.textContent = MODE_HINT[cfg.ambMode]; durStep.classList.toggle('off', cfg.ambMode !== 'timed'); };
  const modeG = hwGroup([{ value: 'latch', label: 'Sostenido' }, { value: 'press', label: 'Mantener' }, { value: 'timed', label: 'Por tiempo' }], cfg.ambMode, v => { pad.stopAmbient(); set({ ambMode: v }); paintMode(); }, 'g3');
  const paintCustom = () => { customRow.hidden = customHint.hidden = cfg.preset !== 'custom'; };
  paintCustom();
  root.append(h('section.pad-device', { 'aria-label': 'Colchón' },
    h('div.dev-head', h('div.dev-brand', ic('logo'), h('span', 'TÓNICA'), h('b', 'PAD')), h('div.flex', { style: 'gap:8px;align-items:center' }, stopAmb, led1)),
    h('div.lcd', lcdKey, h('div.lcd-col', h('div.lcd-tag', 'COLCHÓN'), lcdL1, lcdL2)),
    h('div.knobs',
      knob({ label: 'Volumen', value: cfg.padVol, onInput: v => pad.set({ padVol: v }) }),
      knob({ label: 'Brillo', value: cfg.bright, onInput: v => pad.set({ bright: v }) }),
      knob({ label: 'Movimiento', value: cfg.motion, onInput: v => pad.set({ motion: v }) }),
      knob({ label: 'Reverb', value: cfg.reverb, onInput: v => pad.set({ reverb: v }) })),
    h('div.dev-well', keysEl),
    h('div.dev-label', 'Sonido'), presetG, customRow, customHint,
    h('div.dev-label', 'Acorde'), voicingG,
    h('div.dev-label', 'Disparo'), modeG, modeHint,
    h('div.knobs.k2',
      knob({ label: 'Graves', value: cfg.ambLow, min: -12, max: 12, bipolar: true, fmt: v => (v > 0 ? '+' : '') + Math.round(v), onInput: v => pad.set({ ambLow: v }) }),
      knob({ label: 'Agudos', value: cfg.ambHigh, min: -12, max: 12, bipolar: true, fmt: v => (v > 0 ? '+' : '') + Math.round(v), onInput: v => pad.set({ ambHigh: v }) }),
      knob({ label: 'Entrada', value: cfg.attack, min: .05, max: 12, log: true, fmt: fmtT, onInput: v => pad.set({ attack: v }) }),
      knob({ label: 'Salida', value: cfg.release, min: .1, max: 15, log: true, fmt: fmtT, onInput: v => pad.set({ release: v }) })),
    h('div.hw-steps',
      durStep,
      hwStep('Octava', cfg.octave, { min: -2, max: 1, fmt: v => (v > 0 ? '+' : '') + v, onChange: v => set({ octave: v }) }))));
  paintMode();

  /* ====== Equipo 2: muestras ====== */
  let editMode = false;
  const grid = h('div.pad-grid');
  const bankG = hwGroup(['A', 'B', 'C', 'D'].map((l, i) => ({ value: i, label: l })), cfg.bank, v => { pad.set({ bank: v }); paintGrid(); }, 'g4.bank');
  const editBtn = h('button.hw-btn.sm', { type: 'button', onclick: () => { editMode = !editMode; editBtn.classList.toggle('on', editMode); grid.classList.toggle('editing', editMode); hint.textContent = editMode ? 'Toca un pad para editarlo' : 'Toca para disparar · mantén presionado para editar'; } }, h('i.led'), ic('pencil'), h('span', 'Editar'));
  const gridBtn = h('button.hw-btn.sm', { type: 'button', 'aria-label': 'Tamaño de la cuadrícula', onclick: gridSheet }, ic('grid'), h('span', 'Cuadrícula'));
  const led2 = h('i.dev-led');
  const hint = h('div.dev-hint.center', 'Toca para disparar · mantén presionado para editar');
  function paintGrid() {
    const cells = pad.bankCells();
    grid.style.setProperty('--cols', cfg.cols);
    grid.dataset.size = cfg.size;
    grid.classList.toggle('dense', cfg.cols >= 5 || (cfg.cols >= 4 && cfg.size === 's'));
    grid.replaceChildren(...cells.map((cell, i) => {
      const empty = !cell.sound && !cell.custom;
      const r = Math.floor(i / cfg.cols), c = i % cfg.cols, num = (cfg.rows - 1 - r) * cfg.cols + c + 1; // se numera desde abajo, como en los controladores
      const el = h('button.pad-cell' + (empty ? '.empty' : ''), { type: 'button', style: `--pc:${cell.color}`, dataset: { id: cell.id }, 'aria-label': empty ? `Pad ${num} vacío: agregar sonido` : `Pad ${num}: ${cell.name}` },
        h('span.pc-num', 'PAD ' + num),
        empty ? h('span.pc-add', ic('plus')) : null,
        h('span.pc-name', empty ? 'Agregar' : cell.name),
        !empty ? h('span.pc-mode', ic(cell.mode === 'loop' ? 'repeat' : cell.mode === 'hold' ? 'hand' : 'play')) : null,
        cell.custom ? h('span.pc-tag', 'MI AUDIO') : null);
      el.addEventListener('pointerdown', e => {
        if (editMode || empty) return;
        e.preventDefault(); unlock();
        el.classList.remove('hit'); void el.offsetWidth; el.classList.add('hit'); setTimeout(() => el.classList.remove('hit'), 160);
        pad.trigger(cell, 'down');
      });
      const up = () => { if (!editMode && cell.mode === 'hold') pad.trigger(cell, 'up'); };
      el.addEventListener('pointerup', up); el.addEventListener('pointerleave', up); el.addEventListener('pointercancel', up);
      el.addEventListener('click', () => { if (editMode || empty) cellSheet(cell); });
      onLongPress(el, () => cellSheet(cell), 520);
      return el;
    }));
    paintPlaying();
  }
  function paintPlaying() {
    const playing = pad.playing;
    grid.querySelectorAll('.pad-cell').forEach(el => el.classList.toggle('playing', playing.has(el.dataset.id)));
    keyBtns.forEach((b, k) => b.classList.toggle('on', pad.key === k));
    stopAmb.hidden = pad.key == null;
    led1.classList.toggle('on', pad.key != null);
    led2.classList.toggle('on', playing.size > 0);
    led3.classList.toggle('rec', !!pad.recording);
    paintLcd(); paintOut();
  }
  root.append(h('section.pad-device', { 'aria-label': 'Muestras' },
    h('div.dev-head', h('div.dev-brand', h('span', 'MUESTRAS')), h('div.flex', { style: 'gap:8px;align-items:center' }, editBtn, gridBtn, led2)),
    h('div.bank-row', h('span.hs-l', 'Banco'), bankG),
    h('div.dev-well.mt-12', grid),
    hint));

  /* ====== Equipo 3: salida y grabación ====== */
  const led3 = h('i.dev-led');
  const outL1 = h('div.lcd-line'), outL2 = h('div.lcd-line'), outBig = h('div.lcd-big.sm');
  let recT0 = 0, recTimer = 0;
  function paintOut() {
    outBig.textContent = pad.recording ? '● ' + fmtTime((performance.now() - recT0) / 1000) : cfg.bpm + '';
    outBig.classList.toggle('rec', !!pad.recording);
    outL1.textContent = cfg.output === 'split' ? 'DIVIDIDA · I: PAD · D: CLIC' : 'ESTÉREO · PAD EN AMBOS LADOS';
    outL2.textContent = pad.recording ? 'GRABANDO LO QUE TOCAS' : 'BPM · CLIC ' + (cfg.clickOn ? 'ENCENDIDO' : 'APAGADO');
  }
  const recBtn = h('button.rec-btn', { type: 'button', 'aria-label': 'Grabar lo que toco', onclick: toggleRec }, h('i'));
  async function toggleRec() {
    if (pad.recording) {
      clearInterval(recTimer);
      const blob = await pad.stopPerformance();
      recBtn.classList.remove('on'); paintPlaying();
      if (blob && blob.size) {
        const url = URL.createObjectURL(blob);
        const s = sheet({ title: 'Grabación lista', size: 'medium', onClose: () => URL.revokeObjectURL(url) });
        s.setContent(h('div.pad', h('audio', { controls: true, src: url, style: 'width:100%' }), h('button.btn.filled.block.mt-12', { type: 'button', onclick: () => saveFile(blob, `Pad Tónica ${new Date().toLocaleString('es').replace(/[/:]/g, '-')}.${extFor(blob.type)}`) }, ic('download'), 'Guardar o compartir')));
      }
      return;
    }
    try {
      unlock(); pad.recordPerformance();
      recBtn.classList.add('on'); recT0 = performance.now();
      recTimer = setInterval(paintOut, 500); paintPlaying();
    } catch (e) { toast(e.message, { icon: 'warn' }); }
  }
  const outG = hwGroup([{ value: 'stereo', label: 'Estéreo' }, { value: 'split', label: 'Dividida' }], cfg.output, v => { pad.set({ output: v }); paintOut(); }, 'g2');
  const clickBtn = h('button.hw-btn' + (cfg.clickOn ? '.on' : ''), { type: 'button', onclick: () => { unlock(); pad.set({ clickOn: !cfg.clickOn }); clickBtn.classList.toggle('on', cfg.clickOn); paintOut(); } }, h('i.led'), h('span', 'Clic'));
  root.append(h('section.pad-device', { 'aria-label': 'Salida y grabación' },
    h('div.dev-head', h('div.dev-brand', h('span', 'SALIDA'), h('b', 'REC')), led3),
    h('div.lcd', outBig, h('div.lcd-col', h('div.lcd-tag', 'CONSOLA'), outL1, outL2)),
    h('div.hw-group.out-row', outG, clickBtn),
    h('div.out-ctrls',
      hwStep('Tempo', cfg.bpm, { min: 40, max: 220, fmt: v => v, onChange: v => { pad.set({ bpm: v }); paintOut(); } }),
      knob({ label: 'Master', value: cfg.master, min: 0, max: 1.2, onInput: v => pad.set({ master: v }) }),
      h('div.rec-wrap', recBtn, h('div.kn-label', 'Grabar')))));
  root.append(h('div.pad-tip', tip('<b>Estéreo</b>: cable del iPhone a la consola (adaptador de audífonos o interfaz USB). <b>Dividida</b>: cable Y de 3,5 mm a dos plugs: el izquierdo (pad) a la consola y el derecho (clic) a tus audífonos o in-ears. Para grabar una entrada (consola, instrumento) en un pad, conecta una interfaz de audio USB.', { icon: 'info' })));

  function cellSheet(cell) {
    const fx = () => pad.fx(cell);
    const s = sheet({ title: cell.sound || cell.custom ? 'Editar pad' : 'Agregar sonido', size: 'large', onClose: paintGrid, right: h('button.btn.plain', { type: 'button', onclick: () => { unlock(); pad.trigger(cell); } }, ic('play'), 'Probar') });
    const fmtS = v => v < 1 ? Math.round(v * 1000) + ' ms' : v.toFixed(v < 10 ? 1 : 0) + ' s';
    const fmtDb = v => (v > 0 ? '+' : '') + (Math.abs(v) < 10 ? v.toFixed(1) : Math.round(v)) + ' dB';
    const fmtHz = v => v >= 1000 ? (v / 1000).toFixed(v >= 10000 ? 0 : 1) + ' kHz' : Math.round(v) + ' Hz';
    // control deslizante con valor visible; «log» para frecuencias y tiempos
    const param = (label, { min, max, step = .01, value, fmt, log = false, onInput }) => {
      const out = h('span.prm-v.tnum', fmt(value));
      const toT = v => log ? Math.log(v / min) / Math.log(max / min) : v;
      const toV = t => log ? min * Math.pow(max / min, t) : t;
      const sl = slider({ min: log ? 0 : min, max: log ? 1 : max, step: log ? .001 : step, value: toT(value), label, onInput: x => { const v = toV(x); out.textContent = fmt(v); onInput(v); drawEq(); } });
      return h('div.prm', h('div.prm-h', h('span', label), out), sl);
    };
    const group = (title, ...kids) => h('div.prm-group', h('div.prm-title', title), ...kids);
    // curva del ecualizador (respuesta real de los filtros)
    const eqCanvas = h('canvas.eq-curve', { height: 96 });
    let oac = null;
    function drawEq() {
      const W = eqCanvas.clientWidth; if (!W) return;
      const dpr = Math.min(2, devicePixelRatio || 1), H = 96;
      if (eqCanvas.width !== W * dpr) { eqCanvas.width = W * dpr; eqCanvas.height = H * dpr; }
      const g = eqCanvas.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H);
      try { oac = oac || new (window.OfflineAudioContext || window.webkitOfflineAudioContext)(1, 128, 44100); } catch (e) { return; }
      const f = fx(), N = 160, fr = new Float32Array(N), mag = new Float32Array(N), ph = new Float32Array(N), tot = new Float32Array(N);
      for (let i = 0; i < N; i++) fr[i] = 20 * Math.pow(1000, i / (N - 1));
      [['highpass', f.hpf, 0, .707], ['lowshelf', 180, f.low, .707], ['peaking', 1000, f.mid, .9], ['highshelf', 5000, f.high, .707], ['lowpass', f.lpf, 0, .707]].forEach(([type, fq, gain, q]) => {
        const b = oac.createBiquadFilter(); b.type = type; b.frequency.value = fq; b.gain.value = gain; b.Q.value = q; b.getFrequencyResponse(fr, mag, ph);
        for (let i = 0; i < N; i++) tot[i] += 20 * Math.log10(Math.max(1e-4, mag[i]));
      });
      const cs = getComputedStyle(eqCanvas), acc = cs.getPropertyValue('--accent').trim() || '#FA2D48', lab = cs.getPropertyValue('--label-3').trim() || 'rgba(127,127,127,.4)';
      const y = db => H / 2 - Math.max(-18, Math.min(18, db)) / 18 * (H / 2 - 6), x = i => i / (N - 1) * W;
      g.strokeStyle = lab; g.lineWidth = 1; g.globalAlpha = .5;
      [100, 1000, 10000].forEach(hz => { const xx = Math.log(hz / 20) / Math.log(1000) * W; g.beginPath(); g.moveTo(xx, 0); g.lineTo(xx, H); g.stroke(); });
      g.beginPath(); g.moveTo(0, H / 2); g.lineTo(W, H / 2); g.stroke(); g.globalAlpha = 1;
      g.fillStyle = lab; g.font = '9px system-ui'; [['100', 100], ['1k', 1000], ['10k', 10000]].forEach(([t, hz]) => g.fillText(t, Math.log(hz / 20) / Math.log(1000) * W + 3, H - 4));
      g.beginPath(); for (let i = 0; i < N; i++) { const yy = y(tot[i]); i ? g.lineTo(x(i), yy) : g.moveTo(x(i), yy); }
      g.strokeStyle = acc; g.lineWidth = 2.2; g.stroke();
      g.lineTo(W, H / 2); g.lineTo(0, H / 2); g.closePath(); g.globalAlpha = .16; g.fillStyle = acc; g.fill(); g.globalAlpha = 1;
    }
    const draw = () => {
      const f = fx();
      const nameIn = h('input.field', { value: cell.name, placeholder: 'Nombre', oninput: e => pad.updateCell(cell, { name: e.target.value }) });
      const cats = SOUND_CATS.map(([cat, label]) => h('div.snd-cat', h('div.prm-sub', label), h('div.chips.wrap', { style: 'padding:0' },
        Object.entries(BUILTIN).filter(([, v]) => v.cat === cat).map(([k, v]) => h('button.chip.sm' + (!cell.custom && cell.sound === k ? '.on' : ''), { type: 'button', onclick: () => { pad.setBuiltin(cell, k); unlock(); pad.trigger(cell); draw(); } }, v.name)))));
      const dB = 20 * Math.log10(Math.max(.001, cell.vol / .9));
      const divs = Object.keys(DELAY_DIVS);
      s.setContent(h('div.pad.stack.cell-sheet', { style: 'padding-bottom:28px' },
        nameIn,
        h('div', h('div.flex.wrap', { style: 'gap:10px' }, CELL_COLORS.map(c => h('button.swatch' + (cell.color === c ? '.on' : ''), { type: 'button', style: `background:${c};width:30px;height:30px`, 'aria-label': 'Color', onclick: () => { pad.updateCell(cell, { color: c }); draw(); } })))),
        group('Sonido', ...cats,
          h('div.btn-row', { style: 'padding:0' },
            h('button.btn.tinted', { type: 'button', onclick: async () => { const fl = await pickFile('audio/*'); if (fl) { await pad.setCellAudio(cell, fl, fl.name.replace(/\.[^.]+$/, '')); toast('Audio cargado', { icon: 'fileAudio' }); draw(); } } }, ic('upload'), 'Cargar audio'),
            h('button.btn.tinted', { type: 'button', onclick: () => recordSheet('Grabar en «' + (cell.name || 'pad') + '»', async blob => { await pad.setCellAudio(cell, blob, 'Grabación'); draw(); }) }, ic('record'), 'Grabar'))),
        group('Disparo',
          segmented([{ value: 'oneshot', label: 'Una vez' }, { value: 'loop', label: 'Bucle' }, { value: 'hold', label: 'Mantener' }], cell.mode, v => pad.updateCell(cell, { mode: v }), 'flush'),
          h('div.flex.between', h('div', h('div', 'Al revés'), h('div.small.muted', 'Reproduce el sonido de atrás hacia adelante')), h('label.switch', h('input', { type: 'checkbox', checked: f.reverse, onchange: e => pad.setFx(cell, { reverse: e.target.checked }) }), h('span.sw-track'), h('span.sw-knob')))),
        group('Nivel y duración',
          param('Ganancia', { min: -30, max: 12, step: .5, value: Math.max(-30, Math.min(12, dB)), fmt: fmtDb, onInput: v => pad.updateCell(cell, { vol: .9 * Math.pow(10, v / 20) }) }),
          param('Entrada (ataque)', { min: 0, max: 2, step: .01, value: f.attack, fmt: v => v < .005 ? 'Inmediata' : fmtS(v), onInput: v => pad.setFx(cell, { attack: v }) }),
          param('Duración', { min: 0, max: 10, step: .05, value: f.length, fmt: v => v < .05 ? 'Completa' : fmtS(v), onInput: v => pad.setFx(cell, { length: v < .05 ? 0 : v }) }),
          param('Salida (desvanecer)', { min: .01, max: 4, value: Math.max(.01, f.release), log: true, fmt: fmtS, onInput: v => pad.setFx(cell, { release: v }) }),
          h('div.small.muted', 'Duración «Completa» deja sonar el audio entero. Si eliges un tiempo, se corta ahí con la salida que pongas.')),
        group('Tono y tempo',
          h('div.flex.between', h('span', 'Tono (semitonos)'), stepper(cell.pitch || 0, { min: -12, max: 12, fmt: v => (v > 0 ? '+' : '') + v, onChange: v => pad.updateCell(cell, { pitch: v }) })),
          param('Velocidad', { min: .5, max: 2, value: f.speed, log: true, fmt: v => '×' + v.toFixed(2), onInput: v => pad.setFx(cell, { speed: v }) }),
          h('div.flex.between', h('div', h('div', 'Tempo del pad'), h('div.small.muted', 'Lo siguen los loops, el delay y el clic')), stepper(cfg.bpm, { min: 40, max: 220, fmt: v => v + ' BPM', onChange: v => { pad.set({ bpm: v }); paintOut(); dlyInfo.textContent = delayInfo(); } }))),
        group('Ecualizador', eqCanvas,
          param('Graves', { min: -15, max: 15, step: .5, value: f.low, fmt: fmtDb, onInput: v => pad.setFx(cell, { low: v }) }),
          param('Medios', { min: -15, max: 15, step: .5, value: f.mid, fmt: fmtDb, onInput: v => pad.setFx(cell, { mid: v }) }),
          param('Agudos', { min: -15, max: 15, step: .5, value: f.high, fmt: fmtDb, onInput: v => pad.setFx(cell, { high: v }) }),
          param('Cortar graves (pasa-altos)', { min: 20, max: 2000, value: f.hpf, log: true, fmt: v => v < 22 ? 'Apagado' : fmtHz(v), onInput: v => pad.setFx(cell, { hpf: v }) }),
          param('Cortar agudos (pasa-bajos)', { min: 500, max: 20000, value: f.lpf, log: true, fmt: v => v > 19000 ? 'Apagado' : fmtHz(v), onInput: v => pad.setFx(cell, { lpf: v }) })),
        group('Reverb',
          segmented(Object.entries(REVERBS).map(([k, v]) => ({ value: k, label: v.name })), f.revType, v => pad.setFx(cell, { revType: v }), 'flush'),
          param('Cantidad', { min: 0, max: 1, value: f.rev, fmt: v => Math.round(v * 100) + ' %', onInput: v => pad.setFx(cell, { rev: v }) })),
        group('Delay (eco a tempo)',
          segmented(divs.map(d => ({ value: d, label: d })), f.dlyDiv, v => { pad.setFx(cell, { dlyDiv: v }); dlyInfo.textContent = delayInfo(); }, 'flush'),
          param('Cantidad', { min: 0, max: 1, value: f.dly, fmt: v => Math.round(v * 100) + ' %', onInput: v => pad.setFx(cell, { dly: v }) }),
          param('Repeticiones', { min: 0, max: .9, value: f.dlyFb, fmt: v => Math.round(v * 100) + ' %', onInput: v => pad.setFx(cell, { dlyFb: v }) }),
          dlyInfo),
        h('div.btn-row', { style: 'padding:0' },
          h('button.btn', { type: 'button', onclick: () => { pad.resetFx(cell); draw(); toast('Ajustes del pad restablecidos', { icon: 'undo' }); } }, ic('undo'), 'Restablecer'),
          (cell.sound || cell.custom) ? h('button.btn.danger', { type: 'button', onclick: async () => { await pad.clearCell(cell); draw(); } }, ic('trash'), 'Vaciar') : null),
      ));
      requestAnimationFrame(drawEq);
    };
    const delayInfo = () => { const f = fx(); const ms = Math.round(Math.min(2.9, DELAY_DIVS[f.dlyDiv] * 60 / cfg.bpm) * 1000); return `${f.dlyDiv} a ${cfg.bpm} BPM = ${ms} ms`; };
    const dlyInfo = h('div.small.muted', delayInfo());
    draw();
  }
  function gridSheet() {
    const s = sheet({ title: 'Cuadrícula', size: 'medium', onClose: paintGrid });
    const note = h('p.small.muted');
    const paintNote = () => { note.textContent = `${cfg.cols} × ${cfg.rows} = ${cfg.cols * cfg.rows} celdas por banco · 4 bancos (A–D).`; };
    paintNote();
    s.setContent(h('div.pad.stack', { style: 'padding-bottom:20px' },
      h('div.flex.between', h('span', 'Columnas'), stepper(cfg.cols, { min: 2, max: 6, onChange: v => { pad.set({ cols: v }); paintGrid(); paintNote(); } })),
      h('div.flex.between', h('span', 'Filas'), stepper(cfg.rows, { min: 2, max: 8, onChange: v => { pad.set({ rows: v }); paintGrid(); paintNote(); } })),
      h('div', h('div.small.muted', { style: 'margin-bottom:6px' }, 'Tamaño de las celdas'), segmented([{ value: 's', label: 'Pequeño' }, { value: 'm', label: 'Mediano' }, { value: 'l', label: 'Grande' }], cfg.size, v => { pad.set({ size: v }); paintGrid(); }, 'flush')),
      h('div.flex.between', h('div', h('div', 'Sincronizar bucles'), h('div.small.muted', 'Los bucles nuevos entran a tiempo con el que suena')), h('label.switch', h('input', { type: 'checkbox', checked: cfg.quantize, onchange: e => pad.set({ quantize: e.target.checked }) }), h('span.sw-track'), h('span.sw-knob'))),
      note,
      h('button.btn.danger.block', { type: 'button', onclick: async () => { if (await confirmDialog('¿Restablecer este banco?', 'Se borran los audios propios de sus celdas.', 'Restablecer', true)) { pad.resetBank(cfg.bank); paintGrid(); s.close(); } } }, ic('undo'), 'Restablecer banco ' + 'ABCD'[cfg.bank])));
  }
  function recordSheet(title, onDone) {
    let ctl = null, timer = 0;
    const meter = h('i', { style: 'display:block;height:100%;width:0;background:var(--green);border-radius:4px;transition:width 60ms' });
    const time = h('div.big-readout', { style: 'font-size:40px' }, '00:00');
    const btn = h('button.btn.filled.block', { type: 'button', style: 'height:56px' }, ic('record'), 'Empezar a grabar');
    const s = sheet({ title, size: 'medium', onClose: () => { if (ctl) ctl.stop(); clearInterval(timer); } });
    btn.onclick = async () => {
      if (!ctl) {
        try {
          unlock();
          ctl = await pad.recordInput({ maxSec: 60, onLevel: pk => { meter.style.width = Math.min(100, Math.sqrt(pk) * 120) + '%'; meter.style.background = pk > .9 ? 'var(--red)' : 'var(--green)'; } });
          const t0 = performance.now(); timer = setInterval(() => { time.textContent = fmtTime((performance.now() - t0) / 1000); }, 250);
          btn.replaceChildren(ic('stop'), 'Detener y guardar');
          ctl.done.then(async blob => { clearInterval(timer); const c = ctl; ctl = null; if (blob && blob.size > 1000) { await onDone(blob); toast('Grabación guardada', { icon: 'checkCircle' }); } s.close(); });
        } catch (e) { toast(e.message || 'No se pudo abrir la entrada', { icon: 'warn' }); }
      } else ctl.stop();
    };
    s.setContent(h('div.pad.stack', { style: 'padding-bottom:20px' }, time,
      h('div', { style: 'height:8px;border-radius:4px;background:var(--fill-2);overflow:hidden' }, meter), btn,
      h('p.small.muted', 'Graba desde el micrófono o desde la entrada conectada (interfaz USB, consola). Máximo 60 segundos.')));
  }
  paintGrid();
  // los oyentes se quitan solos cuando la vista ya no está en pantalla
  const off = bus.on('pad', () => { if (!root.isConnected && root._mounted) { off(); return; } paintPlaying(); });
  const offN = bus.on('notation', () => { if (!root.isConnected && root._mounted) { offN(); return; } keyBtns.forEach((b, k) => { b.querySelector('.pk-n').textContent = noteName(k, { flats: [3, 8, 10].includes(k) }); }); });
  requestAnimationFrame(() => { root._mounted = true; });
  paintPlaying();
  return root;
}
