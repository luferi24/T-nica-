// Visualizaciones SVG: diagramas de acordes, diapasón y teclado.
import { h } from './ui.js';
import { settings } from './store.js';
import { noteName, degreeLabel } from './theory.js';

const NS = 'http://www.w3.org/2000/svg';
const s = (tag, attrs = {}, ...kids) => { const e = document.createElementNS(NS, tag); for (const k in attrs) if (attrs[k] != null) e.setAttribute(k, attrs[k]); kids.forEach(k => k && e.appendChild(typeof k === 'string' ? document.createTextNode(k) : k)); return e; };

/** Diagrama vertical de acorde. frets: de la cuerda más grave a la más aguda (-1 apagada). */
export function chordDiagram(voicing, { name = '', size = 1, strings, lefty = settings.get('hand') === 'left', tuning } = {}) {
  const frets = voicing.frets;
  const n = strings || frets.length;
  const info = voicing.base != null ? voicing : { base: 1 };
  const base = info.base || 1;
  const W = 18 + (n - 1) * 16 + 18, rows = 5, H = 30 + rows * 19 + 12;
  const x0 = 18, y0 = 30, dx = 16, dy = 19;
  const svg = s('svg', { viewBox: `0 0 ${W} ${H}`, width: W * size * 1.15, height: H * size * 1.15, role: 'img', 'aria-label': 'Diagrama ' + name });
  const order = i => lefty ? n - 1 - i : i;
  // cejuela o traste base
  if (base === 1) svg.appendChild(s('rect', { x: x0 - 1, y: y0 - 4, width: dx * (n - 1) + 2, height: 4.5, rx: 1.5, fill: 'currentColor' }));
  else svg.appendChild(s('text', { x: lefty ? x0 + dx * (n - 1) + 6 : x0 - 7, y: y0 + dy * .68, 'font-size': 10, 'font-weight': 700, 'text-anchor': lefty ? 'start' : 'end', fill: 'currentColor', opacity: .7 }, base + ''));
  for (let r = 0; r <= rows; r++) svg.appendChild(s('line', { x1: x0, x2: x0 + dx * (n - 1), y1: y0 + r * dy, y2: y0 + r * dy, stroke: 'currentColor', 'stroke-opacity': .35, 'stroke-width': 1 }));
  for (let i = 0; i < n; i++) svg.appendChild(s('line', { x1: x0 + i * dx, x2: x0 + i * dx, y1: y0, y2: y0 + rows * dy, stroke: 'currentColor', 'stroke-opacity': .55, 'stroke-width': 1 + (n - i) * .12 }));
  // cejilla
  if (voicing.barre) {
    const b = voicing.barre; const r = b.fret - base;
    const xa = x0 + order(b.from) * dx, xb = x0 + order(b.to) * dx;
    svg.appendChild(s('rect', { x: Math.min(xa, xb) - 6, y: y0 + r * dy + dy / 2 - 6, width: Math.abs(xb - xa) + 12, height: 12, rx: 6, fill: 'var(--accent)' }));
  }
  frets.forEach((f, i) => {
    const x = x0 + order(i) * dx;
    if (f < 0) svg.appendChild(s('text', { x, y: y0 - 9, 'font-size': 10, 'font-weight': 700, 'text-anchor': 'middle', fill: 'currentColor', opacity: .55 }, '×'));
    else if (f === 0) svg.appendChild(s('circle', { cx: x, cy: y0 - 12, r: 4, fill: 'none', stroke: 'currentColor', 'stroke-width': 1.4, opacity: .7 }));
    else {
      const r = f - base;
      if (r < 0 || r >= rows) return;
      if (voicing.barre && f === voicing.barre.fret && i >= voicing.barre.from && i <= voicing.barre.to) return;
      svg.appendChild(s('circle', { cx: x, cy: y0 + r * dy + dy / 2, r: 6.2, fill: 'var(--accent)' }));
    }
  });
  const el = h('div.chord-dia', name ? h('div.cd-name', name) : null);
  el.appendChild(svg);
  return el;
}

