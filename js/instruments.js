// Instrumentos: afinaciones, instrumentos del afinador y digitaciones de acordes.
import { parseNote, chordPcs, CHORD_BY_ID, pcOf } from './theory.js';

const T = s => s.split(' ').map(parseNote); // 'E2 A2 D3 G3 B3 E4' → midis (de grave a agudo)

export const GUITAR_TUNINGS = [
  { id: 'std', name: 'Estándar', notes: T('E2 A2 D3 G3 B3 E4') },
  { id: 'dropD', name: 'Drop D', notes: T('D2 A2 D3 G3 B3 E4') },
  { id: 'half', name: 'Medio tono abajo (E♭)', notes: T('D#2 G#2 C#3 F#3 A#3 D#4') },
  { id: 'whole', name: 'Un tono abajo (D)', notes: T('D2 G2 C3 F3 A3 D4') },
  { id: 'dropC', name: 'Drop C', notes: T('C2 G2 C3 F3 A3 D4') },
  { id: 'openG', name: 'Open G', notes: T('D2 G2 D3 G3 B3 D4') },
  { id: 'openD', name: 'Open D', notes: T('D2 A2 D3 F#3 A3 D4') },
  { id: 'openE', name: 'Open E', notes: T('E2 B2 E3 G#3 B3 E4') },
  { id: 'openC', name: 'Open C', notes: T('C2 G2 C3 G3 C4 E4') },
  { id: 'dadgad', name: 'DADGAD', notes: T('D2 A2 D3 G3 A3 D4') },
];
export const CLASSICAL_TUNINGS = GUITAR_TUNINGS.filter(t => ['std', 'dropD', 'half', 'dadgad'].includes(t.id));
export const BASS4_TUNINGS = [
  { id: 'std', name: 'Estándar', notes: T('E1 A1 D2 G2') },
  { id: 'dropD', name: 'Drop D', notes: T('D1 A1 D2 G2') },
  { id: 'half', name: 'Medio tono abajo (E♭)', notes: T('D#1 G#1 C#2 F#2') },
  { id: 'whole', name: 'Un tono abajo (D)', notes: T('D1 G1 C2 F2') },
  { id: 'dropC', name: 'Drop C', notes: T('C1 G1 C2 F2') },
];
export const BASS5_TUNINGS = [
  { id: 'std', name: 'Estándar (Si grave)', notes: T('B0 E1 A1 D2 G2') },
  { id: 'high', name: 'Do agudo (E A D G C)', notes: T('E1 A1 D2 G2 C3') },
  { id: 'half', name: 'Medio tono abajo', notes: T('A#0 D#1 G#1 C#2 F#2') },
  { id: 'dropA', name: 'Drop A', notes: T('A0 E1 A1 D2 G2') },
];
export const BASS6_TUNINGS = [
  { id: 'std', name: 'Estándar (B E A D G C)', notes: T('B0 E1 A1 D2 G2 C3') },
  { id: 'half', name: 'Medio tono abajo', notes: T('A#0 D#1 G#1 C#2 F#2 B2') },
];
export const UKE_TUNINGS = [
  { id: 'std', name: 'Estándar (G C E A)', notes: T('G4 C4 E4 A4'), reentrant: true },
  { id: 'lowG', name: 'Sol grave (low G)', notes: T('G3 C4 E4 A4') },
  { id: 'D', name: 'Re (A D F♯ B)', notes: T('A4 D4 F#4 B4'), reentrant: true },
];
export const UKE_BARI_TUNINGS = [{ id: 'std', name: 'Barítono (D G B E)', notes: T('D3 G3 B3 E4') }];

