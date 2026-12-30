// Menu bar: every command of the studio under the word where people look for it. Options are always one click away.
import { comboText, keyFor } from '../actions.js';
import { button, closeMenu, el, menu } from './controls.js';
import { ANY_KEYBOARD } from '../keyboards.js';
import { OPTION_PAGES } from './options.js';
import { WORKSPACES } from '../workspaces.js';

/** [name, items]. An item is [text, icon, command, extras] or '-'. */
const MENUS = [
  ['Archivo', [
    ['Empezar: estilos y mis canciones', 'spark', 'start'], ['Mis canciones', 'folder', 'songs'], ['Ideas para una canción', 'pencil', 'ideas'], ['Canción de demostración', 'play', 'demo'], '-',
    ['Abrir proyecto de otro programa', 'folder', 'importProject'], ['Traer un MIDI o un karaoke', 'keys', 'importMidi'], ['Traer pistas de otra canción', 'route', 'merge'], ['Subir samples', 'wave', 'samples'], ['Traer una librería (SFZ)', 'folder', 'ownLibrary'], '-',
    ['Guardar en un archivo', 'save', 'save'], ['Versiones guardadas', 'clock', 'versions'], ['Carátula de la canción', 'image', 'cover'], ['Sonoridad en cada plataforma', 'wave', 'loudness'], ['Exportar audio, MIDI o pistas', 'share', 'export'], ['Convertir audio', 'wave', 'convert'],
  ]],
  ['Editar', [
    ['Deshacer', 'undo', 'undo'], ['Rehacer', 'redo', 'redo'], ['Historial', 'clock', 'history'], '-', ['Copiar clips', 'copy', 'copy'], ['Cortar clips', 'scissors', 'cut'], ['Pegar', 'plus', 'paste'], ['Duplicar', 'copy', 'duplicate'], ['Borrar', 'trash', 'remove'], '-',
    ['Pasar un tarareo a notas', 'mic', 'hum'], ['Recuperar lo que acabo de tocar', 'undo', 'recall'],
  ]],
  ['Pista', [
    ['Añadir una pista', 'plus', 'addTrack'], ['Silenciar la elegida', 'wave', 'muteTrack'], ['Solo de la elegida', 'star', 'soloTrack'], '-',
    ['Abrir su instrumento', 'keys', 'instrument'], ['Cambiar su sonido', 'gear', 'dock4'], ['Movimiento', 'route', 'movement'], ['Pulso de cada pista', 'metronome', 'pocket'], ['Afinar y encajar la voz', 'mic', 'tuner'], ['Cadenas de efectos', 'spark', 'chains'], ['Mezclas guardadas', 'faders', 'mixes'], ['Mezclador', 'faders', 'dock3'], ['Grabar en ella', 'mic', 'dock7'],
  ]],
  ['Sonidos', [
    ['Explorador: instrumentos y samples', 'search', 'explorer'], ['Subir samples', 'wave', 'samples'], ['Traer una librería (SFZ)', 'folder', 'ownLibrary'], ['Mis VST instalados', 'keys', 'vst'], '-',
    ['Batería completa', 'grid', 'drums'], ['Instrumento de la pista', 'gear', 'dock4'], [(app) => app.control.device || ANY_KEYBOARD, 'keyboard', 'dock8'],
  ]],
  ['Generar', [['Tararear y crear música', 'mic', 'humSong'], ['Componer desde una emoción', 'spark', 'atlasCompose'], ['Atlas de la música', 'route', 'atlas'], ['Cartas de creatividad', 'dice', 'atlasCards'], '-', ['Batería, bajo, acordes y melodía', 'spark', 'dock9'], ['Orquesta alrededor de mi canción', 'spark', 'dock9'], ['Letra', 'lyrics', 'dock5'], ['Ideas para una canción', 'pencil', 'ideas']]],
  ['Ver', [
    ['Explorador', 'search', 'explorer', (ui) => ui.explorer], ['Ficha de la pista', 'note', 'inspector', (ui) => ui.inspector], ['Carril de acordes', 'keys', 'chordLane', (ui) => ui.chordLane], '-',
    ['Canales', 'grid', 'dock1'], ['Piano roll', 'keys', 'dock2'], ['Mezclador', 'faders', 'dock3'], ['Automatización', 'curve', 'dock6'], ['Escenas en directo', 'route', 'dock10'], '-', ['La canción entera', 'route', 'zoomFit'],
  ]],
  ['Opciones', null],
  ['Ayuda', [['Manual y glosario', 'lyrics', 'manual'], '-', ['Dónde está todo', 'search', 'palette'], ['Canción de demostración', 'play', 'demo'], ['Guía de diez minutos', 'route', 'guide'], ['Atajos de teclado', 'keyboard', 'help'], ['Novedades', 'star', 'news'], ['Tu opinión', 'heart', 'feedback']]],
];

export function menubar(app, root) {
  const items = (list) => list.map((x) => {
    if (x === '-') return x;
    const [text, ico, command, checked] = x;
    if (!app.run[command]) return null;
    return { text: typeof text === 'function' ? text(app) : text, icon: checked?.(app.ui) ? 'check' : ico, hint: comboText(keyFor(app.ui, command)), run: () => app.run[command](), ...(checked && { checked: Boolean(checked(app.ui)) }) };
  });
  const optionItems = () => [...OPTION_PAGES.map(([id, name, ico]) => ({ text: name, icon: ico, run: () => app.run.settings(id) })), '-', { text: 'Todas las opciones', icon: 'gear', hint: comboText(keyFor(app.ui, 'settings')), run: () => app.run.settings() }];
  let open = null;
  const show = (b, name, list) => {
    open = name;
    const node = menu(b, list ? items(list).filter(Boolean) : optionItems(), { className: 'bar-menu' });
    b.classList.add('open');
    // Left and right walk along the bar, as in any desktop program.
    node.addEventListener('keydown', (e) => {
      const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
      if (!d) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      const all = [...root.querySelectorAll('.menu-word')];
      const next = all[(all.indexOf(b) + d + all.length) % all.length];
      closeMenu(false);
      next.click();
    }, true);
    const gone = new MutationObserver(() => { if (!node.isConnected) { gone.disconnect(); b.classList.remove('open'); if (open === name) open = null; } });
    gone.observe(document.body, { childList: true });
  };
  const words = MENUS.map(([name, list]) => {
    const b = button(name, () => (b.classList.contains('open') ? closeMenu() : show(b, name, list)), { className: `menu-word${list ? '' : ' word-options'}`, key: `menu:${name}`, icon: list ? undefined : 'gear' });
    b.setAttribute('aria-haspopup', 'menu');
    b.addEventListener('pointerenter', () => { if (open && open !== name) show(b, name, list); });
    return b;
  });
  const nav = el('nav', 'menu-words', ...words);
  nav.setAttribute('aria-label', 'Menú principal');
  const spaces = el('div', 'workspaces', ...WORKSPACES.map((w) => button(w.name, () => { app.setUi(w.ui); app.status(`Espacio «${w.name}»: ${w.desc.toLowerCase()}`); }, { className: 'chip', title: w.desc, key: `space:${w.id}` })));
  spaces.setAttribute('role', 'group');
  spaces.setAttribute('aria-label', 'Espacios de trabajo');
  const live = Object.assign(document.createElement('canvas'), { width: 256, height: 48, className: 'spectrum' });
  live.setAttribute('aria-hidden', 'true');
  root.append(nav, spaces, live);
  return { spectrum: live };
}
