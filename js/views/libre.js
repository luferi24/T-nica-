// Zona libre: tus canciones con letra, acordes, tono y notas.
// Aquí Tónica no sugiere ni cambia nada: solo guarda lo que escribes (en tu teléfono).
import { h, ic, sheet, actionSheet, confirmDialog, toast, emptyState, saveFile, copyText, segmented, tip } from '../ui.js';
import { interpretPaste, parseChart, roadmap, abbrOf, SECTION_TYPES, chartPDF } from '../chart.js';
import { scaffold } from '../app.js';
import { bus, freeNotes } from '../store.js';

const ago = t => {
  const s = (Date.now() - t) / 1000;
  if (s < 60) return 'hace un momento';
  if (s < 3600) return 'hace ' + Math.round(s / 60) + ' min';
  if (s < 86400) return 'hace ' + Math.round(s / 3600) + ' h';
  return new Date(t).toLocaleDateString('es', { day: 'numeric', month: 'short', year: 'numeric' });
};
const SMART_KEY = 'tonica.libre.smart';
const smartOn = () => { try { return localStorage.getItem(SMART_KEY) !== '0'; } catch (e) { return true; } };
const META_FIELDS = ['title', 'artist', 'key', 'bpm', 'time', 'capo'];
const firstLine = txt => (String(txt || '').split('\n').map(l => l.trim()).find(Boolean) || '');
const asText = n => [n.title || 'Sin título', n.artist, [n.key && 'Tono: ' + n.key, n.bpm && 'Tempo: ' + n.bpm, n.time && 'Compás: ' + n.time, n.capo && 'Capo: ' + n.capo].filter(Boolean).join(' · '), n.chords && '\nACORDES\n' + n.chords, n.lyrics && '\nLETRA\n' + n.lyrics, n.notes && '\nNOTAS\n' + n.notes].filter(Boolean).join('\n');

/* ---------- Lista ---------- */
export function freeListPage(params, nav) {
  const sc = scaffold({ title: 'Zona libre', sub: 'Tus letras, acordes y tonos' });
  let q = '';
  const listEl = h('div');
  const search = h('div.search-field', ic('search'), h('input', { type: 'search', placeholder: 'Buscar en tu zona libre', oninput: e => { q = e.target.value.toLowerCase(); render(); } }));
  const newNote = () => { const n = freeNotes.create(); nav.push('canciones/libre/' + n.id); };
  sc.body.append(h('div.btn-row', h('button.btn.filled', { type: 'button', onclick: newNote }, ic('plus'), 'Nueva canción')), h('div.pad.mt-12', search), listEl);
  function render() {
    const all = freeNotes.list().filter(n => !freeNotes.isEmpty(n));
    const list = all.filter(n => !q || [n.title, n.artist, n.key, n.chords, n.lyrics, n.notes].join(' ').toLowerCase().includes(q));
    if (!all.length) {
      listEl.replaceChildren(emptyState({ icon: 'notebook', title: 'Tu zona libre está vacía', text: 'Escribe aquí las canciones que quieres tocar: letra, acordes, tono y tus notas. Tónica no sugiere ni cambia nada; solo guarda lo que tú escribes, en tu teléfono.' }));
      return;
    }
    if (!list.length) { listEl.replaceChildren(h('p.small.muted.center', { style: 'padding:24px' }, 'Nada coincide con «' + q + '».')); return; }
    listEl.replaceChildren(h('div.list.mt-12', list.map(n => {
      const meta = [n.key, n.bpm ? n.bpm + (/^\d+$/.test(String(n.bpm).trim()) ? ' BPM' : '') : null, n.capo ? 'Capo ' + n.capo : null].filter(Boolean).join(' · ');
      return h('button.row.libre-row', { type: 'button', onclick: () => nav.push('canciones/libre/' + n.id) },
        h('span.libre-key', n.key ? n.key.split(/\s+/)[0].slice(0, 4) : ic('notebook')),
        h('div.row-main', h('div.row-t', n.title || 'Sin título'), h('div.row-s', [n.artist, meta, firstLine(n.lyrics) || firstLine(n.chords)].filter(Boolean).join(' · ') || ago(n.updated))),
        ic('chevR'));
    })));
  }
  const off = bus.on('freeNotes', render);
  render();
  return { ...sc, title: 'Zona libre', recent: { title: 'Zona libre', subtitle: 'Tus canciones', kind: 'song' }, onShow: render, destroy: off };
}

