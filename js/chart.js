// Partituras de texto: interpretar letras/acordes pegados de páginas, leerlos por secciones y exportarlos a PDF.
// Todo se hace en el teléfono, sin servidores.

/* ======================= Acordes ======================= */
const ROOT_A = '[A-G](?:#|b|♯|♭)?';
const ROOT_L = '(?:Do|Re|Mi|Fa|Sol|La|Si|DO|RE|MI|FA|SOL|LA|SI)(?:#|b|♯|♭)?';
const SUFFIX = '(?:maj|min|dim|aug|sus|add|omit|alt|M|m|°|º|ø|Δ|\\+|-|b|#|♯|♭|\\d|\\(|\\)|,)*';
const CHORD_RE = new RegExp(`^(?:${ROOT_A}${SUFFIX}(?:\\/${ROOT_A})?|${ROOT_L}${SUFFIX}(?:\\/${ROOT_L}|\\/${ROOT_A})?)$`);
const NEUTRAL_RE = /^(?:\|+|\/+|-+|–|\.{2,}|…|%|\*+|x\d+|\(x\d+\)|\d+x|\(\d+x\)|×\d+|n\.?c\.?|\(|\)|:\|\|?|\|\|?:)$/i;
export function isChord(tok) {
  const t = tok.replace(/^[(|]+|[)|]+$/g, '').replace(/\*+$/, '');
  return !!t && t.length <= 14 && CHORD_RE.test(t);
}
export function isChordLine(line) {
  const toks = line.trim().split(/\s+/).filter(Boolean);
  if (!toks.length) return false;
  let chords = 0;
  for (const t of toks) {
    if (isChord(t)) chords++;
    else if (/^[^-]+(?:-[^-]+)+$/.test(t) && t.split('-').every(isChord)) chords++; // Bm-G-D-A
    else if (!NEUTRAL_RE.test(t)) return false;
  }
  return chords > 0;
}
const normChord = c => c.replace(/♯/g, '#').replace(/♭/g, 'b');

/* ======================= Secciones ======================= */
export const SECTION_TYPES = {
  intro: { abbr: 'I', name: 'Intro', color: '#2B7A9B' },
  verse: { abbr: 'V', name: 'Verso', color: '#5B4B9A' },
  pre: { abbr: 'Pr', name: 'Pre coro', color: '#8A7A1E' },
  chorus: { abbr: 'C', name: 'Coro', color: '#A0412D' },
  inst: { abbr: 'In', name: 'Instrumental', color: '#3C7A3A' },
  bridge: { abbr: 'P', name: 'Puente', color: '#7A2E3A' },
  outro: { abbr: 'O', name: 'Outro', color: '#1F6F7A' },
  tag: { abbr: 'T', name: 'Tag', color: '#6B6B6B' },
  other: { abbr: '', name: '', color: '#6B6B6B' },
};
const WORDS = [
  ['pre', 'pre[\\s-]?coro|precoro|pre[\\s-]?chorus|prechorus|pr[eé][\\s-]?refr[aã]o'],
  ['intro', 'intro|introducci[oó]n|introdu[cç][aã]o'],
  ['verse', 'verso|verse|estrofa|primera parte|segunda parte|tercera parte|primeira parte|terceira parte|parte'],
  ['chorus', 'coro|chorus|estribillo|refr[aá]n|refr[aã]o|refrain'],
  ['inst', 'instrumental|interludio|interlude|solo|riff|intermedio'],
  ['bridge', 'puente|bridge|ponte'],
  ['outro', 'outro|final|coda|ending|cierre|salida'],
  ['tag', 'tag|vamp|espont[aá]neo'],
];
const SEC_RE = new RegExp('^(' + WORDS.map(w => w[1]).join('|') + ')\\s*(\\d+)?$', 'i');
const ORDINAL = { primera: 1, primeira: 1, segunda: 2, tercera: 3, terceira: 3 };
function typeOf(word) { const w = word.toLowerCase(); for (const [id, re] of WORDS) if (new RegExp('^(' + re + ')$', 'i').test(w)) return id; return 'other'; }
const REPEAT_RE = /^\(?\s*(?:(?:x|×)\s*(\d+)|(\d+)\s*(?:x|×|veces))\s*\)?$/i;
const REPEAT_ANY = /\s*\(?\s*(?:(?:x|×)\s*(\d+)|(\d+)\s*(?:x|×|veces))\s*\)?\s*(?=[:\]]|$)/i;
/** Reconoce un encabezado de sección. Devuelve { type, num, repeat, label, chords, note } o null. */
export function parseHeader(line) {
  let s = line.trim();
  if (!s || s.length > 70) return null;
  let repeat = 1;
  const rp = s.match(REPEAT_ANY);
  if (rp && rp.index > 0) { repeat = +(rp[1] || rp[2]); s = (s.slice(0, rp.index) + s.slice(rp.index + rp[0].length)).trim(); }
  let inner, rest = '', bracketed = false;
  const b = s.match(/^[\[\{]\s*([^\]\}]+?)\s*[\]\}]\s*:?\s*(.*)$/) || s.match(/^\(\s*([^)]+?)\s*\)\s*:\s*(.*)$/);
  if (b) { inner = b[1]; rest = b[2]; bracketed = true; }
  else { const u = s.match(/^([^:\-–]+?)\s*(?:[:\-–]\s*(.*))?$/); if (!u) return null; inner = u[1]; rest = u[2] || ''; if (!u[2] && /:\s*$/.test(s) === false && inner.split(/\s+/).length > 3) return null; }
  inner = inner.replace(/\s*:$/, '').trim();
  const rp2 = inner.match(/^(.*?)\s*(?:(?:x|×)\s*(\d+))$/i); if (rp2) { inner = rp2[1]; repeat = +rp2[2]; }
  const m = inner.match(SEC_RE);
  rest = (rest || '').trim();
  let chords = null, note = null;
  if (rest) {
    const r3 = rest.match(REPEAT_RE);
    if (r3) repeat = +(r3[1] || r3[2]);
    else if (isChordLine(rest)) chords = rest;
    else if (/^\(.+\)$/.test(rest)) note = rest.slice(1, -1).trim();
    else if (m && rest.length <= 40 && (bracketed || /:/.test(s))) note = rest;
    else return null;
  }
  if (m) {
    const word = m[1], type = typeOf(word);
    let num = m[2] ? +m[2] : null;
    const ord = word.toLowerCase().split(/\s+/)[0];
    if (ORDINAL[ord] && type === 'verse') num = ORDINAL[ord];
    let label = SECTION_TYPES[type].name;
    if (type === 'inst' && /interlud|solo|riff|intermedio/i.test(word)) label = word.charAt(0).toUpperCase() + word.slice(1).toLowerCase();
    if (type === 'outro' && /final/i.test(word)) label = 'Final';
    return { type, num, repeat: Math.max(1, Math.min(9, repeat)), label, chords, note };
  }
  // encabezado propio entre corchetes: [Lo que quieras]
  if (bracketed && s.startsWith('[') && inner.length <= 30 && !isChordLine(inner) && !rest) return { type: 'other', num: null, repeat: Math.max(1, Math.min(9, repeat)), label: inner, chords: null, note: null };
  return null;
}
const headerText = h => `[${h.label}${h.num ? ' ' + h.num : ''}${h.repeat > 1 ? ' x' + h.repeat : ''}]`;

