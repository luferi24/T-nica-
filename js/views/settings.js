// Ajustes y bienvenida.
import { h, ic, sheet, row, group, segmented, chips, toast, alertDialog, confirmDialog, saveFile, pickFile, tip } from '../ui.js';
import { settings, bus, exportBackup, importBackup, clearAll, storageEstimate } from '../store.js';
import { serverInfo, LANGS } from '../services.js';
import { noteName } from '../theory.js';
import { INSTRUMENTS, INSTRUMENT_ORDER } from '../content/lessons.js';
import { cover } from '../covers.js';
import { ART, artFor } from '../backgrounds.js';
import { mic } from '../audio.js';

const THEMES = [
  { id: 'apple', name: 'Apple Music', sub: 'Principal', prev: ['#ffffff', '#FA2D48', '#f2f2f7'], dprev: ['#000', '#FA2D48', '#1c1c1e'] },
  { id: 'future', name: 'Futurista', sub: 'Vidrio y luz', prev: ['linear-gradient(160deg,#BFD8FF,#E3D6FF 50%,#FFD3E0)', 'linear-gradient(135deg,#FF4F6E,#FF9A6B)', 'rgba(255,255,255,.7)'], dprev: ['radial-gradient(circle at 50% 40%,#2A1F3D,#05060A 70%)', 'linear-gradient(120deg,#6DF2FF,#C18CFF,#FF7AD9)', 'rgba(255,255,255,.1)'] },
  { id: 'studio', name: 'Estudio', sub: 'Estilo Moises', prev: ['#EEF4F5', '#0BAFC0', '#fff'], dprev: ['#0C1316', '#3CD6E2', '#16212A'] },
  { id: 'minimal', name: 'Minimal', sub: 'Sin distracciones', prev: ['#fff', '#111', '#f4f4f4'], dprev: ['#0a0a0a', '#f2f2f2', '#1c1c1c'] },
  { id: 'stage', name: 'Escenario', sub: 'Alto contraste', prev: ['#fff', '#0033CC', '#f0f0f0'], dprev: ['#000', '#FFD60A', '#1a1a1a'] },
  { id: 'graphite', name: 'Grafito', sub: 'Plugin neumórfico', prev: ['#E4E7EF', 'linear-gradient(135deg,#7C66F5,#FF7A33)', '#E9ECF3'], dprev: ['#2E313C', 'linear-gradient(135deg,#9D8BFF,#FF8A4C)', '#272A34'] },
  { id: 'aluminum', name: 'Aluminio', sub: 'Metal y pantallas', prev: ['linear-gradient(180deg,#E9E9EB,#CBCCCF)', '#0FA9BC', '#141517'], dprev: ['#1C1D20', '#2CD4E6', '#303135'] },
  { id: 'analog', name: 'Analógico', sub: 'Crema y rojo', prev: ['#E8DED1', '#B3261E', '#1D1916'], dprev: ['#13110F', '#E0473C', '#28241F'] },
];
const BACKGROUNDS = [
  { id: 'default', name: 'Del diseño', l: 'var(--bg)', d: 'var(--bg)' },
  { id: 'aurora', name: 'Aurora', l: 'radial-gradient(90% 50% at 0% 0%, rgba(255,90,130,.45), transparent 70%), radial-gradient(80% 50% at 100% 10%, rgba(80,130,255,.4), transparent 70%), radial-gradient(90% 50% at 50% 110%, rgba(60,210,180,.35), transparent 70%), #fbfbfd', d: 'radial-gradient(90% 50% at 0% 0%, rgba(255,50,110,.6), transparent 70%), radial-gradient(80% 50% at 100% 10%, rgba(70,100,255,.55), transparent 70%), radial-gradient(90% 50% at 50% 110%, rgba(30,200,160,.4), transparent 70%), #05060a' },
  { id: 'sunset', name: 'Atardecer', l: 'linear-gradient(180deg, #ffc9a3, #ffc3d3 45%, #efe6ff)', d: 'linear-gradient(180deg, #5a1d2e, #2a1436 50%, #0b0910)' },
  { id: 'ocean', name: 'Océano', l: 'linear-gradient(180deg, #c8e6ff, #e6f2ff 60%, #f7fbff)', d: 'linear-gradient(180deg, #08345c, #071a30 55%, #040b14)' },
  { id: 'forest', name: 'Bosque', l: 'linear-gradient(180deg, #cfeed8, #ecf7ef 60%, #f8fcf9)', d: 'linear-gradient(180deg, #11402a, #0a1f14 55%, #050d09)' },
  { id: 'neon', name: 'Neón', l: 'radial-gradient(90% 50% at 0% 0%, rgba(255,0,170,.35), transparent 70%), radial-gradient(90% 50% at 100% 100%, rgba(0,220,255,.35), transparent 70%), #fbf8ff', d: 'radial-gradient(90% 50% at 0% 0%, rgba(255,0,170,.65), transparent 70%), radial-gradient(90% 50% at 100% 100%, rgba(0,220,255,.55), transparent 70%), #08040f' },
  { id: 'vinyl', name: 'Vinilo', l: 'repeating-radial-gradient(circle at 50% 120%, rgba(90,60,30,.09) 0 1px, transparent 1px 4px), #f6f0e6', d: 'repeating-radial-gradient(circle at 50% 120%, rgba(255,255,255,.07) 0 1px, transparent 1px 4px), #0c0b0b' },
  { id: 'staff', name: 'Pentagrama', l: 'repeating-linear-gradient(180deg, transparent 0 8px, rgba(0,0,0,.12) 8px 9px), #fbfbfc', d: 'repeating-linear-gradient(180deg, transparent 0 8px, rgba(255,255,255,.12) 8px 9px), #060607' },
  { id: 'mesh', name: 'Malla de color', l: 'radial-gradient(90% 50% at 0% 0%, color-mix(in srgb, var(--accent) 45%, transparent), transparent 70%), radial-gradient(90% 60% at 40% 110%, rgba(0,199,190,.3), transparent 70%), #fbfbfd', d: 'radial-gradient(90% 50% at 0% 0%, color-mix(in srgb, var(--accent) 60%, transparent), transparent 70%), radial-gradient(90% 60% at 40% 110%, rgba(0,179,170,.4), transparent 70%), #050507' },
  { id: 'concert', name: 'Escenario nocturno', l: 'conic-gradient(from 200deg at 20% -10%, transparent 0 18deg, rgba(255,200,80,.4) 26deg, transparent 36deg), conic-gradient(from 150deg at 80% -10%, transparent 0 18deg, rgba(120,140,255,.4) 26deg, transparent 36deg), #efeefa', d: 'conic-gradient(from 200deg at 20% -10%, transparent 0 18deg, rgba(255,190,70,.5) 26deg, transparent 36deg), conic-gradient(from 150deg at 80% -10%, transparent 0 18deg, rgba(110,130,255,.55) 26deg, transparent 36deg), #0d0a1a' },
];
// los fondos ilustrados van primero tras «Del diseño»: son los más trabajados
BACKGROUNDS.splice(1, 0, ...Object.entries(ART).map(([id, a]) => ({ id, name: a.name, art: true })));
const ACCENTS = ['#FA2D48', '#FF2D55', '#FF9500', '#FFCC00', '#34C759', '#00C7BE', '#32ADE6', '#007AFF', '#5856D6', '#AF52DE', '#A2845E'];

