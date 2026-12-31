// Every command of the app with its default shortcut. Letters A–P of the two middle rows play notes,
// so shortcuts stay away from them. Combos use physical keys: they work with a Hebrew layout too.
import { LOCAL_SERVER } from './runtime.js';

export const ACTIONS = [
  ['play', 'Reproducir o parar', 'Space', 'Transporte'],
  ['toStart', 'Volver al principio', 'Home', 'Transporte'],
  ['record', 'Grabar en la pista elegida', 'R', 'Transporte'],
  ['recall', 'Recuperar lo que acabo de tocar', 'Shift+R', 'Transporte'],
  ['moves', 'Grabar los movimientos de los mandos', 'Shift+C', 'Transporte'],
  ['loop', 'Bucle', 'Q', 'Transporte'],
  ['metronome', 'Metrónomo', 'C', 'Transporte'],
  ['mode', 'Cambiar entre patrón y canción', 'Tab', 'Transporte'],
  ['undo', 'Deshacer', 'Ctrl+Z', 'Edición'],
  ['redo', 'Rehacer', 'Ctrl+Shift+Z', 'Edición'],
  ['history', 'Historial: volver a cualquier paso', 'Ctrl+H', 'Edición'],
  ['copy', 'Copiar', 'Ctrl+C', 'Edición'],
  ['cut', 'Cortar', 'Ctrl+X', 'Edición'],
  ['paste', 'Pegar en el cursor', 'Ctrl+V', 'Edición'],
  ['duplicate', 'Duplicar a continuación', 'Ctrl+D', 'Edición'],
  ['selectAll', 'Seleccionar todo', 'Ctrl+A', 'Edición'],
  ['remove', 'Borrar la selección', 'Delete', 'Edición'],
  ['toolSelect', 'Herramienta seleccionar', 'V', 'Arreglo'],
  ['toolPaint', 'Herramienta pincel', 'B', 'Arreglo'],
  ['toolCut', 'Herramienta cortar', 'N', 'Arreglo'],
  ['zoomIn', 'Acercar', 'Equal', 'Arreglo'],
  ['zoomOut', 'Alejar', 'Minus', 'Arreglo'],
  ['zoomFit', 'Ver la canción entera', '0', 'Arreglo'],
  ['chordLane', 'Mostrar u ocultar los acordes', '', 'Arreglo'],
  ['grow', 'Que crezca el estribillo', '', 'Arreglo'],
  ['muteTrack', 'Silenciar la pista elegida', 'M', 'Pistas'],
  ['soloTrack', 'Solo de la pista elegida', 'Shift+M', 'Pistas'],
  ['addTrack', 'Añadir una pista', 'Ctrl+Shift+A', 'Pistas'],
  ['dock1', 'Ver canales', '1', 'Paneles'],
  ['dock2', 'Ver piano roll', '2', 'Paneles'],
  ['dock3', 'Ver mezclador', '3', 'Paneles'],
  ['dock4', 'Ver sonido', '4', 'Paneles'],
  ['dock5', 'Ver letra', '5', 'Paneles'],
  ['dock6', 'Ver automatización', '6', 'Paneles'],
  ['dock7', 'Ver grabar', '7', 'Paneles'],
  ['dock8', 'Ver teclado o instrumento MIDI', '8', 'Paneles'],
  ['dock9', 'Generar partes, letra y audio', '9', 'Paneles'],
  ['dock10', 'Escenas: lanzar partes de la canción en directo', 'Shift+E', 'Paneles'],
  ['inspector', 'Mostrar u ocultar el inspector', 'I', 'Paneles'],
  ['explorer', 'Mostrar u ocultar el explorador de sonidos', 'Shift+B', 'Paneles'],
  ['movement', 'Movimiento: mandos que se mueven solos', 'Shift+V', 'Pistas'],
  ['tuner', 'Afinar y encajar la voz elegida', '', 'Pistas'],
  ['pocket', 'Pulso de cada pista: swing y adelanto', 'Shift+P', 'Pistas'],
  ['chains', 'Cadenas de efectos: probar, guardar y repetir', 'Shift+F', 'Pistas'],
  ['mixes', 'Llevar la mezcla de una canción a otra', '', 'Pistas'],
  ['instrument', 'Abrir la ventana del instrumento', 'Enter', 'Pistas'],
  ['drums', 'Abrir la batería completa', '', 'Pistas'],
  ['octaveDown', 'Teclado: octava abajo', 'Z', 'Teclado de notas'],
  ['octaveUp', 'Teclado: octava arriba', 'X', 'Teclado de notas'],
  ['start', 'Empezar: estilos y mis canciones', 'Ctrl+O', 'Canción'],
  ['novaSongs', 'Canciones de Nova', '', 'Canción'],
  ['songs', 'Mis canciones', '', 'Canción'],
  ['ideas', 'Ideas para una canción', 'Ctrl+I', 'Canción'],
  ['save', 'Guardar la canción en un archivo', 'Ctrl+S', 'Canción'],
  ['export', 'Exportar', 'Ctrl+E', 'Canción'],
  ['cover', 'Carátula de la canción', '', 'Canción'],
  ['loudness', 'Sonoridad: cómo sonará en cada plataforma', 'Shift+L', 'Canción'],
  ['convert', 'Convertir audio suelto', '', 'Canción'],
  ['importMidi', 'Traer un archivo MIDI', '', 'Canción'],
  ['merge', 'Traer pistas de otra canción', '', 'Canción'],
  ['importProject', 'Abrir un proyecto de otro programa', '', 'Canción'],
  ['ownLibrary', 'Traer mis sonidos (SFZ o carpeta de grabaciones)', '', 'Canción'],
  ['samples', 'Subir y ver mis samples', '', 'Canción'],
  ['sing', 'Cantar en el piano roll', '', 'Canción'],
  ['hum', 'Pasar un tarareo a notas', '', 'Canción'],
  ['humSong', 'Tararear y crear música', '', 'Canción'],
  ['atlas', 'Atlas de la música: estilos, instrumentos, escalas y ritmos del mundo', '', 'Canción'],
  ['atlasCompose', 'Componer una canción desde una emoción', '', 'Canción'],
  ['atlasCards', 'Cartas de creatividad', '', 'Canción'],
  ['versions', 'Versiones guardadas', '', 'Canción'],
  ['palette', 'Dónde está todo: buscar una opción', 'Ctrl+K', 'Canción'],
  ['settings', 'Opciones', 'Comma', 'Canción'],
  ['help', 'Atajos de teclado', 'F1', 'Canción'],
  ['manual', 'Manual y glosario', 'F2', 'Canción'],
  ['news', 'Novedades', '', 'Canción'],
  ...(LOCAL_SERVER ? [['vst', 'Mis VST: instrumentos y efectos instalados', '', 'Canción']] : []),
  ['guide', 'Guía de diez minutos', '', 'Canción'],
  ['feedback', 'Tu opinión', '', 'Canción'],
  ['demo', 'Abrir la canción de demostración', '', 'Canción'],
].map(([id, name, combo, group]) => ({ id, name, combo, group }));

