// Aprender: catálogo, instrumentos, lecciones, herramientas, estilos, teoría y oído.
import { h, ic, section, row, segmented, chips, tip, toast, slider, clamp } from '../ui.js';
import { scaffold } from '../app.js';
import { settings, progress, bus } from '../store.js';
import { cover, heroCover } from '../covers.js';
import { INSTRUMENTS, INSTRUMENT_ORDER, LEVELS, findLesson, lessonIds, THEORY, EAR } from '../content/lessons.js';
import { STYLES, styleById, GROOVES, STRUMS, GROOVE_ORDER } from '../content/styles.js';
import {
  fmt, createCtx, chordCards, chordCard, scaleView, strumPlayer, groovePlayer, progressionPlayer, basslinePlayer, keysView, notesView,
  metroInline, stickingPlayer, pitchExercise, rangeTest, warmup, breathGuide, linkBtn, circleOfFifths, earQuiz,
} from './widgets.js';
import { moreButton } from './common.js';
import {
  noteName, chordName, CHORD_TYPES, CHORD_BY_ID, SCALES, SCALE_ORDER, chordPcs, degreeLabel, INTERVALS, diatonic, keyName,
  chordMidis, parseChord, prefersFlats, midiName,
} from '../theory.js';
import { FRETTED, guitarVoicings, fretPositions, BASS5_TUNINGS, BASS6_TUNINGS } from '../instruments.js';
import { playNote, playChord, drum, click, Transport, unlock, engine, metronome, DRUM_NAMES } from '../audio.js';
import { fretboard, keyboard } from '../viz.js';

/* ---------- Bloques de lección ---------- */
function renderBlock(b, ctx, inst) {
  if (b.p) return h('div.prose', h('p', { html: fmt(b.p) }));
  if (b.tip) return tip(fmt(b.tip));
  if (b.warn) return tip(fmt(b.warn), { warn: true });
  if (b.steps) return h('ol', { style: 'margin:0;padding-left:22px;line-height:1.5;font-size:.97em' }, b.steps.map(s => h('li', { style: 'margin:4px 0', html: fmt(s) })));
  if (b.chords) return chordCards(b.chords, b.inst || 'guitar');
  if (b.scale) return scaleView(b.scale, ctx);
  if (b.strum) return strumPlayer(b.strum, ctx);
  if (b.groove) return groovePlayer(b.groove, ctx);
  if (b.progression) return progressionPlayer(b.progression, ctx);
  if (b.bassline) return basslinePlayer(b.bassline, ctx);
  if (b.keys) return keysView(b.keys);
  if (b.notes) return notesView(b.notes);
  if (b.metro) return metroInline(b.metro, ctx);
  if (b.sticking) return stickingPlayer(b.sticking, ctx);
  if (b.pitch) return pitchExercise(b.pitch, ctx);
  if (b.breath) return breathGuide(b.breath, ctx);
  if (b.link) return linkBtn(b.link);
  return h('div');
}

/* ---------- Catálogo ---------- */
export function catalogPage(params, nav) {
  const sc = scaffold({ title: 'Aprender', avatar: true });
  const ctx = createCtx();
  function render() {
    sc.body.replaceChildren(
      section(null, h('div.carousel.l', INSTRUMENT_ORDER.map(id => {
        const I = INSTRUMENTS[id];
        const total = lessonIds(id).length, done = progress.doneCount(lessonIds(id));
        return h('button.hero', { type: 'button', onclick: () => nav.push('aprender/' + id) },
          h('div.hero-k', done ? `${done} de ${total} lecciones` : 'Instrumento'), h('div.hero-t', I.name), h('div.hero-s', I.tagline),
          heroCover({ kind: I.kind, title: I.name, foot: I.desc }));
      }))),
      section('Tu progreso', h('div.list', INSTRUMENT_ORDER.map(id => {
        const I = INSTRUMENTS[id], ids = lessonIds(id), done = progress.doneCount(ids);
        return row({ icon: { guitar: 'guitar', bass: 'bass', keys: 'keys', drums: 'drums', voice: 'voice' }[id], title: I.name, subtitle: `${done} de ${ids.length} lecciones`, trailing: h('div', { style: 'width:70px' }, h('div.progress', h('i', { style: `width:${done / ids.length * 100}%` }))), onClick: () => nav.push('aprender/' + id) });
      }))),
      section('Por estilo', h('div.carousel.m', STYLES.map(s => h('button.tile', { type: 'button', onclick: () => nav.push('aprender/estilo/' + s.id) }, cover({ kind: s.kind, title: s.name, variant: 'type' }), h('div.tile-t', s.name), h('div.tile-s', s.short)))), { chevron: false }),
      section('Teoría', h('div.list', THEORY.map(t => row({ icon: t.icon, title: t.title, subtitle: t.desc, onClick: () => nav.push('aprender/teoria/' + t.id) })))),
      section('Entrena tu oído', h('div.list', EAR.map(t => row({ icon: t.icon, title: t.title, subtitle: t.desc, onClick: () => nav.push('aprender/oido/' + t.id) })))),
    );
  }
  render();
  const off = bus.on('progress', render), off2 = bus.on('notation', render);
  return { ...sc, title: 'Aprender', destroy() { off(); off2(); ctx.cleanup(); } };
}

