// Widgets interactivos reutilizables para lecciones, herramientas y estilos.
import { h, ic, slider, chips, segmented, toast, tip, clamp } from '../ui.js';
import { settings, bus, projects } from '../store.js';
import {
  parseChord, chordName, noteName, midiName, parseNote, pcOf, SCALES, scalePcs, chordPcs, chordMidis, romanToChord,
  degreeOf, degreeLabel, keyName, prefersFlats, diatonic, INTERVALS, CIRCLE, signature, freqToMidi, midiToFreq, CHORD_BY_ID, tempoName,
} from '../theory.js';
import { guitarVoicings, ukeVoicings, voicingMidis, FRETTED, fretPositions, scaleBoxes, UKE_TUNINGS } from '../instruments.js';
import { playNote, playChord, drum, click, Transport, unlock, metronome, mic, engine, warm, DRUM_NAMES } from '../audio.js';
import { chordDiagram, fretboard, keyboard } from '../viz.js';
import { GROOVES, LANE_ORDER } from '../content/styles.js';
import { Arranger } from '../arranger.js';
import { PitchDetector, rms, median } from '../dsp.js';

/** Contexto de limpieza: los widgets registran cómo detenerse al salir de la página. */
const liveCtx = new Set();
bus.on('app:hidden', () => { [...liveCtx].forEach(c => c.cleanup()); });
export function createCtx() {
  const fns = new Set();
  const ctx = {
    add(fn) { fns.add(fn); liveCtx.add(ctx); return fn; },
    cleanup() { fns.forEach(f => { try { f(); } catch (e) { console.error(e); } }); liveCtx.delete(ctx); },
  };
  return ctx;
}
/** Sustituye {c:Em} y {n:E} por nombres según la notación. */
export function fmt(text) {
  return String(text).replace(/\{c:([^}]+)\}/g, (_, c) => { const ch = parseChord(c); return ch ? chordName(ch) : c; })
    .replace(/\{n:([^}]+)\}/g, (_, n) => { const pc = pcOf(n); return pc != null ? noteName(pc, { flats: /b|♭/.test(n) }) : n; });
}
const card = (...kids) => h('div.card', ...kids);
const wTitle = (t, sub) => h('div', { style: 'margin-bottom:10px' }, h('div.semibold', t), sub ? h('div.small.muted', sub) : null);
const playBtn = (onClick, label = 'Reproducir') => { const b = h('button.btn.tinted.sm', { type: 'button', onclick: onClick }, ic('play'), h('span', label)); b.setPlaying = p => { b.replaceChildren(ic(p ? 'stop' : 'play'), h('span', p ? 'Detener' : label)); }; return b; };

/* ---------- Acordes ---------- */
export function chordCards(names, inst = 'guitar', { onPick } = {}) {
  const row = h('div.dia-row', { style: 'padding:4px 0 6px' });
  for (const n of names) {
    const ch = typeof n === 'string' ? parseChord(n) : n; if (!ch) continue;
    row.appendChild(chordCard(ch, inst, { onPick }));
  }
  return row;
}
export function chordCard(ch, inst = 'guitar', { voicingIndex = 0, onPick, size = 1 } = {}) {
  const name = chordName(ch);
  let body, play;
  if (inst === 'keys' || inst === 'piano') {
    const notes = chordMidis(ch, 60);
    const marks = new Map(notes.map((m, i) => [m, { root: i === 0, label: noteName(m % 12) }]));
    body = keyboard({ from: 60, to: 83, marks, height: 84 });
    body.style.padding = '0'; body.style.width = '220px';
    play = () => playChord('piano', [chordMidis(ch, 48)[0], ...notes], { dir: 'block', dur: 1.8 });
  } else {
    const vs = inst === 'uke' ? ukeVoicings(ch) : guitarVoicings(ch);
    const v = vs[voicingIndex] || vs[0];
    if (!v) body = h('div.small.muted', { style: 'width:110px;height:120px;display:grid;place-items:center;text-align:center' }, 'Sin digitación');
    else body = chordDiagram(v, { size, strings: inst === 'uke' ? 4 : 6 });
    const tuning = inst === 'uke' ? UKE_TUNINGS[0].notes : FRETTED.guitar.tuning;
    play = () => v && playChord(inst === 'uke' ? 'nylon' : 'guitar', voicingMidis(v.frets, tuning), { dir: 'down', dur: 2.2 });
  }
  const c = h('button.dia-card', { type: 'button', 'aria-label': 'Tocar ' + name, onclick: () => { unlock(); play(); onPick && onPick(ch); } },
    h('div.cd-name', { style: 'font-weight:700' }, name), body, h('div.dc-t', CHORD_BY_ID[ch.type].name));
  return c;
}

