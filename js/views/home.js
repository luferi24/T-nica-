// Inicio y apartados personalizados.
import { h, ic, section, row, sheet, promptDialog, confirmDialog, actionSheet, emptyState, ring, toast } from '../ui.js';
import { scaffold, openAssistant } from '../app.js';
import { settings, progress, bus, collections, songsDB } from '../store.js';
import { cover, heroCover } from '../covers.js';
import { INSTRUMENTS, INSTRUMENT_ORDER, LEVELS, lessonIds, THEORY, EAR } from '../content/lessons.js';
import { STYLES, GROOVES } from '../content/styles.js';
import { fmt, createCtx, progressionPlayer } from './widgets.js';
import { unlock } from '../audio.js';

const SUGGESTIONS = ['Afinar guitarra', 'Metrónomo a 80', 'Pentatónica de La menor', 'Separar la voz', 'Progresión de bachata', 'Afinar bajo de 5 cuerdas', 'Medir frecuencias', 'Acorde de Fa sostenido menor'];

const TOOLS = [
  { word: 'Afinador', sub: 'Guitarra · Bajo · Uke', icon: 'tune', g: 'linear-gradient(135deg,#34C759,#0F9D58)', route: 'afinar', params: { modo: 'afinador' } },
  { word: 'Metró­nomo', sub: 'Tempo y compás', icon: 'metronome', g: 'linear-gradient(135deg,#FF9500,#FF3B30)', route: 'estudio', params: { seg: 'metronomo' } },
  { word: 'RTA', sub: 'Frecuencias', icon: 'rta', g: 'linear-gradient(135deg,#AF52DE,#32ADE6)', route: 'afinar', params: { modo: 'rta' } },
  { word: 'Pad', sub: 'Colchón y muestras', icon: 'pad', g: 'linear-gradient(135deg,#FF2D55,#5856D6)', route: 'estudio', params: { seg: 'pad' } },
  { word: 'Separar', sub: 'Voz e instrumentos', icon: 'layers', g: 'linear-gradient(135deg,#3CD6E2,#0B7285)', route: 'canciones', params: { accion: 'subir' } },
  { word: 'Acordes', sub: 'Crear y buscar', icon: 'chords', g: 'linear-gradient(135deg,#FA2D48,#AF52DE)', route: 'estudio', params: { seg: 'acordes' } },
  { word: 'Letras', sub: 'Transcribir y traducir', icon: 'lyrics', g: 'linear-gradient(135deg,#5856D6,#007AFF)', route: 'canciones', params: { accion: 'enlace' } },
  { word: 'Grooves', sub: 'Ritmos de batería', icon: 'drums', g: 'linear-gradient(135deg,#FF9500,#FFCC00)', route: 'aprender/drums/grooves', params: {} },
  { word: 'Voz', sub: 'Rango y afinación', icon: 'voice', g: 'linear-gradient(135deg,#EC4899,#A855F7)', route: 'aprender/voice/rango', params: {} },
  { word: 'Zona libre', sub: 'Tus letras y acordes', icon: 'notebook', g: 'linear-gradient(135deg,#FF9500,#FF2D55)', route: 'canciones/libre', params: {} },
  { word: 'Reconocer', sub: '¿Qué canción suena?', icon: 'waveform2', g: 'linear-gradient(135deg,#0EA5E9,#6366F1)', action: () => import('./listen.js').then(m => m.openRecognizer()) },
  { word: 'Círculo', sub: 'De quintas', icon: 'target', g: 'linear-gradient(135deg,#10B981,#14B8A6)', route: 'aprender/teoria/circulo', params: {} },
];