/* ---------- Instrumento (estilo álbum) ---------- */
export function instrumentPage({ inst, nivel }, nav) {
  const I = INSTRUMENTS[inst];
  if (!I) return notFound(nav);
  const getItem = () => ({ title: I.name, subtitle: 'Aprender', route: 'aprender/' + inst, kind: I.kind });
  const sc = scaffold({ title: I.name, large: false, scrollTitle: true, actions: [moreButton(getItem)] });
  let level = nivel || 'basic';
  const nextLesson = () => { for (const lv of LEVELS) for (const l of I.lessons[lv.id]) if (!progress.isDone(l.id)) return l; return I.lessons.basic[0]; };
  const list = h('div.list.compact');
  function paintList() {
    list.replaceChildren(...I.lessons[level].map((l, i) => row({
      num: progress.isDone(l.id) ? null : i + 1, title: fmt(l.title), subtitle: l.mins + ' min', check: progress.isDone(l.id),
      onClick: () => nav.push(`aprender/${inst}/leccion/${l.id}`),
    })));
    list.querySelectorAll('.row').forEach(r => r.style.setProperty('--row-inset', '36px'));
  }
  function render() {
    const total = lessonIds(inst).length, done = progress.doneCount(lessonIds(inst));
    const nl = nextLesson();
    sc.body.replaceChildren(
      h('div.album-hero',
        cover({ kind: I.kind, title: I.name, variant: 'type' }),
        h('h2', I.name), h('div.ah-s', I.tagline), h('div.ah-m', `3 niveles · ${total} lecciones · ${done} completadas`),
        h('div.btn-row',
          h('button.btn', { type: 'button', onclick: () => nav.push(`aprender/${inst}/leccion/${nl.id}`) }, ic('play'), done ? 'Continuar' : 'Empezar'),
          h('button.btn', { type: 'button', onclick: () => nav.push(`aprender/${inst}/${I.tools[0].id}`) }, ic(I.tools[0].icon), I.tools[0].name))),
      h('p.small.muted', { style: 'padding:14px 16px 0;line-height:1.45' }, I.desc),
      h('div', { style: 'margin-top:18px' }, segmented(LEVELS.map(l => ({ value: l.id, label: l.name })), level, v => { level = v; paintList(); })),
      h('div.mt-8', list),
      section('Herramientas', h('div.carousel.m', I.tools.map(t => h('button.tile', { type: 'button', onclick: () => nav.push(`aprender/${inst}/${t.id}`) },
        cover({ kind: I.kind, glyph: t.icon, title: t.name, variant: 'type', seed: t.id }), h('div.tile-t', t.name), h('div.tile-s', t.desc))))),
      section('Practica por estilo', h('div.carousel.s', STYLES.map(s => h('button.tile', { type: 'button', onclick: () => nav.push('aprender/estilo/' + s.id) }, cover({ kind: s.kind, title: s.name.split(',')[0], variant: 'type' }), h('div.tile-t', s.name))))),
    );
    paintList();
  }
  render();
  const off = bus.on('progress', render), off2 = bus.on('notation', render);
  return { ...sc, title: I.name, recent: { title: I.name, subtitle: 'Aprender', kind: I.kind }, destroy() { off(); off2(); } };
}

/* ---------- Lección ---------- */
export function lessonPage({ inst, id }, nav) {
  const I = INSTRUMENTS[inst], L = findLesson(id);
  if (!I || !L) return notFound(nav);
  const ctx = createCtx();
  const title = fmt(L.title);
  const getItem = () => ({ title, subtitle: I.name + ' · lección', route: `aprender/${inst}/leccion/${id}`, kind: I.kind });
  const sc = scaffold({ title, sub: `${I.name} · ${LEVELS.find(l => l.id === L.level).name} · ${L.mins} min`, actions: [moreButton(getItem)] });
  const all = LEVELS.flatMap(lv => I.lessons[lv.id]);
  const idx = all.findIndex(l => l.id === id), next = all[idx + 1];
  function render() {
    ctx.cleanup();
    const done = progress.isDone(id);
    const doneBtn = h('button.btn.block' + (done ? '' : '.filled'), { type: 'button', onclick: () => { progress.complete(id, !progress.isDone(id)); if (!done) toast('Lección completada', { icon: 'checkCircle' }); render(); } }, ic(done ? 'checkCircle' : 'check'), done ? 'Completada' : 'Marcar como completada');
    sc.body.replaceChildren(
      h('div.pad.stack', L.blocks.map(b => renderBlock(b, ctx, inst))),
      h('div.pad', { style: 'margin-top:24px' }, doneBtn),
      next ? section('Siguiente', h('div.list', row({ icon: 'play', title: fmt(next.title), subtitle: next.mins + ' min', onClick: () => { progress.complete(id, true); nav.push(`aprender/${inst}/leccion/${next.id}`); } }))) : null,
    );
  }
  render();
  const off = bus.on('notation', render);
  return { ...sc, title: 'Lección', recent: { title, subtitle: I.name, kind: I.kind }, onHide: () => ctx.cleanup(), destroy() { off(); ctx.cleanup(); } };
}