/* ---------- Escalas ---------- */
export function scaleView({ root = 'C', id = 'major', inst = 'guitar', box = 0 } = {}, ctx) {
  const rootPc = typeof root === 'number' ? root : pcOf(root);
  const sc = SCALES[id];
  const pcs = scalePcs(rootPc, id);
  const flats = prefersFlats(rootPc, ['minor', 'pentaMinor', 'blues', 'dorian', 'phrygian', 'harmonicMinor', 'melodicMinor', 'locrian'].includes(id) ? 'minor' : 'major');
  let labelMode = 'notes';
  const wrap = card();
  const title = noteName(rootPc, { flats }) + ' ' + sc.name.toLowerCase().replace(/\s*\(.*\)/, '');
  wrap.appendChild(wTitle(title.charAt(0).toUpperCase() + title.slice(1), sc.iv.map(degreeLabel).join(' · ')));
  let viz, marksFn;
  if (inst === 'keys') {
    const from = 48 + rootPc, notes = [];
    for (let m = from; m <= from + 12; m++) if (pcs.includes(m % 12)) notes.push(m);
    marksFn = () => new Map(notes.map(m => [m, { root: m % 12 === rootPc, label: labelMode === 'notes' ? noteName(m % 12, { flats }) : degreeLabel((m - rootPc + 120) % 12) }]));
    viz = keyboard({ from: 48 + (rootPc > 5 ? rootPc - 5 : 0), to: 48 + rootPc + 19, marks: marksFn(), height: 110, onTap: m => playNote('piano', m, { dur: .8 }) });
    viz.style.padding = '0';
    viz._notes = notes;
  } else {
    const fr = FRETTED[inst] || FRETTED.guitar;
    const boxes = scaleBoxes(fr.tuning, rootPc, pcs);
    let range = box && boxes[box - 1] ? boxes[box - 1] : { from: 0, to: fr.frets };
    const getPos = () => fretPositions(fr.tuning, pcs, range);
    marksFn = () => getPos().map(p => ({ s: p.s, f: p.f, root: p.pc === rootPc, label: labelMode === 'notes' ? noteName(p.pc, { flats }) : degreeLabel((p.pc - rootPc + 12) % 12) }));
    viz = fretboard({ tuning: fr.tuning, frets: fr.frets, marks: marksFn(), onTap: p => playNote(inst.startsWith('bass') ? 'bass' : 'guitar', p.midi, { dur: 1 }) });
    viz.style.padding = '0';
    if (boxes.length) {
      const opts = [{ value: 0, label: 'Todo', sm: true }, ...boxes.map(b => ({ value: b.id, label: 'Pos. ' + b.id, sm: true }))];
      const ch = chips(opts, box || 0, v => { range = v && boxes[v - 1] ? boxes[v - 1] : { from: 0, to: fr.frets }; viz.update(marksFn()); if (v) viz.scrollToFret(range.from); });
      ch.style.padding = '0 0 10px'; wrap.appendChild(ch);
    }
    viz._positions = () => getPos().slice().sort((a, b) => a.midi - b.midi || a.s - b.s).filter((p, i, arr) => !i || arr[i - 1].midi !== p.midi);
    if (box && boxes[box - 1]) viz.scrollToFret(boxes[box - 1].from);
  }
  wrap.appendChild(viz);
  let tr = null;
  const btn = playBtn(() => { if (tr) return stop(); start(); }, 'Tocar escala');
  function start() {
    unlock();
    let seq;
    if (inst === 'keys') seq = viz._notes.map(m => ({ midi: m, k: m }));
    else seq = viz._positions().slice(0, 16).map(p => ({ midi: p.midi, s: p.s, f: p.f }));
    seq = seq.concat(seq.slice(0, -1).reverse());
    const instr = inst === 'keys' ? 'piano' : inst.startsWith('bass') ? 'bass' : 'guitar';
    tr = new Transport({ bpm: 100, spb: 1, onStep: (i, t) => {
      if (i >= seq.length) { setTimeout(stop, 300); return; }
      const n = seq[i]; playNote(instr, n.midi, { when: t, dur: .5 });
      setTimeout(() => { if (inst === 'keys') viz.flash(n.midi); else viz.flash(n.s, n.f); }, Math.max(0, (t - engine.time) * 1000));
    } });
    tr.start(); btn.setPlaying(true);
  }
  function stop() { if (tr) tr.stop(); tr = null; btn.setPlaying(false); }
  ctx && ctx.add(stop);
  const lab = segmented([{ value: 'notes', label: 'Notas' }, { value: 'deg', label: 'Grados' }], 'notes', v => { labelMode = v; viz.update(marksFn()); }, 'flush');
  lab.style.width = '150px';
  wrap.appendChild(h('div.flex.between.mt-12', btn, lab));
  wrap.appendChild(h('p.small.muted.mt-12', sc.desc + ' ', h('b', 'Uso: '), sc.use));
  return wrap;
}

/* ---------- Rasgueo ---------- */
export function strumPlayer({ pattern = 'D.DU.UDU', bpm = 80, chords = ['G', 'D', 'Em', 'C'], arp = false, groove, ts } = {}, ctx) {
  const slots = pattern.length;
  const spb = slots === 6 ? 3 : slots / 4;
  const parsed = chords.map(c => typeof c === 'string' ? parseChord(c) : c);
  const voicings = parsed.map(c => { const v = guitarVoicings(c)[0]; return v ? voicingMidis(v.frets) : chordMidis(c, 48); });
  const wrap = card();
  const count = slots === 8 ? ['1', 'y', '2', 'y', '3', 'y', '4', 'y'] : slots === 6 ? ['1', '2', '3', '4', '5', '6'] : Array.from({ length: slots }, (_, i) => i % 4 === 0 ? String(i / 4 + 1) : ['', 'e', 'y', 'a'][i % 4]);
  const cells = [...pattern].map((c, i) => {
    let inner;
    if (arp) inner = h('span', { style: 'font-weight:800' }, c === '.' ? '·' : c);
    else inner = c === 'D' ? ic('arrowDown') : c === 'U' ? ic('arrowUp') : c === 'x' ? h('span', { style: 'font-weight:800' }, '×') : h('span', '·');
    const ar = h('div.ar' + (c === '.' ? '.rest' : ''), inner);
    return { el: h('div.sb', ar, h('span.cnt', count[i] || '')), ar };
  });
  const chordRow = h('div.chips', { style: 'padding:0;justify-content:center;flex-wrap:wrap' }, parsed.map(c => h('span.chip.sm', chordName(c))));
  wrap.appendChild(h('div.strum' + (slots > 8 ? '.dense' : ''), { style: `--n:${slots}` }, cells.map(c => c.el)));
  wrap.appendChild(h('div.mt-12', chordRow));
  let tempo = bpm, tr = null;
  const g = groove && GROOVES[groove];
  const btn = playBtn(() => tr ? stop() : start());
  const tl = h('span.small.muted.tnum', tempo + ' BPM');
  const sl = slider({ min: 40, max: 180, value: tempo, onInput: v => { tempo = v; tl.textContent = v + ' BPM'; tr && tr.setBpm(v); } });
  wrap.appendChild(h('div.flex.mt-12', btn, h('div.grow', sl), tl));
  function start() {
    unlock(); warm('guitar', voicings.flat());
    tr = new Transport({ bpm: tempo, spb, onStep: (i, t, sd) => {
      const slot = i % slots, bar = Math.floor(i / slots) % parsed.length;
      const c = pattern[slot], notes = voicings[bar];
      if (slot % spb === 0) drum(slot === 0 ? 'kick' : (slots === 6 ? slot === 3 : slot % (spb * 2) === spb) ? 'rim' : 'hh', { when: t, vel: .45 });
      if (g && g.steps === 16 && slots === 8 && !arp) { for (const lane of ['shaker', 'guira', 'clap']) { const p = g.lanes[lane]; if (p && p[slot * 2] !== '.') drum(lane, { when: t, vel: .4 }); } }
      if (arp && c !== '.') {
        const sorted = notes.slice().sort((a, b) => a - b); const k = +c - 1;
        const m = k === 0 ? sorted[0] : sorted[Math.max(1, sorted.length - 4 + k)] ?? sorted[sorted.length - 1];
        playNote('nylon', m, { when: t, dur: sd * 3, vel: .7 });
      } else if (c === 'D') playChord('guitar', notes, { when: t, dur: sd * 2.2, dir: 'down', vel: slot === 0 ? .85 : .7 });
      else if (c === 'U') playChord('guitar', notes.slice(-4), { when: t, dur: sd * 1.6, dir: 'up', vel: .55 });
      else if (c === 'x') playChord('guitar', notes, { when: t, dur: .04, dir: 'down', vel: .5 });
      setTimeout(() => {
        cells.forEach((cl, k) => cl.ar.classList.toggle('now', k === slot));
        [...chordRow.children].forEach((ch, k) => ch.classList.toggle('on', k === bar));
      }, Math.max(0, (t - engine.time) * 1000));
    } });
    tr.start(); btn.setPlaying(true);
  }
  function stop() { if (tr) tr.stop(); tr = null; btn.setPlaying(false); cells.forEach(c => c.ar.classList.remove('now')); [...chordRow.children].forEach(c => c.classList.remove('on')); }
  ctx && ctx.add(stop);
  return wrap;
}

