// Tónica — arranque, navegación por pestañas (pilas estilo iOS), barra flotante y mini reproductor.
import { h, ic, toast, closeAllSheets, $, dragGhost } from './ui.js';
import { settings, bus, progress, requestPersistence } from './store.js';
import { unlock, metronome, engine, mic } from './audio.js';
import { artFor, grain } from './backgrounds.js';
import { mountAmbient, paintAmbient } from './ambient.js';

export const TABS = [
  { id: 'inicio', label: 'Inicio', icon: 'home' },
  { id: 'aprender', label: 'Aprender', icon: 'learn' },
  { id: 'afinar', label: 'Afinar', icon: 'tune' },
  { id: 'canciones', label: 'Canciones', icon: 'songs' },
  { id: 'estudio', label: 'Estudio', icon: 'studio' },
];

const V = {
  home: () => import('./views/home.js'),
  learn: () => import('./views/learn.js'),
  tune: () => import('./views/tune.js'),
  songs: () => import('./views/songs.js'),
  studio: () => import('./views/studio.js'),
  libre: () => import('./views/libre.js'),
};
const ROUTES = [
  { p: 'inicio', load: () => V.home().then(m => m.homePage) },
  { p: 'inicio/apartado/:id', parent: () => 'inicio', load: () => V.home().then(m => m.collectionPage) },
  { p: 'aprender', load: () => V.learn().then(m => m.catalogPage) },
  { p: 'aprender/estilo/:id', parent: () => 'aprender', load: () => V.learn().then(m => m.stylePage) },
  { p: 'aprender/teoria/:id', parent: () => 'aprender', load: () => V.learn().then(m => m.theoryPage) },
  { p: 'aprender/oido/:id', parent: () => 'aprender', load: () => V.learn().then(m => m.earPage) },
  { p: 'aprender/:inst', parent: () => 'aprender', load: () => V.learn().then(m => m.instrumentPage) },
  { p: 'aprender/:inst/leccion/:id', parent: p => 'aprender/' + p.inst, load: () => V.learn().then(m => m.lessonPage) },
  { p: 'aprender/:inst/:tool', parent: p => 'aprender/' + p.inst, load: () => V.learn().then(m => m.toolPage) },
  { p: 'afinar', load: () => V.tune().then(m => m.tunePage) },
  { p: 'canciones', load: () => V.songs().then(m => m.libraryPage) },
  { p: 'canciones/libre', parent: () => 'canciones', load: () => V.libre().then(m => m.freeListPage) },
  { p: 'canciones/libre/:id', parent: () => 'canciones/libre', load: () => V.libre().then(m => m.freeEditPage) },
  { p: 'estudio', load: () => V.studio().then(m => m.studioPage) },
  { p: 'estudio/proyecto/:id', parent: () => 'estudio', load: () => V.studio().then(m => m.projectPage) },
];
function match(path) {
  const segs = path.split('/');
  for (const r of ROUTES) {
    const ps = r.p.split('/');
    if (ps.length !== segs.length) continue;
    const params = {}; let ok = true;
    for (let i = 0; i < ps.length; i++) {
      if (ps[i].startsWith(':')) params[ps[i].slice(1)] = decodeURIComponent(segs[i]);
      else if (ps[i] !== segs[i]) { ok = false; break; }
    }
    if (ok) return { route: r, params };
  }
  return null;
}

/* ---------- Estado de navegación ---------- */
const state = { tab: null, stacks: {}, views: {} };
const stage = () => document.getElementById('stage');

