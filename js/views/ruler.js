// Regla deslizable (tempo / tono) inspirada en Moises.
import { h, ic } from '../ui.js';

export function ruler({ min, max, value, step = 1, px = 14, major = 5, onInput, onChange, format = v => String(v), label = '', original, resetLabel = 'Volver al original', bubbleFmt } = {}) {
  let v = value;
  const canvas = h('canvas');
  const rl = h('div.ruler', { role: 'slider', tabindex: 0, 'aria-valuemin': min, 'aria-valuemax': max, 'aria-valuenow': v, 'aria-label': label || 'Valor' }, canvas);
  const bubble = h('div.ruler-bubble', format(v));
  const lab = h('div.ruler-label', label);
  const minus = h('button.icon-btn', { type: 'button', 'aria-label': 'Menos', onclick: () => set(v - step, true) }, ic('minus'));
  const plus = h('button.icon-btn', { type: 'button', 'aria-label': 'Más', onclick: () => set(v + step, true) }, ic('plus'));
  const reset = original != null ? h('button.ruler-reset', { type: 'button', onclick: () => set(original, true) }, resetLabel) : null;
  const el = h('div.ruler-box', lab, bubble, h('div.ruler-head', minus, rl, plus), reset);
  function draw() {
    const dpr = Math.min(2, devicePixelRatio || 1), W = rl.clientWidth, H = rl.clientHeight;
    if (!W) return;
    if (canvas.width !== W * dpr) { canvas.width = W * dpr; canvas.height = H * dpr; }
    const g = canvas.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H);
    const cs = getComputedStyle(el);
    const c2 = cs.getPropertyValue('--label-3').trim(), c1 = cs.getPropertyValue('--label').trim(), acc = cs.getPropertyValue('--accent').trim();
    const cx = W / 2;
    const first = Math.ceil((v - cx / px * step) / step) * step;
    for (let t = first; (t - v) / step * px + cx <= W; t += step) {
      if (t < min - 1e-9 || t > max + 1e-9) continue;
      const x = cx + (t - v) / step * px;
      const isMajor = Math.round(t / step) % major === 0;
      const isOrig = original != null && Math.abs(t - original) < step / 2;
      g.strokeStyle = isOrig ? acc : isMajor ? c1 : c2; g.lineWidth = isMajor || isOrig ? 2 : 1.2; g.globalAlpha = isMajor || isOrig ? .9 : .6;
      const hh = isOrig ? H * .7 : isMajor ? H * .55 : H * .32;
      g.beginPath(); g.moveTo(x, (H - hh) / 2); g.lineTo(x, (H + hh) / 2); g.stroke();
    }
    g.globalAlpha = 1; g.strokeStyle = c1; g.lineWidth = 3; g.lineCap = 'round';
    g.beginPath(); g.moveTo(cx, 6); g.lineTo(cx, H - 6); g.stroke();
  }
  function set(nv, commit) {
    nv = Math.max(min, Math.min(max, nv));
    const snapped = Math.round(nv / step) * step;
    v = commit ? snapped : nv;
    bubble.textContent = (bubbleFmt || format)(Math.round(v / step) * step);
    bubble.classList.toggle('changed', original != null && Math.abs(Math.round(v / step) * step - original) > step / 2);
    if (reset) reset.classList.toggle('on', bubble.classList.contains('changed'));
    rl.setAttribute('aria-valuenow', Math.round(v / step) * step);
    draw();
    onInput && onInput(Math.round(v / step) * step);
    if (commit) onChange && onChange(snapped);
  }
  let x0 = null, v0 = 0, lastX = 0, vel = 0, lastT = 0, anim = 0;
  rl.addEventListener('pointerdown', e => { cancelAnimationFrame(anim); x0 = e.clientX; v0 = v; lastX = e.clientX; lastT = performance.now(); vel = 0; try { rl.setPointerCapture(e.pointerId); } catch (x) { /* ok */ } });
  rl.addEventListener('pointermove', e => {
    if (x0 == null) return;
    const now = performance.now(); vel = (e.clientX - lastX) / Math.max(1, now - lastT); lastX = e.clientX; lastT = now;
    set(v0 - (e.clientX - x0) / px * step, false);
  });
  const up = () => {
    if (x0 == null) return; x0 = null;
    let sp = -vel * 16 / px * step;
    const glide = () => { if (Math.abs(sp) < step * .05) { set(v, true); return; } set(v + sp, false); sp *= .9; anim = requestAnimationFrame(glide); };
    if (Math.abs(vel) > .3) glide(); else set(v, true);
  };
  rl.addEventListener('pointerup', up); rl.addEventListener('pointercancel', up); rl.addEventListener('lostpointercapture', up);
  rl.addEventListener('keydown', e => { if (e.key === 'ArrowLeft') set(v - step, true); if (e.key === 'ArrowRight') set(v + step, true); });
  new ResizeObserver(draw).observe(rl);
  requestAnimationFrame(draw);
  el.set = nv => { v = nv; bubble.textContent = (bubbleFmt || format)(nv); bubble.classList.toggle('changed', original != null && nv !== original); if (reset) reset.classList.toggle('on', original != null && nv !== original); draw(); };
  el.setLabel = t => { lab.textContent = t; };
  el.redraw = draw;
  return el;
}
