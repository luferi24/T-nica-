// Almacenamiento local: ajustes, progreso, proyectos y apartados (localStorage); canciones y audio (IndexedDB).

export const bus = (() => {
  const m = new Map();
  return {
    on(ev, fn) { if (!m.has(ev)) m.set(ev, new Set()); m.get(ev).add(fn); return () => m.get(ev).delete(fn); },
    emit(ev, d) { (m.get(ev) || []).forEach(fn => { try { fn(d); } catch (e) { console.error(e); } }); },
  };
})();

function load(key, def) {
  try { const v = JSON.parse(localStorage.getItem(key)); return v == null ? def : v; } catch (e) { return def; }
}
function save(key, v) {
  try { localStorage.setItem(key, JSON.stringify(v)); } catch (e) { console.warn('Almacenamiento lleno', e); }
}

/* ---------- Ajustes ---------- */
export const DEFAULTS = {
  theme: 'apple',          // apple | studio | minimal | stage
  mode: 'auto',            // auto | light | dark
  accent: '',              // '' = el del diseño
  textScale: 1,
  notation: 'latin',       // latin (Do Re Mi) | american (C D E)
  degrees: 'roman',        // roman (I ii iii) | nashville (1 2m 3m)
  hand: 'right',           // right | left
  refA: 440,
  mainInst: 'guitar',
  assistant: true,
  serverUrl: '',
  serverToken: '',
  auddToken: '',           // clave del servicio de reconocimiento (AudD)
  acrHost: '', acrKey: '', acrSecret: '', // ACRCloud (opcional, segundo servicio)
  stemModel: 'htdemucs_6s', // htdemucs (4 pistas) | htdemucs_6s (6 pistas)
  transLang: 'es',
  transMode: 'auto',       // auto (servidor → en línea) | server | online
  countIn: 0,
  micMode: 'auto',         // ask (preguntar) | auto (se enciende al entrar al Afinador/RTA y se apaga al salir)
  bgAudio: false,          // seguir sonando fuera de la app
  background: 'default',   // fondo de la app
  onboarded: false,
};
const settingsData = Object.assign({}, DEFAULTS, load('tonica.settings', {}));
export const settings = {
  get: k => settingsData[k],
  all: () => ({ ...settingsData }),
  set(k, v) {
    if (typeof k === 'object') { Object.assign(settingsData, k); save('tonica.settings', settingsData); bus.emit('settings', k); return; }
    settingsData[k] = v; save('tonica.settings', settingsData); bus.emit('settings', { [k]: v });
  },
};

/* ---------- Progreso ---------- */
const prog = Object.assign({ lessons: {}, days: {}, recent: [], quiz: {} }, load('tonica.progress', {}));
const today = () => new Date().toISOString().slice(0, 10);
export const progress = {
  isDone: id => !!prog.lessons[id],
  complete(id, v = true) { if (v) prog.lessons[id] = Date.now(); else delete prog.lessons[id]; this.touch(); save('tonica.progress', prog); bus.emit('progress'); },
  doneCount: ids => ids.filter(id => prog.lessons[id]).length,
  touch(minutes = 0) { const d = today(); prog.days[d] = (prog.days[d] || 0) + minutes; save('tonica.progress', prog); },
  addMinutes(m) { this.touch(m); bus.emit('progress'); },
  minutesToday: () => Math.round(prog.days[today()] || 0),
  minutesWeek() {
    let t = 0; const now = new Date();
    for (let i = 0; i < 7; i++) { const d = new Date(now - i * 864e5).toISOString().slice(0, 10); t += prog.days[d] || 0; }
    return Math.round(t);
  },
  streak() {
    let s = 0; const now = new Date();
    for (let i = 0; i < 400; i++) {
      const d = new Date(now - i * 864e5).toISOString().slice(0, 10);
      if (prog.days[d] != null) s++; else if (i > 0) break;
    }
    return s;
  },
  addRecent(item) {
    prog.recent = [item, ...prog.recent.filter(r => r.route !== item.route)].slice(0, 12);
    save('tonica.progress', prog); bus.emit('recent');
  },
  recent: () => prog.recent.slice(),
  quizScore(id, right, total) { prog.quiz[id] = { right, total, at: Date.now() }; save('tonica.progress', prog); },
  raw: () => prog,
};

