// Zona libre: tus canciones con letra, acordes, tono y notas.
// Aquí Tónica no sugiere ni cambia nada: solo guarda lo que escribes (en tu teléfono).
import { h, ic, sheet, actionSheet, confirmDialog, toast, emptyState, saveFile, copyText } from '../ui.js';
import { scaffold } from '../app.js';
import { bus, freeNotes } from '../store.js';

const ago = t => {
  const s = (Date.now() - t) / 1000;
  if (s < 60) return 'hace un momento';
  if (s < 3600) return 'hace ' + Math.round(s / 60) + ' min';
  if (s < 86400) return 'hace ' + Math.round(s / 3600) + ' h';
  return new Date(t).toLocaleDateString('es', { day: 'numeric', month: 'short', year: 'numeric' });
};
const firstLine = txt => (String(txt || '').split('\n').map(l => l.trim()).find(Boolean) || '');
const asText = n => [n.title || 'Sin título', n.artist, [n.key && 'Tono: ' + n.key, n.bpm && 'Tempo: ' + n.bpm, n.capo && 'Capo: ' + n.capo].filter(Boolean).join(' · '), n.chords && '\nACORDES\n' + n.chords, n.lyrics && '\nLETRA\n' + n.lyrics, n.notes && '\nNOTAS\n' + n.notes].filter(Boolean).join('\n');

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
  const moreBtn = h('button.nav-btn', { type: 'button', 'aria-label': 'Opciones', onclick: menu }, ic('more'));
  sc.navbar.append(readBtn, moreBtn);
  const saved = h('div.libre-saved', 'Se guarda solo en tu teléfono');
  let t = 0;
  // cada cambio se guarda solo (todos los campos juntos, sin perder ninguno)
  const put = (k, v) => { n[k] = v; if (k === 'title') sc.setTitle(v || 'Nueva canción'); clearTimeout(t); t = setTimeout(() => { freeNotes.update(id, {}); saved.textContent = 'Guardado · ' + ago(Date.now()); }, 350); };
  const grow = el => { el.style.height = 'auto'; el.style.height = Math.max(el._min || 90, el.scrollHeight + 2) + 'px'; };
  const input = (k, ph, cls = '', extra = {}) => h('input.field' + cls, { value: n[k] || '', placeholder: ph, oninput: e => put(k, e.target.value), autocapitalize: 'sentences', ...extra });
  // en letra y acordes las líneas no se parten, para que los acordes queden justo sobre la sílaba
  const area = (k, ph, min = 120, mono = false) => { const el = h('textarea.field.libre-area' + (mono ? '.mono' : ''), { placeholder: ph, spellcheck: 'false', autocapitalize: 'sentences', wrap: mono ? 'off' : 'soft', oninput: e => { grow(e.target); put(k, e.target.value); } }); el.value = n[k] || ''; el._min = min; requestAnimationFrame(() => grow(el)); return el; };
  const label = txt => h('div.libre-label', txt);
  sc.body.append(h('div.libre-edit',
    input('title', 'Título de la canción', '.libre-title'),
    input('artist', 'Artista o autor (opcional)'),
    h('div.libre-meta',
      h('label', label('Tono'), input('key', 'Ej. Sol mayor')),
      h('label', label('Tempo'), input('bpm', 'BPM', '', { inputmode: 'numeric' })),
      h('label', label('Capo'), input('capo', '—', '', { inputmode: 'numeric' }))),
    label('Acordes'), area('chords', 'Escribe los acordes como quieras.\nEj.  Intro: G  D  Em  C', 90, true),
    label('Letra'), area('lyrics', 'Escribe la letra. Puedes poner los acordes encima de cada línea.', 220, true),
    label('Notas'), area('notes', 'Recordatorios, estructura, dinámica…', 90),
    saved));
  if (!n.title && freeNotes.isEmpty(n)) setTimeout(() => { const el = sc.body.querySelector('.libre-title'); el && el.focus(); }, 350);
  function menu() {
    const cur = freeNotes.get(id);
    actionSheet({ title: cur.title || 'Sin título', actions: [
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
    destroy() { clearTimeout(t); const cur = freeNotes.get(id); if (cur) { freeNotes.update(id, { title: n.title, artist: n.artist, key: n.key, bpm: n.bpm, capo: n.capo, chords: n.chords, lyrics: n.lyrics, notes: n.notes }); if (freeNotes.isEmpty(cur)) freeNotes.remove(id); } },
  };
}

/* ---------- Modo lectura (para tocar) ---------- */
function readMode(n) {
  if (!n) return;
  let fs = +(localStorage.getItem('tonica.libre.fs') || 20), lock = null, speed = 0, raf = 0, last = 0;
  let wrapLines = localStorage.getItem('tonica.libre.wrap') === '1';
  const body = h('div.libre-read');
  const paint = () => {
    body.style.setProperty('--fs', fs + 'px'); body.classList.toggle('wrap', wrapLines);
    body.replaceChildren(
      h('h2.lr-title', n.title || 'Sin título'), n.artist ? h('div.lr-artist', n.artist) : null,
      h('div.lr-chips', [n.key && ['Tono', n.key], n.bpm && ['Tempo', n.bpm], n.capo && ['Capo', n.capo]].filter(Boolean).map(([k, v]) => h('span.lr-chip', h('small', k), v))),
      n.chords ? h('div.lr-block', h('div.lr-h', 'Acordes'), h('pre.lr-pre', n.chords)) : null,
      n.lyrics ? h('div.lr-block', h('div.lr-h', 'Letra'), h('pre.lr-pre', n.lyrics)) : null,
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