/** Divide un texto (formato Tónica: [Sección], (indicación), acordes sobre la letra) en secciones para leer o imprimir. */
export function parseChart(text) {
  const lines = String(text || '').replace(/\r\n?/g, '\n').split('\n');
  const sections = [];
  let cur = null;
  const start = hd => { cur = { type: hd ? hd.type : null, label: hd ? hd.label : '', num: hd ? hd.num : null, repeat: hd ? hd.repeat : 1, notes: [], lines: [] }; if (hd && hd.note) cur.notes.push(hd.note); sections.push(cur); if (hd && hd.chords) cur.lines.push(chordsLine(hd.chords)); };
  for (let i = 0; i < lines.length; i++) {
    const raw = lines[i].replace(/\s+$/, ''), t = raw.trim();
    const hd = t && !isChordLine(t) ? parseHeader(t) : null;
    if (hd) { start(hd); continue; }
    if (!cur) start(null);
    if (!t) { if (cur.lines.length && cur.lines[cur.lines.length - 1].kind !== 'gap') cur.lines.push({ kind: 'gap' }); continue; }
    if (/^\(.+\)$/.test(t) && !cur.lines.length) {
      const rp = t.match(REPEAT_RE); if (rp) cur.repeat = +(rp[1] || rp[2]); else cur.notes.push(t.slice(1, -1).trim());
      continue;
    }
    if (isChordLine(raw)) {
      const next = (lines[i + 1] || '').replace(/\s+$/, '');
      const nt = next.trim();
      if (nt && !isChordLine(next) && !parseHeader(nt) && !/^\(.+\)$/.test(nt)) { cur.lines.push({ kind: 'pair', chords: tokens(raw), lyric: next }); i++; }
      else cur.lines.push(chordsLine(raw));
      continue;
    }
    cur.lines.push({ kind: 'lyric', text: raw });
  }
  sections.forEach(s => { while (s.lines.length && s.lines[s.lines.length - 1].kind === 'gap') s.lines.pop(); });
  // «[Coro]» solo (sin letra) repite el último coro escrito; si no hay a quién copiar, la sección vacía se descarta
  sections.forEach((s, i) => {
    if (s.lines.length || !s.label) return;
    for (let j = i - 1; j >= 0; j--) { const p = sections[j]; if (p.lines.length && p.type === s.type && p.label === s.label && (p.num || null) === (s.num || null)) { s.lines = p.lines; s.copied = true; break; } }
  });
  return sections.filter(s => s.lines.length);
}
function tokens(line) { const out = []; line.replace(/\S+/g, (m, idx) => { out.push({ col: idx, sym: isChord(m) ? normChord(m) : m, chord: isChord(m) }); return m; }); return out; }
function chordsLine(line) { return { kind: 'chords', chords: tokens(line) }; }
export const abbrOf = s => { const t = SECTION_TYPES[s.type] || SECTION_TYPES.other; return (t.abbr || (s.label || '?').charAt(0).toUpperCase()) + (s.num && (s.type === 'verse' || s.type === 'other' || s.type === 'chorus' || s.type === 'bridge') ? s.num : ''); };
/** Mapa de la canción: secciones seguidas iguales se juntan con su número de repeticiones. */
export function roadmap(sections) {
  const out = [];
  sections.filter(s => s.label).forEach(s => {
    const a = abbrOf(s), last = out[out.length - 1];
    if (last && last.abbr === a && last.type === s.type) last.count += s.repeat; else out.push({ abbr: a, type: s.type, count: s.repeat });
  });
  return out;
}

