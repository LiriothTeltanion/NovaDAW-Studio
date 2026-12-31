// «Dónde está todo»: one window to find any option, go to it and see it light up. It also runs every command.
import { ACTIONS, comboText, keyFor } from '../actions.js';
import { trackLook } from '../tracks.js';
import { button, dialog, el } from './controls.js';
import { icon } from './icons.js';
import { mixEditor } from './mix-editor.js';
import { melodyDialog } from './harmonize.js';
import { THEMES } from './theme.js';

const tab = (id) => (app) => app.setUi({ dockTab: id, dockOpen: true });
/** Select a track that has what we are looking for (the current one when it already does). */
function pick(app, test) {
  const p = app.project;
  const now = p.tracks.find((t) => t.id === app.sel.track);
  const t = now && test(now) ? now : p.tracks.find(test);
  if (t && t !== now) app.selectTrack(t.id);
  return t;
}
const synth = (t) => t.type === 'synth' && t.kind !== 'voice';
const drum = (t) => t.type === 'drum';
const onSynth = (id) => (app) => { pick(app, synth); tab(id)(app); };
const onDrum = (id) => (app) => { pick(app, drum); tab(id)(app); };

/** [group, icon, [[name, where it lives, other words for it, how to get there, what lights up]]] */
export const PLACES = [
  ['Empezar y guardar', 'folder', [
    ['Estilos y plantillas', 'Carpeta › Empezar', 'genero reggaeton trap metal pop rock plantilla canciones abrir nueva', (a) => a.run.start()],
    ['Ideas para una canción', 'Carpeta › Ideas', 'inspiracion ia tema titulo', (a) => a.run.ideas()],
    ['Abrir un proyecto de otro programa', 'Carpeta › Abrir proyecto', 'flp cpr als rpp dawproject musicxml partitura fl studio cubase ableton live reaper bitwig studio one importar', (a) => (a.run.importProject ?? a.run.open)()],
    ['Traer pistas de otra canción', 'Archivo › Traer pistas', 'colaborar importar unir mezclar canciones amigo compartir novadaw', (a) => a.run.merge()],
    ['Traer un archivo MIDI', 'Carpeta › Traer MIDI', 'importar midi mid', (a) => a.run.importMidi()],
    ['Guardar en un archivo', 'Carpeta › Guardar', 'novadaw copia', (a) => a.run.save()],
    ['Versiones y comparar', 'Carpeta › Versiones', 'historial recuperar anterior', (a) => a.run.versions()],
    ['Carátula de la canción', 'Archivo › Carátula de la canción', 'portada cover imagen foto artwork disco single spotify historia vertical video animada', (a) => a.run.cover()],
    ['Convertir audio de un formato a otro', 'Archivo › Convertir audio', 'mp3 wav flac aiff m4a ogg caf convertidor pasar formato', (a) => a.run.convert()],
    ['Exportar mezcla, pistas, MIDI o a Cubase', 'Arriba a la derecha', 'wav mp3 aiff flac m4a stems dawproject reaper partitura terminar renderizar', null, 'export'],
  ]],
  ['Instrumentos y sonidos', 'keys', [
    ['Orquesta, pianos, guitarras y bajos grabados', 'Sonido › Sonoteca', 'violin chelo trompeta flauta saxo arpa kontakt orquesta realista muestras', onSynth('sound'), (r) => r.querySelector('.rack button')],
    ['Baterías grabadas y sus micrófonos', 'Sonido, con una pista de batería', 'ezdrummer superior drummer kit caja bombo sala', onDrum('sound'), (r) => r.querySelector('.recorded')],
    ['Sintetizadores', 'Sonido › columna de la izquierda', 'fm neon grave prisma pliegue onda wavetable omnisphere', onSynth('sound'), (r) => r.querySelector('.rack')],
    ['Inventar un sonido', 'Sonido', 'azar generar nuevo aleatorio', onSynth('sound'), 'snd-invent'],
    ['Usar un sonido tuyo', 'Sonido', 'sample muestra cargar wav', onSynth('sound'), (r) => r.querySelector('.sound-bar .file-pick, .sound-bar label:last-child, .sound-bar > :last-child')],
    ['Forma de tocar: pizzicato, sordina, apagada…', 'Sonido, bajo el nombre', 'articulacion tremolo staccato legato', onSynth('sound'), (r) => r.querySelector('.arts') ?? r.querySelector('.rack button')],
    ['Guitarra: amplificador, tonos y ruido de púa', 'Sonido › Amplificador', 'distorsion rock metal guitar rig ampli', onSynth('sound'), (r) => r.querySelector('.sound-main [aria-label="Amplificador"]')],
    ['Color e icono de una pista', 'A la izquierda, pulsa su dibujo', 'arte imagen aspecto', (a) => a.setUi({ inspector: true }), 'face'],
  ]],
  ['Escribir la música', 'pencil', [
    ['Dibujar notas', 'Piano roll', 'melodia piano teclas', onSynth('roll'), 'roll-snap'],
    ['Carácter de cada nota', 'Piano roll, elige notas con Mayús + arrastrar', 'vibrato bend deslizar slide glide brillo expresion editar una nota', (a) => { a.setUi({ noteStrip: true }); onSynth('roll')(a); }, 'roll-strip'],
    ['Fuerza, entrada, caída, vibrato, brillo y lugar dibujados', 'Piano roll › carril de abajo', 'velocity velocidad carril', onSynth('roll'), 'roll-lane'],
    ['Cuantizar, humanizar, arpegiar y rasguear', 'Piano roll › Retocar', 'quantize strum arpegio ritmo ajustar', onSynth('roll'), 'roll-tools'],
    ['Pintar acordes enteros', 'Piano roll › Al pintar', 'acorde triada septima', onSynth('roll'), 'roll-chord'],
    ['Ritmos por pasos', 'Canales', 'secuenciador beat bateria step', onDrum('channels'), (r) => r.querySelector('.steps, .step')],
    ['Azar, tiempo, tono y lugar de cada golpe', 'Canales › flecha de la pista', 'probabilidad detalle swing repeticion', onDrum('channels'), (r) => r.querySelector('.steps, .step')],
    ['Acordes de la canción', 'Franja «Acordes» del arreglo', 'progresion armonia', (a) => a.setUi({ chordLane: true }), 'chord-add'],
    ['Armonizar una melodía', 'Franja «Acordes» › estrella', 'segunda voz acompañar', (a) => melodyDialog(a)],
    ['Afinar una voz nota a nota', 'Pista › Afinar y encajar la voz', 'autotune melodia corregir desafinado pitch correccion vocal', (app) => app.run.tuner()],
    ['Encajar una grabación al compás', 'Pista › Afinar y encajar la voz', 'warp cuantizar audio marcas ritmo flex tiempo', (app) => app.run.tuner()],
    ['Crear una segunda voz', 'Pista › Afinar y encajar la voz', 'armonia coros tercera quinta octava harmony', (app) => app.run.tuner()],
    ['Swing y retraso de una pista', 'Pista › Pulso de cada pista', 'groove pocket shuffle track delay humanizar adelantar atrasar', (app) => app.run.pocket()],
    ['Tempo, pulso y swing', 'Arriba, «BPM»', 'velocidad bpm tap', null, 'tempo'],
    ['Tonalidad y escala', 'Arriba, junto al tempo', 'clave modo menor mayor', null, 'key'],
    ['Letra, sílabas y rimas', 'Letra', 'escribir verso coro cantar', tab('lyrics'), 'tab:lyrics'],
  ]],
  ['Que te ayude a componer', 'spark', [
    ['Una canción entera desde una emoción', 'Generar › Componer desde una emoción', 'compositor propuestas sorprendeme estilo pais epoca inspiracion', (app) => app.run.atlasCompose()],
    ['Estilos, instrumentos, escalas y ritmos del mundo', 'Generar › Atlas de la música', 'atlas mapa historia maqam raga clave kora sitar microtono', (app) => app.run.atlas()],
    ['Una idea cuando te atascas', 'Generar › Cartas de creatividad', 'bloqueo inspiracion baraja cartas', (app) => app.run.atlasCards()],
    ['Ritmo, bajo, acordes y melodía nuevos', 'Generar', 'beat ia inteligencia crear automatico', tab('generate'), 'gen-go'],
    ['Orquesta alrededor de tu canción', 'Generar › Orquesta', 'cuerdas violines sinfonica epica cine arreglo orquestar', tab('generate'), 'orq-go'],
    ['Pasar la canción a instrumentos grabados', 'Generar › Tocada de verdad', 'real banda bateria acustica humanizar', tab('generate'), 'band-go'],
    ['Letra con IA local', 'Generar › Letra', 'escribir letra ollama', tab('generate'), 'gen-write'],
    ['Música con IA local', 'Generar › Audio', 'suno ace cancion audio', tab('generate'), (r) => r.querySelector('[data-key="gen-audio"]') ?? r.querySelector('.gen-card:last-child')],
    ['Separar una canción en pistas', 'Generar › Audio', 'stems voz quitar separar', tab('generate'), (r) => r.querySelector('[data-key="gen-split"]') ?? r.querySelector('.gen-card:last-child')],
  ]],
  ['Grabar', 'mic', [
    ['Grabar tu voz o tu guitarra', 'Grabar', 'microfono cantar toma focusrite', tab('record'), (r) => r.querySelector('[data-key="mic-open"], [data-key="rec-go"]')],
    ['Varias tomas y quedarte con lo mejor', 'Grabar › en vueltas', 'comping loop vueltas tomas', tab('record'), 'rec-loop'],
    ['Recuperar lo que acabas de tocar', 'Piano roll', 'score log capturar', onSynth('roll'), 'roll-recall'],
    ['Tu teclado o instrumento MIDI', 'Teclado', 'midi controlador faders pads mandos asignar arturia keylab novation launchkey akai mpk korg roland yamaha nektar m-audio', tab('midi'), 'tab:midi'],
    ['Traer un audio', 'Grabar', 'importar wav mp3 cancion referencia', tab('record'), 'rec-import'],
  ]],
  ['Mezclar', 'faders', [
    ['Volúmenes y lugar de cada pista', 'Mezclador', 'faders pan mixer', tab('mixer'), (r) => r.querySelector('.strip')],
    ['Ecualizador y compresor de una pista', 'Mezclador › EQ', 'eq dinamica compresor puerta', (a) => mixEditor(a, a.sel.track)],
    ['Reverb, eco, chorus y distorsión', 'Sonido › Efectos', 'fx delay reverberacion phaser', onSynth('sound'), (r) => r.querySelector('.sound-main [data-key="fx:type"]')],
    ['Hueco para el bombo', 'Mezclador › EQ y dinámica', 'sidechain ducking bombeo', (a) => { pick(a, synth); mixEditor(a, a.sel.track); }, 'duck-source'],
    ['Grupos de pistas', 'Mezclador › Grupos', 'bus grupo', tab('mixer'), 'mix-groups'],
    ['Que crezca el estribillo', 'Pista › Que crezca el estribillo', 'dinamica secciones estrofa coro drop automatizacion lift chorus bigger plano', (a) => a.run.grow()],
    ['Máster, limitador y volumen final', 'Mezclador, a la derecha', 'loudness lufs master', tab('mixer'), 'eq-master'],
    ['Comparar con una canción de referencia', 'Mezclador, a la derecha', 'referencia igualar tono', tab('mixer'), (r) => r.querySelector('[data-key="listen-compare"], [data-key="reference-file"]')],
    ['Movimientos a lo largo de la canción', 'Automatización', 'curva automatizar filtro subir', tab('auto'), 'auto-target'],
  ]],
  ['Ordenar la canción', 'route', [
    ['Mover, cortar y repetir partes', 'Arreglo, arriba', 'clips playlist timeline', null, 'zoom-fit'],
    ['Secciones: verso, coro, puente', 'Arreglo › fila de arriba', 'estructura parte añadir', null, 'add-section'],
    ['Añadir una pista', 'Arreglo › Añadir pista', 'canal instrumento nuevo', null, 'add-track'],
    ['Patrones', 'Encima del panel de abajo', 'pattern a b c', onSynth('roll'), 'pat-new'],
    ['Cantar una melodía en el piano roll', 'Notas › Cantar', 'mic micrófono voz silbar tararear audio midi melodia escribir', (a) => a.run.sing()],
    ['Pasar un tarareo a notas', 'Clip de audio › clic derecho', 'audio midi voz silbido melodia convertir cantar', (a) => a.run.hum()],
    ['Convertir una pista en audio', 'Pista › tres puntos', 'congelar freeze bounce cpu', null, (r) => r.querySelector('[data-key^="more:"]')],
    ['Estirar un audio y ajustarlo al pulso', 'Clip de audio › doble clic', 'warp tempo stretch', null, (r) => r.querySelector('.clip.audio, [data-key^="more:"]')],
  ]],
  ['La app a tu gusto', 'gear', [
    ['Tu perfil: nombre artístico, qué tocas y tu música', 'Opciones › Tu perfil', 'usuario personal nombre artista generos favoritos idioma', (a) => a.run.settings('you')],
    ['Calidad de los instrumentos grabados', 'Opciones › Audio y calidad', 'estudio sin perdida ligera memoria', (a) => a.run.settings('audio')],
    ['Subir samples', 'Explorador › Samples', 'subir sample muestra audio wav mp3 carpeta loop bucle golpe', (a) => a.run.samples()],
    ['Temas, colores y fondos', 'Opciones › Aspecto', 'aspecto imagen cristal oscuro claro tamaño', (a) => a.run.settings()],
    ['Batería completa: piezas y micrófonos', 'Sonidos › Batería completa', 'bateria drums kit caja bombo micros microfonos ritmos', (a) => a.run.drums()],
    ['Un baterista para toda la canción', 'Batería completa › Canción', 'song creator ezdrummer superior drummer black metal post metal shoegaze generos ritmos automatico', (a) => a.run.drums()],
    ['Canciones de Nova, cantadas y con sus pistas', 'Archivo', 'demo ejemplos por defecto voz stems abrir escuchar', (a) => a.run.novaSongs()],
    ['Canción de demostración', 'Archivo o Ayuda', 'demo ejemplo donde termina la noche orquesta guitarras escuchar', (a) => a.run.demo()],
    ['Atajos de teclado', 'Opciones › Teclado', 'teclas shortcuts', (a) => a.run.help()],
    ['Guía de diez minutos', 'Carpeta › Guía', 'ayuda empezar tutorial', (a) => a.run.guide()],
    ['Novedades', 'Carpeta › Novedades', 'version cambios changelog', (a) => a.run.news()],
  ]],
];