/* ---------- Groove de batería (editable) ---------- */
export function groovePlayer(grooveId, ctx, { compact = false } = {}) {
  const base = GROOVES[grooveId];
  let lanes = JSON.parse(JSON.stringify(base.lanes));
  const wrap = card();
  wrap.appendChild(wTitle(base.name, `${base.ts} · ${base.bpm} BPM · toca una casilla para editar`));
  const gridWrap = h('div', { style: 'overflow-x:auto;margin:0 -16px' });
  const grid = h('div.groove-grid');
  gridWrap.appendChild(grid);
  wrap.appendChild(gridWrap);
  let cellsByStep = [];
  function draw() {
    const names = LANE_ORDER.filter(l => lanes[l] && lanes[l].length);
    grid.style.gridTemplateColumns = `auto repeat(${base.steps}, minmax(18px, 1fr))`;
    grid.replaceChildren(); cellsByStep = Array.from({ length: base.steps }, () => []);
    for (const ln of names) {
      grid.appendChild(h('div.gl', DRUM_NAMES[ln] || ln));
      [...lanes[ln]].forEach((ch, i) => {
        const cls = ch === 'X' ? '.acc' : ch === 'x' ? '.on' : ch === 'o' ? '.soft' : (i % base.spb === 0 ? '.beat' : '');
        const cell = h('button.gc' + cls, { type: 'button', 'aria-label': `${DRUM_NAMES[ln]} paso ${i + 1}`, onclick: () => {
          const cyc = { '.': 'x', x: 'X', X: 'o', o: '.' };
          const arr = [...lanes[ln]]; arr[i] = cyc[arr[i]] || 'x'; lanes[ln] = arr.join('');
          if (arr[i] !== '.') drum(ln, { vel: arr[i] === 'X' ? 1 : arr[i] === 'o' ? .3 : .8 });
          draw();
        } });
        grid.appendChild(cell); cellsByStep[i].push(cell);
      });
    }
  }
  draw();
  let tempo = base.bpm, tr = null, last = -1;
  const btn = playBtn(() => tr ? stop() : start());
  const tl = h('span.small.muted.tnum', tempo + ' BPM');
  const sl = slider({ min: 40, max: 220, value: tempo, onInput: v => { tempo = v; tl.textContent = v + ' BPM'; tr && tr.setBpm(v); } });
  const reset = h('button.icon-btn.sm', { type: 'button', 'aria-label': 'Restablecer', onclick: () => { lanes = JSON.parse(JSON.stringify(base.lanes)); draw(); } }, ic('undo'));
  wrap.appendChild(h('div.flex.mt-12', btn, h('div.grow', sl), tl, reset));
  function start() {
    unlock();
    tr = new Transport({ bpm: tempo, spb: base.spb, onStep: (i, t) => {
      const st = i % base.steps;
      for (const ln in lanes) { const ch = lanes[ln][st]; if (ch && ch !== '.') drum(ln, { when: t, vel: ch === 'X' ? 1 : ch === 'o' ? .3 : .78 }); }
      setTimeout(() => { if (last >= 0) cellsByStep[last] && cellsByStep[last].forEach(c => c.classList.remove('now')); cellsByStep[st] && cellsByStep[st].forEach(c => c.classList.add('now')); last = st; }, Math.max(0, (t - engine.time) * 1000));
    } });
    tr.start(); btn.setPlaying(true);
  }
  function stop() { if (tr) tr.stop(); tr = null; btn.setPlaying(false); if (last >= 0 && cellsByStep[last]) cellsByStep[last].forEach(c => c.classList.remove('now')); last = -1; }
  ctx && ctx.add(stop);
  return wrap;
}

/* ---------- Progresión con banda ---------- */
function resolveProg({ roman, key = 'C', mode = 'major', chords }) {
  const keyPc = pcOf(key);
  const list = chords ? chords.map(c => typeof c === 'string' ? parseChord(c) : c) : roman.map(r => romanToChord(r, keyPc));
  return { keyPc, list };
}
export function progressionPlayer(opts, ctx, { showOpen = true } = {}) {
  const { roman, mode = 'major', groove = 'pop', inst = 'piano' } = opts;
  let { keyPc, list } = resolveProg(opts);
  let transpose = 0;
  const wrap = card();
  const row = h('div.chips', { style: 'padding:0;flex-wrap:wrap' });
  const keyLbl = h('span.pill-badge.accent');
  function paint() {
    const k = { root: (keyPc + transpose + 12) % 12, mode };
    keyLbl.textContent = keyName(k.root, mode);
    row.replaceChildren(...list.map((c, i) => {
      const t = { ...c, root: (c.root + transpose + 12) % 12, bass: c.bass != null ? (c.bass + transpose + 12) % 12 : null };
      return h('span.chip', { dataset: { i } }, chordName(t, { key: k }), h('span.deg', roman ? (settings.get('degrees') === 'nashville' ? degreeOf(c, keyPc, mode, 'nashville') : roman[i]) : degreeOf(c, keyPc, mode)));
    }));
  }
  paint();
  const arr = new Arranger({ bpm: opts.bpm || GROOVES[groove].bpm, groove, inst, onPos: p => { if (p.bar != null) [...row.children].forEach((c, i) => c.classList.toggle('on', i === p.bar)); }, onStop: () => btn.setPlaying(false) });
  const seq = () => list.map(c => ({ chords: [{ ...c, root: (c.root + transpose + 12) % 12, bass: c.bass != null ? (c.bass + transpose + 12) % 12 : null }] }));
  const btn = playBtn(() => { if (arr.playing) { arr.stop(); btn.setPlaying(false); [...row.children].forEach(c => c.classList.remove('on')); } else { arr.setSequence(seq()); arr.play(); btn.setPlaying(true); } });
  const tDown = h('button.icon-btn.sm.filled', { type: 'button', 'aria-label': 'Bajar medio tono', onclick: () => { transpose--; paint(); if (arr.playing) arr.setSequence(seq()); } }, ic('minus'));
  const tUp = h('button.icon-btn.sm.filled', { type: 'button', 'aria-label': 'Subir medio tono', onclick: () => { transpose++; paint(); if (arr.playing) arr.setSequence(seq()); } }, ic('plus'));
  wrap.appendChild(h('div.flex.between', { style: 'margin-bottom:10px' }, h('div.semibold', opts.name || 'Progresión'), h('div.flex', { style: 'gap:6px' }, tDown, keyLbl, tUp)));
  if (opts.note) wrap.appendChild(h('p.small.muted', { style: 'margin:-4px 0 10px' }, opts.note));
  wrap.appendChild(row);
  const open = showOpen ? h('button.btn.plain.sm', { type: 'button', onclick: () => { const p = projectFromProgression({ ...opts, keyPc: (keyPc + transpose + 12) % 12, list: seq().map(b => b.chords[0]) }); window.tonicaNav.go('estudio/proyecto/' + p.id); } }, ic('studio'), 'Abrir en Estudio') : null;
  wrap.appendChild(h('div.flex.between.mt-12', btn, h('span.small.muted', GROOVES[groove].name + ' · ' + (opts.bpm || GROOVES[groove].bpm) + ' BPM'), open));
  ctx && ctx.add(() => { arr.stop(); });
  return wrap;
}
export function projectFromProgression(o) {
  const id = 'p' + Date.now().toString(36);
  const bars = (o.list || resolveProg(o).list).map(c => ({ chords: [c] }));
  const p = {
    id, name: o.name || 'Nueva progresión', key: o.keyPc != null ? o.keyPc : pcOf(o.key || 'C'), mode: o.mode || 'major',
    bpm: o.bpm || GROOVES[o.groove || 'pop'].bpm, groove: o.groove || 'pop', inst: o.inst || 'piano',
    sections: [{ id: 's1', name: 'Verso', color: '#FA2D48', bars: bars.map(b => ({ ...b })) }, { id: 's2', name: 'Coro', color: '#FF9500', bars: bars.map(b => ({ ...b })) }],
    created: Date.now(), updated: Date.now(),
  };
  projects.save(p);
  return p;
}

