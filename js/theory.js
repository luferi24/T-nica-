// Teoría musical: notas, intervalos, acordes, escalas, tonalidades, grados y notación latina/americana.
import { settings } from './store.js';

export const SHARP = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'];
export const FLAT = ['C', 'D♭', 'D', 'E♭', 'E', 'F', 'G♭', 'G', 'A♭', 'A', 'B♭', 'B'];
const LATIN = { C: 'Do', D: 'Re', E: 'Mi', F: 'Fa', G: 'Sol', A: 'La', B: 'Si' };
const LETTER_PC = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const LATIN_PC = { do: 0, re: 2, mi: 4, fa: 5, sol: 7, la: 9, si: 11 };

const notation = () => settings.get('notation') || 'latin';

/** Clase de altura (0-11) desde un nombre: C#, Db, Do#, Reb, Sol, Si♭… */
export function pcOf(name) {
  if (name == null) return null;
  if (typeof name === 'number') return ((name % 12) + 12) % 12;
  let s = String(name).trim().replace('♯', '#').replace('♭', 'b');
  let m = s.match(/^(do|re|mi|fa|sol|la|si)(#{1,2}|b{1,2})?$/i);
  let pc;
  if (m) pc = LATIN_PC[m[1].toLowerCase()];
  else {
    m = s.match(/^([A-Ga-g])(#{1,2}|b{1,2})?$/);
    if (!m) return null;
    pc = LETTER_PC[m[1].toUpperCase()];
  }
  const acc = m[2] || '';
  for (const c of acc) pc += c === '#' ? 1 : -1;
  return ((pc % 12) + 12) % 12;
}

export function noteName(pc, { flats = false, notation: nt } = {}) {
  pc = ((pc % 12) + 12) % 12;
  const n = (flats ? FLAT : SHARP)[pc];
  if ((nt || notation()) === 'latin') return LATIN[n[0]] + n.slice(1);
  return n;
}
export function midiName(midi, opts = {}) { return noteName(midi % 12, opts) + (Math.floor(midi / 12) - 1); }
export function parseNote(str) { // 'C4', 'Do4', 'F#3'
  const m = String(str).match(/^(.+?)(-?\d)$/);
  if (!m) return null;
  const pc = pcOf(m[1]); if (pc == null) return null;
  return pc + (parseInt(m[2], 10) + 1) * 12;
}
export const midiToFreq = (m, ref = settings.get('refA') || 440) => ref * Math.pow(2, (m - 69) / 12);
export const freqToMidi = (f, ref = settings.get('refA') || 440) => 69 + 12 * Math.log2(f / ref);

/* ---------- Tonalidad y ortografía ---------- */
const FLAT_MAJOR = new Set([5, 10, 3, 8, 1]); // F, Bb, Eb, Ab, Db
export function prefersFlats(root, mode = 'major') {
  const maj = mode === 'minor' ? (root + 3) % 12 : root;
  return FLAT_MAJOR.has(maj);
}
export function keyName(root, mode = 'major', opts = {}) {
  const flats = opts.flats != null ? opts.flats : prefersFlats(root, mode);
  const n = noteName(root, { flats, notation: opts.notation });
  if (opts.short) return n + (mode === 'minor' ? 'm' : '');
  return n + (mode === 'minor' ? ' menor' : ' mayor');
}

/* ---------- Intervalos ---------- */
export const INTERVALS = [
  { s: 0, short: 'U', name: 'Unísono' }, { s: 1, short: '2m', name: 'Segunda menor' }, { s: 2, short: '2M', name: 'Segunda mayor' },
  { s: 3, short: '3m', name: 'Tercera menor' }, { s: 4, short: '3M', name: 'Tercera mayor' }, { s: 5, short: '4J', name: 'Cuarta justa' },
  { s: 6, short: 'TT', name: 'Tritono' }, { s: 7, short: '5J', name: 'Quinta justa' }, { s: 8, short: '6m', name: 'Sexta menor' },
  { s: 9, short: '6M', name: 'Sexta mayor' }, { s: 10, short: '7m', name: 'Séptima menor' }, { s: 11, short: '7M', name: 'Séptima mayor' },
  { s: 12, short: '8J', name: 'Octava' },
];
const DEG_NAMES = { 0: '1', 1: '♭2', 2: '2', 3: '♭3', 4: '3', 5: '4', 6: '♭5', 7: '5', 8: '♯5', 9: '6', 10: '♭7', 11: '7', 13: '♭9', 14: '9', 15: '♯9', 17: '11', 18: '♯11', 21: '13' };
export const degreeLabel = semis => DEG_NAMES[semis] || DEG_NAMES[semis % 12] || String(semis);

/* ---------- Acordes ---------- */
export const CHORD_TYPES = [
  { id: '', name: 'Mayor', iv: [0, 4, 7], group: 'Tríadas' },
  { id: 'm', name: 'Menor', iv: [0, 3, 7], group: 'Tríadas' },
  { id: '7', name: 'Séptima (dominante)', iv: [0, 4, 7, 10], group: 'Séptimas' },
  { id: 'maj7', name: 'Séptima mayor', iv: [0, 4, 7, 11], group: 'Séptimas' },
  { id: 'm7', name: 'Menor séptima', iv: [0, 3, 7, 10], group: 'Séptimas' },
  { id: 'sus2', name: 'Suspendido 2', iv: [0, 2, 7], group: 'Suspendidos' },
  { id: 'sus4', name: 'Suspendido 4', iv: [0, 5, 7], group: 'Suspendidos' },
  { id: 'add9', name: 'Novena añadida', iv: [0, 4, 7, 14], group: 'Color' },
  { id: '6', name: 'Sexta', iv: [0, 4, 7, 9], group: 'Color' },
  { id: 'm6', name: 'Menor sexta', iv: [0, 3, 7, 9], group: 'Color' },
  { id: '9', name: 'Novena (dominante)', iv: [0, 4, 7, 10, 14], group: 'Extendidos' },
  { id: 'm9', name: 'Menor novena', iv: [0, 3, 7, 10, 14], group: 'Extendidos' },
  { id: 'maj9', name: 'Novena mayor', iv: [0, 4, 7, 11, 14], group: 'Extendidos' },
  { id: '7sus4', name: 'Séptima sus4', iv: [0, 5, 7, 10], group: 'Suspendidos' },
  { id: '13', name: 'Trecena', iv: [0, 4, 10, 14, 21], group: 'Extendidos' },
  { id: 'dim', name: 'Disminuido', iv: [0, 3, 6], group: 'Tríadas' },
  { id: 'dim7', name: 'Disminuido séptima', iv: [0, 3, 6, 9], group: 'Séptimas' },
  { id: 'm7b5', name: 'Semidisminuido (m7♭5)', iv: [0, 3, 6, 10], group: 'Séptimas' },
  { id: 'aug', name: 'Aumentado', iv: [0, 4, 8], group: 'Tríadas' },
  { id: 'mMaj7', name: 'Menor con séptima mayor', iv: [0, 3, 7, 11], group: 'Séptimas' },
  { id: '7#9', name: 'Séptima ♯9 (Hendrix)', iv: [0, 4, 7, 10, 15], group: 'Extendidos' },
  { id: '5', name: 'Quinta (power chord)', iv: [0, 7], group: 'Tríadas' },
];
export const CHORD_BY_ID = Object.fromEntries(CHORD_TYPES.map(c => [c.id, c]));
const SUFFIX_ALIASES = [
  [/^(maj7|ma7|M7|Δ7?|7M)$/, 'maj7'], [/^(maj9|M9|Δ9)$/, 'maj9'], [/^(m|min|mi|-)$/, 'm'], [/^(m7|min7|-7)$/, 'm7'],
  [/^(m9|min9|-9)$/, 'm9'], [/^(m6|min6|-6)$/, 'm6'], [/^(dim|°|o)$/, 'dim'], [/^(dim7|°7|o7)$/, 'dim7'],
  [/^(m7b5|m7♭5|ø7?|-7b5)$/, 'm7b5'], [/^(aug|\+|\+5)$/, 'aug'], [/^(sus|sus4)$/, 'sus4'], [/^sus2$/, 'sus2'],
  [/^(add9|add2|2)$/, 'add9'], [/^(mMaj7|mM7|m\(maj7\)|-Δ7)$/, 'mMaj7'], [/^(7sus4|7sus)$/, '7sus4'], [/^(7#9|7♯9)$/, '7#9'],
  [/^(M|maj|)$/, ''], [/^7$/, '7'], [/^9$/, '9'], [/^13$/, '13'], [/^6$/, '6'], [/^5$/, '5'],
];
export function normSuffix(suf) {
  const s = (suf || '').replace(/\s/g, '');
  for (const [re, id] of SUFFIX_ALIASES) if (re.test(s)) return id;
  return CHORD_BY_ID[s] ? s : null;
}
/** 'F#m7', 'Solm', 'Sib7', 'C/E', 'La menor' → {root, type, bass} */
export function parseChord(str) {
  if (!str) return null;
  let s = String(str).trim().replace(/♯/g, '#').replace(/♭/g, 'b');
  s = s.replace(/\s*menor\s*s[eé]ptima/i, 'm7').replace(/\s*s[eé]ptima\s*mayor/i, 'maj7').replace(/\s*menor/i, 'm').replace(/\s*mayor/i, '').replace(/\s*s[eé]ptima/i, '7');
  let bass = null;
  const slash = s.split('/');
  if (slash.length === 2) { bass = pcOf(slash[1].trim()); s = slash[0]; }
  let m = s.match(/^(Do|Re|Mi|Fa|Sol|La|Si)(#|b)?(.*)$/i);
  if (!m || (m[1].length === 1)) m = s.match(/^([A-G])(#|b)?(.*)$/);
  if (!m) return null;
  const root = pcOf(m[1] + (m[2] || ''));
  if (root == null) return null;
  const type = normSuffix(m[3]);
  if (type == null) return null;
  return { root, type, bass: bass != null && bass !== root ? bass : null };
}
const AUTO_FLAT_MAJ = new Set([3, 8, 10]), AUTO_FLAT_MIN = new Set([3, 10]);
const MAJOR_IV = new Set([0, 2, 4, 5, 7, 9, 11]);
/** Decide si escribir con bemoles: según la tonalidad (si se da) o la grafía más común. */
export function spellFlat(pc, type = '', key = null) {
  if (key) {
    const iv = ((pc - key.root) % 12 + 12) % 12;
    const ref = key.mode === 'minor' ? new Set([0, 2, 3, 5, 7, 8, 10]) : MAJOR_IV;
    if (ref.has(iv)) return prefersFlats(key.root, key.mode);
    return iv !== 6 ? true : prefersFlats(key.root, key.mode);
  }
  const minorish = /^m(?!aj)|dim|m7b5/.test(type);
  return (minorish ? AUTO_FLAT_MIN : AUTO_FLAT_MAJ).has(pc);
}
export function chordName(ch, opts = {}) {
  if (!ch) return '—';
  const flats = opts.flats != null ? opts.flats : spellFlat(ch.root, ch.type, opts.key);
  const nt = opts.notation;
  const sfx = ch.type === 'm7b5' ? 'm7♭5' : ch.type === '7#9' ? '7♯9' : ch.type;
  let n = noteName(ch.root, { flats, notation: nt }) + sfx;
  if (ch.bass != null) n += '/' + noteName(ch.bass, { flats: opts.flats != null ? opts.flats : spellFlat(ch.bass, '', opts.key || { root: ch.root, mode: 'major' }), notation: nt });
  return n;
}
export function chordPcs(ch) { return [...new Set(CHORD_BY_ID[ch.type].iv.map(i => (ch.root + i) % 12))]; }
export function chordIntervals(ch) { return CHORD_BY_ID[ch.type].iv; }
export function transposeChord(ch, semis) {
  return { root: (ch.root + semis + 120) % 12, type: ch.type, bass: ch.bass != null ? (ch.bass + semis + 120) % 12 : null };
}
/** Voicing cerrado para piano a partir de una octava base (midi del Do). */
export function chordMidis(ch, base = 48, inversion = 0) {
  const iv = CHORD_BY_ID[ch.type].iv;
  let notes = iv.map(i => base + ch.root + i);
  for (let k = 0; k < inversion; k++) { const n = notes.shift(); notes.push(n + 12); }
  if (notes[0] > base + 14) notes = notes.map(n => n - 12);
  return notes;
}
/** Voicing para acompañar con buena conducción de voces (mano derecha alrededor de Do4). */
export function voiceLead(ch, prev, center = 62) {
  const pcs = CHORD_BY_ID[ch.type].iv.slice(0, 4).map(i => (ch.root + i) % 12);
  const opts = [];
  for (let inv = 0; inv < pcs.length; inv++) {
    const order = pcs.slice(inv).concat(pcs.slice(0, inv));
    let n = []; let last = center - 8;
    for (const pc of order) { let m = last + ((pc - last) % 12 + 12) % 12; if (n.length === 0 && m < center - 7) m += 12; n.push(m); last = m + 1; }
    opts.push(n);
  }
  const avg = a => a.reduce((x, y) => x + y, 0) / a.length;
  let best = opts[0], bs = 1e9;
  for (const o of opts) {
    const s = prev ? o.reduce((t, m, i) => t + Math.abs(m - (prev[i] != null ? prev[i] : prev[prev.length - 1])), 0) : Math.abs(avg(o) - center);
    const range = Math.abs(avg(o) - center) * .6;
    if (s + range < bs) { bs = s + range; best = o; }
  }
  return best;
}
/** Identifica acordes a partir de clases de altura. */
export function identifyChord(pcsIn, bassPc = null) {
  const pcs = [...new Set(pcsIn.map(p => ((p % 12) + 12) % 12))];
  if (pcs.length < 2) return [];
  const out = [];
  for (let root = 0; root < 12; root++) {
    for (const t of CHORD_TYPES) {
      const tpcs = new Set(t.iv.map(i => (root + i) % 12));
      const missing = [...tpcs].filter(p => !pcs.includes(p));
      const extra = pcs.filter(p => !tpcs.has(p));
      const fifth = (root + 7) % 12;
      const missOk = missing.length === 0 || (missing.length === 1 && missing[0] === fifth && t.iv.length >= 4);
      if (!missOk || extra.length || !pcs.includes(root)) continue;
      let score = 10 - t.iv.length * .3 - missing.length * 2.5;
      if (bassPc === root) score += 1.5;
      if (['', 'm', '7', 'maj7', 'm7'].includes(t.id)) score += 1;
      out.push({ chord: { root, type: t.id, bass: bassPc != null && bassPc !== root ? bassPc : null }, score });
    }
  }
  return out.sort((a, b) => b.score - a.score).slice(0, 6);
}

/* ---------- Escalas ---------- */
export const SCALES = {
  major: { name: 'Mayor (jónica)', iv: [0, 2, 4, 5, 7, 9, 11], desc: 'La escala base de la música occidental. Suena alegre y estable.', use: 'Pop, baladas, adoración, melodías y armonía.' },
  minor: { name: 'Menor natural (eólica)', iv: [0, 2, 3, 5, 7, 8, 10], desc: 'Versión oscura y emotiva de la mayor.', use: 'Baladas, reggaetón, bachata, rock.' },
  pentaMinor: { name: 'Pentatónica menor', iv: [0, 3, 5, 7, 10], desc: 'Cinco notas sin tensiones: imposible equivocarse. La escala de solos por excelencia.', use: 'Rock, blues, funk, solos de adoración.' },
  pentaMajor: { name: 'Pentatónica mayor', iv: [0, 2, 4, 7, 9], desc: 'Brillante y abierta; perfecta para melodías y rellenos.', use: 'Pop, country, adoración, R&B.' },
  blues: { name: 'Blues', iv: [0, 3, 5, 6, 7, 10], desc: 'Pentatónica menor con la «blue note» (♭5).', use: 'Blues, rock, jazz, soul.' },
  bluesMajor: { name: 'Blues mayor', iv: [0, 2, 3, 4, 7, 9], desc: 'Pentatónica mayor con la ♭3 de paso.', use: 'Blues, gospel, country.' },
  harmonicMinor: { name: 'Menor armónica', iv: [0, 2, 3, 5, 7, 8, 11], desc: 'Menor con la séptima elevada: crea el V7 en menor y un sabor exótico.', use: 'Bolero, flamenco, neoclásico, música latina.' },
  melodicMinor: { name: 'Menor melódica', iv: [0, 2, 3, 5, 7, 9, 11], desc: 'Menor con 6ª y 7ª mayores; base de muchas sonoridades de jazz.', use: 'Jazz, fusión, bossa.' },
  dorian: { name: 'Dórica', iv: [0, 2, 3, 5, 7, 9, 10], desc: 'Menor con la 6ª mayor: oscura pero con brillo.', use: 'Funk, latin jazz, rock, salsa.' },
  phrygian: { name: 'Frigia', iv: [0, 1, 3, 5, 7, 8, 10], desc: 'Menor con la 2ª menor: tensa y española.', use: 'Flamenco, metal, música andina.' },
  phrygianDom: { name: 'Frigia dominante', iv: [0, 1, 4, 5, 7, 8, 10], desc: 'Quinto modo de la menor armónica; sonido árabe y flamenco.', use: 'Flamenco, rumba, metal, oriental.' },
  lydian: { name: 'Lidia', iv: [0, 2, 4, 6, 7, 9, 11], desc: 'Mayor con la 4ª aumentada: soñadora y cinematográfica.', use: 'Bandas sonoras, adoración ambiental, fusión.' },
  mixolydian: { name: 'Mixolidia', iv: [0, 2, 4, 5, 7, 9, 10], desc: 'Mayor con la 7ª menor: sonido dominante y rockero.', use: 'Rock, funk, blues, cumbia.' },
  locrian: { name: 'Locria', iv: [0, 1, 3, 5, 6, 8, 10], desc: 'El modo más inestable, sobre el acorde semidisminuido.', use: 'Jazz (sobre m7♭5), metal.' },
  wholeTone: { name: 'Tonos enteros', iv: [0, 2, 4, 6, 8, 10], desc: 'Simétrica, sin centro tonal: suena a sueño.', use: 'Jazz, impresionismo, efectos.' },
  dimHW: { name: 'Disminuida (semitono-tono)', iv: [0, 1, 3, 4, 6, 7, 9, 10], desc: 'Simétrica de ocho notas sobre acordes dominantes.', use: 'Jazz, fusión.' },
  bebop: { name: 'Bebop dominante', iv: [0, 2, 4, 5, 7, 9, 10, 11], desc: 'Mixolidia con la 7ª mayor de paso: las notas del acorde caen en el tiempo.', use: 'Jazz, swing.' },
  chromatic: { name: 'Cromática', iv: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11], desc: 'Las doce notas.', use: 'Ejercicios técnicos y pasos cromáticos.' },
};
export const SCALE_ORDER = ['major', 'minor', 'pentaMinor', 'pentaMajor', 'blues', 'bluesMajor', 'harmonicMinor', 'melodicMinor', 'dorian', 'phrygian', 'phrygianDom', 'lydian', 'mixolydian', 'locrian', 'wholeTone', 'dimHW', 'bebop', 'chromatic'];
export const scalePcs = (root, id) => SCALES[id].iv.map(i => (root + i) % 12);

/* ---------- Armonía diatónica ---------- */
const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII'];
const MAJ_Q = ['', 'm', 'm', '', '', 'm', 'dim'];
const MAJ_7 = ['maj7', 'm7', 'm7', 'maj7', '7', 'm7', 'm7b5'];
const MIN_Q = ['m', 'dim', '', 'm', 'm', '', ''];
const MIN_7 = ['m7', 'm7b5', 'maj7', 'm7', 'm7', 'maj7', '7'];
export function diatonic(root, mode = 'major', sevenths = false) {
  const sc = SCALES[mode === 'minor' ? 'minor' : 'major'].iv;
  return sc.map((iv, i) => {
    let type = (mode === 'minor' ? (sevenths ? MIN_7 : MIN_Q) : (sevenths ? MAJ_7 : MAJ_Q))[i];
    const chord = { root: (root + iv) % 12, type, bass: null };
    return { degree: i + 1, chord, roman: romanFor(iv, type, mode), nashville: nashvilleFor(iv, type) };
  });
}
function romanFor(iv, type, mode) {
  const deg = { 0: 'I', 1: '♭II', 2: 'II', 3: '♭III', 4: 'III', 5: 'IV', 6: '♯IV', 7: 'V', 8: '♭VI', 9: 'VI', 10: '♭VII', 11: 'VII' }[iv];
  const minorish = ['m', 'm7', 'm6', 'm9', 'dim', 'dim7', 'm7b5', 'mMaj7'].includes(type);
  const r = minorish ? deg.toLowerCase() : deg;
  let sfx;
  if (type === 'dim') sfx = '°'; else if (type === 'dim7') sfx = '°7'; else if (type === 'm7b5') sfx = 'ø7'; else if (type === 'aug') sfx = '+';
  else if (minorish) sfx = type.slice(1);
  else sfx = type;
  return r + sfx;
}
function nashvilleFor(iv, type) {
  const deg = { 0: '1', 1: '♭2', 2: '2', 3: '♭3', 4: '3', 5: '4', 6: '♯4', 7: '5', 8: '♭6', 9: '6', 10: '♭7', 11: '7' }[iv];
  const sfx = { '': '', dim: '°', m7b5: 'ø' }[type];
  return deg + (sfx != null ? sfx : type);
}
/** Grado de un acorde relativo a una tonalidad. */
export function degreeOf(ch, keyRoot, keyMode = 'major', style = settings.get('degrees')) {
  const iv = (ch.root - keyRoot + 12) % 12;
  return style === 'nashville' ? nashvilleFor(iv, ch.type) : romanFor(iv, ch.type, keyMode);
}
/** 'vi7', 'bVII', 'IVmaj7', 'V/vi', 'iiø7' → acorde en la tonalidad dada. */
export function romanToChord(roman, keyRoot) {
  let s = roman.trim();
  let bass = null;
  const sl = s.match(/^(.*)\/(\d|[b#♭♯]?[IViv]+)$/);
  if (sl) { s = sl[1]; const bc = romanToChord(sl[2], keyRoot); bass = bc ? bc.root : null; }
  const m = s.match(/^([b#♭♯]?)(VII|VI|IV|V|III|II|I|vii|vi|iv|v|iii|ii|i)(.*)$/);
  if (!m) return parseChord(s);
  const base = { I: 0, II: 2, III: 4, IV: 5, V: 7, VI: 9, VII: 11 }[m[2].toUpperCase()];
  let off = m[1] === 'b' || m[1] === '♭' ? -1 : m[1] ? 1 : 0;
  const lower = m[2] === m[2].toLowerCase();
  let sfx = m[3] || '';
  let type;
  if (sfx === '°' || sfx === 'o') type = 'dim';
  else if (sfx === '°7' || sfx === 'o7') type = 'dim7';
  else if (sfx === 'ø7' || sfx === 'ø') type = 'm7b5';
  else if (sfx === '+') type = 'aug';
  else if (lower) type = normSuffix('m' + sfx) ?? normSuffix(sfx) ?? 'm';
  else type = normSuffix(sfx) ?? '';
  return { root: (keyRoot + base + off + 12) % 12, type, bass };
}

/* ---------- Detección de tonalidad (perfiles de Krumhansl-Kessler) ---------- */
const KK_MAJ = [6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88];
const KK_MIN = [6.33, 2.68, 3.52, 5.38, 2.60, 3.53, 2.54, 4.75, 3.98, 2.69, 3.34, 3.17];
function corr(a, b) {
  const n = a.length, ma = a.reduce((x, y) => x + y) / n, mb = b.reduce((x, y) => x + y) / n;
  let num = 0, da = 0, db = 0;
  for (let i = 0; i < n; i++) { num += (a[i] - ma) * (b[i] - mb); da += (a[i] - ma) ** 2; db += (b[i] - mb) ** 2; }
  return num / Math.sqrt(da * db || 1);
}
export function detectKey(chroma) {
  const res = [];
  for (let r = 0; r < 12; r++) {
    const rot = i => chroma[(i + r) % 12];
    const c = Array.from({ length: 12 }, (_, i) => rot(i));
    res.push({ root: r, mode: 'major', score: corr(c, KK_MAJ) });
    res.push({ root: r, mode: 'minor', score: corr(c, KK_MIN) });
  }
  return res.sort((a, b) => b.score - a.score);
}
export function keyFromChords(chords) {
  const chroma = new Array(12).fill(0);
  for (const c of chords) { const w = c.weight || 1; chordPcs(c).forEach((p, i) => { chroma[p] += w * (i === 0 ? 1.5 : 1); }); }
  return detectKey(chroma)[0];
}

/* ---------- Cejilla sugerida ---------- */
const EASY_GUITAR = new Set(['C', 'A', 'G', 'E', 'D', 'Am', 'Em', 'Dm', 'E7', 'A7', 'D7', 'G7', 'C7', 'B7', 'Cmaj7', 'Fmaj7', 'Amaj7', 'Dmaj7', 'Gmaj7', 'Emaj7', 'Am7', 'Em7', 'Dm7', 'Asus2', 'Asus4', 'Dsus2', 'Dsus4', 'Esus4', 'Cadd9', 'Gadd9', 'G6', 'A6', 'E5', 'A5', 'D5']);
export function capoSuggestions(chords) {
  const uniq = [...new Map(chords.map(c => [c.root + '|' + c.type, c])).values()];
  const out = [];
  for (let capo = 0; capo <= 7; capo++) {
    const shapes = uniq.map(c => {
      const t = transposeChord(c, -capo);
      const simple = ['', 'm', '7', 'maj7', 'm7', 'sus2', 'sus4', 'add9', '6', '5'].includes(t.type) ? t : { ...t, type: t.type.startsWith('m') ? 'm' : '' };
      return chordName({ ...simple, bass: null }, { notation: 'american', flats: false }).replace('♯', '#');
    });
    const easy = shapes.filter(s => EASY_GUITAR.has(s)).length;
    out.push({ capo, easy, total: uniq.length, shapes });
  }
  return out.sort((a, b) => b.easy - a.easy || a.capo - b.capo);
}

export const TEMPO_NAMES = [[40, 'Grave'], [50, 'Largo'], [60, 'Lento'], [66, 'Adagio'], [76, 'Andante'], [108, 'Moderato'], [120, 'Allegro'], [156, 'Vivace'], [176, 'Presto'], [200, 'Prestissimo']];
export function tempoName(bpm) { let n = 'Grave'; for (const [b, name] of TEMPO_NAMES) if (bpm >= b) n = name; return n; }

/* ---------- Círculo de quintas ---------- */
export const CIRCLE = [0, 7, 2, 9, 4, 11, 6, 1, 8, 3, 10, 5];
export function signature(root, mode = 'major') {
  const maj = mode === 'minor' ? (root + 3) % 12 : root;
  const pos = CIRCLE.indexOf(maj);
  if (pos <= 6) return { count: pos, type: pos === 0 ? '' : '♯' };
  return { count: 12 - pos, type: '♭' };
}
