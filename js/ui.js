// Utilidades de interfaz: constructor de DOM y componentes al estilo iOS.
import { icon } from './icons.js';

// Evita que valores vacíos (null/undefined/false) aparezcan como texto «null» al insertar contenido.
for (const proto of [Element.prototype, DocumentFragment.prototype]) {
  for (const m of ['append', 'prepend', 'replaceChildren']) {
    const orig = proto[m];
    if (!orig || orig.__tonica) continue;
    const patched = function (...args) { return orig.apply(this, args.filter(a => a != null && a !== false)); };
    patched.__tonica = true;
    proto[m] = patched;
  }
}

/** h('div.a.b', {onclick, style, attrs}, ...hijos) */
export function h(sel, props, ...children) {
  let tag = 'div', id = null, classes = [];
  sel.replace(/([.#]?)([^.#]+)/g, (_, t, v) => { if (t === '.') classes.push(v); else if (t === '#') id = v; else tag = v; });
  const svgTags = { svg: 1, path: 1, g: 1, circle: 1, rect: 1, line: 1, text: 1, ellipse: 1, polygon: 1, polyline: 1, defs: 1, linearGradient: 1, stop: 1, tspan: 1 };
  const el = svgTags[tag] ? document.createElementNS('http://www.w3.org/2000/svg', tag) : document.createElement(tag);
  if (id) el.id = id;
  if (classes.length) el.setAttribute('class', classes.join(' '));
  if (props && (typeof props !== 'object' || props instanceof Node || Array.isArray(props))) { children.unshift(props); props = null; }
  if (props) {
    for (const k in props) {
      const v = props[k];
      if (v == null || v === false) continue;
      if (k === 'class') el.setAttribute('class', ((el.getAttribute('class') || '') + ' ' + v).trim());
      else if (k === 'style' && typeof v === 'object') Object.assign(el.style, v);
      else if (k === 'style') el.setAttribute('style', v);
      else if (k === 'html') el.innerHTML = v;
      else if (k === 'text') el.textContent = v;
      else if (k === 'dataset') Object.assign(el.dataset, v);
      else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2).toLowerCase(), v);
      else if (k === 'value' && 'value' in el) el.value = v;
      else if (k === 'checked' && 'checked' in el) el.checked = v;
      else if (v === true) el.setAttribute(k, '');
      else el.setAttribute(k, v);
    }
  }
  append(el, children);
  return el;
}
function append(el, children) {
  for (const c of children) {
    if (c == null || c === false) continue;
    if (Array.isArray(c)) append(el, c);
    else if (c instanceof Node) el.appendChild(c);
    else el.appendChild(document.createTextNode(String(c)));
  }
}
export const ic = icon;
export const $ = (s, r = document) => r.querySelector(s);
export const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
export const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
export const uid = (p = '') => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
export function debounce(fn, ms = 250) { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; }
export function fmtTime(s) {
  if (!isFinite(s) || s < 0) s = 0;
  const m = Math.floor(s / 60), r = Math.floor(s % 60);
  return String(m).padStart(2, '0') + ':' + String(r).padStart(2, '0');
}
export function norm(s) { return (s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').trim(); }
export function escapeHtml(s) { return String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
export function haptic(ms = 8) { try { navigator.vibrate && navigator.vibrate(ms); } catch (e) { /* sin vibración */ } }

/* ---------- Superposiciones ---------- */
const overlays = () => document.getElementById('overlays');
let toastHost;
export function toast(msg, opts = {}) {
  if (!toastHost) { toastHost = h('div.toast-host'); document.body.appendChild(toastHost); }
  const t = h('div.toast.glass', { role: 'status' }, opts.icon ? ic(opts.icon) : null, h('span', msg));
  toastHost.appendChild(t);
  const close = () => { t.classList.add('out'); setTimeout(() => t.remove(), 260); };
  setTimeout(close, opts.ms || 2400);
  t.onclick = () => { if (opts.onClick) opts.onClick(); close(); };
  return close;
}

const sheetStack = [];
/** Hoja inferior estilo iOS. */
export function sheet({ title = '', content, size = 'medium', onClose, left, right, className = '', noHead = false, floating = false, dismissable = true } = {}) {
  dragGhost.hide();
  const back = h('div.backdrop');
  const el = h('div.sheet' + (size === 'large' ? '.large' : size === 'full' ? '.full' : '') + (floating ? '.floating' : ''), { role: 'dialog', 'aria-modal': 'true', 'aria-label': title || 'Panel', class: className || null });
  const body = h('div.sheet-body');
  let closed = false;
  const api = {
    el, body,
    close(reason) {
      if (closed) return; closed = true;
      el.classList.add('out'); back.classList.add('out');
      const i = sheetStack.indexOf(api); if (i >= 0) sheetStack.splice(i, 1);
      setTimeout(() => { el.remove(); back.remove(); }, 300);
      onClose && onClose(reason);
    },
    setTitle(t) { const t2 = el.querySelector('.sheet-head h3'); if (t2) t2.textContent = t; },
    setContent(c) { body.replaceChildren(typeof c === 'function' ? c(api) : c); },
  };
  if (size !== 'full') el.appendChild(h('div.sheet-grab'));
  if (!noHead) {
    const closeBtn = h('button.icon-btn', { 'aria-label': 'Cerrar', onclick: () => api.close('x') }, ic('xmark'));
    el.appendChild(h('div.sheet-head', left || closeBtn, h('h3', title), right || h('span.ph')));
  }
  el.appendChild(body);
  if (content) api.setContent(content);
  if (dismissable) back.onclick = () => api.close('backdrop');
  // Deslizar hacia abajo para cerrar
  if (dismissable && size !== 'full') {
    let y0 = null, dy = 0, fromBody = false;
    el.addEventListener('pointerdown', e => {
      const inHead = e.target.closest('.sheet-head, .sheet-grab');
      fromBody = !inHead;
      if (fromBody && (body.scrollTop > 0 || e.target.closest('input, textarea, .range, .ruler, .carousel, .chips, .fretboard-wrap, .keyboard-wrap, button, .seg'))) return;
      if (fromBody) return; // solo desde la cabecera para no interferir con el contenido
      y0 = e.clientY; dy = 0; el.style.transition = 'none';
    });
    window.addEventListener('pointermove', e => {
      if (y0 == null) return; dy = Math.max(0, e.clientY - y0);
      el.style.transform = `translateY(${dy}px)` + (getComputedStyle(el).left === '50%' ? ' translateX(-50%)' : '');
    });
    const end = () => {
      if (y0 == null) return; y0 = null; el.style.transition = '';
      if (dy > 110) api.close('swipe'); else el.style.transform = '';
    };
    window.addEventListener('pointerup', end); window.addEventListener('pointercancel', end);
  }
  overlays().append(back, el);
  sheetStack.push(api);
  return api;
}
export function closeAllSheets() { [...sheetStack].forEach(s => s.close('nav')); }
export function topSheet() { return sheetStack[sheetStack.length - 1]; }

/** Hoja de acciones */
export function actionSheet({ title, actions = [] }) {
  const s = sheet({ title: title || '', size: 'medium', floating: true });
  const list = h('div.action-list', actions.filter(Boolean).map(a => h('button.act' + (a.destructive ? '.destructive' : ''), {
    onclick: () => { s.close('action'); setTimeout(() => a.onClick && a.onClick(), 10); }
  }, a.icon ? ic(a.icon) : null, h('span.grow', a.label), a.value ? h('span.row-v', a.value) : null)));
  s.setContent(list);
  return s;
}

/** Alerta estilo iOS; devuelve Promise con el botón (o texto si hay campo). */
export function alertDialog({ title, message, input, buttons = [{ label: 'OK', value: true, primary: true }] }) {
  return new Promise(resolve => {
    let field;
    const wrap = h('div.alert-wrap');
    const close = v => { wrap.remove(); resolve(v); };
    if (input) field = h('input.field', { type: input.type || 'text', placeholder: input.placeholder || '', value: input.value || '', autocapitalize: input.autocap || 'sentences' });
    const box = h('div.alert', { role: 'alertdialog' },
      h('div.a-body', title ? h('h3', title) : null, message ? h('p', message) : null, field),
      h('div.a-btns' + (buttons.length > 2 ? '.vert' : ''), buttons.map(b => h('button' + (b.primary ? '.primary' : '') + (b.destructive ? '.destructive' : ''), {
        onclick: () => close(input && b.value === true ? field.value : b.value)
      }, b.label))));
    wrap.appendChild(box);
    wrap.onclick = e => { if (e.target === wrap) close(null); };
    overlays().appendChild(wrap);
    if (field) { setTimeout(() => field.focus(), 60); field.onkeydown = e => { if (e.key === 'Enter') close(field.value); }; }
  });
}
export const confirmDialog = (title, message, okLabel = 'Aceptar', destructive = false) =>
  alertDialog({ title, message, buttons: [{ label: 'Cancelar', value: false }, { label: okLabel, value: true, primary: !destructive, destructive }] });
export const promptDialog = (title, value = '', placeholder = '', message) =>
  alertDialog({ title, message, input: { value, placeholder }, buttons: [{ label: 'Cancelar', value: null }, { label: 'Guardar', value: true, primary: true }] });

/* ---------- Controles ---------- */
export function segmented(options, value, onChange, cls = '') {
  const el = h('div.seg' + (cls ? '.' + cls.split(' ').join('.') : ''), { role: 'tablist' });
  const thumb = h('div.seg-thumb');
  el.appendChild(thumb);
  const btns = options.map(o => {
    const b = h('button', { role: 'tab', type: 'button', onclick: () => { set(o.value); onChange && onChange(o.value); } }, o.label);
    b._v = o.value; el.appendChild(b); return b;
  });
  function place() {
    const on = btns.find(b => b._v === value) || btns[0];
    if (!on || !on.offsetWidth) { requestAnimationFrame(() => on && on.offsetWidth && place()); return; }
    thumb.style.left = on.offsetLeft + 'px'; thumb.style.width = on.offsetWidth + 'px';
  }
  function set(v) {
    value = v;
    btns.forEach(b => { b.classList.toggle('on', b._v === v); b.setAttribute('aria-selected', b._v === v); });
    place();
  }
  el.set = set; el.get = () => value;
  set(value);
  new ResizeObserver(place).observe(el);
  return el;
}
export function toggle(checked, onChange, label) {
  const input = h('input', { type: 'checkbox', role: 'switch', 'aria-label': label || '' });
  input.checked = !!checked;
  input.onchange = () => onChange && onChange(input.checked);
  const el = h('label.switch', input, h('span.sw-track'), h('span.sw-knob'));
  el.set = v => { input.checked = !!v; };
  return el;
}
export function slider({ min = 0, max = 100, step = 1, value = 50, onInput, onChange, cls = '', label = '' }) {
  const el = h('input.range' + (cls ? '.' + cls : ''), { type: 'range', min, max, step, 'aria-label': label });
  el.value = value;
  const paint = () => el.style.setProperty('--p', ((el.value - min) / (max - min) * 100) + '%');
  el.addEventListener('input', () => { paint(); onInput && onInput(+el.value); });
  if (onChange) el.addEventListener('change', () => onChange(+el.value));
  el.set = v => { el.value = v; paint(); };
  paint();
  return el;
}
export function chips(options, value, onChange, { multi = false, cls = '', wrap = false } = {}) {
  const el = h('div.chips' + (wrap ? '.wrap' : '') + (cls ? '.' + cls : ''));
  const sel = new Set(multi ? value : [value]);
  const btns = options.map(o => {
    const b = h('button.chip' + (o.sm ? '.sm' : ''), { type: 'button', onclick: () => {
      if (multi) { sel.has(o.value) ? sel.delete(o.value) : sel.add(o.value); }
      else { sel.clear(); sel.add(o.value); }
      paint(); onChange && onChange(multi ? [...sel] : o.value);
    } }, o.icon ? ic(o.icon) : null, o.label, o.sub ? h('span.deg', o.sub) : null);
    b._v = o.value; el.appendChild(b); return b;
  });
  function paint() { btns.forEach(b => b.classList.toggle('on', sel.has(b._v))); }
  el.set = v => { sel.clear(); (multi ? v : [v]).forEach(x => sel.add(x)); paint(); const on = btns.find(b => sel.has(b._v)); on && on.scrollIntoView && on.scrollIntoView({ inline: 'nearest', block: 'nearest' }); };
  paint();
  return el;
}

/* ---------- Bloques ---------- */
export function sectionHead(title, { onMore, more = 'Ver todo', chevron = false, onClick } = {}) {
  const t = h('h2', title, chevron ? ic('chevR') : null);
  const head = h('div.sec-head', onClick ? h('button', { onclick: onClick, style: 'text-align:left' }, t) : t,
    onMore ? h('button.more', { onclick: onMore }, more) : null);
  return head;
}
export function section(title, content, opts = {}) {
  return h('section.section', title ? sectionHead(title, opts) : null, opts.sub ? h('p.sec-sub', opts.sub) : null, content);
}
export function row({ icon: icn, badge, iconColor, title, subtitle, value, chevron = true, onClick, trailing, cls = '', num, check, danger }) {
  const icEl = icn ? h('span.row-ic' + (badge ? '.badge' : ''), { style: badge && iconColor ? `--ic-bg:${iconColor}` : iconColor ? `color:${iconColor}` : null }, ic(icn)) : null;
  return h('button.row' + (icn ? '.has-ic' : '') + (danger ? '.danger' : '') + (cls ? '.' + cls : ''), { type: 'button', onclick: onClick },
    num != null ? h('span.row-num', num) : null,
    icEl,
    h('div.row-main', h('div.row-t', title), subtitle ? h('div.row-s', subtitle) : null),
    value != null ? h('span.row-v', value) : null,
    check ? h('span.check', ic('checkCircle')) : null,
    trailing || null,
    chevron && onClick ? ic('chevR', 'row-chev') : null);
}
export function group(rows, { header, footer } = {}) {
  return h('div.group-wrap', header ? h('div.group-h', header) : null, h('div.group', rows), footer ? h('div.group-f', footer) : null);
}
export function emptyState({ icon: icn = 'note', title, text, action }) {
  return h('div.empty', h('div.e-ic', ic(icn)), h('h3', title), text ? h('p', text) : null, action || null);
}
export function tip(text, { warn = false, icon: icn } = {}) {
  return h('div.tip' + (warn ? '.warn' : ''), ic(icn || (warn ? 'warn' : 'bulb')), h('div', { html: text }));
}
export function ring(pct, label) { return h('div.ring', { style: `--v:${Math.round(pct)}` }, h('span', label != null ? label : Math.round(pct) + '%')); }

/* ---------- Arrastrar: una sola ficha flotante para toda la app ----------
   Nunca puede quedar pegada: se quita al soltar en cualquier parte, si el sistema cancela el gesto,
   al abrir una hoja, al cambiar de pantalla o al salir de la app. */
let ghostEl = null;
export const dragGhost = {
  show(text, x, y) { this.hide(); ghostEl = h('div.drag-ghost', { 'aria-hidden': 'true' }, text); document.body.appendChild(ghostEl); this.move(x, y); },
  move(x, y) { if (ghostEl) ghostEl.style.transform = `translate3d(${Math.round(x - 30)}px,${Math.round(y - 58)}px,0) scale(1.06)`; },
  hide() { if (ghostEl) { ghostEl.remove(); ghostEl = null; } document.querySelectorAll('.drag-ghost').forEach(e => e.remove()); },
  get active() { return !!ghostEl; },
};
['blur', 'pagehide', 'hashchange'].forEach(ev => window.addEventListener(ev, () => dragGhost.hide()));
document.addEventListener('visibilitychange', () => { if (document.hidden) dragGhost.hide(); });
/** Sigue un dedo en toda la pantalla (aunque salga del elemento o algo lo tape) hasta soltar o cancelar. */
export function trackPointer(e, { move, up, cancel } = {}) {
  const id = e.pointerId;
  const block = ev => ev.preventDefault();
  const onMove = ev => { if (ev.pointerId === id && move) move(ev); };
  const done = (fn, ev) => { if (ev && ev.pointerId !== id) return; off(); fn && fn(ev); };
  const onUp = ev => done(up, ev), onCancel = ev => done(cancel, ev), onBlur = () => done(cancel);
  function off() {
    window.removeEventListener('pointermove', onMove, true); window.removeEventListener('pointerup', onUp, true);
    window.removeEventListener('pointercancel', onCancel, true); window.removeEventListener('blur', onBlur);
    document.removeEventListener('touchmove', block, { capture: true });
  }
  window.addEventListener('pointermove', onMove, true); window.addEventListener('pointerup', onUp, true);
  window.addEventListener('pointercancel', onCancel, true); window.addEventListener('blur', onBlur);
  return { stop: off, lockScroll() { document.addEventListener('touchmove', block, { passive: false, capture: true }); } };
}

/** Captura el dedo sin fallar: en iPhone setPointerCapture a veces lanza un error. */
export function capturePointer(el, id) { try { el.setPointerCapture(id); } catch (e) { /* el gesto sigue sin captura */ } }

/* ---------- Gestos: mantener pulsado ---------- */
export function onLongPress(el, fn, ms = 420) {
  let t, x0, y0;
  el.addEventListener('pointerdown', e => { x0 = e.clientX; y0 = e.clientY; t = setTimeout(() => { t = null; fn(e); }, ms); });
  el.addEventListener('pointermove', e => { if (t && (Math.abs(e.clientX - x0) > 8 || Math.abs(e.clientY - y0) > 8)) { clearTimeout(t); t = null; } });
  ['pointerup', 'pointercancel', 'pointerleave'].forEach(ev => el.addEventListener(ev, () => { clearTimeout(t); t = null; }));
  el.addEventListener('contextmenu', e => e.preventDefault());
}

/* ---------- Descargas / compartir ---------- */
export async function saveFile(blob, filename) {
  try {
    const file = new File([blob], filename, { type: blob.type || 'application/octet-stream' });
    if (navigator.canShare && navigator.canShare({ files: [file] }) && /iPhone|iPad|iPod|Android/i.test(navigator.userAgent)) {
      await navigator.share({ files: [file], title: filename });
      return true;
    }
  } catch (e) { if (e && e.name === 'AbortError') return false; }
  const url = URL.createObjectURL(blob);
  const a = h('a', { href: url, download: filename });
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
  return true;
}
export async function copyText(text) {
  try { await navigator.clipboard.writeText(text); toast('Copiado', { icon: 'copy' }); }
  catch (e) {
    const ta = h('textarea', { style: 'position:fixed;opacity:0' }); ta.value = text; document.body.appendChild(ta); ta.select();
    try { document.execCommand('copy'); toast('Copiado', { icon: 'copy' }); } catch (e2) { toast('No se pudo copiar'); }
    ta.remove();
  }
}
export function pickFile(accept) {
  return new Promise(resolve => {
    const inp = h('input', { type: 'file', accept, style: 'position:fixed;left:-999px' });
    inp.onchange = () => { resolve(inp.files && inp.files[0] || null); inp.remove(); };
    document.body.appendChild(inp); inp.click();
  });
}
