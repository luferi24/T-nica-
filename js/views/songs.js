// Canciones: biblioteca, importar (archivo o enlace), análisis, separación, letras, traducción y reproductor tipo Moises.
import { h, ic, sheet, actionSheet, alertDialog, confirmDialog, promptDialog, toast, row, segmented, chips, slider, emptyState, tip, fmtTime, saveFile, copyText, pickFile, clamp, $, uid, closeAllSheets } from '../ui.js';
import { scaffold } from '../app.js';
import { settings, bus, songsDB, blobs } from '../store.js';
import { player, STEM_INFO, songThumb, exportMix } from '../player.js';
import { engine, unlock, playChord, playNote } from '../audio.js';
import { parseChord, chordName, transposeChord, keyName, noteName, CHORD_TYPES, CHORD_BY_ID, diatonic, capoSuggestions, tempoName, chordMidis, midiName, keyFromChords, prefersFlats } from '../theory.js';
import { guitarVoicings, ukeVoicings, voicingMidis, FRETTED, UKE_TUNINGS } from '../instruments.js';
import { chordDiagram, keyboard } from '../viz.js';
import { parseLink, linkMetadata, searchLyrics, parseLRC, toLRC, translateLines, LANGS, detectLang, uploadForSeparation, jobStatus, downloadStem, deleteJob, readTags, blobToDataURL } from '../services.js';
import { ruler } from './ruler.js';
import { addToCollection } from './common.js';

const ACCEPT = 'audio/*,.mp3,.m4a,.aac,.wav,.flac,.ogg,.opus,.aif,.aiff,.caf';
bus.on('toast', m => toast(m, { icon: 'info', ms: 3500 }));

/* =================== Biblioteca =================== */
export function libraryPage(params, nav) {
  const sc = scaffold({ title: 'Canciones', avatar: true });
  let q = '';
  const listEl = h('div');
  const search = h('div.search-field', ic('search'), h('input', { type: 'search', placeholder: 'Buscar en tus canciones', oninput: e => { q = e.target.value.toLowerCase(); render(); } }));
  sc.body.append(
    h('div.btn-row', h('button.btn.filled', { type: 'button', onclick: importFlow }, ic('upload'), 'Subir audio'), h('button.btn.tinted', { type: 'button', onclick: () => linkSheet() }, ic('link'), 'Pegar enlace')),
    h('div.list.mt-12',
      row({ icon: 'waveform2', badge: true, iconColor: '#007AFF', title: 'Reconocer canción', subtitle: 'Escucha lo que suena: nombre, tono, tempo y acordes', onClick: () => { unlock(); import('./listen.js').then(m => m.openRecognizer()); } }),
      row({ icon: 'notebook', badge: true, iconColor: '#FF9500', title: 'Zona libre', subtitle: 'Tus letras, acordes y tonos, escritos por ti', onClick: () => nav.push('canciones/libre') })),
    h('div.pad.mt-12', search),
    listEl,
  );
  async function render() {
    const all = await songsDB.all().catch(() => []);
    const list = all.filter(s => !q || (s.title + ' ' + (s.artist || '')).toLowerCase().includes(q));
    if (!all.length) {
      listEl.replaceChildren(
        emptyState({ icon: 'songs', title: 'Tu biblioteca está vacía', text: 'Sube un archivo de audio para detectar acordes, tono y tempo, separar la voz de los instrumentos y descargar las pistas. O pega un enlace para traer la letra y traducirla.' }),
        h('div.pad.stack', tip('<b>Subir audio</b>: MP3, M4A, WAV o FLAC desde Archivos. Se analiza en tu teléfono.'), tip('<b>Pegar enlace</b>: YouTube, Spotify, SoundCloud o Apple Music. Tónica busca la letra sincronizada y puedes transcribir los acordes mientras ves el video.'), tip('<b>Separar pistas</b> usa tu servidor con IA (Ajustes › Servidor). Sin servidor tienes un modo aproximado.')));
      return;
    }
    listEl.replaceChildren(h('div.list.mt-12', list.map(s => songRow(s))));
  }
  function songRow(s) {
    const a = s.analysis;
    const meta = [a && a.keyName, a && a.bpm ? Math.round(a.bpm) + ' BPM' : null, s.stems && s.stems.status === 'done' ? 'Separada' : null, s.source && s.source.type === 'link' ? (s.source.provider === 'youtube' ? 'YouTube' : 'Enlace') : null, s.lyrics ? 'Letra' : null].filter(Boolean).join(' · ');
    const thumb = h('div', { style: 'width:52px;height:52px;flex:none' }, songThumb(s));
    thumb.firstChild.style.borderRadius = '8px';
    const r = h('button.row', { type: 'button', style: '--row-inset:66px', onclick: () => openPlayer(s.id) }, thumb,
      h('div.row-main', h('div.row-t', s.title || 'Canción'), h('div.row-s', (s.artist ? s.artist + ' · ' : '') + (meta || (s.analyzing ? 'Analizando…' : '')))),
      h('button.icon-btn.sm', { type: 'button', 'aria-label': 'Opciones', onclick: e => { e.stopPropagation(); songMenu(s); } }, ic('more')));
    return r;
  }
  render();
  const off = bus.on('songs', render);
  const handle = p => {
    if (!p) return;
    if (p.accion === 'subir') importSheet();
    if (p.accion === 'enlace') linkSheet();
    if (p.abrir) openPlayer(p.abrir);
  };
  setTimeout(() => handle(params), 50);
  return { ...sc, title: 'Canciones', update: handle, destroy() { off(); } };
}

function songMenu(s) {
  actionSheet({ title: s.title, actions: [
    { label: 'Abrir', icon: 'play', onClick: () => openPlayer(s.id) },
    { label: 'Cambiar título y artista', icon: 'pencil', onClick: () => editInfo(s) },
    { label: 'Agregar a un apartado', icon: 'folderPlus', onClick: () => addToCollection({ title: s.title, subtitle: s.artist || 'Canción', route: 'canciones', params: { abrir: s.id }, kind: 'song' }) },
    { label: 'Eliminar', icon: 'trash', destructive: true, onClick: async () => { if (await confirmDialog('¿Eliminar canción?', 'Se borran el audio, las pistas y la letra de este dispositivo.', 'Eliminar', true)) { if (player.song && player.song.id === s.id) player.unload(); await songsDB.del(s.id); toast('Canción eliminada'); } } },
  ] });
}
async function editInfo(s) {
  const t = await promptDialog('Título', s.title || '');
  if (t == null) return;
  const a = await promptDialog('Artista', s.artist || '');
  s.title = t.trim() || s.title; if (a != null) s.artist = a.trim();
  await songsDB.put(s);
}

/* =================== Importar =================== */
function importSheet() {
  const s = sheet({ title: 'Agregar canción', size: 'medium' });
  s.setContent(h('div.pad.stack', { style: 'padding-bottom:12px' },
    h('button.btn.filled.block', { type: 'button', style: 'height:56px', onclick: () => { s.close(); importFlow(); } }, ic('upload'), 'Subir archivo de audio'),
    h('button.btn.tinted.block', { type: 'button', style: 'height:56px', onclick: () => { s.close(); linkSheet(); } }, ic('link'), 'Pegar enlace (YouTube, Spotify…)'),
    h('p.small.muted.center', 'El audio se analiza y se guarda solo en tu dispositivo.')));
}
async function importFlow() {
  unlock();
  const file = await pickFile(ACCEPT);
  if (!file) return;
  try { const song = await importFile(file); openPlayer(song.id); }
  catch (e) { console.error(e); toast('No se pudo importar: ' + e.message, { icon: 'warn', ms: 5000 }); }
}
export async function importFile(file) {
  const tags = await readTags(file);
  const base = file.name.replace(/\.[^.]+$/, '').replace(/_/g, ' ');
  let title = tags.title || base, artist = tags.artist || '';
  if (!tags.title) { const m = base.match(/^(.+?)\s+[-–]\s+(.+)$/); if (m) { artist = m[1]; title = m[2]; } }
  const song = { id: uid('s'), title, artist, created: Date.now(), source: { type: 'file', name: file.name, mime: file.type, size: file.size }, analysis: null, stems: { status: 'none' }, settings: {}, analyzing: true };
  if (tags.picture) song.thumb = await blobToDataURL(tags.picture);
  await blobs.put(song.id + ':original', file);
  await songsDB.put(song);
  analyzeSong(song, file).catch(e => { console.error(e); toast('No se pudo analizar el audio: ' + e.message, { icon: 'warn', ms: 5000 }); });
  autoLyrics(song);
  return song;
}

/* =================== Análisis =================== */
const analysisProgress = new Map();
async function decodeForAnalysis(blob) {
  const ctx = engine.ctx;
  const buf = await new Promise((res, rej) => blob.arrayBuffer().then(ab => { const p = ctx.decodeAudioData(ab, res, rej); if (p && p.then) p.then(res, rej); }, rej));
  const peaks = new Float32Array(800);
  const ch0 = buf.getChannelData(0), ch1 = buf.numberOfChannels > 1 ? buf.getChannelData(1) : ch0;
  const per = Math.floor(ch0.length / peaks.length) || 1;
  for (let i = 0; i < peaks.length; i++) { let m = 0; const o = i * per; for (let k = 0; k < per; k += 8) { const v = Math.abs(ch0[o + k] || 0) + Math.abs(ch1[o + k] || 0); if (v > m) m = v; } peaks[i] = m / 2; }
  const len = Math.ceil(buf.duration * 22050);
  const OAC = window.OfflineAudioContext || window.webkitOfflineAudioContext;
  const off = new OAC(1, len, 22050);
  const src = off.createBufferSource(); src.buffer = buf; src.connect(off.destination); src.start();
  const rendered = await off.startRendering();
  return { samples: rendered.getChannelData(0), duration: buf.duration, peaks: Array.from(peaks, v => Math.round(v * 1000) / 1000) };
}
function runWorker(msg, transfer, onProgress) {
  return new Promise((resolve, reject) => {
    const w = new Worker('js/workers/analyze.js');
    w.onmessage = e => {
      const d = e.data;
      if (d.type === 'progress') onProgress && onProgress(d.p, d.stage);
      else { w.terminate(); d.type === 'error' ? reject(new Error(d.message)) : resolve(d); }
    };
    w.onerror = e => { w.terminate(); reject(new Error(e.message || 'Error en el análisis')); };
    w.postMessage(msg, transfer);
  });
}
export async function analyzeSong(song, blob) {
  const emitP = (p, stage) => { analysisProgress.set(song.id, { p, stage }); bus.emit('analysis', { id: song.id, p, stage }); };
  emitP(0, 'Decodificando audio');
  const { samples, duration, peaks } = await decodeForAnalysis(blob);
  emitP(.04, 'Analizando');
  const r = await runWorker({ type: 'analyze', samples, sr: 22050 }, [samples.buffer], emitP);
  const fresh = await songsDB.get(song.id) || song;
  fresh.duration = duration;
  fresh.analysis = { bpm: r.bpm, beats: r.beats.map(b => Math.round(b * 1000) / 1000), key: r.key, keyName: keyName(r.key.root, r.key.mode, { short: true }), chords: r.chords, tuning: r.tuning, peaks, downbeat: 0 };
  fresh.analyzing = false;
  await songsDB.put(fresh);
  analysisProgress.delete(song.id);
  bus.emit('analysis', { id: song.id, done: true });
  if (player.song && player.song.id === song.id) { player.state.song = fresh; bus.emit('songUpdated', fresh); }
  return fresh;
}
async function autoLyrics(song) {
  if (!song.title) return;
  try {
    const res = await searchLyrics({ title: song.title, artist: song.artist });
    const best = res.find(r => r.synced) || res[0];
    if (!best || !song.artist) return; // solo automático si hay artista (evita letras equivocadas)
    const fresh = await songsDB.get(song.id); if (!fresh || fresh.lyrics) return;
    fresh.lyrics = lyricsFrom(best); await songsDB.put(fresh);
    if (player.song && player.song.id === song.id) { player.state.song = fresh; bus.emit('songUpdated', fresh); }
  } catch (e) { /* sin conexión: no pasa nada */ }
}
function lyricsFrom(r) {
  const synced = r.synced ? parseLRC(r.synced).filter(l => l.text !== '' || true) : null;
  const plain = r.plain || (synced ? synced.map(l => l.text).join('\n') : '');
  return { source: 'lrclib', synced: synced && synced.length ? synced : null, plain, lang: detectLang(plain), ref: { title: r.title, artist: r.artist } };
}