export function openSettings(section) {
  const s = sheet({ title: 'Ajustes', size: 'large', className: 'settings-sheet', right: h('button.btn.plain', { type: 'button', onclick: () => s.close() }, 'OK') });
  s.el.style.background = 'var(--bg-grouped)';
  const render = () => {
    const isDark = document.documentElement.dataset.mode === 'dark';
    const themeCards = h('div.theme-cards', THEMES.map(t => {
      const [bg, acc, card] = isDark ? t.dprev : t.prev;
      return h('button.theme-card' + (settings.get('theme') === t.id ? '.on' : ''), { type: 'button', 'aria-label': 'Diseño ' + t.name, onclick: () => { settings.set('theme', t.id); render(); } },
        h('div.tc-prev', { style: `background:${bg}` }, h('i', { style: `width:60%;background:${isDark ? '#fff' : '#000'};opacity:.85;height:10px` }), h('div', { style: 'display:flex;gap:6px' }, h('i', { style: `width:34px;height:34px;border-radius:7px;background:${acc}` }), h('i', { style: `width:34px;height:34px;border-radius:7px;background:${card}` }), h('i', { style: `width:34px;height:34px;border-radius:7px;background:${card}` })),
          h('div.tc-dock', { style: `background:${card};box-shadow:0 0 0 1px rgba(127,127,127,.2)` })),
        h('div.tc-l', t.name, h('small', t.sub)));
    }));
    const acc = settings.get('accent');
    const swatches = h('div.swatches',
      h('button.swatch.auto' + (!acc ? '.on' : ''), { type: 'button', 'aria-label': 'Color del diseño', onclick: () => { settings.set('accent', ''); render(); } }),
      ...ACCENTS.map(c => h('button.swatch' + (acc === c ? '.on' : ''), { type: 'button', 'aria-label': 'Color ' + c, style: `background:${c}`, onclick: () => { settings.set('accent', c); render(); } })),
      h('label.swatch' + (acc && !ACCENTS.includes(acc) ? '.on' : ''), { style: `background:${acc && !ACCENTS.includes(acc) ? acc : 'conic-gradient(#fff,#888,#fff)'}`, 'aria-label': 'Color personalizado' }, h('input', { type: 'color', value: acc || '#FA2D48', oninput: e => settings.set('accent', e.target.value), onchange: render })));
    const serverStatus = h('div.small.muted', settings.get('serverUrl') ? '' : 'Sin servidor: la traducción usa el servicio en línea gratuito.');
    const urlIn = h('input.field', { type: 'url', placeholder: 'https://usuario-tonica.hf.space', value: settings.get('serverUrl'), autocapitalize: 'off', autocorrect: 'off', onchange: e => settings.set('serverUrl', e.target.value.trim().replace(/\/$/, '')) });
    const tokIn = h('input.field', { type: 'password', placeholder: 'Clave de acceso (opcional)', value: settings.get('serverToken'), autocomplete: 'off', onchange: e => settings.set('serverToken', e.target.value.trim()) });
    const testBtn = h('button.btn.tinted.sm', { type: 'button', onclick: async () => {
      settings.set('serverUrl', urlIn.value.trim().replace(/\/$/, '')); settings.set('serverToken', tokIn.value.trim());
      serverStatus.textContent = 'Conectando… (si el servidor estaba dormido puede tardar 1 minuto)';
      try { const d = await serverInfo(); serverStatus.innerHTML = ''; serverStatus.append(h('span', { style: 'color:var(--green);font-weight:600' }, '● Conectado'), ` · Traducción: ${d.translate ? 'sí' : 'no'}${d.demo ? ' · modo demostración' : ''}`); }
      catch (e) { serverStatus.innerHTML = ''; serverStatus.append(h('span', { style: 'color:var(--red);font-weight:600' }, '● Sin conexión'), ' · ' + e.message); }
    } }, ic('refresh'), 'Probar conexión');

    s.setContent(h('div', { style: 'padding-bottom:30px' },
      h('div.group-wrap', { style: 'margin-top:4px' }, h('div.group-h', 'Diseño'), themeCards),
      h('div.group-wrap', { style: 'padding:0' }, h('div.group-h', { style: 'padding:0 32px 7px' }, 'Fondo'),
        h('div.bg-picks', BACKGROUNDS.map(b => h('button.bg-pick' + ((settings.get('background') || 'default') === b.id ? '.on' : ''), { type: 'button', 'aria-label': 'Fondo ' + b.name, onclick: () => { settings.set('background', b.id); setTimeout(render, 30); } },
          h('div.bp-prev', { style: b.art ? (a => `background:url("${a.url}") center top / cover, ${a.base}`)(artFor(b.id, isDark, settings.get('accent') || getComputedStyle(document.documentElement).getPropertyValue('--accent').trim())) : `background:${isDark ? b.d : b.l}` }, h('i', { style: 'top:14px;width:50%' }), h('i', { style: 'top:36px;height:30px' }), h('i', { style: 'bottom:8px;height:12px;border-radius:6px' })), b.name)))),
      group([
        h('div', { style: 'padding:12px 14px' }, h('div.small.muted', { style: 'margin-bottom:8px' }, 'Tono'), segmented([{ value: 'auto', label: 'Automático' }, { value: 'light', label: 'Claro' }, { value: 'dark', label: 'Oscuro' }], settings.get('mode'), v => { settings.set('mode', v); setTimeout(render, 30); }, 'flush')),
        h('div', { style: 'padding:4px 0 0' }, h('div.small.muted', { style: 'padding:8px 16px 4px' }, 'Color de acento'), swatches),
        h('div', { style: 'padding:4px 14px 12px' }, h('div.small.muted', { style: 'margin-bottom:8px' }, 'Tamaño del texto'), segmented([{ value: 1, label: 'Normal' }, { value: 1.08, label: 'Grande' }, { value: 1.16, label: 'Muy grande' }], settings.get('textScale'), v => settings.set('textScale', v), 'flush')),
      ], { header: 'Apariencia' }),
      group([
        h('div', { style: 'padding:12px 14px' }, h('div.small.muted', { style: 'margin-bottom:8px' }, 'Notación de notas y acordes'), segmented([{ value: 'latin', label: 'Do · Re · Mi' }, { value: 'american', label: 'C · D · E' }], settings.get('notation'), v => settings.set('notation', v), 'flush')),
        h('div', { style: 'padding:0 14px 12px' }, h('div.small.muted', { style: 'margin-bottom:8px' }, 'Grados'), segmented([{ value: 'roman', label: 'Romanos (I · ii · V7)' }, { value: 'nashville', label: 'Nashville (1 · 2m · 57)' }], settings.get('degrees'), v => settings.set('degrees', v), 'flush')),
        h('div', { style: 'padding:0 14px 12px' }, h('div.small.muted', { style: 'margin-bottom:8px' }, 'Mano (diagramas y diapasón)'), segmented([{ value: 'right', label: 'Diestro' }, { value: 'left', label: 'Zurdo' }], settings.get('hand'), v => settings.set('hand', v), 'flush')),
        row({ icon: 'hz', badge: true, iconColor: '#34C759', title: 'La de referencia', value: noteName(9) + ' = ' + settings.get('refA') + ' Hz', onClick: () => refSheet(render) }),
        h('div', { style: 'padding:10px 0 12px' }, h('div.small.muted', { style: 'padding:0 16px 8px' }, 'Instrumento principal'), chips(INSTRUMENT_ORDER.map(id => ({ value: id, label: INSTRUMENTS[id].name })), settings.get('mainInst'), v => settings.set('mainInst', v))),
      ], { header: 'Música' }),
      group([
        h('div', { style: 'padding:12px 14px' }, h('div.small.muted', { style: 'margin-bottom:8px' }, 'Micrófono'),
          segmented([{ value: 'auto', label: 'Automático' }, { value: 'ask', label: 'Preguntar' }], settings.get('micMode') === 'ask' ? 'ask' : 'auto', v => { settings.set('micMode', v); render(); }, 'flush'),
          h('div.small.muted', { style: 'margin-top:8px;line-height:1.4' }, settings.get('micMode') === 'ask'
            ? 'Al entrar al Afinador o al RTA tocas «Activar micrófono». Se apaga apenas sales de ellos.'
            : 'Se enciende solo al entrar al Afinador o al RTA y se apaga apenas sales de ellos. En el resto de la app el micrófono queda apagado.')),
        row({ icon: 'mic', badge: true, iconColor: '#FF3B30', title: 'Entrada y nivel', subtitle: 'Elegir micrófono o interfaz, ganancia y probar', value: settings.get('micGain') ? '+' + settings.get('micGain') + ' dB' : '', onClick: () => micSheet(render) }),
        row({ icon: 'speaker', badge: true, iconColor: '#FF9500', title: 'Seguir sonando fuera de la app', subtitle: 'Desactivado: todo se pausa al salir', chevron: false, trailing: h('label.switch', h('input', { type: 'checkbox', checked: settings.get('bgAudio'), onchange: e => settings.set('bgAudio', e.target.checked) }), h('span.sw-track'), h('span.sw-knob')) }),
      ], { header: 'Micrófono y sonido', footer: 'Si el iPhone te pide permiso cada vez que abres la app: Ajustes del iPhone › Apps › Safari › Micrófono › Permitir.' }),
      group([
        row({ icon: 'sparkles', badge: true, iconColor: '#AF52DE', title: 'Asistente', subtitle: 'Te lleva a lo que pidas', chevron: false, trailing: h('label.switch', h('input', { type: 'checkbox', checked: settings.get('assistant'), onchange: e => settings.set('assistant', e.target.checked) }), h('span.sw-track'), h('span.sw-knob')) }),
      ], { header: 'Asistente', footer: 'Funciona sin internet y sin cuentas: escribe o dicta lo que buscas («afinar bajo de 5 cuerdas», «metrónomo a 90») y te lleva ahí. Desactivado, el botón redondo queda como buscador.' }),
      h('div.group-wrap', { id: 'server' }, h('div.group-h', 'Servidor de traducción (opcional)'), h('div.group', { style: 'padding:14px' },
        h('div.stack', urlIn, tokIn), h('div.flex.between.mt-12', testBtn, h('button.btn.plain.sm', { type: 'button', onclick: serverGuide }, ic('book'), 'Guía paso a paso')), h('div.mt-8', serverStatus),),
        h('div.group-f', 'Traduce letras con Argos Translate (libre). Puedes crearlo gratis en Hugging Face. Sin servidor, Tónica usa el servicio en línea.')),
      group([
        h('div', { style: 'padding:10px 0 12px' }, h('div.small.muted', { style: 'padding:0 16px 8px' }, 'Traducir letras a'), chips(Object.entries(LANGS).map(([k, v]) => ({ value: k, label: v })), settings.get('transLang'), v => settings.set('transLang', v))),
        h('div', { style: 'padding:0 14px 12px' }, h('div.small.muted', { style: 'margin-bottom:8px' }, 'Servicio de traducción'), segmented([{ value: 'auto', label: 'Automático' }, { value: 'server', label: 'Solo servidor' }, { value: 'online', label: 'Solo en línea' }], settings.get('transMode'), v => settings.set('transMode', v), 'flush')),
      ], { header: 'Traducción', footer: 'Automático: usa tu servidor si está encendido; si no, el servicio gratuito MyMemory (≈5.000 caracteres al día).' }),
      group([
        row({ icon: 'download', badge: true, iconColor: '#007AFF', title: 'Exportar copia de seguridad', subtitle: 'Ajustes, progreso, proyectos, apartados y letras', onClick: async () => { const d = await exportBackup(); saveFile(new Blob([JSON.stringify(d, null, 1)], { type: 'application/json' }), `tonica-copia-${new Date().toISOString().slice(0, 10)}.json`); } }),
        row({ icon: 'upload', badge: true, iconColor: '#34C759', title: 'Importar copia de seguridad', onClick: async () => { const f = await pickFile('application/json,.json'); if (!f) return; try { await importBackup(JSON.parse(await f.text())); toast('Copia importada', { icon: 'checkCircle' }); render(); } catch (e) { toast(e.message, { icon: 'warn' }); } } }),
        (() => { const r = row({ icon: 'folder', badge: true, iconColor: '#8E8E93', title: 'Almacenamiento usado', value: '…', chevron: false }); storageEstimate().then(e => { const v = r.querySelector('.row-v'); if (v) v.textContent = e ? (e.usage / 1048576).toFixed(0) + ' MB' + (e.quota ? ' de ' + (e.quota / 1073741824).toFixed(1) + ' GB' : '') : 'No disponible'; }); return r; })(),
        row({ icon: 'trash', badge: true, iconColor: '#FF3B30', title: 'Borrar todos los datos', danger: true, onClick: async () => { if (await confirmDialog('¿Borrar todo?', 'Se eliminan canciones, proyectos, progreso y ajustes de este dispositivo. No se puede deshacer.', 'Borrar todo', true)) { await clearAll(); location.reload(); } } }),
      ], { header: 'Datos', footer: 'Todo se guarda solo en este dispositivo. El audio de las canciones no se incluye en la copia.' }),
      group([row({ icon: 'installIos', badge: true, iconColor: '#FA2D48', title: 'Instalar en el iPhone', subtitle: 'Agregar a la pantalla de inicio', onClick: installGuide })], { header: 'App' }),
      group([
        row({ icon: 'info', badge: true, iconColor: '#8E8E93', title: 'Acerca de Tónica', value: 'v1.0', onClick: about }),
      ]),
    ));
    if (section) setTimeout(() => { const el = s.body.querySelector('#' + section); el && el.scrollIntoView({ block: 'start' }); section = null; }, 350);
  };
  render();
  const off = bus.on('settings', ch => { if ('mode' in ch || 'theme' in ch || 'accent' in ch) setTimeout(render, 40); });
  const oldClose = s.close; s.close = r => { off(); oldClose(r); };
}

