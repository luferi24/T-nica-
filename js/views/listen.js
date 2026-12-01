// Pantalla «Reconocer canción», al estilo Shazam: empieza a escuchar al abrir, responde en cuanto la encuentra
// (normalmente en 3 a 7 segundos), muestra portada, letra en vivo sincronizada, vista previa y enlaces,
// y además el tono, el tempo y los acordes que se escucharon.
import { h, ic, sheet, toast, confirmDialog } from '../ui.js';
import { settings, freeNotes, bus } from '../store.js';
import { keyName, chordName } from '../theory.js';
import { openStream, prep, assess, analyze, progression, toWav, identify, enrich, findLyrics, recognitionConfigured } from '../listen.js';

const ATTEMPTS = [3.5, 7, 11];   // segundos en que se intenta identificar
const MAX = 12.5;                 // tope de escucha
const ANALYZE_SECS = 10;          // audio que se usa para tono, tempo y acordes
const HIST = 'tonica.recog';
const hist = { list() { try { return JSON.parse(localStorage.getItem(HIST) || '[]'); } catch (e) { return []; } }, save(l) { try { localStorage.setItem(HIST, JSON.stringify(l.slice(0, 60))); } catch (e) { /* lleno */ } } };
const ago = t => { const s = (Date.now() - t) / 1000; return s < 3600 ? 'hace ' + Math.max(1, Math.round(s / 60)) + ' min' : s < 86400 ? 'hace ' + Math.round(s / 3600) + ' h' : new Date(t).toLocaleDateString('es', { day: 'numeric', month: 'short' }); };
const mmss = s => Math.floor(s / 60) + ':' + String(Math.floor(s % 60)).padStart(2, '0');