export function homePage(params, nav) {
  const sc = scaffold({ title: 'Inicio', avatar: true });
  const ctx = createCtx();
  async function render() {
    const main = INSTRUMENTS[settings.get('mainInst')] || INSTRUMENTS.guitar;
    const next = (() => { for (const lv of LEVELS) for (const l of main.lessons[lv.id]) if (!progress.isDone(l.id)) return l; return null; })();
    const ids = lessonIds(main.id), done = progress.doneCount(ids);
    const recents = progress.recent().filter(r => r.route !== 'inicio').slice(0, 10);
    const cols = collections.list();
    const songs = await songsDB.all().catch(() => []);
    const assistantOn = settings.get('assistant');

    const parts = [];
    if (assistantOn) {
      parts.push(h('button.assist-bar.glass', { type: 'button', onclick: () => openAssistant() }, ic('sparkles', 'sp'), h('span.ph', 'Pídeme algo: «afinar bajo de 5 cuerdas»'), h('span.mic', ic('mic'))));
      parts.push(h('div.chips', { style: 'margin-top:12px' }, SUGGESTIONS.map(s => h('button.chip.glass', { type: 'button', onclick: () => openAssistant(s, true) }, s))));
    }
    // Práctica de hoy
    const streak = progress.streak();
    parts.push(section('Tu práctica de hoy', h('div.pad', h('button.card', { type: 'button', style: 'width:100%;text-align:left;display:flex;gap:14px;align-items:center', onclick: () => next ? nav.go(`aprender/${main.id}/leccion/${next.id}`) : nav.go('aprender/' + main.id) },
      h('div', { style: 'width:76px;flex:none' }, cover({ kind: main.kind, title: main.name, variant: 'type', badge: false })),
      h('div.grow', h('div.kicker', main.name + (next ? ' · siguiente lección' : ' · ¡todo completado!')), h('div.semibold', { style: 'font-size:1.08em;margin-top:2px' }, next ? fmt(next.title) : 'Repasa o prueba otro instrumento'),
        h('div.flex.mt-8', { style: 'gap:12px' }, h('span.pill-badge.orange', ic('flame'), streak + (streak === 1 ? ' día' : ' días')), h('span.pill-badge', ic('clock'), progress.minutesToday() + ' min hoy'), h('span.pill-badge', ic('checkCircle'), done + '/' + ids.length))),
      ring(done / ids.length * 100)))));
    // Herramientas
    parts.push(section('Herramientas', h('div.tool-grid', TOOLS.map(t => h('button.tool', { type: 'button', style: `--tg:${t.g};--tc:${t.g.match(/#\w{6}/)[0]}`, onclick: () => { unlock(); t.action ? t.action() : nav.go(t.route, t.params); } },
      h('span.tool-ic', ic(t.icon)), h('span.tool-word', t.word), h('span.tool-sub', t.sub))))));
    // Continuar
    if (recents.length) parts.push(section('Continuar', h('div.carousel.s', recents.map(r => h('button.tile', { type: 'button', onclick: () => nav.go(r.route, r.params || {}) },
      cover({ kind: r.kind || 'song', title: r.title, seed: r.route, variant: 'type' }), h('div.tile-t', r.title), h('div.tile-s', r.subtitle || ''))))));
    // Instrumentos
    parts.push(section('Aprende un instrumento', h('div.carousel.m', INSTRUMENT_ORDER.map(id => {
      const I = INSTRUMENTS[id];
      return h('button.tile', { type: 'button', onclick: () => nav.go('aprender/' + id) }, cover({ kind: I.kind, title: I.name, variant: 'type' }), h('div.tile-t', I.name), h('div.tile-s', I.tagline));
    })), { chevron: true, onClick: () => nav.go('aprender') }));
    // Mis canciones
    if (songs.length) parts.push(section('Tus canciones', h('div.carousel.s', songs.slice(0, 10).map(s => h('button.tile', { type: 'button', onclick: () => nav.go('canciones', { abrir: s.id }) },
      songCover(s), h('div.tile-t', s.title || 'Canción'), h('div.tile-s', s.artist || (s.analysis && s.analysis.keyName ? 'Tono ' + s.analysis.keyName : ''))))), { chevron: true, onClick: () => nav.go('canciones') }));
    // Apartados
    parts.push(section('Mis apartados', h('div.carousel.s',
      ...cols.map(c => h('button.tile', { type: 'button', onclick: () => nav.push('inicio/apartado/' + c.id) }, cover({ kind: 'studio', seed: c.id, title: c.name, variant: 'type', glyph: 'folder' }), h('div.tile-t', c.name), h('div.tile-s', c.items.length + ' elementos'))),
      h('button.tile', { type: 'button', onclick: newCollection }, h('div.cover', { style: 'background:var(--fill);display:grid;place-items:center;color:var(--accent)' }, h('div', { style: 'width:36%' }, ic('folderPlus'))), h('div.tile-t', 'Nuevo apartado'), h('div.tile-s', 'Agrupa lo que quieras'))),
    { sub: cols.length ? null : 'Crea apartados con tus lecciones, canciones y proyectos favoritos.' }));
    // Estilos
    for (const S of STYLES) parts.push(section(S.name, h('div.carousel.m', S.progressions.map(p => h('button.tile', { type: 'button', onclick: () => previewProgression(p, S) },
      cover({ kind: S.kind, title: p.name, seed: p.id, variant: 'type' }), h('div.tile-t', p.name), h('div.tile-s', GROOVES[p.groove].name + ' · ' + p.bpm + ' BPM')))), { chevron: true, onClick: () => nav.go('aprender/estilo/' + S.id) }));
    // Teoría y oído
    parts.push(section('Teoría y oído', h('div.carousel.s', [...THEORY.map(t => ({ ...t, r: 'aprender/teoria/' + t.id, k: 'theory' })), ...EAR.map(t => ({ ...t, r: 'aprender/oido/' + t.id, k: 'ear' }))].map(t =>
      h('button.tile', { type: 'button', onclick: () => nav.go(t.r) }, cover({ kind: t.k, glyph: t.icon, title: t.title, variant: 'type', seed: t.id }), h('div.tile-t', t.title), h('div.tile-s', t.desc))))));
    sc.body.replaceChildren(...parts);
  }
  function previewProgression(p, S) {
    const pctx = createCtx();
    sheet({ title: p.name, size: 'medium', onClose: () => pctx.cleanup(), content: h('div.pad', { style: 'padding-bottom:8px' }, h('p.small.muted', { style: 'margin-bottom:12px' }, S.name), progressionPlayer(p, pctx)) });
  }
  render();
  const offs = ['settings', 'progress', 'recent', 'collections', 'songs', 'notation'].map(ev => bus.on(ev, () => render()));
  return { ...sc, title: 'Inicio', destroy() { offs.forEach(o => o()); ctx.cleanup(); } };
}

