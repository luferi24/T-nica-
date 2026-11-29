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

export function padView(ctx) {
  const cfg = pad.cfg;
  const root = h('div.padview');
  /* ---------- Colchón ---------- */
  const keysEl = h('div.pad-keys');
  const keyBtns = [...Array(12).keys()].map(k => {
    const b = h('button.pad-key', { type: 'button', 'aria-label': 'Colchón en ' + noteName(k) }, h('span.pk-n', noteName(k, { flats: [3, 8, 10].includes(k) })), h('span.pk-s', ''));
    b.addEventListener('pointerdown', e => { e.preventDefault(); unlock(); pad.playKey(k); });
    keysEl.appendChild(b); return b;
  });
  const presetCh = chips(Object.entries(PRESETS).map(([k, v]) => ({ value: k, label: v.name })), cfg.preset, v => { pad.set({ preset: v }); paintCustom(); if (v === 'custom' && !pad.hasCustomAmbient) pad.loadAmbient().then(b => { if (!b) toast('Carga o graba un colchón en Do para usar «Mi audio»', { icon: 'pad' }); }); });
  presetCh.style.padding = '0';
  const voicingSeg = segmented(Object.entries(VOICINGS).map(([k, v]) => ({ value: k, label: v.name })), cfg.voicing, v => pad.set({ voicing: v }), 'flush');
  const customRow = h('div.flex.wrap.mt-8', { style: 'gap:8px' },
    h('button.btn.tinted.sm', { type: 'button', onclick: async () => { const f = await pickFile('audio/*'); if (f) { await pad.setAmbientAudio(f); toast('Colchón cargado', { icon: 'pad' }); } } }, ic('upload'), 'Cargar audio'),
    h('button.btn.tinted.sm', { type: 'button', onclick: () => recordSheet('Grabar colchón', blob => pad.setAmbientAudio(blob)) }, ic('record'), 'Grabar desde entrada'),
    h('span.small.muted', { style: 'flex-basis:100%' }, 'Usa un colchón en Do; Tónica lo transporta a las demás tonalidades.'));
  const paintCustom = () => { customRow.hidden = cfg.preset !== 'custom'; };
  paintCustom();
  const stopAmb = h('button.btn.plain.sm', { type: 'button', hidden: true, onclick: () => pad.stopAmbient() }, ic('stop'), 'Detener');
  const sl = (label, key, min = 0, max = 1, step = .01) => h('div', h('div.flex.between.small.muted', h('span', label)), slider({ min, max, step, value: cfg[key], label, onInput: v => pad.set({ [key]: v }) }));
  root.append(
    h('div.pad-section', h('div.flex.between', h('div', h('div.semibold', 'Colchón'), h('div.small.muted', 'Ambiente sostenido por tonalidad')), stopAmb),
      h('div.mt-12', presetCh), h('div.mt-8', voicingSeg), customRow, h('div.mt-12', keysEl),
      h('div.pad-ctrls.mt-12', sl('Volumen', 'padVol'), sl('Brillo', 'bright'), sl('Movimiento', 'motion'), sl('Reverb', 'reverb'),
        h('div.flex.between', h('span.small.muted', 'Fundido'), stepper(cfg.fade, { min: 1, max: 12, fmt: v => v + ' s', onChange: v => pad.set({ fade: v }) })),
        h('div.flex.between', h('span.small.muted', 'Octava'), stepper(cfg.octave, { min: -2, max: 1, fmt: v => (v > 0 ? '+' : '') + v, onChange: v => pad.set({ octave: v }) })))),
  );

  /* ---------- Muestras ---------- */
  let editMode = false;
  const grid = h('div.pad-grid');
  const bankCh = chips(['A', 'B', 'C', 'D'].map((l, i) => ({ value: i, label: 'Banco ' + l, sm: true })), cfg.bank, v => { pad.set({ bank: v }); paintGrid(); });
  bankCh.style.padding = '0';
  const editBtn = h('button.chip.sm', { type: 'button', onclick: () => { editMode = !editMode; editBtn.classList.toggle('on', editMode); grid.classList.toggle('editing', editMode); } }, ic('pencil'), 'Editar');
  const gridBtn = h('button.icon-btn.sm.filled', { type: 'button', 'aria-label': 'Tamaño de la cuadrícula', onclick: gridSheet }, ic('grid'));
  function paintGrid() {
    const cells = pad.bankCells();
    grid.style.setProperty('--cols', cfg.cols);
    grid.dataset.size = cfg.size;
    grid.classList.toggle('dense', cfg.cols >= 5 || (cfg.cols >= 4 && cfg.size === 's'));
    grid.replaceChildren(...cells.map(cell => {
      const empty = !cell.sound && !cell.custom;
      const el = h('button.pad-cell' + (empty ? '.empty' : ''), { type: 'button', style: `--pc:${cell.color}`, dataset: { id: cell.id }, 'aria-label': empty ? 'Celda vacía: agregar sonido' : cell.name },
        empty ? h('span.pc-add', ic('plus')) : null,
        h('span.pc-name', empty ? 'Agregar' : cell.name),
        !empty ? h('span.pc-mode', ic(cell.mode === 'loop' ? 'repeat' : cell.mode === 'hold' ? 'hand' : 'play')) : null,
        cell.custom ? h('span.pc-tag', 'Mi audio') : null);
      el.addEventListener('pointerdown', e => {
        if (editMode || empty) return;
        e.preventDefault(); unlock();
        el.classList.add('hit'); setTimeout(() => el.classList.remove('hit'), 110);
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
    const set = pad.playing;
    grid.querySelectorAll('.pad-cell').forEach(el => el.classList.toggle('playing', set.has(el.dataset.id)));
    keyBtns.forEach((b, k) => b.classList.toggle('on', pad.key === k));
    stopAmb.hidden = pad.key == null;
  }
  root.append(h('div.pad-section', h('div.flex.between', h('div', h('div.semibold', 'Muestras'), h('div.small.muted', 'Toca para disparar · mantén presionado para editar')), h('div.flex', { style: 'gap:6px' }, editBtn, gridBtn)),
    h('div.mt-12', bankCh), h('div.mt-12', grid)));

  /* ---------- Salida y grabación ---------- */
  const recBtn = h('button.btn.block.pad-rec', { type: 'button', onclick: toggleRec }, ic('record'), 'Grabar lo que toco');
  let recTimer = 0;
  async function toggleRec() {
    if (pad.recording) {
      clearInterval(recTimer);
      const blob = await pad.stopPerformance();
      recBtn.replaceChildren(ic('record'), 'Grabar lo que toco'); recBtn.classList.remove('on');
      if (blob && blob.size) {
        const url = URL.createObjectURL(blob);
        const s = sheet({ title: 'Grabación lista', size: 'medium', onClose: () => URL.revokeObjectURL(url) });
        s.setContent(h('div.pad', h('audio', { controls: true, src: url, style: 'width:100%' }), h('button.btn.filled.block.mt-12', { type: 'button', onclick: () => saveFile(blob, `Pad Tónica ${new Date().toLocaleString('es').replace(/[/:]/g, '-')}.${extFor(blob.type)}`) }, ic('download'), 'Guardar o compartir')));
      }
      return;
    }
    try {
      unlock(); pad.recordPerformance();
      recBtn.classList.add('on');
      const t0 = performance.now();
      const paint = () => recBtn.replaceChildren(ic('stop'), 'Detener · ' + fmtTime((performance.now() - t0) / 1000));
      paint(); recTimer = setInterval(paint, 500);
    } catch (e) { toast(e.message, { icon: 'warn' }); }
  }
  const outSeg = segmented([{ value: 'stereo', label: 'Estéreo' }, { value: 'split', label: 'Dividida: pad I · clic D' }], cfg.output, v => pad.set({ output: v }), 'flush');
  const clickSw = h('label.switch', h('input', { type: 'checkbox', checked: cfg.clickOn, onchange: e => { unlock(); pad.set({ clickOn: e.target.checked }); } }), h('span.sw-track'), h('span.sw-knob'));
  root.append(h('div.pad-section', h('div.semibold', 'Salida y grabación'), h('div.small.muted', { style: 'margin-bottom:12px' }, 'Conecta el iPhone a la consola o a tus audífonos'),
    outSeg,
    h('div.flex.between.mt-12', h('div', h('div', 'Clic'), h('div.small.muted', cfg.output === 'split' ? 'Sale solo por el lado derecho' : 'Para ensayar a tempo')), clickSw),
    h('div.flex.between.mt-8', h('span.small.muted', 'Tempo (clic y loops)'), stepper(cfg.bpm, { min: 40, max: 220, fmt: v => v + ' BPM', onChange: v => pad.set({ bpm: v }) })),
    h('div.mt-8', h('div.small.muted', 'Volumen general'), slider({ min: 0, max: 1.2, step: .01, value: cfg.master, onInput: v => pad.set({ master: v }) })),
    h('div.mt-12', recBtn),
    h('div.mt-12', tip('<b>Estéreo</b>: cable del iPhone a la consola (adaptador de audífonos o interfaz USB). <b>Dividida</b>: usa un cable Y de 3,5 mm a dos plugs: el izquierdo (pad) a la consola y el derecho (clic) a tus audífonos o in-ears. Para grabar una entrada (consola, instrumento) en una celda, conecta una interfaz de audio USB.', { icon: 'info' }))));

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
