/* Tónica — service worker: funciona sin conexión. */
const VERSION = 'tonica-v1.2.0';
const SHELL = [
  './', 'index.html', 'manifest.webmanifest', 'css/app.css',
  'js/app.js', 'js/ui.js', 'js/icons.js', 'js/store.js', 'js/theory.js', 'js/instruments.js', 'js/audio.js', 'js/dsp.js', 'js/viz.js', 'js/covers.js',
  'js/arranger.js', 'js/player.js', 'js/services.js', 'js/pad.js', 'js/backgrounds.js',
  'js/content/lessons.js', 'js/content/styles.js',
  'js/views/home.js', 'js/views/learn.js', 'js/views/widgets.js', 'js/views/common.js', 'js/views/tune.js', 'js/views/songs.js', 'js/views/ruler.js',
  'js/views/studio.js', 'js/views/assistant.js', 'js/views/settings.js', 'js/views/pad.js',
  'js/workers/analyze.js', 'js/worklets/pitch-shift.js',
  'icons/icon.svg', 'icons/icon-180.png', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/icon-maskable-512.png',
];
self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return; // APIs externas: siempre a la red
  // Primero la caché, y se actualiza en segundo plano
  e.respondWith(caches.open(VERSION).then(async cache => {
    const hit = await cache.match(req, { ignoreSearch: true });
    const net = fetch(req).then(res => { if (res && res.ok) cache.put(req, res.clone()); return res; }).catch(() => null);
    return hit || (await net) || (req.mode === 'navigate' ? cache.match('index.html') : Response.error());
  }));
});
