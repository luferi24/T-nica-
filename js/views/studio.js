// Estudio: proyectos (progresiones por secciones), buscador de acordes y metrónomo.
import { h, ic, section, row, segmented, chips, sheet, actionSheet, promptDialog, confirmDialog, toast, slider, emptyState, tip, saveFile, copyText, onLongPress, uid, clamp, dragGhost, trackPointer } from '../ui.js';
import { scaffold } from '../app.js';
import { settings, bus, projects } from '../store.js';
import { cover } from '../covers.js';
import { STYLES, GROOVES, GROOVE_ORDER, allProgressions } from '../content/styles.js';
import { Arranger } from '../arranger.js';
import { metronome, TIME_SIGS, SUBDIVS, CLICK_SOUNDS, INSTRUMENTS as SYNTHS, unlock, playChord, playNote, engine } from '../audio.js';
import { chordName, transposeChord, keyName, noteName, diatonic, degreeOf, CHORD_TYPES, CHORD_BY_ID, chordMidis, chordPcs, identifyChord, tempoName, scalePcs, romanToChord, pcOf, midiName, parseChord, degreeLabel, prefersFlats } from '../theory.js';
import { guitarVoicings, ukeVoicings, voicingMidis, FRETTED, UKE_TUNINGS, fretPositions } from '../instruments.js';
import { chordDiagram, fretboard, keyboard } from '../viz.js';
import { ruler } from './ruler.js';
import { createCtx, chordCard, projectFromProgression } from './widgets.js';
import { chordPicker } from './songs.js';
import { moreButton } from './common.js';

const SECTION_TYPES = [['Intro', '#5856D6'], ['Verso', '#FA2D48'], ['Pre-coro', '#FF9500'], ['Coro', '#34C759'], ['Puente', '#32ADE6'], ['Solo', '#AF52DE'], ['Interludio', '#00C7BE'], ['Final', '#8E8E93']];
const COMP_INSTS = ['piano', 'epiano', 'guitar', 'nylon', 'electric', 'pad', 'synth'];

/* =================== Página principal =================== */
export function studioPage(params, nav) {
  let seg = params.seg || 'proyectos';
  const sc = scaffold({ title: 'Estudio', avatar: true });
  const segEl = segmented([{ value: 'proyectos', label: 'Proyectos' }, { value: 'pad', label: 'Pad' }, { value: 'acordes', label: 'Acordes' }, { value: 'metronomo', label: 'Metrónomo' }], seg, v => { seg = v; render(); });
  const host = h('div.mt-16');
  sc.body.append(segEl, host);
  let ctx = createCtx(), offs = [];
  function render(p = {}) {
    ctx.cleanup(); ctx = createCtx(); offs.forEach(o => o()); offs = [];
    if (seg === 'proyectos') host.replaceChildren(projectsView(nav));
    else if (seg === 'acordes') host.replaceChildren(chordFinder(ctx, p));
    else if (seg === 'pad') { host.replaceChildren(h('div.small.muted.center', { style: 'padding:30px' }, 'Cargando el pad…')); import('./pad.js').then(m => { if (seg === 'pad') host.replaceChildren(m.padView(ctx)); }); }
    else host.replaceChildren(metronomeView(ctx, p));
    if (seg === 'proyectos') offs.push(bus.on('projects', () => { if (seg === 'proyectos') host.replaceChildren(projectsView(nav)); }));
  }
  render(params);
  return {
    ...sc, title: 'Estudio',
    update(p) { if (p && p.seg && p.seg !== seg) { seg = p.seg; segEl.set(seg); } render(p || {}); },
    onHide() { /* el metrónomo sigue sonando en segundo plano a propósito */ },
    destroy() { ctx.cleanup(); offs.forEach(o => o()); },
  };
}

function projectsView(nav) {
  const list = projects.list();
  const wrap = h('div');
  wrap.appendChild(h('div.btn-row', h('button.btn.filled', { type: 'button', onclick: () => newProject(nav) }, ic('plus'), 'Nuevo proyecto'), h('button.btn.tinted', { type: 'button', onclick: () => templatesSheet(nav) }, ic('grid'), 'Plantillas')));
  wrap.appendChild(section('Plantillas por estilo', h('div.carousel.m', allProgressions().map(p => h('button.tile', { type: 'button', onclick: () => { const pr = projectFromProgression(p); nav.push('estudio/proyecto/' + pr.id); } },
    cover({ kind: STYLES.find(s => s.id === p.style).kind, title: p.name, seed: p.id, variant: 'type' }), h('div.tile-t', p.name), h('div.tile-s', GROOVES[p.groove].name + ' · ' + keyName(pcOf(p.key), p.mode, { short: true })))))));
  if (!list.length) wrap.appendChild(h('div', emptyState({ icon: 'studio', title: 'Crea tu primera idea', text: 'Arma progresiones por secciones (verso, coro, puente), escúchalas con batería y bajo en cualquier estilo, cambia el tono y ordénalas arrastrando.' })));
  else wrap.appendChild(section('Mis proyectos', h('div.list', list.map(p => row({
    title: p.name, subtitle: `${keyName(p.key, p.mode, { short: true })} · ${p.bpm} BPM · ${GROOVES[p.groove] ? GROOVES[p.groove].name : ''} · ${p.sections.reduce((n, s) => n + s.bars.length, 0)} compases`,
    icon: 'studio', onClick: () => nav.push('estudio/proyecto/' + p.id),
  })))));
  return wrap;
}
function newProject(nav) {
  const p = { id: uid('p'), name: 'Idea ' + new Date().toLocaleDateString('es', { day: 'numeric', month: 'short' }), key: 0, mode: 'major', bpm: 90, groove: 'pop', inst: 'piano', sections: [{ id: uid('s'), name: 'Verso', color: '#FA2D48', bars: [{ chords: [] }, { chords: [] }, { chords: [] }, { chords: [] }] }], created: Date.now() };
  projects.save(p);
  nav.push('estudio/proyecto/' + p.id);
}
function templatesSheet(nav) {
  const s = sheet({ title: 'Plantillas', size: 'large' });
  s.setContent(h('div', STYLES.map(st => h('div.group-wrap', h('div.group-h', st.name), h('div.group', st.progressions.map(p => row({ title: p.name, subtitle: p.roman.join(' – ') + ' · ' + GROOVES[p.groove].name, onClick: () => { s.close(); const pr = projectFromProgression({ ...p, style: st.id }); nav.push('estudio/proyecto/' + pr.id); } })))))));
}