/* ---------- Herramientas por instrumento ---------- */
const TOOL_TITLES = {
  acordes: 'Acordes', escalas: 'Escalas', ritmos: 'Rasgueos', ejercicios: 'Ejercicios', arpegios: 'Arpegios', grooves: 'Grooves', diapason: 'Diapasón',
  progresiones: 'Progresiones', rudimentos: 'Rudimentos', pads: 'Pads', metronomo: 'Metrónomo', rango: 'Rango vocal', afinacion: 'Afinación', calentamiento: 'Calentamiento', respiracion: 'Respiración',
};
export function toolPage(params, nav) {
  const { inst, tool } = params;
  const I = INSTRUMENTS[inst];
  if (!I) return notFound(nav);
  if (tool === 'metronomo') { setTimeout(() => nav.go('estudio', { seg: 'metronomo' }), 0); }
  const ctx = createCtx();
  const title = TOOL_TITLES[tool] || tool;
  const getItem = () => ({ title: `${title} · ${I.name}`, subtitle: 'Herramienta', route: `aprender/${inst}/${tool}`, kind: I.kind });
  const sc = scaffold({ title, sub: I.name, actions: [moreButton(getItem)] });
  function render() {
    ctx.cleanup();
    let content;
    const key = inst + '/' + tool;
    switch (key) {
      case 'guitar/acordes': content = chordExplorer('guitar', ctx, params); break;
      case 'keys/acordes': content = chordExplorer('keys', ctx, params); break;
      case 'guitar/escalas': content = scaleExplorer('guitar', ctx, params); break;
      case 'bass/escalas': content = scaleExplorer('bass', ctx, params); break;
      case 'keys/escalas': content = scaleExplorer('keys', ctx, params); break;
      case 'guitar/ritmos': content = strumExplorer(ctx); break;
      case 'guitar/ejercicios': content = guitarExercises(ctx, params); break;
      case 'bass/arpegios': content = arpeggioExplorer(ctx); break;
      case 'bass/grooves': content = bassGrooves(ctx); break;
      case 'bass/diapason': content = bassFretboard(); break;
      case 'keys/progresiones': content = keysProgressions(ctx); break;
      case 'keys/ejercicios': content = keysExercises(ctx); break;
      case 'drums/grooves': content = drumGrooves(ctx, params); break;
      case 'drums/rudimentos': content = rudiments(ctx); break;
      case 'drums/pads': content = drumPads(ctx); break;
      case 'voice/rango': content = h('div.pad', rangeTest(ctx)); break;
      case 'voice/afinacion': content = voiceTuning(ctx); break;
      case 'voice/calentamiento': content = h('div.pad', warmup(ctx)); break;
      case 'voice/respiracion': content = breathing(ctx); break;
      default: content = h('div.pad', tip('Esta herramienta no existe.'));
    }
    sc.body.replaceChildren(content);
  }
  render();
  const off = bus.on('notation', render);
  return { ...sc, title, recent: { title: `${title} · ${I.name}`, subtitle: 'Herramienta', kind: I.kind }, onHide: () => ctx.cleanup(), destroy() { off(); ctx.cleanup(); } };
}

const rootChips = (value, onChange, flats = false) => chips([...Array(12).keys()].map(pc => ({ value: pc, label: noteName(pc, { flats: flats || [3, 8, 10].includes(pc) }) })), value, onChange);

function chordExplorer(inst, ctx, params = {}) {
  const init = params.chord ? parseChord(params.chord) : null;
  let root = init ? init.root : 0, type = init ? init.type : '', mode = inst === 'keys' ? 'keys' : 'guitar';
  const out = h('div');
  const view = h('div.mt-16');
  const instSeg = segmented([{ value: 'guitar', label: 'Guitarra' }, { value: 'uke', label: 'Ukelele' }, { value: 'keys', label: 'Teclado' }], mode, v => { mode = v; draw(); });
  const typeChips = chips(CHORD_TYPES.map(t => ({ value: t.id, label: t.id === '' ? 'Mayor' : t.id === 'm' ? 'Menor' : t.id.replace('b5', '♭5').replace('#9', '♯9') })), type, v => { type = v; draw(); });
  out.append(instSeg, h('div.mt-12', rootChips(root, v => { root = v; draw(); })), h('div.mt-8', typeChips), view);
  function draw() {
    const ch = { root, type, bass: null };
    const pcs = chordPcs(ch);
    let diagrams;
    if (mode === 'keys') diagrams = h('div.pad', keysView({ chords: [chordName(ch, { notation: 'american' }).replace('♯', '#').replace('♭', 'b')], inversions: true }));
    else {
      const vs = mode === 'uke' ? null : guitarVoicings(ch);
      diagrams = h('div.dia-row', mode === 'uke' ? [0, 1, 2, 3].map(i => chordCard(ch, 'uke', { voicingIndex: i })) : vs.map((v, i) => chordCard(ch, 'guitar', { voicingIndex: i })));
      if (mode === 'uke') { const seen = new Set(); [...diagrams.children].forEach(c => { const k = c.textContent; if (seen.has(k)) c.remove(); else seen.add(k); }); }
    }
    view.replaceChildren(
      h('div.pad', h('div.flex.between', h('div', h('div', { style: 'font-size:1.8em;font-weight:800' }, chordName(ch)), h('div.small.muted', CHORD_BY_ID[type].name)),
        h('button.btn.tinted.sm', { type: 'button', onclick: () => { unlock(); playChord('piano', chordMidis(ch, 48), { dir: 'down', dur: 2 }); } }, ic('speaker'), 'Oír'))),
      h('div.mt-12', diagrams),
      h('div.pad.mt-12', h('div.card', h('div.small.muted', 'Notas'), h('div.semibold.mt-4', pcs.map(p => noteName(p, { flats: prefersFlats(root) })).join(' · ')),
        h('div.small.muted.mt-8', 'Fórmula'), h('div.semibold.mt-4', CHORD_BY_ID[type].iv.map(degreeLabel).join(' – ')))),
    );
  }
  draw();
  return out;
}

function scaleExplorer(inst, ctx, params = {}) {
  let root = params.root != null ? +params.root : 9, id = params.scale || (inst === 'keys' ? 'major' : 'pentaMinor'), strings = 4;
  const out = h('div'), view = h('div.pad.mt-16');
  const sc = chips(SCALE_ORDER.map(s => ({ value: s, label: SCALES[s].name.replace(/\s*\(.*\)/, '') })), id, v => { id = v; draw(); });
  out.append(rootChips(root, v => { root = v; draw(); }), h('div.mt-8', sc));
  if (inst === 'bass') out.appendChild(h('div.mt-12', segmented([{ value: 4, label: '4 cuerdas' }, { value: 5, label: '5 cuerdas' }, { value: 6, label: '6 cuerdas' }], 4, v => { strings = v; draw(); })));
  out.appendChild(view);
  function draw() { ctx.cleanup(); view.replaceChildren(scaleView({ root, id, inst: inst === 'bass' ? 'bass' + strings : inst }, ctx)); }
  draw();
  return out;
}