/* =================== Enlaces =================== */
function linkSheet(prefill = '') {
  const s = sheet({ title: 'Pegar enlace', size: 'large' });
  const input = h('input.field', { type: 'url', placeholder: 'https://youtube.com/watch?v=…', value: prefill, autocapitalize: 'off', autocorrect: 'off' });
  const pasteBtn = h('button.btn.tinted', { type: 'button', onclick: async () => { try { input.value = await navigator.clipboard.readText(); go(); } catch (e) { input.focus(); toast('Mantén presionado el campo y elige «Pegar»'); } } }, ic('copy'), 'Pegar');
  const out = h('div.mt-16');
  const goBtn = h('button.btn.filled.block.mt-12', { type: 'button', onclick: () => go() }, ic('search'), 'Buscar datos y letra');
  s.setContent(h('div.pad', h('div.flex', h('div.grow', input), pasteBtn), goBtn, h('p.small.muted.mt-8', 'Funciona con YouTube, YouTube Music, Spotify, SoundCloud y Apple Music. Tónica lee el título y busca la letra sincronizada; luego puedes traducirla y transcribir los acordes mientras ves el video.'), out));
  input.onkeydown = e => { if (e.key === 'Enter') go(); };
  async function go() {
    const link = parseLink(input.value);
    if (!link) { toast('Ese enlace no es válido', { icon: 'warn' }); return; }
    out.replaceChildren(h('div.center.muted', 'Leyendo el enlace…'));
    const meta = await linkMetadata(link);
    const tIn = h('input.field', { value: meta.title || '', placeholder: 'Título' });
    const aIn = h('input.field', { value: meta.artist || '', placeholder: 'Artista' });
    const results = h('div.mt-12');
    out.replaceChildren(
      meta.thumb ? h('div', { style: `height:140px;border-radius:14px;background:#000 url("${meta.thumb}") center/cover;margin-bottom:12px` }) : null,
      h('div.stack', tIn, aIn),
      h('div.btn-row', { style: 'padding:0;margin-top:12px' }, h('button.btn.filled', { type: 'button', onclick: () => find() }, ic('lyrics'), 'Buscar letra'), h('button.btn.tinted', { type: 'button', onclick: () => save(null) }, 'Guardar sin letra')),
      results);
    async function find() {
      results.replaceChildren(h('div.center.muted', 'Buscando letra…'));
      try {
        const res = await searchLyrics({ title: tIn.value.trim(), artist: aIn.value.trim() });
        if (!res.length) { results.replaceChildren(tip('No encontré la letra. Revisa el título o guarda sin letra y pégala tú.', { warn: true })); return; }
        results.replaceChildren(h('div.group', res.map(r => row({ icon: r.synced ? 'clock' : 'lyrics', title: r.title, subtitle: `${r.artist}${r.album ? ' · ' + r.album : ''} · ${fmtTime(r.duration)}${r.synced ? ' · sincronizada' : ''}`, onClick: () => save(r) }))));
      } catch (e) { results.replaceChildren(tip(e.message, { warn: true })); }
    }
    async function save(r) {
      const song = { id: uid('s'), title: tIn.value.trim() || meta.title || 'Canción', artist: aIn.value.trim(), created: Date.now(), thumb: meta.thumb, source: { type: 'link', ...link }, analysis: null, stems: { status: 'none' }, settings: {}, linkChords: [] };
      if (r) { song.lyrics = lyricsFrom(r); song.duration = r.duration; }
      await songsDB.put(song); s.close(); openPlayer(song.id);
    }
    if (meta.title) find();
  }
  if (prefill) go();
}

/* =================== Separación con el servidor =================== */
const polling = new Set();
export async function separate(song) {
  if (!settings.get('serverUrl')) {
    const r = await alertDialog({ title: 'Configura tu servidor', message: 'La separación con IA (voz, batería, bajo, guitarra, teclado) se hace en tu propio servidor gratuito. En Ajustes › Servidor encontrarás la guía paso a paso. Mientras tanto puedes usar el modo aproximado.', buttons: [{ label: 'Ahora no', value: 0 }, { label: 'Modo aproximado', value: 2 }, { label: 'Ir a Ajustes', value: 1, primary: true }] });
    if (r === 1) { closeAllSheets(); window.tonicaNav.go('ajustes', { section: 'server' }); }
    if (r === 2) setApprox(song, true);
    return;
  }
  const blob = await blobs.get(song.id + ':original');
  if (!blob) { toast('No encontré el audio original', { icon: 'warn' }); return; }
  const upd = async p => { const f = await songsDB.get(song.id); Object.assign(f.stems, p); await songsDB.put(f); if (player.song && player.song.id === song.id) player.state.song.stems = f.stems; bus.emit('stems', { id: song.id, stems: f.stems }); };
  try {
    await upd({ status: 'uploading', progress: 0, error: null, model: settings.get('stemModel') });
    const d = await uploadForSeparation(blob, song.source.name, settings.get('stemModel'), p => upd({ progress: p }));
    await upd({ status: 'queued', job: d.job_id, progress: 0 });
    pollJob(song.id);
  } catch (e) { await upd({ status: 'error', error: e.message }); toast(e.message, { icon: 'warn', ms: 5000 }); }
}
export async function pollJob(id) {
  if (polling.has(id)) return; polling.add(id);
  const upd = async p => { const f = await songsDB.get(id); if (!f) return null; Object.assign(f.stems, p); await songsDB.put(f); if (player.song && player.song.id === id) player.state.song.stems = f.stems; bus.emit('stems', { id, stems: f.stems }); return f; };
  try {
    for (;;) {
      const f = await songsDB.get(id); if (!f || !f.stems.job) break;
      let d;
      try { d = await jobStatus(f.stems.job); } catch (e) { await new Promise(r => setTimeout(r, 6000)); continue; }
      if (d.status === 'error') { await upd({ status: 'error', error: d.error || 'Error en el servidor' }); break; }
      if (d.status === 'done') {
        await upd({ status: 'downloading', progress: 0 });
        const names = d.stems || [];
        for (let i = 0; i < names.length; i++) { const b = await downloadStem(f.stems.job, names[i]); await blobs.put(id + ':stem:' + names[i], b); await upd({ progress: (i + 1) / names.length }); }
        await upd({ status: 'done', names, progress: 1 });
        deleteJob(f.stems.job);
        toast('¡Pistas separadas! Ya puedes mezclar cada instrumento.', { icon: 'layers', ms: 4000 });
        if (player.song && player.song.id === id) { const s2 = await songsDB.get(id); s2.settings.approx = false; await songsDB.put(s2); player.reload(); }
        break;
      }
      await upd({ status: d.status, progress: d.progress || 0, queue: d.position });
      await new Promise(r => setTimeout(r, 3000));
    }
  } finally { polling.delete(id); }
}
async function setApprox(song, on) {
  const f = await songsDB.get(song.id); f.settings = f.settings || {}; f.settings.approx = on; await songsDB.put(f);
  if (player.song && player.song.id === song.id) { player.state.song = f; await player.reload(); }
  bus.emit('songUpdated', f);
}
// reanudar trabajos pendientes al abrir la app
songsDB.all().then(all => all.filter(s => s.stems && ['queued', 'processing', 'downloading'].includes(s.stems.status) && s.stems.job).forEach(s => pollJob(s.id))).catch(() => {});

/* =================== Adaptador de YouTube (enlaces) =================== */
let ytReady = null;
function loadYT() {
  if (ytReady) return ytReady;
  ytReady = new Promise(res => {
    if (window.YT && window.YT.Player) return res(window.YT);
    window.onYouTubeIframeAPIReady = () => res(window.YT);
    const s = document.createElement('script'); s.src = 'https://www.youtube.com/iframe_api'; document.head.appendChild(s);
  });
  return ytReady;
}
function linkAdapter(song, host) {
  let yt = null, ready = false, playing = false, rate = 1;
  const listeners = new Set();
  const api = {
    get time() { try { return ready ? yt.getCurrentTime() : 0; } catch (e) { return 0; } },
    get duration() { try { return ready ? yt.getDuration() : song.duration || 0; } catch (e) { return song.duration || 0; } },
    get playing() { return playing; },
    get rate() { return rate; },
    play() { if (ready) yt.playVideo(); }, pause() { if (ready) yt.pauseVideo(); }, toggle() { playing ? api.pause() : api.play(); },
    seek(t) { if (ready) yt.seekTo(Math.max(0, t), true); }, seekBy(d) { api.seek(api.time + d); },
    setRate(r) { rate = r; if (ready) yt.setPlaybackRate(r); },
    on(fn) { listeners.add(fn); return () => listeners.delete(fn); },
    destroy() { clearInterval(timer); try { yt && yt.destroy(); } catch (e) { /* ok */ } },
    hasVideo: song.source.provider === 'youtube' && !!song.source.videoId,
  };
  let timer = setInterval(() => { if (playing) listeners.forEach(fn => fn('time')); }, 200);
  if (api.hasVideo) {
    const div = h('div'); host.appendChild(div);
    loadYT().then(YT => {
      yt = new YT.Player(div, { videoId: song.source.videoId, width: '100%', height: '100%', host: 'https://www.youtube-nocookie.com', playerVars: { playsinline: 1, rel: 0, modestbranding: 1 },
        events: { onReady: () => { ready = true; listeners.forEach(fn => fn('ready')); }, onStateChange: e => { playing = e.data === 1; listeners.forEach(fn => fn('state')); } } });
    });
  }
  return api;
}