export function songCover(s) {
  if (s.thumb) { const c = h('div.cover', { style: `background:#222 url("${s.thumb}") center/cover` }); return c; }
  return cover({ kind: 'song', seed: s.id, title: s.title || '', variant: 'type', glyph: s.source && s.source.type === 'link' ? 'link' : 'note' });
}

async function newCollection() {
  const name = await promptDialog('Nuevo apartado', '', 'Ej. Repertorio del domingo', 'Agrupa lecciones, canciones, proyectos y herramientas.');
  if (name && name.trim()) { const c = collections.create(name.trim()); toast(`Apartado «${c.name}» creado`, { icon: 'folder' }); window.tonicaNav.push('inicio/apartado/' + c.id); }
}
export { newCollection };

export function collectionPage({ id }, nav) {
  const sc = scaffold({ title: 'Apartado' });
  const more = h('button.nav-btn', { type: 'button', 'aria-label': 'Opciones', onclick: () => {
    const c = collections.get(id); if (!c) return;
    actionSheet({ title: c.name, actions: [
      { label: 'Cambiar nombre', icon: 'pencil', onClick: async () => { const n = await promptDialog('Cambiar nombre', c.name); if (n) { collections.rename(id, n.trim()); render(); } } },
      { label: 'Eliminar apartado', icon: 'trash', destructive: true, onClick: async () => { if (await confirmDialog('¿Eliminar el apartado?', 'Los elementos no se borran, solo el apartado.', 'Eliminar', true)) { collections.remove(id); nav.back(); } } },
    ] });
  } }, ic('more'));
  sc.navbar.appendChild(more);
  function render() {
    const c = collections.get(id);
    if (!c) { sc.body.replaceChildren(emptyState({ icon: 'folder', title: 'Apartado no encontrado' })); return; }
    sc.setTitle(c.name);
    if (!c.items.length) { sc.body.replaceChildren(emptyState({ icon: 'folderPlus', title: 'Apartado vacío', text: 'Abre una lección, canción, proyecto o herramienta y elige «…» › Agregar a un apartado. También puedes pedírselo al asistente.' })); return; }
    sc.body.replaceChildren(h('div.list', c.items.map(it => row({
      icon: { guitar: 'guitar', bass: 'bass', keys: 'keys', drums: 'drums', voice: 'voice', song: 'note', studio: 'studio', theory: 'book', ear: 'ear' }[it.kind] || 'note',
      title: it.title, subtitle: it.subtitle, onClick: () => nav.go(it.route, it.params || {}),
      trailing: h('button.icon-btn.sm', { type: 'button', 'aria-label': 'Quitar', onclick: e => { e.stopPropagation(); collections.removeItem(id, it.route); render(); } }, ic('xmark')),
    }))));
  }
  render();
  return { ...sc, title: collections.get(id) ? collections.get(id).name : 'Apartado', recent: collections.get(id) ? { title: collections.get(id).name, subtitle: 'Apartado', kind: 'studio' } : null };
}