/* ---------- Micrófono: entrada, ganancia y medidor ---------- */
const GAINS = [{ value: 0, label: 'Normal' }, { value: 6, label: '+6 dB' }, { value: 12, label: '+12 dB' }, { value: 18, label: '+18 dB' }];
function micSheet(onDone) {
  let on = false, an = null, src = null, raf = 0, buf = null, hold = 0, holdT = 0, clipT = 0;
  const fill = h('div.mic-meter-fill'), peak = h('div.mic-meter-peak'), meter = h('div.mic-meter', fill, peak);
  const dbEl = h('div.mic-meter-db', '— dB'), using = h('div.small.muted', { style: 'margin-top:6px;min-height:1.2em' });
  const btn = h('button.btn.filled', { type: 'button', style: 'width:100%;justify-content:center', onclick: () => on ? stopT() : startT() }, ic('mic'), 'Probar micrófono');
  const list = h('div.list.compact', { style: 'padding:0' });
  const stopT = () => {
    if (!on) return; on = false; cancelAnimationFrame(raf);
    try { src.disconnect(an); } catch (e) { /* ok */ } mic.close(); an = null;
    btn.replaceChildren(ic('mic'), 'Probar micrófono'); fill.style.transform = 'scaleX(0)'; peak.style.left = '0'; dbEl.textContent = '— dB';
  };
  const startT = async () => {
    try {
      const m = await mic.open(); on = true; src = m.source;
      an = m.ctx.createAnalyser(); an.fftSize = 2048; an.smoothingTimeConstant = 0; src.connect(an); buf = new Float32Array(an.fftSize);
      btn.replaceChildren(ic('stop'), 'Detener prueba'); using.textContent = mic.label ? 'Usando: ' + mic.label : '';
      fillList(); loop();
    } catch (e) { toast(e && e.name === 'NotAllowedError' ? 'Permite el micrófono en Ajustes del iPhone › Safari' : 'No se pudo abrir el micrófono', { icon: 'warn' }); }
  };
  const loop = () => {
    if (!on) return; if (!meter.isConnected) { stopT(); return; }
    raf = requestAnimationFrame(loop);
    an.getFloatTimeDomainData(buf); let s = 0, pk = 0;
    for (let i = 0; i < buf.length; i++) { const v = buf[i]; s += v * v; const a = v < 0 ? -v : v; if (a > pk) pk = a; }
    const db = 20 * Math.log10(Math.sqrt(s / buf.length) + 1e-9), pdb = 20 * Math.log10(pk + 1e-9), now = performance.now();
    const pos = x => Math.max(0, Math.min(1, (x + 60) / 60)); // de −60 a 0 dBFS
    fill.style.transform = `scaleX(${pos(db)})`;
    if (pdb > hold || now - holdT > 1200) { hold = pdb; holdT = now; }
    peak.style.left = (pos(hold) * 100) + '%';
    if (pk > .98) clipT = now;
    meter.classList.toggle('clip', now - clipT < 900); meter.classList.toggle('ok', db > -42 && now - clipT >= 900);
    dbEl.textContent = (db < -80 ? '−∞' : String(Math.round(db)).replace('-', '−')) + ' dB' + (now - clipT < 900 ? ' · saturado, baja la ganancia' : db < -50 ? ' · muy bajo' : '');
  };
  const pick = async id => {
    settings.set('micDevice', id); fillList();
    if (on) { try { await mic.switchDevice(); using.textContent = mic.label ? 'Usando: ' + mic.label : ''; } catch (e) { toast('No se pudo usar esa entrada', { icon: 'warn' }); } }
    onDone && onDone();
  };
  const fillList = async () => {
    const devs = await mic.devices().catch(() => []), cur = settings.get('micDevice') || '';
    const named = devs.filter(d => d.deviceId && d.deviceId !== 'default');
    const items = [{ id: '', name: 'Automática', sub: 'La que use el sistema (micrófono del iPhone o auriculares conectados)' }]
      .concat(named.map((d, i) => ({ id: d.deviceId, name: d.label || 'Entrada ' + (i + 1), sub: /usb|interface|interfaz|scarlett|irig|audient|focusrite|behringer|presonus|motu|zoom|tascam/i.test(d.label) ? 'Interfaz / consola' : /bluetooth|airpods|bt/i.test(d.label) ? 'Bluetooth (más latencia)' : /head|auric|wired|cable/i.test(d.label) ? 'Auriculares con micrófono' : '' })));
    list.replaceChildren(...items.map(it => row({ title: it.name, subtitle: it.sub, chevron: false, trailing: it.id === cur ? ic('check') : '', onClick: () => pick(it.id) })));
    if (named.length && !named.some(d => d.label)) list.append(h('div.small.muted', { style: 'padding:8px 16px' }, 'Toca «Probar micrófono» para ver el nombre de cada entrada.'));
  };
  fillList();
  sheet({ title: 'Micrófono', size: 'large', onClose: stopT, content: h('div.pad', { style: 'padding-bottom:30px' },
    h('div.mic-test', meter, dbEl, using, h('div.mt-12', btn)),
    h('div.group-h.mt-16', { style: 'padding:0 4px 7px' }, 'Entrada'), h('div.group', list),
    h('div.group-h.mt-16', { style: 'padding:0 4px 7px' }, 'Ganancia de entrada'),
    segmented(GAINS, settings.get('micGain') || 0, v => { settings.set('micGain', v); onDone && onDone(); }, 'flush'),
    h('div.small.muted', { style: 'margin-top:10px;line-height:1.45' }, 'La barra debe moverse en verde al tocar o cantar, sin llegar al rojo. Si el instrumento suena bajo (cuerdas de nylon, voz suave o el teléfono lejos), sube la ganancia. Con una interfaz o consola, elige su entrada arriba: Tónica capta el sonido limpio, sin filtros de llamada que deforman la afinación.')) });
}