/* ---------- Línea de bajo ---------- */
export function basslinePlayer({ groove = 'pop', key = 'C', mode = 'major', roman, bpm }, ctx) {
  const { keyPc, list } = resolveProg({ roman, key, mode });
  const g = GROOVES[groove];
  const wrap = card();
  wrap.appendChild(wTitle('Línea de bajo · ' + g.name, keyName(keyPc, mode) + ' · patrón: ' + g.bass.replace(/\./g, '·')));
  const fb = fretboard({ tuning: FRETTED.bass4.tuning, frets: 12, marks: [] });
  fb.style.padding = '0';
  const row = h('div.chips', { style: 'padding:0;flex-wrap:wrap;margin-bottom:10px' }, list.map(c => h('span.chip.sm', chordName(c, { key: { root: keyPc, mode } }))));
  wrap.append(row, fb);
  const showChord = c => {
    const pcs = chordPcs(c).slice(0, 3);
    fb.update(fretPositions(FRETTED.bass4.tuning, pcs, { from: 0, to: 12 }).map(p => ({ s: p.s, f: p.f, root: p.pc === c.root, label: p.pc === c.root ? 'R' : degreeLabel((p.pc - c.root + 12) % 12) })));
  };
  showChord(list[0]);
  let withComp = false;
  const arr = new Arranger({ bpm: bpm || g.bpm, groove, inst: 'piano', parts: { comp: false }, onPos: p => { if (p.bar != null) { [...row.children].forEach((c, i) => c.classList.toggle('on', i === p.bar)); if (p.chord) showChord(p.chord); } }, onStop: () => btn.setPlaying(false) });
  arr.setSequence(list.map(c => ({ chords: [c] })));
  const btn = playBtn(() => { if (arr.playing) { arr.stop(); btn.setPlaying(false); } else { arr.play(); btn.setPlaying(true); } });
  const compT = h('button.chip.sm', { type: 'button', onclick: () => { withComp = !withComp; arr.parts.comp = withComp; compT.classList.toggle('on', withComp); } }, 'Con acordes');
  const bassT = h('button.chip.sm.on', { type: 'button', onclick: () => { arr.parts.bass = !arr.parts.bass; bassT.classList.toggle('on', arr.parts.bass); } }, 'Bajo de guía');
  wrap.appendChild(h('div.flex.mt-12.wrap', btn, bassT, compT));
  ctx && ctx.add(() => arr.stop());
  return wrap;
}

/* ---------- Teclado con acordes ---------- */
export function keysView({ chords = [], inversions = false, highlight, from = 'C3', to = 'C5', label = false } = {}) {
  const wrap = card();
  const f = parseNote(from), t = parseNote(to);
  const kb = keyboard({ from: chords.length ? 48 : f, to: chords.length ? 76 : t, marks: new Map(), height: 110, onTap: m => playNote('piano', m, { dur: 1 }) });
  kb.style.padding = '0';
  if (highlight) kb.update(new Map(highlight.map(n => { const m = parseNote(n); return [m, { root: highlight.length <= 4, label: label ? (highlight.length <= 4 ? midiName(m) : noteName(m % 12)) : '' }]; })));
  let cur = null, inv = 0;
  const show = () => {
    if (!cur) return;
    const notes = chordMidis(cur, 60, inv);
    kb.update(new Map(notes.map((m, i) => [m, { root: m % 12 === cur.root, label: noteName(m % 12) }])));
    playChord('piano', [48 + cur.root - (cur.root > 7 ? 12 : 0), ...notes], { dir: 'block', dur: 1.6 });
  };
  if (chords.length) {
    const parsed = chords.map(parseChord);
    const ch = chips(parsed.map((c, i) => ({ value: i, label: chordName(c) })), -1, i => { unlock(); cur = parsed[i]; if (cur.bass != null) { const ivs = chordMidis(cur, 60).map(m => m % 12); inv = Math.max(0, ivs.indexOf(cur.bass)); } show(); });
    ch.style.padding = '0 0 10px';
    wrap.appendChild(ch);
    if (inversions) {
      const invCh = chips([{ value: 0, label: 'Fundamental', sm: true }, { value: 1, label: '1ª inversión', sm: true }, { value: 2, label: '2ª inversión', sm: true }], 0, v => { inv = v; show(); });
      invCh.style.padding = '0 0 10px';
      wrap.appendChild(invCh);
    }
  }
  wrap.appendChild(kb);
  return wrap;
}

/* ---------- Notas en el diapasón (con juego) ---------- */
export function notesView({ inst = 'bass4', strings } = {}) {
  const fr = FRETTED[inst];
  const wrap = card();
  const show = () => fretPositions(fr.tuning, [...Array(12).keys()], { from: 0, to: 12 }).filter(p => !strings || strings.includes(p.s)).map(p => ({ s: p.s, f: p.f, label: noteName(p.pc), root: p.pc === 0 }));
  let target = null, score = 0, tries = 0;
  const status = h('div.small.muted', 'Toca una nota para oírla.');
  const fb = fretboard({ tuning: fr.tuning, frets: 12, marks: show(), onTap: p => {
    playNote(inst.startsWith('bass') ? 'bass' : 'guitar', p.midi, { dur: 1 });
    if (target != null) {
      tries++;
      if (p.midi % 12 === target && (!strings || strings.includes(p.s))) { score++; status.textContent = `¡Bien! ${score}/${tries}`; next(); }
      else status.textContent = `Esa es ${noteName(p.midi % 12)}. Busca ${noteName(target)} (${score}/${tries})`;
    }
  } });
  fb.style.padding = '0';
  const quizBtn = h('button.btn.tinted.sm', { type: 'button', onclick: () => { if (target == null) { score = 0; tries = 0; fb.update([]); next(); quizBtn.replaceChildren(ic('xmark'), 'Terminar'); } else { target = null; fb.update(show()); status.textContent = `Resultado: ${score} de ${tries}`; quizBtn.replaceChildren(ic('target'), 'Encuentra la nota'); } } }, ic('target'), 'Encuentra la nota');
  function next() { target = Math.floor(Math.random() * 12); status.innerHTML = ''; status.append('Encuentra: ', h('b', { style: 'font-size:1.3em;color:var(--label)' }, noteName(target))); }
  wrap.append(fb, h('div.flex.between.mt-12', quizBtn, status));
  return wrap;
}