/** Andamiaje de página: barra de navegación + título grande + contenido desplazable. */
export function scaffold({ title = '', large = true, grouped = false, actions = [], avatar = false, noDock = false, sub, scrollTitle = false } = {}) {
  const back = h('button.nav-back', { type: 'button', 'aria-label': 'Atrás', onclick: () => nav.back() }, ic('chevL'), h('span', 'Atrás'));
  back.hidden = true;
  const navTitle = h('div.nav-title', title);
  const navbar = h('header.navbar', back, navTitle, h('div.spacer'), ...actions);
  const body = h('div.page-body');
  const lt = large ? h('div.large-title', h('div', h('h1', title), sub ? h('div.lt-sub', sub) : null), avatar ? avatarBtn() : null) : null;
  const scroller = h('div.scroller', lt, body);
  const el = h('section.page' + (grouped ? '.grouped' : '') + (noDock ? '.no-dock' : ''), navbar, scroller);
  if (!large && !scrollTitle) navbar.classList.add('always');
  let lastY = 0;
  scroller.addEventListener('scroll', () => {
    const y = scroller.scrollTop;
    el.classList.toggle('scrolled', y > (large ? 38 : scrollTitle ? 240 : 2));
    const dy = y - lastY;
    if (Math.abs(dy) > 6) { setDockCollapsed(dy > 0 && y > 120); lastY = y; }
  }, { passive: true });
  return {
    el, body, navbar, scroller, back,
    setTitle(t) { navTitle.textContent = t; const h1 = lt && lt.querySelector('h1'); if (h1) h1.textContent = t; },
  };
}
function avatarBtn() {
  return h('button.avatar', { type: 'button', 'aria-label': 'Ajustes', onclick: () => openSettings() }, ic('person'));
}

async function build(path, params = {}) {
  const m = match(path);
  if (!m) return null;
  const factory = await m.route.load();
  const p = { ...m.params, ...params };
  const page = await factory(p, nav);
  page.path = path; page.params = p; page.route = m.route;
  return page;
}
function chainFor(path) {
  const chain = [];
  let cur = path, guard = 0;
  while (cur && guard++ < 6) {
    const m = match(cur); if (!m) break;
    chain.unshift(cur);
    cur = m.route.parent ? m.route.parent(m.params) : null;
  }
  return chain;
}
function tabView(tab) {
  if (!state.views[tab]) {
    const v = h('div.tabview', { dataset: { tab } }); v.hidden = true;
    stage().appendChild(v); state.views[tab] = v; state.stacks[tab] = [];
  }
  return state.views[tab];
}
function setBackLabel(page, prev) {
  if (!page.back) return;
  if (prev) { page.back.hidden = false; page.back.querySelector('span').textContent = prev.title || 'Atrás'; }
  else page.back.hidden = true;
}
function show(page) { page.el.classList.remove('under'); if (!page._shown) { page._shown = true; page.onShow && page.onShow(); } recordRecent(page); }
function hide(page) { if (page._shown) { page._shown = false; page.onHide && page.onHide(); } }
function destroy(page) { try { hide(page); page.destroy && page.destroy(); } catch (e) { console.error(e); } page.el.remove(); }
function recordRecent(page) {
  if (page.recent) progress.addRecent({ ...page.recent, route: page.path, params: page.params });
  syncHash(page);
}
let lastHash = '';
function syncHash(page) {
  const q = page.params && Object.keys(page.params).filter(k => !page.path.includes(page.params[k]) && ['string', 'number'].includes(typeof page.params[k]));
  const qs = q && q.length ? '?' + q.map(k => k + '=' + encodeURIComponent(page.params[k])).join('&') : '';
  const hash = '#/' + page.path + qs;
  lastHash = hash;
  if (location.hash !== hash) history.replaceState(null, '', hash);
}

async function switchTab(tab) {
  if (!TABS.some(t => t.id === tab)) tab = 'inicio';
  const v = tabView(tab);
  if (state.tab === tab) return v;
  const prevTab = state.tab;
  if (prevTab) { state.views[prevTab].hidden = true; const st = state.stacks[prevTab]; st.length && hide(st[st.length - 1]); }
  state.tab = tab; v.hidden = false;
  paintTabs();
  const stack = state.stacks[tab];
  if (!stack.length) {
    const root = await build(tab);
    if (root) { stack.push(root); v.appendChild(root.el); root.el.classList.add('fade-in'); }
  }
  if (stack.length) show(stack[stack.length - 1]);
  setDockCollapsed(false);
  return v;
}