/* ---------- Proyectos del Estudio ---------- */
let projData = load('tonica.projects', []);
export const projects = {
  list: () => projData.slice().sort((a, b) => b.updated - a.updated),
  get: id => projData.find(p => p.id === id) || null,
  save(p) {
    p.updated = Date.now();
    const i = projData.findIndex(x => x.id === p.id);
    if (i >= 0) projData[i] = p; else projData.push(p);
    save('tonica.projects', projData); bus.emit('projects');
  },
  remove(id) { projData = projData.filter(p => p.id !== id); save('tonica.projects', projData); bus.emit('projects'); },
};

/* ---------- Zona libre: letras, acordes y tonos que escribe el usuario (sin sugerencias) ---------- */
let noteData = load('tonica.libre', []);
const FIELDS = ['title', 'artist', 'key', 'bpm', 'time', 'capo', 'chords', 'lyrics', 'notes'];
export const freeNotes = {
  list: () => noteData.slice().sort((a, b) => b.updated - a.updated),
  get: id => noteData.find(n => n.id === id) || null,
  create(init = {}) {
    const n = { id: 'n' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), created: Date.now(), updated: Date.now() };
    FIELDS.forEach(f => { n[f] = init[f] || ''; });
    noteData.push(n); save('tonica.libre', noteData); bus.emit('freeNotes'); return n;
  },
  update(id, patch) { const n = this.get(id); if (!n) return; Object.assign(n, patch, { updated: Date.now() }); save('tonica.libre', noteData); bus.emit('freeNotes'); },
  remove(id) { noteData = noteData.filter(n => n.id !== id); save('tonica.libre', noteData); bus.emit('freeNotes'); },
  isEmpty: n => !n || FIELDS.every(f => !String(n[f] || '').trim()),
};

/* ---------- Apartados (colecciones creadas por el usuario) ---------- */
let colData = load('tonica.collections', []);
export const collections = {
  list: () => colData.slice(),
  get: id => colData.find(c => c.id === id) || null,
  create(name) {
    const c = { id: 'c' + Date.now().toString(36), name, items: [], created: Date.now() };
    colData.push(c); save('tonica.collections', colData); bus.emit('collections'); return c;
  },
  rename(id, name) { const c = this.get(id); if (c) { c.name = name; save('tonica.collections', colData); bus.emit('collections'); } },
  remove(id) { colData = colData.filter(c => c.id !== id); save('tonica.collections', colData); bus.emit('collections'); },
  addItem(id, item) {
    const c = this.get(id); if (!c) return;
    if (!c.items.some(i => i.route === item.route)) c.items.unshift(item);
    save('tonica.collections', colData); bus.emit('collections');
  },
  removeItem(id, route) { const c = this.get(id); if (!c) return; c.items = c.items.filter(i => i.route !== route); save('tonica.collections', colData); bus.emit('collections'); },
};

