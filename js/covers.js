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

/**
 * cover({ kind: 'guitar', seed, title, kicker, glyph, variant: 'type' | 'glyph' | 'plain', light })
 */
export function cover({ kind, seed = '', title = '', kicker = '', glyph, variant = 'glyph', palette, badge = true, cls = '' } = {}) {
  const pal = palette || PALETTES[kind] || paletteFor(seed || title);
  const R = rng(hash((seed || '') + title + (kind || '')));
  const [a, b, c] = pal;
  const ang = Math.floor(R() * 360);
  const p1 = `${Math.floor(R() * 80) + 10}% ${Math.floor(R() * 60)}%`;
  const p2 = `${Math.floor(R() * 80) + 10}% ${Math.floor(R() * 40) + 60}%`;
  const bg = `radial-gradient(70% 70% at ${p1}, ${shade(b, 30)}cc 0%, transparent 70%),` +
    `radial-gradient(60% 60% at ${p2}, ${c}dd 0%, transparent 70%),` +
    `linear-gradient(${ang}deg, ${a} 0%, ${b} 55%, ${c} 100%)`;
  const light = kind === 'worship';
  const el = h('div.cover.cq' + (light ? '.type-light' : '') + (cls ? '.' + cls : ''), { style: `background:${bg}` });
  const g = glyph || GLYPH[kind];
  if (variant !== 'plain' && g) el.appendChild(h('div.cv-glyph', icon(g)));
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
