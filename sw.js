/* Tónica — service worker: funciona sin conexión. */
const VERSION = 'tonica-v1.6.0';
const SHELL = [
  './', 'index.html', 'manifest.webmanifest', 'css/app.css',
  'js/app.js', 'js/ui.js', 'js/icons.js', 'js/store.js', 'js/theory.js', 'js/instruments.js', 'js/audio.js', 'js/dsp.js', 'js/viz.js', 'js/covers.js',
  'js/arranger.js', 'js/player.js', 'js/services.js', 'js/pad.js', 'js/backgrounds.js', 'js/chart.js', 'js/listen.js',
  'js/content/lessons.js', 'js/content/styles.js',
  'js/views/home.js', 'js/views/learn.js', 'js/views/widgets.js', 'js/views/common.js', 'js/views/tune.js', 'js/views/songs.js', 'js/views/ruler.js',
  'js/views/studio.js', 'js/views/assistant.js', 'js/views/settings.js', 'js/views/pad.js', 'js/views/libre.js', 'js/views/listen.js',
  'js/workers/analyze.js', 'js/worklets/pitch-shift.js',
  'icons/icon.svg', 'icons/icon-180.png', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/icon-maskable-512.png',
];
// Cada versión es una copia completa y coherente: se descarga todo de nuevo (sin la caché HTTP del navegador),
// así nunca se mezclan estilos viejos con código nuevo.
self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSION).then(c => Promise.all(SHELL.map(u => fetch(new Request(u, { cache: 'reload' })).then(res => { if (!res.ok) throw new Error(u + ' ' + res.status); return c.put(u, res); })))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('message', e => { if (e.data === 'version' && e.source) e.source.postMessage({ type: 'version', version: VERSION }); });
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return; // APIs externas: siempre a la red
  // Lo que es parte de esta versión sale de su caché; lo demás se pide a la red (revalidando) y se guarda.
  e.respondWith(caches.open(VERSION).then(async cache => {
    const hit = await cache.match(req, { ignoreSearch: true });
    if (hit) return hit;
    try {
      const res = await fetch(req, { cache: 'no-cache' });
      if (res && res.ok && res.type === 'basic') cache.put(req, res.clone());
      return res;
    } catch (err) {
      return (req.mode === 'navigate' ? await cache.match('index.html') : null) || Response.error();
    }
  }));
});