function strumExplorer(ctx) {
  const out = h('div.pad.stack');
  for (const s of STYLES) {
    const list = STRUMS.filter(x => x.style === s.id);
    if (!list.length) continue;
    out.appendChild(h('div.sec-head', { style: 'padding:0;margin:14px 0 0' }, h('h2', s.name)));
    for (const st of list) {
      const prog = s.progressions[0];
      const chords = st.ts === '6/8' ? ['G', 'C', 'G', 'D'] : st.arp && st.style === 'latin' ? ['Am', 'Dm', 'E7', 'Am'] : ['G', 'D', 'Em', 'C'];
      out.appendChild(h('div', h('div.semibold', st.name), h('div.small.muted', { style: 'margin:2px 0 8px' }, st.desc), strumPlayer({ pattern: st.pattern, bpm: st.ts === '6/8' ? 60 : st.id === 'funk' ? 90 : 80, chords, arp: st.arp }, ctx)));
    }
  }
  return out;
}

function guitarExercises(ctx, params) {
  const out = h('div.pad.stack');
  // Cambios en un minuto
  const pool = ['C', 'G', 'D', 'A', 'E', 'Am', 'Em', 'Dm', 'F', 'G7', 'E7', 'A7', 'D7', 'Cadd9', 'Dsus4'];
  let a = 'G', b = 'C', count = 0, left = 60, timer = null;
  const best = () => +(localStorage.getItem('tonica.changes.' + a + b) || 0);
  const cnt = h('div.big-readout', '0'), tm = h('div.center.muted.tnum', '60 s'), bestEl = h('div.center.small.muted', '');
  const tapBtn = h('button.btn.filled.block', { type: 'button', style: 'height:64px;font-size:1.2em', disabled: true, onclick: () => { if (timer) { count++; cnt.textContent = count; } } }, ic('hand'), 'Cambié (+1)');
  const go = h('button.btn.tinted.block', { type: 'button', onclick: () => {
    if (timer) return; count = 0; left = 60; cnt.textContent = '0'; tapBtn.disabled = false; unlock(); click({ accent: true });
    timer = setInterval(() => { left--; tm.textContent = left + ' s'; if (left <= 0) { clearInterval(timer); timer = null; tapBtn.disabled = true; click({ accent: true }); if (count > best()) { localStorage.setItem('tonica.changes.' + a + b, count); toast('¡Nuevo récord: ' + count + ' cambios!', { icon: 'star' }); } paintBest(); } }, 1000);
  } }, ic('timer'), 'Empezar 1 minuto');
  const paintBest = () => { bestEl.textContent = best() ? 'Tu récord con este par: ' + best() : 'Sin récord todavía'; };
  const pairs = h('div');
  const drawPairs = () => pairs.replaceChildren(
    h('div.small.muted', 'Acorde A'), chips(pool.map(c => ({ value: c, label: chordName(parseChord(c)), sm: true })), a, v => { a = v; drawPairs(); paintBest(); }),
    h('div.small.muted.mt-8', 'Acorde B'), chips(pool.map(c => ({ value: c, label: chordName(parseChord(c)), sm: true })), b, v => { b = v; drawPairs(); paintBest(); }),
    chordCards([a, b], 'guitar'));
  pairs.querySelectorAll && setTimeout(() => pairs.querySelectorAll('.chips').forEach(c => c.style.padding = '4px 0'), 0);
  drawPairs(); paintBest();
  out.appendChild(h('div.card', h('div.semibold', 'Cambios en un minuto'), h('div.small.muted', { style: 'margin:2px 0 10px' }, 'Cambia entre dos acordes durante 60 s y cuenta cuántas veces lo logras limpio.'), pairs, cnt, tm, bestEl, h('div.stack.mt-12', go, tapBtn)));
  ctx.add(() => { clearInterval(timer); timer = null; });
  // Araña cromática
  out.appendChild(spider(ctx));
  out.appendChild(h('div.card', h('div.semibold', 'Entrenador de velocidad'), h('div.small.muted', { style: 'margin:2px 0 10px' }, 'El metrónomo sube el tempo solo cada pocos compases. Úsalo con escalas o rasgueos.'),
    h('button.btn.tinted.block', { type: 'button', onclick: () => window.tonicaNav.go('estudio', { seg: 'metronomo', trainer: 1 }) }, ic('metronome'), 'Abrir metrónomo con entrenador')));
  return out;
}
function spider(ctx) {
  const tuning = FRETTED.guitar.tuning;
  let tempo = 70, fret = 1, tr = null;
  const seq = []; for (let s = 0; s < 6; s++) for (let f = 0; f < 4; f++) seq.push({ s, f: fret + f });
  const fb = fretboard({ tuning, frets: 9, marks: [] }); fb.style.padding = '0';
  const tl = h('span.small.muted.tnum', tempo + ' BPM');
  const sl = slider({ min: 40, max: 180, value: tempo, onInput: v => { tempo = v; tl.textContent = v + ' BPM'; tr && tr.setBpm(v); } });
  const btn = h('button.btn.tinted.sm', { type: 'button', onclick: () => tr ? stop() : start() }, ic('play'), 'Empezar');
  function start() {
    unlock();
    tr = new Transport({ bpm: tempo, spb: 2, onStep: (i, t) => {
      const n = seq[i % seq.length];
      if (i % 2 === 0) click({ when: t, accent: i % 8 === 0, vol: .6 });
      playNote('electric', tuning[n.s] + n.f, { when: t, dur: .3, vel: .6 });
      setTimeout(() => fb.update([{ s: n.s, f: n.f, root: true, label: String(n.f - fret + 1) }]), Math.max(0, (t - engine.time) * 1000));
    } });
    tr.start(); btn.replaceChildren(ic('stop'), 'Detener');
  }
  function stop() { if (tr) tr.stop(); tr = null; btn.replaceChildren(ic('play'), 'Empezar'); fb.update([]); }
  ctx.add(stop);
  return h('div.card', h('div.semibold', 'Araña cromática (1-2-3-4)'), h('div.small.muted', { style: 'margin:2px 0 10px' }, 'Un dedo por traste en cada cuerda, de la 6ª a la 1ª. Púa alternada y dedos cerca del diapasón.'), fb, h('div.flex.mt-12', btn, h('div.grow', sl), tl));
}