const NAMES = { Space: 'Espacio', Home: 'Inicio', End: 'Fin', Delete: 'Supr', Equal: '+', Minus: '−', Comma: ',', Period: '.', ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→', Enter: 'Intro', Escape: 'Esc', Backquote: 'º' };

/** Physical combo of a key event, e.g. «Ctrl+Shift+Z», or null for a modifier alone. */
export function comboOf(e) {
  let key = e.code.replace(/^(Key|Digit)/, '').replace(/^Numpad(\d)$/, '$1').replace('NumpadAdd', 'Equal').replace('NumpadSubtract', 'Minus').replace('Backspace', 'Delete');
  if (!key || /^(Control|Shift|Alt|Meta|OS)/.test(key)) return null;
  return `${e.ctrlKey || e.metaKey ? 'Ctrl+' : ''}${e.altKey ? 'Alt+' : ''}${e.shiftKey ? 'Shift+' : ''}${key}`;
}
export const comboText = (combo) => combo.split('+').map((k) => ({ Ctrl: 'Ctrl', Shift: 'Mayús', Alt: 'Alt' })[k] ?? NAMES[k] ?? k).join(' + ');

/** Keys that play notes on the computer keyboard: two rows of a piano. */
export const NOTE_KEYS = [...'AWSEDFTGYHUJKOLP'];
/** A combo that cannot be assigned, with the reason; null when it is free to use. */
export function comboProblem(combo) {
  if (NOTE_KEYS.includes(combo)) return 'Esa tecla toca notas.';
  if (/^(Ctrl\+)(W|T|N|R|L|Shift\+[TNW])$/.test(combo) || ['F5', 'F11', 'F12', 'Escape'].includes(combo)) return 'Esa combinación es del navegador.';
  return null;
}

/** Shortcut of a command, or nothing: a command that this build does not have must never stop a menu from opening. */
export const keyFor = (ui, id) => ui.keys[id] ?? ACTIONS.find((a) => a.id === id)?.combo ?? '';
export const actionFor = (ui, combo) => ACTIONS.find((a) => keyFor(ui, a.id) === combo)?.id ?? null;