export const TUNER_INSTRUMENTS = [
  { id: 'gtr-ac', group: 'Guitarras', name: 'Guitarra acústica', short: 'Acústica', head: '3+3', tunings: GUITAR_TUNINGS, range: [60, 1400] },
  { id: 'gtr-el', group: 'Guitarras', name: 'Guitarra eléctrica', short: 'Eléctrica', head: '6', tunings: GUITAR_TUNINGS, range: [60, 1400] },
  { id: 'gtr-cl', group: 'Guitarras', name: 'Guitarra clásica', short: 'Clásica', head: 'classical', tunings: CLASSICAL_TUNINGS, range: [60, 1400] },
  { id: 'bass4', group: 'Bajos', name: 'Bajo eléctrico de 4 cuerdas', short: 'Bajo 4', head: '4', tunings: BASS4_TUNINGS, range: [26, 500] },
  { id: 'bass5', group: 'Bajos', name: 'Bajo eléctrico de 5 cuerdas', short: 'Bajo 5', head: '4+1', tunings: BASS5_TUNINGS, range: [26, 500] },
  { id: 'bass6', group: 'Bajos', name: 'Bajo eléctrico de 6 cuerdas', short: 'Bajo 6', head: '3+3', tunings: BASS6_TUNINGS, range: [26, 600] },
  { id: 'uke-sop', group: 'Ukeleles', name: 'Ukelele soprano', short: 'Uke soprano', head: '2+2', tunings: UKE_TUNINGS, range: [150, 1400] },
  { id: 'uke-con', group: 'Ukeleles', name: 'Ukelele concierto', short: 'Uke concierto', head: '2+2', tunings: UKE_TUNINGS, range: [150, 1400] },
  { id: 'uke-ten', group: 'Ukeleles', name: 'Ukelele tenor', short: 'Uke tenor', head: '2+2', tunings: UKE_TUNINGS, range: [150, 1400] },
  { id: 'uke-bar', group: 'Ukeleles', name: 'Ukelele barítono', short: 'Uke barítono', head: '2+2', tunings: UKE_BARI_TUNINGS, range: [100, 1400] },
  { id: 'chromatic', group: 'Otros', name: 'Cromático (cualquier instrumento)', short: 'Cromático', head: null, tunings: [], range: [26, 2000] },
];
export const getTunerInstrument = id => TUNER_INSTRUMENTS.find(i => i.id === id) || TUNER_INSTRUMENTS[0];

// Instrumentos de diapasón para lecciones y herramientas
export const FRETTED = {
  guitar: { name: 'Guitarra', tuning: GUITAR_TUNINGS[0].notes, frets: 15 },
  bass4: { name: 'Bajo 4', tuning: BASS4_TUNINGS[0].notes, frets: 15 },
  bass5: { name: 'Bajo 5', tuning: BASS5_TUNINGS[0].notes, frets: 15 },
  bass6: { name: 'Bajo 6', tuning: BASS6_TUNINGS[0].notes, frets: 15 },
  uke: { name: 'Ukelele', tuning: UKE_TUNINGS[0].notes, frets: 12 },
};