function arpeggioExplorer(ctx) {
  let root = 0, type = '', strings = 4;
  const out = h('div'), view = h('div.pad.mt-16');
  const types = ['', 'm', '7', 'maj7', 'm7', 'dim', 'm7b5', 'sus4'];
  out.append(rootChips(root, v => { root = v; draw(); }), h('div.mt-8', chips(types.map(t => ({ value: t, label: t === '' ? 'Mayor' : t === 'm' ? 'Menor' : t.replace('b5', '♭5') })), type, v => { type = v; draw(); })),
    h('div.mt-12', segmented([{ value: 4, label: '4 cuerdas' }, { value: 5, label: '5 cuerdas' }, { value: 6, label: '6 cuerdas' }], 4, v => { strings = v; draw(); })), view);
  function draw() {
    const ch = { root, type, bass: null }, pcs = chordPcs(ch), fr = FRETTED['bass' + strings];
    const fb = fretboard({ tuning: fr.tuning, frets: 12, marks: fretPositions(fr.tuning, pcs, { from: 0, to: 12 }).map(p => ({ s: p.s, f: p.f, root: p.pc === root, label: p.pc === root ? 'R' : degreeLabel((p.pc - root + 12) % 12) })), onTap: p => playNote('bass', p.midi) });
    fb.style.padding = '0';
    const play = h('button.btn.tinted.sm', { type: 'button', onclick: () => { unlock(); const base = 28 + ((root - 4 + 12) % 12); const notes = CHORD_BY_ID[type].iv.map(i => base + i).concat([base + 12]); const t = engine.time + .05; [...notes, ...notes.slice(0, -1).reverse()].forEach((m, i) => playNote('bass', m, { when: t + i * .32, dur: .3 })); } }, ic('play'), 'Tocar arpegio');
    view.replaceChildren(h('div.card', h('div.flex.between', h('div', h('div.semibold', 'Arpegio de ' + chordName(ch)), h('div.small.muted', CHORD_BY_ID[type].iv.map(degreeLabel).join(' – '))), play), h('div.mt-12', fb)));
  }
  draw();
  return out;
}

function bassGrooves(ctx) {
  const out = h('div.pad.stack');
  for (const s of STYLES) for (const p of s.progressions.slice(0, 3)) {
    out.appendChild(h('div', h('div.small.muted', { style: 'margin:6px 0' }, s.name + ' · ' + p.name), basslinePlayer({ groove: p.groove, key: p.key, mode: p.mode, roman: p.roman, bpm: p.bpm }, ctx)));
  }
  return out;
}
function bassFretboard() {
  const out = h('div'); const view = h('div.pad.mt-12');
  const draw = n => view.replaceChildren(notesView({ inst: 'bass' + n }));
  out.append(segmented([{ value: 4, label: '4 cuerdas' }, { value: 5, label: '5 cuerdas' }, { value: 6, label: '6 cuerdas' }], 4, draw), view);
  draw(4);
  return out;
}

function keysProgressions(ctx) {
  const out = h('div.pad.stack');
  out.appendChild(tip('Usa los botones − / + de cada tarjeta para transportar a cualquier tonalidad.'));
  for (const s of STYLES) {
    out.appendChild(h('div.sec-head', { style: 'padding:0;margin:14px 0 0' }, h('h2', s.name)));
    for (const p of s.progressions) out.appendChild(progressionPlayer({ ...p, inst: ['piano', 'epiano', 'pad'].includes(p.inst) ? p.inst : 'piano' }, ctx));
  }
  return out;
}
function patternTrainer({ title, desc, pattern, inst = 'piano', start = 60 }, ctx) {
  let tempo = 90, tr = null, base = start;
  const now = h('span.pill-badge.accent', midiName(start));
  const tl = h('span.small.muted.tnum', tempo + ' BPM');
  const sl = slider({ min: 40, max: 180, value: tempo, onInput: v => { tempo = v; tl.textContent = v + ' BPM'; tr && tr.setBpm(v); } });
  const btn = h('button.btn.tinted.sm', { type: 'button', onclick: () => tr ? stop() : go() }, ic('play'), 'Empezar');
  const kb = keyboard({ from: 60, to: 84, marks: new Map(), height: 90 }); kb.style.padding = '0';
  function go() {
    unlock(); base = start;
    tr = new Transport({ bpm: tempo, spb: 2, onStep: (i, t) => {
      const k = i % (pattern.length + 2);
      if (k >= pattern.length) { if (k === pattern.length + 1) { base++; if (base > start + 12) base = start; setTimeout(() => now.textContent = midiName(base), 0); } return; }
      const m = base + pattern[k];
      playNote(inst, m, { when: t, dur: .35, vel: .6 });
      if (i % 2 === 0) click({ when: t, vol: .35 });
      setTimeout(() => { kb.update(new Map([[m, { root: true, label: String(k + 1 <= 5 ? k + 1 : pattern.length - k + 1) }]])); }, Math.max(0, (t - engine.time) * 1000));
    } });
    tr.start(); btn.replaceChildren(ic('stop'), 'Detener');
  }
  function stop() { if (tr) tr.stop(); tr = null; btn.replaceChildren(ic('play'), 'Empezar'); kb.update(new Map()); }
  ctx.add(stop);
  return h('div.card', h('div.flex.between', h('div.semibold', title), now), h('div.small.muted', { style: 'margin:2px 0 10px' }, desc), kb, h('div.flex.mt-12', btn, h('div.grow', sl), tl));
}
function keysExercises(ctx) {
  return h('div.pad.stack',
    patternTrainer({ title: 'Cinco dedos', desc: '1-2-3-4-5-4-3-2-1 subiendo medio tono cada vez. Mantén la mano curva.', pattern: [0, 2, 4, 5, 7, 5, 4, 2, 0] }, ctx),
    patternTrainer({ title: 'Patrón Hanon nº 1', desc: 'Independencia de dedos: Do-Mi-Fa-Sol-La-Sol-Fa-Mi y sube.', pattern: [0, 4, 5, 7, 9, 7, 5, 4] }, ctx),
    patternTrainer({ title: 'Arpegio mayor', desc: '1-3-5-8 y vuelta, en todas las tonalidades.', pattern: [0, 4, 7, 12, 7, 4, 0] }, ctx),
  );
}

