// What changed, told to the person who uses the app. Newest first. CHANGELOG.md keeps the technical version.
import { asset } from '../assets.js';
import { button, dialog, el } from './controls.js';
import { icon } from './icons.js';

export const VERSION = '0.5.0';

const NEWS = [
  { version: '0.5.0', date: '27 de diciembre de 2026', title: 'Entra la orquesta', scene: 'epica', items: [
    ['wave', 'Cuarenta y siete instrumentos grabados', 'Cuerdas, maderas, metales, pianos, guitarras, bajos, láminas e instrumentos del mundo. Cada uno con sus formas de tocar: arco largo, corto, pizzicato, trémolo.', 'dock4'],
    ['grid', 'Baterías con micrófonos de verdad', 'Cuatro baterías y una mesa de percusión latina. Elige cada pieza y mezcla el micro cercano, el aéreo y la sala.', 'dock4'],
    ['gear', 'Operador y Horizonte', 'Un sinte FM de seis operadores con su esquema dibujado, y otro que mezcla cuatro sonidos que giran entre sí.', 'dock4'],
    ['pencil', 'Carácter nota a nota', 'Elige notas en el piano roll y dales entrada, caída, vibrato, brillo, sitio y su propia forma de tocar.', 'dock2'],
    ['spark', 'Orquesta alrededor de tu canción', 'Lee tus acordes y escribe cuerdas, trompas, arpa y timbales. Y «Tocada de verdad» cambia los sintes por músicos grabados.', 'dock9'],
    ['mic', 'Tararea y conviértelo en notas', 'Graba una melodía con la voz y pásala a flauta, violín, guitarra o lo que quieras.', 'hum'],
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
    ['keyboard', 'Tu Arturia manda', 'Los pads tocan la batería, los faders mezclan y los mandos mueven el sonido elegido. Si un control no te convence, enséñale otro.', 'dock8'],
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
