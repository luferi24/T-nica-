// Estilos musicales: ritmos de batería, líneas de bajo, acompañamientos y progresiones.
// Notación de pasos: x = golpe, X = acento, o = nota fantasma, . = silencio.
// Bajo: R raíz, 3 tercera, 5 quinta, 6 sexta, 7 séptima, 8 octava, N raíz del acorde siguiente, A aproximación cromática, - sostener.
// Acompañamiento: X/x acorde, D/U rasgueo abajo/arriba, 1-4 arpegio (de grave a agudo), b bajo, - sostener.

export const GROOVES = {
  rock: { name: 'Rock', ts: '4/4', steps: 16, spb: 4, bpm: 112, lanes: { kick: 'x.......x.x.....', snare: '....X.......X...', hh: 'x.x.x.x.x.x.x.x.' }, bass: 'R.R.R.R.R.R.R.R.', keys: 'X.x.x.x.X.x.x.x.', gtr: 'D.D.D.D.D.D.D.D.' },
  pop: { name: 'Pop', ts: '4/4', steps: 16, spb: 4, bpm: 100, lanes: { kick: 'x.....x...x.....', snare: '....X.......X...', hh: 'x.x.x.x.x.x.x.x.' }, bass: 'R.....R.R...5...', keys: 'X.x.x.x.X.x.x.x.', gtr: 'D...D.U...U.D.U.' },
  ballad: { name: 'Balada', ts: '4/4', steps: 16, spb: 4, bpm: 70, lanes: { kick: 'x.......x.....x.', rim: '....x.......x...', hh: 'x.x.x.x.x.x.x.x.' }, bass: 'R-------5-------', keys: 'b.2.3.4.b.2.3.4.', gtr: 'D.......D...D.U.' },
  halftime: { name: 'Medio tiempo', ts: '4/4', steps: 16, spb: 4, bpm: 84, lanes: { kick: 'x.....x...x.....', snare: '........X.......', hh: 'x.x.x.x.x.x.x.x.' }, bass: 'R---------R-----', keys: 'X-------X-------', gtr: 'D-------D---D-U-' },
  disco: { name: 'Disco / Four on the floor', ts: '4/4', steps: 16, spb: 4, bpm: 118, lanes: { kick: 'x...x...x...x...', snare: '....x.......x...', hh: 'x...x...x...x...', oh: '..x...x...x...x.' }, bass: 'R.8.R.8.R.8.R.8.', keys: '..x...x...x...x.', gtr: '..D...D...D...D.' },
  worship44: { name: 'Adoración 4/4', ts: '4/4', steps: 16, spb: 4, bpm: 74, lanes: { kick: 'x...x...x...x...', snare: '....X.......X...', hh: 'x.x.x.x.x.x.x.x.', ride: '' }, bass: 'R-------R---5---', keys: 'X-------X-------', gtr: 'D...D.U...U.D.U.' },
  worship68: { name: 'Adoración 6/8', ts: '6/8', steps: 6, spb: 3, bpm: 58, lanes: { kick: 'x.....', snare: '...X..', hh: 'xxxxxx' }, bass: 'R--5--', keys: 'b.2.3.', gtr: 'D.DUDU' },
  bachata: { name: 'Bachata', ts: '4/4', steps: 16, spb: 4, bpm: 128, lanes: { guira: 'X.xxX.xxX.xxX.xx', bongoH: 'x...x.x.x...x.x.', bongoL: '..x.......x.....', kick: 'x.......x.......' }, bass: 'R..5....R..5..N.', keys: '1.3.2.3.4.3.2.3.', gtr: '1.3.2.3.4.3.2.3.' },
  cumbia: { name: 'Cumbia', ts: '4/4', steps: 16, spb: 4, bpm: 94, lanes: { guira: 'X.xxX.xxX.xxX.xx', kick: 'x.......x.......', congaH: '..x.......x.....', congaL: '......x.......x.', oh: '..x...x...x...x.' }, bass: 'R.......5.....5.', keys: '..x...x...x...x.', gtr: '..D...D...D...D.' },
  salsa: { name: 'Salsa (clave 2-3)', ts: '4/4', steps: 16, spb: 2, bars: 2, bpm: 180, lanes: { clave: '..x.x...x..x..x.', cow: 'X.x.X.x.X.x.X.x.', congaH: '..x.......x.....', congaL: '......xx......xx' }, bass: '...5..N....5..N.', keys: 'x.xx.x.x.xx.x.xx', gtr: 'x.xx.x.x.xx.x.xx' },
  reggaeton: { name: 'Reggaetón (dembow)', ts: '4/4', steps: 16, spb: 4, bpm: 92, lanes: { kick: 'x...x...x...x...', snare: '...x..x....x..x.', hh: 'x.x.x.x.x.x.x.x.' }, bass: 'R..R..R.R..R..R.', keys: 'X--x--x-X--x--x-', gtr: 'D..D..D.D..D..D.' },
  bossa: { name: 'Bossa nova', ts: '4/4', steps: 16, spb: 4, bpm: 124, lanes: { kick: 'x..xx..xx..xx..x', rim: 'x..x..x...x..x..', hh: 'x.x.x.x.x.x.x.x.' }, bass: 'R.....R.5.....5.', keys: 'x..x..x...x..x..', gtr: 'b..x..x.b.x..x..' },
  bolero: { name: 'Bolero', ts: '4/4', steps: 16, spb: 4, bpm: 76, lanes: { congaL: 'x.......x.......', bongoH: '....x.xx....x.xx', shaker: 'x.x.x.x.x.x.x.x.' }, bass: 'R.....5.R.......', keys: '1.2.3.2.1.2.3.2.', gtr: '1.2.3.2.1.2.3.2.' },
  rumba: { name: 'Rumba flamenca', ts: '4/4', steps: 16, spb: 4, bpm: 104, lanes: { clap: 'x..x..x...x.x...', kick: 'x.......x.......', shaker: 'x.x.x.x.x.x.x.x.' }, bass: 'R..R..R.R.......', keys: 'x..x..x...x.x...', gtr: 'D..DU.D.U.DUD.U.' },
  swing: { name: 'Swing (jazz)', ts: '4/4', steps: 12, spb: 3, bpm: 140, lanes: { ride: 'x..x.xx..x.x', hh: '...x.....x..', kick: 'o..o..o..o..' }, bass: 'R..3..5..A..', keys: 'x....x......', gtr: 'x..x..x..x..' },
  shuffle: { name: 'Shuffle (blues)', ts: '4/4', steps: 12, spb: 3, bpm: 96, lanes: { hh: 'x.xx.xx.xx.x', kick: 'x.....x.....', snare: '...X.....X..' }, bass: 'R..3..5..6..', keys: 'X..x..X..x..', gtr: 'D.UD.UD.UD.U' },
  funk: { name: 'Funk', ts: '4/4', steps: 16, spb: 4, bpm: 98, lanes: { kick: 'x.x....x..x.....', snare: '....X..o.o..X..o', hh: 'XxXxXxXxXxXxXxXx' }, bass: 'R..R..8.R.7.R..5', keys: '..x..x.x..x..x.x', gtr: 'DxUxDUxUDxUxDUxU' },
  trap: { name: 'Trap', ts: '4/4', steps: 16, spb: 4, bpm: 140, lanes: { kick: 'x......x..x.....', snare: '........X.......', clap: '........x.......', hh: 'x.x.x.x.xxx.x.xx' }, bass: 'R------R--R-----', keys: 'X---------------', gtr: 'D---------------' },
};
export const GROOVE_ORDER = ['pop', 'rock', 'ballad', 'halftime', 'disco', 'worship44', 'worship68', 'bachata', 'cumbia', 'salsa', 'reggaeton', 'bossa', 'bolero', 'rumba', 'swing', 'shuffle', 'funk', 'trap'];
export const LANE_ORDER = ['crash', 'ride', 'oh', 'hh', 'snare', 'rim', 'clap', 'tomH', 'tomM', 'tomL', 'kick', 'clave', 'cow', 'guira', 'shaker', 'tamb', 'bongoH', 'bongoL', 'congaH', 'congaL'];

