// Catálogo de aprendizaje: instrumentos, niveles y lecciones.
// En los textos, {c:Em} muestra un acorde y {n:E} una nota según la notación elegida (Do-Re-Mi o C-D-E).

export const LEVELS = [
  { id: 'basic', name: 'Principiante' },
  { id: 'mid', name: 'Intermedio' },
  { id: 'adv', name: 'Avanzado' },
];

export const INSTRUMENTS = {
  guitar: {
    id: 'guitar', name: 'Guitarra', kind: 'guitar', tagline: 'Acústica, eléctrica y clásica',
    desc: 'De tus primeros acordes a improvisar con escalas. Rasgueos, arpegios y ritmos de pop, latino, adoración y jazz.',
    tools: [
      { id: 'acordes', name: 'Acordes', icon: 'chords', desc: 'Diccionario con digitaciones' },
      { id: 'escalas', name: 'Escalas', icon: 'notes', desc: 'En todo el diapasón' },
      { id: 'ritmos', name: 'Rasgueos', icon: 'hand', desc: 'Patrones por estilo' },
      { id: 'ejercicios', name: 'Ejercicios', icon: 'timer', desc: 'Técnica y velocidad' },
    ],
    lessons: {
      basic: [
        { id: 'g1', title: 'Conoce tu guitarra y la postura', mins: 6, blocks: [
          { p: 'La guitarra tiene <b>cuerpo</b>, <b>mástil</b> (o brazo) y <b>clavijero</b>. Las cuerdas se numeran de la más aguda (1ª, la más delgada) a la más grave (6ª, la más gruesa).' },
          { p: 'En afinación estándar, de la 6ª a la 1ª: {n:E} – {n:A} – {n:D} – {n:G} – {n:B} – {n:E}. Una frase para recordarlo: «<b>Mi Abuela Debe Gozar Bailando Elegante</b>» (en cifrado americano).' },
          { steps: ['Siéntate con la espalda recta y la guitarra apoyada en la pierna derecha (diestros).', 'El brazo derecho rodea el cuerpo; el codo descansa en el borde.', 'El pulgar izquierdo va detrás del mástil, a la altura del dedo medio.', 'Los dedos presionan con la punta, justo detrás del traste, no encima.'] },
          { tip: 'Antes de tocar, afina. Una guitarra desafinada hace que todo suene mal aunque toques perfecto.' },
          { link: { label: 'Abrir el afinador', route: 'afinar', params: { inst: 'gtr-ac' }, icon: 'tune' } },
        ] },
        { id: 'g2', title: 'Tus primeros acordes: {c:Em} y {c:Am}', mins: 8, blocks: [
          { p: 'Empezamos con dos acordes menores que usan solo dos o tres dedos. Los puntos indican dónde presionar; la <b>O</b> es cuerda al aire y la <b>×</b> cuerda que no se toca.' },
          { chords: ['Em', 'Am'], inst: 'guitar' },
          { steps: ['Coloca los dedos uno por uno y toca cada cuerda por separado: todas deben sonar limpias.', 'Si una cuerda suena apagada, acerca el dedo al traste o arquea más la mano.', 'Alterna entre los dos acordes cuatro tiempos cada uno.'] },
          { metro: { bpm: 60, label: 'Cambia de acorde cada 4 clics' } },
          { tip: 'Fíjate en que el dedo 2 y 3 forman la misma figura en ambos acordes, solo se mueven de cuerda: aprovecha esos «dedos guía».' },
        ] },
        { id: 'g3', title: '{c:D}, {c:G} y {c:C} mayor', mins: 10, blocks: [
          { p: 'Con estos tres acordes mayores, más los dos menores, ya puedes tocar cientos de canciones en la tonalidad de {n:G}.' },
          { chords: ['G', 'C', 'D'], inst: 'guitar' },
          { p: 'En {c:D} no toques las dos cuerdas graves; en {c:C} evita la 6ª. Rasguea solo las cuerdas que indica el diagrama.' },
          { warn: 'Es normal que duela la punta de los dedos los primeros días. Practica 10-15 minutos diarios en vez de una hora seguida.' },
        ] },
        { id: 'g4', title: 'Rasgueo básico: abajo y arriba', mins: 8, blocks: [
          { p: 'La mano derecha es el motor del ritmo. Muévela como un péndulo constante: <b>abajo</b> en los tiempos y <b>arriba</b> en los contratiempos («y»). Aunque no toques, la mano sigue moviéndose.' },
          { strum: { pattern: 'D.DU.UDU', bpm: 70, chords: ['G', 'D', 'Em', 'C'] } },
          { steps: ['Primero solo con cuerdas apagadas (la mano izquierda apoyada sin presionar).', 'Luego con un solo acorde.', 'Finalmente cambiando de acorde cada compás.'] },
          { tip: 'Cuenta en voz alta: «1 y 2 y 3 y 4 y». Las flechas abajo caen en los números.' },
        ] },
        { id: 'g5', title: 'Cambios de acorde fluidos', mins: 8, blocks: [
          { p: 'El secreto no es la velocidad de los dedos, sino moverlos <b>todos a la vez</b> como un bloque y anticipar el siguiente acorde.' },
          { steps: ['Elige dos acordes y cambia entre ellos durante un minuto, contando los cambios.', 'Anota tu marca y repite cada día: verás cómo sube.', 'Busca «dedos ancla» que se quedan en su sitio entre acordes.'] },
          { link: { label: 'Ejercicio: cambios en un minuto', route: 'aprender/guitar/ejercicios', params: { ex: 'changes' }, icon: 'timer' } },
        ] },
        { id: 'g6', title: 'Tu primera progresión: I–V–vi–IV', mins: 10, blocks: [
          { p: 'Esta progresión aparece en cientos de canciones de pop, rock y adoración. En {n:G} son {c:G} – {c:D} – {c:Em} – {c:C}.' },
          { progression: { roman: ['I', 'V', 'vi', 'IV'], key: 'G', bpm: 80, groove: 'pop', inst: 'guitar' } },
          { p: 'Toca junto a la pista con el rasgueo básico. Cuando te salga, prueba a cantar cualquier melodía encima: verás que encaja.' },
          { tip: 'Esto se llama pensar en <b>grados</b>: si cambias de tonalidad, los grados son los mismos y solo cambian las notas.' },
        ] },
      ],
      mid: [
        { id: 'g7', title: 'La cejilla: {c:F} y {c:Bm}', mins: 12, blocks: [
          { p: 'La cejilla (o barra) usa el dedo índice como una «cejuela móvil». Abre todas las tonalidades.' },
          { chords: ['F', 'Bm'], inst: 'guitar' },
          { steps: ['Usa el lado del índice, un poco girado hacia la cabeza de la guitarra.', 'El pulgar va detrás, en el centro del mástil: haz pinza, no fuerza de brazo.', 'Comprueba cuerda por cuerda y ajusta.'] },
          { tip: 'La forma de {c:F} (forma de Mi) y la de {c:Bm} (forma de La) son móviles: desplázalas por el mástil y obtienes cualquier acorde mayor o menor.' },
        ] },
        { id: 'g8', title: 'Séptimas, sus y add9 (el sonido de la adoración)', mins: 10, blocks: [
          { p: 'Los acordes con color añaden emoción sin complicar la mano. Muchos músicos de adoración y pop acústico los usan constantemente.' },
          { chords: ['Cadd9', 'G', 'Em7', 'Dsus4'], inst: 'guitar' },
          { p: 'Fíjate: en los cuatro acordes los dedos 3 y 4 se quedan quietos en la 2ª y 1ª cuerda. Así suenan conectados.' },
          { chords: ['E7', 'A7', 'D7', 'Asus2', 'Asus4'], inst: 'guitar' },
        ] },
        { id: 'g9', title: 'Pentatónica menor: tu primera escala de solos', mins: 12, blocks: [
          { p: 'Cinco notas, ningún choque. La «caja» 1 de {n:A} menor empieza en el traste 5 de la 6ª cuerda.' },
          { scale: { root: 'A', id: 'pentaMinor', inst: 'guitar', box: 1 } },
          { steps: ['Tócala de grave a agudo y vuelve, una nota por clic.', 'Usa púa alternada: abajo-arriba.', 'Improvisa encima de un {c:Am} repitiendo frases cortas.'] },
          { metro: { bpm: 70, label: 'Una nota por clic; luego dos' } },
        ] },
        { id: 'g10', title: 'Arpegios con los dedos (p-i-m-a)', mins: 10, blocks: [
          { p: 'En lugar de rasguear, puntea: <b>p</b> (pulgar) en el bajo, <b>i</b> (índice) 3ª cuerda, <b>m</b> (medio) 2ª, <b>a</b> (anular) 1ª.' },
          { strum: { pattern: '13241324', bpm: 70, chords: ['C', 'Am', 'F', 'G'], arp: true } },
          { tip: 'El pulgar toca la nota más grave del acorde (la raíz). Los demás dedos se quedan siempre en su cuerda.' },
        ] },
        { id: 'g11', title: 'Ritmos latinos: bachata, bolero y rumba', mins: 12, blocks: [
          { p: 'Cada estilo latino tiene su firma rítmica. Escucha la percusión: la guitarra se encaja con ella.' },
          { strum: { pattern: '1323432313234323', bpm: 120, chords: ['Am', 'Dm', 'E7', 'Am'], arp: true, groove: 'bachata' } },
          { strum: { pattern: 'D.DUD.DU', bpm: 100, chords: ['Am', 'G', 'F', 'E'], groove: 'rumba' } },
          { link: { label: 'Ver el estilo Latino', route: 'aprender/estilo/latin', icon: 'drums' } },
        ] },
        { id: 'g12', title: 'Power chords y palm mute', mins: 8, blocks: [
          { p: 'Un power chord tiene solo raíz y quinta: suena potente con distorsión. La palma derecha apoyada cerca del puente apaga ligeramente las cuerdas (palm mute).' },
          { chords: ['E5', 'A5', 'G5', 'D5'], inst: 'guitar' },
          { strum: { pattern: 'DDDDDDDD', bpm: 120, chords: ['E5', 'G5', 'A5', 'E5'], groove: 'rock' } },
        ] },
      ],
      adv: [
        { id: 'g13', title: 'El sistema CAGED', mins: 14, blocks: [
          { p: 'Cualquier acorde mayor se puede tocar con cinco formas: las de {c:C}, {c:A}, {c:G}, {c:E} y {c:D}. Encadenadas cubren todo el mástil y te ayudan a ubicar las escalas.' },
          { chords: ['C', 'A', 'G', 'E', 'D'], inst: 'guitar' },
          { p: 'Busca las cinco posiciones de {c:C} por el mástil: forma de Do (abierta), forma de La (traste 3), forma de Sol (traste 5), forma de Mi (traste 8) y forma de Re (traste 10).' },
        ] },
        { id: 'g14', title: 'Modos para improvisar: dórico y mixolidio', mins: 14, blocks: [
          { p: '<b>Dórico</b>: menor con 6ª mayor; suena a funk y latin jazz. <b>Mixolidio</b>: mayor con 7ª menor; suena a rock y blues.' },
          { scale: { root: 'D', id: 'dorian', inst: 'guitar' } },
          { scale: { root: 'G', id: 'mixolydian', inst: 'guitar' } },
          { progression: { roman: ['i7', 'IV7'], key: 'D', mode: 'minor', bpm: 96, groove: 'funk', inst: 'electric' } },
        ] },
        { id: 'g15', title: 'Acordes extendidos: maj7, m9 y 13', mins: 12, blocks: [
          { p: 'El jazz, el neo-soul y el gospel viven de las extensiones. Muchas omiten la quinta o la raíz para que quepan en la mano.' },
          { chords: ['Cmaj7', 'Am9', 'Dm7', 'G13', 'Fmaj7'], inst: 'guitar' },
        ] },
        { id: 'g16', title: 'Blues de 12 compases y shuffle', mins: 12, blocks: [
          { p: 'I7 cuatro compases, IV7 dos, I7 dos, V7, IV7, I7 y V7 de vuelta. Toca con la pentatónica menor encima.' },
          { progression: { roman: ['I7', 'I7', 'I7', 'I7', 'IV7', 'IV7', 'I7', 'I7', 'V7', 'IV7', 'I7', 'V7'], key: 'A', bpm: 92, groove: 'shuffle', inst: 'electric' } },
          { scale: { root: 'A', id: 'blues', inst: 'guitar', box: 1 } },
        ] },
        { id: 'g17', title: 'Armonía funcional y números Nashville', mins: 10, blocks: [
          { p: 'Los acordes cumplen funciones: <b>tónica</b> (I, vi, iii) = reposo; <b>subdominante</b> (IV, ii) = movimiento; <b>dominante</b> (V, vii°) = tensión que pide volver.' },
          { p: 'En muchos estudios y grupos de adoración se usan <b>números Nashville</b>: 1, 2m, 3m, 4, 5, 6m. Así cualquiera toca en cualquier tonalidad.' },
          { link: { label: 'Explorar el círculo de quintas', route: 'aprender/teoria/circulo', icon: 'target' } },
        ] },
        { id: 'g18', title: 'Improvisar sobre un II–V–I', mins: 14, blocks: [
          { p: 'Apunta a las notas del acorde (3ª y 7ª) en cada cambio. Entre ellas, conecta con la escala mayor o notas cromáticas.' },
          { progression: { roman: ['ii7', 'V7', 'Imaj7', 'Imaj7'], key: 'C', bpm: 120, groove: 'swing', inst: 'epiano' } },
          { scale: { root: 'C', id: 'major', inst: 'guitar' } },
        ] },
      ],
    },
  },

  bass: {
    id: 'bass', name: 'Bajo', kind: 'bass', tagline: 'Eléctrico de 4, 5 y 6 cuerdas',
    desc: 'El puente entre el ritmo y la armonía. Aprende a sostener la banda con el bombo, tumbaos latinos, walking y slap.',
    tools: [
      { id: 'escalas', name: 'Escalas', icon: 'notes', desc: 'Diapasón de 4, 5 y 6 cuerdas' },
      { id: 'arpegios', name: 'Arpegios', icon: 'chords', desc: 'Notas de cada acorde' },
      { id: 'grooves', name: 'Grooves', icon: 'drums', desc: 'Líneas por estilo con batería' },
      { id: 'diapason', name: 'Diapasón', icon: 'target', desc: 'Encuentra las notas' },
    ],
    lessons: {
      basic: [
        { id: 'b1', title: 'Postura y técnica de dedos', mins: 6, blocks: [
          { p: 'Pulsa con los dedos índice (i) y medio (m) alternando, como si caminaran. Apoya el pulgar en la pastilla o en la cuerda Mi.' },
          { steps: ['Pulsa hacia ti, apoyando el dedo en la cuerda siguiente (apoyando).', 'Alterna siempre i-m, aunque repitas la misma nota.', 'Con la izquierda, un dedo por traste: 1-2-3-4.'] },
          { metro: { bpm: 70, label: 'Notas al aire alternando i-m' } },
          { link: { label: 'Afinar el bajo', route: 'afinar', params: { inst: 'bass4' }, icon: 'tune' } },
        ] },
        { id: 'b2', title: 'Las notas del diapasón', mins: 10, blocks: [
          { p: 'Memoriza primero las cuerdas {n:E} y {n:A}: ahí estarán casi todas tus raíces. Toca una nota y nómbrala en voz alta.' },
          { notes: { inst: 'bass4', strings: [0, 1] } },
          { tip: 'En el traste 12 las notas se repiten una octava arriba. Los puntos del mástil (3, 5, 7, 9, 12) son tus referencias.' },
        ] },
        { id: 'b3', title: 'Raíces con el bombo', mins: 8, blocks: [
          { p: 'Tu primer trabajo: tocar la raíz de cada acorde junto con el bombo del baterista. Bajo + bombo = la base de todo.' },
          { bassline: { groove: 'pop', key: 'C', roman: ['I', 'V', 'vi', 'IV'], bpm: 90 } },
        ] },
        { id: 'b4', title: 'Raíz y quinta', mins: 8, blocks: [
          { p: 'La quinta está dos trastes más arriba en la cuerda siguiente. Alternar raíz y quinta da movimiento sin chocar con nada.' },
          { bassline: { groove: 'cumbia', key: 'D', roman: ['I', 'IV', 'V7', 'I'], bpm: 94 } },
        ] },
        { id: 'b5', title: 'Octavas: disco y funk', mins: 8, blocks: [
          { p: 'La octava está dos cuerdas arriba y dos trastes más allá. Saltar raíz-octava en corcheas es el sonido del disco.' },
          { bassline: { groove: 'disco', key: 'A', mode: 'minor', roman: ['i', 'iv', '♭VII', 'i'], bpm: 116 } },
        ] },
      ],
      mid: [
        { id: 'b6', title: 'Arpegios mayores y menores', mins: 10, blocks: [
          { p: 'Raíz, tercera y quinta: el ADN del acorde. Mayor = 3ª mayor (4 semitonos); menor = 3ª menor (3 semitonos).' },
          { link: { label: 'Practicar arpegios', route: 'aprender/bass/arpegios', icon: 'chords' } },
        ] },
        { id: 'b7', title: 'Escala mayor y pentatónica en el bajo', mins: 10, blocks: [
          { scale: { root: 'C', id: 'major', inst: 'bass4' } },
          { scale: { root: 'A', id: 'pentaMinor', inst: 'bass4' } },
        ] },
        { id: 'b8', title: 'Tumbao de salsa', mins: 12, blocks: [
          { p: 'El tumbao no toca en el 1: toca en el «2 y» y en el 4, y esa nota del 4 ya anticipa el acorde siguiente. Esa anticipación es el swing de la salsa.' },
          { bassline: { groove: 'salsa', key: 'C', roman: ['I', 'IV', 'V7', 'IV'], bpm: 170 } },
          { tip: 'Escucha la clave: el tumbao se encaja con ella. Si te pierdes, cuenta en voz alta «1, 2-y, 4».' },
        ] },
        { id: 'b9', title: 'Bajo de bachata y reggaetón', mins: 10, blocks: [
          { bassline: { groove: 'bachata', key: 'A', mode: 'minor', roman: ['i', 'iv', 'V7', 'i'], bpm: 126 } },
          { bassline: { groove: 'reggaeton', key: 'A', mode: 'minor', roman: ['i', '♭VI', '♭III', '♭VII'], bpm: 92 } },
        ] },
        { id: 'b10', title: 'Adoración: notas largas y pasos de bajo', mins: 10, blocks: [
          { p: 'En la adoración, el bajo sostiene. Notas largas en los versos; en los coros, corcheas con el bombo. Usa pasos (walk-ups) para unir acordes.' },
          { bassline: { groove: 'worship44', key: 'D', roman: ['Iadd9', 'V', 'vi7', 'IVmaj7'], bpm: 72 } },
          { bassline: { groove: 'ballad', key: 'C', roman: ['I', 'I/III', 'IV', 'V'], bpm: 76 } },
        ] },
      ],
      adv: [
        { id: 'b11', title: 'Walking bass en jazz', mins: 14, blocks: [
          { p: 'Una nota por tiempo: raíz en el 1, notas del acorde en el medio y una <b>nota de aproximación</b> cromática en el 4 que lleva a la siguiente raíz.' },
          { bassline: { groove: 'swing', key: 'C', roman: ['ii7', 'V7', 'Imaj7', 'vi7'], bpm: 132 } },
        ] },
        { id: 'b12', title: 'Funk: octavas, notas fantasma y slap', mins: 12, blocks: [
          { p: '<b>Slap</b>: golpea la cuerda con el hueso del pulgar. <b>Pop</b>: tira de una cuerda aguda con el índice. Las notas fantasma (apagadas) dan el «chucu-chucu».' },
          { bassline: { groove: 'funk', key: 'E', mode: 'minor', roman: ['i7', 'IV7'], bpm: 96 } },
        ] },
        { id: 'b13', title: 'Bajo de 5 y 6 cuerdas', mins: 10, blocks: [
          { p: 'La cuerda {n:B} grave te da notas más bajas sin cambiar de posición. La {n:C} aguda del bajo de 6 permite acordes y melodías.' },
          { notes: { inst: 'bass5', strings: [0] } },
          { link: { label: 'Afinar bajo de 5 cuerdas', route: 'afinar', params: { inst: 'bass5' }, icon: 'tune' } },
        ] },
        { id: 'b14', title: 'Líneas de 808 y trap', mins: 8, blocks: [
          { p: 'El 808 es un bajo largo y grave que sigue al bombo. Menos notas, más peso.' },
          { bassline: { groove: 'trap', key: 'F', mode: 'minor', roman: ['i', '♭VI', '♭VII', 'v'], bpm: 140 } },
        ] },
      ],
    },
  },

  keys: {
    id: 'keys', name: 'Teclado', kind: 'keys', tagline: 'Piano, teclado y sintetizador',
    desc: 'Acordes, inversiones, escalas con digitación y patrones de acompañamiento para cada estilo.',
    tools: [
      { id: 'acordes', name: 'Acordes', icon: 'chords', desc: 'Con inversiones' },
      { id: 'escalas', name: 'Escalas', icon: 'notes', desc: 'Con digitación' },
      { id: 'progresiones', name: 'Progresiones', icon: 'studio', desc: 'En cualquier tono' },
      { id: 'ejercicios', name: 'Ejercicios', icon: 'timer', desc: 'Técnica de dedos' },
    ],
    lessons: {
      basic: [
        { id: 'k1', title: 'El teclado: encuentra el {n:C}', mins: 5, blocks: [
          { p: 'Las teclas negras van en grupos de 2 y de 3. La tecla blanca justo a la izquierda del grupo de 2 es siempre {n:C}.' },
          { keys: { highlight: ['C3', 'C4', 'C5'], from: 'C3', to: 'C5', label: true } },
          { p: 'Desde {n:C}, las blancas son: {n:C} {n:D} {n:E} {n:F} {n:G} {n:A} {n:B}. Las negras son los sostenidos/bemoles.' },
        ] },
        { id: 'k2', title: 'Posición de cinco dedos', mins: 6, blocks: [
          { p: 'Numera tus dedos: 1 pulgar, 2 índice, 3 medio, 4 anular, 5 meñique. Coloca la mano derecha sobre {n:C}-{n:D}-{n:E}-{n:F}-{n:G}, un dedo por tecla.' },
          { pitch: { notes: ['C4', 'D4', 'E4', 'F4', 'G4', 'F4', 'E4', 'D4', 'C4'], label: 'Escucha y toca: 1-2-3-4-5-4-3-2-1', listenOnly: true } },
          { tip: 'Dedos curvos, como si sostuvieras una pelota. Muñeca relajada a la altura del teclado.' },
        ] },
        { id: 'k3', title: 'Acordes mayores y menores', mins: 8, blocks: [
          { p: 'Tríada mayor: raíz + 4 semitonos + 3 semitonos. Tríada menor: raíz + 3 + 4. Con los dedos 1-3-5.' },
          { keys: { chords: ['C', 'Am', 'F', 'G'] } },
        ] },
        { id: 'k4', title: 'Escala de {n:C} mayor con digitación', mins: 8, blocks: [
          { p: 'Mano derecha: 1-2-3, pasa el pulgar por debajo, 1-2-3-4-5. Al bajar, el dedo 3 cruza por encima del pulgar.' },
          { scale: { root: 'C', id: 'major', inst: 'keys' } },
          { metro: { bpm: 60, label: 'Una nota por clic' } },
        ] },
        { id: 'k5', title: 'Mano izquierda: raíz y octava', mins: 8, blocks: [
          { p: 'Mientras la derecha toca el acorde, la izquierda toca la raíz (o la raíz y su octava con dedos 5 y 1). Así suena lleno.' },
          { progression: { roman: ['I', 'V', 'vi', 'IV'], key: 'C', bpm: 76, groove: 'ballad', inst: 'piano' } },
        ] },
      ],
      mid: [
        { id: 'k6', title: 'Inversiones y conducción de voces', mins: 10, blocks: [
          { p: 'Una inversión es el mismo acorde con otra nota abajo. Elige la inversión que esté más cerca del acorde anterior: moverás menos la mano y sonará más suave.' },
          { keys: { chords: ['C', 'G/B', 'Am', 'F/A'], inversions: true } },
        ] },
        { id: 'k7', title: 'La progresión del pop en todos los tonos', mins: 10, blocks: [
          { p: 'Recorre el círculo de quintas tocando I–V–vi–IV en cada tonalidad. Es el mejor ejercicio para dominar el teclado.' },
          { link: { label: 'Progresiones en cualquier tono', route: 'aprender/keys/progresiones', icon: 'studio' } },
          { link: { label: 'Círculo de quintas', route: 'aprender/teoria/circulo', icon: 'target' } },
        ] },
        { id: 'k8', title: 'Acompañar adoración y baladas', mins: 12, blocks: [
          { p: 'Mano izquierda en octavas largas, derecha con acordes sus2/add9 en el registro medio. En las secciones suaves, arpegia; en las fuertes, toca en negras.' },
          { progression: { roman: ['Iadd9', 'V', 'vi7', 'IVmaj7'], key: 'D', bpm: 72, groove: 'worship44', inst: 'piano' } },
          { tip: 'Si hay guitarra, deja que ella se encargue del ritmo y tú de los colores y los pads.' },
        ] },
        { id: 'k9', title: 'Montuno de salsa', mins: 12, blocks: [
          { p: 'El montuno es un patrón sincopado, normalmente en octavas, que se repite y se alinea con la clave.' },
          { progression: { roman: ['I', 'IV', 'V7', 'IV'], key: 'C', bpm: 170, groove: 'salsa', inst: 'piano' } },
        ] },
        { id: 'k10', title: 'Tonalidades menores y armaduras', mins: 10, blocks: [
          { p: 'Cada tonalidad mayor tiene una relativa menor que comparte las mismas notas: {n:C} mayor y {n:A} menor; {n:G} mayor y {n:E} menor.' },
          { scale: { root: 'A', id: 'minor', inst: 'keys' } },
          { scale: { root: 'A', id: 'harmonicMinor', inst: 'keys' } },
        ] },
      ],
      adv: [
        { id: 'k11', title: 'Séptimas y voicings sin raíz', mins: 12, blocks: [
          { p: 'En grupo, el bajo ya toca la raíz. Los tecladistas de jazz y gospel la omiten y tocan 3ª, 7ª y extensiones.' },
          { keys: { chords: ['Dm9', 'G13', 'Cmaj9'] } },
        ] },
        { id: 'k12', title: 'II–V–I y voicings de jazz', mins: 12, blocks: [
          { progression: { roman: ['ii7', 'V7', 'Imaj7', 'Imaj7'], key: 'F', bpm: 120, groove: 'swing', inst: 'epiano' } },
          { p: 'Voicings «shell»: raíz + 3ª + 7ª en la izquierda; melodía o extensiones en la derecha.' },
        ] },
        { id: 'k13', title: 'Rearmonización', mins: 12, blocks: [
          { p: '<b>Sustituto tritonal</b>: cambia un V7 por el dominante a un tritono (G7 → D♭7). <b>Dominantes secundarios</b>: antecede cualquier acorde con su propio V7 (A7 → Dm).' },
          { progression: { roman: ['Imaj7', 'VI7', 'ii7', '♭II7'], key: 'C', bpm: 100, groove: 'bossa', inst: 'epiano' } },
        ] },
        { id: 'k14', title: 'Blues y funk en el teclado', mins: 10, blocks: [
          { progression: { roman: ['I7', 'IV7', 'I7', 'V7'], key: 'F', bpm: 96, groove: 'shuffle', inst: 'epiano' } },
          { scale: { root: 'F', id: 'blues', inst: 'keys' } },
        ] },
      ],
    },
  },

  drums: {
    id: 'drums', name: 'Batería', kind: 'drums', tagline: 'Ritmos, rudimentos y estilos',
    desc: 'Lee ritmos, domina los rudimentos y toca grooves de rock, balada, adoración, latino, funk y jazz.',
    tools: [
      { id: 'grooves', name: 'Grooves', icon: 'drums', desc: 'Editor y reproductor' },
      { id: 'rudimentos', name: 'Rudimentos', icon: 'hand', desc: 'Golpes con metrónomo' },
      { id: 'pads', name: 'Pads', icon: 'grid', desc: 'Toca y mide tu tiempo' },
      { id: 'metronomo', name: 'Metrónomo', icon: 'metronome', desc: 'Con entrenador de tempo' },
    ],
    lessons: {
      basic: [
        { id: 'd1', title: 'El kit y cómo sostener las baquetas', mins: 6, blocks: [
          { p: 'Partes: <b>bombo</b> (pie derecho), <b>caja</b>, <b>hi-hat</b> (pie izquierdo y baquetas), <b>toms</b>, <b>ride</b> y <b>crash</b>.' },
          { steps: ['Toma la baqueta a un tercio del extremo, entre pulgar e índice (punto de apoyo).', 'Los demás dedos la rodean sin apretar.', 'Deja que la baqueta rebote: la fuerza viene de la muñeca, no del brazo.'] },
          { link: { label: 'Probar los pads', route: 'aprender/drums/pads', icon: 'grid' } },
        ] },
        { id: 'd2', title: 'Leer ritmos: negras, corcheas y semicorcheas', mins: 8, blocks: [
          { p: '<b>Negras</b>: un golpe por tiempo (1, 2, 3, 4). <b>Corcheas</b>: dos por tiempo (1 y 2 y). <b>Semicorcheas</b>: cuatro por tiempo (1 e y a).' },
          { metro: { bpm: 70, label: 'Cuenta en voz alta: «1 y 2 y 3 y 4 y»', sub: 2 } },
        ] },
        { id: 'd3', title: 'Tu primer ritmo de rock', mins: 8, blocks: [
          { p: 'Hi-hat en corcheas, caja en 2 y 4, bombo en 1 y 3. Empieza lento y sube el tempo poco a poco.' },
          { groove: 'rock' },
        ] },
        { id: 'd4', title: 'Golpes simples y dobles', mins: 8, blocks: [
          { sticking: { pattern: 'RLRLRLRL', bpm: 70, name: 'Golpe simple' } },
          { sticking: { pattern: 'RRLLRRLL', bpm: 70, name: 'Golpe doble' } },
          { tip: 'Practica con metrónomo y sube 5 BPM cuando lo toques limpio tres veces seguidas.' },
        ] },
        { id: 'd5', title: 'Tu primer redoble (fill)', mins: 8, blocks: [
          { p: 'Un fill es una frase que anuncia el cambio de sección. El más sencillo: semicorcheas en la caja durante el último tiempo, y crash + bombo en el 1 siguiente.' },
          { sticking: { pattern: 'RLRLRLRLRLRLRLRL', bpm: 70, name: 'Fill en semicorcheas (caja → toms)' } },
        ] },
      ],
      mid: [
        { id: 'd6', title: 'Paradiddle', mins: 8, blocks: [
          { sticking: { pattern: 'RLRRLRLL', bpm: 70, name: 'Paradiddle simple', accents: [0, 4] } },
          { p: 'Llévalo al kit: mano derecha en el hi-hat, izquierda en la caja. Suena a groove de funk.' },
        ] },
        { id: 'd7', title: 'Balada y pop: control del volumen', mins: 8, blocks: [
          { groove: 'ballad' },
          { groove: 'pop' },
          { tip: 'En la balada usa aro (rim click) en lugar de caja abierta en los versos.' },
        ] },
        { id: 'd8', title: 'Adoración: 4/4, 6/8 y crecimientos', mins: 10, blocks: [
          { groove: 'worship44' },
          { groove: 'worship68' },
          { p: 'Construye: verso con hi-hat cerrado, pre-coro con toms en negras, coro con ride o crash abierto y bombo en negras.' },
        ] },
        { id: 'd9', title: 'Bachata, cumbia y salsa', mins: 12, blocks: [
          { groove: 'bachata' }, { groove: 'cumbia' }, { groove: 'salsa' },
          { tip: 'En los ritmos latinos, la percusión menor (güira, cencerro, congas) es tan importante como el kit.' },
        ] },
        { id: 'd10', title: 'Reggaetón y trap', mins: 8, blocks: [{ groove: 'reggaeton' }, { groove: 'trap' }] },
      ],
      adv: [
        { id: 'd11', title: 'Shuffle y blues', mins: 10, blocks: [{ p: 'El shuffle divide cada tiempo en tres y toca la primera y la tercera: «larga-corta».' }, { groove: 'shuffle' }] },
        { id: 'd12', title: 'Funk: notas fantasma y semicorcheas', mins: 12, blocks: [{ p: 'Las notas fantasma son golpes muy suaves en la caja entre los acentos. Dan el «colchón» rítmico del funk.' }, { groove: 'funk' }] },
        { id: 'd13', title: 'Jazz swing con el ride', mins: 12, blocks: [{ p: '«Ding, ding-ga-ding»: el patrón del ride en tresillos, hi-hat con el pie en 2 y 4 y bombo muy suave («feathering»).' }, { groove: 'swing' }] },
        { id: 'd14', title: 'Independencia y fills avanzados', mins: 12, blocks: [
          { sticking: { pattern: 'RLLRLRRL', bpm: 80, name: 'Paradiddle invertido', accents: [0, 4] } },
          { sticking: { pattern: 'RLRLRRLL', bpm: 80, name: 'Paradiddle-diddle (6 notas) ×2' } },
        ] },
      ],
    },
  },

  voice: {
    id: 'voice', name: 'Canto', kind: 'voice', tagline: 'Técnica vocal, afinación y estilo',
    desc: 'Respiración, rango, afinación con tu micrófono, calentamientos y armonías para cantar en grupo.',
    tools: [
      { id: 'rango', name: 'Rango vocal', icon: 'voice', desc: 'Descubre tu tesitura' },
      { id: 'afinacion', name: 'Afinación', icon: 'target', desc: 'Canta la nota' },
      { id: 'calentamiento', name: 'Calentamiento', icon: 'flame', desc: 'Escalas guiadas' },
      { id: 'respiracion', name: 'Respiración', icon: 'timer', desc: 'Ejercicio guiado' },
    ],
    lessons: {
      basic: [
        { id: 'v1', title: 'Respiración diafragmática', mins: 6, blocks: [
          { p: 'Al inhalar, el abdomen se expande (no los hombros). Al cantar, controla la salida del aire como si sostuvieras una vela sin apagarla.' },
          { breath: { inhale: 4, hold: 4, exhale: 8, rounds: 4 } },
        ] },
        { id: 'v2', title: 'Postura y relajación', mins: 5, blocks: [
          { steps: ['Pies al ancho de los hombros, rodillas sin bloquear.', 'Hombros abajo y relajados; cuello libre.', 'Mandíbula suelta: bosteza y suspira para relajarla.', 'Mira al frente; la barbilla ni arriba ni abajo.'] },
        ] },
        { id: 'v3', title: 'Descubre tu rango vocal', mins: 6, blocks: [
          { p: 'Canta la nota más grave que puedas sostener cómodamente y luego la más aguda. Tónica las detecta con el micrófono.' },
          { link: { label: 'Medir mi rango', route: 'aprender/voice/rango', icon: 'voice' } },
          { p: 'Rangos aproximados: bajo {n:E}2–{n:E}4, barítono {n:A}2–{n:A}4, tenor {n:C}3–{n:C}5, contralto {n:F}3–{n:F}5, mezzo {n:A}3–{n:A}5, soprano {n:C}4–{n:C}6.' },
        ] },
        { id: 'v4', title: 'Calentamiento: trinos de labios y sirenas', mins: 6, blocks: [
          { p: 'El <b>trino de labios</b> (vibrar los labios como un motor) reduce la tensión y equilibra el aire. Las <b>sirenas</b> recorren tu rango suavemente de grave a agudo.' },
          { link: { label: 'Calentamiento guiado', route: 'aprender/voice/calentamiento', icon: 'flame' } },
        ] },
        { id: 'v5', title: 'Afinación: canta la nota', mins: 8, blocks: [
          { p: 'Escucha la nota y cántala. El medidor te dice si estás arriba o abajo. Mantén la nota estable 2 segundos.' },
          { pitch: { notes: ['C4', 'E4', 'G4', 'E4', 'C4'], label: 'Canta cada nota' } },
        ] },
      ],
      mid: [
        { id: 'v6', title: 'Escalas de cinco notas', mins: 8, blocks: [{ pitch: { notes: ['C4', 'D4', 'E4', 'F4', 'G4', 'F4', 'E4', 'D4', 'C4'], label: 'Do-Re-Mi-Fa-Sol y vuelta' } }] },
        { id: 'v7', title: 'Registros: pecho, mezcla y cabeza', mins: 10, blocks: [
          { p: '<b>Pecho</b>: voz hablada, resonancia en el pecho. <b>Cabeza</b>: ligera y aguda. <b>Mezcla</b>: el puente entre ambos, sin «quiebre». Las sirenas suaves te ayudan a unirlos.' },
          { tip: 'No empujes para subir: reduce volumen y piensa en «hacia adelante» en vez de «hacia arriba».' },
        ] },
        { id: 'v8', title: 'Dicción y vocales', mins: 8, blocks: [{ p: 'Las vocales llevan el sonido; las consonantes, el mensaje. Alarga las vocales y articula las consonantes cortas y claras.' }, { steps: ['Canta «mi-me-ma-mo-mu» en una nota.', 'Repite subiendo medio tono cada vez.', 'Mantén la misma posición de boca abierta y relajada.'] }] },
        { id: 'v9', title: 'Intervalos para cantar', mins: 10, blocks: [{ p: 'Reconocer intervalos te permite cantar cualquier melodía y hacer armonías.' }, { link: { label: 'Entrenar intervalos', route: 'aprender/oido/intervalos', icon: 'ear' } }] },
        { id: 'v10', title: 'Armonías y coros', mins: 10, blocks: [
          { p: 'La armonía más común está una <b>tercera arriba</b> de la melodía, siguiendo las notas de la escala. En grupos de adoración y pop, una 3ª arriba y otra 3ª abajo forman el acorde.' },
          { pitch: { notes: ['E4', 'F4', 'G4', 'A4', 'G4'], label: 'Canta una 3ª arriba de Do-Re-Mi-Fa-Mi' } },
        ] },
      ],
      adv: [
        { id: 'v11', title: 'Agilidad y melismas', mins: 10, blocks: [{ p: 'Los melismas (riffs y runs) suelen usar la pentatónica. Practícalos lentos y articulados antes de acelerarlos.' }, { pitch: { notes: ['A4', 'G4', 'E4', 'D4', 'C4'], label: 'Run pentatónico descendente' } }] },
        { id: 'v12', title: 'Dinámica y control (messa di voce)', mins: 8, blocks: [{ p: 'Sostén una nota creciendo de pianissimo a forte y regresando, sin cambiar la afinación.' }, { breath: { inhale: 4, hold: 0, exhale: 12, rounds: 3 } }] },
        { id: 'v13', title: 'Interpretación y estilo', mins: 10, blocks: [{ p: '<b>Pop</b>: aire y cercanía. <b>Balada</b>: legato y vibrato al final de las frases. <b>Latino</b>: articulación rítmica. <b>Adoración</b>: sinceridad y espacio. <b>Soul</b>: melismas y blue notes.' }] },
        { id: 'v14', title: 'Cuidado de la voz', mins: 5, blocks: [{ steps: ['Hidrátate durante el día, no solo antes de cantar.', 'Evita gritar y carraspear.', 'Calienta siempre y enfría después (sirenas descendentes).', 'Duerme bien: la voz es un músculo.', 'Si duele, para. La ronquera de más de dos semanas requiere un especialista.'] }] },
      ],
    },
  },
};
export const INSTRUMENT_ORDER = ['guitar', 'bass', 'keys', 'drums', 'voice'];
export function allLessons() {
  const out = [];
  for (const id of INSTRUMENT_ORDER) for (const lv of LEVELS) for (const l of INSTRUMENTS[id].lessons[lv.id]) out.push({ ...l, inst: id, level: lv.id });
  return out;
}
export function findLesson(id) { return allLessons().find(l => l.id === id); }
export function lessonIds(inst) { const I = INSTRUMENTS[inst]; return LEVELS.flatMap(l => I.lessons[l.id].map(x => x.id)); }

export const THEORY = [
  { id: 'notas', title: 'Notas e intervalos', icon: 'notes', desc: 'Las 12 notas, tonos, semitonos e intervalos.' },
  { id: 'escalas', title: 'Escalas y tonalidades', icon: 'list', desc: 'Cómo se construyen la mayor y la menor.' },
  { id: 'circulo', title: 'Círculo de quintas', icon: 'target', desc: 'Interactivo: armaduras y relativos.' },
  { id: 'armonia', title: 'Armonía y grados', icon: 'chords', desc: 'Acordes de cada tonalidad y sus funciones.' },
  { id: 'ritmo', title: 'Ritmo y compases', icon: 'metronome', desc: 'Figuras, compases simples y compuestos.' },
];
export const EAR = [
  { id: 'intervalos', title: 'Intervalos', icon: 'ear', desc: 'Reconoce la distancia entre dos notas.' },
  { id: 'acordes', title: 'Calidad de acordes', icon: 'chords', desc: 'Mayor, menor, aumentado, disminuido, séptimas.' },
  { id: 'grados', title: 'Grados en la tonalidad', icon: 'target', desc: '¿Qué grado de la escala suena?' },
];