/* =================== Buscador / creador de acordes =================== */
function chordFinder(ctx, params) {
  let inst = 'guitar', mode = 'name', root = 0, type = '';
  const wrap = h('div');
  const view = h('div.mt-12');
  wrap.append(segmented([{ value: 'guitar', label: 'Guitarra' }, { value: 'uke', label: 'Ukelele' }, { value: 'bass', label: 'Bajo' }, { value: 'keys', label: 'Teclado' }], inst, v => { inst = v; draw(); }),
    h('div.mt-8', segmented([{ value: 'name', label: 'Por nombre' }, { value: 'notes', label: 'Por notas (identificar)' }], mode, v => { mode = v; draw(); })), view);
  function draw() {
    view.replaceChildren(mode === 'name' ? byName() : byNotes());
  }
  function byName() {
    const out = h('div');
    const res = h('div.mt-12');
    const paint = () => {
      const ch = { root, type, bass: null };
      let dias;
      if (inst === 'keys') { const notes = chordMidis(ch, 60); const kb = keyboard({ from: 48, to: 84, marks: new Map(notes.map((m, i) => [m, { root: i === 0, label: noteName(m % 12) }])), height: 120, onTap: m => playNote('piano', m) }); kb.scrollToMidi(58); dias = kb; }
      else if (inst === 'bass') { const fb = fretboard({ tuning: FRETTED.bass4.tuning, frets: 12, marks: fretPositions(FRETTED.bass4.tuning, chordPcs(ch), { from: 0, to: 12 }).map(p => ({ s: p.s, f: p.f, root: p.pc === root, label: p.pc === root ? 'R' : degreeLabel((p.pc - root + 12) % 12) })), onTap: p => playNote('bass', p.midi) }); dias = fb; }
      else { const vs = inst === 'uke' ? ukeVoicings(ch) : guitarVoicings(ch); dias = h('div.dia-row', vs.length ? vs.map((v, i) => chordCard(ch, inst, { voicingIndex: i })) : h('div.small.muted.pad', 'Sin digitación para este instrumento.')); }
      res.replaceChildren(
        h('div.pad.flex.between', h('div', h('div', { style: 'font-size:1.8em;font-weight:800' }, chordName(ch)), h('div.small.muted', CHORD_BY_ID[type].name + ' · ' + chordPcs(ch).map(p => noteName(p, { flats: prefersFlats(root) })).join(' – '))),
          h('div.flex', { style: 'gap:6px' }, h('button.icon-btn.filled', { type: 'button', 'aria-label': 'Oír', onclick: () => { unlock(); playChord(inst === 'keys' ? 'piano' : inst === 'bass' ? 'bass' : 'guitar', inst === 'bass' ? [28 + ((root - 4 + 12) % 12)] : chordMidis(ch, 48), { dir: 'down' }); } }, ic('speaker')),
            h('button.icon-btn.filled', { type: 'button', 'aria-label': 'Agregar a un proyecto', onclick: () => addChordToProject(ch) }, ic('plus')))),
        h('div.mt-12', dias));
    };
    out.append(chips([...Array(12).keys()].map(pc => ({ value: pc, label: noteName(pc, { flats: [3, 8, 10].includes(pc) }) })), root, v => { root = v; paint(); }),
      h('div.mt-8', chips(CHORD_TYPES.map(t => ({ value: t.id, label: t.id === '' ? 'Mayor' : t.id === 'm' ? 'Menor' : t.id.replace('b5', '♭5').replace('#9', '♯9') })), type, v => { type = v; paint(); })), res);
    paint();
    return out;
  }
  function byNotes() {
    const sel = new Map(); // midi → true
    const out = h('div');
    const result = h('div.pad.mt-12');
    let viz;
    const paintResult = () => {
      const midis = [...sel.keys()].sort((a, b) => a - b);
      const pcs = midis.map(m => m % 12);
      const cands = identifyChord(pcs, midis.length ? midis[0] % 12 : null);
      result.replaceChildren(h('div.card',
        h('div.small.muted', midis.length ? 'Notas: ' + midis.map(m => noteName(m % 12)).join(' · ') : 'Toca notas en el ' + (inst === 'keys' ? 'teclado' : 'diapasón') + ' para formar un acorde.'),
        cands.length ? h('div.chips.mt-12', { style: 'padding:0;flex-wrap:wrap' }, cands.map((c, i) => h('button.chip' + (i === 0 ? '.on' : ''), { type: 'button', onclick: () => { unlock(); playChord('piano', chordMidis(c.chord, 48), { dir: 'block' }); } }, chordName(c.chord)))) : midis.length >= 2 ? h('div.mt-8.small', 'No reconozco ese acorde todavía. Prueba agregar o quitar una nota.') : null,
        h('div.flex.mt-12', { style: 'gap:8px' }, h('button.btn.tinted.sm', { type: 'button', onclick: () => { unlock(); playChord(inst === 'keys' ? 'piano' : 'guitar', midis, { dir: 'down' }); } }, ic('speaker'), 'Oír'), h('button.btn.sm', { type: 'button', onclick: () => { sel.clear(); refresh(); } }, ic('trash'), 'Limpiar'), cands.length ? h('button.btn.sm', { type: 'button', onclick: () => addChordToProject(cands[0].chord) }, ic('plus'), 'A un proyecto') : null)));
    };
    const refresh = () => {
      if (inst === 'keys') viz.update(new Map([...sel.keys()].map(m => [m, { root: false, fill: 'var(--accent)', label: noteName(m % 12) }])));
      else { const fr = inst === 'bass' ? FRETTED.bass4 : inst === 'uke' ? FRETTED.uke : FRETTED.guitar; viz.update([...sel.entries()].map(([m, pos]) => ({ s: pos.s, f: pos.f, root: true, label: noteName(m % 12) }))); }
      paintResult();
    };
    if (inst === 'keys') { viz = keyboard({ from: 48, to: 84, height: 130, onTap: m => { playNote('piano', m, { dur: .8 }); sel.has(m) ? sel.delete(m) : sel.set(m, true); refresh(); } }); viz.scrollToMidi(58); }
    else {
      const fr = inst === 'bass' ? FRETTED.bass4 : inst === 'uke' ? FRETTED.uke : FRETTED.guitar;
      viz = fretboard({ tuning: fr.tuning, frets: 12, marks: [], onTap: p => {
        playNote(inst === 'bass' ? 'bass' : 'guitar', p.midi, { dur: 1 });
        // una nota por cuerda
        for (const [m, pos] of sel) if (pos.s === p.s) sel.delete(m);
        if (![...sel.values()].some(v => v.f === p.f && v.s === p.s)) sel.set(p.midi, { s: p.s, f: p.f });
        refresh();
      } });
    }
    out.append(viz, result);
    paintResult();
    return out;
  }
  draw();
  return wrap;
}
function addChordToProject(ch) {
  const list = projects.list();
  const s = sheet({ title: 'Agregar ' + chordName(ch) + ' a…', size: 'medium' });
  s.setContent(h('div.list', { style: 'margin-top:6px' }, [
    row({ icon: 'plus', title: 'Nuevo proyecto', onClick: () => { s.close(); const p = { id: uid('p'), name: 'Idea con ' + chordName(ch), key: ch.root, mode: ch.type.startsWith('m') && !ch.type.startsWith('maj') ? 'minor' : 'major', bpm: 90, groove: 'pop', inst: 'piano', sections: [{ id: uid('s'), name: 'Verso', color: '#FA2D48', bars: [{ chords: [ch] }, { chords: [] }, { chords: [] }, { chords: [] }] }], created: Date.now() }; projects.save(p); window.tonicaNav.go('estudio/proyecto/' + p.id); } }),
    ...list.map(p => row({ icon: 'studio', title: p.name, subtitle: 'Se agrega un compás al final', onClick: () => { const sec = p.sections[p.sections.length - 1]; const empty = sec.bars.find(b => !b.chords.length); if (empty) empty.chords = [ch]; else sec.bars.push({ chords: [ch] }); projects.save(p); s.close(); toast('Agregado a «' + p.name + '»', { icon: 'checkCircle' }); } })),
  ]));
}