function drumGrooves(ctx, params) {
  let g = params.groove || 'rock';
  const out = h('div'), view = h('div.pad.mt-16');
  out.append(chips(GROOVE_ORDER.map(id => ({ value: id, label: GROOVES[id].name })), g, v => { g = v; draw(); }), view);
  function draw() { ctx.cleanup(); view.replaceChildren(groovePlayer(g, ctx)); }
  draw();
  return out;
}
function rudiments(ctx) {
  const list = [
    { pattern: 'RLRLRLRL', name: 'Golpe simple' }, { pattern: 'RRLLRRLL', name: 'Golpe doble' }, { pattern: 'RLRRLRLL', name: 'Paradiddle', accents: [0, 4] },
    { pattern: 'RLRLLRLR', name: 'Paradiddle doble (6/8)', accents: [0, 6] }, { pattern: 'RLLRLRRL', name: 'Paradiddle invertido', accents: [0, 4] },
    { pattern: 'RLRRLL', name: 'Paradiddle-diddle', accents: [0] }, { pattern: 'RLLRLL', name: 'Seisillo (seis golpes)', accents: [0, 3] },
    { pattern: 'RRLRRLRL', name: 'Golpe doble invertido', accents: [0] },
  ];
  return h('div.pad.stack', list.map(r => stickingPlayer({ ...r, bpm: 70 }, ctx)));
}
function drumPads(ctx) {
  const PADS = [['crash', 'Crash', '#F59E0B'], ['ride', 'Ride', '#EAB308'], ['hh', 'Hi-hat', '#22C55E'], ['tomH', 'Tom 1', '#06B6D4'], ['snare', 'Caja', '#3B82F6'], ['tomL', 'Tom piso', '#6366F1'], ['oh', 'Hi-hat ab.', '#10B981'], ['kick', 'Bombo', '#EF4444'], ['clap', 'Palmas', '#EC4899']];
  const LATIN = [['clave', 'Clave', '#F59E0B'], ['cow', 'Cencerro', '#EAB308'], ['guira', 'Güira', '#22C55E'], ['bongoH', 'Bongó', '#06B6D4'], ['congaH', 'Quinto', '#3B82F6'], ['congaL', 'Tumba', '#6366F1'], ['shaker', 'Maracas', '#10B981'], ['tamb', 'Pandereta', '#EF4444'], ['rim', 'Aro', '#EC4899']];
  let set = PADS, game = null;
  const grid = h('div.pads');
  const stats = h('div.center.small.muted.mt-12', 'Toca los pads. Activa «Toca conmigo» para medir tu precisión rítmica.');
  function draw() {
    grid.replaceChildren(...set.map(([id, name, color]) => {
      const b = h('button.pad-btn', { type: 'button', style: `--pc:${color}`, 'aria-label': name }, name, h('small', DRUM_NAMES[id] && DRUM_NAMES[id] !== name ? DRUM_NAMES[id] : ''));
      b.addEventListener('pointerdown', e => { e.preventDefault(); unlock(); drum(id, { vel: .95 }); b.classList.add('hit'); setTimeout(() => b.classList.remove('hit'), 90); if (game) game.tap(); });
      return b;
    }));
  }
  draw();
  const kitSeg = segmented([{ value: 'kit', label: 'Batería' }, { value: 'latin', label: 'Percusión latina' }], 'kit', v => { set = v === 'kit' ? PADS : LATIN; draw(); });
  let tempo = 80;
  const tl = h('span.small.muted.tnum', tempo + ' BPM');
  const sl = slider({ min: 50, max: 160, value: tempo, onInput: v => { tempo = v; tl.textContent = v + ' BPM'; game && game.tr.setBpm(v); } });
  const gameBtn = h('button.btn.tinted.sm', { type: 'button', onclick: () => game ? stopGame() : startGame() }, ic('target'), 'Toca conmigo');
  function startGame() {
    unlock();
    const beats = []; const offs = [];
    const tr = new Transport({ bpm: tempo, spb: 1, onStep: (i, t) => { click({ when: t, accent: i % 4 === 0, vol: .7 }); beats.push(t); if (beats.length > 16) beats.shift(); } });
    const lat = () => (engine.ctx.outputLatency || 0) + (engine.ctx.baseLatency || 0);
    game = { tr, tap() {
      if (!beats.length) return;
      const now = engine.time, per = 60 / tempo;
      let best = null; for (const b of beats) { const d = now - (b + lat()); if (best == null || Math.abs(d) < Math.abs(best)) best = d; }
      if (Math.abs(best) > per / 2) return;
      const ms = Math.round(best * 1000); offs.push(ms); if (offs.length > 16) offs.shift();
      const avg = Math.round(offs.reduce((a, b) => a + Math.abs(b), 0) / offs.length);
      const rating = avg < 20 ? '¡Precisión de metrónomo!' : avg < 40 ? 'Muy bien' : avg < 70 ? 'Bien, sigue practicando' : 'Escucha el clic y relájate';
      stats.innerHTML = ''; stats.append(h('div', { style: `font-size:1.6em;font-weight:800;color:${Math.abs(ms) < 25 ? 'var(--green)' : Math.abs(ms) < 60 ? 'var(--orange)' : 'var(--red)'}` }, (ms > 0 ? '+' : '') + ms + ' ms'), h('div', (ms > 10 ? 'Tarde' : ms < -10 ? 'Adelantado' : 'Justo a tiempo') + ` · promedio ±${avg} ms · ${rating}`));
    } };
    tr.start(); gameBtn.replaceChildren(ic('stop'), 'Detener');
  }
  function stopGame() { if (game) game.tr.stop(); game = null; gameBtn.replaceChildren(ic('target'), 'Toca conmigo'); }
  ctx.add(stopGame);
  return h('div', kitSeg, h('div.mt-16', grid), h('div.pad.mt-16', h('div.card', h('div.flex', gameBtn, h('div.grow', sl), tl), stats)));
}

