// Servicios en línea: datos de enlaces, letras (LRCLIB), traducción y servidor de separación/traducción.
import { settings } from './store.js';

/* ---------- Enlaces ---------- */
export function parseLink(url) {
  let u; try { u = new URL(url.trim()); } catch (e) { return null; }
  const host = u.hostname.replace(/^www\.|^m\./, '');
  if (/youtube\.com$|youtu\.be$/.test(host)) {
    let id = u.searchParams.get('v');
    if (!id && host === 'youtu.be') id = u.pathname.slice(1);
    if (!id) { const m = u.pathname.match(/\/(shorts|embed|live)\/([\w-]{6,})/); if (m) id = m[2]; }
    return { provider: 'youtube', url: u.href, videoId: id };
  }
  if (/spotify\.com$/.test(host)) return { provider: 'spotify', url: u.href };
  if (/soundcloud\.com$/.test(host)) return { provider: 'soundcloud', url: u.href };
  if (/music\.apple\.com$/.test(host)) return { provider: 'apple', url: u.href };
  if (/deezer\.com$/.test(host)) return { provider: 'deezer', url: u.href };
  return { provider: 'web', url: u.href };
}
const JUNK = /\s*[([](official\s*(music\s*)?(video|audio|lyric[s]?\s*video|visualizer)|video\s*oficial|audio\s*oficial|lyrics?|letra[s]?|con\s*letra|lyric\s*video|hd|hq|4k|remaster(ed)?(\s*\d{4})?|videoclip|official|oficial|visualizer|audio)[)\]]/gi;
export function cleanTitle(raw, author = '') {
  let t = String(raw || '').replace(JUNK, '').replace(/\s{2,}/g, ' ').trim();
  let artist = String(author || '').replace(/VEVO$/i, '').replace(/\s*-\s*Topic$/i, '').replace(/\s*Official$/i, '').trim();
  const m = t.match(/^(.+?)\s+[-–—|]\s+(.+)$/);
  if (m) { artist = m[1].trim(); t = m[2].trim(); }
  t = t.replace(/\s*[([](ft|feat)\.?[^)\]]*[)\]]/i, '').replace(/\s+(ft|feat)\.?\s.+$/i, '').trim();
  return { title: t, artist };
}
async function getJSON(url, opts = {}) {
  const ctrl = new AbortController(); const tm = setTimeout(() => ctrl.abort(), opts.timeout || 12000);
  try {
    const r = await fetch(url, { ...opts, signal: ctrl.signal });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    return await r.json();
  } finally { clearTimeout(tm); }
}
export async function linkMetadata(link) {
  const enc = encodeURIComponent(link.url);
  const tries = {
    youtube: [`https://www.youtube.com/oembed?format=json&url=${enc}`, `https://noembed.com/embed?url=${enc}`],
    spotify: [`https://open.spotify.com/oembed?url=${enc}`],
    soundcloud: [`https://soundcloud.com/oembed?format=json&url=${enc}`],
    web: [`https://noembed.com/embed?url=${enc}`],
    deezer: [`https://noembed.com/embed?url=${enc}`],
  }[link.provider] || [];
  for (const u of tries) {
    try {
      const d = await getJSON(u, { timeout: 8000 });
      if (d && d.title) {
        const { title, artist } = cleanTitle(d.title, d.author_name);
        return { rawTitle: d.title, title, artist, thumb: d.thumbnail_url || null };
      }
    } catch (e) { /* probar el siguiente */ }
  }
  if (link.provider === 'apple') {
    const parts = new URL(link.url).pathname.split('/').filter(Boolean);
    const slug = parts[2] || '';
    return { title: decodeURIComponent(slug).replace(/-/g, ' '), artist: '', thumb: null };
  }
  return { title: '', artist: '', thumb: null };
}

