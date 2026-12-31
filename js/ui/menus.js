// What the menu bar offers. Only data, so that a test can check that every option leads somewhere.
import { ANY_KEYBOARD } from '../keyboards.js';

/** [name, items]. An item is [text, icon, command, extras] or '-'. */
export const MENUS = [
  ['Archivo', [
    ['Empezar: estilos y mis canciones', 'spark', 'start'], ['Mis canciones', 'folder', 'songs'], ['Ideas para una canción', 'pencil', 'ideas'], '-',
    ['Canciones de Nova: todas', 'play', 'novaSongs'], ['Canción de demostración', 'play', 'demo'], '-',
    ['Abrir proyecto de otro programa', 'folder', 'importProject'], ['Traer un MIDI o un karaoke', 'keys', 'importMidi'], ['Traer pistas de otra canción', 'route', 'merge'], ['Subir samples', 'wave', 'samples'], ['Traer una librería (SFZ)', 'folder', 'ownLibrary'], '-',
    ['Guardar en un archivo', 'save', 'save'], ['Versiones guardadas', 'clock', 'versions'], ['Carátula de la canción', 'image', 'cover'], ['Sonoridad en cada plataforma', 'wave', 'loudness'], ['Exportar audio, MIDI o pistas', 'share', 'export'], ['Convertir audio', 'wave', 'convert'],
  ]],
  ['Editar', [
    ['Deshacer', 'undo', 'undo'], ['Rehacer', 'redo', 'redo'], ['Historial', 'clock', 'history'], '-', ['Copiar clips', 'copy', 'copy'], ['Cortar clips', 'scissors', 'cut'], ['Pegar', 'plus', 'paste'], ['Duplicar', 'copy', 'duplicate'], ['Borrar', 'trash', 'remove'], '-',
    ['Pasar un tarareo a notas', 'mic', 'hum'], ['Recuperar lo que acabo de tocar', 'undo', 'recall'],
  ]],
  ['Pista', [
    ['Añadir una pista', 'plus', 'addTrack'], ['Silenciar la elegida', 'wave', 'muteTrack'], ['Solo de la elegida', 'star', 'soloTrack'], '-',
    ['Abrir su instrumento', 'keys', 'instrument'], ['Cambiar su sonido', 'gear', 'dock4'], ['Movimiento', 'route', 'movement'], ['Pulso de cada pista', 'metronome', 'pocket'], ['Afinar y encajar la voz', 'mic', 'tuner'], ['Cadenas de efectos', 'spark', 'chains'], ['Mezclas guardadas', 'faders', 'mixes'], ['Que crezca el estribillo', 'spark', 'grow'], ['Mezclador', 'faders', 'dock3'], ['Grabar en ella', 'mic', 'dock7'],
  ]],
  ['Sonidos', [
    ['Explorador: instrumentos y samples', 'search', 'explorer'], ['Subir samples', 'wave', 'samples'], ['Traer una librería (SFZ)', 'folder', 'ownLibrary'], ['Mis VST instalados', 'keys', 'vst'], '-',
    ['Batería completa', 'grid', 'drums'], ['Instrumento de la pista', 'gear', 'dock4'], [(app) => app.control.device || ANY_KEYBOARD, 'keyboard', 'dock8'],
  ]],
  ['Generar', [['Cantar en el piano roll', 'keys', 'sing'], ['Tararear y crear música', 'mic', 'humSong'], ['Componer desde una emoción', 'spark', 'atlasCompose'], ['Atlas de la música', 'route', 'atlas'], ['Cartas de creatividad', 'dice', 'atlasCards'], '-', ['Batería, bajo, acordes y melodía', 'spark', 'dock9'], ['Orquesta alrededor de mi canción', 'spark', 'dock9'], ['Letra', 'lyrics', 'dock5'], ['Ideas para una canción', 'pencil', 'ideas']]],
  ['Ver', [
    ['Explorador', 'search', 'explorer', (ui) => ui.explorer], ['Ficha de la pista', 'note', 'inspector', (ui) => ui.inspector], ['Carril de acordes', 'keys', 'chordLane', (ui) => ui.chordLane], '-',
    ['Canales', 'grid', 'dock1'], ['Piano roll', 'keys', 'dock2'], ['Mezclador', 'faders', 'dock3'], ['Automatización', 'curve', 'dock6'], ['Escenas en directo', 'route', 'dock10'], '-', ['La canción entera', 'route', 'zoomFit'],
  ]],
  ['Opciones', null],
  ['Ayuda', [['Manual y glosario', 'lyrics', 'manual'], '-', ['Dónde está todo', 'search', 'palette'], ['Canción de demostración', 'play', 'demo'], ['Guía de diez minutos', 'route', 'guide'], ['Atajos de teclado', 'keyboard', 'help'], ['Novedades', 'star', 'news'], ['Tu opinión', 'heart', 'feedback']]],
];