function voiceTuning(ctx) {
  let root = 60, scale = [0, 2, 4, 5, 7];
  const out = h('div.pad.stack');
  const view = h('div');
  const draw = () => { ctx.cleanup(); view.replaceChildren(pitchExercise({ notes: scale.map(i => midiName(root + i, { notation: 'american' }).replace('♯', '#')), label: 'Canta la escala' }, ctx)); };
  out.append(
    h('div.card', h('div.semibold', 'Elige tu nota de inicio'), h('div.small.muted', { style: 'margin:2px 0 10px' }, 'Voces graves: Do3 o Fa3. Voces agudas: Do4 o Sol4.'),
      chips([48, 53, 55, 57, 60, 62, 64, 65, 67].map(m => ({ value: m, label: midiName(m), sm: true })), root, v => { root = v; draw(); }),
      h('div.mt-8', chips([{ value: 'five', label: '5 notas', sm: true }, { value: 'triad', label: 'Arpegio', sm: true }, { value: 'oct', label: 'Octava', sm: true }], 'five', v => { scale = v === 'five' ? [0, 2, 4, 5, 7] : v === 'triad' ? [0, 4, 7, 12] : [0, 2, 4, 5, 7, 9, 11, 12]; draw(); }))),
    view);
  out.querySelectorAll('.chips').forEach(c => c.style.padding = '0');
  draw();
  return out;
}
function breathing(ctx) {
  const presets = [{ id: 'basic', name: 'Básica 4-4-8', v: { inhale: 4, hold: 4, exhale: 8, rounds: 4 } }, { id: 'long', name: 'Exhalación larga', v: { inhale: 4, hold: 0, exhale: 12, rounds: 4 } }, { id: 'box', name: 'Caja 4-4-4', v: { inhale: 4, hold: 4, exhale: 4, rounds: 6 } }];
  const view = h('div.mt-12');
  const draw = id => { ctx.cleanup(); view.replaceChildren(breathGuide(presets.find(p => p.id === id).v, ctx)); };
  const out = h('div.pad', chips(presets.map(p => ({ value: p.id, label: p.name })), 'basic', draw), view);
  out.firstChild.style.padding = '0';
  draw('basic');
  return out;
}

/* ---------- Estilos ---------- */
export function stylePage({ id }, nav) {
  const S = styleById(id);
  if (!S) return notFound(nav);
  const ctx = createCtx();
  const getItem = () => ({ title: S.name, subtitle: 'Estilo', route: 'aprender/estilo/' + id, kind: S.kind });
  const sc = scaffold({ title: S.name, large: false, scrollTitle: true, actions: [moreButton(getItem)] });
  let g = S.grooves[0];
  const grooveView = h('div.pad.mt-12');
  const drawGroove = () => { grooveView.replaceChildren(groovePlayer(g, ctx)); };
  function render() {
    ctx.cleanup();
    sc.body.replaceChildren(
      h('div.album-hero', cover({ kind: S.kind, title: S.name, variant: 'type' }), h('h2', S.name), h('div.ah-s', S.short)),
      h('p.small.muted', { style: 'padding:14px 16px 0;line-height:1.45' }, S.desc),
      section('Progresiones', h('div.pad.stack', S.progressions.map(p => progressionPlayer(p, ctx)))),
      section('Ritmos de batería', h('div', chips(S.grooves.map(x => ({ value: x, label: GROOVES[x].name })), g, v => { g = v; ctx.cleanup(); drawGroove(); }), grooveView)),
      section('Rasgueos y patrones', h('div.pad.stack', STRUMS.filter(s => s.style === id).map(st => h('div', h('div.semibold', st.name), h('div.small.muted', { style: 'margin:2px 0 8px' }, st.desc),
        strumPlayer({ pattern: st.pattern, bpm: st.ts === '6/8' ? 60 : 80, chords: S.progressions[0].roman.slice(0, 4).map(r => chordName(romanFix(r, S.progressions[0].key), { notation: 'american' }).replace('♯', '#').replace('♭', 'b')), arp: st.arp }, ctx))))),
      section('Escalas recomendadas', h('div.list', S.scales.map(sid => row({ icon: 'notes', title: SCALES[sid].name, subtitle: SCALES[sid].use, onClick: () => nav.go('aprender/guitar/escalas', { scale: sid }) })))),
      section('Consejos de productor', h('div.pad.stack', S.tips.map(t => tip(t)))),
    );
    drawGroove();
  }
  render();
  const off = bus.on('notation', render);
  return { ...sc, title: S.name, recent: { title: S.name, subtitle: 'Estilo', kind: S.kind }, onHide: () => ctx.cleanup(), destroy() { off(); ctx.cleanup(); } };
}
import { romanToChord, pcOf } from '../theory.js';
const romanFix = (r, key) => romanToChord(r, pcOf(key));

