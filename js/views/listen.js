// Pantalla «Reconocer canción»: un botón, escucha 10 s y muestra qué suena, en qué tono, a qué tempo y con qué acordes.
import { h, ic, sheet, toast, tip } from '../ui.js';
import { settings, freeNotes } from '../store.js';
import { keyName, chordName } from '../theory.js';
import { searchLyrics } from '../services.js';
import { capture, resample, assess, analyze, progression, toWav, identify, recognitionConfigured } from '../listen.js';

const SECONDS = 10;
export function openRecognizer() {
  let state = 'idle', cancel = false, last = null;
  const s = sheet({ title: 'Reconocer canción', size: 'large', onClose: () => { cancel = true; } });
  const ring = h('div.rec-ring');
  const orb = h('button.rec-orb', { type: 'button', 'aria-label': 'Escuchar', onclick: () => (state === 'listening' ? (cancel = true) : listen()) }, ring, h('span.rec-core', ic('waveform2')));
  const status = h('div.rec-status', 'Toca para escuchar');
  const sub = h('div.rec-sub', 'Acerca el teléfono a la música. Tónica escucha 10 segundos.');
  const result = h('div.rec-result');
  const stage = h('div.rec-stage', orb, status, sub);
  s.setContent(h('div.pad.rec-wrap', stage, result));
  const setState = (st, text, small) => { state = st; s.el.dataset.rec = st; status.textContent = text; if (small != null) sub.textContent = small; };

  async function listen(force = false) {
    cancel = false; result.replaceChildren();
    setState('listening', 'Escuchando…', 'Mantén el teléfono cerca de donde suena la música');
    let cap;
    try {
      cap = await capture({
        seconds: SECONDS, cancelled: () => cancel,
        onLevel: v => orb.style.setProperty('--lvl', Math.min(1, Math.sqrt(v) * 3.2).toFixed(3)),
        onProgress: p => { ring.style.setProperty('--p', (p * 100).toFixed(1) + '%'); status.textContent = 'Escuchando… ' + Math.max(1, Math.ceil(SECONDS * (1 - p))) + ' s'; },
      });
    } catch (e) {
      if (e.message === 'cancelado') { setState('idle', 'Toca para escuchar', 'Acerca el teléfono a la música. Tónica escucha 10 segundos.'); return; }
      setState('error', 'No pude usar el micrófono', e.message || 'Revisa el permiso del micrófono en Ajustes del iPhone.'); return;
    } finally { orb.style.setProperty('--lvl', 0); ring.style.setProperty('--p', '0%'); }
    setState('working', 'Analizando…', 'Revisando que se escuche bien la música');
    const x = await resample(cap.samples, cap.sr, 22050);
    const q = assess(x, 22050);
    if (q.verdict === 'quiet' && !force) { setState('quiet', 'No escucho música', 'Sube el volumen o acerca el teléfono a la fuente.'); actions(true); return; }
    if (q.verdict === 'noisy' && !force) { setState('noisy', 'Hay mucho ruido alrededor', 'Para no darte un resultado equivocado, mejor inténtalo más cerca de la música o en un momento más tranquilo.'); actions(true); return; }
    const wav = toWav(x, 22050);
    setState('working', 'Analizando…', recognitionConfigured() ? 'Buscando la canción y escuchando el tono y los acordes' : 'Escuchando el tono, el tempo y los acordes');
    const [an, id] = await Promise.all([
      analyze(x).catch(() => null),
      identify(wav).catch(e => ({ configured: true, found: false, error: e.message })),
    ]);
    last = { an, id, q };
    show(an, id);
  }

  function show(an, id) {
    const notation = settings.get('notation');
    const confident = an && an.key && an.key.score >= .55;
    const keyTxt = confident ? keyName(an.key.root, an.key.mode, { notation }) : null;
    const keyShort = confident ? keyName(an.key.root, an.key.mode, { notation, short: true }) : '';
    const prog = an ? progression(an.chords).map(c => chordName(c, { key: an.key, notation })) : [];
    const bpm = an && an.bpm ? Math.round(an.bpm) : null;
    const found = id && id.found;
    setState('done', found ? '¡La encontré!' : 'Esto es lo que escuché', found ? '' : (id && id.configured === false ? 'Para saber el nombre de la canción, activa el reconocimiento en Ajustes.' : id && id.error ? id.error : 'No la encontré en el catálogo, pero aquí tienes lo que suena.'));
    const card = [];
    if (found) {
      const links = [['Spotify', id.links.spotify], ['Apple Music', id.links.apple], ['Más opciones', id.links.songlink]].filter(([, u]) => u);
      card.push(h('div.rec-song',
        id.art ? h('img.rec-art', { src: id.art, alt: '', referrerpolicy: 'no-referrer' }) : h('div.rec-art.ph', ic('note')),
        h('div.rec-meta', h('div.rec-title', id.title), h('div.rec-artist', id.artist), h('div.rec-album', [id.album, id.year].filter(Boolean).join(' · ')))),
        links.length ? h('div.rec-links', links.map(([t, u]) => h('a.chip.sm', { href: u, target: '_blank', rel: 'noopener' }, ic('link'), t))) : null);
    }
    const facts = [];
    if (keyTxt) facts.push(['Tono', keyTxt]);
    if (bpm) facts.push(['Tempo', '≈ ' + bpm + ' BPM']);
    if (an && Math.abs(an.tuning || 0) >= 15) facts.push(['Afinación', (an.tuning > 0 ? '+' : '') + an.tuning + ' cents']);
    card.push(h('div.rec-facts',
      h('div.rec-h', 'Lo que escuché'),
      facts.length ? h('div.lr-chips', facts.map(([k, v]) => h('span.lr-chip', h('small', k), v))) : h('div.small.muted', 'No se distingue bien el tono; prueba más cerca de la música.'),
      prog.length && confident ? h('div', h('div.rec-sub2', 'Progresión'), h('div.rec-prog', prog.map(c => h('span.rec-chord', c)))) : null));
    const lyricsBox = h('div.rec-lyrics');
    const btns = h('div.stack',
      found ? h('button.btn.tinted.block', { type: 'button', onclick: async e => { const b = e.currentTarget; b.disabled = true; try { const r = await searchLyrics({ title: id.title, artist: id.artist }); const best = r.find(x => x.plain) || r[0]; lyricsBox.replaceChildren(best && best.plain ? h('pre.lr-pre.lr-notes', best.plain) : h('div.small.muted', 'No encontré la letra.')); } catch (er) { lyricsBox.replaceChildren(h('div.small.muted', er.message)); } b.disabled = false; } }, ic('lyrics'), 'Ver letra') : null,
      h('button.btn.filled.block', { type: 'button', onclick: () => saveToFree(id, { keyShort, bpm, prog, notation }) }, ic('notebook'), 'Guardar en Zona libre'));
    result.replaceChildren(...card, btns, lyricsBox,
      id && id.configured === false ? h('div.mt-12', tip('El tono, el tempo y los acordes se calculan en tu teléfono. Para saber <b>el nombre</b> de la canción hace falta un catálogo de canciones: agrega tu clave de AudD en Ajustes › Reconocer canciones.', { icon: 'info' })) : null,
      h('button.btn.block.mt-12', { type: 'button', onclick: () => listen() }, ic('refresh'), 'Escuchar otra vez'));
  }
  function actions(canForce) {
    result.replaceChildren(h('div.stack',
      h('button.btn.filled.block', { type: 'button', onclick: () => listen() }, ic('refresh'), 'Escuchar otra vez'),
      canForce ? h('button.btn.plain.block', { type: 'button', onclick: () => listen(true) }, 'Analizar de todos modos') : null));
  }
  async function saveToFree(id, { keyShort, bpm, prog }) {
    const found = id && id.found;
    let lyrics = '';
    if (found) { try { const r = await searchLyrics({ title: id.title, artist: id.artist }); const best = r.find(x => x.plain); if (best) lyrics = best.plain; } catch (e) { /* sin letra */ } }
    const n = freeNotes.create({ title: found ? id.title : 'Canción reconocida', artist: found ? id.artist : '', key: keyShort, bpm: bpm ? String(bpm) : '', chords: prog.length ? prog.join('  ') : '', lyrics });
    s.close();
    const nav = window.tonicaNav;
    await nav.go('canciones/libre'); nav.push('canciones/libre/' + n.id);
    toast('Guardada en tu Zona libre', { icon: 'notebook' });
  }
  return s;
}