/* ---------- Metrónomo en línea ---------- */
export function metroInline({ bpm = 60, label = '', sub = 1, ts = '4/4' } = {}, ctx) {
  const wrap = card();
  const lbl = h('div.big-readout', { style: 'font-size:34px' }, bpm);
  let my = false;
  const btn = h('button.icon-btn.filled', { type: 'button', 'aria-label': 'Metrónomo', style: 'width:52px;height:52px;background:var(--accent);color:var(--on-accent)', onclick: () => {
    if (metronome.state.running && my) { metronome.stop(); my = false; } else { metronome.set({ bpm, sub, ts }); metronome.start(); my = true; }
    paint();
  } }, ic('play'));
  const minus = h('button.icon-btn.sm.filled', { type: 'button', 'aria-label': 'Menos', onclick: () => { bpm = Math.max(30, bpm - 5); lbl.textContent = bpm; if (my) metronome.set({ bpm }); } }, ic('minus'));
  const plus = h('button.icon-btn.sm.filled', { type: 'button', 'aria-label': 'Más', onclick: () => { bpm = Math.min(240, bpm + 5); lbl.textContent = bpm; if (my) metronome.set({ bpm }); } }, ic('plus'));
  const dots = h('div.beats', { style: 'margin:8px 0 0;gap:6px' });
  const n = +ts.split('/')[0];
  for (let i = 0; i < n; i++) dots.appendChild(h('i' + (i === 0 ? '.acc' : ''), { style: 'width:12px;height:12px' }));
  const paint = () => { btn.replaceChildren(ic(metronome.state.running && my ? 'stop' : 'play')); };
  const off = metronome.on(st => { if (!wrap.isConnected && wrap._mounted) { off(); return; } if (!my) return; [...dots.children].forEach((d, i) => d.classList.toggle('on', st.running && i === st.beat)); if (!st.running) { my = false; paint(); } });
  requestAnimationFrame(() => { wrap._mounted = true; });
  ctx && ctx.add(() => { if (my) metronome.stop(); });
  wrap.append(h('div.flex', btn, h('div.grow', h('div.flex', minus, lbl, h('span.small.muted', 'BPM'), plus), label ? h('div.small.muted.mt-4', label) : null)), dots);
  return wrap;
}

/* ---------- Rudimentos ---------- */
export function stickingPlayer({ pattern = 'RLRL', bpm = 70, name = 'Rudimento', accents = [0] } = {}, ctx) {
  const wrap = card();
  wrap.appendChild(wTitle(name, 'R = derecha · L = izquierda · subrayado = acento'));
  const boxes = [...pattern].map((c, i) => h('span' + (c === 'L' ? '.l' : '') + (accents.includes(i) ? '.acc' : ''), c === 'L' ? 'I' : 'D'));
  boxes.forEach((b, i) => b.setAttribute('aria-label', (pattern[i] === 'L' ? 'izquierda' : 'derecha')));
  wrap.appendChild(h('div.sticking', { style: 'padding:0' }, boxes));
  wrap.appendChild(h('div.small.muted.center.mt-8', 'D = derecha · I = izquierda'));
  let tempo = bpm, tr = null;
  const btn = playBtn(() => tr ? stop() : start());
  const tl = h('span.small.muted.tnum', tempo + ' BPM');
  const sl = slider({ min: 40, max: 200, value: tempo, onInput: v => { tempo = v; tl.textContent = v + ' BPM'; tr && tr.setBpm(v); } });
  wrap.appendChild(h('div.flex.mt-12', btn, h('div.grow', sl), tl));
  const spb = pattern.length % 3 === 0 && pattern.length % 4 !== 0 ? 3 : (pattern.length >= 8 ? 4 : 2);
  function start() {
    unlock();
    tr = new Transport({ bpm: tempo, spb, onStep: (i, t) => {
      const k = i % pattern.length;
      drum('snare', { when: t, vel: accents.includes(k) ? 1 : .45 });
      if (i % spb === 0) click({ when: t, accent: k === 0, vol: .5 });
      setTimeout(() => boxes.forEach((b, j) => b.classList.toggle('now', j === k)), Math.max(0, (t - engine.time) * 1000));
    } });
    tr.start(); btn.setPlaying(true);
  }
  function stop() { if (tr) tr.stop(); tr = null; btn.setPlaying(false); boxes.forEach(b => b.classList.remove('now')); }
  ctx && ctx.add(stop);
  return wrap;
}

/* ---------- Micrófono: lector de tono compartido ---------- */
export function pitchReader(onPitch, { minF = 70, maxF = 1200 } = {}) {
  let raf = null, an = null, det = null, buf = null, src = null, hist = [];
  return {
    async start() {
      const m = await mic.open(); src = m.source;
      an = m.ctx.createAnalyser(); an.fftSize = 4096; src.connect(an);
      buf = new Float32Array(an.fftSize); det = new PitchDetector(m.ctx.sampleRate, an.fftSize);
      const loop = () => {
        an.getFloatTimeDomainData(buf);
        const level = rms(buf);
        let f = 0;
        if (level > .008) { const r = det.detect(buf, { minF, maxF }); f = r.freq; }
        if (f) { hist.push(f); if (hist.length > 5) hist.shift(); } else hist = [];
        onPitch(hist.length >= 3 ? median(hist) : 0, level);
        raf = requestAnimationFrame(loop);
      };
      loop();
    },
    stop() { cancelAnimationFrame(raf); raf = null; if (an && src) try { src.disconnect(an); } catch (e) { /* ok */ } if (an) mic.close(); an = null; },
    get running() { return !!raf; },
  };
}
function micErrorMsg(e) {
  if (e && (e.name === 'NotAllowedError' || e.name === 'SecurityError')) return 'Permite el micrófono en Ajustes › Safari › Micrófono (o en el candado de la barra de direcciones).';
  if (!mic.supported()) return 'Este navegador no permite usar el micrófono. Abre Tónica en Safari o Chrome con https.';
  return 'No se pudo abrir el micrófono: ' + (e && e.message || e);
}
export { micErrorMsg };

