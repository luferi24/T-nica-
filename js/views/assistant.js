// Asistente: entiende lo que pides y te lleva ahí (sin IA externa). Si está desactivado, funciona como buscador.
import { h, ic, sheet, toast, norm, row, promptDialog } from '../ui.js';
import { settings, collections, songsDB, projects } from '../store.js';
import { INSTRUMENTS, INSTRUMENT_ORDER, allLessons, THEORY, EAR } from '../content/lessons.js';
import { STYLES, allProgressions, GROOVES } from '../content/styles.js';
import { SCALES, SCALE_ORDER, chordName, noteName, keyName, romanToChord, pcOf, normSuffix } from '../theory.js';
import { TUNER_INSTRUMENTS } from '../instruments.js';
import { unlock, metronome } from '../audio.js';
import { fmt, projectFromProgression } from './widgets.js';

const nav = () => window.tonicaNav;
const EXAMPLES = ['¿Qué canción suena?', 'Pad en Re', 'Nueva canción en la zona libre', 'Afinar bajo de 5 cuerdas', 'Escala pentatónica de La menor en guitarra', 'Acorde de Fa sostenido menor séptima', 'Metrónomo a 90 en 6/8', 'Progresión de bachata en Re menor', 'Medir frecuencias de la sala', 'Separar la voz de una canción', 'Traducir la letra', 'Paradiddle en batería', 'Calentamiento de voz', 'Círculo de quintas', 'Modo oscuro', 'Diseño estudio', 'Notación americana', 'Crea un apartado llamado Domingo'];

