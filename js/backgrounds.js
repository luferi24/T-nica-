// Fondos ilustrados: SVG generado en el dispositivo (sin descargas).
// Cada fondo tiene versión clara y oscura y usa el color de acento.
// Los detalles se concentran en los bordes para no estorbar la lectura.

const W = 390, H = 844;
const cache = new Map();

function rng(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const f = n => Math.round(n * 10) / 10;
const o = n => Math.round(n * 100) / 100;
const enc = s => 'data:image/svg+xml,' + s.replace(/\s{2,}/g, ' ').replace(/"/g, "'").replace(/%/g, '%25').replace(/#/g, '%23').replace(/</g, '%3C').replace(/>/g, '%3E');
const svg = (defs, body) => `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 ${W} ${H}' preserveAspectRatio='xMidYMid slice'><defs>${defs}</defs>${body}</svg>`;
const rect = (fill, extra = '') => `<rect width='${W}' height='${H}' fill='${fill}' ${extra}/>`;
const radial = (id, cx, cy, r, color, op, extra = '') => `<radialGradient id='${id}' cx='${cx}' cy='${cy}' r='${r}' ${extra}><stop offset='0' stop-color='${color}' stop-opacity='${op}'/><stop offset='1' stop-color='${color}' stop-opacity='0'/></radialGradient>`;
function shade(hex, amt) { // amt -1..1
  const n = parseInt(hex.slice(1), 16); let r = n >> 16, g = (n >> 8) & 255, b = n & 255;
  const t = amt < 0 ? 0 : 255, p = Math.abs(amt);
  r = Math.round((t - r) * p + r); g = Math.round((t - g) * p + g); b = Math.round((t - b) * p + b);
  return '#' + ((1 << 24) + (r << 16) + (g << 8) + b).toString(16).slice(1);
}

/* ---------- Grano fino (textura de película), en mosaico ---------- */
export function grain(dark) {
  const a = dark ? .032 : .026;
  return enc(`<svg xmlns='http://www.w3.org/2000/svg' width='160' height='160'><filter id='n' x='0' y='0'><feTurbulence type='fractalNoise' baseFrequency='.85' numOctaves='2' stitchTiles='stitch'/><feColorMatrix values='0 0 0 0 ${dark ? 1 : 0}  0 0 0 0 ${dark ? 1 : 0}  0 0 0 0 ${dark ? 1 : 0}  0 0 0 ${a * 9} -${a * 3.6}'/></filter><rect width='160' height='160' filter='url(#n)'/></svg>`);
}

/* ---------- Ondas sonoras ---------- */
function ondas(dark, acc) {
  const defs = `<linearGradient id='g' x1='0' x2='1'><stop offset='0' stop-color='${acc}'/><stop offset='.5' stop-color='#5AC8FA'/><stop offset='1' stop-color='#BF5AF2'/></linearGradient>`
    + radial('a', .12, .1, .62, acc, dark ? .42 : .2) + radial('b', .92, .86, .6, '#5AC8FA', dark ? .26 : .16) + radial('c', .9, .3, .45, '#BF5AF2', dark ? .18 : .1);
  let body = rect(dark ? '#05060b' : '#f7f8fc') + rect('url(#a)') + rect('url(#b)') + rect('url(#c)');
  const bundle = (cy, amp, n, k, op, sw, tilt) => {
    let s = '';
    for (let i = 0; i < n; i++) {
      const t = i / (n - 1), mid = Math.sin(Math.PI * t), ph = t * Math.PI * 1.7, a = amp * (.3 + .7 * mid);
      let d = '';
      for (let x = -12; x <= W + 12; x += 5) {
        const e = .22 + .78 * Math.sin(Math.PI * (x + 12) / (W + 24));
        const y = cy + a * e * Math.sin(k * (x / W) * Math.PI * 2 + ph) + (t - .5) * 26 * e + tilt * (x - W / 2);
        d += (x === -12 ? 'M' : 'L') + f(x) + ' ' + f(y);
      }
      s += `<path d='${d}' fill='none' stroke='url(#g)' stroke-width='${sw}' stroke-opacity='${o(op * (.3 + .7 * mid))}'/>`;
    }
    return s;
  };
  body += bundle(300, 74, 26, 1.55, dark ? .8 : .62, .85, -.08);
  body += bundle(712, 42, 16, 2.25, dark ? .5 : .4, .75, .04);
  return { base: dark ? '#05060b' : '#f7f8fc', svg: svg(defs, body) };
}

/* ---------- Espectro (analizador) ---------- */
function espectro(dark, acc) {
  const r = rng(11), top = 520, floor = H - 18, n = 52, bw = W / n;
  const k = dark ? 1 : .62;
  const defs = `<linearGradient id='bar' gradientUnits='userSpaceOnUse' x1='0' y1='${top}' x2='0' y2='${floor}'><stop offset='0' stop-color='${acc}' stop-opacity='${o(.95 * k)}'/><stop offset='.45' stop-color='#BF5AF2' stop-opacity='${o(.6 * k)}'/><stop offset='1' stop-color='#5E5CE6' stop-opacity='${o(.06 * k)}'/></linearGradient>`
    + radial('a', .5, -.05, .7, acc, dark ? .3 : .16) + radial('b', .5, 1.05, .75, '#5E5CE6', dark ? .3 : .14);
  const line = dark ? '#ffffff' : '#000000';
  let body = rect(dark ? '#05060a' : '#f6f7fb') + rect('url(#a)') + rect('url(#b)');
  for (let y = top - 60; y < H; y += 46) body += `<rect x='0' y='${y}' width='${W}' height='.6' fill='${line}' fill-opacity='${dark ? .06 : .07}'/>`;
  [50, 100, 200, 500, 1000, 2000, 5000, 10000].forEach(fr => { const x = W * Math.log10(fr / 20) / 3; body += `<rect x='${f(x)}' y='${top - 60}' width='.6' height='${H - top + 60}' fill='${line}' fill-opacity='${dark ? .05 : .06}'/>`; });
  const tops = [];
  for (let i = 0; i < n; i++) {
    let v = .58 + .22 * Math.sin(i * .19 + 1.2) + .13 * Math.sin(i * .61 + 2) + (r() - .5) * .22;
    v *= 1 - (i / n) * .5; if (i < 6) v *= .78 + i * .04;
    v = Math.max(.08, Math.min(1, v));
    const hgt = v * (floor - top), x = i * bw + 1.1, y = floor - hgt;
    tops.push([x + (bw - 2.2) / 2, y]);
    body += `<rect x='${f(x)}' y='${f(y)}' width='${f(bw - 2.2)}' height='${f(hgt)}' rx='1.6' fill='url(#bar)'/>`;
    body += `<rect x='${f(x)}' y='${f(y - 5 - r() * 12)}' width='${f(bw - 2.2)}' height='2' rx='1' fill='${acc}' fill-opacity='${o(.85 * k)}'/>`;
  }
  let d = `M${f(tops[0][0])} ${f(tops[0][1] - 16)}`;
  for (let i = 1; i < tops.length; i++) { const [x0, y0] = tops[i - 1], [x1, y1] = tops[i]; d += ` Q${f(x0)} ${f(y0 - 16)} ${f((x0 + x1) / 2)} ${f((y0 + y1) / 2 - 16)}`; }
  body += `<path d='${d}' fill='none' stroke='${acc}' stroke-width='7' stroke-opacity='${o(.14 * k)}' stroke-linecap='round'/><path d='${d}' fill='none' stroke='${acc}' stroke-width='1.6' stroke-opacity='${o(.9 * k)}' stroke-linecap='round'/>`;
  return { base: dark ? '#05060a' : '#f6f7fb', svg: svg(defs, body) };
}

/* ---------- Teclado de piano ---------- */
function teclado(dark, acc) {
  const kw = 34, kh = 196, nW = 26;
  const defs = `<linearGradient id='wk' x1='0' y1='0' x2='0' y2='1'><stop offset='0' stop-color='${dark ? '#34343a' : '#ffffff'}'/><stop offset='.92' stop-color='${dark ? '#1d1d22' : '#efeeea'}'/><stop offset='1' stop-color='${dark ? '#141418' : '#d9d7d1'}'/></linearGradient>`
    + `<linearGradient id='bk' x1='0' y1='0' x2='0' y2='1'><stop offset='0' stop-color='${dark ? '#060607' : '#1c1c20'}'/><stop offset='.85' stop-color='${dark ? '#16161a' : '#0b0b0d'}'/><stop offset='1' stop-color='${dark ? '#26262b' : '#2c2c31'}'/></linearGradient>`
    + `<linearGradient id='lid' x1='0' y1='0' x2='0' y2='1'><stop offset='0' stop-color='#000' stop-opacity='0'/><stop offset='.5' stop-color='${dark ? '#0b0b0e' : '#3a3a42'}' stop-opacity='${dark ? 1 : .55}'/><stop offset='1' stop-color='${dark ? '#1e1e24' : '#55555e'}' stop-opacity='${dark ? 1 : .7}'/></linearGradient>`
    + `<linearGradient id='sh' x1='0' y1='0' x2='0' y2='1'><stop offset='0' stop-color='#000' stop-opacity='${dark ? .55 : .22}'/><stop offset='1' stop-color='#000' stop-opacity='0'/></linearGradient>`
    + `<linearGradient id='hit' x1='0' y1='0' x2='0' y2='1'><stop offset='0' stop-color='${acc}' stop-opacity='.15'/><stop offset='1' stop-color='${acc}' stop-opacity='${dark ? .75 : .5}'/></linearGradient>`
    + radial('a', .5, -.02, .75, acc, dark ? .34 : .18) + radial('b', .95, .62, .55, '#FFB340', dark ? .2 : .16) + radial('c', 0, .95, .5, '#5E5CE6', dark ? .22 : .1);
  let keys = `<rect x='-20' y='-64' width='${nW * kw + 40}' height='60' fill='url(#lid)'/><rect x='-20' y='-12' width='${nW * kw + 40}' height='12' fill='#7A1022' fill-opacity='${dark ? .85 : .75}'/>`;
  keys += `<rect x='0' y='${kh}' width='${nW * kw}' height='70' fill='url(#sh)'/>`;
  const lit = new Set([14, 16, 18]); // acorde de Do mayor, al centro
  for (let i = 0; i < nW; i++) {
    keys += `<rect x='${i * kw + .6}' y='0' width='${kw - 1.2}' height='${kh}' rx='4' fill='url(#wk)' stroke='${dark ? '#000' : '#b7b4ad'}' stroke-opacity='.7' stroke-width='.8'/>`;
    if (lit.has(i)) keys += `<rect x='${i * kw + .6}' y='0' width='${kw - 1.2}' height='${kh}' rx='4' fill='url(#hit)'/>`;
  }
  for (let oc = 0; oc < 4; oc++) [0, 1, 3, 4, 5].forEach(j => {
    const wi = oc * 7 + j; if (wi >= nW - 1) return;
    const x = (wi + 1) * kw - 11;
    keys += `<rect x='${x}' y='0' width='22' height='122' rx='3' fill='url(#bk)'/><rect x='${x + 3}' y='2' width='2' height='112' rx='1' fill='#fff' fill-opacity='${dark ? .08 : .14}'/>`;
  });
  const body = rect(dark ? '#06060a' : '#f6f3ee') + rect('url(#a)') + rect('url(#b)') + rect('url(#c)')
    + `<g opacity='${dark ? .9 : .72}' transform='translate(195 660) rotate(-14) translate(${-nW * kw / 2} -96)'>${keys}</g>`;
  return { base: dark ? '#06060a' : '#f6f3ee', svg: svg(defs, body) };
}

/* ---------- Diapasón de guitarra ---------- */
function cuerdas(dark, acc) {
  const r = rng(5), BW = 1320, BH = 214, L = 2250;
  const wood = dark ? ['#2a170e', '#3b2215', '#2a170e'] : ['#e2c08a', '#f0d6a8', '#ddb882'];
  const defs = `<linearGradient id='wd' x1='0' y1='0' x2='0' y2='1'><stop offset='0' stop-color='${wood[0]}'/><stop offset='.5' stop-color='${wood[1]}'/><stop offset='1' stop-color='${wood[2]}'/></linearGradient>`
    + `<linearGradient id='fr' x1='0' y1='0' x2='1' y2='0'><stop offset='0' stop-color='#7d7d80'/><stop offset='.5' stop-color='#f4f4f6'/><stop offset='1' stop-color='#6f6f72'/></linearGradient>`
    + `<linearGradient id='st' x1='0' y1='0' x2='0' y2='1'><stop offset='0' stop-color='#ffffff'/><stop offset='.55' stop-color='#a7a7ab'/><stop offset='1' stop-color='#e6e6e8'/></linearGradient>`
    + `<linearGradient id='br' x1='0' y1='0' x2='0' y2='1'><stop offset='0' stop-color='#fff1cf'/><stop offset='.55' stop-color='#b8894a'/><stop offset='1' stop-color='#e9c88c'/></linearGradient>`
    + `<radialGradient id='pe'><stop offset='0' stop-color='#ffffff'/><stop offset='.6' stop-color='#dfe7ee'/><stop offset='1' stop-color='#aebac6'/></radialGradient>`
    + radial('a', .9, .08, .6, '#FF9F43', dark ? .22 : .2) + radial('b', .05, .95, .6, acc, dark ? .3 : .16) + radial('c', .2, .1, .5, acc, dark ? .16 : .1);
  let g = `<rect x='0' y='12' width='${BW}' height='${BH}' fill='#000' fill-opacity='${dark ? .5 : .18}'/>`;
  g += `<rect width='${BW}' height='${BH}' fill='url(#wd)'/>`;
  for (let i = 0; i < 34; i++) {
    const y0 = 4 + r() * (BH - 8), a = 1 + r() * 2.5, k = .004 + r() * .006, ph = r() * 6;
    let d = ''; for (let x = 0; x <= BW; x += 20) d += (x ? 'L' : 'M') + x + ' ' + f(y0 + a * Math.sin(x * k + ph));
    g += `<path d='${d}' fill='none' stroke='${dark ? '#000' : '#7b4a1e'}' stroke-opacity='${o((dark ? .2 : .13) * (.5 + r()))}' stroke-width='${o(.5 + r() * 1.1)}'/>`;
  }
  g += `<rect width='${BW}' height='3' fill='#efe6d2' fill-opacity='.75'/><rect y='${BH - 3}' width='${BW}' height='3' fill='#efe6d2' fill-opacity='.75'/>`;
  g += `<rect x='26' width='14' height='${BH}' fill='#efe7d2'/>`;
  const fx = nf => 40 + L * (1 - Math.pow(2, -nf / 12));
  for (let nf = 1; nf <= 16; nf++) g += `<rect x='${f(fx(nf) - 2.2)}' width='4.4' height='${BH}' fill='url(#fr)'/>`;
  [3, 5, 7, 9, 15].forEach(nf => { g += `<circle cx='${f((fx(nf - 1) + fx(nf)) / 2)}' cy='${BH / 2}' r='9' fill='url(#pe)'/>`; });
  const c12 = (fx(11) + fx(12)) / 2; g += `<circle cx='${f(c12)}' cy='${BH * .28}' r='9' fill='url(#pe)'/><circle cx='${f(c12)}' cy='${BH * .72}' r='9' fill='url(#pe)'/>`;
  const widths = [1.1, 1.45, 1.9, 2.5, 3.1, 3.7];
  widths.forEach((w, s) => {
    const y = 22 + s * ((BH - 44) / 5);
    g += `<rect y='${f(y + 3)}' width='${BW}' height='${f(w * 1.3)}' fill='#000' fill-opacity='${dark ? .38 : .2}'/>`;
    g += `<rect y='${f(y - w / 2)}' width='${BW}' height='${w}' fill='url(#${s >= 3 ? 'br' : 'st'})'/>`;
    if (s >= 3) g += `<line x1='0' y1='${f(y)}' x2='${BW}' y2='${f(y)}' stroke='#000' stroke-opacity='.28' stroke-width='${w}' stroke-dasharray='.8 1.1'/>`;
  });
  const body = rect(dark ? '#0a0705' : '#faf6ef') + rect('url(#a)') + rect('url(#b)') + rect('url(#c)')
    + `<g opacity='${dark ? .8 : .62}' transform='translate(195 640) rotate(-24) translate(-560 ${-BH / 2})'>${g}</g>`;
  return { base: dark ? '#0a0705' : '#faf6ef', svg: svg(defs, body) };
}

/* ---------- Luces (bokeh de escenario) ---------- */
function luces(dark, acc) {
  const r = rng(23), k = dark ? 1 : .62;
  const cols = [acc, '#FFB340', '#FF6B8B', '#64D2FF', '#BF5AF2'];
  let defs = `<linearGradient id='bg' x1='0' y1='0' x2='0' y2='1'><stop offset='0' stop-color='${dark ? '#0d0916' : '#fbf8f5'}'/><stop offset='1' stop-color='${dark ? '#050409' : '#f3f0f7'}'/></linearGradient>`;
  cols.forEach((c, i) => {
    defs += `<radialGradient id='d${i}'><stop offset='0' stop-color='${c}' stop-opacity='${o(.1 * k)}'/><stop offset='.78' stop-color='${c}' stop-opacity='${o(.2 * k)}'/><stop offset='.93' stop-color='${c}' stop-opacity='${o(.42 * k)}'/><stop offset='1' stop-color='${c}' stop-opacity='0'/></radialGradient>`;
    defs += `<radialGradient id='s${i}'><stop offset='0' stop-color='${c}' stop-opacity='${o(.38 * k)}'/><stop offset='1' stop-color='${c}' stop-opacity='0'/></radialGradient>`;
  });
  const items = [];
  for (let i = 0; i < 58; i++) {
    const topZone = r() < .72;
    const y = topZone ? r() * 430 - 20 : 560 + r() * 300;
    const soft = r() < .3, rad = (8 + Math.pow(r(), 2) * 56) * (soft ? 1.7 : 1);
    items.push({ x: r() * (W + 40) - 20, y, rad, id: (soft ? 's' : 'd') + Math.floor(r() * cols.length) });
  }
  items.sort((a, b) => b.rad - a.rad);
  let body = rect('url(#bg)');
  items.forEach(c => { body += `<circle cx='${f(c.x)}' cy='${f(c.y)}' r='${f(c.rad)}' fill='url(#${c.id})'/>`; });
  return { base: dark ? '#07060c' : '#f8f5f6', svg: svg(defs, body) };
}

/* ---------- Cielo nocturno / amanecer ---------- */
function noche(dark, acc) {
  const r = rng(31);
  let defs, body;
  const ridge = (baseY, amp, seed, step = 10) => {
    const q = rng(seed); let d = `M-10 ${H + 10} L-10 ${baseY}`;
    const p1 = q() * 6, p2 = q() * 6, p3 = q() * 6;
    for (let x = -10; x <= W + 10; x += step) d += ` L${x} ${f(baseY - amp * (.55 * Math.sin(x * .011 + p1) + .3 * Math.sin(x * .027 + p2) + .15 * Math.sin(x * .07 + p3)) - q() * amp * .12)}`;
    return d + ` L${W + 10} ${H + 10} Z`;
  };
  if (dark) {
    defs = `<linearGradient id='sky' x1='0' y1='0' x2='0' y2='1'><stop offset='0' stop-color='#02030a'/><stop offset='.62' stop-color='#0a0f2a'/><stop offset='1' stop-color='#1a1236'/></linearGradient>`
      + radial('n1', .5, .5, .5, '#7B4DFF', .32) + radial('n2', .5, .5, .5, acc, .26) + radial('n3', .5, .5, .5, '#3FB8FF', .22) + radial('mw', .5, .5, .5, '#ffffff', .1);
    body = rect('url(#sky)')
      + `<ellipse cx='200' cy='330' rx='430' ry='86' fill='url(#mw)' transform='rotate(-32 200 330)'/>`
      + `<ellipse cx='80' cy='190' rx='220' ry='140' fill='url(#n1)'/><ellipse cx='330' cy='420' rx='200' ry='130' fill='url(#n2)'/><ellipse cx='260' cy='120' rx='170' ry='110' fill='url(#n3)'/>`;
    const tints = ['#ffffff', '#ffffff', '#ffffff', '#cfe0ff', '#ffe2c4'];
    for (let i = 0; i < 300; i++) {
      let x, y;
      if (i % 2) { const t = r(); x = -40 + t * 480; y = 330 + (200 - x) * Math.tan(32 * Math.PI / 180) * .62 + (r() + r() + r() - 1.5) * 70; } else { x = r() * W; y = r() * 700; }
      if (y < 0 || y > 720) continue;
      const big = r() > .88;
      body += `<circle cx='${f(x)}' cy='${f(y)}' r='${f(big ? .9 + r() * .7 : .3 + r() * .55)}' fill='${tints[Math.floor(r() * tints.length)]}' fill-opacity='${o(.3 + r() * .7)}'/>`;
    }
    for (let i = 0; i < 9; i++) {
      const x = 20 + r() * 350, y = 30 + r() * 560, l = 5 + r() * 4;
      body += `<circle cx='${f(x)}' cy='${f(y)}' r='6' fill='#ffffff' fill-opacity='.08'/><path d='M${f(x - l)} ${f(y)}H${f(x + l)}M${f(x)} ${f(y - l)}V${f(y + l)}' stroke='#fff' stroke-opacity='.75' stroke-width='.55'/><circle cx='${f(x)}' cy='${f(y)}' r='1.3' fill='#fff'/>`;
    }
    body += `<path d='${ridge(700, 70, 3)}' fill='#1f2752'/><path d='${ridge(752, 60, 8)}' fill='#121735'/><path d='${ridge(800, 44, 13, 8)}' fill='#070919'/>`;
  } else {
    defs = `<linearGradient id='sky' x1='0' y1='0' x2='0' y2='1'><stop offset='0' stop-color='#dde6ff'/><stop offset='.45' stop-color='#efe6ff'/><stop offset='.78' stop-color='#ffe5dc'/><stop offset='1' stop-color='#fff2e4'/></linearGradient>`
      + radial('sun', .72, .82, .5, '#FFAE5E', .5) + radial('cl', .5, .5, .5, '#ffffff', .75) + radial('ac', .1, .05, .6, acc, .14);
    body = rect('url(#sky)') + rect('url(#sun)') + rect('url(#ac)');
    for (let i = 0; i < 7; i++) body += `<ellipse cx='${f(r() * W)}' cy='${f(80 + r() * 480)}' rx='${f(80 + r() * 90)}' ry='${f(10 + r() * 12)}' fill='url(#cl)'/>`;
    body += `<path d='${ridge(700, 70, 3)}' fill='#d9d2ef'/><path d='${ridge(752, 60, 8)}' fill='#c6bfe7'/><path d='${ridge(800, 44, 13, 8)}' fill='#b2a9de'/>`;
  }
  return { base: dark ? '#03040c' : '#f2ecfb', svg: svg(defs, body) };
}

/* ---------- Estudio acústico (espuma) ---------- */
function acustico(dark, acc) {
  const L = dark ? '#303137' : '#f4f5f7', D = dark ? '#141518' : '#cfd2d8', E = dark ? '#08090a' : '#b9bcc4';
  const s = 42, w = s / 3;
  let A = '', B = '';
  for (let i = 0; i < 3; i++) {
    A += `<path d='M${f(i * w)} 0h${f(w / 2)}v${s}h${f(-w / 2)}z' fill='url(#fl)'/><path d='M${f(i * w + w / 2)} 0h${f(w / 2)}v${s}h${f(-w / 2)}z' fill='url(#fd)'/><rect x='${f(i * w + w - .6)}' width='1.2' height='${s}' fill='${E}'/>`;
    B += `<path d='M${s} ${f(i * w)}v${f(w / 2)}h${-s}v${f(-w / 2)}z' fill='url(#fl2)'/><path d='M${s} ${f(i * w + w / 2)}v${f(w / 2)}h${-s}v${f(-w / 2)}z' fill='url(#fd2)'/><rect y='${f(i * w + w - .6)}' width='${s}' height='1.2' fill='${E}'/>`;
  }
  const lin = (id, x2, a, b) => `<linearGradient id='${id}' x1='0' y1='0' x2='${x2 ? 1 : 0}' y2='${x2 ? 0 : 1}'><stop offset='0' stop-color='${a}'/><stop offset='1' stop-color='${b}'/></linearGradient>`;
  const defs = lin('fl', 1, shade(L, dark ? -.25 : -.06), L) + lin('fd', 1, D, shade(D, dark ? -.4 : -.08)) + lin('fl2', 0, shade(L, dark ? -.25 : -.06), L) + lin('fd2', 0, D, shade(D, dark ? -.4 : -.08))
    + `<pattern id='p' width='${s * 2}' height='${s * 2}' patternUnits='userSpaceOnUse'><g>${A}</g><g transform='translate(${s} 0)'>${B}</g><g transform='translate(0 ${s})'>${B}</g><g transform='translate(${s} ${s})'>${A}</g></pattern>`
    + `<pattern id='seam' width='${s * 4}' height='${s * 4}' patternUnits='userSpaceOnUse'><rect width='${s * 4}' height='1.6' fill='${E}'/><rect width='1.6' height='${s * 4}' fill='${E}'/></pattern>`
    + `<linearGradient id='wash' x1='0' y1='0' x2='0' y2='1'><stop offset='0' stop-color='${acc}' stop-opacity='${dark ? .34 : .2}'/><stop offset='.3' stop-color='${acc}' stop-opacity='0'/></linearGradient>`
    + radial('lt', .5, .02, .9, '#ffffff', dark ? .09 : .45) + radial('vg', .5, .45, .8, '#000000', 0, `fx='.5' fy='.45'`).replace(`<stop offset='1' stop-color='#000000' stop-opacity='0'/>`, `<stop offset='.6' stop-color='#000' stop-opacity='0'/><stop offset='1' stop-color='#000' stop-opacity='${dark ? .55 : .14}'/>`);
  const body = rect(dark ? '#141518' : '#e6e8ec') + rect('url(#p)') + rect('url(#seam)') + rect(dark ? '#000' : '#fff', `fill-opacity='${dark ? .18 : .22}'`) + rect('url(#lt)') + rect('url(#wash)') + rect('url(#vg)');
  return { base: dark ? '#111214' : '#e9ebee', svg: svg(defs, body) };
}

/* ---------- Madera ---------- */
function madera(dark, acc) {
  const r = rng(17), pw = W / 4;
  const baseC = dark ? '#3b2416' : '#dcbf94';
  const defs = radial('lt', .5, -.05, .85, dark ? '#FFB070' : '#ffffff', dark ? .2 : .55) + radial('ac', .1, 1, .55, acc, dark ? .16 : .1)
    + `<linearGradient id='pl' x1='0' y1='0' x2='1' y2='0'><stop offset='0' stop-color='#000' stop-opacity='.12'/><stop offset='.08' stop-color='#000' stop-opacity='0'/><stop offset='.92' stop-color='#fff' stop-opacity='0'/><stop offset='1' stop-color='#fff' stop-opacity='.05'/></linearGradient>`;
  let body = rect(baseC);
  for (let p = 0; p < 4; p++) {
    const x0 = p * pw, col = shade(baseC, (r() - .5) * .16);
    body += `<rect x='${f(x0)}' width='${f(pw)}' height='${H}' fill='${col}'/>`;
    const kx = x0 + pw * (.3 + r() * .4), ky = 80 + r() * 680, hasKnot = r() < .55;
    for (let i = 0; i < 26; i++) {
      const xi = x0 + (i + .5) * pw / 26, a1 = 1.5 + r() * 3, k1 = .004 + r() * .006, ph = r() * 6, a2 = .4 + r(), k2 = .02 + r() * .03;
      let d = '';
      for (let y = -10; y <= H + 10; y += 14) {
        let x = xi + a1 * Math.sin(y * k1 + ph) + a2 * Math.sin(y * k2 + ph * 2);
        if (hasKnot) { const dy = (y - ky) / 46, dx = xi - kx; const bump = Math.exp(-dy * dy) * 16 * Math.sign(dx || 1) * Math.exp(-Math.abs(dx) / 22); x += bump; }
        d += (y === -10 ? 'M' : 'L') + f(x) + ' ' + y;
      }
      const light = r() < .22;
      body += `<path d='${d}' fill='none' stroke='${light ? (dark ? '#ffd9a8' : '#fff4e2') : (dark ? '#120904' : '#8b5a2b')}' stroke-opacity='${o(light ? (dark ? .08 : .3) : (dark ? .42 : .22) * (.5 + r()))}' stroke-width='${o(.5 + r() * 1.2)}'/>`;
    }
    if (hasKnot) for (let j = 1; j <= 5; j++) body += `<ellipse cx='${f(kx)}' cy='${f(ky)}' rx='${f(j * 3.4)}' ry='${f(j * 7.5)}' fill='none' stroke='${dark ? '#0e0603' : '#7a4a20'}' stroke-opacity='${o((dark ? .35 : .2) * (1 - j / 7))}' stroke-width='1'/>`;
    body += `<rect x='${f(x0)}' width='${f(pw)}' height='${H}' fill='url(#pl)'/>`;
    let jy = -r() * 300; while (jy < H) { jy += 260 + r() * 300; body += `<rect x='${f(x0)}' y='${f(jy)}' width='${f(pw)}' height='1.4' fill='#000' fill-opacity='${dark ? .5 : .25}'/>`; }
    body += `<rect x='${f(x0 - .8)}' width='1.6' height='${H}' fill='#000' fill-opacity='${dark ? .6 : .3}'/><rect x='${f(x0 + .8)}' width='.8' height='${H}' fill='#fff' fill-opacity='${dark ? .05 : .25}'/>`;
  }
  body += rect(dark ? '#000' : '#fff', `fill-opacity='${dark ? .2 : .26}'`) + rect('url(#lt)') + rect('url(#ac)');
  return { base: dark ? '#1c120b' : '#ead9bf', svg: svg(defs, body) };
}

/* ---------- Consola de mezcla ---------- */
function consola(dark, acc) {
  const r = rng(41), n = 8, cw = W / n;
  const defs = `<radialGradient id='kn' cx='.4' cy='.35' r='.7'><stop offset='0' stop-color='${dark ? '#4a4b52' : '#ffffff'}'/><stop offset='1' stop-color='${dark ? '#1b1c20' : '#c4c6cd'}'/></radialGradient>`
    + `<linearGradient id='cap' x1='0' y1='0' x2='0' y2='1'><stop offset='0' stop-color='${dark ? '#5a5b62' : '#ffffff'}'/><stop offset='.5' stop-color='${dark ? '#34353a' : '#e2e3e7'}'/><stop offset='1' stop-color='${dark ? '#1f2024' : '#b9bbc2'}'/></linearGradient>`
    + `<linearGradient id='capA' x1='0' y1='0' x2='0' y2='1'><stop offset='0' stop-color='${shade(acc, .25)}'/><stop offset='1' stop-color='${shade(acc, -.35)}'/></linearGradient>`
    + radial('lt', .5, 0, .85, '#ffffff', dark ? .07 : .5) + radial('ac', .9, 1, .6, acc, dark ? .2 : .1);
  const ring = ['#FF453A', '#30D158', '#0A84FF', '#FFD60A'];
  const fg = dark ? '#ffffff' : '#1c1c1e';
  let g = '';
  for (let c = 0; c < n; c++) {
    const cx = c * cw + cw / 2;
    g += `<rect x='${f(c * cw)}' width='1' height='${H}' fill='#000' fill-opacity='${dark ? .7 : .14}'/><rect x='${f(c * cw + 1)}' width='.8' height='${H}' fill='#fff' fill-opacity='${dark ? .05 : .6}'/>`;
    [190, 250, 310, 370].forEach((y, i) => {
      const a = (-135 + r() * 270) * Math.PI / 180;
      g += `<circle cx='${f(cx)}' cy='${y}' r='16.5' fill='none' stroke='${ring[i]}' stroke-opacity='${dark ? .55 : .45}' stroke-width='1.6'/><circle cx='${f(cx)}' cy='${y}' r='12.5' fill='url(#kn)' stroke='#000' stroke-opacity='${dark ? .5 : .18}'/>`
        + `<line x1='${f(cx)}' y1='${y}' x2='${f(cx + Math.sin(a) * 10)}' y2='${f(y - Math.cos(a) * 10)}' stroke='${fg}' stroke-opacity='.85' stroke-width='1.6' stroke-linecap='round'/>`;
    });
    const m = r() < .25, so = !m && r() < .2;
    g += `<rect x='${f(cx - 17)}' y='412' width='15' height='10' rx='2.5' fill='${m ? '#FF9F0A' : dark ? '#2a2b30' : '#cfd1d6'}'/><rect x='${f(cx + 2)}' y='412' width='15' height='10' rx='2.5' fill='${so ? '#30D158' : dark ? '#2a2b30' : '#cfd1d6'}'/>`;
    const sx = cx - 6, y0 = 470, y1 = 800;
    for (let y = y0; y <= y1; y += 22) g += `<rect x='${f(sx - 11)}' y='${y}' width='${y === 536 ? 9 : 6}' height='${y === 536 ? 1.4 : .8}' fill='${fg}' fill-opacity='.35'/>`;
    g += `<rect x='${f(sx - 2)}' y='${y0}' width='4' height='${y1 - y0}' rx='2' fill='${dark ? '#000' : '#8d9097'}' fill-opacity='.85'/>`;
    const level = 6 + Math.floor(r() * 13);
    for (let s = 0; s < 22; s++) {
      const y = y1 - 10 - s * 14.6, col = s < 14 ? '#30D158' : s < 18 ? '#FFD60A' : '#FF453A';
      g += `<rect x='${f(cx + 10)}' y='${f(y)}' width='6' height='10' rx='1.5' fill='${col}' fill-opacity='${s < level ? (dark ? .9 : .8) : (dark ? .1 : .14)}'/>`;
    }
    const fy = 520 + r() * 210, master = c === n - 1;
    g += `<rect x='${f(sx - 15)}' y='${f(fy + 4)}' width='30' height='20' rx='3' fill='#000' fill-opacity='${dark ? .5 : .18}'/><rect x='${f(sx - 15)}' y='${f(fy)}' width='30' height='20' rx='3' fill='url(#${master ? 'capA' : 'cap'})'/><rect x='${f(sx - 11)}' y='${f(fy + 9.4)}' width='22' height='1.4' fill='${master ? '#fff' : fg}' fill-opacity='.85'/>`;
  }
  const body = rect(dark ? '#111215' : '#e8e9ed') + `<g opacity='${dark ? .62 : .55}'>${g}</g>` + rect('url(#lt)') + rect('url(#ac)');
  return { base: dark ? '#0f1013' : '#e8e9ed', svg: svg(defs, body) };
}

/* ---------- Holográfico: portal de cristal con estelas radiales y destellos iridiscentes ---------- */
function holo(dark, acc) {
  const r = rng(91), cx = 195, cy = 470;
  const base = dark ? '#05060A' : '#EEF0F6';
  const iri = ['#6DF2FF', '#C18CFF', '#FF7AD9', '#FFD36D', '#B8FF8A'];
  let defs = `<filter id='b18' x='-50%' y='-50%' width='200%' height='200%'><feGaussianBlur stdDeviation='14'/></filter><filter id='b3' x='-20%' y='-20%' width='140%' height='140%'><feGaussianBlur stdDeviation='2.2'/></filter>`;
  iri.forEach((c, i) => { defs += `<linearGradient id='e${i}' x1='0' y1='0' x2='1' y2='1'><stop offset='0' stop-color='${c}'/><stop offset='.5' stop-color='${iri[(i + 1) % 5]}'/><stop offset='1' stop-color='${iri[(i + 3) % 5]}'/></linearGradient>`; });
  defs += `<linearGradient id='pet' x1='0' y1='0' x2='1' y2='0'><stop offset='0' stop-color='${dark ? '#8A93AA' : '#FFFFFF'}' stop-opacity='0'/><stop offset='.45' stop-color='${dark ? '#9AA3BB' : '#FFFFFF'}' stop-opacity='.55'/><stop offset='1' stop-color='${dark ? '#3A4052' : '#C8CEDF'}' stop-opacity='0'/></linearGradient>`
    + `<radialGradient id='core' cx='.5' cy='.56' r='.28'><stop offset='0' stop-color='${acc}' stop-opacity='${dark ? .16 : .12}'/><stop offset='1' stop-color='${acc}' stop-opacity='0'/></radialGradient>`
    + `<radialGradient id='vig' cx='.5' cy='.56' r='.7'><stop offset='.5' stop-color='${base}' stop-opacity='0'/><stop offset='1' stop-color='${dark ? '#000' : '#E2E6F0'}' stop-opacity='${dark ? .85 : .5}'/></radialGradient>`;
  const P = (ang, rad) => [cx + Math.cos(ang) * rad, cy + Math.sin(ang) * rad * 1.08];
  const path = pts => 'M' + pts.map(q => f(q[0]) + ' ' + f(q[1])).join('L') + 'Z';
  // 1) estelas radiales difuminadas (sensación de movimiento)
  let petals = '';
  for (let i = 0; i < 46; i++) {
    const a = i / 46 * Math.PI * 2 + (r() - .5) * .12, r0 = 90 + r() * 40, r1 = 260 + r() * 260, w = .05 + r() * .08;
    const col = r() < .3 ? `url(#e${Math.floor(r() * 5)})` : 'url(#pet)';
    petals += `<path d='${path([P(a - w * .4, r0), P(a - w, r1), P(a + w, r1), P(a + w * .4, r0)])}' fill='${col}' fill-opacity='${o((dark ? .22 : .3) + r() * .3)}' transform='rotate(0)'/>`;
  }
  // 2) anillo de cristales con bordes iridiscentes
  let ring = '';
  for (let i = 0; i < 34; i++) {
    const a = r() * Math.PI * 2, rad = 120 + (r() - .5) * 46, sz = 18 + r() * 46, rot = a + (r() - .5) * 1.6;
    const [x, y] = P(a, rad);
    const pts = [[x, y], [x + Math.cos(rot) * sz, y + Math.sin(rot) * sz], [x + Math.cos(rot + 2.1) * sz * .7, y + Math.sin(rot + 2.1) * sz * .7]];
    if (r() < .5) pts.push([x + Math.cos(rot + 1) * sz * .9, y + Math.sin(rot + 1) * sz * .9]);
    ring += `<path d='${path(pts)}' fill='${dark ? '#12141C' : '#FFFFFF'}' fill-opacity='${o(dark ? .55 : .5)}' stroke='url(#e${Math.floor(r() * 5)})' stroke-width='${o(.8 + r() * 1.2)}' stroke-opacity='${o((dark ? .45 : .55) + r() * .35)}'/>`;
  }
  // 3) destellos nítidos (bordes de luz)
  let glint = '';
  for (let i = 0; i < 9; i++) {
    const a = r() * Math.PI * 2, rad = 110 + r() * 40, len = .25 + r() * .5;
    const [x0, y0] = P(a, rad), [x1, y1] = P(a + len, rad + (r() - .5) * 20);
    glint += `<path d='M${f(x0)} ${f(y0)}Q${f(cx + Math.cos(a + len / 2) * (rad + 18))} ${f(cy + Math.sin(a + len / 2) * (rad + 18) * 1.08)} ${f(x1)} ${f(y1)}' fill='none' stroke='url(#e${i % 5})' stroke-width='${o(1.2 + r() * 1.6)}' stroke-linecap='round' stroke-opacity='.9'/>`;
  }
  const body = rect(base) + `<g filter='url(#b18)'>${petals}</g>` + rect('url(#core)') + `<g filter='url(#b3)' opacity='.85'>${ring}</g>` + `<g opacity='${dark ? .75 : .6}'>${ring}</g>` + glint + rect('url(#vig)');
  return { base, svg: svg(defs, body) };
}

export const ART = {
  ondas: { name: 'Ondas', draw: ondas },
  espectro: { name: 'Espectro', draw: espectro },
  teclado: { name: 'Teclado', draw: teclado },
  cuerdas: { name: 'Diapasón', draw: cuerdas },
  luces: { name: 'Luces', draw: luces },
  noche: { name: 'Noche / Amanecer', draw: noche },
  acustico: { name: 'Estudio acústico', draw: acustico },
  madera: { name: 'Madera', draw: madera },
  consola: { name: 'Consola', draw: consola },
  holo: { name: 'Holográfico', draw: holo },
};

/** Devuelve { base, url } del fondo pedido (en memoria tras la primera vez). */
export function artFor(id, dark, accent) {
  const acc = /^#[0-9a-f]{6}$/i.test(accent || '') ? accent : '#FA2D48';
  const key = id + '|' + dark + '|' + acc;
  if (!cache.has(key)) {
    const a = ART[id]; if (!a) return null;
    const { base, svg: s } = a.draw(dark, acc);
    cache.set(key, { base, url: enc(s) });
  }
  return cache.get(key);
}