/* =================== Metrónomo =================== */
function metronomeView(ctx, params) {
  const st = metronome.state;
  if (params && params.bpm) metronome.set({ bpm: +params.bpm });
  if (params && params.ts && TIME_SIGS[params.ts]) metronome.set({ ts: params.ts });
  const bpmEl = h('div.metro-bpm', st.bpm);
  const nameEl = h('div.metro-name', tempoName(st.bpm) + ' · ' + st.ts);
  const beats = h('div.beats');
  const playBtn = h('button.metro-play', { type: 'button', 'aria-label': 'Iniciar o detener', onclick: () => { unlock(); metronome.toggle(); } }, ic('play'));
  const rl = ruler({ min: 20, max: 300, value: st.bpm, step: 1, px: 12, major: 10, label: '', onInput: v => { metronome.set({ bpm: v }); }, onChange: v => metronome.set({ bpm: v }) });
  rl.querySelector('.ruler-bubble').remove(); rl.querySelector('.ruler-label').remove();
  const tapBtn = h('button.btn.tinted.block', { type: 'button', style: 'height:56px', onclick: () => { unlock(); metronome.tap(); } }, ic('hand'), 'Tap tempo');
  function paintBeats() {
    const sig = TIME_SIGS[st.ts];
    if (beats.children.length !== sig.beats) beats.replaceChildren(...Array.from({ length: sig.beats }, (_, i) => h('i' + (sig.accents[i] === 1 ? '.acc' : ''))));
    [...beats.children].forEach((d, i) => d.classList.toggle('on', st.running && i === st.beat));
  }
  const off = metronome.on(s => {
    bpmEl.textContent = s.bpm; nameEl.textContent = tempoName(s.bpm) + ' · ' + s.ts + (s.muted ? ' · compás en silencio' : '');
    rl.set(s.bpm); playBtn.replaceChildren(ic(s.running ? 'stop' : 'play')); paintBeats();
  });
  ctx.add(off);
  paintBeats(); playBtn.replaceChildren(ic(st.running ? 'stop' : 'play'));
  const trainer = h('div');
  const silent = h('div');
  const tOn = !!st.trainer || (params && params.trainer);
  if (params && params.trainer && !st.trainer) metronome.set({ trainer: { to: st.bpm + 40, inc: 5, every: 4 } });
  function paintTrainer() {
    const t = st.trainer;
    trainer.replaceChildren(row({ icon: 'speed', title: 'Entrenador de tempo', subtitle: t ? `Sube ${t.inc} BPM cada ${t.every} compases hasta ${t.to}` : 'Sube el tempo automáticamente', chevron: false, trailing: (() => { const l = h('label.switch', h('input', { type: 'checkbox', checked: !!t, onchange: e => { metronome.set({ trainer: e.target.checked ? { to: Math.min(300, st.bpm + 40), inc: 5, every: 4 } : null }); paintTrainer(); } }), h('span.sw-track'), h('span.sw-knob')); return l; })() }));
    if (t) trainer.appendChild(h('div', { style: 'padding:0 16px 12px' },
      h('div.small.muted', 'Hasta ' + t.to + ' BPM'), slider({ min: st.bpm, max: 300, value: t.to, onChange: v => { t.to = v; paintTrainer(); } }),
      h('div.flex.mt-8', h('div.grow', h('div.small.muted', '+BPM'), chips([2, 5, 10].map(v => ({ value: v, label: '+' + v, sm: true })), t.inc, v => { t.inc = v; paintTrainer(); })), h('div.grow', h('div.small.muted', 'Cada'), chips([1, 2, 4, 8].map(v => ({ value: v, label: v + ' comp.', sm: true })), t.every, v => { t.every = v; paintTrainer(); })))));
    trainer.querySelectorAll('.chips').forEach(c => c.style.padding = '0');
  }
  function paintSilent() {
    const s = st.silent;
    silent.replaceChildren(row({ icon: 'speakerOff', title: 'Compases en silencio', subtitle: s ? `Suena ${s.play}, calla ${s.mute}: comprueba tu pulso interno` : 'Entrena tu tiempo sin depender del clic', chevron: false, trailing: (() => h('label.switch', h('input', { type: 'checkbox', checked: !!s, onchange: e => { metronome.set({ silent: e.target.checked ? { play: 2, mute: 2 } : null }); paintSilent(); } }), h('span.sw-track'), h('span.sw-knob')))() }));
  }
  paintTrainer(); paintSilent();
  return h('div',
    h('div.metro', bpmEl, nameEl, beats), rl,
    h('div.flex.pad', { style: 'justify-content:center;gap:24px;align-items:center' },
      h('button.icon-btn.filled', { type: 'button', 'aria-label': 'Menos 1', onclick: () => metronome.set({ bpm: st.bpm - 1 }) }, ic('minus')), playBtn,
      h('button.icon-btn.filled', { type: 'button', 'aria-label': 'Más 1', onclick: () => metronome.set({ bpm: st.bpm + 1 }) }, ic('plus'))),
    h('div.pad', tapBtn),
    h('div.group-wrap', h('div.group-h', 'Compás'), h('div', chips(Object.keys(TIME_SIGS).map(k => ({ value: k, label: k })), st.ts, v => metronome.set({ ts: v })))),
    h('div.group-wrap', h('div.group-h', 'Subdivisión'), segmented(SUBDIVS.map(s => ({ value: s.id, label: s.label + ' ' + s.name })), st.sub, v => metronome.set({ sub: v }), 'flush')),
    h('div.group-wrap', h('div.group-h', 'Sonido'), h('div', chips(Object.entries(CLICK_SOUNDS).map(([k, v]) => ({ value: k, label: v })), st.sound, v => { metronome.set({ sound: v }); }))),
    h('div.group-wrap', h('div.group', row({ icon: 'speaker', title: 'Volumen', chevron: false, trailing: h('div', { style: 'width:150px' }, slider({ min: 0, max: 1, step: .01, value: st.vol, onInput: v => metronome.set({ vol: v }) })) }),
      row({ icon: 'star', title: 'Acentuar el primer tiempo', chevron: false, trailing: h('label.switch', h('input', { type: 'checkbox', checked: st.accent, onchange: e => metronome.set({ accent: e.target.checked }) }), h('span.sw-track'), h('span.sw-knob')) }),
      trainer, silent)),
  );
}