/* ---------- Reconocimiento de notas y acordes en español ---------- */
const NOTE_RE = /(?:^|\s)(do|re|mi|fa|sol|la|si|[a-g])(\s*(?:#|♯|sostenido|bemol|♭|b(?=\s|$|m|7)))?((?:\s*(?:menor\s+septima|septima\s+mayor|mayor\s+septima|mayor|menor|semidisminuido|disminuido|aumentado|septima|novena|sexta|sus2|sus4|suspendido|add9|maj7|maj9|m7b5|m7|m9|m6|dim7|dim|aug|7|9|6|13|m))*)(?=\s|$|[,.;?!])/g;
const NOTE_KEYS = new Set(['de', 'en', 'acorde', 'acordes', 'escala', 'tono', 'tonalidad', 'nota', 'pentatonica', 'arpegio', 'clave']);
const NOUNS = new Set(['guitarra', 'bajo', 'piano', 'teclado', 'bateria', 'voz', 'cancion', 'ukelele', 'escala', 'mano', 'casa', 'vida', 'musica']);
function findNotes(raw) {
  const t = ' ' + norm(raw).replace(/[¿?¡!]/g, ' ') + ' ';
  const orig = ' ' + raw + ' ';
  const out = [];
  let m;
  NOTE_RE.lastIndex = 0;
  while ((m = NOTE_RE.exec(t))) {
    const word = m[1], acc = (m[2] || '').trim(), qual = (m[3] || '').trim();
    const start = m.index + m[0].indexOf(word);
    const before = t.slice(0, start).trim().split(/\s+/).pop();
    const after = t.slice(start + m[0].trim().length).trim().split(/\s+/)[0] || '';
    const single = word.length === 1;
    if (single) { const o = orig[start]; if (!(o && o === o.toUpperCase() && /[A-G]/.test(o)) && !acc && !qual) continue; if (word === 'a' && !qual && !acc) continue; }
    const strong = !!(acc || qual);
    if (!strong && !(NOTE_KEYS.has(before) && !NOUNS.has(after))) continue;
    let pc = pcOf(word.length === 1 ? word.toUpperCase() : word);
    if (/sostenido|#|♯/.test(acc)) pc = (pc + 1) % 12; else if (/bemol|♭|^b$/.test(acc)) pc = (pc + 11) % 12;
    let type = '';
    const q = qual;
    if (/menor\s+septima/.test(q) || /\bm7\b/.test(q)) type = 'm7';
    else if (/septima\s+mayor|mayor\s+septima|maj7/.test(q)) type = 'maj7';
    else if (/semidisminuido|m7b5/.test(q)) type = 'm7b5';
    else if (/dim7/.test(q)) type = 'dim7';
    else if (/disminuido|\bdim\b/.test(q)) type = 'dim';
    else if (/aumentado|aug/.test(q)) type = 'aug';
    else if (/maj9/.test(q)) type = 'maj9';
    else if (/menor/.test(q) && /novena/.test(q) || /\bm9\b/.test(q)) type = 'm9';
    else if (/menor/.test(q) && /sexta/.test(q) || /\bm6\b/.test(q)) type = 'm6';
    else if (/menor|(^|\s)m$/.test(q)) type = 'm';
    else if (/sus2/.test(q)) type = 'sus2';
    else if (/sus4|suspendido/.test(q)) type = 'sus4';
    else if (/add9/.test(q)) type = 'add9';
    else if (/novena|\b9\b/.test(q)) type = '9';
    else if (/sexta|\b6\b/.test(q)) type = '6';
    else if (/\b13\b/.test(q)) type = '13';
    else if (/septima|\b7\b/.test(q)) type = '7';
    out.push({ pc, type, minor: type.startsWith('m') && !type.startsWith('maj'), explicitQual: !!qual, raw: m[0].trim() });
  }
  return out;
}

/* ---------- Diccionarios ---------- */
const has = (t, re) => re.test(t);
const INST_WORDS = [['guitar', /guitarra|guitar|requinto/], ['bass', /\bbajo\b|\bbajista|\bbass\b/], ['keys', /teclado|piano|teclas|sintetizador|keyboard/], ['drums', /bateria|drums|baterista|tambor|percusion/], ['voice', /\bcanto\b|cantar|\bvoz\b|vocal|cantante|vocalizar/]];
const STYLE_WORDS = [['latin', /latin|salsa|bachata|cumbia|reggaeton|regueton|dembow|bossa|bolero|merengue|flamenc|rumba|andaluz/], ['worship', /adoracion|alabanza|cristian|worship|gospel|iglesia|himno/], ['jazz', /jazz|blues|funk|soul|swing|neo ?soul/], ['pop', /\bpop\b|rock|balada/]];
const SCALE_WORDS = [['pentaMajor', /pentatonica mayor/], ['pentaMinor', /pentatonica/], ['bluesMajor', /blues mayor/], ['blues', /escala (de )?blues|blues/], ['harmonicMinor', /menor armonica|armonica/], ['melodicMinor', /menor melodica|melodica/], ['phrygianDom', /frigi[ao] dominante/], ['dorian', /dori[ac]/], ['phrygian', /frigi[ao]/], ['lydian', /lidi[ao]/], ['mixolydian', /mixolidi[ao]/], ['locrian', /locri[ao]/], ['wholeTone', /tonos enteros/], ['dimHW', /disminuida/], ['bebop', /bebop/], ['chromatic', /cromatica/], ['minor', /menor natural|eolic[ao]/], ['major', /mayor|jonic[ao]/]];
const COLORS = { rojo: '#FA2D48', rosa: '#FF2D55', naranja: '#FF9500', amarillo: '#FFCC00', verde: '#34C759', turquesa: '#30B0C7', cian: '#32ADE6', azul: '#007AFF', indigo: '#5856D6', morado: '#AF52DE', violeta: '#AF52DE', negro: '#111111', blanco: '#F2F2F2' };

/* ---------- Interpretación ---------- */
export function interpret(raw) {
  const t = ' ' + norm(raw).replace(/[¿?¡!.,]/g, ' ').replace(/\s+/g, ' ') + ' ';
  if (!t.trim()) return null;
  const notes = findNotes(raw);
  const inst = (INST_WORDS.find(([, re]) => re.test(t)) || [])[0];
  const num = (t.match(/\b(\d{2,3})\b/) || [])[1];

  // Ajustes
  if (has(t, /modo (oscuro|noche)|tema oscuro|\boscuro\b|dark/)) return act('Activar modo oscuro', 'Apariencia', 'moon', () => settings.set('mode', 'dark'));
  if (has(t, /modo claro|tema claro|\bclaro\b|light/)) return act('Activar modo claro', 'Apariencia', 'sun', () => settings.set('mode', 'light'));
  if (has(t, /modo automatico|tema automatico/)) return act('Modo claro/oscuro automático', 'Apariencia', 'sun', () => settings.set('mode', 'auto'));
  const themeM = t.match(/(diseno|tema|estilo de la app|apariencia|formato)\b.*\b(apple|apple music|estudio|moises|minimal|minimalista|escenario|alto contraste|grafito|neumorfico|aluminio|plateado|metal|analogico|vintage|crema)/) || t.match(/\b(modo|diseno) (escenario|minimal|estudio|grafito|aluminio|analogico)\b/);
  if (themeM) { const v = themeM[2]; const id = /apple/.test(v) ? 'apple' : /estudio|moises/.test(v) ? 'studio' : /minimal/.test(v) ? 'minimal' : /grafito|neumorfico/.test(v) ? 'graphite' : /aluminio|plateado|metal/.test(v) ? 'aluminum' : /analogico|vintage|crema/.test(v) ? 'analog' : 'stage'; return act('Cambiar diseño a «' + { apple: 'Apple Music', studio: 'Estudio', minimal: 'Minimal', stage: 'Escenario', graphite: 'Grafito', aluminum: 'Aluminio', analog: 'Analógico' }[id] + '»', 'Apariencia', 'palette', () => settings.set('theme', id)); }
  if (has(t, /notacion|cifrado|nombres de (las )?notas/)) {
    if (has(t, /american|ingles|letras|c d e|\bcde\b/)) return act('Usar cifrado americano (C, D, E)', 'Música', 'notes', () => settings.set('notation', 'american'));
    if (has(t, /latin|do re mi|solfeo|espanol/)) return act('Usar notación Do-Re-Mi', 'Música', 'notes', () => settings.set('notation', 'latin'));
  }
  const colM = t.match(/color\b.*\b(rojo|rosa|naranja|amarillo|verde|turquesa|cian|azul|indigo|morado|violeta|negro|blanco)/);
  if (colM) return act('Color de acento: ' + colM[1], 'Apariencia', 'palette', () => settings.set('accent', COLORS[colM[1]]));
  if (has(t, /\bzurdo\b/)) return act('Diagramas para zurdos', 'Música', 'hand', () => settings.set('hand', 'left'));
  if (has(t, /\bdiestro\b/)) return act('Diagramas para diestros', 'Música', 'hand', () => settings.set('hand', 'right'));
  if (has(t, /(desactiva|apaga|quita|oculta)r? (el )?asistente/)) return act('Desactivar el asistente', 'El botón quedará como buscador', 'sparkles', () => settings.set('assistant', false));
  if (has(t, /servidor|separacion con ia|configurar (la )?separacion/)) return go('Configurar el servidor', 'Ajustes › Servidor', 'gear', 'ajustes', { section: 'server' });
  if (has(t, /ajustes|configuracion|preferencias|opciones de la app/)) return go('Abrir Ajustes', 'Apariencia, música, servidor y datos', 'gear', 'ajustes');

  // Apartados
  const colCreate = t.match(/(crea|crear|nuevo|nueva|haz|hacer|agrega|anade)\s+(un |una |otro |otra )?(apartado|seccion|coleccion|carpeta|lista)\b\s*(llamad[oa]|de nombre|que se llame|con el nombre)?\s*(.*)/);
  if (colCreate) {
    const name = raw.trim().split(/\s+/).slice(raw.trim().split(/\s+/).length - colCreate[5].trim().split(/\s+/).filter(Boolean).length).join(' ').replace(/^["«']|["»']$/g, '');
    return act('Crear apartado' + (colCreate[5].trim() ? ' «' + name + '»' : ''), 'Aparecerá en Inicio', 'folderPlus', async () => {
      let n = colCreate[5].trim() ? name : await promptDialog('Nuevo apartado', '', 'Ej. Repertorio del domingo');
      if (!n) return; const c = collections.create(n.trim()); nav().go('inicio/apartado/' + c.id);
    });
  }
  const colOpen = collections.list().find(c => t.includes(' ' + norm(c.name) + ' '));
  if (colOpen && has(t, /apartado|abre|ver|ir a|llevame/)) return go('Abrir apartado «' + colOpen.name + '»', colOpen.items.length + ' elementos', 'folder', 'inicio/apartado/' + colOpen.id);

  // Afinador
  if (has(t, /afin|tuner|templar|ukelele|ukulele|\buke\b|cromatico|drop [dc]|open [gdec]|dadgad/) && !has(t, /voz|cantar|vocal/)) {
    let id = 'gtr-ac';
    if (has(t, /bajo|bass/)) id = has(t, /\b(6|seis)\b/) ? 'bass6' : has(t, /\b(5|cinco)\b/) ? 'bass5' : 'bass4';
    else if (has(t, /ukelele|ukulele|\buke\b/)) id = has(t, /bariton/) ? 'uke-bar' : has(t, /tenor/) ? 'uke-ten' : has(t, /concierto/) ? 'uke-con' : 'uke-sop';
    else if (has(t, /clasica|espanola|nylon/)) id = 'gtr-cl';
    else if (has(t, /electrica/)) id = 'gtr-el';
    else if (has(t, /cromatico|cualquier|violin|otro instrumento/)) id = 'chromatic';
    let tuning;
    if (has(t, /drop d/)) tuning = 'dropD'; else if (has(t, /drop c/)) tuning = 'dropC'; else if (has(t, /drop a/)) tuning = 'dropA';
    else if (has(t, /medio tono/)) tuning = 'half'; else if (has(t, /un tono|tono abajo/)) tuning = 'whole';
    else if (has(t, /open g/)) tuning = 'openG'; else if (has(t, /open d/)) tuning = 'openD'; else if (has(t, /open e/)) tuning = 'openE'; else if (has(t, /open c/)) tuning = 'openC';
    else if (has(t, /dadgad/)) tuning = 'dadgad'; else if (has(t, /low g|sol grave/)) tuning = 'lowG';
    const I = TUNER_INSTRUMENTS.find(i => i.id === id);
    const T = tuning && I.tunings.find(x => x.id === tuning);
    return go('Afinador · ' + I.name, T ? T.name : 'Afinación estándar', 'tune', 'afinar', { modo: 'afinador', inst: id, tuning: T ? tuning : undefined });
  }
  // Reconocer canción (tipo Shazam)
  if (has(t, /shazam|reconoc|identific|que cancion (es|suena|esta sonando)|cual es esta cancion|que (esta )?sonando|como se llama (esta|la) cancion/)) return act('Reconocer canción', 'Escucha lo que suena: nombre, tono, tempo y acordes', 'waveform2', () => { unlock(); return import('./listen.js').then(m => m.openRecognizer()); });
  // Zona libre (cancionero propio)
  if (has(t, /zona libre|seccion libre|mis notas|mis apuntes|apuntes|cancionero|mis letras|libreta|bloc de notas|anotar (una )?cancion|escribir (una )?cancion/)) {
    if (has(t, /nueva|crear|crea|escribir|anotar|agrega/)) return act('Nueva canción en la Zona libre', 'Escribe letra, acordes y tono', 'notebook', async () => { const { freeNotes } = await import('../store.js'); const n = freeNotes.create(); await nav().go('canciones/libre'); nav().push('canciones/libre/' + n.id); });
    return go('Zona libre', 'Tus letras, acordes y tonos', 'notebook', 'canciones/libre');
  }
  // Pad
  if (has(t, /\bpads?\b|colchon|ambiente|sonido de fondo|muestras|sampler|launchpad|mpc/) && !has(t, /bateria|drums/)) {
    const n = notes[0];
    return act('Pad' + (n ? ' en ' + noteName(n.pc) : ''), n ? 'Empieza a sonar el colchón' : 'Colchón por tonalidad y cuadrícula de muestras', 'pad', async () => {
      await nav().go('estudio', { seg: 'pad' });
      if (n) { const { pad } = await import('../pad.js'); pad.playKey(n.pc); }
    });
  }
  // RTA
  if (has(t, /\brta\b|frecuencia|analizador|espectro|ecualiz|\beq\b|acople|ruido rosa|medir (el )?sonido|medir la sala|graves y agudos|agudos|medios graves/)) return go('RTA · analizador de frecuencias', 'Graves, medios y agudos en tiempo real', 'rta', 'afinar', { modo: 'rta' });
  // Metrónomo
  if (has(t, /metronomo|\bclick\b|\bclic\b|\bbpm\b|\bpulso\b/) || (num && has(t, /tempo|velocidad/))) {
    let ts;
    const tsm = t.match(/\b(2|3|4|5|6|7|12)\s*\/\s*(4|8)\b/) || t.match(/\b(dos|tres|cuatro|cinco|seis|siete|doce) por (cuatro|ocho)\b/);
    if (tsm) { const w = { dos: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6, siete: 7, doce: 12, ocho: 8 }; ts = (w[tsm[1]] || tsm[1]) + '/' + (w[tsm[2]] || tsm[2]); }
    const bpm = num ? Math.max(20, Math.min(300, +num)) : null;
    return act('Metrónomo' + (bpm ? ' a ' + bpm + ' BPM' : '') + (ts ? ' en ' + ts : ''), bpm ? 'Se inicia al abrir' : 'Tempo, compás y entrenador', 'metronome', () => {
      const p = { seg: 'metronomo' }; if (bpm) p.bpm = bpm; if (ts) p.ts = ts;
      nav().go('estudio', p).then(() => { if (bpm || has(t, /inicia|empieza|pon|activa|arranca/)) metronome.start(); });
    });
  }
  // Canciones
  if (has(t, /(subir|sube|importar|cargar|agregar|anadir)\b.*\b(cancion|audio|archivo|mp3|tema)|subir archivo/)) return go('Subir una canción', 'Analiza acordes, tono y tempo', 'upload', 'canciones', { accion: 'subir' });
  if (has(t, /enlace|\blink\b|youtube|spotify|soundcloud|\burl\b/)) return go('Pegar un enlace', 'Busca la letra y transcribe', 'link', 'canciones', { accion: 'enlace' });
  if (has(t, /separ|quitar (la )?voz|karaoke|aislar|\bpistas\b|stems|sin voz|instrumental|moises/)) return act('Separar voz e instrumentos', 'Abre una canción y toca «Separar»', 'layers', async () => {
    const { player } = await import('../player.js');
    if (player.song) { const m = await import('./songs.js'); m.openPlayer(player.song.id); } else nav().go('canciones', { accion: 'subir' });
  });
  if (has(t, /traduc/)) return act('Traducir la letra', 'De la canción abierta', 'translate', async () => {
    const { player } = await import('../player.js');
    if (player.song) { const m = await import('./songs.js'); m.openPlayer(player.song.id); toast('Toca el ícono de traducir arriba a la derecha', { icon: 'translate' }); } else { nav().go('canciones'); toast('Abre una canción con letra para traducirla', { icon: 'translate' }); }
  });
  if (has(t, /canciones|biblioteca|mis temas|transcrib|letra/)) return go('Canciones', 'Tu biblioteca, letras y transcripción', 'songs', 'canciones');

  // Estudio
  const styleId = (STYLE_WORDS.find(([, re]) => re.test(t)) || [])[0];
  if (has(t, /progresion|componer|crea(r)? (una )?(cancion|idea|proyecto)|nuevo proyecto|nueva idea|armonizar|\bproyecto\b/)) {
    const romans = raw.match(/\b(b|♭|#)?(VII|VI|IV|V|III|II|I|vii|vi|iv|v|iii|ii|i)(maj7|m7|7|°|ø7|sus4|add9)?\b/g);
    const key = notes[0];
    if (romans && romans.length >= 2) {
      const k = key ? key.pc : 0, mode = key && key.minor ? 'minor' : 'major';
      return act('Crear progresión ' + romans.join('–') + ' en ' + keyName(k, mode, { short: true }), 'Nuevo proyecto en el Estudio', 'studio', () => { const p = projectFromProgression({ name: 'Progresión ' + romans.join('-'), roman: romans, keyPc: k, mode, list: romans.map(r => romanToChord(r.replace('♭', 'b'), k)), groove: styleId === 'latin' ? 'bachata' : styleId === 'worship' ? 'worship44' : styleId === 'jazz' ? 'swing' : 'pop' }); nav().go('estudio/proyecto/' + p.id); });
    }
    const all = allProgressions();
    const words = norm(raw);
    let tpl = all.find(p => words.includes(norm(p.name))) || all.find(p => { const g = norm(GROOVES[p.groove].name); return g.split(/\W+/).some(w => w.length > 3 && words.includes(w)); }) || (styleId && all.find(p => p.style === styleId));
    if (tpl) {
      const k = key ? key.pc : pcOf(tpl.key), mode = key ? (key.minor ? 'minor' : 'major') : tpl.mode;
      return act('Crear «' + tpl.name + '» en ' + keyName(k, mode, { short: true }), GROOVES[tpl.groove].name + ' · ' + tpl.bpm + ' BPM', 'studio', () => {
        const kp = pcOf(tpl.key), d = (k - kp + 12) % 12;
        const list = tpl.roman.map(r => romanToChord(r, k));
        const p = projectFromProgression({ ...tpl, keyPc: k, mode, list }); nav().go('estudio/proyecto/' + p.id);
      });
    }
    return act('Nuevo proyecto en el Estudio', 'Arma tu progresión por secciones', 'studio', () => nav().go('estudio', { seg: 'proyectos' }).then(() => { const p = { id: 'p' + Date.now().toString(36), name: 'Nueva idea', key: key ? key.pc : 0, mode: key && key.minor ? 'minor' : 'major', bpm: 90, groove: 'pop', inst: 'piano', sections: [{ id: 's1', name: 'Verso', color: '#FA2D48', bars: [{ chords: [] }, { chords: [] }, { chords: [] }, { chords: [] }] }], created: Date.now() }; projects.save(p); nav().go('estudio/proyecto/' + p.id); }));
  }
  if (has(t, /identific|que acorde es|buscador de acordes|crear (un )?acorde|diccionario de acordes/)) return go('Buscador de acordes', 'Por nombre o tocando notas', 'chords', 'estudio', { seg: 'acordes' });
  const proj = projects.list().find(p => t.includes(' ' + norm(p.name) + ' '));
  if (proj) return go('Abrir proyecto «' + proj.name + '»', 'Estudio', 'studio', 'estudio/proyecto/' + proj.id);
  if (has(t, /\bestudio\b|mis proyectos/)) return go('Estudio', 'Proyectos, acordes y metrónomo', 'studio', 'estudio');

  // Teoría y oído
  if (has(t, /circulo de quintas|quintas|armadura/)) return go('Círculo de quintas', 'Teoría interactiva', 'target', 'aprender/teoria/circulo');
  if (has(t, /oido|auditiv|dictado|reconocer/)) {
    if (has(t, /acorde/)) return go('Entrena tu oído · acordes', 'Mayor, menor, séptimas…', 'ear', 'aprender/oido/acordes');
    if (has(t, /grado/)) return go('Entrena tu oído · grados', '', 'ear', 'aprender/oido/grados');
    return go('Entrena tu oído · intervalos', '', 'ear', 'aprender/oido/intervalos');
  }
  if (has(t, /intervalo/)) return go('Notas e intervalos', 'Teoría', 'notes', 'aprender/teoria/notas');
  if (has(t, /armonia|grados|funcion(es)? (tonal|armonica)|nashville|numeros romanos/)) return go('Armonía y grados', 'Teoría', 'chords', 'aprender/teoria/armonia');
  if (has(t, /compas(es)?\b|figuras|corcheas|ritmo y compas/) && !inst) return go('Ritmo y compases', 'Teoría', 'metronome', 'aprender/teoria/ritmo');
  if (has(t, /teoria/)) return go('Aprender · Teoría', '', 'book', 'aprender');

  // Aprender por instrumento
  const scale = (SCALE_WORDS.find(([, re]) => re.test(t)) || [])[0];
  const wantsScale = has(t, /escala|pentatonica|modo (dorico|frigio|lidio|mixolidio|locrio|jonico|eolico)|dorico|mixolidi|frigi|lidi|locri/) || (scale && scale !== 'major' && scale !== 'minor');
  if (wantsScale) {
    const I = inst === 'bass' ? 'bass' : inst === 'keys' ? 'keys' : 'guitar';
    let sid = scale || 'major';
    const n = notes[0];
    if (!scale && n) sid = n.minor ? 'minor' : 'major';
    if (sid === 'major' && n && n.minor) sid = 'minor';
    const root = n ? n.pc : (sid === 'pentaMinor' || sid === 'minor' || sid === 'blues' ? 9 : 0);
    return go(`Escala ${noteName(root)} ${SCALES[sid].name.toLowerCase().replace(/\s*\(.*\)/, '')}`, INSTRUMENTS[I].name + ' · diapasón y digitación', 'notes', `aprender/${I}/escalas`, { root, scale: sid });
  }
  if (inst === 'voice' || has(t, /rango|tesitura|que voz tengo|calentamiento|calentar|respir|afinacion vocal|cantar afinado/)) {
    if (has(t, /rango|tesitura|que voz tengo|tipo de voz/)) return go('Rango vocal', 'Descubre tu tesitura con el micrófono', 'voice', 'aprender/voice/rango');
    if (has(t, /calenta|calentar|vocaliz|sirena/)) return go('Calentamiento vocal', 'Escalas guiadas', 'flame', 'aprender/voice/calentamiento');
    if (has(t, /respir/)) return go('Respiración guiada', 'Diafragmática', 'timer', 'aprender/voice/respiracion');
    if (has(t, /afina/)) return go('Afinación vocal', 'Canta la nota con el micrófono', 'target', 'aprender/voice/afinacion');
  }
  if (has(t, /rudimento|paradiddle|redoble|golpe (simple|doble)/)) return go('Rudimentos de batería', 'Con metrónomo', 'hand', 'aprender/drums/rudimentos');
  if (has(t, /\bpads?\b|tocar (la )?bateria|toca conmigo|precision/)) return go('Pads de batería', 'Toca y mide tu precisión', 'grid', 'aprender/drums/pads');
  if (has(t, /ritmo|groove|rasgueo|patron|strum/) && inst !== 'voice') {
    const I = inst || (has(t, /rasgueo|strum/) ? 'guitar' : 'drums');
    const tool = I === 'guitar' ? 'ritmos' : I === 'keys' ? 'progresiones' : 'grooves';
    const g = Object.keys(GROOVES).find(k => t.includes(' ' + norm(GROOVES[k].name).split(' ')[0] + ' '));
    return go((I === 'guitar' ? 'Rasgueos' : 'Grooves') + ' · ' + INSTRUMENTS[I].name + (g ? ' · ' + GROOVES[g].name : ''), 'Patrones por estilo', I === 'guitar' ? 'hand' : 'drums', `aprender/${I}/${tool}`, g ? { groove: g } : {});
  }
  if (has(t, /arpegio/)) return go('Arpegios en el bajo', '', 'chords', 'aprender/bass/arpegios');
  if (has(t, /diapason|notas del (bajo|mastil)/)) return go('Diapasón del bajo', 'Encuentra las notas', 'target', 'aprender/bass/diapason');
  if (has(t, /ejercicio|tecnica|practicar|velocidad|arana|cambios de acorde/) && inst !== 'voice') {
    const I = inst === 'keys' ? 'keys' : inst === 'drums' ? 'drums' : 'guitar';
    return go('Ejercicios · ' + INSTRUMENTS[I].name, '', 'timer', `aprender/${I}/${I === 'drums' ? 'rudimentos' : 'ejercicios'}`);
  }
  // Acordes
  if (has(t, /acorde/) || (notes.length && notes[0].explicitQual && !styleId)) {
    const n = notes[0];
    const I = inst === 'keys' ? 'keys' : 'guitar';
    if (!n && styleId) { const S = STYLES.find(x => x.id === styleId); return go('Estilo: ' + S.name, 'Progresiones, ritmos y acordes', 'notes', 'aprender/estilo/' + styleId); }
    if (n) { const ch = { root: n.pc, type: n.type, bass: null }; return go('Acorde ' + chordName(ch), (I === 'keys' ? 'Teclado' : 'Guitarra') + ' · digitaciones y notas', 'chords', `aprender/${I}/acordes`, { chord: chordName(ch, { notation: 'american' }).replace('♯', '#').replace('♭', 'b') }); }
    return go('Diccionario de acordes', INSTRUMENTS[I].name, 'chords', `aprender/${I}/acordes`);
  }
  // Lecciones por título
  const lessons = allLessons();
  const STOPW = new Set(['leccion', 'lecciones', 'clase', 'clases', 'aprender', 'quiero', 'como', 'para', 'sobre', 'tocar', 'llevame', 'abrir', 'abre', 'donde', 'esta', 'tengo']);
  const qWords = norm(raw).split(/\s+/).filter(w => w.length > 3 && !STOPW.has(w));
  let bestL = null, bs = 0, longHit = false;
  for (const l of lessons) { const tt = norm(fmt(l.title)); const hits = qWords.filter(w => tt.includes(w)); const sc = hits.length + (inst && l.inst === inst ? .5 : 0); if (sc > bs) { bs = sc; bestL = l; longHit = hits.some(w => w.length >= 6); } }
  if (bestL && (bs >= 1.5 || (bs >= 1 && longHit))) return go('Lección: ' + fmt(bestL.title), INSTRUMENTS[bestL.inst].name, 'learn', `aprender/${bestL.inst}/leccion/${bestL.id}`);
  // Estilos
  if (styleId && !inst) { const S = STYLES.find(s => s.id === styleId); return go('Estilo: ' + S.name, S.short, 'notes', 'aprender/estilo/' + styleId); }
  if (inst) {
    const nivel = has(t, /principiante|basico|empezar|desde cero/) ? 'basic' : has(t, /intermedio/) ? 'mid' : has(t, /avanzado/) ? 'adv' : undefined;
    return go('Aprender ' + INSTRUMENTS[inst].name.toLowerCase(), nivel ? { basic: 'Principiante', mid: 'Intermedio', adv: 'Avanzado' }[nivel] : INSTRUMENTS[inst].tagline, 'learn', 'aprender/' + inst, nivel ? { nivel } : {});
  }
  // Navegación básica
  if (has(t, /\binicio\b|\bhome\b|principal/)) return go('Inicio', '', 'home', 'inicio');
  if (has(t, /aprender|lecciones|clases|curso/)) return go('Aprender', 'Instrumentos, teoría y oído', 'learn', 'aprender');
  if (notes.length) { const n = notes[0]; const ch = { root: n.pc, type: n.type, bass: null }; return go('Acorde ' + chordName(ch), 'Guitarra', 'chords', 'aprender/guitar/acordes', { chord: chordName(ch, { notation: 'american' }).replace('♯', '#').replace('♭', 'b') }); }
  return null;
}
function go(label, sub, icon, route, params = {}) { Object.keys(params).forEach(k => params[k] === undefined && delete params[k]); return { label, sub, icon, run: () => nav().go(route, params) }; }
function act(label, sub, icon, run) { return { label, sub, icon, run }; }

/* ---------- Índice para la búsqueda ---------- */
async function buildIndex() {
  const items = [];
  const add = (title, sub, icon, route, params, extra = '') => items.push({ title, sub, icon, route, params, key: norm(title + ' ' + sub + ' ' + extra) });
  add('Afinador', 'Guitarra, bajo, ukelele', 'tune', 'afinar', { modo: 'afinador' }, 'afinar tuner');
  add('RTA', 'Analizador de frecuencias', 'rta', 'afinar', { modo: 'rta' }, 'frecuencias ecualizador espectro');
  add('Metrónomo', 'Tempo y compás', 'metronome', 'estudio', { seg: 'metronomo' }, 'bpm click');
  add('Pad', 'Colchón por tonalidad y muestras', 'pad', 'estudio', { seg: 'pad' }, 'ambiente colchon sampler muestras');
  add('Zona libre', 'Tus letras, acordes y tonos', 'notebook', 'canciones/libre', {}, 'cancionero apuntes notas letras acordes libreta');
  add('Reconocer canción', '¿Qué canción suena?', 'waveform2', 'canciones', {}, 'shazam reconocer identificar escuchar');
  add('Buscador de acordes', 'Por nombre o por notas', 'chords', 'estudio', { seg: 'acordes' });
  add('Canciones', 'Biblioteca y transcripción', 'songs', 'canciones');
  add('Ajustes', 'Apariencia, música, servidor', 'gear', 'ajustes');
  for (const id of INSTRUMENT_ORDER) {
    const I = INSTRUMENTS[id];
    add(I.name, 'Aprender · ' + I.tagline, 'learn', 'aprender/' + id);
    I.tools.forEach(t => add(t.name + ' · ' + I.name, t.desc, t.icon, `aprender/${id}/${t.id}`));
  }
  allLessons().forEach(l => add(fmt(l.title), INSTRUMENTS[l.inst].name + ' · lección', 'learn', `aprender/${l.inst}/leccion/${l.id}`));
  STYLES.forEach(s => add(s.name, 'Estilo', 'notes', 'aprender/estilo/' + s.id, {}, s.short));
  THEORY.forEach(t => add(t.title, 'Teoría', t.icon, 'aprender/teoria/' + t.id));
  EAR.forEach(t => add(t.title, 'Entrena tu oído', t.icon, 'aprender/oido/' + t.id));
  SCALE_ORDER.forEach(s => add('Escala ' + SCALES[s].name, 'Guitarra', 'notes', 'aprender/guitar/escalas', { scale: s }));
  TUNER_INSTRUMENTS.forEach(i => add('Afinar ' + i.name, 'Afinador', 'tune', 'afinar', { modo: 'afinador', inst: i.id }));
  collections.list().forEach(c => add(c.name, 'Apartado', 'folder', 'inicio/apartado/' + c.id));
  projects.list().forEach(p => add(p.name, 'Proyecto del Estudio', 'studio', 'estudio/proyecto/' + p.id));
  try { (await songsDB.all()).forEach(s => add(s.title, (s.artist || 'Canción'), 'note', 'canciones', { abrir: s.id })); } catch (e) { /* sin canciones */ }
  return items;
}
function search(items, q) {
  const words = norm(q).split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  return items.map(it => ({ it, s: words.reduce((n, w) => n + (it.key.includes(w) ? (it.key.startsWith(w) ? 2 : 1) : 0), 0) }))
    .filter(x => x.s >= Math.max(1, words.length * .6)).sort((a, b) => b.s - a.s).slice(0, 12).map(x => x.it);
}

/* ---------- Interfaz ---------- */
export async function openAssistant(q = '', run = false) {
  const on = settings.get('assistant');
  if (run && on && q) {
    const r = interpret(q);
    if (r) { unlock(); remember(q); toast(r.label, { icon: r.icon }); await r.run(); return; }
  }
  const s = sheet({ title: on ? 'Asistente' : 'Buscar', size: 'large' });
  const input = h('input', { type: 'search', placeholder: on ? 'Dime a dónde ir o qué abrir…' : 'Buscar lecciones, herramientas, canciones…', value: q, enterkeyhint: 'go', autocomplete: 'off', 'aria-label': 'Escribe tu pedido' });
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  const micBtn = SR ? h('button.mic', { type: 'button', 'aria-label': 'Dictar', onclick: dictate }, ic('mic')) : null;
  const goBtn = h('button.go', { type: 'button', 'aria-label': 'Ir', onclick: () => submit() }, ic('arrowR'));
  const intentHost = h('div');
  const results = h('div');
  const idle = h('div');
  s.setContent(h('div', h('div.assist-input', ic(on ? 'sparkles' : 'search', 'sp'), input, micBtn, goBtn), intentHost, results, idle));
  setTimeout(() => input.focus(), 350);
  let index = [];
  buildIndex().then(i => { index = i; refresh(); });
  let current = null;
  function refresh() {
    const v = input.value.trim();
    current = on && v ? interpret(v) : null;
    intentHost.replaceChildren(current ? h('button.intent-card', { type: 'button', onclick: () => exec(current, v) }, h('span.ibox', ic(current.icon)), h('div', h('div.t', current.label), current.sub ? h('div.s', current.sub) : null), ic('arrowR', 'arrow')) : (on && v.length > 3 ? h('div.small.muted', { style: 'padding:14px 18px 0' }, 'No entendí del todo. Mira los resultados o prueba con otras palabras.') : ''));
    const res = search(index, v);
    results.replaceChildren(res.length ? h('div', h('div.group-h', { style: 'padding:18px 30px 6px' }, 'Resultados'), h('div.list', res.map(it => row({ icon: it.icon, title: it.title, subtitle: it.sub, onClick: () => { remember(v); s.close(); nav().go(it.route, it.params || {}); } })))) : '');
    idle.hidden = !!v;
  }
  function paintIdle() {
    const rec = recent();
    idle.replaceChildren(
      rec.length ? h('div', h('div.group-h', { style: 'padding:18px 30px 6px' }, 'Recientes'), h('div.chips', { style: 'flex-wrap:wrap' }, rec.map(r => h('button.chip', { type: 'button', onclick: () => { input.value = r; refresh(); submit(); } }, ic('clock'), r)))) : null,
      on ? h('div', h('div.group-h', { style: 'padding:18px 30px 6px' }, 'Prueba a pedir'), h('div.chips', { style: 'flex-wrap:wrap' }, EXAMPLES.map(e => h('button.chip', { type: 'button', onclick: () => { input.value = e; refresh(); } }, e)))) : null,
      h('div', h('div.group-h', { style: 'padding:18px 30px 6px' }, 'Ir a'), h('div.list', [
        row({ icon: 'learn', title: 'Aprender', subtitle: 'Guitarra, bajo, teclado, batería y canto', onClick: () => { s.close(); nav().go('aprender'); } }),
        row({ icon: 'tune', title: 'Afinar', subtitle: 'Afinador y RTA', onClick: () => { s.close(); nav().go('afinar'); } }),
        row({ icon: 'songs', title: 'Canciones', subtitle: 'Transcribir, traducir, separar y descargar', onClick: () => { s.close(); nav().go('canciones'); } }),
        row({ icon: 'studio', title: 'Estudio', subtitle: 'Crear progresiones, acordes y metrónomo', onClick: () => { s.close(); nav().go('estudio'); } }),
        row({ icon: 'folderPlus', title: 'Crear un apartado', subtitle: 'Agrupa lo que quieras en Inicio', onClick: async () => { s.close(); const n = await promptDialog('Nuevo apartado', '', 'Ej. Ideas para el coro'); if (n) { const c = collections.create(n.trim()); nav().go('inicio/apartado/' + c.id); } } }),
      ])),
      on ? h('p.small.muted', { style: 'padding:16px 30px 8px;line-height:1.4' }, 'El asistente funciona sin internet: entiende lo que pides y te lleva a esa parte de la app. Puedes desactivarlo en Ajustes y este botón quedará como buscador.') : null);
  }
  function submit() {
    const v = input.value.trim(); if (!v) return;
    if (current) return exec(current, v);
    const res = search(index, v);
    if (res[0]) { remember(v); s.close(); nav().go(res[0].route, res[0].params || {}); }
    else toast('No encontré eso. Prueba con otras palabras.', { icon: 'search' });
  }
  async function exec(r, v) { unlock(); remember(v); s.close(); toast(r.label, { icon: r.icon }); await r.run(); }
  function dictate() {
    try {
      const rec = new SR(); rec.lang = 'es-ES'; rec.interimResults = true; rec.maxAlternatives = 1;
      micBtn.classList.add('rec');
      rec.onresult = e => { input.value = [...e.results].map(r => r[0].transcript).join(' '); refresh(); if (e.results[e.results.length - 1].isFinal) { micBtn.classList.remove('rec'); setTimeout(submit, 400); } };
      rec.onerror = () => { micBtn.classList.remove('rec'); toast('No pude escucharte. También puedes usar el micrófono del teclado.', { icon: 'mic' }); };
      rec.onend = () => micBtn.classList.remove('rec');
      rec.start();
    } catch (e) { toast('Usa el micrófono del teclado para dictar', { icon: 'mic' }); }
  }
  input.addEventListener('input', refresh);
  input.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); submit(); } });
  paintIdle(); refresh();
}
function recent() { try { return JSON.parse(localStorage.getItem('tonica.assist.recent') || '[]'); } catch (e) { return []; } }
function remember(q) { const r = [q, ...recent().filter(x => norm(x) !== norm(q))].slice(0, 6); localStorage.setItem('tonica.assist.recent', JSON.stringify(r)); }