/* =================== Reproductor =================== */
let openSheet = null;
export async function openPlayer(id) {
  if (!id) id = player.song && player.song.id;
  if (!id) return;
  const song = await songsDB.get(id);
  if (!song) { toast('Canción no encontrada'); return; }
  if (openSheet) openSheet.close();
  if (!player.song || player.song.id !== song.id) await player.load(song);
  buildPlayer(song);
}

function buildPlayer(song) {
  const isLink = song.source && song.source.type === 'link';
  let tab = isLink ? 'lyrics' : 'mix';
  let showTr = !!(song.translation && song.translation.lines);
  const subs = [];
  const sh = sheet({ size: 'full', noHead: true, className: 'player-sheet', onClose: () => { subs.forEach(f => f()); if (ad) ad.destroy(); if (isLink) player.unload(); openSheet = null; } });
  openSheet = sh;
  const getSong = () => player.song || song;
  // ---- adaptador de transporte
  const videoHost = h('div', { style: 'aspect-ratio:16/9;background:#000;border-radius:14px;overflow:hidden;margin:0 16px' });
  const ad = isLink ? linkAdapter(song, videoHost) : null;
  const T = {
    get time() { return ad ? ad.time : player.time; }, get duration() { return ad ? ad.duration : player.duration; }, get playing() { return ad ? ad.playing : player.playing; },
    toggle() { unlock(); ad ? ad.toggle() : player.toggle(); }, seek(t) { ad ? ad.seek(t) : player.seek(t); }, seekBy(d) { ad ? ad.seekBy(d) : player.seekBy(d); },
  };
  // ---- encabezado
  const hdr = h('header.player-head',
    h('div', { style: 'width:46px;height:46px;flex:none' }, songThumb(song)),
    h('div.grow', h('div.ph-t', song.title || 'Canción'), h('div.ph-s', song.artist || (isLink ? 'Enlace' : 'Mi canción'))),
    h('div.ph-acts.glass',
      h('button.icon-btn', { type: 'button', 'aria-label': 'Traducir letra', onclick: () => { tab = 'lyrics'; showTr = true; ensureTranslation(); paintTabs(); renderBody(); } }, ic('translate')),
      h('button.icon-btn', { type: 'button', 'aria-label': 'Configuración de la canción', onclick: () => moreMenu() }, ic('more'))));
  const grab = h('button', { type: 'button', 'aria-label': 'Cerrar reproductor', style: 'display:block;margin:0 auto;padding:8px 40px 2px', onclick: () => sh.close() }, h('div.sheet-grab', { style: 'margin:0' }));
  // ---- tira de acordes
  const strip = h('div.chord-strip', { 'aria-label': 'Acordes' });
  let stripBeats = [], stripIdx = -1;
  function chordsList() {
    const s = getSong();
    if (isLink) return (s.linkChords || []).slice().sort((a, b) => a.t - b.t).map((c, i, arr) => ({ ...c, end: arr[i + 1] ? arr[i + 1].t : 1e9 }));
    return (s.analysis && s.analysis.chords) || [];
  }
  const tr = () => (ad ? 0 : player.state.transpose);
  const songKey = () => { const s = getSong(); const k = s.analysis ? s.analysis.key : s.linkKey; return k ? { root: (k.root + tr() + 12) % 12, mode: k.mode } : null; };
  const cname = c => c && c.root != null ? chordName(transposeChord(c, tr()), { key: songKey() }) : '–';
  function buildStrip() {
    const s = getSong();
    const list = chordsList();
    strip.replaceChildren(); stripBeats = []; stripIdx = -1;
    if (!isLink && s.analysis && s.analysis.beats && s.analysis.beats.length) {
      const beats = s.analysis.beats, off = s.analysis.downbeat || 0;
      let ci = 0;
      beats.forEach((b, i) => {
        while (ci < list.length - 1 && list[ci + 1].t <= b + .01) ci++;
        const c = list[ci];
        const starts = c && Math.abs(c.t - b) < .02 || i === 0;
        const box = h('button.cs-beat' + ((i - off) % 4 === 0 ? '.bar' : ''), { type: 'button', 'data-name': c && c.root != null ? cname(c) : '', onclick: () => T.seek(b) }, starts ? (c && c.root != null ? cname(c) : h('span.rest', '–')) : '');
        strip.appendChild(box); stripBeats.push(b);
      });
    } else if (list.length) {
      list.forEach(c => { strip.appendChild(h('button.cs-beat', { type: 'button', onclick: () => T.seek(c.t) }, cname(c))); stripBeats.push(c.t); });
    } else strip.appendChild(h('div.cs-beat', { style: 'width:auto;padding:0 16px;font-weight:500;font-size:.85em;color:var(--label-2)' }, isLink ? 'Transcribe acordes en la pestaña Acordes' : (s.analyzing ? 'Analizando acordes…' : 'Sin acordes')));
  }
  function paintStrip(t) {
    if (!stripBeats.length) return;
    let lo = 0, hi = stripBeats.length - 1, idx = -1;
    while (lo <= hi) { const m = (lo + hi) >> 1; if (stripBeats[m] <= t + .03) { idx = m; lo = m + 1; } else hi = m - 1; }
    if (idx === stripIdx) return;
    if (stripIdx >= 0 && strip.children[stripIdx]) strip.children[stripIdx].classList.remove('now');
    stripIdx = idx;
    const el = strip.children[idx];
    if (el) { el.classList.add('now'); strip.scrollLeft = Math.max(0, el.offsetLeft - 16 - 70); }
  }
  // ---- cuerpo
  const body = h('div.player-body');
  // ---- línea de tiempo
  const wave = h('canvas.tl-wave'), fill = h('div.tl-fill'), loopEl = h('div.tl-loop', { hidden: true });
  const track = h('div.tl-track', loopEl, fill);
  const bar = h('div.tl-bar', wave, track);
  const tCur = h('span', '00:00'), tLeft = h('span', '-00:00');
  const timeline = h('div.timeline', bar, h('div.tl-times', tCur, tLeft));
  function drawWave() {
    const s = getSong(); const pk = s.analysis && s.analysis.peaks; if (!pk) return;
    const dpr = Math.min(2, devicePixelRatio || 1), W = bar.clientWidth, H = 22; if (!W) return;
    wave.width = W * dpr; wave.height = H * dpr; const g = wave.getContext('2d'); g.scale(dpr, dpr);
    g.fillStyle = getComputedStyle(bar).getPropertyValue('--label-3');
    const n = Math.floor(W / 3); for (let i = 0; i < n; i++) { const v = pk[Math.floor(i / n * pk.length)] || 0; const hh = Math.max(1.5, v * H * 1.6); g.fillRect(i * 3, (H - Math.min(H, hh)) / 2, 2, Math.min(H, hh)); }
  }
  let dragging = false;
  const seekFromX = x => { const r = bar.getBoundingClientRect(); return clamp((x - r.left) / r.width, 0, 1) * (T.duration || 0); };
  bar.addEventListener('pointerdown', e => { dragging = true; bar.setPointerCapture(e.pointerId); paintTime(seekFromX(e.clientX)); });
  bar.addEventListener('pointermove', e => { if (dragging) paintTime(seekFromX(e.clientX)); });
  bar.addEventListener('pointerup', e => { if (!dragging) return; dragging = false; T.seek(seekFromX(e.clientX)); });
  function paintTime(t) {
    const d = T.duration || 0;
    fill.style.width = (d ? t / d * 100 : 0) + '%';
    tCur.textContent = fmtTime(t); tLeft.textContent = '-' + fmtTime(Math.max(0, d - t));
    const L = player.state.loop;
    if (!ad && L.a != null) { loopEl.hidden = false; loopEl.style.left = (L.a / d * 100) + '%'; loopEl.style.width = (((L.b != null ? L.b : t) - L.a) / d * 100) + '%'; } else loopEl.hidden = true;
  }
  // ---- transporte
  const playBtn = h('button.icon-btn.play-big', { type: 'button', 'aria-label': 'Reproducir', onclick: () => T.toggle() }, ic('play'));
  const metroBtn = h('button.icon-btn', { type: 'button', 'aria-label': 'Metrónomo inteligente', onclick: () => metroSheet() }, ic('metronome'));
  const keyBtn = h('button.icon-btn', { type: 'button', 'aria-label': 'Tono de la canción', style: 'position:relative', onclick: () => keySheet() }, ic('sharp'));
  const transport = h('div.transport', metroBtn,
    h('button.icon-btn', { type: 'button', 'aria-label': 'Retroceder 5 segundos', onclick: () => T.seekBy(-5) }, ic('backward')), playBtn,
    h('button.icon-btn', { type: 'button', 'aria-label': 'Adelantar 5 segundos', onclick: () => T.seekBy(5) }, ic('forward')), keyBtn);
  function paintTransport() {
    playBtn.replaceChildren(ic(T.playing ? 'pause' : 'play'));
    metroBtn.classList.toggle('on', !ad && player.state.metro.on);
    const t = tr(); keyBtn.classList.toggle('on', !!t);
    keyBtn.replaceChildren(ic('sharp')); if (t) keyBtn.appendChild(h('span.sub-badge', (t > 0 ? '+' : '') + t));
    const L = player.state.loop; loopBtn.classList.toggle('on', !ad && L.a != null);
  }
  // ---- pestañas inferiores
  const tabsDef = [['mix', 'mixer', 'Mezcla'], ['lyrics', 'lyrics', 'Letra'], ['chords', 'chords', 'Acordes'], ['melody', 'pianoroll', 'Melodía']];
  const tabBtns = tabsDef.map(([id, icn, label]) => h('button.pt', { type: 'button', 'aria-label': label, onclick: () => { tab = id; paintTabs(); renderBody(); } }, ic(icn)));
  const loopBtn = h('button.pt-solo', { type: 'button', 'aria-label': 'Bucle A-B', onclick: () => {
    if (ad) { toast('El bucle A-B está disponible para archivos de audio'); return; }
    const L = player.state.loop, t = player.time;
    if (L.a == null) { player.setLoop(t, null); toast('Punto A marcado. Toca otra vez para marcar B', { icon: 'loop' }); }
    else if (L.b == null) { if (t > L.a + .5) { player.setLoop(L.a, t); toast('Bucle activo', { icon: 'loop' }); } else player.setLoop(null, null); }
    else { player.setLoop(null, null); toast('Bucle desactivado'); }
    paintTransport();
  } }, ic('loop'));
  const tabsBar = h('div.player-tabs', h('div.pt-group', tabBtns), loopBtn);
  function paintTabs() { tabBtns.forEach((b, i) => b.classList.toggle('on', tabsDef[i][0] === tab)); }

  sh.setContent(h('div.player', grab, hdr, strip, body, timeline, transport, tabsBar));
  sh.body.style.paddingBottom = '0'; sh.body.style.overflow = 'hidden';

  /* ---------- Vistas ---------- */
  let lyricsLines = [], lyricIdx = -1, userScrollT = 0, rollDraw = null, gridCells = [], gridIdx = -1, curDia = null;
  body.addEventListener('scroll', () => { userScrollT = performance.now(); }, { passive: true });
  function renderBody() {
    lyricsLines = []; lyricIdx = -1; rollDraw = null; gridCells = []; gridIdx = -1; curDia = null;
    const s = getSong();
    if (tab === 'mix') body.replaceChildren(isLink ? linkMix(s) : mixView(s));
    else if (tab === 'lyrics') body.replaceChildren(lyricsView(s));
    else if (tab === 'chords') body.replaceChildren(chordsView(s));
    else body.replaceChildren(melodyView(s));
    body.scrollTop = 0;
    onTime(true);
  }
  function linkMix(s) {
    return h('div',
      ad.hasVideo ? videoHost : h('div.pad', h('div.card.center', h('div.semibold', 'Enlace de ' + ({ spotify: 'Spotify', soundcloud: 'SoundCloud', apple: 'Apple Music', deezer: 'Deezer' }[s.source.provider] || 'la web')), h('p.small.muted.mt-4', 'La reproducción integrada solo está disponible para YouTube.'), h('a.btn.tinted.sm.mt-12', { href: s.source.url, target: '_blank', rel: 'noopener' }, ic('link'), 'Abrir enlace'))),
      h('div.upload-banner', h('div.ub-t', 'Separa la voz y los instrumentos', h('small', 'Para separar pistas y detectar acordes automáticamente, sube el archivo de audio de esta canción.')), h('button.btn.sm', { type: 'button', onclick: () => attachAudio(s) }, 'Subir')),
      h('div.pad.mt-8', tip('Mientras suena el video, ve a <b>Acordes</b> y toca cada acorde cuando cambia para transcribir la canción.')));
  }
  async function attachAudio(s) {
    const file = await pickFile(ACCEPT); if (!file) return;
    const f = await songsDB.get(s.id);
    f.source = { type: 'file', name: file.name, mime: file.type, size: file.size, from: f.source }; f.analyzing = true;
    await blobs.put(f.id + ':original', file); await songsDB.put(f);
    sh.close(); analyzeSong(f, file); openPlayer(f.id);
  }
  function mixView(s) {
    const st = player.state;
    const wrap = h('div');
    if (player.state.error) wrap.appendChild(h('div.pad', tip(player.state.error, { warn: true })));
    const stems = s.stems || { status: 'none' };
    const busy = ['uploading', 'queued', 'processing', 'downloading'].includes(stems.status);
    if (st.mode !== 'stems') {
      const labels = { uploading: 'Subiendo al servidor…', queued: 'En cola' + (stems.queue ? ` (posición ${stems.queue})` : '') + '…', processing: 'Separando con IA…', downloading: 'Descargando pistas…' };
      const prog = busy ? h('div.progress.mt-8', h('i', { style: `width:${Math.round((stems.progress || 0) * 100)}%` })) : null;
      wrap.appendChild(h('div.upload-banner',
        h('div.ub-t', busy ? labels[stems.status] : 'Separa voz e instrumentos', h('small', busy ? 'Puedes cerrar el reproductor; te aviso al terminar.' : stems.status === 'error' ? 'Error: ' + stems.error : st.mode === 'approx' ? 'Modo aproximado activo (filtros, sin IA).' : 'Voz, batería, bajo, guitarra, teclado y otros.'), prog),
        busy ? null : h('button.btn.sm', { type: 'button', onclick: () => separate(s) }, 'Separar')));
      wrap.appendChild(h('div.flex.pad', { style: 'justify-content:flex-end;margin-bottom:4px' }, h('button.chip.sm' + (st.mode === 'approx' ? '.on' : ''), { type: 'button', onclick: () => setApprox(s, st.mode !== 'approx') }, ic('wand'), 'Modo aproximado')));
    } else wrap.appendChild(h('div.flex.pad', { style: 'margin-bottom:6px' }, h('span.pill-badge.accent', ic('layers'), `Separada con IA · ${st.tracks.length} pistas`)));
    st.tracks.forEach(t => {
      const sl = slider({ min: 0, max: 1.5, step: .01, value: t.vol, cls: 'mix', label: 'Volumen ' + t.name, onInput: v => { t.vol = v; player.applyMix(); }, onChange: () => player.persist() });
      const rowEl = h('div.mix-row' + (t.mute ? '.muted' : '') + (t.solo ? '.solo' : ''),
        h('button.mr-ic', { type: 'button', 'aria-label': (t.mute ? 'Activar ' : 'Silenciar ') + t.name, onclick: () => { player.setTrack(t.id, { mute: !t.mute }); renderBody(); } }, ic(t.icon)),
        h('div.mr-main', h('div.mr-name', t.name, t.solo ? h('b', 'SOLO') : null, t.mute ? h('b', { style: 'color:var(--label-3)' }, 'SILENCIO') : null), sl),
        h('button.icon-btn.sm', { type: 'button', 'aria-label': 'Opciones de ' + t.name, onclick: () => trackMenu(t) }, ic('more')));
      wrap.appendChild(rowEl);
    });
    if (st.mode === 'stems') wrap.appendChild(h('div.pad.mt-8', h('button.btn.tinted.block.sm', { type: 'button', onclick: () => { st.tracks.forEach(t => { t.vol = 1; t.mute = false; t.solo = false; t.pan = 0; }); player.applyMix(); player.persist(); renderBody(); } }, ic('undo'), 'Restablecer mezcla')));
    return wrap;
  }
  function trackMenu(t) {
    actionSheet({ title: t.name, actions: [
      { label: t.solo ? 'Quitar solo' : 'Solo', icon: 'headphones', onClick: () => { player.setTrack(t.id, { solo: !t.solo }); renderBody(); } },
      { label: t.mute ? 'Activar' : 'Silenciar', icon: t.mute ? 'speaker' : 'speakerOff', onClick: () => { player.setTrack(t.id, { mute: !t.mute }); renderBody(); } },
      { label: 'Panorama (izquierda / derecha)', icon: 'mixer', onClick: () => panSheet(t) },
      player.state.mode === 'stems' ? { label: 'Descargar esta pista', icon: 'download', onClick: async () => { const b = await blobs.get(getSong().id + ':stem:' + t.id); if (b) saveFile(b, `${getSong().title} - ${t.name}.mp3`); } } : null,
    ] });
  }
  function panSheet(t) {
    const val = h('div.center.semibold', panLabel(t.pan));
    const sl = slider({ min: -1, max: 1, step: .05, value: t.pan, onInput: v => { t.pan = v; val.textContent = panLabel(v); player.applyMix(); }, onChange: () => player.persist() });
    sheet({ title: 'Panorama · ' + t.name, size: 'medium', content: h('div.pad', val, h('div.flex.mt-12', h('span.small.muted', 'I'), h('div.grow', sl), h('span.small.muted', 'D')), h('button.btn.tinted.block.mt-16', { type: 'button', onclick: () => { t.pan = 0; sl.set(0); val.textContent = panLabel(0); player.applyMix(); player.persist(); } }, 'Centrar')) });
  }
  const panLabel = p => Math.abs(p) < .03 ? 'Centro' : (p < 0 ? 'Izquierda ' : 'Derecha ') + Math.round(Math.abs(p) * 100) + '%';

  /* --- Letra --- */
  function lyricsView(s) {
    const L = s.lyrics;
    const tools = h('div.chips', { style: 'padding:4px 16px 10px' });
    const wrap = h('div', tools);
    if (!L || (!L.plain && !L.synced)) {
      wrap.appendChild(emptyState({ icon: 'lyrics', title: 'Sin letra', text: 'Busca la letra en la base pública LRCLIB o pégala tú mismo.' }));
      wrap.appendChild(h('div.btn-row', h('button.btn.filled', { type: 'button', onclick: () => lyricsSearch(s) }, ic('search'), 'Buscar letra'), h('button.btn.tinted', { type: 'button', onclick: () => editLyrics(s) }, ic('pencil'), 'Escribir')));
      return wrap;
    }
    const target = settings.get('transLang');
    tools.append(
      h('button.chip' + (showTr ? '.on' : ''), { type: 'button', onclick: () => { showTr = !showTr; if (showTr) ensureTranslation(); else renderBody(); } }, ic('translate'), 'Traducir'),
      h('button.chip', { type: 'button', onclick: () => langPicker() }, LANGS[target], ic('chevD')),
      h('button.chip', { type: 'button', onclick: () => lyricsSearch(s) }, ic('search'), 'Buscar'),
      h('button.chip', { type: 'button', onclick: () => editLyrics(s) }, ic('pencil'), 'Editar'),
      isLink && !ad.hasVideo ? null : h('button.chip', { type: 'button', onclick: () => syncLyrics(s) }, ic('hand'), 'Sincronizar'));
    tools.querySelectorAll('svg').forEach(x => { x.style.width = '15px'; x.style.height = '15px'; });
    const trLines = showTr && s.translation && s.translation.lang === target ? s.translation.lines : null;
    const box = h('div.lyrics' + (L.synced ? '' : '.static'));
    if (L.synced) {
      lyricsLines = L.synced;
      L.synced.forEach((l, i) => box.appendChild(h('p.lyric-line', { onclick: () => T.seek(l.t) }, l.text || '♪', trLines && trLines[i] ? h('span.tr', trLines[i]) : null)));
    } else {
      L.plain.split('\n').forEach((l, i) => box.appendChild(h('p.lyric-line.plain', l || ' ', trLines && trLines[i] ? h('span.tr', trLines[i]) : null)));
    }
    if (showTr && s.translation && s.translation.lang === target) box.appendChild(h('p.small.muted', 'Traducción automática (' + s.translation.via + ')'));
    wrap.appendChild(box);
    return wrap;
  }
  function langPicker() {
    actionSheet({ title: 'Traducir a', actions: Object.entries(LANGS).map(([k, v]) => ({ label: v, value: k === settings.get('transLang') ? '✓' : '', onClick: () => { settings.set('transLang', k); if (showTr) ensureTranslation(); else renderBody(); } })) });
  }
  async function ensureTranslation() {
    const s = getSong(); const L = s.lyrics; const target = settings.get('transLang');
    if (!L) { renderBody(); return; }
    if (s.translation && s.translation.lang === target) { renderBody(); return; }
    const lines = L.synced ? L.synced.map(l => l.text) : L.plain.split('\n');
    const stop = toast('Traduciendo la letra…', { icon: 'translate', ms: 60000 });
    try {
      const r = await translateLines(lines, target);
      const f = await songsDB.get(s.id); f.translation = { lang: target, lines: r.lines, via: r.via, source: r.source }; await songsDB.put(f);
      if (player.song && player.song.id === s.id) player.state.song.translation = f.translation; song.translation = f.translation;
      showTr = true; stop(); renderBody();
    } catch (e) { stop(); toast(e.message, { icon: 'warn', ms: 5000 }); showTr = false; renderBody(); }
  }
  function lyricsSearch(s) {
    const ss = sheet({ title: 'Buscar letra', size: 'large' });
    const tIn = h('input.field', { value: s.title || '', placeholder: 'Título' }), aIn = h('input.field', { value: s.artist || '', placeholder: 'Artista' });
    const out = h('div.mt-12');
    const go = async () => {
      out.replaceChildren(h('div.center.muted', 'Buscando…'));
      try {
        const res = await searchLyrics({ title: tIn.value.trim(), artist: aIn.value.trim() });
        out.replaceChildren(res.length ? h('div.group', res.map(r => row({ icon: r.synced ? 'clock' : 'lyrics', title: r.title, subtitle: `${r.artist} · ${fmtTime(r.duration)}${r.synced ? ' · sincronizada' : ''}${s.duration && Math.abs(r.duration - s.duration) < 4 ? ' · ✓ misma duración' : ''}`, onClick: async () => {
          const f = await songsDB.get(s.id); f.lyrics = lyricsFrom(r); delete f.translation; await songsDB.put(f); refreshSong(f); ss.close(); tab = 'lyrics'; renderBody();
        } }))) : tip('Sin resultados. Prueba con otro título o escribe la letra.', { warn: true }));
      } catch (e) { out.replaceChildren(tip(e.message, { warn: true })); }
    };
    ss.setContent(h('div.pad', h('div.stack', tIn, aIn), h('button.btn.filled.block.mt-12', { type: 'button', onclick: go }, ic('search'), 'Buscar'), out));
    go();
  }
  function editLyrics(s) {
    const L = s.lyrics || {};
    const ta = h('textarea.field', { rows: 14, placeholder: 'Pega o escribe la letra. Una línea por verso.' });
    ta.value = L.plain || '';
    const es = sheet({ title: 'Editar letra', size: 'large', right: h('button.btn.plain', { type: 'button', onclick: async () => {
      const f = await songsDB.get(s.id); const plain = ta.value.replace(/\r/g, '');
      const old = f.lyrics && f.lyrics.synced;
      const lines = plain.split('\n');
      const keepSync = old && old.length === lines.length;
      f.lyrics = { source: 'manual', plain, synced: keepSync ? old.map((l, i) => ({ t: l.t, text: lines[i] })) : null, lang: detectLang(plain) };
      delete f.translation; await songsDB.put(f); refreshSong(f); es.close(); renderBody();
      if (!keepSync && plain.trim()) toast('Letra guardada. Usa «Sincronizar» para que siga la canción.', { icon: 'lyrics' });
    } }, 'Guardar') });
    es.setContent(h('div.pad', ta));
  }
  function syncLyrics(s) {
    const L = s.lyrics; if (!L) return;
    const lines = (L.synced ? L.synced.map(l => l.text) : L.plain.split('\n')).filter(x => x.trim() !== '');
    let i = 0; const times = [];
    const cur = h('div', { style: 'font-size:1.4em;font-weight:700;min-height:3em' }), next = h('div.muted');
    const paint = () => { cur.textContent = lines[i] || '¡Listo!'; next.textContent = lines[i + 1] ? 'Siguiente: ' + lines[i + 1] : ''; };
    const ss = sheet({ title: 'Sincronizar letra', size: 'medium', onClose: () => { if (T.playing) T.toggle(); } });
    const markBtn = h('button.btn.filled.block', { type: 'button', style: 'height:64px;font-size:1.1em', onclick: async () => {
      if (i >= lines.length) return;
      times.push(Math.max(0, T.time - .15)); i++; paint();
      if (i >= lines.length) {
        const f = await songsDB.get(s.id); f.lyrics.synced = lines.map((text, k) => ({ t: times[k], text })); f.lyrics.plain = lines.join('\n'); delete f.translation; await songsDB.put(f); refreshSong(f);
        toast('Letra sincronizada', { icon: 'checkCircle' }); ss.close(); renderBody();
      }
    } }, ic('hand'), 'Marcar esta línea');
    ss.setContent(h('div.pad', h('p.small.muted', 'Reproduce la canción y toca el botón justo cuando empieza a cantarse cada línea.'), h('div.card.mt-12', cur, next), h('div.btn-row', { style: 'padding:0;margin-top:12px' }, h('button.btn.tinted', { type: 'button', onclick: () => { T.seek(0); if (!T.playing) T.toggle(); } }, ic('play'), 'Desde el inicio')), h('div.mt-12', markBtn)));
    paint();
  }

  /* --- Acordes --- */
  let chordMode = 'grid', editMode = false, diaInst = 'guitar';
  function chordsView(s) {
    const wrap = h('div');
    const list = chordsList();
    const key = songKey();
    const a = s.analysis;
    const meta = h('div.flex.wrap.pad', { style: 'gap:6px;margin-bottom:10px' },
      key ? h('button.pill-badge.accent', { type: 'button', onclick: () => isLink ? setLinkKey(s) : keySheet() }, ic('sharp'), 'Tono: ' + keyName(key.root, key.mode)) : (isLink ? h('button.pill-badge.accent', { type: 'button', onclick: () => setLinkKey(s) }, ic('sharp'), 'Elegir tono') : null),
      a && a.bpm ? h('span.pill-badge', ic('metronome'), Math.round(a.bpm * (ad ? 1 : player.state.rate)) + ' BPM') : null,
      a && Math.abs(a.tuning || 0) > 15 ? h('span.pill-badge.orange', ic('tune'), `Afinación ${a.tuning > 0 ? '+' : ''}${a.tuning} cents`) : null);
    wrap.appendChild(meta);
    const uniq = [...new Map(list.filter(c => c.root != null).map(c => [c.root + c.type, transposeChord(c, tr())])).values()];
    if (uniq.length) {
      const capo = capoSuggestions(uniq)[0];
      if (capo && capo.capo > 0 && capo.easy > uniq.filter(c => capoSuggestions([c])[0].capo === 0).length) wrap.appendChild(h('div.pad', { style: 'margin-bottom:10px' }, tip(`<b>Cejilla en el traste ${capo.capo}</b>: toca con formas fáciles ${capo.shapes.slice(0, 6).map(x => { const pc = parseChord(x); return pc ? chordName(pc) : x; }).join(' – ')}.`, { icon: 'guitar' })));
    }
    if (isLink) { wrap.appendChild(linkTranscriber(s)); return wrap; }
    if (!a) { wrap.appendChild(emptyState({ icon: 'chords', title: s.analyzing ? 'Analizando…' : 'Sin análisis', text: s.analyzing ? 'Detectando tempo, tono y acordes.' : 'Analiza la canción para detectar los acordes.', action: s.analyzing ? null : h('button.btn.filled', { type: 'button', onclick: () => reanalyze(s) }, ic('wand'), 'Analizar') })); return wrap; }
    const seg = segmented([{ value: 'grid', label: 'Compases' }, { value: 'sheet', label: 'Cifrado' }, { value: 'dia', label: 'Diagramas' }], chordMode, v => { chordMode = v; renderBody(); });
    wrap.appendChild(seg);
    const content = h('div.mt-12');
    wrap.appendChild(content);
    if (chordMode === 'grid') {
      content.appendChild(h('div.flex.between.pad', { style: 'margin-bottom:8px' }, h('span.small.muted', editMode ? 'Toca un compás para cambiar su acorde' : 'Toca un compás para ir a esa parte'),
        h('div.flex', { style: 'gap:6px' }, h('button.chip.sm', { type: 'button', onclick: () => shiftDownbeat(s) }, 'Mover compás'), h('button.chip.sm' + (editMode ? '.on' : ''), { type: 'button', onclick: () => { editMode = !editMode; renderBody(); } }, ic('pencil'), 'Editar'))));
      const grid = h('div.bars');
      const beats = a.beats, off = a.downbeat || 0;
      const chordAt = t => { let c = null; for (const x of list) { if (x.t <= t + .02) c = x; else break; } return c; };
      gridCells = [];
      for (let b = -off; b < beats.length; b += 4) {
        const t0 = beats[Math.max(0, b)], t2 = beats[Math.max(0, b + 2)] != null ? beats[Math.max(0, b + 2)] : t0;
        const c1 = chordAt(t0), c2 = chordAt(t2);
        const n1 = cname(c1), n2 = cname(c2);
        const cell = h('button.bar-cell' + (n1 === '–' ? '.empty' : ''), { type: 'button', onclick: () => editMode ? editBar(s, t0, beats[b + 4] != null ? beats[b + 4] : s.duration) : T.seek(t0) },
          h('span.bn', String(gridCells.length + 1)), h('span', n1), n2 !== n1 ? h('span', n2) : null);
        cell._t = t0; grid.appendChild(cell); gridCells.push(cell);
      }
      content.appendChild(grid);
      content.appendChild(h('div.pad.mt-16', h('button.btn.tinted.block.sm', { type: 'button', onclick: () => reanalyze(s) }, ic('refresh'), 'Volver a analizar')));
    } else if (chordMode === 'sheet') {
      const text = chordSheet(s, tr(), songKey());
      content.append(h('div.flex.pad', { style: 'gap:8px;margin-bottom:6px' }, h('button.chip.sm', { type: 'button', onclick: () => copyText(text.plain) }, ic('copy'), 'Copiar'), h('button.chip.sm', { type: 'button', onclick: () => saveFile(new Blob([text.plain], { type: 'text/plain' }), (s.title || 'cifrado') + '.txt') }, ic('download'), 'Descargar .txt'), h('button.chip.sm', { type: 'button', onclick: () => saveFile(new Blob([text.chordpro], { type: 'text/plain' }), (s.title || 'cifrado') + '.cho') }, ic('download'), 'ChordPro')),
        h('div.chordsheet', { html: text.html }),
        !s.lyrics || !s.lyrics.synced ? h('div.pad', tip('Con la letra sincronizada, los acordes aparecen encima de cada verso.')) : h('div.pad', h('p.small.muted', 'La posición de los acordes sobre la letra es aproximada.')));
    } else {
      const segI = segmented([{ value: 'guitar', label: 'Guitarra' }, { value: 'uke', label: 'Ukelele' }, { value: 'keys', label: 'Piano' }], diaInst, v => { diaInst = v; renderBody(); });
      const big = h('div.center', { style: 'min-height:170px;display:grid;place-items:center' });
      curDia = { el: big, name: null };
      content.append(segI, h('div.mt-12', big), h('div.dia-row', uniq.map(c => h('div', { style: 'flex:none' }, diaFor(c, .8)))));
    }
    return wrap;
  }
  function diaFor(c, size = 1) {
    const name = chordName(c, { key: songKey() });
    let el;
    if (diaInst === 'keys') {
      const notes = chordMidis(c, 60); el = h('div.dia-card', h('div.cd-name', { style: 'font-weight:700' }, name), (() => { const k = keyboard({ from: 60, to: 83, marks: new Map(notes.map((m, i) => [m, { root: i === 0, label: noteName(m % 12) }])), height: 70 * size + 10 }); k.style.padding = 0; k.style.width = 200 * size + 'px'; return k; })());
    } else {
      const v = (diaInst === 'uke' ? ukeVoicings(c) : guitarVoicings(c))[0];
      el = h('div.dia-card', v ? chordDiagram(v, { name, size, strings: diaInst === 'uke' ? 4 : 6 }) : h('div.small.muted', { style: 'width:100px;padding:20px 0' }, name + ': sin digitación'));
    }
    el.addEventListener('click', () => { unlock(); playChord('piano', chordMidis(c, 48), { dir: 'down', dur: 1.6 }); });
    return el;
  }
  function editBar(s, t0, t1) {
    chordPicker(null, async ch => {
      const f = await songsDB.get(s.id); const cs = f.analysis.chords;
      // inserta un segmento [t0, t1) con el nuevo acorde
      const out = [];
      for (const c of cs) {
        if (c.end <= t0 || c.t >= t1) { out.push(c); continue; }
        if (c.t < t0) out.push({ ...c, end: t0 });
        if (c.end > t1) out.push({ ...c, t: t1 });
      }
      const base = ch ? transposeChord(ch, -tr()) : { root: null, type: null };
      out.push({ t: t0, end: t1, root: base.root, type: base.type });
      out.sort((a, b) => a.t - b.t);
      const merged = []; for (const c of out) { const l = merged[merged.length - 1]; if (l && l.root === c.root && l.type === c.type) l.end = c.end; else merged.push({ ...c }); }
      f.analysis.chords = merged; f.chordsEdited = true; await songsDB.put(f); refreshSong(f); buildStrip(); renderBody();
    });
  }
  async function shiftDownbeat(s) { const f = await songsDB.get(s.id); f.analysis.downbeat = ((f.analysis.downbeat || 0) + 1) % 4; await songsDB.put(f); refreshSong(f); buildStrip(); renderBody(); }
  async function reanalyze(s) {
    const b = await blobs.get(s.id + ':original'); if (!b) { toast('No hay audio para analizar'); return; }
    const f = await songsDB.get(s.id); f.analyzing = true; await songsDB.put(f); refreshSong(f); renderBody();
    try { const r = await analyzeSong(f, b); refreshSong(r); buildStrip(); renderBody(); toast('Análisis listo', { icon: 'checkCircle' }); } catch (e) { toast('Error: ' + e.message, { icon: 'warn' }); }
  }
  function linkTranscriber(s) {
    const wrap = h('div');
    const key = s.linkKey || null;
    const pal = key ? diatonic(key.root, key.mode).map(d => d.chord).concat(key.mode === 'major' ? [{ root: (key.root + 10) % 12, type: '' }, { root: (key.root + 5) % 12, type: 'm' }] : [{ root: (key.root + 7) % 12, type: '7' }]) : [];
    wrap.appendChild(h('div.pad', h('p.small.muted', { style: 'margin-bottom:8px' }, key ? 'Reproduce el video y toca el acorde justo cuando cambia.' : 'Elige el tono de la canción para ver sus acordes más probables, o usa «Otro acorde».')));
    const palette = h('div.chips', { style: 'flex-wrap:wrap' }, ...pal.map(c => h('button.chip', { type: 'button', onclick: () => addLinkChord(s, c) }, chordName(c, { key }), h('span.deg', key ? diatonic(key.root, key.mode).find(d => d.chord.root === c.root && d.chord.type === c.type)?.roman || '' : ''))),
      h('button.chip', { type: 'button', onclick: () => chordPicker(null, c => c && addLinkChord(s, c)) }, ic('plus'), 'Otro acorde'));
    wrap.appendChild(palette);
    const list = (s.linkChords || []).slice().sort((a, b) => a.t - b.t);
    if (list.length) {
      wrap.appendChild(h('div.flex.between.pad.mt-16', h('div.semibold', list.length + ' acordes'), h('div.flex', { style: 'gap:6px' }, h('button.chip.sm', { type: 'button', onclick: async () => { const f = await songsDB.get(s.id); f.linkChords.pop(); await songsDB.put(f); refreshSong(f); buildStrip(); renderBody(); } }, ic('undo'), 'Deshacer'), h('button.chip.sm', { type: 'button', onclick: () => { const t = chordSheet(getSong(), 0, songKey()); copyText(t.plain); } }, ic('copy'), 'Copiar cifrado'))));
      wrap.appendChild(h('div.list.no-icons.compact.mt-8', list.map((c, i) => row({ title: chordName(c, { key }), value: fmtTime(c.t), chevron: false, onClick: () => T.seek(c.t), trailing: h('button.icon-btn.sm', { type: 'button', 'aria-label': 'Quitar', onclick: async e => { e.stopPropagation(); const f = await songsDB.get(s.id); f.linkChords = f.linkChords.filter(x => !(Math.abs(x.t - c.t) < .01 && x.root === c.root)); await songsDB.put(f); refreshSong(f); buildStrip(); renderBody(); } }, ic('xmark')) }))));
      if (s.lyrics && s.lyrics.synced) wrap.appendChild(h('div.chordsheet', { html: chordSheet(getSong(), 0, songKey()).html }));
    }
    return wrap;
  }
  async function addLinkChord(s, c) {
    const f = await songsDB.get(s.id); f.linkChords = f.linkChords || [];
    f.linkChords.push({ t: Math.round(T.time * 100) / 100, root: c.root, type: c.type });
    if (!f.linkKey && f.linkChords.length >= 3) { const k = keyFromChords(f.linkChords); f.linkKey = { root: k.root, mode: k.mode }; }
    await songsDB.put(f); refreshSong(f); buildStrip(); renderBody();
    toast(chordName(c) + ' en ' + fmtTime(T.time), { ms: 900 });
  }
  function setLinkKey(s) {
    const sh2 = sheet({ title: 'Tono de la canción', size: 'medium' });
    let mode = (s.linkKey && s.linkKey.mode) || 'major';
    const draw = () => sh2.setContent(h('div.pad', segmented([{ value: 'major', label: 'Mayor' }, { value: 'minor', label: 'Menor' }], mode, v => { mode = v; draw(); }, 'flush'),
      h('div.chips.mt-12', { style: 'flex-wrap:wrap;padding:0' }, [...Array(12).keys()].map(pc => h('button.chip', { type: 'button', onclick: async () => { const f = await songsDB.get(s.id); f.linkKey = { root: pc, mode }; await songsDB.put(f); refreshSong(f); sh2.close(); renderBody(); } }, keyName(pc, mode, { short: true }))))));
    draw();
  }

  /* --- Melodía --- */
  function melodyView(s) {
    const wrap = h('div');
    if (isLink) { wrap.appendChild(emptyState({ icon: 'pianoroll', title: 'Melodía', text: 'Sube el archivo de audio para transcribir las notas de la voz.' })); return wrap; }
    const notes = s.melody;
    const hasVocals = s.stems && s.stems.status === 'done' && s.stems.names.includes('vocals');
    if (!notes) {
      wrap.appendChild(emptyState({ icon: 'pianoroll', title: 'Transcribir la melodía', text: hasVocals ? 'Detecto las notas de la pista de voz separada.' : 'Funciona mejor con la voz separada (pestaña Mezcla › Separar). También puedo intentarlo con la mezcla completa.', action: h('button.btn.filled', { type: 'button', onclick: () => detectMelody(s) }, ic('wand'), 'Detectar notas') }));
      return wrap;
    }
    const canvas = h('canvas');
    const rw = h('div.roll-wrap', canvas);
    const info = h('div.small.muted.center.mt-8', `${notes.length} notas · rango ${notes.length ? midiName(Math.min(...notes.map(n => n.midi))) + ' – ' + midiName(Math.max(...notes.map(n => n.midi))) : '—'}`);
    wrap.append(rw, info, h('div.btn-row.mt-12', h('button.btn.tinted.sm', { type: 'button', onclick: () => detectMelody(s) }, ic('refresh'), 'Volver a detectar'), h('button.btn.tinted.sm', { type: 'button', onclick: () => { unlock(); const t0 = player.time; const up = notes.filter(n => n.t >= t0).slice(0, 24); const base = engine.time + .05; up.forEach(n => playNote('piano', n.midi + tr(), { when: base + (n.t - t0) / player.state.rate, dur: Math.min(1.2, n.dur), vel: .6 })); } }, ic('speaker'), 'Oír notas')));
    // rango vertical: sin dejar que una nota suelta aplaste todo; si la melodía es muy amplia, la vista sigue a las notas
    const sorted = notes.map(n => n.midi).sort((a, b) => a - b);
    const pct = q => sorted.length ? sorted[Math.min(sorted.length - 1, Math.floor(q * sorted.length))] : 60;
    const gLo = pct(.04) - 2, gHi = pct(.96) + 2, ROWS = 20;
    let lo = gLo, hi = Math.max(gHi, gLo + 11), center = (lo + hi) / 2;
    rollDraw = t => {
      if (hi - lo + 1 > ROWS + 4 || gHi - gLo + 1 > ROWS + 4) {
        const vis = notes.filter(n => n.t + n.dur >= t - 1 && n.t <= t + 4).map(n => n.midi).sort((a, b) => a - b);
        if (vis.length) center += ((vis[vis.length >> 1]) - center) * .08;
        lo = Math.round(center - ROWS / 2); hi = lo + ROWS;
      }
      const dpr = Math.min(2, devicePixelRatio || 1), W = rw.clientWidth, H = 280; if (!W) return;
      if (canvas.width !== W * dpr) { canvas.width = W * dpr; canvas.height = H * dpr; }
      const g = canvas.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H);
      const cs = getComputedStyle(rw), span = 6, x0 = t - span * .35, rowH = H / (hi - lo + 1), px = W / span;
      for (let m = lo; m <= hi; m++) { const y = H - (m - lo + 1) * rowH; if ([1, 3, 6, 8, 10].includes(((m + tr()) % 12 + 12) % 12)) { g.fillStyle = cs.getPropertyValue('--fill-3'); g.fillRect(0, y, W, rowH); } if (((m + tr()) % 12 + 12) % 12 === 0) { g.fillStyle = cs.getPropertyValue('--label-3'); g.font = '9px system-ui'; g.fillText(midiName(m + tr()), 3, y + rowH - 2); } }
      g.fillStyle = cs.getPropertyValue('--accent').trim();
      for (const n of notes) {
        if (n.t + n.dur < x0 || n.t > x0 + span) continue;
        const out = n.midi < lo || n.midi > hi, mm = Math.max(lo, Math.min(hi, n.midi));
        const x = (n.t - x0) * px, w = Math.max(3, n.dur * px - 1), y = H - (mm - lo + 1) * rowH;
        const now = t >= n.t && t <= n.t + n.dur;
        g.globalAlpha = out ? .3 : now ? 1 : .7; g.fillRect(x, y + 1, w, Math.max(3, rowH - 2));
        if (w > 22) { g.globalAlpha = 1; g.fillStyle = cs.getPropertyValue('--on-accent').trim(); g.font = 'bold 9px system-ui'; g.fillText(midiName(n.midi + tr()), x + 3, y + rowH - 3); g.fillStyle = cs.getPropertyValue('--accent').trim(); }
      }
      g.globalAlpha = 1; g.strokeStyle = cs.getPropertyValue('--label').trim(); g.lineWidth = 2;
      const cx = (t - x0) * px; g.beginPath(); g.moveTo(cx, 0); g.lineTo(cx, H); g.stroke();
    };
    return wrap;
  }
  async function detectMelody(s) {
    const hasVocals = s.stems && s.stems.status === 'done' && s.stems.names.includes('vocals');
    const b = await blobs.get(s.id + (hasVocals ? ':stem:vocals' : ':original'));
    if (!b) { toast('No hay audio'); return; }
    const stop = toast('Transcribiendo la melodía…', { icon: 'pianoroll', ms: 120000 });
    try {
      const { samples } = await decodeForAnalysis(b);
      const r = await runWorker({ type: 'melody', samples, sr: 22050, mix: !hasVocals }, [samples.buffer]);
      const f = await songsDB.get(s.id); f.melody = r.notes; await songsDB.put(f); refreshSong(f); stop(); renderBody();
    } catch (e) { stop(); toast('Error: ' + e.message, { icon: 'warn' }); }
  }

  /* ---------- Hojas: metrónomo, tono, menú ---------- */
  function metroSheet() {
    if (ad) { tempoLinkSheet(); return; }
    const st = player.state, a = getSong().analysis;
    const base = a && a.bpm ? Math.round(a.bpm) : null;
    const sw = h('label.switch', h('input', { type: 'checkbox', checked: st.metro.on, onchange: e => { player.setMetro({ on: e.target.checked }); paintTransport(); } }), h('span.sw-track'), h('span.sw-knob'));
    const vol = slider({ min: 0, max: 1, step: .01, value: st.metro.vol, onInput: v => player.setMetro({ vol: v }) });
    const pan = slider({ min: -1, max: 1, step: .05, value: st.metro.pan, onInput: v => player.setMetro({ pan: v }) });
    const sub = segmented([{ value: .5, label: '0.5x' }, { value: 1, label: '1x' }, { value: 2, label: '2x' }], st.metro.sub, v => player.setMetro({ sub: v }), 'flush lg');
    const content = h('div.pad',
      h('div.flex', { style: 'gap:16px' }, h('div.grow', h('div.small.muted', 'Volumen'), vol), h('div', { style: 'width:110px' }, h('div.small.muted', 'I · D'), pan)),
      h('div.small.muted.mt-12', 'Subdivisión'), h('div.mt-8', sub),
      h('div.divider'),
      base ? ruler({ min: Math.round(base * .5), max: Math.round(base * 1.5), value: Math.round(base * st.rate), step: 1, px: 12, major: 5, original: base, label: tempoName(Math.round(base * st.rate)), onInput: v => { player.setRate(v / base); }, onChange: v => { player.setRate(v / base); paintTransport(); } })
        : h('div', h('div.small.muted.center', 'Velocidad'), ruler({ min: 50, max: 150, value: Math.round(st.rate * 100), step: 5, px: 10, major: 2, original: 100, format: v => v + '%', label: 'Velocidad', onChange: v => player.setRate(v / 100) })),
      h('div.mt-12', h('div.small.muted', 'Cuenta inicial'), h('div.mt-8', segmented([{ value: 0, label: 'No' }, { value: 1, label: '1 compás' }, { value: 2, label: '2 compases' }], st.countIn, v => player.setCountIn(v), 'flush'))));
    const ms = sheet({ title: 'Metrónomo inteligente', size: 'medium', right: sw, content });
    const r = ms.body.querySelector('.ruler-box');
    if (r && base) { const off = player.on(() => { r.setLabel && r.setLabel(tempoName(Math.round(base * player.state.rate))); }); ms.el.addEventListener('animationend', () => {}, { once: true }); subs.push(off); }
  }
  function tempoLinkSheet() {
    sheet({ title: 'Velocidad del video', size: 'medium', content: h('div.pad', ruler({ min: 50, max: 150, value: Math.round(ad.rate * 100), step: 25, px: 30, major: 2, original: 100, format: v => v + '%', label: 'Velocidad', onChange: v => ad.setRate(v / 100) })) });
  }
  function keySheet() {
    const s = getSong();
    const k = s.analysis ? s.analysis.key : s.linkKey;
    const fmtK = t => k ? keyName((k.root + t + 12) % 12, k.mode, { short: true }) : (t > 0 ? '+' : '') + t;
    const content = h('div.pad',
      ruler({ min: -12, max: 12, value: tr(), step: 1, px: 26, major: 12, original: 0, format: fmtK, label: k ? 'Tonalidad detectada: ' + keyName(k.root, k.mode) : 'Semitonos', onChange: v => {
        if (ad) { toast('Para cambiar el tono del audio, sube el archivo. Los acordes sí se transportan.'); }
        player.setTranspose(v); paintTransport(); buildStrip(); if (tab === 'chords' || tab === 'melody') renderBody();
      } }),
      !ad && !player.canTranspose ? tip('Tu navegador no permite cambiar el tono del audio en tiempo real. Los acordes y diagramas sí se transportan.', { warn: true }) : h('p.small.muted.center.mt-8', 'Cambia el tono sin alterar la velocidad. Los acordes se transportan automáticamente.'));
    sheet({ title: 'Tono de la canción', size: 'medium', content });
  }
  function moreMenu() {
    const s = getSong(), st = player.state;
    actionSheet({ title: 'Configuración de la canción', actions: [
      !ad ? { label: 'Volver al original', icon: 'undo', onClick: () => { player.setRate(1); player.setTranspose(0); player.setLoop(null, null); paintTransport(); buildStrip(); renderBody(); } } : null,
      { label: 'Exportar y descargar', icon: 'download', onClick: () => exportMenu(s) },
      !ad ? { label: 'Cuenta inicial', icon: 'metronome', value: st.countIn ? st.countIn + ' comp.' : 'No', onClick: () => metroSheet() } : null,
      { label: 'Editar la letra', icon: 'pencil', onClick: () => editLyrics(s) },
      !ad ? { label: (st.repeat ? '✓ ' : '') + 'Reproducir en repetición', icon: 'repeat', onClick: () => player.setRepeat(!st.repeat) } : null,
      { label: 'Cambiar título y artista', icon: 'tag', onClick: async () => { await editInfo(s); const f = await songsDB.get(s.id); refreshSong(f); hdr.querySelector('.ph-t').textContent = f.title; hdr.querySelector('.ph-s').textContent = f.artist || ''; } },
      { label: 'Agregar a un apartado', icon: 'folderPlus', onClick: () => addToCollection({ title: s.title, subtitle: s.artist || 'Canción', route: 'canciones', params: { abrir: s.id }, kind: 'song' }) },
      { label: 'Información del archivo', icon: 'info', onClick: () => fileInfo(s) },
      { label: 'Eliminar canción', icon: 'trash', destructive: true, onClick: async () => { if (await confirmDialog('¿Eliminar canción?', 'Se borran el audio, las pistas y la letra.', 'Eliminar', true)) { sh.close(); player.unload(); await songsDB.del(s.id); } } },
    ] });
  }
  function exportMenu(s) {
    const st = player.state;
    actionSheet({ title: 'Exportar y descargar', actions: [
      s.source.type === 'file' ? { label: 'Audio original', icon: 'fileAudio', onClick: async () => { const b = await blobs.get(s.id + ':original'); if (b) saveFile(b, s.source.name || (s.title + '.mp3')); } } : null,
      st.mode === 'stems' ? { label: 'Todas las pistas separadas', icon: 'layers', onClick: async () => { for (const t of st.tracks) { const b = await blobs.get(s.id + ':stem:' + t.id); if (b) await saveFile(b, `${s.title} - ${t.name}.mp3`); } } } : null,
      s.source.type === 'file' ? { label: 'Mezcla actual (WAV, con tono)', icon: 'mixer', onClick: async () => { const stop = toast('Preparando la mezcla…', { icon: 'mixer', ms: 120000 }); try { const b = await exportMix(); stop(); saveFile(b, `${s.title} (mezcla${st.transpose ? ' ' + (st.transpose > 0 ? '+' : '') + st.transpose : ''}).wav`); } catch (e) { stop(); toast(e.message, { icon: 'warn' }); } } } : null,
      { label: 'Cifrado (acordes y letra)', icon: 'chords', onClick: () => { const t = chordSheet(s, tr(), songKey()); saveFile(new Blob([t.plain], { type: 'text/plain' }), s.title + ' - cifrado.txt'); } },
      s.lyrics && s.lyrics.synced ? { label: 'Letra sincronizada (.lrc)', icon: 'lyrics', onClick: () => saveFile(new Blob([toLRC(s.lyrics.synced)], { type: 'text/plain' }), s.title + '.lrc') } : null,
      s.translation ? { label: 'Traducción (.txt)', icon: 'translate', onClick: () => { const src = s.lyrics.synced ? s.lyrics.synced.map(l => l.text) : s.lyrics.plain.split('\n'); saveFile(new Blob([src.map((l, i) => l + '\n' + (s.translation.lines[i] || '')).join('\n\n')], { type: 'text/plain' }), s.title + ' - traducción.txt'); } } : null,
    ] });
  }
  function fileInfo(s) {
    const a = s.analysis;
    sheet({ title: 'Información', size: 'medium', content: h('div.group-wrap', { style: 'margin-top:6px' }, h('div.group', [
      ['Título', s.title], ['Artista', s.artist || '—'], ['Origen', s.source.type === 'file' ? s.source.name : s.source.url], ['Tamaño', s.source.size ? (s.source.size / 1048576).toFixed(1) + ' MB' : '—'],
      ['Duración', fmtTime(s.duration || T.duration)], ['Tono', a ? keyName(a.key.root, a.key.mode) : (s.linkKey ? keyName(s.linkKey.root, s.linkKey.mode) : '—')], ['Tempo', a ? a.bpm + ' BPM' : '—'], ['Afinación', a ? (a.tuning > 0 ? '+' : '') + a.tuning + ' cents' : '—'],
      ['Pistas', s.stems && s.stems.status === 'done' ? s.stems.names.map(n => STEM_INFO[n] ? STEM_INFO[n].name : n).join(', ') : 'Sin separar'],
    ].map(([k, v]) => row({ title: k, value: v, chevron: false })))) });
  }
  function refreshSong(f) { if (player.song && player.song.id === f.id) player.state.song = f; Object.assign(song, f); }

  /* ---------- Actualizaciones de tiempo ---------- */
  function onTime(force) {
    const t = T.time;
    if (!dragging) paintTime(t);
    paintStrip(t);
    if (lyricsLines.length) {
      let i = -1; for (let k = 0; k < lyricsLines.length; k++) { if (lyricsLines[k].t <= t + .15) i = k; else break; }
      if (i !== lyricIdx || force) {
        const box = body.querySelector('.lyrics');
        if (box) {
          [...box.children].forEach((p, k) => { p.classList.toggle('now', k === i); p.classList.toggle('past', k < i); });
          const el = box.children[i];
          if (el && performance.now() - userScrollT > 2500) body.scrollTo({ top: el.offsetTop - body.clientHeight * .32, behavior: force ? 'auto' : 'smooth' });
        }
        lyricIdx = i;
      }
    }
    if (gridCells.length) {
      let i = -1; for (let k = 0; k < gridCells.length; k++) { if (gridCells[k]._t <= t + .03) i = k; else break; }
      if (i !== gridIdx) { if (gridCells[gridIdx]) gridCells[gridIdx].classList.remove('now'); if (gridCells[i]) gridCells[i].classList.add('now'); gridIdx = i; }
    }
    if (curDia) {
      const list = chordsList(); let c = null; for (const x of list) { if (x.t <= t + .03) c = x; else break; }
      const ct = c && c.root != null ? transposeChord(c, tr()) : null;
      const nm = ct ? ct.root + ct.type : null;
      if (nm !== curDia.name) { curDia.name = nm; curDia.el.replaceChildren(ct ? diaFor(ct, 1.3) : h('div.muted', 'Reproduce para ver el acorde actual')); }
    }
    if (rollDraw) rollDraw(t);
  }
  subs.push(bus.on('app:hidden', () => { if (ad && ad.playing) ad.pause(); }));
  if (ad) subs.push(ad.on(kind => { if (kind === 'state' || kind === 'ready') paintTransport(); onTime(); }));
  else {
    const sigOf = st => st.mode + '|' + st.ready + '|' + st.tracks.map(t => t.id).join(',');
    let sig = sigOf(player.state);
    subs.push(player.on((st, kind) => {
      if (kind === 'time') { onTime(); return; }
      const s2 = sigOf(st);
      if (s2 !== sig) { sig = s2; if (tab === 'mix') renderBody(); }
      paintTransport(); onTime();
    }));
  }
  subs.push(bus.on('stems', d => { if (d.id === song.id && tab === 'mix') { song.stems = d.stems; renderBody(); } }));
  subs.push(bus.on('songUpdated', f => { if (f.id === song.id) { Object.assign(song, f); buildStrip(); renderBody(); drawWave(); } }));
  subs.push(bus.on('analysis', d => { if (d.id === song.id && d.done) { songsDB.get(song.id).then(f => { refreshSong(f); buildStrip(); renderBody(); requestAnimationFrame(drawWave); }); } }));
  subs.push(bus.on('notation', () => { buildStrip(); renderBody(); }));
  buildStrip(); paintTabs(); paintTransport(); renderBody();
  requestAnimationFrame(() => { drawWave(); onTime(true); });
  if (song.stems && ['queued', 'processing', 'downloading'].includes(song.stems.status)) pollJob(song.id);
}