/* ---------- Digitaciones de guitarra ---------- */
// Formas abiertas (cuerdas 6→1, -1 = apagada). Nombre en cifrado americano.
const OPEN = {
  'C': [-1, 3, 2, 0, 1, 0], 'Cmaj7': [-1, 3, 2, 0, 0, 0], 'C7': [-1, 3, 2, 3, 1, 0], 'Cadd9': [-1, 3, 2, 0, 3, 0], 'Csus2': [-1, 3, 0, 0, 1, 3], 'Csus4': [-1, 3, 3, 0, 1, 1], 'C6': [-1, 3, 2, 2, 1, 0],
  'D': [-1, -1, 0, 2, 3, 2], 'Dm': [-1, -1, 0, 2, 3, 1], 'D7': [-1, -1, 0, 2, 1, 2], 'Dmaj7': [-1, -1, 0, 2, 2, 2], 'Dm7': [-1, -1, 0, 2, 1, 1], 'Dsus2': [-1, -1, 0, 2, 3, 0], 'Dsus4': [-1, -1, 0, 2, 3, 3], 'D6': [-1, -1, 0, 2, 0, 2], 'Dadd9': [-1, -1, 0, 2, 3, 0], 'D5': [-1, 5, 7, 7, -1, -1], 'Dm6': [-1, -1, 0, 2, 0, 1],
  'E': [0, 2, 2, 1, 0, 0], 'Em': [0, 2, 2, 0, 0, 0], 'E7': [0, 2, 0, 1, 0, 0], 'Em7': [0, 2, 0, 0, 0, 0], 'Emaj7': [0, 2, 1, 1, 0, 0], 'Esus4': [0, 2, 2, 2, 0, 0], 'E5': [0, 2, 2, -1, -1, -1], 'Em9': [0, 2, 0, 0, 0, 2], 'E7sus4': [0, 2, 0, 2, 0, 0], 'Eadd9': [0, 2, 2, 1, 0, 2], 'Em6': [0, 2, 2, 0, 2, 0], 'E9': [0, 2, 0, 1, 0, 2],
  'F': [1, 3, 3, 2, 1, 1], 'Fmaj7': [-1, -1, 3, 2, 1, 0], 'Fadd9': [-1, -1, 3, 2, 1, 3],
  'G': [3, 2, 0, 0, 0, 3], 'G7': [3, 2, 0, 0, 0, 1], 'Gmaj7': [3, 2, 0, 0, 0, 2], 'G6': [3, 2, 0, 0, 0, 0], 'Gsus4': [3, 3, 0, 0, 1, 3], 'Gadd9': [3, 0, 0, 2, 0, 3], 'G5': [3, 5, 5, -1, -1, -1], 'Gsus2': [3, 0, 0, 0, 3, 3],
  'A': [-1, 0, 2, 2, 2, 0], 'Am': [-1, 0, 2, 2, 1, 0], 'A7': [-1, 0, 2, 0, 2, 0], 'Am7': [-1, 0, 2, 0, 1, 0], 'Amaj7': [-1, 0, 2, 1, 2, 0], 'Asus2': [-1, 0, 2, 2, 0, 0], 'Asus4': [-1, 0, 2, 2, 3, 0], 'A6': [-1, 0, 2, 2, 2, 2], 'A5': [-1, 0, 2, 2, -1, -1], 'Am6': [-1, 0, 2, 2, 1, 2], 'A7sus4': [-1, 0, 2, 0, 3, 0], 'Aadd9': [-1, 0, 2, 4, 2, 0], 'Am9': [-1, 0, 5, 5, 0, 0], 'A9': [-1, 0, 2, 4, 2, 3],
  'B7': [-1, 2, 1, 2, 0, 2], 'Bm': [-1, 2, 4, 4, 3, 2],
};
// Plantillas móviles: offsets respecto al traste de la tónica (x = apagada)
const X = null;
const E_SHAPE = {
  '': [0, 2, 2, 1, 0, 0], m: [0, 2, 2, 0, 0, 0], '7': [0, 2, 0, 1, 0, 0], m7: [0, 2, 0, 0, 0, 0], maj7: [0, X, 1, 1, 0, X],
  sus4: [0, 2, 2, 2, 0, 0], sus2: [0, 2, 4, 4, 0, 0], dim: [0, 1, 2, 0, X, X], dim7: [0, X, -1, 0, -1, X], aug: [0, X, 2, 1, 1, 0],
  '6': [0, X, 2, 1, 2, X], m6: [0, X, 2, 0, 2, X], '9': [0, X, 0, 1, 0, 2], m7b5: [0, X, 0, 0, -1, X], add9: [0, X, 2, 1, 0, 2],
  '7sus4': [0, 2, 0, 2, 0, 0], '5': [0, 2, 2, X, X, X], m9: [0, X, 0, 0, 0, 2], mMaj7: [0, 2, 1, 0, 0, 0], '13': [0, X, 0, 1, 2, X], '7#9': [0, X, 0, 1, 3, X],
};
const A_SHAPE = {
  '': [X, 0, 2, 2, 2, 0], m: [X, 0, 2, 2, 1, 0], '7': [X, 0, 2, 0, 2, 0], m7: [X, 0, 2, 0, 1, 0], maj7: [X, 0, 2, 1, 2, 0],
  sus4: [X, 0, 2, 2, 3, 0], sus2: [X, 0, 2, 2, 0, 0], dim: [X, 0, 1, 2, 1, X], dim7: [X, 0, 1, -1, 1, X], aug: [X, 0, 3, 2, 2, X],
  '6': [X, 0, 2, 2, 2, 2], m6: [X, 0, 2, -1, 1, X], '9': [X, 0, -1, 0, 0, X], m7b5: [X, 0, 1, 0, 1, X], add9: [X, 0, 2, 4, 2, 0],
  '7sus4': [X, 0, 2, 0, 3, 0], '5': [X, 0, 2, 2, X, X], m9: [X, 0, -2, 0, 0, X], maj9: [X, 0, -1, 1, 0, X], mMaj7: [X, 0, 2, 1, 1, 0], '13': [X, 0, -1, 0, 2, 2], '7#9': [X, 0, -1, 0, 1, X],
};
const D_SHAPE = { '': [X, X, 0, 2, 3, 2], m: [X, X, 0, 2, 3, 1], '7': [X, X, 0, 2, 1, 2], maj7: [X, X, 0, 2, 2, 2], m7: [X, X, 0, 2, 1, 1] };
const STD = GUITAR_TUNINGS[0].notes;

