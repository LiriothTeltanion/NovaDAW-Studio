// «Opciones»: one window with every preference of the studio, by pages and with a search box.
import { FORMATS, MP3_CHOICES } from '../audio/formats.js';
import { engines } from '../ai.js';
import { CATALOG, libraryEntries, setLibraryMemory, studioSounds, useStudioSounds } from '../library/bank.js';
import { FAMILIES, STYLES } from '../styles.js';
import { button, checkbox, dialog, el, fmt, segmented, select, slider } from './controls.js';
import { download, filePicker, megabytes } from './files.js';
import { icon } from './icons.js';
import { VERSION } from './news.js';
import { ANY_KEYBOARD } from '../keyboards.js';
import { LANGS, PLAYS, readProfile } from '../you.js';
import { putExtra } from '../samples.js';
import { layoutOf, portable, readPortable, WORKSPACES } from '../workspaces.js';
import { ACCENTS, DENSITIES, FONTS, hasOwnPicture, OWN_COLORS, setOwnPicture, THEMES } from './theme.js';

export const OPTION_PAGES = [
  ['you', 'Tu perfil', 'mic'], ['look', 'Aspecto y colores', 'star'], ['layout', 'Paneles y espacios', 'grid'], ['motion', 'Animaciones', 'spark'], ['audio', 'Audio y calidad', 'wave'], ['record', 'Grabación', 'mic'], ['edit', 'Edición y piano roll', 'pencil'],
  ['keys', ANY_KEYBOARD, 'keyboard'], ['library', 'Sonidos, samples y VST', 'folder'], ['export', 'Exportar', 'share'], ['ai', 'IA en tu equipo', 'bolt'], ['files', 'Guardado y espacio', 'save'],
];

/** One entry per picture, named after the first style that uses it. */
function scenes() {
  const seen = new Map();
  for (const s of STYLES) if (!seen.has(s.scene)) seen.set(s.scene, s.name);
  return [...seen].sort((a, b) => a[1].localeCompare(b[1], 'es'));
}
const fold = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