/* ---------- Ejercicio de afinación vocal ---------- */
export function pitchExercise({ notes = ['C4'], label = 'Canta cada nota', listenOnly = false } = {}, ctx) {
  const midis = notes.map(parseNote);
  const wrap = card();
  wrap.appendChild(wTitle(label, listenOnly ? 'Escucha la secuencia' : 'Escucha, luego canta con el micrófono'));
  const row = h('div.chips', { style: 'padding:0;flex-wrap:wrap' }, midis.map(m => h('span.chip.sm', midiName(m))));
  wrap.appendChild(row);
  const listen = h('button.btn.tinted.sm', { type: 'button', onclick: () => {
    unlock(); const t0 = engine.time + .05;
    midis.forEach((m, i) => { playNote('piano', m, { when: t0 + i * .6, dur: .55 }); setTimeout(() => [...row.children].forEach((c, k) => c.classList.toggle('on', k === i)), i * 600); });
    setTimeout(() => [...row.children].forEach(c => c.classList.remove('on')), midis.length * 600 + 100);
  } }, ic('speaker'), 'Escuchar');
  const ctrls = h('div.flex.mt-12.wrap', listen);
  wrap.appendChild(ctrls);
  if (listenOnly) return wrap;
  const readout = h('div.big-readout', { style: 'font-size:40px' }, '—');
  const meter = h('div', { style: 'position:relative;height:10px;border-radius:5px;background:var(--fill-2);margin:8px 0 4px;overflow:hidden' });
  const needle = h('div', { style: 'position:absolute;top:0;bottom:0;width:4px;border-radius:2px;left:50%;background:var(--accent);transition:left 80ms' });
  meter.append(h('div', { style: 'position:absolute;top:0;bottom:0;left:45%;width:10%;background:color-mix(in srgb,var(--green) 35%,transparent)' }), needle);
  const info = h('div.small.muted.center', 'Pulsa «Cantar» y entona la primera nota.');
  const live = h('div.hidden.mt-12', readout, meter, info);
  wrap.appendChild(live);
  let idx = 0, hold = 0, last = performance.now(), okCount = 0;
  const reader = pitchReader((f) => {
    const now = performance.now(), dt = now - last; last = now;
    const target = midis[idx];
    if (!f) { readout.textContent = '—'; needle.style.left = '50%'; hold = 0; return; }
    let m = freqToMidi(f);
    while (m - target > 6) m -= 12; while (target - m > 6) m += 12; // perdona la octava
    const cents = (m - target) * 100;
    readout.textContent = midiName(Math.round(freqToMidi(f)));
    needle.style.left = clamp(50 + cents / 2, 2, 98) + '%';
    if (Math.abs(cents) < 30) { hold += dt; if (hold > 650) { okCount++; row.children[idx].style.background = 'var(--green)'; row.children[idx].style.color = '#fff'; idx++; hold = 0; if (idx >= midis.length) { finish(); return; } playNote('piano', midis[idx], { dur: .6, vel: .5 }); info.textContent = 'Ahora: ' + midiName(midis[idx]); } }
    else hold = Math.max(0, hold - dt);
  }, { minF: 60, maxF: 1400 });
  function finish() { reader.stop(); singBtn.replaceChildren(ic('mic'), 'Cantar de nuevo'); info.textContent = `¡Completado! ${okCount} de ${midis.length} notas afinadas.`; }
  const singBtn = h('button.btn.filled.sm', { type: 'button', onclick: async () => {
    if (reader.running) { reader.stop(); singBtn.replaceChildren(ic('mic'), 'Cantar'); return; }
    unlock(); idx = 0; okCount = 0; [...row.children].forEach(c => { c.style.background = ''; c.style.color = ''; });
    live.classList.remove('hidden'); info.textContent = 'Canta: ' + midiName(midis[0]);
    try { await reader.start(); playNote('piano', midis[0], { dur: .7, vel: .5 }); singBtn.replaceChildren(ic('stop'), 'Detener'); }
    catch (e) { info.textContent = micErrorMsg(e); }
  } }, ic('mic'), 'Cantar');
  ctrls.appendChild(singBtn);
  ctx && ctx.add(() => reader.stop());
  return wrap;
}

/* ---------- Rango vocal ---------- */
export function rangeTest(ctx) {
  const wrap = card();
  const lo = h('div.big-readout', { style: 'font-size:40px' }, '—'), hi = h('div.big-readout', { style: 'font-size:40px' }, '—');
  const cur = h('div.center.muted', 'Nota actual: —');
  const type = h('div.center.semibold.mt-8', '');
  wrap.append(h('div.flex', { style: 'justify-content:space-around' }, h('div.center', h('div.small.muted', 'Más grave'), lo), h('div.center', h('div.small.muted', 'Más aguda'), hi)), cur, type);
  let min = null, max = null, stable = [];
  const reader = pitchReader(f => {
    if (!f) { cur.textContent = 'Nota actual: —'; stable = []; return; }
    const m = Math.round(freqToMidi(f));
    cur.textContent = 'Nota actual: ' + midiName(m);
    stable.push(m); if (stable.length > 12) stable.shift();
    if (stable.length >= 10 && stable.every(x => Math.abs(x - m) <= 1)) {
      if (min == null || m < min) { min = m; lo.textContent = midiName(m); }
      if (max == null || m > max) { max = m; hi.textContent = midiName(m); }
      type.textContent = guessVoice(min, max);
    }
  }, { minF: 60, maxF: 1400 });
  const btn = h('button.btn.filled', { type: 'button', onclick: async () => {
    if (reader.running) { reader.stop(); btn.replaceChildren(ic('mic'), 'Continuar'); return; }
    try { await reader.start(); btn.replaceChildren(ic('stop'), 'Detener'); } catch (e) { toast(micErrorMsg(e), { icon: 'warn', ms: 5000 }); }
  } }, ic('mic'), 'Empezar');
  const reset = h('button.btn.sm', { type: 'button', onclick: () => { min = max = null; lo.textContent = hi.textContent = '—'; type.textContent = ''; } }, ic('undo'), 'Reiniciar');
  wrap.appendChild(h('div.flex.mt-16', { style: 'justify-content:center' }, btn, reset));
  wrap.appendChild(tip('Canta un «aaa» cómodo y ve bajando hasta tu nota más grave; luego sube hasta la más aguda sin forzar. Sostén cada extremo un segundo.'));
  wrap.lastChild.style.marginTop = '14px';
  ctx && ctx.add(() => reader.stop());
  return wrap;
}
function guessVoice(min, max) {
  if (min == null || max == null || max - min < 7) return '';
  const types = [['Bajo', 40, 64], ['Barítono', 45, 69], ['Tenor', 48, 72], ['Contralto', 53, 77], ['Mezzosoprano', 57, 81], ['Soprano', 60, 84]];
  let best = null, bs = 1e9;
  for (const [n, a, b] of types) { const s = Math.abs(a - min) + Math.abs(b - max); if (s < bs) { bs = s; best = n; } }
  return `Rango de ${max - min} semitonos · tu voz se parece a: ${best}`;
}