/* ---------- Editor ---------- */
export function freeEditPage({ id }, nav) {
  const n = freeNotes.get(id);
  const sc = scaffold({ title: n && n.title ? n.title : 'Nueva canción', large: false });
  if (!n) { sc.body.replaceChildren(emptyState({ icon: 'notebook', title: 'No se encontró', text: 'Puede que la hayas borrado.' })); return { ...sc, title: 'Zona libre' }; }
  const readBtn = h('button.nav-btn', { type: 'button', 'aria-label': 'Modo lectura', onclick: () => readMode(freeNotes.get(id)) }, ic('book'));
  const pdfBtn = h('button.nav-btn', { type: 'button', 'aria-label': 'Compartir en PDF', onclick: () => pdfSheet(freeNotes.get(id)) }, ic('share'));
  const moreBtn = h('button.nav-btn', { type: 'button', 'aria-label': 'Opciones', onclick: menu }, ic('more'));
  sc.navbar.append(readBtn, pdfBtn, moreBtn);
  const saved = h('div.libre-saved', 'Se guarda solo en tu teléfono');
  let t = 0;
  // cada cambio se guarda solo (todos los campos juntos, sin perder ninguno)
  const save = () => { clearTimeout(t); t = setTimeout(() => { freeNotes.update(id, {}); saved.textContent = 'Guardado · ' + ago(Date.now()); }, 350); };
  const put = (k, v) => { n[k] = v; if (k === 'title') sc.setTitle(v || 'Nueva canción'); save(); };
  const grow = el => { el.style.height = 'auto'; el.style.height = Math.max(el._min || 90, el.scrollHeight + 2) + 'px'; };
  const fields = {};
  const input = (k, ph, cls = '', extra = {}) => (fields[k] = h('input.field' + cls, { value: n[k] || '', placeholder: ph, oninput: e => put(k, e.target.value), autocapitalize: 'sentences', ...extra }));
  // en letra y acordes las líneas no se parten, para que los acordes queden justo sobre la sílaba
  const area = (k, ph, min = 120, mono = false) => { const el = h('textarea.field.libre-area' + (mono ? '.mono' : ''), { placeholder: ph, spellcheck: 'false', autocapitalize: 'sentences', wrap: mono ? 'off' : 'soft', oninput: e => { grow(e.target); put(k, e.target.value); } }); el.value = n[k] || ''; el._min = min; requestAnimationFrame(() => grow(el)); fields[k] = el; return el; };
  const label = txt => h('div.libre-label', txt);
  const setField = (k, v) => { n[k] = v; const el = fields[k]; if (el) { el.value = v; if (el.tagName === 'TEXTAREA') grow(el); } if (k === 'title') sc.setTitle(v || 'Nueva canción'); };
  // aplicar lo interpretado: rellena solo los datos que estén vacíos y permite deshacer
  function applyInterpreted(r, target, { replace = false, at = null } = {}) {
    const before = {}; ['chords', 'lyrics', ...META_FIELDS].forEach(k => { before[k] = n[k] || ''; });
    const el = fields[target], cur = n[target] || '';
    let val;
    if (replace || !cur.trim()) val = r.text;
    else if (at) val = cur.slice(0, at[0]) + r.text + cur.slice(at[1]);
    else val = cur.replace(/\s+$/, '') + '\n\n' + r.text;
    setField(target, val);
    const filled = [];
    for (const k of META_FIELDS) if (r.meta[k] && !String(n[k] || '').trim()) { setField(k, String(r.meta[k]).trim()); filled.push(k); }
    save();
    const parts = [r.stats.sections ? r.stats.sections + (r.stats.sections === 1 ? ' sección' : ' secciones') : null, r.stats.chordLines ? r.stats.chordLines + ' líneas de acordes' : null, filled.includes('key') ? 'tono ' + n.key : null].filter(Boolean);
    toast('Interpretado' + (parts.length ? ': ' + parts.join(' · ') : '') + ' — toca para deshacer', { icon: 'wand', ms: 7000, onClick: () => { Object.entries(before).forEach(([k, v]) => setField(k, v)); save(); toast('Se deshizo', { icon: 'undo' }); } });
    el && el.blur();
  }
  const onPaste = target => e => {
    if (!smartOn()) return;
    const txt = (e.clipboardData || window.clipboardData).getData('text/plain');
    if (!txt || txt.split('\n').length < 2) return;
    const r = interpretPaste(txt);
    if (!r.looksLikeSong) return; // texto normal: se pega tal cual
    e.preventDefault();
    const el = e.target;
    applyInterpreted(r, target, { at: [el.selectionStart || 0, el.selectionEnd || 0] });
  };
  // botones para insertar secciones donde está el cursor
  const SECS = [['Intro', 'Intro'], ['Verso', 'Verso'], ['Pre coro', 'Pre coro'], ['Coro', 'Coro'], ['Puente', 'Puente'], ['Instrumental', 'Instrumental'], ['Outro', 'Outro']];
  function insertSection(name) {
    const el = fields.lyrics; let tag = name;
    if (name === 'Verso') { const nums = [...(el.value.matchAll(/^\[Verso\s*(\d+)/gmi))].map(m => +m[1]); tag = 'Verso ' + ((nums.length ? Math.max(...nums) : 0) + 1); }
    const ins = (el.selectionStart > 0 && el.value[el.selectionStart - 1] !== '\n' ? '\n' : '') + (el.selectionStart > 0 ? '\n' : '') + '[' + tag + ']\n';
    insertAt(el, ins);
  }
  function insertAt(el, ins) {
    const a0 = el.selectionStart ?? el.value.length, a1 = el.selectionEnd ?? a0;
    el.value = el.value.slice(0, a0) + ins + el.value.slice(a1);
    el.selectionStart = el.selectionEnd = a0 + ins.length; el.focus(); grow(el); put('lyrics', el.value);
  }
  const secBar = h('div.libre-secbar', SECS.map(([lab, name]) => h('button.chip.sm', { type: 'button', onpointerdown: e => e.preventDefault(), onclick: () => insertSection(name) }, ic('plus'), lab)),
    h('button.chip.sm', { type: 'button', onpointerdown: e => e.preventDefault(), onclick: () => insertAt(fields.lyrics, '(') }, '( Indicación )'));
  const smartSw = h('label.switch', h('input', { type: 'checkbox', checked: smartOn(), onchange: e => { try { localStorage.setItem(SMART_KEY, e.target.checked ? '1' : '0'); } catch (x) { /* nada */ } toast(e.target.checked ? 'Se interpretará lo que pegues' : 'Lo que pegues quedará tal cual', { icon: 'wand' }); } }), h('span.sw-track'), h('span.sw-knob'));
  const lyr = area('lyrics', 'Escribe o pega la letra con sus acordes.\n\n[Coro]\n(Toda la banda)\n     D\nYo danzo en el río', 220, true);
  const chd = area('chords', 'Progresiones o acordes generales.\nEj.  Intro: G  D  Em  C', 90, true);
  lyr.addEventListener('paste', onPaste('lyrics')); chd.addEventListener('paste', onPaste('chords'));
  sc.body.append(h('div.libre-edit',
    input('title', 'Título de la canción', '.libre-title'),
    input('artist', 'Artista o autor (opcional)'),
    h('div.libre-meta',
      h('label', label('Tono'), input('key', 'Ej. D')),
      h('label', label('Tempo'), input('bpm', 'BPM', '', { inputmode: 'numeric' })),
      h('label', label('Compás'), input('time', '4/4')),
      h('label', label('Capo'), input('capo', '—', '', { inputmode: 'numeric' }))),
    h('div.libre-smart', h('div', h('div.semibold', 'Interpretar lo que pegues'), h('div.small.muted', 'Al pegar letras o acordes de una página, Tónica ordena secciones, acordes y tono. Puede no ser perfecto: revisa y toca el aviso para deshacer.')), smartSw),
    h('div.flex.between', label('Letra y acordes'), h('button.btn.plain.sm', { type: 'button', onclick: () => pasteSheet() }, ic('wand'), 'Pegar desde una página')),
    secBar, lyr,
    h('div.small.muted', { style: 'line-height:1.4' }, 'Secciones entre corchetes: [Coro], [Verso 1], [Puente x2]. Indicaciones para la banda entre paréntesis debajo: (Toda la banda). Si escribes solo [Coro] otra vez, repite el último coro. Así salen en el PDF.'),
    label('Acordes generales'), chd,
    label('Notas'), area('notes', 'Recordatorios, estructura, dinámica…', 90),
    saved));
  if (!n.title && freeNotes.isEmpty(n)) setTimeout(() => { const el = sc.body.querySelector('.libre-title'); el && el.focus(); }, 350);
  // hoja para pegar con vista previa (funciona aunque el interruptor esté apagado)
  function pasteSheet() {
    const s = sheet({ title: 'Pegar desde una página', size: 'large' });
    const ta = h('textarea.field.libre-area.mono', { placeholder: 'Pega aquí la letra y los acordes que copiaste (LaCuerda, Ultimate Guitar, Cifra Club, ChordPro…)', wrap: 'off', style: 'min-height:160px', oninput: () => preview() });
    const prev = h('div.libre-prev');
    const useBtn = h('button.btn.filled.block', { type: 'button', disabled: true, onclick: () => { const r = interpretPaste(ta.value); s.close(); applyInterpreted(r, 'lyrics', { replace: !String(n.lyrics || '').trim() || replaceSw.querySelector('input').checked }); } }, ic('check'), 'Usar en la letra');
    const replaceSw = h('label.switch', h('input', { type: 'checkbox' }), h('span.sw-track'), h('span.sw-knob'));
    function preview() {
      const raw = ta.value; useBtn.disabled = !raw.trim();
      if (!raw.trim()) { prev.replaceChildren(); return; }
      const r = interpretPaste(raw);
      const chips = [['Título', r.meta.title], ['Artista', r.meta.artist], ['Tono', r.meta.key], ['Tempo', r.meta.bpm], ['Compás', r.meta.time], ['Capo', r.meta.capo]].filter(([, v]) => v);
      prev.replaceChildren(
        h('div.lr-chips', chips.map(([k, v]) => h('span.lr-chip', h('small', k), v))),
        h('div.small.muted', [r.stats.sections + ' secciones', r.stats.chordLines + ' líneas de acordes', r.stats.lyricLines + ' de letra', r.stats.removed ? r.stats.removed + ' líneas de la página quitadas' : null, r.stats.tabs ? r.stats.tabs + ' de tablatura omitidas' : null].filter(Boolean).join(' · ')),
        r.looksLikeSong ? null : h('div.small', { style: 'color:var(--orange)' }, 'No encontré acordes ni secciones; se pegará como texto.'),
        h('pre.lr-pre.libre-prev-pre', r.text || ''));
    }
    s.setContent(h('div.pad.stack', { style: 'padding-bottom:24px' },
      h('div.btn-row', { style: 'padding:0' }, h('button.btn.tinted', { type: 'button', onclick: async () => { try { ta.value = await navigator.clipboard.readText(); preview(); } catch (e) { toast('Mantén presionado el cuadro y elige «Pegar»', { icon: 'info' }); ta.focus(); } } }, ic('copy'), 'Pegar lo copiado')),
      ta,
      h('div.flex.between', h('span.small', 'Reemplazar la letra actual'), replaceSw),
      useBtn, prev));
  }
  function menu() {
    const cur = freeNotes.get(id);
    actionSheet({ title: cur.title || 'Sin título', actions: [
      { label: 'PDF para la banda', icon: 'share', onClick: () => sharePDF(cur, 'band') },
      { label: 'PDF para voces', icon: 'share', onClick: () => sharePDF(cur, 'voice') },
      { label: 'Pegar desde una página', icon: 'wand', onClick: () => pasteSheet() },
      { label: 'Modo lectura', icon: 'book', onClick: () => readMode(cur) },
      { label: 'Duplicar', icon: 'copy', onClick: () => { const d = freeNotes.create({ ...cur, title: (cur.title || 'Sin título') + ' (copia)' }); nav.push('canciones/libre/' + d.id); } },
      { label: 'Copiar como texto', icon: 'copy', onClick: () => copyText(asText(cur)) },
      { label: 'Guardar como archivo de texto', icon: 'share', onClick: () => saveFile(new Blob([asText(cur)], { type: 'text/plain' }), (cur.title || 'Cancion') + '.txt') },
      { label: 'Eliminar', icon: 'trash', destructive: true, onClick: async () => { if (await confirmDialog('¿Eliminar esta canción?', 'Se borra de tu zona libre. No se puede deshacer.', 'Eliminar', true)) { freeNotes.remove(id); nav.back(); } } },
    ] });
  }
  return {
    ...sc, title: n.title || 'Nueva canción',
    recent: n.title ? { title: n.title, subtitle: 'Zona libre', kind: 'song' } : null,
    destroy() { clearTimeout(t); const cur = freeNotes.get(id); if (cur) { freeNotes.update(id, {}); if (freeNotes.isEmpty(cur)) freeNotes.remove(id); } },
  };
}

/* ---------- PDF para compartir con la banda ---------- */
const PDF_SIZE = 'tonica.libre.pdfsize';
async function sharePDF(n, mode) {
  if (!n) return;
  freeNotes.update(n.id, {});
  const size = (() => { try { return localStorage.getItem(PDF_SIZE) || 'letter'; } catch (e) { return 'letter'; } })();
  try {
    const bytes = chartPDF(n, { mode, size });
    const name = `${(n.title || 'Cancion').replace(/[\\/:*?"<>|]+/g, '').trim()} - ${mode === 'band' ? 'Banda' : 'Voces'}.pdf`;
    await saveFile(new Blob([bytes], { type: 'application/pdf' }), name);
  } catch (e) { console.error(e); toast('No se pudo crear el PDF: ' + e.message, { icon: 'warn' }); }
}
function pdfSheet(n) {
  if (!n) return;
  let mode = 'band', size = (() => { try { return localStorage.getItem(PDF_SIZE) || 'letter'; } catch (e) { return 'letter'; } })();
  const s = sheet({ title: 'Compartir en PDF', size: 'medium' });
  const info = h('div.small.muted', { style: 'line-height:1.45' });
  const paint = () => { info.innerHTML = mode === 'band' ? '<b>Para la banda</b>: acordes sobre la letra, secciones con su mapa, indicaciones para los músicos, tono, tempo, compás, capo, acordes generales y notas.' : '<b>Para voces</b>: solo la letra por secciones y el tono. Sin acordes ni indicaciones de instrumentos.'; };
  paint();
  s.setContent(h('div.pad.stack', { style: 'padding-bottom:24px' },
    segmented([{ value: 'band', label: 'Banda (instrumentos)' }, { value: 'voice', label: 'Voces' }], mode, v => { mode = v; paint(); }, 'flush'),
    info,
    h('div', h('div.small.muted', { style: 'margin-bottom:6px' }, 'Tamaño de hoja'), segmented([{ value: 'letter', label: 'Carta' }, { value: 'a4', label: 'A4' }], size, v => { size = v; try { localStorage.setItem(PDF_SIZE, v); } catch (e) { /* nada */ } }, 'flush')),
    h('button.btn.filled.block', { type: 'button', onclick: () => { s.close(); sharePDF(freeNotes.get(n.id), mode); } }, ic('share'), 'Crear y compartir'),
    tip('Se abre el menú de compartir del iPhone: elige WhatsApp, Mensajes, Correo o Archivos.', { icon: 'info' })));
}

/* ---------- Modo lectura (para tocar) ---------- */
// secciones como en el PDF: insignia de color, nombre, indicaciones y acordes en negrita sobre la letra
const lineText = toks => { let out = ''; toks.forEach(t => { out = out.padEnd(t.col) + (out.length > t.col ? ' ' : '') + t.sym; }); return out; };
function sectionEl(s) {
  const T = SECTION_TYPES[s.type] || SECTION_TYPES.other;
  const pre = h('pre.lr-pre');
  s.lines.forEach(l => {
    if (l.kind === 'gap') pre.append('\n');
    else if (l.kind === 'chords') pre.append(h('b.lr-ch', lineText(l.chords)), '\n');
    else if (l.kind === 'pair') pre.append(h('b.lr-ch', lineText(l.chords)), '\n', l.lyric, '\n');
    else pre.append(l.text, '\n');
  });
  return h('div.lr-sec', { style: `--sc:${T.color}` },
    s.label ? h('div.lr-sech', h('span.lr-badge', abbrOf(s)), h('span.lr-secname', (s.label + (s.num ? ' ' + s.num : '')).toUpperCase()), s.repeat > 1 ? h('span.lr-rep', '×' + s.repeat) : null) : null,
    s.notes.length ? h('div.lr-notes2', s.notes.map(t => h('div', t))) : null, pre);
}
function roadmapEl(sections) {
  const r = roadmap(sections); if (r.length < 2) return null;
  return h('div.lr-map', r.map(x => h('span.lr-badge', { style: `--sc:${(SECTION_TYPES[x.type] || SECTION_TYPES.other).color}` }, x.abbr, x.count > 1 ? h('sup', x.count) : null)));
}
function readMode(n) {
  if (!n) return;
  let fs = +(localStorage.getItem('tonica.libre.fs') || 20), lock = null, speed = 0, raf = 0, last = 0;
  let wrapLines = localStorage.getItem('tonica.libre.wrap') === '1';
  const body = h('div.libre-read');
  const sections = parseChart(n.lyrics);
  const paint = () => {
    body.style.setProperty('--fs', fs + 'px'); body.classList.toggle('wrap', wrapLines);
    body.replaceChildren(
      h('h2.lr-title', n.title || 'Sin título'), n.artist ? h('div.lr-artist', n.artist) : null,
      h('div.lr-chips', [n.key && ['Tono', n.key], n.bpm && ['Tempo', n.bpm], n.time && ['Compás', n.time], n.capo && ['Capo', n.capo]].filter(Boolean).map(([k, v]) => h('span.lr-chip', h('small', k), v))),
      roadmapEl(sections),
      n.chords ? h('div.lr-block', h('div.lr-h', 'Acordes'), h('pre.lr-pre', n.chords)) : null,
      ...sections.map(sectionEl),
      n.notes ? h('div.lr-block', h('div.lr-h', 'Notas'), h('pre.lr-pre.lr-notes', n.notes)) : null);
  };
  const sizeOut = h('span.tnum', fs + '');
  const speedOut = h('span.tnum', '—');
  const step = d => { fs = Math.max(14, Math.min(44, fs + d)); try { localStorage.setItem('tonica.libre.fs', fs); } catch (e) { /* nada */ } sizeOut.textContent = fs; paint(); };
  const scroller = () => s.el.querySelector('.sheet-body') || body.parentElement;
  const tick = ts => { const el = scroller(); if (speed && el) { if (last) el.scrollTop += speed * (ts - last) / 1000 * 18; last = ts; raf = requestAnimationFrame(tick); } };
  const setSpeed = v => { speed = Math.max(0, Math.min(8, v)); speedOut.textContent = speed ? speed + '' : '—'; cancelAnimationFrame(raf); last = 0; if (speed) raf = requestAnimationFrame(tick); playBtn.replaceChildren(ic(speed ? 'pause' : 'play')); };
  const playBtn = h('button.icon-btn.sm.filled', { type: 'button', 'aria-label': 'Desplazar solo', onclick: () => setSpeed(speed ? 0 : 2) }, ic('play'));
  const lockBtn = h('button.chip.sm', { type: 'button', onclick: async () => {
    if (lock) { try { await lock.release(); } catch (e) { /* nada */ } lock = null; lockBtn.classList.remove('on'); return; }
    try { lock = await navigator.wakeLock.request('screen'); lockBtn.classList.add('on'); lock.addEventListener('release', () => { lock = null; lockBtn.classList.remove('on'); }); } catch (e) { toast('Tu navegador no permite mantener la pantalla encendida', { icon: 'warn' }); }
  } }, ic('sun'), 'Pantalla encendida');
  if (!('wakeLock' in navigator)) lockBtn.hidden = true;
  const wrapBtn = h('button.chip.sm' + (wrapLines ? '.on' : ''), { type: 'button', onclick: () => { wrapLines = !wrapLines; try { localStorage.setItem('tonica.libre.wrap', wrapLines ? '1' : '0'); } catch (e) { /* nada */ } wrapBtn.classList.toggle('on', wrapLines); paint(); } }, ic('lyrics'), 'Ajustar líneas');
  const bar = h('div.lr-bar',
    h('div.lr-grp', h('button.icon-btn.sm.filled', { type: 'button', 'aria-label': 'Letra más pequeña', onclick: () => step(-2) }, h('b', 'A−')), sizeOut, h('button.icon-btn.sm.filled', { type: 'button', 'aria-label': 'Letra más grande', onclick: () => step(2) }, h('b', 'A+'))),
    h('div.lr-grp', h('button.icon-btn.sm.filled', { type: 'button', 'aria-label': 'Más lento', onclick: () => setSpeed(speed - 1) }, ic('minus')), playBtn, speedOut, h('button.icon-btn.sm.filled', { type: 'button', 'aria-label': 'Más rápido', onclick: () => setSpeed(speed + 1) }, ic('plus'))),
    h('div.lr-grp', wrapBtn, lockBtn));
  const s = sheet({ title: n.title || 'Lectura', size: 'full', onClose: () => { cancelAnimationFrame(raf); if (lock) lock.release().catch(() => {}); } });
  s.setContent(h('div', bar, body));
  paint();
}