/* ======================= Interpretar lo que se pega ======================= */
const JUNK_RE = /^(imprimir|compartir|transponer|transportar|tono original|cambiar tono|autoscroll|auto ?scroll|desplazamiento autom|ver video|ver el video|video ?clip|tutorial|favoritos?|agregar a|añadir a|enviar correcci|corregir|reportar|denunciar|publicidad|anuncio|ads?|print|share|transpose|font size|tamaño de letra|simplificar|simplify|chords? diagrams?|ver acordes|mostrar acordes|ocultar acordes|diagramas|afinador|metr[oó]nomo|descargar|download|suscr[ií]bete|subscribe|iniciar sesi[oó]n|log ?in|sign ?up|registrarse|cookies?|aceptar|copyright|©|todos los derechos|all rights|derechos reservados|lacuerda\.net|ultimate-guitar|cifraclub|acordes\.net|music ?xmatch|letras\.com|última actualizaci|\d[\d.,]* visitas|\d[\d.,]* views|calificar|rate this|comentarios|comments|ir arriba|volver arriba|siguiente|anterior|more versions|otras versiones|versi[oó]n \d+ de \d+)\b/i;
const META = [
  ['key', /^\s*(?:tono|tonalidad|key|clave|tom)\s*[:=]\s*(.+?)\s*$/i],
  ['capo', /^\s*capo(?:traste)?\s*[:=]?\s*(?:en\s+(?:el\s+)?)?(?:traste\s+)?(\d{1,2})(?:\w{0,3}\s*(?:traste|fret|casa))?\s*$/i],
  ['bpm', /^\s*(?:tempo|bpm|velocidad)\s*[:=]?\s*(\d{2,3})\s*(?:bpm)?\s*$/i],
  ['time', /^\s*(?:comp[aá]s|time|time signature|m[eé]trica)\s*[:=]?\s*(\d{1,2}\/\d{1,2})\s*$/i],
  ['tuning', /^\s*(?:afinaci[oó]n|tuning)\s*[:=]\s*(.+?)\s*$/i],
  ['artist', /^\s*(?:artista|artist|int[eé]rprete|autor|by|banda)\s*[:=]\s*(.+?)\s*$/i],
  ['title', /^\s*(?:t[ií]tulo|title|canci[oó]n|song)\s*[:=]\s*(.+?)\s*$/i],
];
const isTab = l => /^[A-Ga-g]?[#b]?\s*\|?[-\d|hpbrsx\/\\~()*.\s]{6,}\|?\s*$/.test(l) && (l.match(/-/g) || []).length >= 6;
function expandTabs(l) { let out = ''; for (const ch of l) { if (ch === '\t') { do out += ' '; while (out.length % 4); } else out += ch; } return out; }

/**
 * Interpreta texto copiado de páginas de acordes (acordes sobre la letra, ChordPro o [G]en línea).
 * Devuelve { text, meta, stats, looksLikeSong }.
 */
export function interpretPaste(raw) {
  let lines = String(raw || '').replace(/\r\n?/g, '\n').replace(/[​-‍﻿]/g, '').replace(/ /g, ' ').split('\n').map(l => expandTabs(l).replace(/\s+$/, ''));
  const meta = {}, stats = { removed: 0, tabs: 0, sections: 0, chordLines: 0, lyricLines: 0, chordpro: false };
  // 1) ChordPro y acordes en línea
  const inlineRe = /\[([^\]\s]{1,12})\]/g;
  const out1 = [];
  for (const l of lines) {
    const d = l.trim().match(/^\{\s*([a-z_]+)\s*(?::\s*(.*?))?\s*\}$/i);
    if (d) {
      stats.chordpro = true;
      const k = d[1].toLowerCase(), v = (d[2] || '').trim();
      if (k === 't' || k === 'title') meta.title = v;
      else if (k === 'st' || k === 'subtitle' || k === 'artist') meta.artist = v;
      else if (k === 'key') meta.key = v;
      else if (k === 'tempo') meta.bpm = v;
      else if (k === 'time') meta.time = v;
      else if (k === 'capo') meta.capo = v;
      else if (/^(soc|start_of_chorus)$/.test(k)) out1.push('[Coro' + (v ? ' ' + v : '') + ']');
      else if (/^(sov|start_of_verse)$/.test(k)) out1.push('[Verso' + (v ? ' ' + v : '') + ']');
      else if (/^(sob|start_of_bridge)$/.test(k)) out1.push('[Puente]');
      else if (/^(c|comment|ci|comment_italic|cb|comment_box)$/.test(k) && v) out1.push(parseHeader(v) ? v : '(' + v + ')');
      continue;
    }
    const hits = [...l.matchAll(inlineRe)].filter(m => isChord(m[1]));
    const rest = l.replace(inlineRe, (m, c) => (isChord(c) ? '' : m));
    if (hits.length && rest.trim()) {
      stats.chordpro = true;
      let chordLine = '', lyric = '', last = 0;
      for (const m of l.matchAll(inlineRe)) {
        if (!isChord(m[1])) continue;
        lyric += l.slice(last, m.index); last = m.index + m[0].length;
        let pos = lyric.length; if (chordLine.length && pos <= chordLine.length) pos = chordLine.length + 1;
        chordLine = chordLine.padEnd(pos) + normChord(m[1]);
      }
      lyric += l.slice(last);
      out1.push(chordLine, lyric.replace(/\s+$/, ''));
      continue;
    }
    if (hits.length && !rest.trim()) { out1.push(hits.map(m => normChord(m[1])).join('   ')); continue; }
    out1.push(l);
  }
  lines = out1;
  // 2) metadatos, basura y tablaturas
  const body = [];
  for (const l of lines) {
    const t = l.trim();
    if (!t) { body.push(''); continue; }
    let used = false;
    for (const [k, re] of META) { const m = t.match(re); if (m && !(k === 'key' && isChordLine(t))) { if (k === 'tuning') body.push('(Afinación: ' + m[1] + ')'); else if (!meta[k]) meta[k] = m[1].trim(); used = true; break; } }
    if (used) continue;
    if (JUNK_RE.test(t) && !isChordLine(t) && t.length < 80) { stats.removed++; continue; }
    if (isTab(t)) { stats.tabs++; continue; }
    if (/^[\W_]+$/.test(t) && !/^\(.*\)$/.test(t)) { stats.removed++; continue; }
    body.push(l);
  }
  // 3) título y artista: líneas cortas al principio, antes de los acordes
  const contentLike = l => isChordLine(l) || parseHeader(l.trim()) || /[\[\]{}]/.test(l) || l.trim().split(/\s+/).some(isChord) && l.trim().split(/\s+/).length <= 3;
  const firstIdx = body.findIndex(l => l.trim() && contentLike(l));
  const head = [];
  for (let i = 0; i < (firstIdx < 0 ? Math.min(2, body.length) : firstIdx); i++) if (body[i].trim()) head.push(i);
  if (head.length && head.length <= 2 && head.every(i => body[i].trim().length <= 70)) {
    const L = head.map(i => body[i].trim());
    const by = L[0].match(/^(.+?)\s+(?:chords|tabs?|acordes|letra(?: y acordes)?|cifra|lyrics)\s+(?:by|de|por|-)\s+(.+?)\s*$/i)
      || L[0].match(/^(?:acordes|letra y acordes|letra|cifra|chords)\s+(?:de|da|of)\s+(.+?)\s*[-–,|]\s*(.+)$/i);
    if (by) { meta.title = meta.title || by[1]; meta.artist = meta.artist || by[2]; }
    else if (L.length >= 2) { meta.title = meta.title || L[0].replace(/\s*[-–|]\s*(acordes|chords|letra).*$/i, ''); meta.artist = meta.artist || L[1].replace(/^(de|por|by)\s+/i, ''); }
    else { const sp = L[0].split(/\s+[-–|]\s+/); meta.title = meta.title || sp[0]; if (sp[1] && !/acordes|chords|letra/i.test(sp[1])) meta.artist = meta.artist || sp[1]; }
    head.forEach(i => { body[i] = null; });
  }
  let rows = body.filter(l => l !== null);
  // 4) quitar sangría común y normalizar encabezados
  const ind = Math.min(...rows.filter(l => l.trim()).map(l => l.match(/^ */)[0].length), 99);
  if (ind && ind < 99) rows = rows.map(l => l.slice(Math.min(ind, l.match(/^ */)[0].length)));
  const res = [];
  for (const l of rows) {
    const t = l.trim();
    const hd = t && !isChordLine(t) ? parseHeader(t) : null;
    if (hd) {
      while (res.length && !res[res.length - 1].trim()) res.pop();
      if (res.length) res.push('');
      res.push(headerText(hd)); if (hd.note) res.push('(' + hd.note + ')'); if (hd.chords) { res.push(hd.chords.replace(/\S+/g, c => normChord(c))); stats.chordLines++; }
      stats.sections++; continue;
    }
    if (isChordLine(l)) { res.push(l.replace(/\S+/g, c => (isChord(c) ? normChord(c) : c))); stats.chordLines++; continue; }
    if (t) stats.lyricLines++;
    if (!t && res.length && !res[res.length - 1].trim()) continue; // sin líneas vacías dobles
    res.push(l);
  }
  for (let i = res.length - 1; i >= 0; i--) {
    if (!/^\[.*\]$/.test(res[i].trim())) continue;
    let j = i + 1; while (j < res.length && !res[j].trim()) j++;
    if (j >= res.length || /^\[.*\]$/.test(res[j].trim())) { res.splice(i, j - i); stats.sections--; }
  }
  while (res.length && !res[0].trim()) res.shift();
  while (res.length && !res[res.length - 1].trim()) res.pop();
  if (meta.key) meta.key = meta.key.replace(/♯/g, '#').replace(/♭/g, 'b').replace(/\s*\(.*\)\s*$/, '');
  const looksLikeSong = stats.chordLines > 0 || stats.sections > 0 || stats.chordpro;
  return { text: res.join('\n'), meta, stats, looksLikeSong };
}