export function openRecognizer({ autoStart = true } = {}) {
  let session = 0, rec = null, abort = null, audio = null, lyricTimer = 0, closed = false;
  const s = sheet({ title: '', size: 'full', className: 'rec-sheet', onClose: () => { closed = true; stopAll(); } });
  const root = h('div.rec-root');
  s.setContent(root);
  function stopAll() { session++; if (rec) rec.stop(); rec = null; if (abort) abort.abort(); abort = null; if (audio) { audio.pause(); audio = null; } clearInterval(lyricTimer); }
  const offHidden = bus.on('app:hidden', () => { if (closed) { offHidden(); return; } stopAll(); idle(); });

  /* ---------- Pantalla inicial / escuchando ---------- */
  const orb = h('button.rec-orb', { type: 'button', 'aria-label': 'Escuchar' }, h('span.rec-core', ic('waveform2')));
  const status = h('div.rec-status'), sub = h('div.rec-sub');
  function setMode(m) { s.el.dataset.rec = m; }
  function idle() {
    setMode('idle'); clearInterval(lyricTimer); s.el.style.removeProperty('--art');
    status.textContent = 'Toca para escuchar'; sub.textContent = 'Reconoce lo que suena a tu alrededor';
    orb.onclick = () => listen();
    const items = hist.list();
    root.replaceChildren(h('div.rec-center', orb, status, sub),
      recognitionConfigured() ? null : h('div.rec-setup', ic('info'), h('div', h('b', 'Para saber el nombre de la canción'), h('div', 'activa el reconocimiento en Ajustes › Reconocer canciones. Sin eso, Tónica igual te dice el tono, el tempo y los acordes.')), h('button.btn.sm.rec-glassbtn', { type: 'button', onclick: async () => { s.close(); (await import('./settings.js')).openSettings('recognize'); } }, 'Activar')),
      items.length ? h('div.rec-hist', h('div.rec-hist-h', h('span', 'Tus reconocimientos'), h('button.btn.plain.sm.rec-clear', { type: 'button', onclick: async () => { if (await confirmDialog('¿Borrar el historial?', 'Se quitan todas las canciones reconocidas.', 'Borrar', true)) { hist.save([]); idle(); } } }, 'Borrar')),
        ...items.slice(0, 20).map(it => h('button.rec-hrow', { type: 'button', onclick: () => showResult(it, null, { fromHistory: true }) },
          it.art ? h('img', { src: it.art, alt: '', loading: 'lazy', referrerpolicy: 'no-referrer' }) : h('span.rec-hph', ic('note')),
          h('div.rec-hmeta', h('div.rec-ht', it.title || 'Canción'), h('div.rec-hs', [it.artist, it.key, ago(it.at)].filter(Boolean).join(' · '))), ic('chevR')))) : null);
  }

  /* ---------- Escuchar ---------- */
  async function listen(force = false) {
    stopAll(); const my = ++session;
    setMode('listening'); status.textContent = 'Escuchando…'; sub.textContent = 'Acerca el teléfono a la música';
    orb.onclick = () => { stopAll(); idle(); };
    root.replaceChildren(h('div.rec-center', orb, status, sub, h('button.btn.sm.rec-glassbtn.mt-16', { type: 'button', onclick: () => { stopAll(); idle(); } }, 'Cancelar')));
    try {
      rec = await openStream({ onLevel: v => orb.style.setProperty('--lvl', Math.min(1, Math.sqrt(v) * 3.4).toFixed(3)) });
    } catch (e) { setMode('error'); status.textContent = 'No pude usar el micrófono'; sub.textContent = 'Revisa el permiso del micrófono en Ajustes del iPhone.'; orb.onclick = () => listen(); root.replaceChildren(h('div.rec-center', orb, status, sub)); return; }
    // en iPhone el audio solo arranca con un toque: si no llega nada, se pide tocar el botón
    setTimeout(() => { if (session === my && rec && rec.seconds === 0) { stopAll(); idle(); status.textContent = 'Toca para empezar'; sub.textContent = 'El iPhone pide un toque para usar el micrófono'; } }, 1600);
    const configured = recognitionConfigured();
    let next = 0, inflight = null, found = null, sent = 0, skipped = { quiet: 0, noisy: 0 }, lastErr = null;
    abort = new AbortController();
    const sleep = ms => new Promise(r => setTimeout(r, ms));
    while (session === my) {
      const t = rec.seconds;
      if (found) break;
      if (configured && !inflight && next < ATTEMPTS.length && t >= ATTEMPTS[next]) {
        const k = next++;
        const from = k === 0 ? .25 : Math.max(0, t - (k === 1 ? 6.5 : 9)), to = t;
        const x = await prep(rec.slice(from, to), rec.sr);
        if (session !== my) return;
        const q = force ? { verdict: 'ok' } : assess(x);
        if (q.verdict !== 'ok') { skipped[q.verdict]++; sub.textContent = q.verdict === 'noisy' ? 'Hay ruido… sigo intentando' : 'Casi no se escucha… acércate a la música'; }
        else {
          sent++; const wall = rec.wallAt(from), dur = (to - from);
          if (sent === 1) { status.textContent = 'Buscando…'; sub.textContent = 'Comparando con millones de canciones'; } else { status.textContent = 'Sigo escuchando…'; sub.textContent = 'Un poco más'; }
          inflight = identify(toWav(x), abort.signal).then(r => { inflight = null; if (r.found && !found) { found = r; found._wall = wall + (r.anchor === 'end' ? dur * 1000 : 0); } }, e => { inflight = null; if (e.name !== 'AbortError') lastErr = e; });
        }
      }
      if (t >= MAX && !inflight) break;
      // si las dos primeras escuchas fueron solo ruido o silencio, no hace falta seguir: se avisa antes
      if (!force && configured && !sent && !inflight && next >= 2 && skipped.quiet + skipped.noisy >= 2 && t >= 7.6) break;
      if (!configured && t >= ANALYZE_SECS) break;
      await sleep(80);
    }
    if (session !== my) return;
    // ---- resultado
    if (found) {
      const r = await enrich(found);
      if (session !== my) return;
      showResult(r, my, { analyzing: true });
      // sigue escuchando unos segundos más (sin que se note) para el tono, el tempo y los acordes
      while (session === my && rec && rec.seconds < ANALYZE_SECS) await sleep(100);
      if (session !== my) return;
      const x = await prep(rec.slice(Math.max(0, rec.seconds - ANALYZE_SECS)), rec.sr); rec.stop(); rec = null;
      const an = assess(x).verdict === 'ok' ? await analyze(x).catch(() => null) : null;
      if (session === my) fillHeard(an, r);
      return;
    }
    const x = await prep(rec.slice(Math.max(0, rec.seconds - ANALYZE_SECS)), rec.sr); rec.stop(); rec = null;
    if (session !== my) return;
    const q = force ? { verdict: 'ok' } : assess(x);
    if (q.verdict !== 'ok' && (!configured || sent === 0)) {
      setMode(q.verdict); orb.onclick = () => listen();
      status.textContent = q.verdict === 'noisy' ? 'Hay mucho ruido alrededor' : 'No escucho música';
      sub.textContent = q.verdict === 'noisy' ? 'Para no darte un resultado equivocado, inténtalo más cerca de la música o en un momento más tranquilo.' : 'Sube el volumen o acerca el teléfono a la fuente.';
      root.replaceChildren(h('div.rec-center', orb, status, sub), h('div.rec-actions', h('button.btn.block.rec-whitebtn', { type: 'button', onclick: () => listen() }, ic('refresh'), 'Escuchar otra vez'), h('button.btn.plain.block.rec-link', { type: 'button', onclick: () => listen(true) }, 'Analizar de todos modos')));
      return;
    }
    setMode('working'); status.textContent = 'Analizando…'; sub.textContent = 'Escuchando el tono, el tempo y los acordes';
    root.replaceChildren(h('div.rec-center', orb, status, sub));
    const an = await analyze(x).catch(() => null);
    if (session !== my) return;
    showNotFound(an, { configured, lastErr });
  }

  /* ---------- Resultado (estilo Shazam) ---------- */
  let heardBox = null, current = null;
  function showResult(r, my, { analyzing = false, fromHistory = false } = {}) {
    current = r; clearInterval(lyricTimer);
    setMode('found');
    if (r.art) s.el.style.setProperty('--art', `url("${r.art}")`); else s.el.style.removeProperty('--art');
    const play = h('button.rec-playbtn', { type: 'button', 'aria-label': 'Vista previa', hidden: !r.preview, onclick: () => {
      if (!audio) { audio = new Audio(r.preview); audio.onended = () => play.classList.remove('on'); }
      if (audio.paused) { audio.play().catch(() => toast('No se pudo reproducir la vista previa', { icon: 'warn' })); play.classList.add('on'); } else { audio.pause(); play.classList.remove('on'); }
      play.replaceChildren(ic(audio && !audio.paused ? 'pause' : 'play'));
    } }, ic('play'));
    const links = [['Apple Music', r.links && r.links.apple, 'note'], ['Spotify', r.links && r.links.spotify, 'link'], ['Más', r.links && r.links.songlink, 'share']].filter(([, u]) => u);
    const lyr = h('div.rec-lyr', h('div.rec-lyr-h', 'Letra'), h('div.rec-lyr-body.muted', 'Buscando la letra…'));
    heardBox = h('div.rec-card', h('div.rec-card-h', 'Lo que escuché'), h('div.rec-heard', analyzing ? h('div.rec-wait', h('i.rec-dot'), 'Escuchando el tono y los acordes…') : null));
    root.replaceChildren(
      h('div.rec-hero',
        h('div.rec-artwrap', r.art ? h('img.rec-artbig', { src: r.art, alt: '', referrerpolicy: 'no-referrer' }) : h('div.rec-artbig.ph', ic('note')), play),
        h('div.rec-title2', r.title), h('div.rec-artist2', r.artist),
        h('div.rec-album2', [r.album, r.year].filter(Boolean).join(' · ')),
        links.length ? h('div.rec-links2', links.map(([t, u, i]) => h('a.rec-pill', { href: u, target: '_blank', rel: 'noopener' }, ic(i), t))) : null),
      lyr, heardBox,
      h('div.rec-actions',
        h('button.btn.block.rec-whitebtn', { type: 'button', onclick: () => saveToFree(r) }, ic('notebook'), 'Guardar en Zona libre'),
        h('button.btn.block.rec-glassbtn', { type: 'button', onclick: () => listen() }, ic('waveform2'), 'Reconocer otra'),
        fromHistory ? h('button.btn.plain.block.rec-link', { type: 'button', onclick: () => { hist.save(hist.list().filter(x => x.id !== r.id)); idle(); } }, 'Quitar del historial') : h('button.btn.plain.block.rec-link', { type: 'button', onclick: () => { stopAll(); idle(); } }, 'Ver historial')),
      h('div.rec-by', 'Reconocida con ' + (r.provider || 'Tónica')));
    if (!fromHistory) { const it = { id: 'r' + Date.now().toString(36), at: Date.now(), title: r.title, artist: r.artist, album: r.album, year: r.year, art: r.art, preview: r.preview, links: r.links, provider: r.provider, duration: r.duration }; r.id = it.id; hist.save([it, ...hist.list().filter(x => !(x.title === it.title && x.artist === it.artist))]); }
    if (fromHistory) fillHeard({ fromHist: true }, r);
    // letra: en vivo si la canción sigue sonando y hay letra sincronizada de la misma versión
    findLyrics(r.title, r.artist, r.duration).then(L => {
      if (current !== r) return;
      r._plain = L.plain;
      const body = lyr.querySelector('.rec-lyr-body');
      const live = !fromHistory && L.synced && L.synced.length && r.pos != null && r._wall;
      if (live) {
        let offset = 0;
        const posNow = () => r.pos + (performance.now() - r._wall) / 1000 + offset;
        const lines = L.synced.filter(l => l.text);
        const list = h('div.rec-live', lines.map(l => h('div.rec-ll', l.text)));
        const clock = h('span.rec-clock.tnum');
        lyr.replaceChildren(h('div.rec-lyr-h', h('span', h('i.rec-livedot'), 'Letra en vivo'), h('span.rec-sync', h('button', { type: 'button', 'aria-label': 'Atrasar letra', onclick: () => { offset -= .5; } }, '−'), clock, h('button', { type: 'button', 'aria-label': 'Adelantar letra', onclick: () => { offset += .5; } }, '+'))), list);
        let curI = -2;
        const tick = () => {
          const p = posNow(); clock.textContent = mmss(Math.max(0, p));
          let i = -1; for (let k = 0; k < lines.length; k++) { if (lines[k].t <= p + .15) i = k; else break; }
          if (i !== curI) {
            curI = i; const els = list.children;
            for (let k = 0; k < els.length; k++) els[k].className = 'rec-ll' + (k === i ? ' now' : k < i ? ' past' : '');
            const el = els[Math.max(0, i)]; if (el) list.scrollTo({ top: el.offsetTop - list.clientHeight * .32, behavior: 'smooth' });
          }
          if (r.duration && p > r.duration + 5) { clearInterval(lyricTimer); }
        };
        tick(); lyricTimer = setInterval(tick, 150);
      } else if (L.plain || (L.synced && L.synced.length)) {
        const txt = L.plain || L.synced.map(l => l.text).join('\n');
        body.classList.remove('muted'); body.replaceChildren(h('pre.rec-plain', txt));
      } else body.textContent = 'No encontré la letra de esta canción.';
    });
  }
  function fillHeard(an, r) {
    if (!heardBox) return;
    const box = heardBox.querySelector('.rec-heard');
    const notation = settings.get('notation');
    let key = r.key || null, bpm = r.bpm || null, prog = r.prog || [];
    if (an && !an.fromHist) {
      const confident = an.key && an.key.score >= .55;
      key = confident ? keyName(an.key.root, an.key.mode, { notation }) : null;
      r.keyShort = confident ? keyName(an.key.root, an.key.mode, { notation, short: true }) : '';
      bpm = an.bpm ? Math.round(an.bpm) : null;
      prog = confident ? progression(an.chords).map(c => chordName(c, { key: an.key, notation })) : [];
      r.key = key; r.bpm = bpm; r.prog = prog;
      const l = hist.list(); const it = l.find(x => x.id === r.id); if (it) { Object.assign(it, { key, keyShort: r.keyShort, bpm, prog }); hist.save(l); }
    }
    const facts = [key && ['Tono', key], bpm && ['Tempo', '≈ ' + bpm + ' BPM']].filter(Boolean);
    box.replaceChildren(
      facts.length ? h('div.rec-facts2', facts.map(([k, v]) => h('div.rec-fact', h('small', k), h('b', v)))) : h('div.rec-mutedtxt', 'No se distinguió bien el tono (prueba más cerca de la música).'),
      prog.length ? h('div.rec-prog2', prog.map(c => h('span', c))) : null);
  }
  function showNotFound(an, { configured, lastErr }) {
    setMode('notfound'); orb.onclick = () => listen();
    status.textContent = configured ? 'No la encontré' : 'Esto es lo que escuché';
    sub.textContent = configured ? (lastErr ? lastErr.message : 'Puede que no esté en el catálogo o que sea una versión en vivo distinta.') : 'Para saber el nombre, activa el reconocimiento en Ajustes.';
    heardBox = h('div.rec-card', h('div.rec-card-h', 'Lo que escuché'), h('div.rec-heard'));
    const r = { title: 'Canción reconocida', artist: '' };
    root.replaceChildren(h('div.rec-center.compact', orb, status, sub), heardBox,
      h('div.rec-actions', h('button.btn.block.rec-whitebtn', { type: 'button', onclick: () => listen() }, ic('refresh'), 'Escuchar otra vez'), h('button.btn.block.rec-glassbtn', { type: 'button', onclick: () => saveToFree(r) }, ic('notebook'), 'Guardar en Zona libre')),
      configured ? null : h('div.rec-setup', ic('info'), h('div', h('b', 'El nombre de la canción'), h('div', 'necesita un catálogo de canciones: agrega tu clave de AudD o ACRCloud. Tono, tempo y acordes ya funcionan sin clave.')), h('button.btn.sm.rec-whitebtn', { type: 'button', onclick: async () => { s.close(); (await import('./settings.js')).openSettings('recognize'); } }, 'Activar')));
    fillHeard(an, r);
  }
  async function saveToFree(r) {
    let lyrics = r._plain || '';
    if (!lyrics && r.artist) { try { lyrics = (await findLyrics(r.title, r.artist, r.duration)).plain; } catch (e) { /* sin letra */ } }
    const n = freeNotes.create({ title: r.title || 'Canción reconocida', artist: r.artist || '', key: r.keyShort || '', bpm: r.bpm ? String(r.bpm) : '', chords: (r.prog || []).join('  '), lyrics });
    s.close();
    const nav = window.tonicaNav;
    await nav.go('canciones/libre'); nav.push('canciones/libre/' + n.id);
    toast('Guardada en tu Zona libre', { icon: 'notebook' });
  }

  idle();
  if (autoStart) listen();
  return s;
}
