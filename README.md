# Tónica

App web instalable (PWA) para músicos. Su diseño principal se inspira en Apple Music y el reproductor, en Moises.

| Módulo | Qué hace |
|---|---|
| **Inicio** | Asistente, práctica del día, herramientas rápidas, «Continuar», apartados propios y progresiones por estilo. |
| **Aprender** | Guitarra, bajo, teclado, batería y canto en 3 niveles (≈70 lecciones), con ejercicios interactivos: diagramas tocables, escalas en el diapasón, rasgueos, grooves editables, líneas de bajo, rudimentos, pads con medidor de precisión, afinación vocal, rango vocal, respiración guiada, teoría (círculo de quintas, armonía) y entrenamiento auditivo. Estilos: pop/rock/balada, latino, cristiana/adoración, jazz/blues/funk. |
| **Afinar** | **Afinador**: guitarra acústica, eléctrica y clásica; bajo de 4, 5 y 6 cuerdas; ukelele soprano, concierto, tenor y barítono; cromático; afinaciones alternativas; La de referencia. **RTA**: analizador por bandas (1/1, 1/3, 1/6 de octava), con zonas graves, medios graves, medios, medios agudos y agudos, recomendaciones de ecualización, detección de picos y acoples, y ruido rosa. |
| **Canciones** | Sube un audio y se detectan tono, BPM y acordes por pulso. También puedes pegar un enlace (YouTube, Spotify, SoundCloud, Apple Music) para traer la letra sincronizada. Reproductor estilo Moises: separación de pistas, mezcla, velocidad, cambio de tono, bucle A-B, metrónomo inteligente, cuenta inicial, letra sincronizada y traducida, cifrado de acordes sobre la letra, diagramas, cejilla sugerida, melodía (notas) y descargas (original, pistas, mezcla WAV, cifrado, LRC). |
| **Estudio** | Proyectos por secciones que se reordenan arrastrando, con paleta de acordes de la tonalidad (grados romanos o Nashville), melodía por pasos, transposición, tempo, 18 ritmos, sonidos, mezcla y exportación a texto, ChordPro y MIDI. Incluye el buscador e identificador de acordes y un metrónomo con entrenador de tempo y compases en silencio. |
| **Asistente** | Entiende pedidos en español y te lleva a esa parte de la app («afinar bajo de 5 cuerdas», «metrónomo a 90 en 6/8», «progresión de bachata en Re menor», «modo oscuro»). Funciona sin internet y se puede desactivar; entonces queda como buscador. |
| **Ajustes** | Diseños Apple Music, Estudio (Moises), Minimal y Escenario; modo claro, oscuro o automático; color de acento; notación Do-Re-Mi o C-D-E; zurdo; servidor; traducción; copia de seguridad. |

## Publicar

Es un sitio estático sin compilación: GitHub Pages sirve la raíz del repositorio. En el iPhone, ábrelo en Safari › Compartir › **Agregar a pantalla de inicio**.

El micrófono (afinador, RTA, canto) funciona en cualquier página https.

## Servidor opcional (separación con IA y traducción)

La carpeta `server/` contiene un servidor FastAPI con **Demucs** (separación en 4 o 6 pistas) y **Argos Translate** (traducción), listo para Hugging Face Spaces (Docker, gratis). Los pasos están en [`server/README.md`](server/README.md) y dentro de la app, en Ajustes › Servidor › Guía.

Sin servidor:
- la separación usa un **modo aproximado** con filtros (centro/voz, graves, brillo, lados);
- la traducción usa **MyMemory**, un servicio gratuito con límite diario.

## Estructura

```
index.html, manifest.webmanifest, sw.js, icons/
css/app.css                 sistema de diseño y temas
js/app.js                   navegación por pestañas (pilas estilo iOS), barra flotante, mini reproductor
js/theory.js, instruments.js, audio.js, dsp.js, arranger.js, player.js, services.js
js/views/                   inicio, aprender, afinar, canciones, estudio, asistente, ajustes
js/content/                 lecciones y estilos
js/workers/analyze.js       BPM, pulsos, tonalidad, acordes y melodía
js/worklets/pitch-shift.js  cambio de tono en tiempo real
server/                     servidor de separación y traducción
```

Los datos se guardan solo en el dispositivo (localStorage + IndexedDB). Ajustes › Datos permite exportar e importar una copia.