/** Diapasón horizontal. marks: [{s, f, label, root, color, ghost}] — s = índice de cuerda (0 = más grave). */
export function fretboard({ tuning, frets = 15, marks = [], onTap, lefty = settings.get('hand') === 'left', from = 0, showNames = false } = {}) {
  const n = tuning.length;
  const fw = i => 56 - i * 1.3; // trastes que se estrechan
  const xs = [0]; for (let i = 1; i <= frets; i++) xs.push(xs[i - 1] + fw(i));
  const nut = 54, W = nut + xs[frets] + 14, top = 18, gap = n > 5 ? 22 : 26, H = top + gap * (n - 1) + 30;
  const X = f => lefty ? W - (nut + (f === 0 ? -19 : xs[f] - fw(f) / 2)) : nut + (f === 0 ? -19 : xs[f] - fw(f) / 2);
  const XL = f => lefty ? W - (nut + xs[f]) : nut + xs[f];
  const Y = st => top + gap * (n - 1 - st); // cuerda aguda arriba
  const svg = s('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': 'Diapasón' });
  svg.appendChild(s('rect', { x: lefty ? XL(frets) : nut, y: top - 8, width: xs[frets], height: gap * (n - 1) + 16, rx: 4, fill: 'var(--fill-3)' }));
  // marcadores
  [3, 5, 7, 9, 15, 17].filter(f => f <= frets).forEach(f => svg.appendChild(s('circle', { cx: X(f), cy: top + gap * (n - 1) / 2, r: 5, fill: 'var(--label-4)' })));
  if (frets >= 12) [-1, 1].forEach(k => svg.appendChild(s('circle', { cx: X(12), cy: top + gap * (n - 1) / 2 + k * gap * (n > 4 ? 1 : .6), r: 5, fill: 'var(--label-4)' })));
  // trastes
  for (let f = 1; f <= frets; f++) svg.appendChild(s('line', { x1: XL(f), x2: XL(f), y1: top - 8, y2: top + gap * (n - 1) + 8, stroke: 'var(--label-3)', 'stroke-width': 1.6 }));
  svg.appendChild(s('rect', { x: lefty ? XL(0) : nut - 4, y: top - 9, width: 5, height: gap * (n - 1) + 18, rx: 2, fill: 'var(--label-2)' }));
  // números de traste
  for (let f = 1; f <= frets; f++) if ([1, 3, 5, 7, 9, 12, 15].includes(f)) svg.appendChild(s('text', { x: X(f), y: H - 6, 'font-size': 10, 'text-anchor': 'middle', fill: 'var(--label-2)', 'font-weight': 600 }, f + ''));
  // cuerdas
  for (let st = 0; st < n; st++) {
    svg.appendChild(s('line', { x1: lefty ? 0 : nut, x2: lefty ? W - nut : W - 6, y1: Y(st), y2: Y(st), stroke: 'var(--label-2)', 'stroke-width': .8 + (n - 1 - (n - 1 - st)) * 0 + (st < n / 2 ? 1.6 - st * .2 : .9) }));
    svg.appendChild(s('text', { x: lefty ? W - 12 : 12, y: Y(st) + 3.5, 'font-size': 9.5, 'font-weight': 700, 'text-anchor': 'middle', fill: 'var(--label-2)' }, noteName(tuning[st] % 12)));
  }
  const layer = s('g'); svg.appendChild(layer);
  const dotEls = new Map();
  function draw(ms) {
    layer.replaceChildren(); dotEls.clear();
    for (const m of ms) {
      const g = s('g', { class: 'fb-dot' });
      const fill = m.color || (m.root ? 'var(--accent)' : m.ghost ? 'var(--fill-2)' : 'var(--label)');
      g.appendChild(s('circle', { cx: X(m.f), cy: Y(m.s), r: m.f === 0 ? 9 : 10.5, fill, stroke: m.f === 0 ? 'var(--bg)' : 'none', 'stroke-width': 2 }));
      const lab = m.label != null ? m.label : showNames ? noteName((tuning[m.s] + m.f) % 12) : '';
      if (lab !== '') g.appendChild(s('text', { x: X(m.f), y: Y(m.s) + 3.6, 'font-size': lab.length > 2 ? 8 : 10, 'font-weight': 700, 'text-anchor': 'middle', fill: m.root || m.color ? 'var(--on-accent)' : 'var(--bg)' }, lab));
      layer.appendChild(g); dotEls.set(m.s + ':' + m.f, g);
    }
  }
  draw(marks);
  if (onTap) {
    svg.style.cursor = 'pointer';
    svg.addEventListener('click', e => {
      const pt = svg.createSVGPoint(); pt.x = e.clientX; pt.y = e.clientY;
      const p = pt.matrixTransform(svg.getScreenCTM().inverse());
      const st = Math.round((top + gap * (n - 1) - p.y) / gap);
      if (st < 0 || st >= n) return;
      let px = lefty ? W - p.x : p.x;
      let f = 0; if (px > nut) { f = xs.findIndex(x => nut + x >= px); if (f < 0) f = frets; }
      onTap({ s: st, f, midi: tuning[st] + f });
    });
  }
  const wrap = h('div.fretboard-wrap'); wrap.appendChild(svg);
  wrap.update = draw;
  wrap.flash = (st, f) => { const g = dotEls.get(st + ':' + f); if (g) { g.classList.add('flash'); setTimeout(() => g.classList.remove('flash'), 220); } };
  wrap.scrollToFret = f => { requestAnimationFrame(() => { const ratio = (nut + xs[Math.max(0, f - 1)]) / W; wrap.scrollLeft = Math.max(0, ratio * svg.getBoundingClientRect().width - 20); }); };
  return wrap;
}