function refSheet(onDone) {
  const val = h('div.big-readout', settings.get('refA') + ' Hz');
  const set = v => { v = Math.max(415, Math.min(466, Math.round(v))); settings.set('refA', v); val.textContent = v + ' Hz'; onDone && onDone(); };
  sheet({ title: 'Afinación de referencia', size: 'medium', content: h('div.pad', val,
    h('div.flex.mt-12', { style: 'justify-content:center' }, h('button.icon-btn.filled', { type: 'button', onclick: () => set(settings.get('refA') - 1) }, ic('minus')), h('button.icon-btn.filled', { type: 'button', onclick: () => set(settings.get('refA') + 1) }, ic('plus'))),
    h('div.chips.mt-16', { style: 'justify-content:center;flex-wrap:wrap' }, [432, 438, 440, 442, 444].map(v => h('button.chip', { type: 'button', onclick: () => set(v) }, v + ' Hz')))) });
}

function serverGuide() {
  sheet({ title: 'Crea tu servidor gratis', size: 'large', content: h('div.pad.stack', { style: 'padding-bottom:30px' },
    h('p.prose', { html: 'Tu servidor traduce las letras con <b>Argos Translate</b>, libre y gratuito. Es opcional: sin servidor, Tónica traduce con un servicio en línea.' }),
    h('ol', { style: 'padding-left:22px;line-height:1.55;margin:0' },
      h('li', { html: 'Crea una cuenta gratuita en <b>huggingface.co</b>.' }),
      h('li', { html: 'Ve a <b>Spaces › Create new Space</b>. Ponle un nombre (por ejemplo <i>tonica</i>), elige <b>Docker</b> como SDK y el hardware gratuito <b>CPU basic</b>.' }),
      h('li', { html: 'Sube los archivos de la carpeta <b>server/</b> de este proyecto (<i>app.py</i>, <i>requirements.txt</i>, <i>Dockerfile</i> y <i>README.md</i>). También puedes conectar el repositorio de GitHub.' }),
      h('li', { html: 'Opcional pero recomendado: en <b>Settings › Variables and secrets</b> del Space crea un secreto <b>TONICA_TOKEN</b> con una clave. Escribe esa misma clave aquí en «Clave de acceso».' }),
      h('li', { html: 'Espera a que el Space diga <b>Running</b> (la primera vez tarda unos minutos porque descarga los idiomas).' }),
      h('li', { html: 'Copia la dirección del Space: <b>https://TU-USUARIO-tonica.hf.space</b>, pégala en Ajustes › Servidor y toca <b>Probar conexión</b>.' })),
    tip('El Space se duerme si no se usa en 48 h; al despertar tarda un poco más.'),
    tip('¿Prefieres tu computador? En <i>server/README.md</i> están los pasos para correrlo localmente y exponerlo con https usando Cloudflare Tunnel (el iPhone exige https).', { icon: 'info' }),
  ) });
}
function installGuide() {
  sheet({ title: 'Instalar en el iPhone', size: 'medium', content: h('div.pad.stack', { style: 'padding-bottom:24px' },
    h('ol', { style: 'padding-left:22px;line-height:1.6;margin:0' },
      h('li', { html: 'Abre Tónica en <b>Safari</b>.' }),
      h('li', { html: 'Toca el botón <b>Compartir</b> (el cuadrado con la flecha hacia arriba).' }),
      h('li', { html: 'Elige <b>Agregar a pantalla de inicio</b> y luego <b>Agregar</b>.' })),
    tip('Así Tónica se abre a pantalla completa como una app, funciona sin conexión y tus datos quedan protegidos para que Safari no los borre.'),
    h('p.small.muted', 'En Android: menú ⋮ de Chrome › Instalar aplicación.')) });
}
function about() {
  sheet({ title: 'Acerca de Tónica', size: 'medium', content: h('div.pad.stack', { style: 'padding-bottom:24px' },
    h('div', { style: 'width:96px;margin:0 auto' }, cover({ kind: 'studio', title: 'Tónica', variant: 'type' })),
    h('p.center.semibold', 'Tónica 1.0'),
    h('p.small.muted.center', 'Aprende, afina, transcribe y crea música.'),
    h('p.small.muted', { html: 'Letras: <b>LRCLIB</b> (base pública). Traducción en línea: <b>MyMemory</b>. Traducción en servidor: <b>Argos Translate</b> (MIT). Todo lo demás —afinador, RTA, análisis de acordes, tono y tempo, síntesis de instrumentos— funciona en tu dispositivo.' })) });
}