/* =================== Selector de acordes =================== */
function chordPicker(initial, onPick) {
  let root = initial ? initial.root : 0, type = initial ? initial.type : '';
  const s = sheet({ title: 'Elegir acorde', size: 'medium' });
  const prev = h('div.center', { style: 'font-size:2em;font-weight:800;margin:4px 0 10px' });
  const paint = () => { prev.textContent = chordName({ root, type }); };
  const roots = chips([...Array(12).keys()].map(pc => ({ value: pc, label: noteName(pc, { flats: [3, 8, 10].includes(pc) }) })), root, v => { root = v; paint(); unlock(); playChord('piano', chordMidis({ root, type }, 48), { dir: 'block' }); }, { wrap: true });
  const types = chips(CHORD_TYPES.filter(t => !['13', '7#9', 'mMaj7'].includes(t.id)).map(t => ({ value: t.id, label: t.id === '' ? 'Mayor' : t.id === 'm' ? 'Menor' : t.id.replace('b5', '♭5') })), type, v => { type = v; paint(); unlock(); playChord('piano', chordMidis({ root, type }, 48), { dir: 'block' }); }, { wrap: true });
  s.setContent(h('div', prev, roots, h('div.mt-12', types), h('div.btn-row.mt-16', h('button.btn.tinted', { type: 'button', onclick: () => { s.close(); onPick(null); } }, 'Sin acorde'), h('button.btn.filled', { type: 'button', onclick: () => { s.close(); onPick({ root, type, bass: null }); } }, 'Usar'))));
  paint();
}
export { chordPicker };

