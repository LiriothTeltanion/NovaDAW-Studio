// What changed, told to the person who uses the app. Newest first. CHANGELOG.md keeps the technical version.
import { asset } from '../assets.js';
import { button, dialog, el } from './controls.js';
import { icon } from './icons.js';

export const VERSION = '0.9.2';

const NEWS = [
  { version: '0.9.2', date: '31 de diciembre de 2026', title: 'La letra va con la canción', scene: 'black', items: [
    ['lyrics', 'Lee mientras suena', 'Al abrir una canción terminada, abajo aparece su letra en grande y cambia con cada parte.', 'novaSongs'],
    ['voice', 'Cada estrofa, su letra', 'Si dos partes se llaman «Verso», la segunda usa la segunda página. Vale también para el Motor, la grabación y el MIDI.', 'motor'],
    ['check', 'El siguiente paso entiende tus grabaciones', 'La batería y los instrumentos en audio ya cuentan, y el paso del contraste te ofrece «Que crezca el estribillo».', 'grow'],
  ] },
  { version: '0.9.1', date: '31 de diciembre de 2026', title: 'Más paquetes, un solo clic', scene: 'black', items: [
    ['folder', 'Abre canciones hechas en otros programas', 'Un paquete .novadaw puede llevar su audio en WAV de 16, 24 o 32 bits. Antes solo valía el que guardaba la app.', 'songs'],
    ['play', 'Pulsa la carátula y se abre', 'En «Mis canciones» toda la fila abre la canción, no solo el botón.', 'songs'],
  ] },
  { version: '0.9.0', date: '31 de diciembre de 2026', title: 'Estribillos que crecen', scene: 'black', items: [
    ['spark', 'Que crezca el estribillo', 'Está en el menú Pista. La música se aparta un poco en las estrofas y vuelve entera al llegar el coro. La voz no baja, y tus curvas dibujadas a mano se respetan.', 'grow'],
    ['star', 'El motor busca más y te enseña lo mejor', 'Pide seis o doce intentos y quédate con las tomas que mejor salen. Ahora también mide si el estribillo crece, el brillo y la anchura, no solo si la toma salió entera.', 'motor'],
    ['clock', 'Tiempos de espera de verdad', 'El motor calcula lo que tardará contando el trabajo entero, no solo la parte en que canta.', 'motor'],
  ] },
  { version: '0.8.0', date: '31 de diciembre de 2026', title: 'Voces, baterías y tu melodía', scene: 'black', items: [
    ['play', 'Canciones de Nova', 'Doce canciones enteras, con voz y pistas separadas, dentro del menú Archivo. También en la web. Escucha un trozo, ábrela y cámbiale lo que quieras.', 'novaSongs'],
    ['mic', 'Canta y se escribe', 'Pulsa «Cantar» en el piano roll: cantas encima de tu base y las notas quedan en su sitio. Una red neuronal pequeña escucha dentro de tu navegador; nada sale de tu equipo.', 'sing'],
    ['snare', 'Un baterista para cada género', 'Treinta y siete, del black metal al reguetón. Elige uno y toca tu canción entera: flojo en el verso, fuerte en el coro y con redoble antes de cada cambio.', 'drums'],
    ['kick', 'Cincuenta baterías y cien ritmos', 'Dos kits de metal nuevos, grabados con hasta dieciséis micrófonos. Black metal, death, post-metal, shoegaze, pop, dembow… cada uno en su estante.', 'drums'],
    ['keys', '73 sonidos nuevos y estilos que suenan a lo que son', 'Guitarras de death y de shoegaze, sintes de alt-pop, coros, 808 y teclados. Los estilos de «Empezar» estrenan batería y sonidos, y hay once nuevos.', 'start'],
    ['gear', 'Cinco plugins para otros programas', 'Los instrumentos de Nova en VST3 para FL Studio, Cubase, Ableton, Reaper y los demás. Gratis, en la página del proyecto.'],
    ['bolt', 'Más ligera', 'Al cambiar de canción se suelta el audio de la anterior. Cinco canciones seguidas ocupaban 1,7 GB y subiendo; ahora medio giga.'],
    ['image', 'Todo a la vista en un portátil', 'La barra de arriba y las pestañas caben enteras desde 1280 píxeles.'],
  ] },
  { version: '0.7.3', date: '30 de diciembre de 2026', title: 'El menú vuelve a abrirse', scene: 'epica', items: [
    ['folder', 'Archivo, otra vez en su sitio', 'El menú «Archivo» no se abría desde la 0.7.0, y en la web tampoco «Sonidos». Ya se abren todos, con todas sus opciones.', 'start'],
  ] },
  { version: '0.7.2', date: '30 de diciembre de 2026', title: 'Tus canciones, dentro', scene: 'epica', items: [
    ['folder', 'En este equipo', 'La app encuentra las canciones guardadas en su carpeta «data/canciones» y las abre con su voz, sus pistas, su letra y su carátula. En cualquier navegador de este PC.', 'songs'],
    ['save', 'Lo tuyo manda', 'Si cambias una de ellas, la próxima vez se abre como la dejaste. El archivo original no se toca.'],
  ] },
  { version: '0.7.1', date: '29 de diciembre de 2026', title: 'Repaso completo', scene: 'epica', items: [
    ['bolt', 'El motor no se queda esperando a nadie', 'Si un trabajo murió con un reinicio del PC y dejó reservada la tarjeta gráfica, la app lo reconoce, te lo dice y te deja liberarla.', 'dock9'],
    ['share', 'Exportar en el móvil', 'El botón ya no tapa los formatos: baja debajo de ellos.', 'export'],
    ['pencil', 'Ideas que contestan', 'Si pulsas «Crear la canción» sin escribir nada, te dice qué falta.', 'ideas'],
    ['note', 'Mensajes al día', 'El aviso de abajo se retira solo. Antes, uno viejo parecía la respuesta a lo último que pulsaste.'],
    ['star', 'Mejor con lector de pantalla', 'Cada deslizador dice su nombre, también en Opciones, Pulso y el Atlas.', 'settings'],
  ] },
  { version: '0.7.0', date: '28 de diciembre de 2026', title: 'Entra todo, sale todo', scene: 'epica', items: [
    ['wave', 'Casi cualquier audio, en los dos sentidos', 'Abre WAV, AIFF, FLAC, Apple Lossless, MP3, M4A, OGG, Opus, CAF y hasta el sonido de un vídeo. Exporta también en MP3 y AIFF, con la calidad que elijas.', 'export'],
    ['folder', 'Proyectos de más programas', 'Ableton Live, REAPER, Bitwig y Studio One se suman a FL Studio y Cubase. Y partituras de MuseScore, Sibelius o Guitar Pro. Suelta el archivo en cualquier parte.', 'importProject'],
    ['share', 'Sigue donde quieras', 'Un proyecto para REAPER, una partitura con acordes y letra, o un MIDI por pista. La afinación de cada pista viaja dentro.', 'export'],
    ['mic', 'Mandas más en tu tarareo', 'Mira tu nota mientras cantas, usa la cuenta para clavar el tempo y enséñale tus sonidos: tu «pum» será tu bombo. Luego elige cómo lo toca cada instrumento, también los sintes.', 'humSong'],
    ['keyboard', 'Tu teclado, sea cual sea', 'La app lee su nombre al conectarlo. Reparte sus mandos girándolos uno a uno, y recuerda cada instrumento por separado.', 'dock8'],
    ['heart', 'Hecha a ti', 'Di qué tocas, qué géneros te gustan y en qué idioma escribes. La app ordena sus propuestas a partir de ahí, y no sale de tu equipo.', 'settings'],
    ['spark', 'Convertir audio', 'Pasa archivos sueltos de un formato a otro, varios a la vez.', 'convert'],
    ['lyrics', 'Letras en hebreo con lectura final', 'El modelo relee cada verso como un corrector y debajo pone en español lo que dice. Sigue en pruebas.', 'motor'],
    ['keys', 'Tus VST también se afinan', 'La afinación que eliges para una pista llega ahora a sus plugins.', 'vst'],
  ] },
  { version: '0.6.1', date: '28 de diciembre de 2026', title: 'Tus VST en directo y letras que se entienden', scene: 'epica', items: [
    ['play', 'Tus VST suenan en las escenas', 'La app prepara sus celdas al abrir la mesa y entran a compás. Si una aún no está lista, espera a su siguiente vuelta.', 'dock10'],
    ['wave', 'Lo que oyes es lo que exportas', 'El coro y el eco de cinta empezaban en un punto distinto cada vez que dabas a tocar. Ahora siguen la canción. Y la reverberación ya no cambia de una exportación a otra después de un silencio.', null],
    ['mic', '¿Se entiende la letra?', 'El motor escucha cada toma cantada, dice cuántas palabras se entienden y pone delante la más clara. Si un verso se pierde, te prepara ese tramo para cantarlo otra vez.', 'motor'],
    ['lyrics', 'Hebreo sin palabras inventadas', 'La app comprueba que cada palabra exista y vuelve a pedir el verso si no. Escribir y cantar en hebreo sigue en pruebas: lee la letra y pide varias tomas.', 'motor'],
    ['gear', 'Cantar gasta menos memoria', 'El motor planea primero todas las tomas y luego las canta, con un solo modelo cargado cada vez.', 'motor'],
  ] },
  { version: '0.6.0', date: '28 de diciembre de 2026', title: 'Toda la música cabe aquí', scene: 'epica', items: [
    ['image', 'Tu canción con carátula', 'Dibujada a partir de su título, su letra, su ritmo y su tono. Cambia o bloquea cada capa, ponla en movimiento y expórtala para las tiendas.', 'cover'],
    ['route', 'Atlas de la música', '275 instrumentos, 100 estilos y 109 ritmos del mundo sobre un mapa vivo. Escúchalos y llévalos a tu canción. Si un ritmo no está contrastado, te lo dice.', 'atlas'],
    ['spark', 'Componer desde una emoción', 'Di qué quieres sentir y la app te escribe tres canciones enteras y editables, y te cuenta en qué se distingue cada una.', 'atlasCompose'],
    ['lyrics', 'Motor Nova: de la idea a la canción cantada', 'Escribe la letra contigo, verso a verso, y la canta en varias tomas que comparas al mismo volumen. Luego la separa en pistas y la pone en tu arreglo. Todo en tu PC; necesita una gráfica NVIDIA. El hebreo, escrito y cantado, aún está en pruebas.', 'motor'],
    ['keys', 'Doce sintes renovados', 'Cada uno con su propio material y 12 sonidos nuevos, 144 en total. Une mandos con cables, mezcla dos sonidos o inventa otro.', 'instrument'],
    ['mic', 'Afina y encaja tu voz', 'Nota a nota, sin tocar la grabación original. También crea una segunda voz de la misma toma. Está en el menú de cada grabación.', 'tuner'],
    ['play', 'Escenas en directo', 'Lanza partes de tu canción al compás y grábalas en el arreglo.', 'dock10'],
    ['curve', 'Movimiento', 'Cualquier mando se mueve solo, a ritmo, también en las notas largas que ya suenan.', 'movement'],
    ['wave', 'Sonoridad y formatos', 'Mira cómo sonará en cada plataforma y exporta en WAV, FLAC o un archivo ligero para mandar por mensaje, con tu carátula dentro.', 'loudness'],
    ['share', 'Trae pistas de otra canción', 'De las tuyas o del archivo que te devuelva otra persona. Las escuchas antes de aceptarlas.', 'merge'],
    ['grid', 'Batería y sala con más vida', 'Golpes con capas propias, sala comprimida y cuatro baterías nuevas. En la sala, las notas se ligan y las secciones crecen.', 'drums'],
    ['gear', 'Dos arreglos que se oyen', 'Al alargar una grabación, los golpes ya no suenan dobles. Y Neón y Pliegue ya no salen a veces en mono al exportar.', null],
  ] },
  { version: '0.5.2', date: '28 de diciembre de 2026', title: 'Todo se mueve', scene: 'epica', items: [
    ['curve', 'Mueve cualquier mando con la música', 'Los 44 mandos grandes de los sintes se dibujan y se graban como curvas. La app te dice cuáles cambian dentro de la nota.', 'dock6'],
    ['spark', 'Congelar pista', 'En el menú «···» de cada pista. Suena igual, deja de gastar procesador y se descongela sin perder nada.', null],
    ['gear', 'Horizonte más ligero', 'Gasta un 20 % menos de media. Si el sonido se corta, la app te propone qué pista congelar.', null],
    ['keyboard', 'Las ventanas de tus VST se ven siempre', 'En algunos arranques quedaban abiertas pero invisibles.', 'vst'],
  ] },
  { version: '0.5.1', date: '28 de diciembre de 2026', title: 'Tus VST, nota a nota', scene: 'epica', items: [
    ['pencil', 'Tus VST siguen cada nota', 'Entrada deslizada, caída, vibrato, brillo y paneo llegan ahora a cualquier plugin. Se dibujan en el piano roll.', 'dock2'],
    ['keyboard', 'Tocar con los efectos puestos', 'Las teclas suenan a través de los efectos VST de la pista, y ves cuánto retraso añaden.', 'vst'],
    ['gear', 'Todos los mandos de cualquier plugin', 'Una ventana propia con sus nombres y valores reales, y un buscador.', 'vst'],
    ['save', 'Más seguro', 'Recargar la página mientras un VST calcula ya no cierra el servidor. El respaldo guarda también el sonido de tus plugins.', null],
  ] },
  { version: '0.5.0', date: '28 de diciembre de 2026', title: 'Entra la orquesta', scene: 'epica', items: [
    ['play', 'Una canción para abrir por dentro', '«Donde termina la noche»: piano, tormenta de guitarras y orquesta, y un amanecer. Las chinchetas te cuentan cada parte.', 'demo'],
    ['keys', 'Cada instrumento con su ventana', 'Trece sintes ilustrados con mandos de verdad y el sonido dibujado en directo. Arrastra sobre la imagen para cambiarlo.', 'instrument'],
    ['grid', 'Batería completa', 'Toca cada pieza sobre la foto, mueve los micrófonos y elige entre 17 estilos y 40 ritmos. Con palmadas y chasquidos grabados.', 'drums'],
    ['wave', 'Una sala con 42 instrumentos grabados', 'Cuerdas, maderas, metales, pianos, guitarras, bajos y mundo. Coloca a cada músico en su escenario y elige cómo toca.', 'explorer'],
    ['gear', 'Operador y Horizonte', 'Un sinte FM de seis operadores que se conectan con cables de luz, y otro que mezcla cuatro sonidos en órbita.', 'dock4'],
    ['keyboard', 'Tus VST dentro de la app', 'En tu PC con Windows: una galería con la ventana real de cada plugin. Tócalos, añádelos a una pista y expórtalos.', 'vst'],
    ['mic', 'Del tarareo a la canción', 'Canta una melodía y te propone acordes, bajo, batería y arreglo con instrumentos grabados. Todo en tu equipo.', 'humSong'],
    ['folder', 'Sube tus samples', 'Arrástralos a una pista, a los pads o a la canción, y recórtalos sin salir de aquí.', 'samples'],
    ['gear', 'Opciones de verdad', 'Once páginas: colores y fondo propios, letra, paneles, animación, audio, teclas y más. Están arriba, en «Opciones», o con la tecla coma.', 'settings'],
    ['route', 'Manual ilustrado con glosario', 'Cada función explicada con su imagen y un botón que te lleva a ella.', 'manual'],
    ['pencil', 'Carácter nota a nota', 'Elige notas en el piano roll y dales entrada, caída, vibrato, brillo, sitio y su propia forma de tocar.', 'dock2'],
    ['spark', 'Orquesta alrededor de tu canción', 'Lee tus acordes y escribe cuerdas, trompas, arpa y timbales. Y «Tocada de verdad» cambia los sintes por músicos grabados.', 'dock9'],
    ['folder', 'Abre proyectos de FL Studio y Cubase', 'Notas, patrones, arreglo, nombres, colores y mezcla, con un informe claro de lo que entra, lo que cambia y lo que falta.', 'importProject'],
    ['save', 'Trae tus propias librerías', 'Carpetas SFZ o grabaciones con la nota en el nombre. Se quedan en tu equipo.', 'ownLibrary'],
    ['search', 'Dónde está todo', 'Un mapa con cada opción de la app. Eliges una y te lleva hasta ella.', 'palette'],
  ] },
  { version: '0.4.0', date: '27 de diciembre de 2026', title: 'Prueba sin miedo a perder nada', items: [
    ['copy', 'Compara dos versiones', 'Guarda una versión, cambia lo que quieras y mira en palabras qué es distinto. Escucha las dos y cambia de una a otra sin perder el sitio.', 'versions'],
    ['note', 'Acordes desde tu melodía', 'Tres formas de acompañar tus notas: cerca de casa, en camino o con color. Óyelas con tu melodía antes de elegir.', null],
    ['mic', 'Rescata lo que acabas de cantar', 'Con el micrófono abierto se recuerda el último minuto. Si salió bien y no grababas, recupéralo en su compás.', 'dock7'],
    ['route', 'Sigue en Cubase, Studio One o Bitwig', 'Un solo archivo con el tempo, las secciones, cada pista en su sitio y sus notas.', 'export'],
  ] },
  { version: '0.3.1', date: '27 de diciembre de 2026', title: 'Exportar vuelve a abrirse', items: [
    ['share', 'Mezcla, pistas, MIDI y letra', 'La ventana de exportar no se abría. Ya puedes sacar tu canción otra vez.', 'export'],
  ] },
  { version: '0.3.0', date: '27 de diciembre de 2026', title: 'De la idea a la canción', scene: 'synthwave', items: [
    ['spark', 'Más de cien formas de empezar', 'Dieciséis canciones a medio hacer y 87 estilos que se generan al momento, cada uno con su ritmo, sus sonidos y su fondo. Escúchalos antes de elegir.', 'start'],
    ['pencil', 'Una baraja de ideas', 'Cuarenta y ocho historias con gancho y truco de producción. Con un modelo local configurado puedes inventar otras sin conexión.', 'ideas'],
    ['gear', 'Siete sintetizadores propios', 'Neón, Grave, Prisma, Pliegue, Madera, Niebla y Válvula, con mandos grandes. «Inventar un sonido» crea uno nuevo cada vez y puedes guardarlo.', 'dock4'],
    ['keyboard', 'Tu teclado manda', 'Los pads tocan la batería, los faders mezclan y los mandos mueven el sonido elegido. Si un control no te convence, enséñale otro.', 'dock8'],
    ['route', 'Una línea de tiempo de verdad', 'Clips que se mueven, cortan y repiten, secciones, notas en la regla y audio con varias tomas.', null],
    ['keys', 'Piano roll y MIDI', 'Trae un archivo MIDI, ajusta el ritmo de tus notas y convierte acordes en arpegios o rasgueos.', 'dock2'],
    ['faders', 'Mezcla por grupos', 'Agrupa pistas, dibuja la ecualización y compara con una referencia que queda en el navegador.', 'dock3'],
    ['mic', 'Una toma por vuelta', 'Repite un tramo, elige las mejores partes de cada toma y ajusta el audio al tempo.', 'dock7'],
    ['lyrics', 'Cuaderno de letras', 'Español, inglés y hebreo, con sílabas, rimas y la voz guía cantando lo que escribes.', 'dock5'],
    ['save', 'Copias y versiones', 'Guardado continuo, versiones para volver atrás, recuperación si se va la luz y «recuperar lo que acabo de tocar».', 'versions'],
    ['share', 'Listo para FL Studio y Cubase', 'Pistas separadas, MIDI con marcadores, mezcla de referencia y letra en un solo paquete.', 'export'],
  ] },
  { version: '0.2.0', date: '4 de diciembre de 2026', title: 'La voz que canta', items: [
    ['mic', 'Voz sintética con tu letra', 'Una nota por sílaba, con vibrato y respiración.', null],
    ['curve', 'Automatización y grabación', 'Curvas por patrón y tomas desde tu interfaz de audio.', null],
  ] },
  { version: '0.1.0', date: '4 de diciembre de 2026', title: 'El primer latido', items: [['grid', 'Pasos, piano roll y mezcla', 'La base de todo.', null]] },
];

export function newsDialog(app) {
  const d = dialog('Novedades', el('div', 'news', ...NEWS.map((n, i) => {
    const head = el('header', 'news-head', el('div', '', el('h3', '', n.title), el('p', 'muted', `Versión ${n.version}, ${n.date}`)));
    if (n.scene) head.style.setProperty('--img', `url("${asset(`art/fondos/${n.scene}.webp`)}")`);
    const list = el('ul', 'news-list', ...n.items.map(([name, title, text, go]) => el('li', '', icon(name, 22), el('div', '', el('strong', '', title), el('p', '', text)),
      go && button('Probar', () => { d.close(); app.run[go](); }, { className: 'btn small', label: `Probar: ${title}` }))));
    return el('section', i ? 'news-old' : 'news-new', head, list);
  })), { className: 'wide' });
  app.ui.seenVersion = VERSION;
  app.saveUi();
}