/* ======================= PDF (generador propio, texto vectorial) ======================= */
// Anchos de Helvetica y Helvetica-Bold (AFM estándar, caracteres 32–126)
const W_REG = [278,278,355,556,556,889,667,191,333,333,389,584,278,333,278,278,556,556,556,556,556,556,556,556,556,556,278,278,584,584,584,556,1015,667,667,722,722,667,611,778,722,278,500,667,556,833,722,778,667,778,722,667,611,722,667,944,667,667,611,278,278,278,469,556,333,556,556,500,556,556,278,556,556,222,222,500,222,833,556,556,556,556,333,500,278,556,500,722,500,500,500,334,260,334,584];
const W_BOLD = [278,333,474,556,556,889,722,238,333,333,389,584,278,333,278,278,556,556,556,556,556,556,556,556,556,556,333,333,584,584,584,611,975,722,722,722,722,667,611,778,722,278,556,722,611,833,722,778,667,778,722,667,611,722,667,944,667,667,611,333,278,333,584,556,333,556,611,556,611,556,333,611,611,278,278,556,278,889,611,611,611,611,389,556,333,611,556,778,556,556,500,389,280,389,584];
const SPECIAL = { '¿': [611, 611], '¡': [333, 333], '«': [556, 556], '»': [556, 556], '°': [400, 400], '·': [278, 278], '©': [737, 737], '’': [222, 278], '‘': [222, 278], '“': [333, 500], '”': [333, 500], '–': [556, 556], '—': [1000, 1000], '•': [350, 350], '…': [1000, 1000], '´': [333, 333], '¨': [333, 333], 'ß': [611, 611] };
const WIN = { '€': 0x80, '‚': 0x82, 'ƒ': 0x83, '„': 0x84, '…': 0x85, '†': 0x86, '‡': 0x87, 'ˆ': 0x88, '‰': 0x89, 'Š': 0x8A, '‹': 0x8B, 'Œ': 0x8C, 'Ž': 0x8E, '‘': 0x91, '’': 0x92, '“': 0x93, '”': 0x94, '•': 0x95, '–': 0x96, '—': 0x97, '˜': 0x98, '™': 0x99, 'š': 0x9A, '›': 0x9B, 'œ': 0x9C, 'ž': 0x9E, 'Ÿ': 0x9F };
function charW(ch, bold) {
  const c = ch.charCodeAt(0);
  if (c >= 32 && c <= 126) return (bold ? W_BOLD : W_REG)[c - 32];
  if (SPECIAL[ch]) return SPECIAL[ch][bold ? 1 : 0];
  const base = ch.normalize('NFD')[0];
  if (base !== ch) { if (base === 'i' || base === 'I') return 278; return charW(base, bold); }
  if (ch === '♯') return 556; if (ch === '♭') return 556;
  return 556;
}
export function textWidth(str, size, bold = false, spacing = 0) { let w = 0; for (const ch of str) w += charW(ch, bold); return w / 1000 * size + spacing * Math.max(0, [...str].length - 1); }
function encode(str) {
  let s = '';
  for (const ch of str.replace(/♯/g, '#').replace(/♭/g, 'b')) {
    const c = ch.charCodeAt(0);
    let b = (c >= 32 && c <= 126) || (c >= 0xA0 && c <= 0xFF) ? c : WIN[ch] || 63;
    const k = String.fromCharCode(b);
    s += k === '(' || k === ')' || k === '\\' ? '\\' + k : k;
  }
  return s;
}
const rgb = hex => { const n = parseInt(hex.slice(1), 16); return [(n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255].map(v => v.toFixed(3)).join(' '); };
const f2 = n => (Math.round(n * 100) / 100).toString();

class PDFDoc {
  constructor(w, h) { this.w = w; this.h = h; this.pages = []; }
  page() { const p = []; this.pages.push(p); this.cur = p; return p; }
  Y(y) { return f2(this.h - y); }
  text(x, y, str, { size = 9, bold = false, color = '#111111', spacing = 0, align = 'left' } = {}) {
    if (!str) return 0;
    const w = textWidth(str, size, bold, spacing);
    const xx = align === 'right' ? x - w : align === 'center' ? x - w / 2 : x;
    this.cur.push(`BT /${bold ? 'F2' : 'F1'} ${size} Tf ${rgb(color)} rg ${f2(spacing)} Tc ${f2(xx)} ${this.Y(y)} Td (${encode(str)}) Tj ET`);
    return w;
  }
  path(ops, { stroke = '#999999', width = .7, fill = null } = {}) {
    const style = fill && stroke ? 'B' : fill ? 'f' : 'S';
    this.cur.push(`${fill ? rgb(fill) + ' rg ' : ''}${stroke ? rgb(stroke) + ' RG ' + f2(width) + ' w ' : ''}${ops} ${style}`);
  }
  rect(x, y, w, h, opts) { this.path(`${f2(x)} ${this.Y(y + h)} ${f2(w)} ${f2(h)} re`, opts); }
  // rectángulo redondeado; open: 'top' | 'bottom' deja ese lado abierto (tarjetas que siguen en otra columna)
  card(x, y, w, h, r, open, opts) {
    const k = .5523 * r, L = x, R = x + w, T = y, B = y + h, P = (a, b) => `${f2(a)} ${this.Y(b)}`;
    let d;
    if (open === 'top-bottom') d = `${P(L, T)} m ${P(L, B)} l ${P(R, T)} m ${P(R, B)} l`;
    else if (open === 'bottom') d = `${P(L, B)} m ${P(L, T + r)} l ${P(L, T + r - k)} ${P(L + r - k, T)} ${P(L + r, T)} c ${P(R - r, T)} l ${P(R - r + k, T)} ${P(R, T + r - k)} ${P(R, T + r)} c ${P(R, B)} l`;
    else if (open === 'top') d = `${P(L, T)} m ${P(L, B - r)} l ${P(L, B - r + k)} ${P(L + r - k, B)} ${P(L + r, B)} c ${P(R - r, B)} l ${P(R - r + k, B)} ${P(R, B - r + k)} ${P(R, B - r)} c ${P(R, T)} l`;
    else d = `${P(L + r, T)} m ${P(R - r, T)} l ${P(R - r + k, T)} ${P(R, T + r - k)} ${P(R, T + r)} c ${P(R, B - r)} l ${P(R, B - r + k)} ${P(R - r + k, B)} ${P(R - r, B)} c ${P(L + r, B)} l ${P(L + r - k, B)} ${P(L, B - r + k)} ${P(L, B - r)} c ${P(L, T + r)} l ${P(L, T + r - k)} ${P(L + r - k, T)} ${P(L + r, T)} c h`;
    this.path(d, opts);
  }
  circle(cx, cy, r, opts) {
    const k = .5523 * r, P = (a, b) => `${f2(a)} ${this.Y(b)}`;
    this.path(`${P(cx + r, cy)} m ${P(cx + r, cy - k)} ${P(cx + k, cy - r)} ${P(cx, cy - r)} c ${P(cx - k, cy - r)} ${P(cx - r, cy - k)} ${P(cx - r, cy)} c ${P(cx - r, cy + k)} ${P(cx - k, cy + r)} ${P(cx, cy + r)} c ${P(cx + k, cy + r)} ${P(cx + r, cy + k)} ${P(cx + r, cy)} c h`, opts);
  }
  build(title) {
    const objs = [];
    const add = s => { objs.push(s); return objs.length; };
    const catalog = add(''), pagesId = add('');
    const f1 = add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>');
    const fb = add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>');
    const kids = [];
    for (const p of this.pages) {
      const content = p.join('\n');
      const cid = add(`<< /Length ${content.length} >>\nstream\n${content}\nendstream`);
      kids.push(add(`<< /Type /Page /Parent ${pagesId} 0 R /MediaBox [0 0 ${this.w} ${this.h}] /Resources << /Font << /F1 ${f1} 0 R /F2 ${fb} 0 R >> >> /Contents ${cid} 0 R >>`));
    }
    objs[catalog - 1] = `<< /Type /Catalog /Pages ${pagesId} 0 R >>`;
    objs[pagesId - 1] = `<< /Type /Pages /Kids [${kids.map(k => k + ' 0 R').join(' ')}] /Count ${kids.length} >>`;
    const info = add(`<< /Title (${encode(title || 'Canción')}) /Producer (Tonica) /Creator (Tonica) >>`);
    let out = '%PDF-1.4\n%\xE2\xE3\xCF\xD3\n';
    const offs = [];
    objs.forEach((o, i) => { offs.push(out.length); out += `${i + 1} 0 obj\n${o}\nendobj\n`; });
    const xref = out.length;
    out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n` + offs.map(o => String(o).padStart(10, '0') + ' 00000 n \n').join('');
    out += `trailer\n<< /Size ${objs.length + 1} /Root ${catalog} 0 R /Info ${info} 0 R >>\nstartxref\n${xref}\n%%EOF`;
    const bytes = new Uint8Array(out.length);
    for (let i = 0; i < out.length; i++) bytes[i] = out.charCodeAt(i) & 255;
    return bytes;
  }
}

/**
 * Crea el PDF de una canción de la Zona libre con estructura de «chart»:
 * encabezado, mapa de secciones y tarjetas a dos columnas.
 * mode: 'band' (todo: acordes, letra, indicaciones, tono, tempo, compás) | 'voice' (letra y tono)
 */
export function chartPDF(note, { mode = 'band', size = 'letter' } = {}) {
  const band = mode === 'band';
  const [PW, PH] = size === 'a4' ? [595.28, 841.89] : [612, 792];
  const doc = new PDFDoc(PW, PH);
  const ML = 54, MR = 54, GAP = 22, COLW = (PW - ML - MR - GAP) / 2, BOTTOM = PH - 52;
  const C = { border: '#A3A3A3', ink: '#111111', lyric: '#222222', gray: '#8C8C8C', label: '#6E6E6E' };
  const FS = 8.6, PADX = 13;
  let sections = parseChart(note.lyrics);
  if (band && String(note.chords || '').trim()) sections.unshift({ type: null, label: 'Acordes', num: null, repeat: 1, notes: [], lines: parseChart(note.chords).flatMap(s => s.lines), plain: true });
  if (band && String(note.notes || '').trim()) sections.push({ type: null, label: 'Notas', num: null, repeat: 1, notes: [], lines: String(note.notes).split('\n').map(t => (t.trim() ? { kind: 'lyric', text: t } : { kind: 'gap' })), plain: true });
  if (!band) {
    // voces: solo letra; se quitan los acordes y los espacios que dejaban para alinearlos
    sections = sections.map(s => ({ ...s, notes: [], lines: s.lines.flatMap(l => l.kind === 'pair' ? [{ kind: 'lyric', text: l.lyric.replace(/\s+/g, ' ').trim() }] : l.kind === 'lyric' ? [{ kind: 'lyric', text: l.text.replace(/\s+/g, ' ').trim() }] : l.kind === 'gap' ? [l] : []) }))
      .map(s => { const ls = []; s.lines.forEach(l => { if (l.kind === 'gap' && (!ls.length || ls[ls.length - 1].kind === 'gap')) return; ls.push(l); }); while (ls.length && ls[ls.length - 1].kind === 'gap') ls.pop(); return { ...s, lines: ls }; })
      .filter(s => s.lines.length);
  }
  const innerW = COLW - PADX * 2;
  // partir líneas largas para que quepan en la tarjeta (los acordes se reparten por posición)
  function wrapLyric(text, chords) {
    const out = [];
    let lyric = text, ch = chords ? chords.slice() : null;
    while (textWidth(lyric, FS) > innerW && lyric.trim().includes(' ')) {
      let cut = lyric.length; while (cut > 0 && textWidth(lyric.slice(0, cut), FS) > innerW) cut--;
      const sp = lyric.lastIndexOf(' ', cut); if (sp <= 0) break;
      out.push({ lyric: lyric.slice(0, sp), chords: ch ? ch.filter(c => c.col < sp + 1) : null });
      if (ch) ch = ch.filter(c => c.col >= sp + 1).map(c => ({ ...c, col: c.col - (sp + 1) }));
      lyric = lyric.slice(sp + 1);
    }
    out.push({ lyric, chords: ch });
    return out;
  }
  function chordXs(chords, lyric) {
    const sw = textWidth(' ', FS); let minX = 0;
    return chords.map(c => {
      let x = c.col <= lyric.length ? textWidth(lyric.slice(0, c.col), FS) : textWidth(lyric, FS) + (c.col - lyric.length) * sw;
      x = Math.max(x, minX); minX = x + textWidth(c.sym, FS, true) + 4;
      return { x, sym: c.sym, chord: c.chord };
    });
  }
  // cada sección se convierte en bloques con altura y una función de dibujo
  function blocks(s) {
    const out = [];
    for (const l of s.lines) {
      if (l.kind === 'gap') { out.push({ h: 7, draw() {} }); continue; }
      if (l.kind === 'chords') {
        let row = [], w = 0; const rows = [];
        l.chords.forEach(c => { const cw = textWidth(c.sym, FS, true) + 10; if (w + cw > innerW && row.length) { rows.push(row); row = []; w = 0; } row.push(c); w += cw; });
        if (row.length) rows.push(row);
        rows.forEach(r => out.push({ h: 13, draw(x, y) { let xx = x; r.forEach(c => { xx += doc.text(xx, y + 9.5, c.sym, { size: FS, bold: c.chord, color: c.chord ? C.ink : C.gray }) + 10; }); } }));
        continue;
      }
      if (l.kind === 'pair') {
        wrapLyric(l.lyric, l.chords).forEach(p => {
          if (p.chords && p.chords.length) out.push({ h: 23, draw(x, y) { chordXs(p.chords, p.lyric).forEach(c => doc.text(x + c.x, y + 9, c.sym, { size: FS, bold: c.chord, color: c.chord ? C.ink : C.gray })); doc.text(x, y + 19.5, p.lyric, { size: FS, color: C.lyric }); } });
          else out.push({ h: 13, draw(x, y) { doc.text(x, y + 9.5, p.lyric, { size: FS, color: C.lyric }); } });
        });
        continue;
      }
      wrapLyric(l.text, null).forEach(p => out.push({ h: band || s.plain ? 13 : 14, draw(x, y) { doc.text(x, y + 9.5, p.lyric, { size: band ? FS : FS + .6, color: C.lyric }); } }));
    }
    return out;
  }
  const headH = s => (s.notes.length ? Math.max(16, 9 + s.notes.length * 9.5 + 3) : 15);
  // ---- diseño en páginas y columnas ----
  const pages = [];
  let col = 0, y = 0, page = null;
  const top0 = band ? 128 : 112, topN = 86;
  const newPage = () => { page = doc.page(); pages.push(page); col = 0; y = pages.length === 1 ? top0 : topN; };
  const colTop = () => (pages.length === 1 ? top0 : topN);
  const nextCol = () => { if (col === 0) { col = 1; y = colTop(); } else newPage(); };
  const colX = () => ML + col * (COLW + GAP);
  newPage();
  function drawLabel(s, x, yTop) {
    const T = SECTION_TYPES[s.type] || SECTION_TYPES.other;
    let lx = x + 12;
    const name = (s.label + (s.num ? ' ' + s.num : '')).toUpperCase();
    const wName = textWidth(name, 9.6, true, .9), badge = !s.plain && s.label;
    const rep = s.repeat > 1 ? '×' + s.repeat : '';
    const wTotal = (badge ? 18 : 0) + wName + (rep ? textWidth(rep, 7.5, true) + 6 : 0) + 8;
    doc.rect(lx - 4, yTop - 6, wTotal, 12, { stroke: null, fill: '#FFFFFF' });
    if (badge) { doc.circle(lx + 7, yTop, 7, { stroke: T.color, width: 1, fill: '#FFFFFF' }); doc.text(lx + 7, yTop + 2, abbrOf(s), { size: abbrOf(s).length > 1 ? 5.4 : 6.2, bold: true, color: '#222222', align: 'center' }); lx += 18; }
    lx += doc.text(lx, yTop + 3.4, name, { size: 9.6, bold: true, color: C.ink, spacing: .9 });
    if (rep) doc.text(lx + 6, yTop + 3.2, rep, { size: 7.5, bold: true, color: T.color });
  }
  for (const s of sections) {
    const bl = blocks(s);
    if (!bl.length && !s.label) continue;
    let first = true, i = 0;
    while (i < bl.length || first) {
      const hh = first ? headH(s) : 8;
      // ¿cuánto cabe en esta columna?
      let room = BOTTOM - y - hh - 10, n = 0, used = 0;
      while (i + n < bl.length && used + bl[i + n].h <= room) { used += bl[i + n].h; n++; }
      const rest = bl.length - i - n;
      if (n === 0 && bl.length) { nextCol(); continue; }
      if (first && rest > 0 && n < 2 && bl.length > 2) { nextCol(); continue; } // no dejar una sección con 1 línea al pie
      const last = rest === 0;
      const x = colX(), top = y, height = last ? hh + used + 10 : BOTTOM - y;
      doc.card(x, top, COLW, height, 8, last ? (first ? null : 'top') : (first ? 'bottom' : 'top-bottom'), { stroke: C.border, width: .7 });
      if (first && s.label) drawLabel(s, x, top);
      if (first) s.notes.forEach((t, k) => doc.text(x + COLW - PADX, top + 13 + k * 9.5, t, { size: 7.4, color: C.gray, align: 'right' }));
      let yy = top + hh;
      for (let k = 0; k < n; k++) { bl[i + k].draw(x + PADX, yy); yy += bl[i + k].h; }
      i += n; first = false;
      if (last) { y = top + height + 13; break; }
      nextCol();
    }
  }
  // ---- encabezados y pie (cuando ya se sabe el total de páginas) ----
  const total = doc.pages.length, R = PW - MR;
  doc.pages.forEach((p, idx) => {
    doc.cur = p;
    const pg = (lab, val, yy) => { const wv = textWidth(val, 6.8); doc.text(R - wv, yy, val, { size: 6.8, color: '#9A9A9A' }); doc.text(R - wv - 2, yy, lab, { size: 6.8, bold: true, color: '#7A7A7A', align: 'right' }); };
    if (idx === 0) {
      doc.text(ML, 64, note.title || 'Sin título', { size: 17, bold: true, color: C.ink });
      if (note.artist) doc.text(ML, 78, note.artist, { size: 7.6, color: C.gray });
      pg('Página:', `${idx + 1}/${total}`, 66);
      const items = (band ? [['Tono:', note.key], ['Tempo:', note.bpm], ['Compás:', note.time], ['Capo:', note.capo]] : [['Tono:', note.key]]).filter(([, v]) => String(v || '').trim());
      let xr = R;
      for (let k = items.length - 1; k >= 0; k--) { const [lab, v] = items[k]; xr -= doc.text(xr, 79, String(v).trim(), { size: 6.8, color: '#9A9A9A', align: 'right' }); xr -= 2; xr -= doc.text(xr, 79, lab, { size: 6.8, bold: true, color: '#7A7A7A', align: 'right' }); xr -= 12; }
      if (band) {
        let rx = ML + 8;
        roadmap(sections.filter(s => !s.plain)).forEach(r => {
          if (rx > R - 10) return;
          const T = SECTION_TYPES[r.type] || SECTION_TYPES.other;
          doc.circle(rx, 103, 7, { stroke: T.color, width: 1, fill: '#FFFFFF' });
          doc.text(rx, 105, r.abbr, { size: r.abbr.length > 1 ? 5.4 : 6.2, bold: true, color: '#222222', align: 'center' });
          if (r.count > 1) doc.text(rx + 5.5, 97.5, String(r.count), { size: 5.2, bold: true, color: '#333333' });
          rx += 24;
        });
      }
    } else {
      doc.text(ML, 60, note.title || 'Sin título', { size: 9, bold: true, color: C.ink });
      pg('Página:', `${idx + 1}/${total}`, 60);
    }
    if (idx === total - 1) doc.text(ML, PH - 30, band ? 'Hecho con Tónica · versión para la banda' : 'Hecho con Tónica · versión para voces', { size: 6.5, color: '#A0A0A0' });
  });
  return doc.build(note.title);
}