export const STRUMS = [
  { id: 'pop', name: 'Pop básico', pattern: 'D.DU.UDU', ts: '4/4', style: 'pop', desc: 'Abajo, abajo-arriba, arriba-abajo-arriba. El rasgueo más usado del pop y la adoración.' },
  { id: 'folk', name: 'Folk', pattern: 'D.D.DUDU', ts: '4/4', style: 'pop', desc: 'Dos golpes firmes y un remate en corcheas.' },
  { id: 'ballad', name: 'Balada', pattern: 'D...D.DU', ts: '4/4', style: 'pop', desc: 'Deja respirar el acorde; ideal para canciones lentas.' },
  { id: 'rock', name: 'Rock en corcheas', pattern: 'DDDDDDDD', ts: '4/4', style: 'pop', desc: 'Todo hacia abajo, con la palma apagando ligeramente (palm mute).' },
  { id: 'reggae', name: 'Reggae / Ska', pattern: '.U.U.U.U', ts: '4/4', style: 'latin', desc: 'Solo en el contratiempo; apaga las cuerdas justo después.' },
  { id: 'cumbia', name: 'Cumbia', pattern: '.D.D.D.D', ts: '4/4', style: 'latin', desc: 'Golpes cortos en el contratiempo, como el «chucu» de la guacharaca.' },
  { id: 'rumba', name: 'Rumba', pattern: 'D.DUD.DU', ts: '4/4', style: 'latin', desc: 'Base de la rumba flamenca; acentúa el primer golpe.' },
  { id: 'worship', name: 'Adoración 4/4', pattern: 'D.DU.UDU', ts: '4/4', style: 'worship', desc: 'El mismo patrón pop pero con dinámica: suave en los versos, fuerte en el coro.' },
  { id: 'six8', name: 'Seis por ocho', pattern: 'D.DUDU', ts: '6/8', style: 'worship', desc: 'Para himnos y baladas en 6/8: siente dos pulsos de tres.' },
  { id: 'shuffle', name: 'Shuffle', pattern: 'DUDUDUDU', ts: '4/4', swing: true, style: 'jazz', desc: 'Corcheas «columpiadas»: larga-corta, como un trote.' },
  { id: 'funk', name: 'Funk 16', pattern: 'DxUxDUxUDxUxDUxU', ts: '4/4', style: 'jazz', desc: 'Semicorcheas constantes; la x es un rasgueo apagado («chuck»).' },
  { id: 'pima', name: 'Arpegio p-i-m-a', pattern: '13241324', ts: '4/4', arp: true, style: 'pop', desc: 'Pulgar en el bajo y dedos índice, medio y anular en las cuerdas agudas.' },
  { id: 'bachata', name: 'Arpegio de bachata', pattern: '1323432313234323', ts: '4/4', arp: true, style: 'latin', desc: 'Patrón tipo requinto en semicorcheas.' },
];