/* ---------- Letras (LRCLIB, base pública con letras sincronizadas) ---------- */
export async function searchLyrics({ title, artist }) {
  const q = new URLSearchParams();
  if (title) q.set('track_name', title);
  if (artist) q.set('artist_name', artist);
  let res = [];
  try { res = await getJSON('https://lrclib.net/api/search?' + q.toString()); } catch (e) { /* sigue */ }
  if (!res.length) {
    try { res = await getJSON('https://lrclib.net/api/search?q=' + encodeURIComponent([artist, title].filter(Boolean).join(' '))); } catch (e) { throw new Error('No se pudo conectar con el servicio de letras.'); }
  }
  return res.slice(0, 20).map(r => ({ id: r.id, title: r.trackName, artist: r.artistName, album: r.albumName, duration: r.duration, synced: r.syncedLyrics || null, plain: r.plainLyrics || '', instrumental: r.instrumental }));
}
export function parseLRC(lrc) {
  const lines = [];
  for (const raw of String(lrc).split(/\r?\n/)) {
    const tags = [...raw.matchAll(/\[(\d{1,2}):(\d{1,2}(?:[.:]\d{1,3})?)\]/g)];
    if (!tags.length) continue;
    const text = raw.replace(/\[[^\]]*\]/g, '').trim();
    for (const t of tags) lines.push({ t: +t[1] * 60 + parseFloat(t[2].replace(':', '.')), text });
  }
  return lines.sort((a, b) => a.t - b.t);
}
export function toLRC(lines) {
  return lines.map(l => { const m = Math.floor(l.t / 60), s = (l.t - m * 60).toFixed(2).padStart(5, '0'); return `[${String(m).padStart(2, '0')}:${s}]${l.text}`; }).join('\n');
}