const americanName = ch => ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'][ch.root] + ch.type;
const americanNameFlat = ch => ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'][ch.root] + ch.type;

function fromTemplate(tpl, rootFret) {
  const frets = tpl.map(o => (o == null ? -1 : rootFret + o));
  if (frets.some(f => f < -1 || (f < 0 && f !== -1))) return null;
  if (frets.some(f => f > 17)) return null;
  return frets;
}
/** Verifica que la digitación produce las notas del acorde (y contiene la tónica). */
function validVoicing(frets, ch, tuning) {
  const pcs = new Set(chordPcs(ch));
  const played = frets.map((f, i) => (f < 0 ? null : (tuning[i] + f) % 12)).filter(x => x != null);
  if (played.length < 3 && ch.type !== '5') return false;
  if (!played.every(p => pcs.has(p))) return false;
  if (!played.includes(ch.root)) return false;
  return true;
}
export function voicingInfo(frets) {
  const fretted = frets.filter(f => f > 0);
  const min = fretted.length ? Math.min(...fretted) : 0;
  const max = fretted.length ? Math.max(...fretted) : 0;
  const base = max > 4 ? min : 1;
  let barre = null;
  if (min > 0 && !frets.includes(0)) {
    const idx = frets.map((f, i) => (f === min ? i : -1)).filter(i => i >= 0);
    if (idx.length >= 2) {
      const from = idx[0], to = idx[idx.length - 1];
      const ok = frets.slice(from, to + 1).every(f => f >= min) && frets.slice(from, to + 1).filter(f => f === -1).length === 0;
      const played = frets.map((f, i) => (f >= 0 ? i : -1)).filter(i => i >= 0);
      const needs = fretted.length > 4 || (from === played[0] && to === played[played.length - 1]);
      if (ok && to - from >= 2 && needs) barre = { fret: min, from, to };
    }
  }
  return { base, barre, span: max - min };
}
export function guitarVoicings(ch) {
  const out = []; const seen = new Set();
  const add = (frets, label) => {
    if (!frets) return; const k = frets.join(',');
    if (seen.has(k) || !validVoicing(frets, ch, STD)) return;
    seen.add(k); out.push({ frets, label, ...voicingInfo(frets) });
  };
  const n1 = americanName(ch), n2 = americanNameFlat(ch);
  if (!ch.bass) { add(OPEN[n1], 'Abierto'); add(OPEN[n2], 'Abierto'); }
  if (!ch.bass) {
    const eRoot = (ch.root - 4 + 12) % 12; // traste en la 6ª (Mi)
    const aRoot = (ch.root - 9 + 12) % 12; // traste en la 5ª (La)
    const dRoot = (ch.root - 2 + 12) % 12;
    for (const [tpl, r, lab] of [[A_SHAPE[ch.type], aRoot, 'Forma de La'], [E_SHAPE[ch.type], eRoot, 'Forma de Mi'], [D_SHAPE[ch.type], dRoot, 'Forma de Re']]) {
      if (!tpl) continue;
      for (const rf of (r < 3 ? [r, r + 12] : [r])) {
        if (rf === 0 && tpl.some(o => o != null && o < 0)) continue;
        add(fromTemplate(tpl, rf), lab);
      }
    }
  }
  if (out.length < 2) searchVoicings(ch, STD, 4).forEach(v => add(v, 'Alternativa'));
  return out.sort((a, b) => (a.label === 'Abierto' ? -1 : 0) - (b.label === 'Abierto' ? -1 : 0) || Math.min(...a.frets.filter(f => f >= 0)) - Math.min(...b.frets.filter(f => f >= 0))).slice(0, 6);
}
/** Búsqueda genérica de digitaciones (para ukelele y acordes raros). */
export function searchVoicings(ch, tuning, maxResults = 6, maxFret = 12) {
  const pcs = chordPcs(ch);
  const need = new Set(pcs);
  const fifth = (ch.root + 7) % 12;
  const n = tuning.length;
  const results = [];
  for (let base = 0; base <= maxFret - 3; base++) {
    const options = tuning.map(open => {
      const o = [];
      if (n >= 6) o.push(-1);
      for (let f = base === 0 ? 0 : base; f <= base + 3; f++) if (pcs.includes((open + f) % 12) && (f === 0 || f >= base)) o.push(f);
      if (base > 0 && pcs.includes(open % 12)) o.push(0);
      return o;
    });
    const rec = (i, acc) => {
      if (results.length > 400) return;
      if (i === n) {
        const played = acc.map((f, k) => (f < 0 ? null : (tuning[k] + f) % 12)).filter(x => x != null);
        const set = new Set(played);
        const missing = [...need].filter(p => !set.has(p));
        if (missing.length > 1 || (missing.length === 1 && (missing[0] !== fifth || pcs.length < 4))) return;
        if (n >= 6 && played.length < 4) return;
        const fr = acc.filter(f => f > 0);
        const span = fr.length ? Math.max(...fr) - Math.min(...fr) : 0;
        if (span > 3) return;
        const fingers = new Set(fr).size + (fr.length - new Set(fr).size > 0 ? 0 : 0);
        if (fr.length > 4 && new Set(fr).size > 3) return;
        let low = acc.findIndex(f => f >= 0);
        const bassOk = n >= 6 ? (tuning[low] + acc[low]) % 12 === (ch.bass != null ? ch.bass : ch.root) : true;
        if (n >= 6 && !bassOk) return;
        const mutedInside = acc.slice(low).some((f, k) => f < 0 && acc.slice(low + k).some(x => x >= 0));
        const score = (fr.length ? Math.min(...fr) : 0) * 1.2 + span + fingers * .5 + (mutedInside ? 3 : 0) + missing.length * 2;
        results.push({ frets: acc.slice(), score });
        return;
      }
      for (const f of options[i]) { acc.push(f); rec(i + 1, acc); acc.pop(); }
    };
    rec(0, []);
  }
  const seen = new Set();
  return results.sort((a, b) => a.score - b.score).filter(r => { const k = r.frets.join(','); if (seen.has(k)) return false; seen.add(k); return true; }).slice(0, maxResults).map(r => r.frets);
}
export function ukeVoicings(ch, tuning = UKE_TUNINGS[0].notes) {
  return searchVoicings({ ...ch, bass: null }, tuning, 4, 12).map(frets => ({ frets, ...voicingInfo(frets) }));
}
/** Notas MIDI de una digitación (para tocarla). */
export const voicingMidis = (frets, tuning = STD) => frets.map((f, i) => (f < 0 ? null : tuning[i] + f)).filter(x => x != null);