export const STYLES = [
  {
    id: 'pop', name: 'Pop, rock y balada', short: 'Pop · Rock · Balada', kind: 'pop',
    desc: 'Las canciones más populares se construyen con pocos acordes y mucha intención. Domina estas progresiones y tendrás la base de miles de temas.',
    grooves: ['pop', 'rock', 'ballad', 'halftime', 'disco'], scales: ['major', 'minor', 'pentaMinor', 'mixolydian'],
    progressions: [
      { id: 'pop-axis', name: 'La progresión del pop', roman: ['I', 'V', 'vi', 'IV'], key: 'G', mode: 'major', bpm: 84, groove: 'pop', inst: 'piano', note: 'I–V–vi–IV: la base de cientos de éxitos del pop, el rock y la adoración.' },
      { id: 'pop-50s', name: 'Balada de los 50', roman: ['I', 'vi', 'IV', 'V'], key: 'C', mode: 'major', bpm: 68, groove: 'ballad', inst: 'piano', note: 'El «doo-wop»: nostálgica y romántica.' },
      { id: 'pop-sad', name: 'Pop melancólico', roman: ['vi', 'IV', 'I', 'V'], key: 'C', mode: 'major', bpm: 92, groove: 'pop', inst: 'guitar', note: 'La misma del pop empezando en el vi: suena más emotiva.' },
      { id: 'rock-mixo', name: 'Rock clásico', roman: ['I', '♭VII', 'IV', 'I'], key: 'A', mode: 'major', bpm: 120, groove: 'rock', inst: 'electric', note: 'El ♭VII prestado da el sabor rockero (mixolidio).' },
      { id: 'rock-power', name: 'Rock épico', roman: ['i', '♭VI', '♭VII', 'i'], key: 'E', mode: 'minor', bpm: 128, groove: 'rock', inst: 'electric', note: 'Menor, potente y cinematográfica. Suena genial con power chords.' },
      { id: 'ballad-walk', name: 'Bajo descendente', roman: ['I', 'V/VII', 'vi', 'I/V', 'IV', 'I/III', 'ii', 'V'], key: 'D', mode: 'major', bpm: 70, groove: 'ballad', inst: 'piano', note: 'El bajo baja por grados mientras los acordes cambian: elegancia pura.' },
    ],
    tips: ['En el pop, menos es más: deja espacio para la voz.', 'Cambia de ritmo entre verso y coro para crear contraste.', 'Un acorde sus4 antes del V crea expectativa.'],
  },
  {
    id: 'latin', name: 'Latino', short: 'Bachata · Salsa · Reggaetón', kind: 'latin',
    desc: 'La música latina vive del ritmo: la clave, la güira y el tumbao del bajo. Aquí la percusión manda y cada instrumento tiene un papel muy definido.',
    grooves: ['bachata', 'salsa', 'reggaeton', 'cumbia', 'bossa', 'bolero', 'rumba'], scales: ['minor', 'harmonicMinor', 'phrygianDom', 'dorian'],
    progressions: [
      { id: 'lat-bachata', name: 'Bachata', roman: ['i', 'iv', 'V7', 'i'], key: 'A', mode: 'minor', bpm: 128, groove: 'bachata', inst: 'nylon', note: 'Menor con dominante: el drama de la bachata.' },
      { id: 'lat-regg', name: 'Reggaetón', roman: ['i', '♭VI', '♭III', '♭VII'], key: 'A', mode: 'minor', bpm: 92, groove: 'reggaeton', inst: 'synth', note: 'Cuatro acordes en bucle sobre el dembow.' },
      { id: 'lat-salsa', name: 'Salsa (montuno)', roman: ['I', 'IV', 'V7', 'IV'], key: 'C', mode: 'major', bpm: 180, groove: 'salsa', inst: 'piano', note: 'El piano repite un montuno sincopado alineado con la clave.' },
      { id: 'lat-cumbia', name: 'Cumbia', roman: ['I', 'IV', 'V7', 'I'], key: 'D', mode: 'major', bpm: 94, groove: 'cumbia', inst: 'synth', note: 'Tónica, subdominante y dominante: alegría para bailar.' },
      { id: 'lat-bossa', name: 'Bossa nova', roman: ['Imaj7', 'II7', 'ii7', 'V7'], key: 'F', mode: 'major', bpm: 124, groove: 'bossa', inst: 'nylon', note: 'Acordes con séptima y un II7 que sorprende.' },
      { id: 'lat-bolero', name: 'Bolero', roman: ['Imaj7', 'vi7', 'ii7', 'V7'], key: 'G', mode: 'major', bpm: 76, groove: 'bolero', inst: 'nylon', note: 'El «turnaround» romántico por excelencia.' },
      { id: 'lat-andaluza', name: 'Cadencia andaluza', roman: ['i', '♭VII', '♭VI', 'V'], key: 'A', mode: 'minor', bpm: 104, groove: 'rumba', inst: 'nylon', note: 'Bajada flamenca que termina en un V mayor.' },
    ],
    tips: ['Aprende la clave antes que nada: todo se alinea con ella.', 'En la bachata la güira marca el pulso; el bajo sincopa.', 'En el reggaetón el bajo y el bombo deben sonar como uno.'],
  },
  {
    id: 'worship', name: 'Cristiana / adoración', short: 'Alabanza · Adoración · Gospel', kind: 'worship',
    desc: 'La música de adoración busca crear espacio: dinámicas que crecen, colores sus/add9, pads y un grupo que escucha. Tocar juntos importa más que tocar mucho.',
    grooves: ['worship44', 'worship68', 'ballad', 'halftime'], scales: ['major', 'pentaMajor', 'lydian', 'bluesMajor'],
    progressions: [
      { id: 'wor-modern', name: 'Adoración moderna', roman: ['Iadd9', 'V', 'vi7', 'IVmaj7'], key: 'D', mode: 'major', bpm: 72, groove: 'worship44', inst: 'pad', note: 'La progresión del pop con colores: add9, vi7 y IVmaj7.' },
      { id: 'wor-68', name: 'Himno en 6/8', roman: ['I', 'IV', 'I', 'V'], key: 'G', mode: 'major', bpm: 58, groove: 'worship68', inst: 'piano', note: 'Compás de seis por ocho: siente dos pulsos de tres.' },
      { id: 'wor-bridge', name: 'Puente que crece', roman: ['IV', 'I', 'V', 'vi'], key: 'E', mode: 'major', bpm: 74, groove: 'worship44', inst: 'electric', note: 'Empezar en el IV da sensación de elevación; repítela subiendo la intensidad.' },
      { id: 'wor-color', name: 'Sus y color', roman: ['vi7', 'IVmaj7', 'I', 'Vsus4'], key: 'A', mode: 'major', bpm: 70, groove: 'worship44', inst: 'pad', note: 'Acordes abiertos que flotan. El Vsus4 deja la puerta abierta.' },
      { id: 'wor-gospel', name: 'Gospel 2-5-1', roman: ['ii7', 'V7', 'Imaj7', 'vi7'], key: 'B♭', mode: 'major', bpm: 70, groove: 'ballad', inst: 'epiano', note: 'El movimiento más usado en el gospel y el soul.' },
      { id: 'wor-walk', name: 'Paso de bajo', roman: ['I', 'I/III', 'IV', 'V'], key: 'C', mode: 'major', bpm: 76, groove: 'ballad', inst: 'piano', note: 'El bajo sube por grados (Do–Mi–Fa–Sol): ideal para unir secciones.' },
    ],
    tips: ['Versos suaves, coros llenos, puente que crece: la dinámica cuenta la historia.', 'Si hay teclado y guitarra, repartan registros: uno grave, otro agudo.', 'Un pad sostenido une al grupo cuando hay transiciones.'],
  },
  {
    id: 'jazz', name: 'Jazz, blues y funk', short: 'II-V-I · Blues · Funk', kind: 'jazz',
    desc: 'Armonía extendida, swing, el blues de 12 compases y el groove del funk. Aquí se aprende a improvisar y a sentir el tiempo de otra manera.',
    grooves: ['swing', 'shuffle', 'funk', 'halftime'], scales: ['dorian', 'mixolydian', 'blues', 'bebop', 'melodicMinor'],
    progressions: [
      { id: 'jz-251', name: 'II–V–I mayor', roman: ['ii7', 'V7', 'Imaj7', 'Imaj7'], key: 'C', mode: 'major', bpm: 140, groove: 'swing', inst: 'epiano', note: 'La cadencia más importante del jazz.' },
      { id: 'jz-251m', name: 'II–V–i menor', roman: ['iiø7', 'V7', 'im7', 'im7'], key: 'C', mode: 'minor', bpm: 140, groove: 'swing', inst: 'epiano', note: 'Versión menor con el acorde semidisminuido.' },
      { id: 'jz-blues', name: 'Blues de 12 compases', roman: ['I7', 'I7', 'I7', 'I7', 'IV7', 'IV7', 'I7', 'I7', 'V7', 'IV7', 'I7', 'V7'], key: 'A', mode: 'major', bpm: 96, groove: 'shuffle', inst: 'electric', note: 'La forma más importante de la música popular del siglo XX.' },
      { id: 'jz-funk', name: 'Vamp de funk dórico', roman: ['i7', 'IV7'], key: 'E', mode: 'minor', bpm: 98, groove: 'funk', inst: 'electric', note: 'Dos acordes y mucho groove; improvisa con la dórica.' },
      { id: 'jz-neosoul', name: 'Neo-soul', roman: ['IVmaj7', 'iii7', 'ii7', 'Imaj7'], key: 'E♭', mode: 'major', bpm: 82, groove: 'halftime', inst: 'epiano', note: 'Bajada diatónica con séptimas: suave y elegante.' },
      { id: 'jz-rhythm', name: 'Rhythm changes', roman: ['Imaj7', 'vi7', 'ii7', 'V7'], key: 'B♭', mode: 'major', bpm: 160, groove: 'swing', inst: 'piano', note: 'El «turnaround» del jazz clásico.' },
    ],
    tips: ['En el swing, el ride y el contrabajo sostienen el tiempo.', 'En el blues, la pentatónica menor sobre acordes mayores es la clave del sonido.', 'En el funk, lo que no tocas importa tanto como lo que tocas.'],
  },
];
export const styleById = id => STYLES.find(s => s.id === id);
export const allProgressions = () => STYLES.flatMap(s => s.progressions.map(p => ({ ...p, style: s.id })));