/* ---------- Idioma y traducción ---------- */
const STOP = {
  es: ['que', 'de', 'el', 'la', 'y', 'en', 'mi', 'tu', 'te', 'me', 'no', 'por', 'con', 'una', 'para', 'es', 'yo', 'se', 'lo', 'como', 'más', 'pero', 'eres', 'señor', 'dios', 'amor', 'corazón'],
  en: ['the', 'and', 'you', 'i', 'to', 'my', 'me', 'is', 'in', 'it', 'of', 'your', 'love', 'on', 'that', 'be', 'we', 'all', 'oh', 'are', 'for', 'with', 'this', 'just', "i'm", 'lord', 'god'],
  pt: ['que', 'de', 'o', 'a', 'e', 'eu', 'você', 'não', 'meu', 'minha', 'com', 'um', 'uma', 'pra', 'para', 'te', 'se', 'é', 'mais', 'tudo', 'teu', 'tua', 'senhor', 'deus', 'coração'],
  fr: ['je', 'tu', 'le', 'la', 'les', 'et', 'de', 'des', 'un', 'une', 'est', 'pas', 'que', 'mon', 'ma', 'mes', 'toi', 'moi', 'pour', 'avec', 'dans', "c'est", 'amour'],
  it: ['che', 'di', 'il', 'la', 'e', 'non', 'un', 'una', 'per', 'mi', 'ti', 'sono', 'io', 'tu', 'come', 'più', 'amore', 'cuore', 'con', 'del', 'della'],
  de: ['ich', 'du', 'und', 'die', 'der', 'das', 'nicht', 'ist', 'mein', 'dich', 'mich', 'ein', 'eine', 'wir', 'mit', 'für', 'auf', 'liebe', 'herz', 'zu'],
};
export const LANGS = { es: 'Español', en: 'Inglés', pt: 'Portugués', fr: 'Francés', it: 'Italiano', de: 'Alemán' };
export function detectLang(text) {
  const words = String(text).toLowerCase().match(/[a-záéíóúñçàèìòùâêôãõüöäß']+/g) || [];
  const sc = {};
  for (const [l, list] of Object.entries(STOP)) { const set = new Set(list); sc[l] = words.reduce((n, w) => n + (set.has(w) ? 1 : 0), 0); }
  if (/[ñ¿¡]/.test(text)) sc.es += 5;
  if (/[ãõç]/.test(text)) sc.pt += 5;
  return Object.entries(sc).sort((a, b) => b[1] - a[1])[0][0];
}
export async function serverInfo(url = settings.get('serverUrl')) {
  if (!url) throw new Error('No hay servidor configurado');
  return getJSON(url.replace(/\/$/, '') + '/', { timeout: 15000, headers: authHeaders() });
}
function authHeaders() { const t = settings.get('serverToken'); return t ? { 'X-Tonica-Token': t } : {}; }
async function translateServer(lines, source, target) {
  const url = settings.get('serverUrl').replace(/\/$/, '') + '/translate';
  const d = await getJSON(url, { method: 'POST', timeout: 90000, headers: { 'Content-Type': 'application/json', ...authHeaders() }, body: JSON.stringify({ lines, source, target }) });
  if (!d || !Array.isArray(d.lines)) throw new Error('Respuesta inválida del servidor');
  return d.lines;
}
async function translateMyMemory(lines, source, target, onProgress) {
  const out = new Array(lines.length).fill('');
  const chunks = []; let cur = [], len = 0;
  lines.forEach((l, i) => { if (!l.trim()) return; if (len + l.length > 420 && cur.length) { chunks.push(cur); cur = []; len = 0; } cur.push(i); len += l.length + 1; });
  if (cur.length) chunks.push(cur);
  for (let c = 0; c < chunks.length; c++) {
    const idxs = chunks[c];
    const q = idxs.map(i => lines[i]).join('\n');
    const d = await getJSON(`https://api.mymemory.translated.net/get?q=${encodeURIComponent(q)}&langpair=${source}|${target}`);
    if (d.responseStatus && +d.responseStatus !== 200) throw new Error(d.responseDetails || 'Límite diario del servicio de traducción alcanzado');
    const parts = String(d.responseData.translatedText || '').split('\n');
    idxs.forEach((i, k) => { out[i] = (parts[k] || '').replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, '&'); });
    onProgress && onProgress((c + 1) / chunks.length);
  }
  return out;
}
/** Traduce líneas: servidor propio (si está configurado) y, si falla, MyMemory. */
export async function translateLines(lines, target, onProgress) {
  const source = detectLang(lines.join(' '));
  if (source === target) throw new Error('La letra ya está en ' + LANGS[target].toLowerCase() + '.');
  const mode = settings.get('transMode');
  const hasServer = !!settings.get('serverUrl');
  if (hasServer && mode !== 'online') {
    try { const r = await translateServer(lines, source, target); return { lines: r, via: 'servidor', source }; }
    catch (e) { if (mode === 'server') throw new Error('El servidor no respondió: ' + e.message); }
  }
  const r = await translateMyMemory(lines, source, target, onProgress);
  return { lines: r, via: 'MyMemory', source };
}

/* ---------- Separación de pistas (servidor propio con Demucs) ---------- */
export function uploadForSeparation(blob, filename, model, onProgress) {
  return new Promise((resolve, reject) => {
    const url = settings.get('serverUrl').replace(/\/$/, '') + '/separate';
    const fd = new FormData(); fd.append('file', blob, filename || 'cancion.mp3'); fd.append('model', model);
    const x = new XMLHttpRequest();
    x.open('POST', url);
    const tok = settings.get('serverToken'); if (tok) x.setRequestHeader('X-Tonica-Token', tok);
    x.upload.onprogress = e => { if (e.lengthComputable) onProgress && onProgress(e.loaded / e.total); };
    x.onload = () => { try { const d = JSON.parse(x.responseText); if (x.status >= 200 && x.status < 300 && d.job_id) resolve(d); else reject(new Error(d.detail || 'Error ' + x.status)); } catch (e) { reject(new Error('Respuesta inválida (' + x.status + ')')); } };
    x.onerror = () => reject(new Error('No se pudo conectar con el servidor. ¿Está encendido?'));
    x.timeout = 10 * 60 * 1000; x.ontimeout = () => reject(new Error('La subida tardó demasiado'));
    x.send(fd);
  });
}
export async function jobStatus(job) {
  return getJSON(settings.get('serverUrl').replace(/\/$/, '') + '/jobs/' + job, { headers: authHeaders(), timeout: 15000 });
}
export async function downloadStem(job, name) {
  const r = await fetch(settings.get('serverUrl').replace(/\/$/, '') + `/jobs/${job}/stems/${name}`, { headers: authHeaders() });
  if (!r.ok) throw new Error('No se pudo descargar la pista ' + name);
  return r.blob();
}
export async function deleteJob(job) {
  try { await fetch(settings.get('serverUrl').replace(/\/$/, '') + '/jobs/' + job, { method: 'DELETE', headers: authHeaders() }); } catch (e) { /* no importa */ }
}

/* ---------- Etiquetas ID3 (título, artista y portada de MP3) ---------- */
export async function readTags(file) {
  try {
    const head = new Uint8Array(await file.slice(0, 10).arrayBuffer());
    if (head[0] !== 0x49 || head[1] !== 0x44 || head[2] !== 0x33) return {};
    const ver = head[3];
    const size = (head[6] << 21) | (head[7] << 14) | (head[8] << 7) | head[9];
    const buf = new Uint8Array(await file.slice(10, 10 + Math.min(size, 3e6)).arrayBuffer());
    const out = {};
    let p = 0;
    const dec = (bytes) => {
      const enc = bytes[0], data = bytes.subarray(1);
      if (enc === 1 || enc === 2) return new TextDecoder(enc === 1 ? 'utf-16' : 'utf-16be').decode(data).replace(/\0/g, '').trim();
      return new TextDecoder(enc === 3 ? 'utf-8' : 'latin1').decode(data).replace(/\0/g, '').trim();
    };
    while (p + 10 < buf.length) {
      const id = String.fromCharCode(buf[p], buf[p + 1], buf[p + 2], buf[p + 3]);
      if (!/^[A-Z0-9]{4}$/.test(id)) break;
      const sz = ver === 4 ? (buf[p + 4] << 21) | (buf[p + 5] << 14) | (buf[p + 6] << 7) | buf[p + 7] : (buf[p + 4] << 24) | (buf[p + 5] << 16) | (buf[p + 6] << 8) | buf[p + 7];
      const body = buf.subarray(p + 10, p + 10 + sz);
      if (id === 'TIT2') out.title = dec(body);
      else if (id === 'TPE1') out.artist = dec(body);
      else if (id === 'APIC' && !out.picture) {
        let i = 1; while (body[i] !== 0 && i < body.length) i++;
        const mime = new TextDecoder('latin1').decode(body.subarray(1, i)) || 'image/jpeg';
        i += 2; const enc = body[0];
        if (enc === 1 || enc === 2) { while (i + 1 < body.length && !(body[i] === 0 && body[i + 1] === 0)) i += 2; i += 2; } else { while (body[i] !== 0 && i < body.length) i++; i++; }
        out.picture = new Blob([body.subarray(i)], { type: mime });
      }
      p += 10 + sz;
    }
    return out;
  } catch (e) { return {}; }
}
export function blobToDataURL(blob, max = 300) {
  return new Promise(res => {
    const url = URL.createObjectURL(blob); const img = new Image();
    img.onload = () => { const s = Math.min(1, max / Math.max(img.width, img.height)); const c = document.createElement('canvas'); c.width = img.width * s; c.height = img.height * s; c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(url); res(c.toDataURL('image/jpeg', .82)); };
    img.onerror = () => { URL.revokeObjectURL(url); res(null); };
    img.src = url;
  });
}