/* ---------- IndexedDB: canciones y archivos de audio ---------- */
let dbp;
function openDB() {
  if (dbp) return dbp;
  dbp = new Promise((res, rej) => {
    const r = indexedDB.open('tonica', 1);
    r.onupgradeneeded = () => {
      const d = r.result;
      if (!d.objectStoreNames.contains('songs')) d.createObjectStore('songs', { keyPath: 'id' });
      if (!d.objectStoreNames.contains('blobs')) d.createObjectStore('blobs');
    };
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
  return dbp;
}
async function tx(store, mode, fn) {
  const d = await openDB();
  return new Promise((res, rej) => {
    const t = d.transaction(store, mode);
    const s = t.objectStore(store);
    let out;
    Promise.resolve(fn(s)).then(v => { out = v; });
    t.oncomplete = () => res(out && out.result !== undefined && out instanceof IDBRequest ? out.result : out);
    t.onerror = () => rej(t.error);
    t.onabort = () => rej(t.error);
  });
}
const reqP = r => new Promise((res, rej) => { r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });

export const songsDB = {
  async all() { const d = await openDB(); return reqP(d.transaction('songs').objectStore('songs').getAll()).then(a => a.sort((x, y) => (y.updated || 0) - (x.updated || 0))); },
  async get(id) { const d = await openDB(); return reqP(d.transaction('songs').objectStore('songs').get(id)); },
  async put(song) { song.updated = Date.now(); await tx('songs', 'readwrite', s => s.put(song)); bus.emit('songs'); return song; },
  async del(id) {
    await tx('songs', 'readwrite', s => s.delete(id));
    await blobs.delPrefix(id + ':');
    bus.emit('songs');
  },
};
export const blobs = {
  async get(key) { const d = await openDB(); return reqP(d.transaction('blobs').objectStore('blobs').get(key)); },
  async put(key, blob) { await tx('blobs', 'readwrite', s => s.put(blob, key)); },
  async del(key) { await tx('blobs', 'readwrite', s => s.delete(key)); },
  async delPrefix(prefix) {
    const d = await openDB();
    const keys = await reqP(d.transaction('blobs').objectStore('blobs').getAllKeys());
    const del = keys.filter(k => String(k).startsWith(prefix));
    if (del.length) await tx('blobs', 'readwrite', s => { del.forEach(k => s.delete(k)); });
  },
};

export async function requestPersistence() {
  try { if (navigator.storage && navigator.storage.persist) return await navigator.storage.persist(); } catch (e) { /* no disponible */ }
  return false;
}
export async function storageEstimate() {
  try { if (navigator.storage && navigator.storage.estimate) return await navigator.storage.estimate(); } catch (e) { /* no disponible */ }
  return null;
}

/* ---------- Copia de seguridad ---------- */
export async function exportBackup() {
  const songs = await songsDB.all().catch(() => []);
  return {
    app: 'Tónica', version: 1, exported: new Date().toISOString(),
    settings: settings.all(), progress: prog, projects: projData, collections: colData, freeNotes: noteData,
    songs: songs.map(s => ({ ...s, stemsReady: false })),
  };
}
export async function importBackup(data) {
  if (!data || data.app !== 'Tónica') throw new Error('El archivo no es una copia de Tónica');
  if (data.settings) { Object.assign(settingsData, data.settings); save('tonica.settings', settingsData); }
  if (data.progress) { Object.assign(prog, data.progress); save('tonica.progress', prog); }
  if (Array.isArray(data.projects)) { projData = data.projects; save('tonica.projects', projData); }
  if (Array.isArray(data.collections)) { colData = data.collections; save('tonica.collections', colData); }
  if (Array.isArray(data.freeNotes)) { const have = new Set(noteData.map(n => n.id)); data.freeNotes.forEach(n => { if (!have.has(n.id)) noteData.push(n); }); save('tonica.libre', noteData); bus.emit('freeNotes'); }
  if (Array.isArray(data.songs)) for (const s of data.songs) { const ex = await songsDB.get(s.id); if (!ex) await songsDB.put({ ...s, audioMissing: s.source && s.source.type === 'file' }); }
  bus.emit('settings', data.settings || {}); bus.emit('projects'); bus.emit('collections'); bus.emit('songs'); bus.emit('progress');
}
export async function clearAll() {
  ['tonica.settings', 'tonica.progress', 'tonica.projects', 'tonica.collections', 'tonica.libre', 'tonica.pad'].forEach(k => localStorage.removeItem(k));
  await new Promise(res => { const r = indexedDB.deleteDatabase('tonica'); r.onsuccess = r.onerror = r.onblocked = () => res(); });
}