/* =================== Cifrado (acordes sobre letra) =================== */
function chordSheet(song, transpose = 0, key = null) {
  const isLink = song.source && song.source.type === 'link';
  const list = (isLink ? (song.linkChords || []).slice().sort((a, b) => a.t - b.t) : (song.analysis && song.analysis.chords) || []).filter(c => c.root != null);
  const nm = c => chordName(transposeChord(c, transpose), { key }).replace(/♯/g, '#').replace(/♭/g, 'b');
  const head = `${song.title}${song.artist ? ' — ' + song.artist : ''}${key ? '\nTono: ' + keyName(key.root, key.mode) : ''}${song.analysis && song.analysis.bpm ? ' · ' + Math.round(song.analysis.bpm) + ' BPM' : ''}\n`;
  const esc = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
  let plain = head + '\n', html = `<div class="sh">${esc(head).replace(/\n/g, '<br>')}</div>`, chordpro = `{title: ${song.title}}\n${song.artist ? `{artist: ${song.artist}}\n` : ''}${key ? `{key: ${nm({ root: key.root, type: key.mode === 'minor' ? 'm' : '' })}}\n` : ''}\n`;
  const lines = song.lyrics && song.lyrics.synced;
  if (lines && list.length) {
    let ci = 0;
    for (let i = 0; i < lines.length; i++) {
      const t0 = lines[i].t, t1 = lines[i + 1] ? lines[i + 1].t : t0 + 8;
      const text = lines[i].text || '';
      const inLine = [];
      while (ci < list.length && list[ci].t < t1 - .05) { if (list[ci].t >= t0 - .25 || (inLine.length === 0 && i === 0)) inLine.push(list[ci]); ci++; }
      if (!text && !inLine.length) continue;
      let cl = '', pro = text;
      const L = Math.max(text.length, 1);
      const placed = inLine.map(c => ({ c, pos: Math.max(0, Math.min(L - 1, Math.round((c.t - t0) / (t1 - t0) * L))) }));
      for (const p of placed) { const name = nm(p.c); const pos = Math.max(p.pos, cl.length ? cl.length + 1 : 0); cl = cl.padEnd(pos, ' ') + name; }
      [...placed].reverse().forEach(p => { pro = pro.slice(0, p.pos) + '[' + nm(p.c) + ']' + pro.slice(p.pos); });
      if (cl) { plain += cl + '\n'; html += `<span class="cl">${esc(cl)}</span>\n`; }
      plain += text + '\n'; html += esc(text) + '\n'; chordpro += pro + '\n';
    }
  } else if (list.length) {
    const beats = song.analysis && song.analysis.beats;
    const bars = [];
    if (beats) { const off = song.analysis.downbeat || 0; for (let b = -off; b < beats.length; b += 4) { const t = beats[Math.max(0, b)]; let c = null; for (const x of list) { if (x.t <= t + .02) c = x; else break; } bars.push(c ? nm(c) : '-'); } }
    else list.forEach(c => bars.push(nm(c)));
    for (let i = 0; i < bars.length; i += 4) { const ln = '| ' + bars.slice(i, i + 4).map(b => b.padEnd(6)).join('| ') + '|'; plain += ln + '\n'; html += `<span class="cl">${esc(ln)}</span>\n`; chordpro += ln + '\n'; }
  } else { plain += '(sin acordes)\n'; html += '(sin acordes)'; }
  return { plain, html, chordpro };
}