/* =================== Editor de proyecto =================== */
export function projectPage({ id }, nav) {
  let p = projects.get(id);
  if (!p) { const sc = scaffold({ title: 'Proyecto' }); sc.body.appendChild(emptyState({ icon: 'studio', title: 'Proyecto no encontrado' })); return { ...sc, title: 'Proyecto' }; }
  const getItem = () => ({ title: p.name, subtitle: 'Proyecto', route: 'estudio/proyecto/' + p.id, kind: 'studio' });
  const sc = scaffold({ title: p.name, actions: [moreButton(getItem, [
    () => ({ label: 'Cambiar nombre', icon: 'pencil', onClick: rename }),
    () => ({ label: 'Duplicar proyecto', icon: 'copy', onClick: () => { const c = JSON.parse(JSON.stringify(p)); c.id = uid('p'); c.name = p.name + ' (copia)'; projects.save(c); nav.push('estudio/proyecto/' + c.id); } }),
    () => ({ label: 'Copiar cifrado', icon: 'copy', onClick: () => copyText(projectText(p)) }),
    () => ({ label: 'Exportar texto (.txt)', icon: 'download', onClick: () => saveFile(new Blob([projectText(p)], { type: 'text/plain' }), p.name + '.txt') }),
    () => ({ label: 'Exportar ChordPro', icon: 'download', onClick: () => saveFile(new Blob([projectChordPro(p)], { type: 'text/plain' }), p.name + '.cho') }),
    () => ({ label: 'Exportar MIDI', icon: 'download', onClick: () => saveFile(projectMidi(p), p.name + '.mid') }),
    () => ({ label: 'Eliminar proyecto', icon: 'trash', destructive: true, onClick: async () => { if (await confirmDialog('¿Eliminar proyecto?', 'No se puede deshacer.', 'Eliminar', true)) { arr.stop(); projects.remove(p.id); nav.back(); } } }),
  ])] });
  sc.scroller.style.paddingBottom = 'calc(var(--dock-space) + 150px)';
  let sel = null; // {s, b}
  let loopSection = false, playingPos = null, melodyOpen = new Set();
  const save = () => { projects.save(p); };
  const key = () => ({ root: p.key, mode: p.mode });
  const cn = c => chordName(c, { key: key() });
  const showDeg = () => settings.get('degrees');

  // ---- reproducción
  const arr = new Arranger({ bpm: p.bpm, groove: p.groove, inst: p.inst, vol: p.vol || {}, onPos: pos => { if (pos.countIn) return; playingPos = pos; paintPlaying(); }, onStop: () => { playingPos = null; paintPlaying(); paintTransport(); } });
  const flat = () => { const out = []; p.sections.forEach((s, si) => s.bars.forEach((b, bi) => out.push({ chords: b.chords, melody: b.melody, melodyInst: 'synth', si, bi }))); return out; };
  function play() {
    unlock();
    const seq = flat(); if (!seq.length) return;
    arr.setBpm(p.bpm); arr.setGroove(p.groove); arr.inst = p.inst; arr.setSequence(seq);
    let range = null;
    if (loopSection) { const si = sel ? sel.s : 0; const start = seq.findIndex(x => x.si === si); const end = start + p.sections[si].bars.length - 1; range = [start, end]; }
    const from = sel ? seq.findIndex(x => x.si === sel.s && x.bi === sel.b) : 0;
    arr.countIn = settings.get('countIn') || 0;
    arr.play(Math.max(0, from), { range }); paintTransport();
  }
  function stop() { arr.stop(); }

  // ---- encabezado: tono, tempo, estilo, sonido
  const metaRow = h('div.proj-meta');
  function paintMeta() {
    metaRow.replaceChildren(
      metaChip('Tono', keyName(p.key, p.mode, { short: true }), keySheet),
      metaChip('Tempo', p.bpm + ' BPM', tempoSheet),
      metaChip('Ritmo', GROOVES[p.groove].name, grooveSheet),
      metaChip('Compás', GROOVES[p.groove].ts, grooveSheet),
      metaChip('Sonido', SYNTHS[p.inst] ? SYNTHS[p.inst].name : p.inst, instSheet),
      metaChip('Grados', showDeg() === 'nashville' ? 'Nashville' : 'Romanos', () => { settings.set('degrees', showDeg() === 'nashville' ? 'roman' : 'nashville'); }),
    );
  }
  const metaChip = (k, v, fn) => h('button.meta-chip', { type: 'button', onclick: fn }, h('span.mk', k), h('span.mv', v));

  // ---- secciones
  const secHost = h('div.mt-16');
  function paintSections() {
    secHost.replaceChildren(...p.sections.map((s, si) => sectionCard(s, si)),
      h('div.pad', h('button.btn.tinted.block', { type: 'button', onclick: addSection }, ic('plus'), 'Agregar sección')),
      h('div.pad.mt-12', tip('Toca un compás y luego un acorde de la paleta. Mantén presionado un compás para moverlo, dividirlo o borrarlo; arrastra con el asa ≡ para reordenar secciones.')));
    paintPlaying();
  }
  function sectionCard(s, si) {
    const handle = h('button.handle', { type: 'button', 'aria-label': 'Arrastrar sección ' + s.name }, ic('drag'));
    const card = h('div.section-card', { style: `--sc:${s.color}`, dataset: { si } },
      h('div.sc-head', h('span.sc-dot'), h('button.sc-name', { type: 'button', onclick: () => sectionMenu(si) }, s.name, h('span.sc-meta', '  ·  ' + s.bars.length + ' compases')),
        h('button.icon-btn.sm', { type: 'button', 'aria-label': 'Opciones de ' + s.name, onclick: () => sectionMenu(si) }, ic('more')), handle));
    const grid = h('div.bars');
    s.bars.forEach((b, bi) => {
      const isSel = sel && sel.s === si && sel.b === bi;
      const cell = h('button.bar-cell' + (b.chords.length ? '' : '.empty') + (isSel ? '.sel' : ''), { type: 'button', dataset: { si, bi }, onclick: () => { if (cell._noClick) { cell._noClick = false; return; } sel = { s: si, b: bi }; paintSections(); if (b.chords[0]) { unlock(); playChord(p.inst, chordMidis(b.chords[0], 48), { dir: 'down', dur: 1.2, vel: .6 }); } } },
        h('span.bn', String(bi + 1)), ...(b.chords.length ? b.chords.map(c => h('span', cn(c))) : [h('span', '+')]));
      if (b.chords.length && settings.get('degrees')) cell.title = b.chords.map(c => degreeOf(c, p.key, p.mode)).join(' · ');
      barGesture(cell, si, bi);
      grid.appendChild(cell);
    });
    grid.appendChild(h('button.bar-cell.empty', { type: 'button', 'aria-label': 'Agregar compás', onclick: () => { s.bars.push({ chords: [] }); sel = { s: si, b: s.bars.length - 1 }; save(); paintSections(); } }, ic('plus')));
    card.appendChild(grid);
    if (s.bars.some(b => b.chords.length)) card.appendChild(h('div', { style: 'padding:0 14px 10px;font-size:.78em;color:var(--label-2)' }, s.bars.map(b => b.chords.map(c => degreeOf(c, p.key, p.mode)).join('/') || '—').join('  ·  ')));
    if (melodyOpen.has(s.id)) card.appendChild(melodyEditor(s));
    enableSectionDrag(handle, card, si);
    return card;
  }
  function sectionMenu(si) {
    const s = p.sections[si];
    actionSheet({ title: s.name, actions: [
      { label: 'Cambiar tipo o nombre', icon: 'tag', onClick: () => sectionTypeSheet(si) },
      { label: melodyOpen.has(s.id) ? 'Ocultar melodía' : 'Escribir melodía', icon: 'pianoroll', onClick: () => { melodyOpen.has(s.id) ? melodyOpen.delete(s.id) : melodyOpen.add(s.id); paintSections(); } },
      { label: 'Duplicar sección', icon: 'copy', onClick: () => { const c = JSON.parse(JSON.stringify(s)); c.id = uid('s'); p.sections.splice(si + 1, 0, c); save(); paintSections(); } },
      { label: 'Repetir los compases (×2)', icon: 'repeat', onClick: () => { s.bars = s.bars.concat(JSON.parse(JSON.stringify(s.bars))); save(); paintSections(); } },
      { label: 'Tocar solo esta sección en bucle', icon: 'loop', onClick: () => { sel = { s: si, b: 0 }; loopSection = true; play(); paintTransport(); } },
      { label: 'Eliminar sección', icon: 'trash', destructive: true, onClick: async () => { if (p.sections.length === 1) { toast('El proyecto necesita al menos una sección'); return; } if (await confirmDialog('¿Eliminar ' + s.name + '?', '', 'Eliminar', true)) { p.sections.splice(si, 1); sel = null; save(); paintSections(); } } },
    ] });
  }
  function sectionTypeSheet(si) {
    const s = p.sections[si];
    actionSheet({ title: 'Tipo de sección', actions: [...SECTION_TYPES.map(([n, c]) => ({ label: n, icon: 'dot', onClick: () => { s.name = n; s.color = c; save(); paintSections(); } })), { label: 'Nombre personalizado…', icon: 'pencil', onClick: async () => { const n = await promptDialog('Nombre de la sección', s.name); if (n) { s.name = n.trim(); save(); paintSections(); } } }] });
  }
  function addSection() {
    actionSheet({ title: 'Nueva sección', actions: SECTION_TYPES.map(([n, c]) => ({ label: n, icon: 'plus', onClick: () => { p.sections.push({ id: uid('s'), name: n, color: c, bars: [{ chords: [] }, { chords: [] }, { chords: [] }, { chords: [] }] }); sel = { s: p.sections.length - 1, b: 0 }; save(); paintSections(); setTimeout(() => sc.scroller.scrollTo({ top: sc.scroller.scrollHeight, behavior: 'smooth' }), 50); } })) });
  }
  function barMenu(si, bi) {
    const s = p.sections[si], b = s.bars[bi];
    actionSheet({ title: `${s.name} · compás ${bi + 1}`, actions: [
      { label: 'Elegir otro acorde…', icon: 'chords', onClick: () => chordPicker(b.chords[0] || null, c => { b.chords = c ? [c] : []; save(); paintSections(); }) },
      b.chords.length === 1 ? { label: 'Dividir en dos acordes', icon: 'scissors', onClick: () => { b.chords = [b.chords[0], b.chords[0]]; sel = { s: si, b: bi, half: 1 }; save(); paintSections(); toast('Elige el segundo acorde en la paleta', { icon: 'chords' }); } } : null,
      b.chords.length === 2 ? { label: 'Unir en un acorde', icon: 'grid', onClick: () => { b.chords = [b.chords[0]]; save(); paintSections(); } } : null,
      { label: 'Mover a la izquierda', icon: 'chevL', onClick: () => { if (bi > 0) { [s.bars[bi - 1], s.bars[bi]] = [s.bars[bi], s.bars[bi - 1]]; sel = { s: si, b: bi - 1 }; save(); paintSections(); } } },
      { label: 'Mover a la derecha', icon: 'chevR', onClick: () => { if (bi < s.bars.length - 1) { [s.bars[bi + 1], s.bars[bi]] = [s.bars[bi], s.bars[bi + 1]]; sel = { s: si, b: bi + 1 }; save(); paintSections(); } } },
      { label: 'Duplicar compás', icon: 'copy', onClick: () => { s.bars.splice(bi + 1, 0, JSON.parse(JSON.stringify(b))); save(); paintSections(); } },
      { label: 'Borrar acorde', icon: 'xmark', onClick: () => { b.chords = []; save(); paintSections(); } },
      { label: 'Eliminar compás', icon: 'trash', destructive: true, onClick: () => { s.bars.splice(bi, 1); sel = null; save(); paintSections(); } },
    ] });
  }
  // Arrastrar secciones
  function enableSectionDrag(handle, card, si) {
    handle.addEventListener('pointerdown', e => {
      e.preventDefault();
      const cards = [...secHost.querySelectorAll('.section-card')];
      const rects = cards.map(c => c.getBoundingClientRect());
      const y0 = e.clientY; let target = si;
      card.classList.add('dragging');
      const move = ev => {
        const dy = ev.clientY - y0; card.style.transform = `translateY(${dy}px) scale(1.02)`;
        const cy = rects[si].top + rects[si].height / 2 + dy;
        target = rects.findIndex(r => cy < r.top + r.height / 2); if (target < 0) target = cards.length - 1;
        cards.forEach((c, i) => { if (i === si) return; const shift = (si < target && i > si && i <= target) ? -rects[si].height - 12 : (si > target && i < si && i >= target) ? rects[si].height + 12 : 0; c.style.transition = 'transform 200ms'; c.style.transform = shift ? `translateY(${shift}px)` : ''; });
        const sr = sc.scroller.getBoundingClientRect();
        if (ev.clientY < sr.top + 80) sc.scroller.scrollTop -= 8; else if (ev.clientY > sr.bottom - 200) sc.scroller.scrollTop += 8;
      };
      const finish = commit => {
        cards.forEach(c => { c.style.transform = ''; c.style.transition = ''; }); card.classList.remove('dragging');
        if (commit && target !== si) { const [m] = p.sections.splice(si, 1); p.sections.splice(target, 0, m); sel = null; save(); }
        paintSections();
      };
      const tr = trackPointer(e, { move, up: () => finish(true), cancel: () => finish(false) });
      tr.lockScroll();
    });
  }
  // Mantener presionado un compás: si sueltas sin moverte se abre su menú;
  // si lo arrastras a otro compás, se intercambian los acordes. Un solo gesto, sin fichas que se queden pegadas.
  function barGesture(cell, si, bi) {
    cell.addEventListener('contextmenu', e => e.preventDefault());
    cell.addEventListener('pointerdown', e => {
      if (e.button > 0) return;
      const b = p.sections[si].bars[bi], x0 = e.clientX, y0 = e.clientY;
      let lifted = false, moved = false, over = null, timer = 0;
      const clearOver = () => { if (over) over.classList.remove('drop-target'); over = null; };
      const reset = () => { clearTimeout(timer); dragGhost.hide(); clearOver(); cell.classList.remove('lifted'); };
      const tr = trackPointer(e, {
        move(ev) {
          const d = Math.hypot(ev.clientX - x0, ev.clientY - y0);
          if (!lifted) { if (d > 8) { tr.stop(); reset(); } return; }
          if (d > 10) moved = true;
          if (!b.chords.length) return;
          dragGhost.move(ev.clientX, ev.clientY);
          const el = document.elementFromPoint(ev.clientX, ev.clientY);
          const tgt = el && el.closest('.bar-cell[data-bi]');
          if (tgt !== over) { clearOver(); over = tgt && tgt !== cell ? tgt : null; if (over) over.classList.add('drop-target'); }
        },
        up() {
          const target = over; reset();
          if (!lifted) return;               // toque normal: lo maneja el clic
          if (target) {
            cell._noClick = true;
            const ts = +target.dataset.si, tb = +target.dataset.bi;
            const A = p.sections[si].bars[bi], B = p.sections[ts].bars[tb];
            const tmp = A.chords; A.chords = B.chords; B.chords = tmp;
            sel = { s: ts, b: tb }; save(); paintSections(); toast('Acorde movido', { ms: 900 });
          } else if (!moved) { cell._noClick = true; sel = { s: si, b: bi }; paintSections(); barMenu(si, bi); }
          else cell._noClick = true;
        },
        cancel: reset,
      });
      timer = setTimeout(() => {
        lifted = true; tr.lockScroll(); cell.classList.add('lifted');
        try { navigator.vibrate && navigator.vibrate(10); } catch (x) { /* ok */ }
        if (b.chords.length) dragGhost.show(b.chords.map(cn).join(' / '), x0, y0);
      }, 380);
    });
  }

  // ---- melodía por pasos
  function melodyEditor(s) {
    const steps = 8; // corcheas por compás
    const sc2 = scalePcs(p.key, p.mode === 'minor' ? 'minor' : 'major');
    const rows = []; for (let m = 60 + p.key + 14; m >= 60 + p.key - 3; m--) if (sc2.includes(((m % 12) + 12) % 12)) rows.push(m);
    const cols = s.bars.length * steps;
    const grid = h('div.melody-grid', { style: `grid-template-columns: 34px repeat(${cols}, minmax(16px, 1fr))` });
    rows.forEach(m => {
      grid.appendChild(h('div.mg-label', midiName(m)));
      for (let c = 0; c < cols; c++) {
        const bi = Math.floor(c / steps), stp = c % steps;
        const bar = s.bars[bi];
        const stepIdx = stp * 2; // en semicorcheas para el arreglista (16 pasos por compás 4/4)
        const on = bar.melody && bar.melody.some(n => n.midi === m && n.step === scaleStep(stepIdx));
        const cell = h('button.mg-cell' + (on ? '.on' : '') + (m % 12 === p.key ? '.root' : '') + (stp === 0 ? '.beat' : ''), { type: 'button', 'aria-label': midiName(m) + ' compás ' + (bi + 1) + ' paso ' + (stp + 1), onclick: () => {
          bar.melody = bar.melody || [];
          const st = scaleStep(stepIdx);
          const i = bar.melody.findIndex(n => n.midi === m && n.step === st);
          if (i >= 0) bar.melody.splice(i, 1); else { bar.melody = bar.melody.filter(n => n.step !== st); bar.melody.push({ step: st, midi: m, len: Math.max(1, Math.round(arr.stepsPerBar / steps)) }); unlock(); playNote('synth', m, { dur: .25 }); }
          save(); paintSections();
        } });
        grid.appendChild(cell);
      }
    });
    return h('div', { style: 'overflow-x:auto;padding-bottom:4px' }, h('div.small.muted', { style: 'padding:0 14px 6px' }, 'Melodía · notas de ' + keyName(p.key, p.mode)), grid);
  }
  const scaleStep = st16 => Math.round(st16 / 16 * (GROOVES[p.groove].steps / (GROOVES[p.groove].bars || 1)));

  // ---- paleta y transporte (panel inferior)
  const palRow = h('div.pal-row');
  function paintPalette() {
    const k = key();
    const dia = diatonic(p.key, p.mode, false), dia7 = diatonic(p.key, p.mode, true);
    const borrowed = p.mode === 'major' ? ['♭VII', 'iv', '♭VI', 'V7/vi', 'Isus4', 'Vsus4'] : ['V7', 'IV', '♭II', 'i7'];
    const items = [...dia.map(d => ({ c: d.chord, deg: showDeg() === 'nashville' ? d.nashville : d.roman })), ...dia7.map(d => ({ c: d.chord, deg: showDeg() === 'nashville' ? d.nashville : d.roman })), ...borrowed.map(r => ({ c: romanToChord(r.replace('V7/vi', 'III7'), p.key), deg: r }))];
    palRow.replaceChildren(...items.map(it => h('button.chip', { type: 'button', onclick: () => placeChord(it.c) }, cn(it.c), h('span.deg', it.deg))),
      h('button.chip', { type: 'button', onclick: () => chordPicker(null, c => c && placeChord(c)) }, ic('plus'), h('span.deg', 'Otro')));
  }
  function placeChord(c) {
    unlock(); playChord(p.inst, chordMidis(c, 48), { dir: 'down', dur: 1.2, vel: .6 });
    if (!sel) { const s = p.sections[0]; const bi = s.bars.findIndex(b => !b.chords.length); sel = { s: 0, b: bi >= 0 ? bi : (s.bars.push({ chords: [] }), s.bars.length - 1) }; }
    const s = p.sections[sel.s]; const b = s.bars[sel.b];
    if (sel.half === 1 && b.chords.length === 2) { b.chords[1] = c; sel.half = 0; }
    else if (b.chords.length === 2) b.chords[0] = c;
    else b.chords = [c];
    // avanzar al siguiente compás vacío o al siguiente
    if (sel.b < s.bars.length - 1) sel = { s: sel.s, b: sel.b + 1 };
    else if (sel.s < p.sections.length - 1) sel = { s: sel.s + 1, b: 0 };
    else { s.bars.push({ chords: [] }); sel = { s: sel.s, b: s.bars.length - 1 }; }
    save(); paintSections();
  }
  const playBtn = h('button.play-big', { type: 'button', 'aria-label': 'Reproducir', onclick: () => arr.playing ? stop() : play() }, ic('play'));
  const loopBtn = h('button.icon-btn', { type: 'button', 'aria-label': 'Repetir la sección seleccionada', onclick: () => { loopSection = !loopSection; paintTransport(); if (arr.playing) play(); } }, ic('loop'));
  const clickBtn = h('button.icon-btn', { type: 'button', 'aria-label': 'Clic', onclick: () => { arr.parts.click = !arr.parts.click; paintTransport(); } }, ic('metronome'));
  const mixBtn = h('button.icon-btn', { type: 'button', 'aria-label': 'Mezcla', onclick: mixSheet }, ic('mixer'));
  const info = h('div.tp-info', '');
  function paintTransport() {
    playBtn.replaceChildren(ic(arr.playing ? 'stop' : 'play'));
    loopBtn.classList.toggle('on', loopSection); clickBtn.classList.toggle('on', arr.parts.click);
  }
  function paintPlaying() {
    secHost.querySelectorAll('.bar-cell.now').forEach(c => c.classList.remove('now'));
    secHost.querySelectorAll('.section-card.playing').forEach(c => c.classList.remove('playing'));
    if (!playingPos || playingPos.bar == null) { info.textContent = sel ? `${p.sections[sel.s] ? p.sections[sel.s].name : ''} · compás ${sel.b + 1}` : 'Toca un compás para empezar'; return; }
    const f = flat()[playingPos.bar]; if (!f) return;
    const cell = secHost.querySelector(`.bar-cell[data-si="${f.si}"][data-bi="${f.bi}"]`);
    if (cell) { cell.classList.add('now'); cell.closest('.section-card').classList.add('playing'); }
    info.textContent = `${p.sections[f.si].name} · ${f.bi + 1}/${p.sections[f.si].bars.length}` + (playingPos.chord ? ' · ' + cn(playingPos.chord) : '');
  }
  const panel = h('div.studio-dock', h('div.studio-panel.glass', palRow, h('div.tp-row', loopBtn, clickBtn, info, mixBtn, playBtn)));

  // ---- hojas
  function keySheet() {
    const old = p.key;
    const content = h('div.pad',
      ruler({ min: -6, max: 6, value: 0, step: 1, px: 30, major: 12, original: 0, format: v => keyName((old + v + 12) % 12, p.mode, { short: true }), label: 'Transportar todos los acordes', onChange: v => { transposeProject(((old + v) % 12 + 12) % 12); } }),
      h('div.mt-16', segmented([{ value: 'major', label: 'Mayor' }, { value: 'minor', label: 'Menor' }], p.mode, v => { p.mode = v; save(); paintAll(); }, 'flush')),
      h('p.small.muted.center.mt-12', 'La paleta muestra los acordes propios de la tonalidad y algunos prestados (♭VII, iv, ♭VI…).'));
    sheet({ title: 'Tono del proyecto', size: 'medium', content });
  }
  function transposeProject(newKey) {
    const d = ((newKey - p.key) % 12 + 12) % 12; if (!d) return;
    p.sections.forEach(s => s.bars.forEach(b => { b.chords = b.chords.map(c => transposeChord(c, d)); if (b.melody) b.melody.forEach(n => { n.midi += d > 6 ? d - 12 : d; }); }));
    p.key = newKey; save(); paintAll();
    if (arr.playing) arr.setSequence(flat());
  }
  function tempoSheet() {
    const content = h('div.pad', ruler({ min: 30, max: 240, value: p.bpm, step: 1, px: 12, major: 10, original: GROOVES[p.groove].bpm, resetLabel: 'Tempo típico del ritmo', label: tempoName(p.bpm), onInput: v => { arr.setBpm(v); }, onChange: v => { p.bpm = v; save(); paintMeta(); arr.setBpm(v); } }));
    sheet({ title: 'Tempo', size: 'medium', content });
  }
  function grooveSheet() {
    const s = sheet({ title: 'Ritmo', size: 'large' });
    s.setContent(h('div', STYLES.map(st => h('div.group-wrap', h('div.group-h', st.name), h('div.group', st.grooves.map(g => row({ title: GROOVES[g].name, subtitle: GROOVES[g].ts + ' · ' + GROOVES[g].bpm + ' BPM típico', chevron: false, trailing: g === p.groove ? h('span.check', ic('check')) : null, onClick: () => { p.groove = g; save(); paintMeta(); arr.setGroove(g); s.close(); if (arr.playing) play(); } })))))));
  }
  function instSheet() {
    actionSheet({ title: 'Sonido de los acordes', actions: COMP_INSTS.map(k => ({ label: SYNTHS[k].name, value: k === p.inst ? '✓' : '', icon: k.includes('guitar') || k === 'nylon' || k === 'electric' ? 'guitar' : k === 'pad' || k === 'synth' ? 'wave' : 'keys', onClick: () => { p.inst = k; arr.inst = k; save(); paintMeta(); } })) });
  }
  function mixSheet() {
    const parts = [['comp', 'Acordes', 'keys'], ['bass', 'Bajo', 'bass'], ['drums', 'Batería', 'drums'], ['melody', 'Melodía', 'pianoroll'], ['click', 'Clic', 'metronome']];
    p.vol = p.vol || {};
    sheet({ title: 'Mezcla', size: 'medium', content: h('div', parts.map(([k, n, icn]) => h('div.mix-row', h('button.mr-ic' + (arr.parts[k] ? '' : '.muted'), { type: 'button', 'aria-label': 'Activar o silenciar ' + n, onclick: e => { arr.parts[k] = !arr.parts[k]; e.currentTarget.style.opacity = arr.parts[k] ? 1 : .35; if (k === 'click') paintTransport(); }, style: `opacity:${arr.parts[k] ? 1 : .35}` }, ic(icn)),
      h('div.mr-main', h('div.mr-name', n), slider({ min: 0, max: 1.2, step: .01, value: arr.vol[k], cls: 'mix', onInput: v => { arr.setVolume(k, v); p.vol[k] = v; }, onChange: save }))))) });
  }
  async function rename() { const n = await promptDialog('Nombre del proyecto', p.name); if (n && n.trim()) { p.name = n.trim(); sc.setTitle(p.name); save(); } }
  function paintAll() { paintMeta(); paintSections(); paintPalette(); }

  sc.body.append(metaRow, secHost);
  paintAll(); paintTransport();
  const offN = bus.on('notation', paintAll), offS = bus.on('settings', ch => { if ('degrees' in ch) paintAll(); });
  return {
    ...sc, title: p.name, recent: { title: p.name, subtitle: 'Proyecto', kind: 'studio' },
    onShow() { if (!panel.isConnected) document.getElementById('app').appendChild(panel); document.getElementById('dock').classList.add('studio-mode'); },
    onHide() { arr.stop(); panel.remove(); document.getElementById('dock').classList.remove('studio-mode'); },
    destroy() { arr.stop(); panel.remove(); document.getElementById('dock').classList.remove('studio-mode'); offN(); offS(); },
  };
}