/* ---------- Calentamiento vocal guiado ---------- */
export function warmup(ctx) {
  const wrap = card();
  const pats = [
    { id: '5', name: 'Escala de 5 notas', iv: [0, 2, 4, 5, 7, 5, 4, 2, 0] },
    { id: 'arp', name: 'Arpegio (1-3-5-8)', iv: [0, 4, 7, 12, 7, 4, 0] },
    { id: 'siren', name: 'Sirena de octava', iv: [0, 12, 0] },
    { id: 'tri', name: 'Trino de labios (1-3-5)', iv: [0, 2, 4, 5, 7, 5, 4, 2, 0] },
  ];
  let pat = pats[0], base = 48, top = 60, running = false, timer = null;
  const voice = segmented([{ value: 'low', label: 'Voz grave' }, { value: 'high', label: 'Voz aguda' }], 'low', v => { base = v === 'low' ? 48 : 57; top = v === 'low' ? 60 : 69; }, 'flush');
  const pc = chips(pats.map(p => ({ value: p.id, label: p.name, sm: true })), pat.id, v => { pat = pats.find(p => p.id === v); });
  pc.style.padding = '0';
  const now = h('div.big-readout', { style: 'font-size:34px;margin-top:12px' }, '—');
  const info = h('div.small.muted.center', 'Escucha cada repetición y cántala en la pausa. Sube medio tono cada vez.');
  const btn = playBtn(() => running ? stop() : start(), 'Empezar');
  wrap.append(voice, h('div.mt-12', pc), now, info, h('div.flex.mt-12', { style: 'justify-content:center' }, btn));
  function start() {
    unlock(); running = true; btn.setPlaying(true);
    let r = base;
    const one = () => {
      if (!running) return;
      if (r > top) { stop(); info.textContent = '¡Calentamiento completo! Termina con una sirena descendente suave.'; return; }
      now.textContent = midiName(r);
      const t0 = engine.time + .05, step = pat.id === 'siren' ? .9 : .42;
      playChord('piano', [r - 12, r + 4 - 12, r + 7 - 12], { when: t0, dur: .8, dir: 'block', vel: .35 });
      pat.iv.forEach((iv, i) => playNote('piano', r + iv, { when: t0 + .7 + i * step, dur: step * .9, vel: .6 }));
      const len = .7 + pat.iv.length * step;
      r++;
      timer = setTimeout(one, (len * 2 + .4) * 1000);
    };
    one();
  }
  function stop() { running = false; clearTimeout(timer); btn.setPlaying(false); now.textContent = '—'; }
  ctx && ctx.add(stop);
  return wrap;
}

/* ---------- Respiración guiada ---------- */
export function breathGuide({ inhale = 4, hold = 4, exhale = 8, rounds = 4 } = {}, ctx) {
  const wrap = card();
  const circle = h('div', { style: 'width:150px;height:150px;border-radius:50%;margin:8px auto;display:grid;place-items:center;background:color-mix(in srgb,var(--accent) 18%,transparent);transform:scale(.6);transition:transform 1s linear' });
  const label = h('div.center', h('div.semibold', { style: 'font-size:1.2em' }, 'Listo'), h('div.small.muted.tnum', ''));
  circle.appendChild(label);
  const info = h('div.small.muted.center', `Inhala ${inhale} s · ${hold ? 'sostén ' + hold + ' s · ' : ''}exhala ${exhale} s · ${rounds} rondas`);
  let running = false, timers = [];
  const btn = playBtn(() => running ? stop() : start(), 'Empezar');
  wrap.append(circle, info, h('div.flex.mt-12', { style: 'justify-content:center' }, btn));
  function phase(name, secs, scale, then) {
    if (!running) return;
    label.firstChild.textContent = name;
    circle.style.transition = `transform ${secs}s ${scale > .8 ? 'ease-out' : 'ease-in-out'}`;
    circle.style.transform = `scale(${scale})`;
    let left = secs;
    label.lastChild.textContent = left + ' s';
    const iv = setInterval(() => { left--; if (left > 0) label.lastChild.textContent = left + ' s'; }, 1000);
    timers.push(iv);
    timers.push(setTimeout(() => { clearInterval(iv); then(); }, secs * 1000));
  }
  function start() {
    running = true; btn.setPlaying(true);
    let r = 0;
    const round = () => {
      if (!running) return;
      if (r++ >= rounds) { stop(); label.firstChild.textContent = '¡Bien hecho!'; return; }
      phase('Inhala', inhale, 1, () => hold ? phase('Sostén', hold, 1, () => phase('Exhala', exhale, .6, round)) : phase('Exhala', exhale, .6, round));
    };
    round();
  }
  function stop() { running = false; timers.forEach(t => { clearTimeout(t); clearInterval(t); }); timers = []; btn.setPlaying(false); circle.style.transform = 'scale(.6)'; label.firstChild.textContent = 'Listo'; label.lastChild.textContent = ''; }
  ctx && ctx.add(stop);
  return wrap;
}

/* ---------- Botón de enlace ---------- */
export function linkBtn({ label, route, params, icon = 'arrowR' }) {
  return h('button.btn.tinted.block', { type: 'button', style: 'justify-content:flex-start', onclick: () => window.tonicaNav.go(route, params || {}) }, ic(icon), h('span.grow', { style: 'text-align:left' }, label), ic('chevR'));
}