/* ---------- Bienvenida ---------- */
export function openOnboarding() {
  let inst = settings.get('mainInst'), notation = settings.get('notation'), mode = settings.get('mode');
  const s = sheet({ title: 'Bienvenido a Tónica', size: 'large', dismissable: false, left: h('span.ph') });
  const draw = () => s.setContent(h('div', { style: 'padding-bottom:30px' },
    h('p.center.muted', { style: 'padding:0 28px 6px;line-height:1.4' }, 'Aprende a tocar, afina tu instrumento, transcribe canciones y crea tus propias progresiones.'),
    h('div.group-h', { style: 'padding:16px 30px 8px' }, '¿Qué quieres aprender primero?'),
    h('div.carousel.s', INSTRUMENT_ORDER.map(id => h('button.tile', { type: 'button', style: inst === id ? 'outline:3px solid var(--accent);outline-offset:3px;border-radius:10px' : '', onclick: () => { inst = id; draw(); } }, cover({ kind: INSTRUMENTS[id].kind, title: INSTRUMENTS[id].name, variant: 'type' }), h('div.tile-t', INSTRUMENTS[id].name)))),
    h('div.group-h', { style: 'padding:18px 30px 8px' }, '¿Cómo nombras las notas?'),
    segmented([{ value: 'latin', label: 'Do · Re · Mi' }, { value: 'american', label: 'C · D · E' }], notation, v => { notation = v; }),
    h('div.group-h', { style: 'padding:18px 30px 8px' }, 'Tono de la app'),
    segmented([{ value: 'auto', label: 'Automático' }, { value: 'light', label: 'Claro' }, { value: 'dark', label: 'Oscuro' }], mode, v => { mode = v; settings.set('mode', v); }),
    h('div.pad', { style: 'margin-top:28px' }, h('button.btn.filled.block', { type: 'button', style: 'height:54px', onclick: () => { settings.set({ mainInst: inst, notation, mode, onboarded: true }); s.close(); toast('¡Listo! Toca el botón ✦ para pedir lo que quieras', { icon: 'sparkles', ms: 3500 }); } }, 'Empezar')),
    h('p.small.muted.center.mt-12', 'Puedes cambiar todo esto en Ajustes (el ícono de perfil arriba a la derecha).')));
  draw();
}