/** Scroll to a control and make it glow for a moment. */
function light(target, tries = 0) {
  setTimeout(() => {
    const found = typeof target === 'function' ? target(document) : document.querySelector(`[data-key="${target}"]`);
    if (!found) { if (tries < 8) light(target, tries + 1); return; }
    const node = found.closest('.control, label') ?? found;
    node.scrollIntoView({ block: 'center', inline: 'center', behavior: 'instant' });
    node.classList.add('found');
    if (typeof found.focus === 'function') found.focus({ preventScroll: true });
    setTimeout(() => node.classList.remove('found'), 2600);
    // Some panels draw themselves again when an answer arrives, and the lit control goes with the old drawing.
    if (tries < 8) setTimeout(() => { if (!node.isConnected) light(target, 8); }, 700);
  }, tries && tries < 8 ? 120 : 60);
}
export function goTo(app, [, , , go, target]) {
  go?.(app);
  if (target) light(target);
}

const fold = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

export function paletteDialog(app) {
  const p = app.project;
  const places = PLACES.flatMap(([group, art, list]) => list.map((x) => ({ name: x[0], group, hint: x[1], words: x[2], icon: art, place: true, run: () => goTo(app, x) })));
  const all = [
    ...places,
    ...ACTIONS.map((a) => ({ name: a.name, group: a.group, hint: comboText(keyFor(app.ui, a.id)), icon: 'right', run: () => app.run[a.id]() })),
    ...p.tracks.map((t) => ({ name: `Ir a la pista ${t.name}`, group: 'Pistas', art: trackLook(t).icon, run: () => app.selectTrack(t.id) })),
    ...p.sections.map((s) => ({ name: `Ir a ${s.label}, compás ${s.start / 16 + 1}`, group: 'Secciones', icon: 'route', run: () => { app.setPlayheadStart(s.start); app.sel.section = s.id; app.refresh(); } })),
    ...THEMES.map(([id, name]) => ({ name: `Tema: ${name}`, group: 'Aspecto', icon: 'sun', run: () => app.setUi({ theme: id }) })),
  ];
  const input = document.createElement('input');
  Object.assign(input, { type: 'text', className: 'text palette-input', placeholder: 'Escribe lo que buscas: violín, vibrato, exportar, sidechain…', autocomplete: 'off', spellcheck: false });
  input.setAttribute('role', 'combobox');
  input.setAttribute('aria-label', 'Buscar una opción');
  input.setAttribute('aria-expanded', 'true');
  input.setAttribute('aria-controls', 'palette-list');
  const list = el('div', 'palette-list');
  list.id = 'palette-list';
  list.setAttribute('role', 'listbox');
  let hits = [];
  let at = 0;
  const go = (x) => { d.close(); x.run(); };
  const option = (x, i, extra) => {
    const b = button(x.name, () => go(x), { className: 'menu-item', icon: extra ? null : x.icon, art: x.art });
    b.id = `pal-${i}`;
    b.tabIndex = -1;
    b.setAttribute('role', 'option');
    b.setAttribute('aria-selected', String(i === at));
    b.append(el(x.place ? 'small' : 'kbd', '', x.hint || x.group));
    return b;
  };
  const draw = () => {
    const words = fold(input.value).split(/\s+/).filter(Boolean);
    const browsing = !words.length;
    list.classList.toggle('map', browsing);
    if (browsing) {
      hits = places;
      let i = 0;
      list.replaceChildren(el('div', 'map-columns', ...PLACES.map(([group, art, items]) => {
        const box = el('section', 'map-group', el('h3', '', icon(art, 17), group), ...items.map(() => { const n = i++; return option(places[n], n, true); }));
        box.setAttribute('role', 'group');
        box.setAttribute('aria-label', group);
        return box;
      })));
    } else {
      const score = (x) => (fold(x.name).startsWith(words[0]) ? 0 : fold(x.name).includes(words[0]) ? 1 : 2);
      hits = all.filter((x) => words.every((w) => fold(`${x.name} ${x.group} ${x.words ?? ''} ${x.place ? x.hint : ''}`).includes(w))).sort((a, b) => score(a) - score(b)).slice(0, 60);
      at = Math.min(at, Math.max(0, hits.length - 1));
      list.replaceChildren(...hits.map((x, i) => option(x, i)), hits.length ? '' : el('p', 'hint', 'Nada con ese nombre. Prueba con otra palabra, por ejemplo «grabar», «violín» o «tema».'));
    }
    input.setAttribute('aria-activedescendant', hits.length ? `pal-${at}` : '');
    if (at) list.querySelector(`#pal-${at}`)?.scrollIntoView({ block: 'nearest' });
  };
  input.addEventListener('input', () => { at = 0; draw(); });
  input.addEventListener('keydown', (e) => {
    const step = { ArrowDown: 1, ArrowUp: -1 }[e.key];
    if (step && hits.length) { e.preventDefault(); at = (at + step + hits.length) % hits.length; draw(); }
    if (e.key === 'Enter' && hits[at]) { e.preventDefault(); go(hits[at]); }
  });
  const d = dialog('Dónde está todo', [input, list], { className: 'palette' });
  draw();
  input.focus();
}