export const nav = {
  get tab() { return state.tab; },
  current() { const st = state.stacks[state.tab] || []; return st[st.length - 1]; },
  async go(path, params = {}) {
    dragGhost.hide();
    path = String(path || 'inicio').replace(/^#?\/?/, '').replace(/\/$/, '');
    if (path === 'ajustes') return openSettings(params.section);
    closeAllSheets();
    const tab = path.split('/')[0];
    const v = await switchTab(tab);
    const stack = state.stacks[state.tab];
    const chain = chainFor(path);
    if (!chain.length) return;
    // vaciar la pila hasta la raíz
    while (stack.length > 1) destroy(stack.pop());
    const root = stack[0];
    if (chain.length === 1) {
      if (root && root.update) root.update(params);
      if (root) { show(root); }
      return root;
    }
    root && hide(root); root && root.el.classList.add('under');
    let prev = root, last = null;
    for (let i = 1; i < chain.length; i++) {
      const isLast = i === chain.length - 1;
      const pg = await build(chain[i], isLast ? params : {});
      if (!pg) break;
      setBackLabel(pg, prev);
      stack.push(pg); v.appendChild(pg.el);
      if (!isLast) pg.el.classList.add('under');
      else pg.el.classList.add('pushing');
      prev = pg; last = pg;
    }
    if (last) { setTimeout(() => last.el.classList.remove('pushing'), 520); show(last); }
    return last;
  },
  async push(path, params = {}) {
    path = String(path).replace(/^#?\/?/, '');
    const tab = path.split('/')[0];
    if (tab !== state.tab) return nav.go(path, params);
    const stack = state.stacks[state.tab];
    const v = state.views[state.tab];
    const prev = stack[stack.length - 1];
    const pg = await build(path, params);
    if (!pg) return;
    setBackLabel(pg, prev);
    if (prev) { hide(prev); prev.el.classList.add('covered'); }
    stack.push(pg); v.appendChild(pg.el); pg.el.classList.add('pushing');
    setTimeout(() => { pg.el.classList.remove('pushing'); if (prev) { prev.el.classList.remove('covered'); prev.el.classList.add('under'); } }, 500);
    show(pg); setDockCollapsed(false);
    return pg;
  },
  back() {
    const stack = state.stacks[state.tab];
    if (!stack || stack.length < 2) return false;
    const top = stack.pop(), prev = stack[stack.length - 1];
    hide(top);
    top.el.classList.add('popping');
    prev.el.classList.remove('under', 'covered'); prev.el.classList.add('uncovered');
    setTimeout(() => { destroy(top); prev.el.classList.remove('uncovered'); }, 330);
    show(prev);
    return true;
  },
  tabRoot(tab) { return nav.go(tab); },
};
window.tonicaNav = nav;

/* ---------- Gesto: deslizar desde el borde para volver ---------- */
(function edgeSwipe() {
  let sx = null, sy = 0, top = null, prev = null, dx = 0, t0 = 0, locked = false;
  document.addEventListener('pointerdown', e => {
    if (e.clientX > 22 || e.pointerType === 'mouse') return;
    const st = state.stacks[state.tab]; if (!st || st.length < 2 || document.querySelector('.sheet')) return;
    sx = e.clientX; sy = e.clientY; t0 = performance.now(); top = st[st.length - 1]; prev = st[st.length - 2]; dx = 0; locked = false;
  });
  document.addEventListener('pointermove', e => {
    if (sx == null) return;
    const mx = e.clientX - sx, my = e.clientY - sy;
    if (!locked) { if (Math.abs(my) > 12 && Math.abs(my) > Math.abs(mx)) { sx = null; return; } if (mx > 10) { locked = true; prev.el.classList.remove('under'); prev.el.style.transform = 'translateX(-28%)'; } else return; }
    dx = Math.max(0, mx);
    top.el.style.transition = prev.el.style.transition = 'none';
    top.el.style.transform = `translateX(${dx}px)`;
    prev.el.style.transform = `translateX(${-28 + dx / innerWidth * 28}%)`;
  });
  const end = () => {
    if (sx == null) return; sx = null;
    if (!locked) return;
    const v = dx / (performance.now() - t0);
    const go = dx > innerWidth * .35 || v > .6;
    top.el.style.transition = prev.el.style.transition = 'transform 260ms cubic-bezier(.32,.72,0,1)';
    if (go) {
      top.el.style.transform = 'translateX(100%)'; prev.el.style.transform = 'translateX(0)';
      setTimeout(() => {
        top.el.style.cssText = ''; prev.el.style.cssText = '';
        const st = state.stacks[state.tab]; const t = st.pop(); destroy(t); show(st[st.length - 1]);
      }, 270);
    } else {
      top.el.style.transform = 'translateX(0)'; prev.el.style.transform = 'translateX(-28%)';
      setTimeout(() => { top.el.style.cssText = ''; prev.el.style.cssText = ''; prev.el.classList.add('under'); }, 270);
    }
  };
  document.addEventListener('pointerup', end); document.addEventListener('pointercancel', end);
})();

/* ---------- Dock: pestañas, asistente y mini reproductor ---------- */
let dockEl, tabBtns = [], fabBtn, miniTop, miniInline;
function buildDock() {
  dockEl = document.getElementById('dock');
  tabBtns = TABS.map(t => h('button.tab', {
    type: 'button', 'aria-label': t.label, dataset: { tab: t.id },
    onclick: () => { unlock(); if (state.tab === t.id) { const st = state.stacks[t.id]; if (st.length > 1) nav.go(t.id); else st[0] && st[0].scroller && st[0].scroller.scrollTo({ top: 0, behavior: 'smooth' }); } else nav.go(t.id); },
  }, ic(t.icon), h('span.tl', t.label)));
  fabBtn = h('button.fab.glass', { type: 'button', onclick: () => openAssistant() });
  miniTop = miniPlayer('top'); miniInline = miniPlayer('inline');
  dockEl.replaceChildren(miniTop, h('div.dock-row.main', h('nav.tabs.glass', tabBtns), miniInline, fabBtn));
  if (!document.getElementById('bottom-edge')) dockEl.parentNode.insertBefore(h('div#bottom-edge', { 'aria-hidden': 'true' }), dockEl);
  // altura real de la barra → espacio inferior del contenido y del difuminado
  const setH = () => { if (!dockEl.classList.contains('collapsed')) document.documentElement.style.setProperty('--dock-h', dockEl.offsetHeight + 'px'); };
  new ResizeObserver(setH).observe(dockEl); setH();
  paintFab();
  buildSidebar();
  miniTop._paint(); miniInline._paint();
}
function paintFab() {
  const on = settings.get('assistant');
  fabBtn.replaceChildren(ic(on ? 'sparkles' : 'search'));
  fabBtn.classList.toggle('assist', on);
  fabBtn.setAttribute('aria-label', on ? 'Asistente' : 'Buscar');
}
function paintTabs() {
  tabBtns.forEach(b => { const on = b.dataset.tab === state.tab; b.classList.toggle('active', on); b.setAttribute('aria-current', on ? 'page' : 'false'); });
  document.querySelectorAll('#sidebar .sb-item[data-tab]').forEach(b => b.classList.toggle('on', b.dataset.tab === state.tab));
}
function setDockCollapsed(v) { if (dockEl) dockEl.classList.toggle('collapsed', !!v); }
export { setDockCollapsed };

function buildSidebar() {
  const sb = document.getElementById('sidebar');
  sb.replaceChildren(
    h('div.sb-title', h('i', ic('logo')), 'Tónica'),
    ...TABS.map(t => h('button.sb-item', { dataset: { tab: t.id }, onclick: () => nav.go(t.id) }, ic(t.icon), t.label)),
    h('div.sb-h', 'Herramientas'),
    h('button.sb-item', { onclick: () => nav.go('afinar', { modo: 'afinador' }) }, ic('tune'), 'Afinador'),
    h('button.sb-item', { onclick: () => nav.go('afinar', { modo: 'rta' }) }, ic('rta'), 'RTA'),
    h('button.sb-item', { onclick: () => nav.go('estudio', { seg: 'metronomo' }) }, ic('metronome'), 'Metrónomo'),
    h('button.sb-item', { onclick: () => nav.go('estudio', { seg: 'pad' }) }, ic('pad'), 'Pad'),
    h('button.sb-item', { onclick: () => nav.go('canciones/libre') }, ic('notebook'), 'Zona libre'),
    h('button.sb-item', { onclick: () => nav.go('estudio', { seg: 'acordes' }) }, ic('chords'), 'Acordes'),
    h('div.sb-h', 'Tónica'),
    h('button.sb-item', { onclick: () => openAssistant() }, ic('sparkles'), 'Asistente'),
    h('button.sb-item', { onclick: () => openSettings() }, ic('gear'), 'Ajustes'),
  );
}

function miniPlayer(kind) {
  const art = h('div.mini-art', ic('note'));
  const t = h('div.t', 'Sin reproducción'), s = h('div.s');
  const play = h('button.mini-btn', { type: 'button', 'aria-label': 'Reproducir' }, ic('play'));
  const fwd = h('button.mini-btn', { type: 'button', 'aria-label': 'Adelantar' }, ic('forward'));
  const el = h('div.mini.glass.' + kind, { role: 'region', 'aria-label': 'Reproductor' }, art, h('div.mini-text', t, s), play, fwd);
  el.addEventListener('click', e => {
    if (e.target.closest('.mini-btn')) return;
    const ps = playerState();
    if (ps && ps.song) import('./views/songs.js').then(m => m.openPlayer());
    else if (_padState && _padState.active) nav.go('estudio', { seg: 'pad' });
    else if (metronome.state.running) nav.go('estudio', { seg: 'metronomo' });
    else nav.go('canciones');
  });
  play.onclick = () => {
    unlock();
    const ps = playerState();
    if (ps && ps.song) import('./player.js').then(m => m.player.toggle());
    else if (_padState && _padState.active) import('./pad.js').then(m => m.pad.stopAll());
    else if (metronome.state.running) metronome.stop();
    else nav.go('canciones');
  };
  fwd.onclick = () => { const ps = playerState(); if (ps && ps.song) import('./player.js').then(m => m.player.seekBy(10)); };
  el._paint = () => {
    const ps = playerState();
    let show = true;
    if (ps && ps.song) {
      t.textContent = ps.song.title || 'Canción'; s.textContent = ps.song.artist || '';
      art.replaceChildren(ps.coverEl ? ps.coverEl() : ic('note'));
      play.replaceChildren(ic(ps.playing ? 'pause' : 'play'));
      fwd.hidden = false;
    } else if (_padState && _padState.active) {
      t.textContent = 'Pad' + (_padState.keyName ? ' · ' + _padState.keyName : ''); s.textContent = _padState.label || '';
      art.replaceChildren(ic('pad')); play.replaceChildren(ic('stop')); fwd.hidden = true;
    } else if (metronome.state.running) {
      t.textContent = 'Metrónomo'; s.textContent = metronome.state.bpm + ' BPM · ' + metronome.state.ts;
      art.replaceChildren(ic('metronome')); play.replaceChildren(ic('stop')); fwd.hidden = true;
    } else show = false;
    const wasHidden = el.hidden;
    el.hidden = !show;
    if (show && wasHidden) { el.classList.remove('enter'); void el.offsetWidth; el.classList.add('enter'); }
    if (dockEl) dockEl.classList.toggle('idle', !show);
  };
  return el;
}
let _playerState = null, _padState = null;
const playerState = () => _playerState;
bus.on('pad', st => { _padState = st; miniTop && miniTop._paint(); miniInline && miniInline._paint(); });
bus.on('player', st => { _playerState = st; miniTop && miniTop._paint(); miniInline && miniInline._paint(); });
bus.on('metronome', () => { miniTop && miniTop._paint(); miniInline && miniInline._paint(); });

/* ---------- Ajustes, asistente y apariencia ---------- */
export function openSettings(section) { import('./views/settings.js').then(m => m.openSettings(section)); }
export function openAssistant(q, run) { import('./views/assistant.js').then(m => m.openAssistant(q, run)); }

const darkMQ = matchMedia('(prefers-color-scheme: dark)');
export function applyAppearance() {
  const r = document.documentElement;
  const mode = settings.get('mode') === 'auto' ? (darkMQ.matches ? 'dark' : 'light') : settings.get('mode');
  r.dataset.theme = settings.get('theme'); r.dataset.mode = mode; r.dataset.bg = settings.get('background') || 'default';
  r.style.setProperty('--ts', settings.get('textScale') || 1);
  const acc = settings.get('accent');
  if (acc) {
    r.style.setProperty('--accent', acc); r.style.setProperty('--accent-2', acc);
    const n = parseInt(acc.slice(1), 16), lum = (.299 * (n >> 16) + .587 * ((n >> 8) & 255) + .114 * (n & 255)) / 255;
    r.style.setProperty('--on-accent', lum > .62 ? '#000' : '#fff');
  } else { r.style.removeProperty('--accent'); r.style.removeProperty('--accent-2'); r.style.removeProperty('--on-accent'); }
  // fondos ilustrados (SVG generado) — los de degradado viven en el CSS
  const art = artFor(r.dataset.bg, mode === 'dark', acc || getComputedStyle(r).getPropertyValue('--accent').trim());
  if (art) {
    r.style.setProperty('--bg-image', `url("${grain(mode === 'dark')}"), url("${art.url}")`);
    r.style.setProperty('--bg-base', art.base);
    r.style.setProperty('--bg-size', '160px 160px, cover');
    r.style.setProperty('--bg-pos', '0 0, center top');
    r.dataset.art = '';
  } else { ['--bg-image', '--bg-base', '--bg-size', '--bg-pos'].forEach(k => r.style.removeProperty(k)); delete r.dataset.art; }
  paintAmbient();
  requestAnimationFrame(() => {
    const bg = getComputedStyle(document.body).backgroundColor;
    let meta = document.querySelector('meta[name=theme-color]');
    meta && meta.setAttribute('content', bg);
  });
}
darkMQ.addEventListener && darkMQ.addEventListener('change', applyAppearance);
bus.on('settings', ch => {
  if (['theme', 'mode', 'accent', 'textScale', 'background'].some(k => k in ch)) applyAppearance();
  if ('assistant' in ch) { paintFab(); }
  if ('notation' in ch || 'degrees' in ch || 'hand' in ch) bus.emit('notation');
});

/* ---------- Salir y volver a la app ---------- */
let wentAway = false;
function appHidden() {
  if (wentAway) return;
  wentAway = true;
  const p = nav.current();
  if (!settings.get('bgAudio')) {
    try { p && hide(p); } catch (e) { console.error(e); }
    bus.emit('app:hidden');
    if (metronome.state.running) metronome.stop();
    import('./player.js').then(m => { if (m.player.playing) m.player.pause(); });
    const c = engine.existing; if (c && c.state === 'running') c.suspend().catch(() => {});
  }
}
function appVisible() {
  if (!wentAway) return;
  wentAway = false;
  const c = engine.existing; if (c && c.state !== 'running') c.resume().catch(() => {});
  if (!settings.get('bgAudio')) { const p = nav.current(); try { p && show(p); } catch (e) { console.error(e); } }
  bus.emit('app:visible');
}
document.addEventListener('visibilitychange', () => (document.hidden ? appHidden() : appVisible()));
window.addEventListener('pagehide', appHidden);
window.addEventListener('pageshow', () => { if (!document.hidden) appVisible(); });

/* ---------- Micrófono: solo en el Afinador y el RTA ----------
   Se abre al entrar a esas pantallas y se suelta al salir (ya no existe el modo «siempre activo»). */
function applyMicMode() {
  if (settings.get('micMode') === 'always') settings.set('micMode', 'auto');
  mic.setKeep(false);
}

/* ---------- Tiempo de práctica ---------- */
setInterval(() => {
  if (document.hidden) return;
  const p = nav.current(); if (!p) return;
  if (/^(aprender\/|afinar|estudio)/.test(p.path) || metronome.state.running) progress.addMinutes(1);
}, 60000);

/* ---------- Arranque ---------- */
function parseHash() {
  const raw = location.hash.replace(/^#\/?/, '');
  if (!raw) return null;
  const [path, qs] = raw.split('?');
  const params = {};
  if (qs) qs.split('&').forEach(kv => { const [k, v] = kv.split('='); if (k) params[k] = decodeURIComponent(v || ''); });
  return { path, params };
}
const APP_V = '1.9.0'; // también en css/app.css (--app-v) y sw.js
function selfHeal() {
  // si la hoja de estilos no es de esta versión (caché vieja), se vacía la caché y se recarga una sola vez
  if (location.protocol !== 'https:' || !('caches' in window)) return false;
  const cssV = getComputedStyle(document.documentElement).getPropertyValue('--app-v').trim().replace(/["']/g, '');
  if (cssV === APP_V) { try { sessionStorage.removeItem('tonica.healed'); } catch (e) { /* nada */ } return false; }
  try { if (sessionStorage.getItem('tonica.healed')) return false; sessionStorage.setItem('tonica.healed', '1'); } catch (e) { return false; }
  caches.keys().then(ks => Promise.all(ks.map(k => caches.delete(k)))).finally(() => location.reload());
  return true;
}
function registerSW() {
  if (!('serviceWorker' in navigator) || location.protocol !== 'https:') return;
  const hadController = !!navigator.serviceWorker.controller, t0 = Date.now();
  let done = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!hadController || done) return; done = true;
    // versión nueva lista: al abrir se recarga sola; si ya estás usando la app, te pregunta
    if (Date.now() - t0 < 8000) location.reload();
    else toast('Nueva versión lista · toca para actualizar', { icon: 'refresh', ms: 12000, onClick: () => location.reload() });
  });
  navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).then(reg => reg.update && reg.update().catch(() => {})).catch(() => {});
}
// En modo app (pantalla de inicio) iOS a veces reporta la ventana más baja que la pantalla (le resta la barra de estado):
// eso dejaba una franja negra abajo y la barra flotando. Se usa el alto real de la pantalla.
function fitScreen() {
  const r = document.documentElement;
  const standalone = navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;
  const land = innerWidth > innerHeight;
  const real = land ? Math.min(screen.width, screen.height) : Math.max(screen.width, screen.height);
  const gap = real - innerHeight;
  if (standalone && gap > 0 && gap <= 64 && Math.abs((land ? Math.max(screen.width, screen.height) : Math.min(screen.width, screen.height)) - innerWidth) < 2) {
    r.style.setProperty('--app-h', real + 'px'); r.style.setProperty('--gap', gap + 'px');
  } else { r.style.removeProperty('--app-h'); r.style.removeProperty('--gap'); }
}
fitScreen();
addEventListener('resize', fitScreen); addEventListener('orientationchange', () => setTimeout(fitScreen, 300));
// Diseño Futurista: se estrena una vez, con la opción de volver al anterior
function offerFuture() {
  try {
    if (localStorage.getItem('tonica.future.v1')) return;
    localStorage.setItem('tonica.future.v1', '1');
    const raw = JSON.parse(localStorage.getItem('tonica.settings') || '{}');
    if (!raw.onboarded) return; // instalación nueva: ya empieza con el diseño Futurista
    const prev = raw.theme || 'apple';
    if (prev === 'future') return;
    settings.set('theme', 'future');
    setTimeout(() => toast('Nuevo diseño Futurista · toca aquí para volver al anterior', { icon: 'sparkles', ms: 9000, onClick: () => settings.set('theme', prev) }), 1400);
  } catch (e) { /* nada */ }
}
async function boot() {
  if (selfHeal()) return;
  registerSW();
  mountAmbient(document.getElementById('app'));
  offerFuture();
  applyAppearance();
  buildDock();
  const start = parseHash();
  await nav.go(start ? start.path : 'inicio', start ? start.params : {});
  requestPersistence();
  applyMicMode();
  if (!settings.get('onboarded')) setTimeout(() => import('./views/settings.js').then(m => m.openOnboarding()), 400);
  window.addEventListener('hashchange', () => { if (location.hash === lastHash) return; const p = parseHash(); if (p) nav.go(p.path, p.params); });
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape') { const s = document.querySelector('.sheet'); if (!s) nav.back(); }
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); openAssistant(); }
  });
}
boot().catch(e => { console.error(e); toast('Error al iniciar: ' + e.message, { icon: 'warn', ms: 6000 }); });
export { $ };
