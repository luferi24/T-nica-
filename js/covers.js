// Portadas generativas para módulos, lecciones, canciones y proyectos.
import { h } from './ui.js';
import { icon } from './icons.js';

export const PALETTES = {
  guitar: ['#FF8A3D', '#FF3B5C', '#7A1FA2'],
  bass: ['#4338CA', '#7C3AED', '#0EA5E9'],
  keys: ['#06B6D4', '#3B82F6', '#1E3A8A'],
  drums: ['#EF4444', '#F97316', '#FACC15'],
  voice: ['#EC4899', '#A855F7', '#F43F5E'],
  theory: ['#10B981', '#14B8A6', '#065F46'],
  ear: ['#6366F1', '#22D3EE', '#312E81'],
  pop: ['#F43F5E', '#FB7185', '#FDE047'],
  latin: ['#F59E0B', '#EF4444', '#10B981'],
  worship: ['#FCD34D', '#F9A8D4', '#93C5FD'],
  jazz: ['#1F2937', '#B45309', '#F59E0B'],
  tuner: ['#22C55E', '#16A34A', '#0F766E'],
  metronome: ['#F97316', '#EA580C', '#7C2D12'],
  rta: ['#8B5CF6', '#06B6D4', '#1E1B4B'],
  stems: ['#3CD6E2', '#0E7490', '#082F49'],
  studio: ['#0EA5E9', '#6366F1', '#EC4899'],
  song: ['#64748B', '#334155', '#0F172A'],
};
const GLYPH = { guitar: 'guitar', bass: 'bass', keys: 'keys', drums: 'drums', voice: 'voice', theory: 'book', ear: 'ear', pop: 'notes', latin: 'drums', worship: 'sparkles', jazz: 'notes', tuner: 'tune', metronome: 'metronome', rta: 'rta', stems: 'layers', studio: 'studio', song: 'note' };

function hash(str) { let x = 2166136261; for (let i = 0; i < str.length; i++) { x ^= str.charCodeAt(i); x = Math.imul(x, 16777619); } return x >>> 0; }
function rng(seed) { let s = seed || 1; return () => { s = Math.imul(s ^ (s >>> 15), 2246822507); s = Math.imul(s ^ (s >>> 13), 3266489909); s ^= s >>> 16; return (s >>> 0) / 4294967296; }; }
function shade(hex, amt) {
  const n = parseInt(hex.slice(1), 16);
  let r = (n >> 16) + amt, g = ((n >> 8) & 255) + amt, b = (n & 255) + amt;
  r = Math.max(0, Math.min(255, r)); g = Math.max(0, Math.min(255, g)); b = Math.max(0, Math.min(255, b));
  return '#' + ((r << 16) | (g << 8) | b).toString(16).padStart(6, '0');
}
export function paletteFor(seed) {
  const keys = ['guitar', 'bass', 'keys', 'drums', 'voice', 'theory', 'ear', 'pop', 'latin', 'jazz', 'rta', 'studio'];
  return PALETTES[keys[hash(seed) % keys.length]];
}

// Mezcla dos colores hex (t = 0..1)
function mix(c1, c2, t) {
  const a = parseInt(c1.slice(1), 16), b = parseInt(c2.slice(1), 16);
  const ch = sh => Math.round(((a >> sh) & 255) * (1 - t) + ((b >> sh) & 255) * t);
  return '#' + ((ch(16) << 16) | (ch(8) << 8) | ch(0)).toString(16).padStart(6, '0');
}
const f1 = n => Math.round(n * 10) / 10;
// Arte geométrico estilo Apple Music: rayos, anillos, chevrones o arcos (según la semilla)
function art(kind, pal, R) {
  const [a, b, c] = pal;
  const styles = ['rays', 'rings', 'chevrons', 'arcs'];
  const st = styles[Math.floor(R() * styles.length)];
  let g = '';
  if (st === 'rays') {
    const fy = 30 + R() * 40, n = 9, flip = R() < .5;
    for (let i = 0; i < n; i++) {
      const y0 = -70 + i * (240 / n), y1 = -70 + (i + 1) * (240 / n);
      const col = mix(mix(a, b, i / (n - 1)), c, (i % 2) * .35);
      g += `<polygon points="${flip ? 0 : 100},${f1(fy)} ${flip ? 115 : -15},${f1(y0)} ${flip ? 115 : -15},${f1(y1)}" fill="${col}" fill-opacity="${f1(.55 + (i % 3) * .15)}"/>`;
    }
  } else if (st === 'rings') {
    const cx = 62 + R() * 22, cy = 28 + R() * 22;
    g += `<rect width="100" height="100" fill="${mix(a, b, .35)}"/>`;
    for (let r = 9; r < 130; r += 10.5) g += `<circle cx="${f1(cx)}" cy="${f1(cy)}" r="${f1(r)}" fill="none" stroke="#fff" stroke-opacity="${f1(.6 - r / 300)}" stroke-width="1.5"/>`;
  } else if (st === 'chevrons') {
    const n = 4, w = 34, t = 20;
    for (let i = n - 1; i >= 0; i--) {
      const x = -10 + i * 24, col = mix(mix(a, c, i / n), '#ffffff', i === n - 1 ? .12 : 0);
      g += `<polygon points="${x},-5 ${x + w},50 ${x},105 ${x - t},105 ${x + w - t},50 ${x - t},-5" fill="${col}" fill-opacity="${f1(.5 + i * .14)}"/>`;
    }
  } else {
    const corner = R() < .5;
    for (let i = 7; i >= 1; i--) g += `<circle cx="${corner ? 0 : 100}" cy="100" r="${i * 19}" fill="${mix(i % 2 ? a : b, c, i / 9)}" fill-opacity="${f1(.35 + (i % 2) * .4)}"/>`;
  }
  return `<svg viewBox="0 0 100 100" preserveAspectRatio="xMidYMid slice" aria-hidden="true">${g}</svg>`;
}

/**
 * cover({ kind: 'guitar', seed, title, kicker, glyph, variant: 'type' | 'glyph' | 'plain' })
 */
export function cover({ kind, seed = '', title = '', kicker = '', glyph, variant = 'glyph', palette, badge = true, cls = '' } = {}) {
  const pal = palette || PALETTES[kind] || paletteFor(seed || title);
  const R = rng(hash((seed || '') + title + (kind || '')));
  const [a, b, c] = pal;
  const ang = 120 + Math.floor(R() * 60);
  const bg = `linear-gradient(${ang}deg, ${shade(a, 10)} 0%, ${b} 60%, ${shade(c, -10)} 100%)`;
  const light = kind === 'worship';
  const el = h('div.cover.cq' + (light ? '.type-light' : '') + (cls ? '.' + cls : ''), { style: `background:${bg}` });
  el.appendChild(h('div.cv-art', { html: art(kind, pal, R) }));
  const g = glyph || GLYPH[kind];
  if (variant !== 'plain' && g) el.appendChild(h('div.cv-glyph', { style: `--rot:${-14 - Math.floor(R() * 14)}deg` }, icon(g)));
  if (badge) el.appendChild(h('div.cv-badge', icon('logo'), 'Tónica'));
  if (kicker) el.appendChild(h('div.cv-kick', kicker));
  if (title && variant === 'type') el.appendChild(h('div.cv-text', title));
  return el;
}

/** Portada estilo «Essentials»: banda inferior con título grande. */
export function heroCover({ kind, title, foot, seed }) {
  const el = cover({ kind, seed, title, variant: foot ? 'glyph' : 'type' });
  if (foot) el.appendChild(h('div.cv-foot', foot));
  return el;
}
