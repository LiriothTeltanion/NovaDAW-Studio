// First-idea guide and the feedback sheet. Neither sends anything anywhere.
import { button, dialog, el, segmented } from './controls.js';
import { download } from './files.js';
import { VERSION } from './news.js';
import { LOCAL_SERVER } from '../runtime.js';

const STEPS = [
  ['Elige un estilo y escúchalo', 'Un clic en una portada y «Escuchar». Cuando uno te mueva, «Empezar»: se abre una canción a medio hacer.', 'Abrir estilos', (app) => app.run.start()],
  ['Dale al espacio', 'Suena entera. En cada pista, el botón M la calla y el S la deja sola. Quita lo que sobre.', null],
  ['Cambia el ritmo o el bajo', 'En «Generar» marca solo la parte que no te guste y pide otra. También puedes tocar los cuadros en «Canales».', 'Ir a Generar', (app) => app.setUi({ dockTab: 'generate', dockOpen: true })],
  ['Hazte con un sonido', 'Elige una pista y pulsa «Inventar un sonido» hasta que uno sea tuyo. Guárdalo con un nombre.', 'Ir a Sonido', (app) => app.setUi({ dockTab: 'sound', dockOpen: true })],
  ['Escribe cuatro versos', 'Una línea por verso. A la izquierda ves las sílabas y las rimas.', 'Ir a Letra', (app) => app.setUi({ dockTab: 'lyrics', dockOpen: true })],
  ['Graba tu voz', 'Con auriculares puestos, abre la entrada y graba. Si no sale a la primera, se guardan todas las tomas.', 'Ir a Grabar', (app) => app.setUi({ dockTab: 'record', dockOpen: true })],
  ['Llévatela', '«Exportar» te da la mezcla, las pistas sueltas para otro programa y el MIDI. Todo se guarda solo mientras trabajas.', null],
];

export function guideDialog(app) {
  const d = dialog('Tu primera idea en diez minutos', el('ol', 'news-list guide-list', ...STEPS.map(([title, text, go, run], i) => el('li', '', el('b', 'guide-n', String(i + 1)), el('div', '', el('strong', '', title), el('p', '', text)),
    go && button(go, () => { d.close(); run(app); }, { className: 'btn small' })))), { className: 'wide' });
  d.node.querySelector('.dialog-body').append(el('p', 'row-wrap guide-more', button('Manual y glosario', () => { d.close(); app.run.manual(); }, { icon: 'lyrics', key: 'guide-manual' }), el('small', 'muted', 'Cada botón, paso a paso y con dibujos. También con F2.')));
  if (LOCAL_SERVER) {
    // Only explicit navigation leaves the local app. Never pass the song or local URL.
    const link = (name, href) => Object.assign(el('a', 'btn small', name), {
      href, target: '_blank', rel: 'noopener noreferrer',
    });
    d.node.querySelector('.dialog-body').append(el('footer', 'row-wrap',
      link('Estudio web', 'https://liriothteltanion.github.io/NovaDAW-Studio/'),
      link('Manual en línea', 'https://github.com/LiriothTeltanion/NovaDAW-Studio/blob/main/docs/GUIA.md'),
      el('small', 'muted', 'La web abre otra biblioteca. Para pasar una canción, guárdala primero con Ctrl + S.')));
  }
}

const QUESTIONS = [
  ['first', '¿Conseguiste hacer algo que quisieras seguir? Cuenta qué.'],
  ['lost', '¿Dónde te perdiste o qué buscaste y no encontraste?'],
  ['sound', '¿Qué sonidos o ritmos te gustaron y cuáles no usarías?'],
  ['missing', '¿Qué te falta para terminar una canción aquí?'],
];
const GRADES = [['Sonido', 'sonido'], ['Facilidad', 'facilidad'], ['Aspecto', 'aspecto']];
const answers = { grades: {}, text: {}, name: '' };

function sheet(app) {
  const audio = app.audio?.ctx;
  return [
    `Opinión sobre Nova DAW ${VERSION}`, `De: ${answers.name || 'sin nombre'}`, new Date().toLocaleString('es'), '',
    ...GRADES.map(([name, id]) => `${name}: ${answers.grades[id] ? `${answers.grades[id]} de 5` : 'sin nota'}`), '',
    ...QUESTIONS.flatMap(([id, q]) => [q, answers.text[id]?.trim() || '(en blanco)', '']),
    `Equipo: ${navigator.userAgent}`, `Pantalla: ${innerWidth} × ${innerHeight}${audio ? `, audio a ${audio.sampleRate} Hz` : ''}`,
  ].join('\r\n');
}

export function feedbackDialog(app) {
  const note = el('p', 'hint', 'No se envía solo: guarda el archivo o copia el texto y mándaselo a quien te pasó la app.');
  note.setAttribute('role', 'status');
  const field = ([id, label]) => {
    const area = el('textarea', 'text');
    Object.assign(area, { rows: 2, maxLength: 1500, value: answers.text[id] ?? '', dir: 'auto' });
    area.addEventListener('input', () => { answers.text[id] = area.value; });
    return el('label', 'control', el('span', 'row', label), area);
  };
  const name = el('input', 'text');
  Object.assign(name, { value: answers.name, maxLength: 60, autocomplete: 'off' });
  name.addEventListener('input', () => { answers.name = name.value; });
  const grades = () => el('div', 'feedback-grades', ...GRADES.map(([label, id]) => el('div', '', el('span', '', label), segmented([1, 2, 3, 4, 5].map((n) => [n, String(n)]), answers.grades[id], (v) => { answers.grades[id] = v; const next = grades(); box.replaceWith(next); box = next; }, `${label}, de 1 a 5`))));
  let box = grades();
  dialog('Tu opinión', el('div', 'feedback', box, ...QUESTIONS.map(field), el('label', 'control', el('span', 'row', 'Tu nombre, si quieres'), name),
    el('div', 'row-wrap',
      button('Guardar en un archivo', () => { download(`\ufeff${sheet(app)}`, `opinion-nova-daw-${VERSION}.txt`, 'text/plain'); note.textContent = 'Guardado en tus descargas. Ya puedes enviarlo.'; }, { className: 'btn accent', icon: 'save' }),
      button('Copiar el texto', () => navigator.clipboard.writeText(sheet(app)).then(() => { note.textContent = 'Copiado. Pégalo en un mensaje.'; }, () => { note.textContent = 'El navegador no dejó copiar. Usa «Guardar en un archivo».'; }), { icon: 'copy' })), note));
}