/** Posiciones en el diapasón de un conjunto de clases de altura. */
export function fretPositions(tuning, pcs, { from = 0, to = 15 } = {}) {
  const set = new Set(pcs);
  const out = [];
  tuning.forEach((open, s) => { for (let f = from; f <= to; f++) { const pc = (open + f) % 12; if (set.has(pc)) out.push({ s, f, pc, midi: open + f }); } });
  return out;
}
/** Posiciones («cajas») de una escala: ventanas de 4-5 trastes alrededor de cada nota de la escala en la 6ª cuerda. */
export function scaleBoxes(tuning, rootPc, scalePcsArr) {
  const low = tuning[0];
  const starts = [];
  for (let f = 0; f <= 12; f++) if (scalePcsArr.includes((low + f) % 12)) starts.push(f);
  const rootFret = ((rootPc - low) % 12 + 12) % 12;
  const ordered = starts.filter(f => f >= rootFret).concat(starts.filter(f => f < rootFret).map(f => f + 12)).filter(f => f <= 15);
  const n = scalePcsArr.length <= 5 ? 5 : Math.min(7, scalePcsArr.length);
  return ordered.slice(0, n).map((f, i) => ({ id: i + 1, from: Math.max(0, f - (i === 0 ? 0 : 0)), to: f + (scalePcsArr.length <= 6 ? 3 : 4) }));
}
export { pcOf, CHORD_BY_ID };