export function optionsDialog(app, first = 'look') {
  const state = { page: OPTION_PAGES.some(([id]) => id === first) ? first : 'look', find: '', studio: 0, ai: null, space: null, kept: false };
  const body = el('div', 'options');
  const d = dialog('Opciones', body, { className: 'options-dialog' });
  const { ui } = app;
  const set = (patch) => { app.setUi(patch); draw(); };
  const quiet = (patch) => { Object.assign(ui, patch); app.saveUi(); };
  const leave = (fn) => () => { d.close(); fn(); };

  /** One option: a name, a line that says what it changes, and its control. */
  const row = (name, help, control) => { const r = el('div', 'opt', el('div', 'opt-text', el('b', '', name), help && el('span', 'muted', help)), el('div', 'opt-control', ...[control].flat().filter(Boolean))); r.dataset.find = fold(`${name} ${help ?? ''}`); return r; };
  const toggle = (name, help, key, apply) => row(name, help, checkbox({ label: name, checked: ui[key] !== false, key: `opt:${key}`, onChange: (v) => { apply?.(v); set({ [key]: v }); } }));
  const pick = (name, help, key, options, map = (v) => v, live = true) => row(name, help, select({ label: name, key: `opt:${key}`, options, value: ui[key], onChange: (v) => (live ? set : quiet)({ [key]: map(v) }) }));

  const range = (name, help, key, min, max, step, format, auto) => row(name, help, [slider({ label: name, min, max, step, value: ui[key] || (min + max) / 2.6, format: (v) => (auto && !ui[key] ? 'Automático' : format(v)), key: `opt:${key}`, onInput: (v) => { ui[key] = Number(v); app.saveUi(); app.setUi({}); } }), auto && ui[key] > 0 && button('Automático', () => set({ [key]: 0 }), { className: 'btn small', key: `opt:${key}-auto` })]);
  const toHex = (name) => { const g = document.createElement('canvas').getContext('2d'); g.fillStyle = getComputedStyle(document.documentElement).getPropertyValue(name).trim(); return /^#[0-9a-f]{6}$/i.test(g.fillStyle) ? g.fillStyle : '#808080'; };
  const nameField = Object.assign(document.createElement('input'), { type: 'text', className: 'text', maxLength: 30, placeholder: 'Nombre del espacio' });
  nameField.setAttribute('aria-label', 'Nombre del espacio');
  async function ownPicture([file]) {
    try {
      const bitmap = await createImageBitmap(file);
      const k = Math.min(1, 2560 / Math.max(bitmap.width, bitmap.height));
      const c = Object.assign(document.createElement('canvas'), { width: Math.round(bitmap.width * k), height: Math.round(bitmap.height * k) });
      c.getContext('2d').drawImage(bitmap, 0, 0, c.width, c.height);
      const blob = await new Promise((done) => c.toBlob(done, 'image/webp', 0.86));
      await putExtra('picture', blob);
      setOwnPicture(blob);
      set({ scene: 'own', glass: true });
    } catch { app.status('Esa imagen no se puede leer. Prueba con JPG, PNG o WebP.', 'bad'); }
  }
  async function bringOptions([file]) {
    try { app.setUi(readPortable(await file.text(), app.uiDefaults())); draw(); app.status('Opciones traídas del archivo.', 'good'); } catch (err) { app.status(`No se pudieron traer: ${err.message}.`, 'bad'); }
  }

  /** Chips to choose several things. */
  const several = (key, list, label) => {
    const you = readProfile(ui.you);
    const box = el('div', 'row-wrap you-chips', ...list.map(([id, name]) => button(name, () => { const now = readProfile(ui.you); set({ you: { ...now, [key]: now[key].includes(id) ? now[key].filter((x) => x !== id) : [...now[key], id] } }); }, { className: 'chip', pressed: you[key].includes(id), key: `you:${key}:${id}` })));
    box.setAttribute('role', 'group');
    box.setAttribute('aria-label', label);
    return box;
  };

  const PAGES = {
    you: () => {
      const you = readProfile(ui.you);
      const artist = Object.assign(document.createElement('input'), { type: 'text', className: 'text', maxLength: 60, value: you.artist, placeholder: 'Tu nombre o el de tu grupo' });
      artist.setAttribute('aria-label', 'Nombre artístico');
      artist.addEventListener('change', () => set({ you: { ...readProfile(ui.you), artist: artist.value.trim() } }));
      return [
        row('Nombre artístico', 'Firma tus carátulas y los archivos que exportes.', artist),
        row('Qué haces', 'La app te ofrece primero lo que vas a usar.', several('plays', PLAYS, 'Qué haces')),
        row('Tu música', 'Tus estilos salen los primeros al empezar una canción.', several('families', FAMILIES.map((f) => [f.id, f.name]), 'Tu música')),
        row('Idioma de tus letras', 'Para escribir y cantar con el Motor Nova.', select({ label: 'Idioma de tus letras', key: 'you:lang', options: LANGS, value: you.lang, onChange: (v) => set({ you: { ...readProfile(ui.you), lang: v } }) })),
        row('Tu instrumento', app.control.device ? `Conectado: ${app.control.device}.` : 'Conecta cualquier teclado, pad o controlador MIDI y aquí saldrá su nombre.', button('Abrir Teclado', leave(app.run.dock8), { icon: 'keyboard' })),
        row('Dónde se guarda', 'Solo en este equipo. Puedes borrarlo todo dejándolo en blanco.', null),
      ];
    },
    look: () => [
      row('Tema', 'Los colores de toda la app.', el('div', 'theme-cards', ...THEMES.map(([id, name]) => { const b = button(name, () => set({ theme: id }), { className: 'theme-card', pressed: ui.theme === id, key: `theme:${id}` }); b.dataset.themePreview = id; b.prepend(el('i'), el('i'), el('i')); return b; }))),
      row('Color de los controles', 'Botones, mandos y lo que está encendido.', el('div', 'row-wrap accent-row', ...ACCENTS.map(([c, name]) => {
        const b = button('', () => set({ accent: c }), { className: `swatch${c ? '' : ' auto'}`, pressed: (ui.accent ?? '') === c, label: name, title: name, key: `acc:${c}` });
        if (c) b.style.setProperty('--c', c);
        return b;
      }), Object.assign(document.createElement('input'), { type: 'color', value: /^#/.test(ui.accent) ? ui.accent : '#3ef0ff', title: 'Otro color', ariaLabel: 'Otro color', onchange: (e) => set({ accent: e.target.value }) }))),
      row('Tamaño', 'Lo apretado que está todo.', segmented(DENSITIES, ui.density, (v) => set({ density: v }), 'Tamaño')),
      pick('Imagen de fondo', 'Cada estilo trae la suya.', 'scene', [['auto', 'La del estilo de cada canción'], ['off', 'Ninguna'], ...(hasOwnPicture() ? [['own', 'La mía']] : []), ...scenes()]),
      row('Mi imagen de fondo', 'Una foto o un dibujo tuyo. Se queda en este equipo.', filePicker('Elegir imagen', ownPicture, { accept: 'image/*', key: 'opt:picture' })),
      row('Mis colores', 'Por encima del tema que elijas.', [...OWN_COLORS.map(([id, name]) => el('label', 'color-well', Object.assign(document.createElement('input'), { type: 'color', value: ui.colors[id] ?? toHex(OWN_COLORS.find((x) => x[0] === id)[2][0]), onchange: (e) => set({ colors: { ...ui.colors, [id]: e.target.value } }) }), el('span', '', name))), Object.keys(ui.colors).length > 0 && button('Los del tema', () => set({ colors: {} }), { className: 'btn small', key: 'opt:colors-off' })]),
      range('Transparencia del cristal', 'Con tus colores de panel.', 'glassTint', 0.3, 0.95, 0.01, (v) => fmt.pct(1 - v)),
      range('Desenfoque del cristal', 'Menos desenfoque: el fondo se distingue mejor.', 'blur', 0, 40, 1, (v) => `${v} px`),
      range('Esquinas', 'De rectas a muy redondas.', 'round', 0, 26, 1, (v) => `${v} px`),
      row('Presencia del fondo', 'Cuánto se ve detrás de los paneles.', slider({ label: 'Presencia', min: 0.15, max: 1, step: 0.05, value: ui.sceneLevel, format: fmt.pct, onInput: (v) => { ui.sceneLevel = v; app.saveUi(); app.refresh(); } })),
      toggle('Efecto cristal', 'Paneles y menús translúcidos. Sin él, el fondo no se ve.', 'glass'),
      toggle('Iconos ilustrados', 'Un dibujo por instrumento en cada pista.', 'richIcons'),
      pick('Letra de la app', 'La tipografía de menús y paneles.', 'font', FONTS),
      range('Tamaño del texto', 'Automático sigue al tamaño general.', 'textSize', 11, 20, 0.5, (v) => `${v} px`, true),
      pick('Nombre de las notas', 'En el piano roll y los teclados.', 'noteNames', [['letters', 'C D E F G A B'], ['solfa', 'Do Re Mi Fa Sol La Si']]),
    ],
    layout: () => [
      row('Espacios de trabajo', 'Colocan los paneles para cada tarea. También están arriba a la derecha.', el('div', 'space-cards', ...[...WORKSPACES, ...ui.spaces.map((x, i) => ({ ...x, desc: 'Guardado por ti.', own: i }))].map((w) => { const b = button(w.name, () => set(w.ui), { className: 'space-card', key: `opt:space-${w.id}` }); b.append(el('small', '', w.desc)); return b; }))),
      row('Guardar el de ahora', 'Recuerda qué paneles ves y su tamaño.', [nameField, button('Guardar', () => { const name = nameField.value.trim(); if (!name) return nameField.focus(); nameField.value = ''; set({ spaces: [...ui.spaces.filter((x) => x.name !== name), { id: `mio-${Date.now().toString(36)}`, name, ui: layoutOf(ui) }] }); }, { className: 'btn small accent', key: 'opt:space-save' }), ui.spaces.length > 0 && button('Quitar el último', () => set({ spaces: ui.spaces.slice(0, -1) }), { className: 'btn small', key: 'opt:space-drop' })]),
      toggle('Explorador de sonidos', 'Instrumentos y samples para arrastrar.', 'explorer'),
      row('Lado del explorador', 'La ficha de la pista pasa al otro lado.', segmented([['left', 'Izquierda'], ['right', 'Derecha']], ui.explorerSide, (v) => set({ explorerSide: v }), 'Lado')),
      range('Ancho del explorador', '', 'explorerWidth', 210, 460, 5, (v) => `${v} px`),
      toggle('Ficha de la pista', 'Volumen, efectos y ajustes de la pista elegida.', 'inspector'),
      range('Altura de las pistas', 'Más alta: se ven mejor las ondas y las notas.', 'rowSize', 34, 120, 2, (v) => `${v} px`, true),
      range('Aire entre paneles', '', 'space', 0, 18, 1, (v) => `${v} px`),
    ],
    motion: () => [
      row('Movimiento', 'El sistema manda: si Windows pide menos movimiento, la app lo respeta.', segmented([['full', 'Completo'], ['soft', 'Suave'], ['off', 'Quieto']], ui.motion, (v) => set({ motion: v }), 'Movimiento')),
      toggle('Instrumentos que reaccionan', 'La cara de cada instrumento baila con lo que toca.', 'faces'),
      toggle('Espectro en la barra superior', 'Las frecuencias de la mezcla en directo.', 'spectrum'),
      toggle('El fondo late con el bombo', 'La imagen respira con los graves.', 'scenePulse'),
      toggle('El arreglo sigue a la música', 'La línea de tiempo se desplaza sola al sonar.', 'follow'),
    ],
    audio: () => {
      const { ctx } = app.audio ?? {};
      return [
        row('Salida', 'Usa la salida predeterminada de Windows. Nova DAW no la cambia nunca.', el('span', 'opt-value', ctx ? `${(ctx.sampleRate / 1000).toLocaleString('es')} kHz, retardo ${Math.round(((ctx.outputLatency || 0) + ctx.baseLatency) * 1000)} ms` : 'Se abre al reproducir')),
        row('Prioridad del audio', 'Rápida para tocar en directo. Estable si oyes cortes con canciones grandes. Se aplica al volver a abrir.', [select({ label: 'Prioridad', key: 'opt:latencyHint', options: [['interactive', 'Rápida (tocar)'], ['balanced', 'Equilibrada'], ['playback', 'Estable (mezclar)']], value: ui.latencyHint, onChange: (v) => { quiet({ latencyHint: v }); draw(); } }), ctx && ui.latencyHint !== (app.audio.hint ?? 'interactive') && button('Volver a abrir', () => location.reload(), { className: 'btn small', key: 'opt:reopen' })]),
        state.studio ? toggle('Calidad de estudio', `${state.studio} instrumentos grabados en 24 bits sin pérdida, con más fuerzas y más tomas por nota. Sin ella se usa la edición ligera.`, 'studioSounds', useStudioSounds) : row('Calidad de estudio', 'La edición de 24 bits sin pérdida viene con la app instalada. Aquí suena la ligera.', el('span', 'opt-value', 'Ligera')),
        row('Memoria para grabaciones', 'Más memoria: menos esperas al cambiar de instrumento.', select({ label: 'Memoria', key: 'opt:libraryMemory', options: [[400, '400 MB'], [900, '900 MB'], [2000, '2 GB'], [4000, '4 GB']], value: ui.libraryMemory, onChange: (v) => { setLibraryMemory(Number(v)); quiet({ libraryMemory: Number(v) }); } })),
        row('Metrónomo', 'Suena con la canción y en la cuenta previa.', checkbox({ label: 'Metrónomo', checked: app.project.master.metronome, key: 'opt:metronome', onChange: () => { app.run.metronome(); draw(); } })),
        row('Máster y volumen final', 'Ecualización, compresión y limitador.', button('Abrir el mezclador', leave(app.run.dock3), { icon: 'faders' })),
      ];
    },
    record: () => [
      pick('Cuenta antes de grabar', 'Compases de metrónomo para entrar a tiempo.', 'countIn', [[0, 'Sin cuenta'], [1, '1 compás'], [2, '2 compases']], Number),
      pick('Canal de la interfaz', 'Por dónde entra tu micrófono o tu guitarra.', 'inputChannel', [['L', 'Entrada 1'], ['R', 'Entrada 2'], ['LR', 'Las dos (estéreo)']]),
      row('Compensar el retraso', 'Si tu voz queda tarde respecto a la música, súbelo.', [slider({ label: 'Retraso', min: 0, max: 400, step: 1, value: ui.latencyMs ?? 0, format: (v) => (ui.latencyMs === null ? 'Automático' : `${Math.round(v)} ms`), key: 'opt:latencyMs', onInput: (v) => quiet({ latencyMs: v }) }), ui.latencyMs !== null && button('Automático', () => set({ latencyMs: null }), { className: 'btn small' })]),
      toggle('Recordar el último minuto', 'Si cantas sin haber pulsado grabar, se puede rescatar. Solo con el micrófono abierto.', 'keepLast'),
      row('Micrófono', 'Dispositivo, ganancia y escucha con efectos.', button('Abrir Grabar', leave(app.run.dock7), { icon: 'mic' })),
    ],
    edit: () => [
      pick('Rejilla del arreglo', 'A qué se ajustan los clips al moverlos.', 'snap', [['bar', 'Compás'], ['beat', 'Negra'], ['step', 'Semicorchea']]),
      pick('Rejilla del piano roll', 'La nota más pequeña al pintar.', 'rollSnap', [[4, 'Negra'], [2, 'Corchea'], [4 / 3, 'Tresillo de corchea'], [1, 'Semicorchea'], [2 / 3, 'Tresillo de semicorchea'], [0.5, 'Fusa'], [0, 'Libre']], Number),
      toggle('Solo notas de la escala', 'El piano roll no deja escribir notas fuera de tono.', 'scaleLock'),
      toggle('Ver las otras pistas', 'Sus notas aparecen en gris detrás de las tuyas.', 'ghost'),
      toggle('Carácter por nota', 'Entrada, caída, vibrato, brillo y forma de tocar de lo que elijas.', 'noteStrip'),
      toggle('Carril de acordes', 'Los acordes de la canción sobre el arreglo.', 'chordLane'),
      toggle('Curvas bajo cada pista', 'Automatización dibujada en la línea de tiempo.', 'curveLanes'),
    ],
    keys: () => [
      row(app.control.device || ANY_KEYBOARD, app.control.device ? `Conectado: ${app.control.device}. Sus pads, mandos y faders se asignan en su panel.` : ui.midi.on ? 'Activado. Conecta uno por USB y aparecerá solo.' : 'Conecta el tuyo, sea de la marca que sea, y actívalo.', button('Abrir Teclado', leave(app.run.dock8), { icon: 'keyboard' })),
      row('Octava del teclado del ordenador', 'Las teclas A a P tocan notas. Z y X también la cambian.', segmented([-2, -1, 0, 1, 2].map((v) => [v, v > 0 ? `+${v}` : String(v).replace('-', '−')]), ui.kbdOctave, (v) => set({ kbdOctave: Number(v) }), 'Octava')),
      row('Atajos', 'Cambia cualquier tecla por la que tú uses.', button('Cambiar atajos', leave(app.run.help), { icon: 'keyboard' })),
    ],
    library: () => [
      row('Instrumentos grabados', `${CATALOG.length} de fábrica${libraryEntries().length > CATALOG.length ? ` y ${libraryEntries().length - CATALOG.length} tuyos` : ''}.`, button('Traer una librería', leave(app.run.ownLibrary), { icon: 'folder' })),
      row('Tus samples', 'Golpes, bucles y voces que subes. Están en todas tus canciones.', button('Abrir samples', leave(app.run.samples), { icon: 'wave' })),
      app.run.vst && row('VST instalados', 'Los que tienes en este equipo, gratis o comprados.', button('Ver mis VST', leave(app.run.vst), { icon: 'keys' })),
      toggle('Explorador a la derecha', 'Instrumentos y samples siempre a mano para arrastrar.', 'explorer'),
      row('De dónde salen los sonidos', 'Grabaciones de Versilian Studios y Karoryfer Samples, dominio público (CC0). Puedes usarlas en cualquier canción.', null),
    ],
    export: () => [
      pick('Formato de la mezcla', 'El que sale elegido al abrir «Exportar».', 'exportFormat', FORMATS.map(([id, name]) => [id, name])),
      pick('Formato de las pistas sueltas', 'Para mandar cada instrumento por separado.', 'exportStems', FORMATS.filter(([id]) => id !== 'light').map(([id, name]) => [id, name])),
      pick('Calidad sin pérdida', '24 bits para seguir trabajando; 16 si alguien te lo pide; 32 flotante solo en WAV.', 'exportBits', [[24, '24 bits'], [16, '16 bits'], [32, '32 bits']], Number),
      pick('Frecuencia', '48 kHz es la del estudio; 44,1 la de los discos.', 'exportRate', [[48000, '48 kHz'], [44100, '44,1 kHz']], Number),
      pick('Tamaño del MP3', 'Más kbps, más limpio y más grande.', 'exportKbps', MP3_CHOICES.map(([k]) => [k, String(k)]), Number),
      row('Convertir audio suelto', 'Pasa archivos de un formato a otro sin tocar la canción.', button('Convertir', leave(app.run.convert), { icon: 'wave' })),
      row('Sacar la canción', 'Mezcla, pistas, MIDI, partitura, letra o un proyecto para Cubase, Studio One, Bitwig y REAPER.', button('Exportar', leave(app.run.export), { icon: 'share', className: 'btn accent' })),
    ],
    ai: () => {
      const line = (ok, yes, no) => el('span', `opt-value${ok ? ' good' : ''}`, state.ai ? (ok ? yes : no) : 'Mirando…');
      return [
        row('Letra e ideas', 'Un modelo de texto en tu equipo, con Ollama.', line(state.ai?.text, 'Listo', 'No responde')),
        row('Música desde una frase', 'Un generador de audio en tu tarjeta gráfica.', line(state.ai?.music, 'Listo', 'Sin configurar')),
        row('Separar una canción en pistas', 'Voz, batería, bajo y el resto.', line(state.ai?.stems, 'Listo', 'Sin configurar')),
        row('Generadores sin IA', 'Ritmos, acordes, orquesta e ideas funcionan siempre, sin conexión.', button('Abrir Generar', leave(app.run.dock9), { icon: 'spark' })),
      ];
    },
    files: () => [
      row('Guardado continuo', 'Cada cambio se guarda solo en este navegador, y cada pocos minutos se añade una versión.', button('Ver versiones', leave(app.run.versions), { icon: 'clock' })),
      row('Copia en un archivo', 'Para llevarla a otro equipo o tenerla a salvo.', button('Guardar en un archivo', leave(app.run.save), { icon: 'save' })),
      row('Espacio', state.space ? `Canciones, tomas y samples ocupan ${megabytes(state.space.usage ?? 0)} de ${megabytes(state.space.quota ?? 0)}.` : 'Calculando…', state.kept ? el('span', 'opt-value good', 'Protegidas') : navigator.storage?.persist && button('Pedir que no se borren', async () => { state.kept = await navigator.storage.persist(); app.status(state.kept ? 'Concedido: tus canciones quedan protegidas.' : 'El navegador no lo concedió. Guarda también una copia en un archivo.', state.kept ? 'good' : 'warn'); draw(); }, { className: 'btn small' })),
      row('Llevar mis opciones a otro equipo', 'Colores, espacios, atajos y sonidos propios en un archivo pequeño.', [button('Guardar opciones', () => download(JSON.stringify(portable(ui), null, 1), 'opciones-nova-daw.json', 'application/json'), { icon: 'save', key: 'opt:out' }), filePicker('Traer opciones', bringOptions, { accept: '.json', key: 'opt:in' })]),
      row('Volver a las opciones de fábrica', 'Tus canciones, sonidos, samples y atajos no se tocan.', button('Restablecer', () => { if (confirm('¿Volver a las opciones de fábrica? Tus canciones y sonidos se quedan como están.')) { app.resetUi(); draw(); } }, { className: 'btn small' })),
      row('Versión', 'Qué ha cambiado en cada una.', button(`Nova DAW ${VERSION}`, leave(app.run.news), { icon: 'star' })),
    ],
  };

  const search = document.createElement('input');
  Object.assign(search, { type: 'search', className: 'text', placeholder: 'Buscar una opción' });
  search.setAttribute('aria-label', 'Buscar una opción');
  search.addEventListener('input', () => { state.find = search.value; draw(); });
  const side = el('nav', 'options-side');
  side.setAttribute('aria-label', 'Páginas de opciones');
  const main = el('div', 'options-main');
  body.append(el('div', 'options-left', search, side), main);

  function draw() {
    const key = document.activeElement?.dataset?.key;
    side.replaceChildren(...OPTION_PAGES.map(([id, name, ico]) => { const b = button(name, () => { state.page = id; state.find = search.value = ''; draw(); main.scrollTop = 0; }, { className: 'options-tab', pressed: !state.find && state.page === id, icon: ico, key: `page:${id}` }); return b; }));
    const words = fold(state.find).split(/\s+/).filter(Boolean);
    if (words.length) {
      const found = OPTION_PAGES.flatMap(([id, name]) => { const hits = PAGES[id]().filter((r) => r && words.every((w) => r.dataset.find.includes(w) || fold(name).includes(w))); return hits.length ? [el('h3', '', name), ...hits] : []; });
      main.replaceChildren(...(found.length ? found : [el('p', 'muted', 'Ninguna opción se llama así. Prueba en Ayuda › Dónde está todo.')]));
    } else main.replaceChildren(el('h3', '', OPTION_PAGES.find(([id]) => id === state.page)[1]), ...PAGES[state.page]().filter(Boolean));
    if (key) body.querySelector(`[data-key="${CSS.escape(key)}"]`)?.focus({ preventScroll: true });
  }
  draw();
  studioSounds().then((n) => { state.studio = n; draw(); });
  engines().then((x) => { state.ai = x; draw(); });
  navigator.storage?.estimate?.().then(async (x) => { state.space = x; state.kept = await navigator.storage.persisted?.() ?? false; draw(); }, () => {});
  return d;
}
