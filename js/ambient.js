// Fondo vivo del diseño Futurista.
// Claro («Niebla»): manchas pastel difuminadas, una silueta suave y dos haces de luz cálida.
// Oscuro («Holográfico»): cristal con bordes iridiscentes y brillos que giran despacio.
// Solo se mueven capas ya dibujadas (transform/opacity), así que no gasta batería ni frena la app.
import { artFor, grain } from './backgrounds.js';

export function mountAmbient(app) {
  if (!app || document.getElementById('ambient')) return;
  const el = document.createElement('div');
  el.id = 'ambient'; el.setAttribute('aria-hidden', 'true');
  el.innerHTML =
    '<div class="amb-mist"><i class="o1"></i><i class="o2"></i><i class="o3"></i><i class="o4"></i><i class="fig"></i><i class="s1"></i><i class="s2"></i></div>' +
    '<div class="amb-holo"><div class="shards"></div><i class="h1"></i><i class="h2"></i><i class="vig"></i></div>' +
    '<div class="amb-grain"></div>';
  app.insertBefore(el, app.firstChild);
  paintAmbient();
}
/** Vuelve a pintar la textura holográfica con el color de acento y el modo actuales. */
export function paintAmbient() {
  const el = document.getElementById('ambient'); if (!el) return;
  const r = document.documentElement, dark = r.dataset.mode === 'dark';
  const acc = getComputedStyle(r).getPropertyValue('--accent').trim() || '#6DF2FF';
  const a = artFor('holo', true, /^#[0-9a-f]{6}$/i.test(acc) ? acc : '#6DF2FF');
  el.querySelector('.shards').style.backgroundImage = `url("${a.url}")`;
  el.querySelector('.amb-grain').style.backgroundImage = `url("${grain(dark)}")`;
}