/* ---------- Teoría ---------- */
export function theoryPage({ id }, nav) {
  const T = THEORY.find(t => t.id === id);
  if (!T) return notFound(nav);
  const ctx = createCtx();
  const sc = scaffold({ title: T.title, actions: [moreButton(() => ({ title: T.title, subtitle: 'Teoría', route: 'aprender/teoria/' + id, kind: 'theory' }))] });
  function render() {
    ctx.cleanup();
    let c;
    if (id === 'notas') c = h('div.pad.stack',
      h('div.prose', h('p', { html: 'La música occidental usa <b>12 notas</b> que se repiten en cada octava. La distancia mínima es el <b>semitono</b> (un traste en la guitarra, una tecla en el piano); dos semitonos forman un <b>tono</b>.' })),
      keysView({ highlight: ['C4', 'C#4', 'D4', 'D#4', 'E4', 'F4', 'F#4', 'G4', 'G#4', 'A4', 'A#4', 'B4'], from: 'C4', to: 'B4', label: true }),
      h('div.prose', h('p', { html: 'Un <b>intervalo</b> es la distancia entre dos notas. Toca cada uno para escuchar su color:' })),
      h('div.card', h('div.list.no-icons.compact', { style: 'padding:0' }, INTERVALS.slice(1).map(iv => row({ title: iv.name, value: iv.s + ' st', chevron: false, onClick: () => { unlock(); const t = engine.time + .05; playNote('piano', 60, { when: t, dur: .6 }); playNote('piano', 60 + iv.s, { when: t + .6, dur: .9 }); playNote('piano', 60, { when: t + 1.6, dur: 1 }); playNote('piano', 60 + iv.s, { when: t + 1.6, dur: 1 }); } })))),
      linkBtn({ label: 'Entrenar intervalos', route: 'aprender/oido/intervalos', icon: 'ear' }));
    else if (id === 'escalas') c = h('div.pad.stack',
      h('div.prose', h('p', { html: 'La escala <b>mayor</b> sigue la fórmula <b>T–T–S–T–T–T–S</b> (tono, tono, semitono…). La <b>menor natural</b>: <b>T–S–T–T–S–T–T</b>.' }), h('p', { html: 'La <b>tonalidad</b> es la escala sobre la que se construye una canción; su primera nota es la <b>tónica</b>, el «hogar».' })),
      scaleView({ root: 'C', id: 'major', inst: 'keys' }, ctx), scaleView({ root: 'A', id: 'minor', inst: 'keys' }, ctx),
      linkBtn({ label: 'Explorar todas las escalas', route: 'aprender/guitar/escalas', icon: 'notes' }));
    else if (id === 'circulo') c = h('div.pad.stack',
      h('div.prose', h('p', { html: 'Cada paso en el sentido del reloj sube una <b>quinta</b> y añade un sostenido. En sentido contrario, una cuarta y añade un bemol. El anillo interior muestra las <b>relativas menores</b>. Los vecinos de una tonalidad son sus acordes más cercanos (IV y V).' })),
      circleOfFifths(ctx));
    else if (id === 'armonia') c = harmonyTool(ctx);
    else c = h('div.pad.stack',
      h('div.prose', h('p', { html: '<b>Redonda</b> = 4 tiempos · <b>Blanca</b> = 2 · <b>Negra</b> = 1 · <b>Corchea</b> = ½ · <b>Semicorchea</b> = ¼.' }), h('p', { html: 'Compases <b>simples</b> (2/4, 3/4, 4/4): el pulso se divide en dos. Compases <b>compuestos</b> (6/8, 12/8): el pulso se divide en tres; un 6/8 se siente en dos pulsos de tres corcheas.' })),
      metroInline({ bpm: 80, label: '4/4 en corcheas', sub: 2, ts: '4/4' }, ctx), metroInline({ bpm: 60, label: '3/4 (vals)', ts: '3/4' }, ctx), metroInline({ bpm: 120, label: '6/8 (dos pulsos de tres)', ts: '6/8' }, ctx));
    sc.body.replaceChildren(c);
  }
  render();
  const off = bus.on('notation', render);
  return { ...sc, title: T.title, recent: { title: T.title, subtitle: 'Teoría', kind: 'theory' }, onHide: () => ctx.cleanup(), destroy() { off(); ctx.cleanup(); } };
}
function harmonyTool(ctx) {
  let root = 7, mode = 'major', sev = false;
  const view = h('div.mt-12');
  const out = h('div.pad', h('div.prose', h('p', { html: 'Cada tonalidad tiene siete acordes propios (diatónicos). Sus funciones: <b>T</b> tónica (reposo), <b>S</b> subdominante (movimiento), <b>D</b> dominante (tensión).' })));
  const fn = { 1: 'T', 2: 'S', 3: 'T', 4: 'S', 5: 'D', 6: 'T', 7: 'D' };
  function draw() {
    const key = { root, mode };
    view.replaceChildren(h('div.card', h('div.semibold', keyName(root, mode)), h('div.list.no-icons.compact', { style: 'padding:0;margin-top:6px' }, diatonic(root, mode, sev).map(d => row({
      title: chordName(d.chord, { key }), subtitle: CHORD_BY_ID[d.chord.type].name, value: (settings.get('degrees') === 'nashville' ? d.nashville : d.roman) + ' · ' + fn[d.degree], chevron: false,
      onClick: () => { unlock(); playChord('piano', chordMidis(d.chord, 48), { dir: 'block', dur: 1.6 }); },
    })))));
  }
  const rc = chips([...Array(12).keys()].map(pc => ({ value: pc, label: noteName(pc, { flats: [1, 3, 8, 10].includes(pc) }) })), root, v => { root = v; draw(); }); rc.style.padding = '0';
  out.append(h('div.mt-12', rc), h('div.flex.mt-12', segmented([{ value: 'major', label: 'Mayor' }, { value: 'minor', label: 'Menor' }], mode, v => { mode = v; draw(); }, 'flush grow'), segmented([{ value: false, label: 'Tríadas' }, { value: true, label: 'Séptimas' }], sev, v => { sev = v; draw(); }, 'flush grow')), view);
  draw();
  return out;
}

/* ---------- Oído ---------- */
export function earPage({ id }, nav) {
  const E = EAR.find(t => t.id === id);
  if (!E) return notFound(nav);
  const sc = scaffold({ title: E.title, sub: E.desc });
  sc.body.appendChild(earQuiz(id));
  return { ...sc, title: E.title, recent: { title: E.title, subtitle: 'Entrena tu oído', kind: 'ear' } };
}

function notFound(nav) {
  const sc = scaffold({ title: 'No encontrado' });
  sc.body.appendChild(h('div.pad', tip('Esta sección no existe. Vuelve atrás o pídele al asistente lo que buscas.', { warn: true })));
  return { ...sc, title: 'No encontrado' };
}