/* ---------- Círculo de quintas ---------- */
export function circleOfFifths(ctx) {
  const wrap = h('div');
  const NS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(NS, 'svg'); svg.setAttribute('viewBox', '0 0 300 300'); svg.setAttribute('class', 'cof');
  const sel = { root: 0, mode: 'major' };
  const detail = h('div.card.mt-16');
  const segPath = (r1, r2, a0, a1) => {
    const p = (r, a) => [150 + r * Math.cos(a), 150 + r * Math.sin(a)];
    const [x1, y1] = p(r2, a0), [x2, y2] = p(r2, a1), [x3, y3] = p(r1, a1), [x4, y4] = p(r1, a0);
    return `M${x1},${y1} A${r2},${r2} 0 0 1 ${x2},${y2} L${x3},${y3} A${r1},${r1} 0 0 0 ${x4},${y4} Z`;
  };
  function draw() {
    svg.replaceChildren();
    CIRCLE.forEach((pc, i) => {
      const a0 = (i - .5) / 12 * Math.PI * 2 - Math.PI / 2, a1 = (i + .5) / 12 * Math.PI * 2 - Math.PI / 2, am = i / 12 * Math.PI * 2 - Math.PI / 2;
      const minorPc = (pc + 9) % 12;
      [[pc, 'major', 98, 146, 128], [minorPc, 'minor', 56, 96, 77]].forEach(([r, mode, r1, r2, rt]) => {
        const on = sel.root === r && sel.mode === mode;
        const g = document.createElementNS(NS, 'g'); g.setAttribute('class', 'seg-key'); g.style.cursor = 'pointer';
        const path = document.createElementNS(NS, 'path'); path.setAttribute('d', segPath(r1, r2, a0 + .01, a1 - .01));
        path.setAttribute('fill', on ? 'var(--accent)' : mode === 'major' ? 'var(--fill)' : 'var(--fill-3)');
        const t = document.createElementNS(NS, 'text'); t.setAttribute('x', 150 + rt * Math.cos(am)); t.setAttribute('y', 150 + rt * Math.sin(am) + 4);
        t.setAttribute('text-anchor', 'middle'); t.setAttribute('font-size', mode === 'major' ? 12 : 10); t.setAttribute('font-weight', 700);
        t.setAttribute('fill', on ? 'var(--on-accent)' : 'currentColor');
        t.textContent = keyName(r, mode, { short: true });
        g.append(path, t);
        g.addEventListener('click', () => { unlock(); sel.root = r; sel.mode = mode; draw(); showDetail(); playChord('piano', chordMidis({ root: r, type: mode === 'minor' ? 'm' : '' }, 48), { dir: 'block' }); });
        svg.appendChild(g);
      });
    });
    const c = document.createElementNS(NS, 'text'); c.setAttribute('x', 150); c.setAttribute('y', 155); c.setAttribute('text-anchor', 'middle'); c.setAttribute('font-size', 13); c.setAttribute('font-weight', 700); c.setAttribute('fill', 'currentColor');
    const sg = signature(sel.root, sel.mode); c.textContent = sg.count ? sg.count + ' ' + sg.type : 'Sin alteraciones';
    svg.appendChild(c);
  }
  function showDetail() {
    const key = { root: sel.root, mode: sel.mode };
    const dia = diatonic(sel.root, sel.mode);
    const rel = sel.mode === 'major' ? keyName((sel.root + 9) % 12, 'minor') : keyName((sel.root + 3) % 12, 'major');
    detail.replaceChildren(
      h('div.semibold', keyName(sel.root, sel.mode)), h('div.small.muted', 'Relativa: ' + rel + ' · Escala: ' + scalePcs(sel.root, sel.mode === 'minor' ? 'minor' : 'major').map(p => noteName(p, { flats: prefersFlats(sel.root, sel.mode) })).join(' ')),
      h('div.chips.mt-12', { style: 'padding:0;flex-wrap:wrap' }, dia.map(d => h('button.chip', { type: 'button', onclick: () => playChord('piano', chordMidis(d.chord, 48), { dir: 'block' }) }, chordName(d.chord, { key }), h('span.deg', settings.get('degrees') === 'nashville' ? d.nashville : d.roman)))),
    );
  }
  draw(); showDetail();
  wrap.append(svg, detail);
  return wrap;
}

/* ---------- Quizzes de oído ---------- */
export function earQuiz(kind, ctx) {
  const wrap = h('div');
  const QZ = {
    intervalos: { title: '¿Qué intervalo es?', pool: INTERVALS.filter(i => i.s > 0).map(i => ({ id: i.s, label: i.name })), levels: [[3, 4, 7, 12], [2, 3, 4, 5, 7, 9, 12], [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]] },
    acordes: { title: '¿Qué tipo de acorde es?', pool: [['', 'Mayor'], ['m', 'Menor'], ['aug', 'Aumentado'], ['dim', 'Disminuido'], ['7', 'Séptima'], ['maj7', 'Séptima mayor'], ['m7', 'Menor séptima'], ['sus4', 'Sus4']].map(([id, label]) => ({ id, label })), levels: [['', 'm'], ['', 'm', 'aug', 'dim'], ['', 'm', '7', 'maj7', 'm7', 'sus4', 'dim', 'aug']] },
    grados: { title: '¿Qué grado de la escala suena?', pool: [1, 2, 3, 4, 5, 6, 7].map(d => ({ id: d, label: String(d) })), levels: [[1, 3, 5], [1, 2, 3, 4, 5], [1, 2, 3, 4, 5, 6, 7]] },
  };
  const q = QZ[kind];
  let level = 0, answer = null, score = 0, total = 0, playFn = null, answered = false;
  const lv = segmented([{ value: 0, label: 'Fácil' }, { value: 1, label: 'Medio' }, { value: 2, label: 'Difícil' }], 0, v => { level = v; score = total = 0; next(); });
  const scoreEl = h('div.score-pill', '0', h('span.small.muted', '/ 0'));
  const replay = h('button.btn.filled.block', { type: 'button', onclick: () => { unlock(); playFn && playFn(); } }, ic('play'), 'Escuchar de nuevo');
  const opts = h('div.quiz-opts');
  const fb = h('div.center.small.muted.mt-12', '');
  wrap.append(lv, h('div.card', { style: 'margin:14px 16px' }, h('div.flex.between', h('div.semibold', q.title), scoreEl), h('div.mt-12', replay)), opts, fb);
  function next() {
    answered = false; fb.textContent = '';
    const ids = q.levels[level];
    answer = ids[Math.floor(Math.random() * ids.length)];
    const root = 55 + Math.floor(Math.random() * 10);
    if (kind === 'intervalos') { const asc = level < 2 || Math.random() < .6; playFn = () => { const t = engine.time + .05; playNote('piano', root, { when: t, dur: .7 }); playNote('piano', asc ? root + answer : root - answer + 12, { when: t + .75, dur: .9 }); }; }
    else if (kind === 'acordes') playFn = () => playChord('piano', chordMidis({ root: root % 12, type: answer }, 48), { dir: 'block', dur: 1.8 });
    else { const key = root % 12, iv = [0, 2, 4, 5, 7, 9, 11][answer - 1]; playFn = () => { const t = engine.time + .05; playChord('piano', chordMidis({ root: key, type: '' }, 48), { when: t, dir: 'block', dur: 1 }); playNote('piano', 60 + key + iv - (key > 6 ? 12 : 0), { when: t + 1.1, dur: 1 }); }; }
    opts.replaceChildren(...q.pool.filter(p => ids.includes(p.id)).map(p => h('button.quiz-opt', { type: 'button', onclick: e => choose(p, e.currentTarget) }, p.label)));
    setTimeout(() => { unlock(); playFn(); }, 250);
  }
  function choose(p, el) {
    if (answered) return; answered = true; total++;
    if (p.id === answer) { score++; el.classList.add('right'); fb.textContent = '¡Correcto!'; }
    else { el.classList.add('wrong'); [...opts.children].find(b => b.textContent === q.pool.find(x => x.id === answer).label).classList.add('right'); fb.textContent = 'Era: ' + q.pool.find(x => x.id === answer).label; }
    scoreEl.replaceChildren(String(score), h('span.small.muted', '/ ' + total));
    setTimeout(next, 1300);
  }
  next();
  return wrap;
}
export { resolveProg };