/** Teclado de piano. marks: Map(midi → {label, root, color}) */
export function keyboard({ from = 48, to = 72, marks = new Map(), onTap, height = 120, labels = 'marks' } = {}) {
  const isBlack = m => [1, 3, 6, 8, 10].includes(m % 12);
  const whites = []; for (let m = from; m <= to; m++) if (!isBlack(m)) whites.push(m);
  const ww = 34, W = whites.length * ww, H = height;
  const svg = s('svg', { viewBox: `0 0 ${W} ${H}`, width: W, height: H, role: 'img', 'aria-label': 'Teclado' });
  const keyEls = new Map();
  const xOf = new Map(); whites.forEach((m, i) => xOf.set(m, i * ww));
  const octLabels = new Map();
  whites.forEach((m, i) => {
    const r = s('rect', { x: i * ww + .5, y: .5, width: ww - 1, height: H - 1, rx: 5, fill: '#fff', stroke: 'rgba(0,0,0,.25)', class: 'kb-key' });
    r.dataset.midi = m; svg.appendChild(r); keyEls.set(m, r);
    if (m % 12 === 0) { const t = s('text', { x: i * ww + ww / 2, y: H - 8, 'font-size': 9, 'text-anchor': 'middle', fill: '#999', 'pointer-events': 'none' }, noteName(0) + (Math.floor(m / 12) - 1)); svg.appendChild(t); octLabels.set(m, t); }
  });
  for (let m = from; m <= to; m++) if (isBlack(m)) {
    const x = xOf.get(m - 1) + ww - 10;
    const r = s('rect', { x, y: 0, width: 20, height: H * .62, rx: 3, fill: '#1c1c1e', class: 'kb-key' });
    r.dataset.midi = m; svg.appendChild(r); keyEls.set(m, r);
  }
  const lab = s('g', { 'pointer-events': 'none' }); svg.appendChild(lab);
  function draw(mk) {
    lab.replaceChildren();
    keyEls.forEach(r => { r.style.fill = ''; });
    octLabels.forEach(t => { t.style.display = ''; });
    mk.forEach((v, m) => {
      const r = keyEls.get(m); if (!r) return;
      const black = isBlack(m);
      const strong = !!(v.color || v.root || v.fill);
      r.style.fill = v.color || (v.root ? 'var(--accent)' : v.fill) || (black ? 'color-mix(in srgb, var(--accent) 70%, #000)' : 'color-mix(in srgb, var(--accent) 24%, #fff)');
      if (v.label && octLabels.has(m)) octLabels.get(m).style.display = 'none';
      const x = +r.getAttribute('x') + +r.getAttribute('width') / 2;
      const y = black ? H * .62 - 9 : H - 12;
      if (v.label) {
        const t = s('text', { x, y, 'font-size': black ? 9 : 10.5, 'font-weight': 700, 'text-anchor': 'middle' }, v.label);
        t.style.fill = strong || black ? '#fff' : 'color-mix(in srgb, var(--accent) 60%, #000)';
        lab.appendChild(t);
      }
    });
  }
  draw(marks);
  let downKey = null;
  svg.addEventListener('pointerdown', e => {
    const t = e.target.closest('.kb-key'); if (!t) return;
    downKey = +t.dataset.midi; onTap && onTap(downKey);
    flash(downKey);
  });
  function flash(m) { const r = keyEls.get(m); if (!r) return; const old = r.style.fill; r.style.fill = 'var(--accent-2)'; setTimeout(() => { r.style.fill = old; }, 180); }
  const wrap = h('div.keyboard-wrap'); wrap.appendChild(svg);
  wrap.update = draw; wrap.flash = flash;
  wrap.scrollToMidi = m => requestAnimationFrame(() => { const x = xOf.get(m) || xOf.get(m - 1) || 0; wrap.scrollLeft = Math.max(0, x - 40); });
  return wrap;
}

export const degreeMark = (midiOrPc, rootPc) => degreeLabel(((midiOrPc - rootPc) % 12 + 12) % 12);