/* =================== Exportación =================== */
function projectText(p) {
  const key = { root: p.key, mode: p.mode };
  let t = `${p.name}\nTono: ${keyName(p.key, p.mode)} · ${p.bpm} BPM · ${GROOVES[p.groove].name} (${GROOVES[p.groove].ts})\n`;
  for (const s of p.sections) {
    t += `\n[${s.name}]\n`;
    for (let i = 0; i < s.bars.length; i += 4) t += '| ' + s.bars.slice(i, i + 4).map(b => (b.chords.map(c => chordName(c, { key })).join(' ') || '-').padEnd(8)).join('| ') + '|\n';
    t += '  ' + s.bars.map(b => b.chords.map(c => degreeOf(c, p.key, p.mode)).join('/') || '-').join(' · ') + '\n';
  }
  return t;
}
function projectChordPro(p) {
  const key = { root: p.key, mode: p.mode };
  const n = c => chordName(c, { key, notation: 'american' }).replace(/♯/g, '#').replace(/♭/g, 'b');
  let t = `{title: ${p.name}}\n{key: ${n({ root: p.key, type: p.mode === 'minor' ? 'm' : '' })}}\n{tempo: ${p.bpm}}\n{time: ${GROOVES[p.groove].ts}}\n`;
  for (const s of p.sections) t += `\n{comment: ${s.name}}\n` + s.bars.map(b => b.chords.length ? b.chords.map(c => `[${n(c)}]`).join(' ') : '[N.C.]').join(' | ') + '\n';
  return t;
}
const GM_DRUMS = { kick: 36, snare: 38, rim: 37, hh: 42, oh: 46, ride: 51, crash: 49, tomH: 50, tomM: 47, tomL: 43, clap: 39, cow: 56, clave: 75, guira: 82, shaker: 70, tamb: 54, congaH: 63, congaL: 64, bongoH: 60, bongoL: 61 };
function projectMidi(p) {
  const PPQ = 480;
  const g = GROOVES[p.groove], stepsPerBar = g.steps / (g.bars || 1);
  const beatsPerBar = g.ts === '6/8' ? 2 : g.ts === '3/4' ? 3 : 4;
  const tickPerStep = PPQ * beatsPerBar / stepsPerBar * (g.ts === '6/8' ? 1.5 : 1);
  const bars = []; p.sections.forEach(s => s.bars.forEach(b => bars.push(b)));
  const tracks = { chords: [], bass: [], drums: [], melody: [] };
  const note = (arr, ch, t, m, d, v) => { arr.push([t, 0x90 | ch, m, v], [t + Math.max(1, Math.round(d)), 0x80 | ch, m, 0]); };
  let prev = null;
  bars.forEach((b, bi) => {
    const t0 = Math.round(bi * stepsPerBar * tickPerStep);
    b.chords.forEach((c, k) => {
      const len = stepsPerBar * tickPerStep / b.chords.length, t = t0 + k * len;
      const notes = (prev = (function () { const vv = chordMidis(c, 60); return vv; })());
      notes.forEach(m => note(tracks.chords, 0, t, m, len * .98, 80));
      note(tracks.bass, 1, t, 28 + 12 + ((c.root - 4 + 12) % 12), len * .9, 96);
    });
    for (let st = 0; st < stepsPerBar; st++) {
      const gi = ((bi % (g.bars || 1)) * stepsPerBar + st) % g.steps;
      for (const lane in g.lanes) { const chh = g.lanes[lane][gi]; if (chh && chh !== '.' && GM_DRUMS[lane]) note(tracks.drums, 9, t0 + st * tickPerStep, GM_DRUMS[lane], tickPerStep * .5, chh === 'X' ? 120 : chh === 'o' ? 40 : 95); }
    }
    (b.melody || []).forEach(n => note(tracks.melody, 2, t0 + n.step * tickPerStep, n.midi, (n.len || 1) * tickPerStep * .95, 100));
  });
  const vlq = n => { const b = [n & 0x7f]; while ((n >>= 7)) b.unshift((n & 0x7f) | 0x80); return b; };
  const trk = (events, name, prog, ch) => {
    const ev = events.slice().sort((a, b) => a[0] - b[0] || (a[1] & 0xf0) - (b[1] & 0xf0));
    const out = [0, 0xff, 0x03, ...vlq(name.length), ...[...name].map(c => c.charCodeAt(0) & 0x7f)];
    if (prog != null) out.push(0, 0xc0 | ch, prog);
    let last = 0; for (const e of ev) { out.push(...vlq(e[0] - last), e[1], e[2], e[3]); last = e[0]; }
    out.push(0, 0xff, 0x2f, 0); return out;
  };
  const tempo = Math.round(60000000 / p.bpm * (g.ts === '6/8' ? 1 / 1.5 : 1));
  const [num, den] = g.ts.split('/').map(Number);
  const meta = [0, 0xff, 0x51, 3, (tempo >> 16) & 255, (tempo >> 8) & 255, tempo & 255, 0, 0xff, 0x58, 4, num, Math.log2(den), 24, 8, 0, 0xff, 0x2f, 0];
  const chunks = [meta, trk(tracks.chords, 'Acordes', { piano: 0, epiano: 4, guitar: 25, nylon: 24, electric: 27, pad: 89, synth: 81 }[p.inst] || 0, 0), trk(tracks.bass, 'Bajo', 33, 1), trk(tracks.drums, 'Bateria', null, 9), trk(tracks.melody, 'Melodia', 81, 2)];
  const head = [0x4d, 0x54, 0x68, 0x64, 0, 0, 0, 6, 0, 1, 0, chunks.length, (PPQ >> 8) & 255, PPQ & 255];
  const bytes = [...head];
  for (const c of chunks) bytes.push(0x4d, 0x54, 0x72, 0x6b, (c.length >> 24) & 255, (c.length >> 16) & 255, (c.length >> 8) & 255, c.length & 255, ...c);
  return new Blob([new Uint8Array(bytes)], { type: 'audio/midi' });
}
