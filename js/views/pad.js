// Pantalla del Pad: colchón por tonalidad, cuadrícula de muestras, salida y grabación.
import { h, ic, segmented, chips, slider, sheet, toast, tip, onLongPress, pickFile, saveFile, confirmDialog, row, fmtTime } from '../ui.js';
import { bus, settings } from '../store.js';
import { noteName } from '../theory.js';
import { unlock } from '../audio.js';
import { pad, PRESETS, VOICINGS, BUILTIN, CELL_COLORS, extFor } from '../pad.js';

const stepper = (value, { min, max, step = 1, fmt = v => v, onChange }) => {
  const val = h('span.semibold.tnum', { style: 'min-width:48px;text-align:center' }, fmt(value));
  const set = v => { value = Math.max(min, Math.min(max, v)); val.textContent = fmt(value); onChange(value); };
  return h('div.flex', { style: 'gap:6px' }, h('button.icon-btn.sm.filled', { type: 'button', 'aria-label': 'Menos', onclick: () => set(value - step) }, ic('minus')), val, h('button.icon-btn.sm.filled', { type: 'button', 'aria-label': 'Más', onclick: () => set(value + step) }, ic('plus')));
};

/* ---------- Controles de equipo: perilla, botón con LED, pantalla ---------- */
// Perilla: se gira deslizando el dedo hacia arriba/abajo (o a los lados). Con teclado: flechas.
export function knob({ label, value, min = 0, max = 1, fmt, onInput }) {
  const C = 32, R = 25, A0 = -135, A1 = 135;
  const xy = (deg, r) => { const a = (deg - 90) * Math.PI / 180; return [C + r * Math.cos(a), C + r * Math.sin(a)]; };
  const arc = (a0, a1, r) => { const [x0, y0] = xy(a0, r), [x1, y1] = xy(a1, r); return `M${x0.toFixed(2)} ${y0.toFixed(2)} A${r} ${r} 0 ${a1 - a0 > 180 ? 1 : 0} 1 ${x1.toFixed(2)} ${y1.toFixed(2)}`; };
  let ticks = ''; for (let i = 0; i <= 10; i++) { const a = A0 + i * 27, [x0, y0] = xy(a, 29.5), [x1, y1] = xy(a, i % 5 ? 31 : 32); ticks += `<line x1="${x0.toFixed(2)}" y1="${y0.toFixed(2)}" x2="${x1.toFixed(2)}" y2="${y1.toFixed(2)}"/>`; }
  const dial = h('div.kn-dial', { html: `<svg viewBox="0 0 64 64" aria-hidden="true"><g class="kn-ticks">${ticks}</g><path class="kn-track" d="${arc(A0, A1, R)}"/><path class="kn-arc" d=""/></svg>` }, h('div.kn-cap', h('div.kn-rot')));
  const out = h('div.kn-out.tnum');
  const el = h('div.knob', { role: 'slider', tabindex: '0', 'aria-label': label, 'aria-valuemin': min, 'aria-valuemax': max }, dial, out, h('div.kn-label', label));
  const arcEl = dial.querySelector('.kn-arc'), rot = dial.querySelector('.kn-rot');
  const show = v => fmt ? fmt(v) : Math.round((v - min) / (max - min) * 100);
  const paint = () => {
    const t = (value - min) / (max - min), a = A0 + t * (A1 - A0);
    arcEl.setAttribute('d', t > .004 ? arc(A0, a, R) : ''); rot.style.transform = `rotate(${a}deg)`;
    out.textContent = show(value); el.setAttribute('aria-valuenow', value.toFixed(2)); el.setAttribute('aria-valuetext', String(show(value)));
  };
  const set = v => { const nv = Math.max(min, Math.min(max, v)); if (nv === value) return; value = nv; paint(); onInput(value); };
  let drag = null;
  el.addEventListener('pointerdown', e => { e.preventDefault(); el.setPointerCapture(e.pointerId); drag = { x: e.clientX, y: e.clientY, v: value }; el.classList.add('turning'); });
  el.addEventListener('pointermove', e => { if (!drag) return; set(drag.v + ((drag.y - e.clientY) + (e.clientX - drag.x) * .6) / 170 * (max - min)); });
  const end = () => { drag = null; el.classList.remove('turning'); };
  el.addEventListener('pointerup', end); el.addEventListener('pointercancel', end);
  el.addEventListener('keydown', e => { const st = (max - min) / 20; if (e.key === 'ArrowUp' || e.key === 'ArrowRight') { set(value + st); e.preventDefault(); } if (e.key === 'ArrowDown' || e.key === 'ArrowLeft') { set(value - st); e.preventDefault(); } });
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
function hwStep(label, value, { min, max, step = 1, fmt = v => v, onChange }) {
  const val = h('span.hs-val.tnum', fmt(value));
  const set = v => { value = Math.max(min, Math.min(max, v)); val.textContent = fmt(value); onChange(value); };
  return h('div.hw-step', h('span.hs-l', label), h('button.hw-btn.sq', { type: 'button', 'aria-label': label + ' menos', onclick: () => set(value - step) }, ic('minus')), val, h('button.hw-btn.sq', { type: 'button', 'aria-label': label + ' más', onclick: () => set(value + step) }, ic('plus')));
}
const keyColor = k => `hsl(${(k * 7 % 12) * 30} 88% 62%)`; // un color por nota, en el orden del círculo de quintas

export function padView(ctx) {
  const cfg = pad.cfg;
  const root = h('div.padview');
  const kn = k => noteName(k, { flats: [3, 8, 10].includes(k) });

  /* ====== Equipo 1: colchón ====== */
  const led1 = h('i.dev-led');
  const stopAmb = h('button.hw-btn.sm', { type: 'button', hidden: true, onclick: () => pad.stopAmbient() }, ic('stop'), h('span', 'Parar'));
  const lcdKey = h('div.lcd-big'), lcdL1 = h('div.lcd-line'), lcdL2 = h('div.lcd-line');
  const paintLcd = () => {
    lcdKey.textContent = pad.key != null ? kn(pad.key) : '—';
    lcdL1.textContent = PRESETS[cfg.preset].name.toUpperCase() + ' · ' + VOICINGS[cfg.voicing].name.toUpperCase();
    lcdL2.textContent = 'FUNDIDO ' + cfg.fade + ' s · OCTAVA ' + (cfg.octave > 0 ? '+' : '') + cfg.octave;
  };
  const keysEl = h('div.pad-keys');
  const keyBtns = [...Array(12).keys()].map(k => {
    const b = h('button.pad-key', { type: 'button', style: `--pc:${keyColor(k)}`, 'aria-label': 'Colchón en ' + noteName(k) }, h('span.pk-num', String(k + 1)), h('span.pk-n', kn(k)));
    b.addEventListener('pointerdown', e => { e.preventDefault(); unlock(); pad.playKey(k); });
    keysEl.appendChild(b); return b;
  });
  const set = (patch) => { pad.set(patch); paintLcd(); };
  const presetG = hwGroup(Object.entries(PRESETS).map(([k, v]) => ({ value: k, label: v.name })), cfg.preset, v => { set({ preset: v }); paintCustom(); if (v === 'custom' && !pad.hasCustomAmbient) pad.loadAmbient().then(b => { if (!b) toast('Carga o graba un colchón en Do para usar «Mi audio»', { icon: 'pad' }); }); }, 'g3');
  const voicingG = hwGroup(Object.entries(VOICINGS).map(([k, v]) => ({ value: k, label: v.name })), cfg.voicing, v => set({ voicing: v }), 'g4');
  const customRow = h('div.hw-group.g2.mt-8',
    h('button.hw-btn', { type: 'button', onclick: async () => { const f = await pickFile('audio/*'); if (f) { await pad.setAmbientAudio(f); toast('Colchón cargado', { icon: 'pad' }); } } }, ic('upload'), h('span', 'Cargar audio')),
    h('button.hw-btn', { type: 'button', onclick: () => recordSheet('Grabar colchón', blob => pad.setAmbientAudio(blob)) }, ic('record'), h('span', 'Grabar entrada')));
  const customHint = h('div.dev-hint', 'Usa un colchón en Do: Tónica lo lleva a las demás tonalidades.');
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
    h('div.hw-steps',
      hwStep('Fundido', cfg.fade, { min: 1, max: 12, fmt: v => v + ' s', onChange: v => set({ fade: v }) }),
      hwStep('Octava', cfg.octave, { min: -2, max: 1, fmt: v => (v > 0 ? '+' : '') + v, onChange: v => set({ octave: v }) }))));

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
    const s = sheet({ title: cell.sound || cell.custom ? 'Editar celda' : 'Agregar sonido', size: 'large', onClose: paintGrid });
    const draw = () => {
      const nameIn = h('input.field', { value: cell.name, placeholder: 'Nombre', oninput: e => pad.updateCell(cell, { name: e.target.value }) });
      s.setContent(h('div.pad.stack', { style: 'padding-bottom:24px' },
        nameIn,
        h('div', h('div.small.muted', 'Color'), h('div.flex.wrap.mt-8', { style: 'gap:10px' }, CELL_COLORS.map(c => h('button.swatch' + (cell.color === c ? '.on' : ''), { type: 'button', style: `background:${c};width:32px;height:32px`, 'aria-label': 'Color', onclick: () => { pad.updateCell(cell, { color: c }); draw(); } })))),
        h('div', h('div.small.muted', { style: 'margin-bottom:6px' }, 'Modo'), segmented([{ value: 'oneshot', label: 'Una vez' }, { value: 'loop', label: 'Bucle' }, { value: 'hold', label: 'Mantener' }], cell.mode, v => pad.updateCell(cell, { mode: v }), 'flush')),
        h('div', h('div.small.muted', 'Volumen'), slider({ min: 0, max: 1.4, step: .01, value: cell.vol, onInput: v => pad.updateCell(cell, { vol: v }) })),
        h('div.flex.between', h('span.small.muted', 'Tono (semitonos)'), stepper(cell.pitch || 0, { min: -12, max: 12, fmt: v => (v > 0 ? '+' : '') + v, onChange: v => pad.updateCell(cell, { pitch: v }) })),
        h('div', h('div.small.muted', { style: 'margin-bottom:8px' }, 'Sonidos incluidos'), h('div.chips.wrap', { style: 'padding:0' }, Object.entries(BUILTIN).map(([k, v]) => h('button.chip.sm' + (!cell.custom && cell.sound === k ? '.on' : ''), { type: 'button', onclick: () => { pad.setBuiltin(cell, k); unlock(); pad.trigger(cell); draw(); } }, v.name)))),
        h('div.btn-row', { style: 'padding:0' },
          h('button.btn.tinted', { type: 'button', onclick: async () => { const f = await pickFile('audio/*'); if (f) { await pad.setCellAudio(cell, f, f.name.replace(/\.[^.]+$/, '')); toast('Audio cargado', { icon: 'fileAudio' }); draw(); } } }, ic('upload'), 'Cargar audio'),
          h('button.btn.tinted', { type: 'button', onclick: () => recordSheet('Grabar en «' + (cell.name || 'celda') + '»', async blob => { await pad.setCellAudio(cell, blob, 'Grabación'); draw(); }) }, ic('record'), 'Grabar')),
        h('div.btn-row', { style: 'padding:0' },
          h('button.btn', { type: 'button', onclick: () => { unlock(); pad.trigger(cell); } }, ic('play'), 'Probar'),
          (cell.sound || cell.custom) ? h('button.btn.danger', { type: 'button', onclick: async () => { await pad.clearCell(cell); draw(); } }, ic('trash'), 'Vaciar') : null),
      ));
    };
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
