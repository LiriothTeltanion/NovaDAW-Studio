// «Traer mis sonidos»: choose the folder of a library and pick which of its instruments to keep.
import { setTrackPreset, SYNTH_PRESETS } from '../genres.js';
import { addInstrument, forgetInstrument, instrumentsIn } from '../library/own.js';
import { libraryEntries } from '../library/bank.js';
import { makeTrack, MAX_TRACKS } from '../project.js';
import { button, dialog, el, iconButton, textField } from './controls.js';
import { icon } from './icons.js';

export function ownLibraryDialog(app) {
  const state = { files: null, found: [], find: '', busy: null, done: 0, error: '' };
  const d = dialog('Traer mis sonidos', '', { className: 'own-library' });

  function folder() {
    const input = document.createElement('input');
    Object.assign(input, { type: 'file', multiple: true, className: 'sr-only', webkitdirectory: true });
    input.dataset.key = 'own-folder';
    input.addEventListener('change', () => {
      state.files = [...input.files];
      state.found = instrumentsIn(state.files);
      state.error = state.found.length ? '' : 'En esa carpeta no hay archivos .sfz ni grabaciones con la nota en el nombre (por ejemplo «Flauta_C4.wav»).';
      draw();
    });
    return el('label', 'btn accent file', icon('folder'), el('span', '', 'Elegir carpeta'), input);
  }

  async function add(x) {
    state.busy = x;
    state.done = 0;
    state.error = '';
    draw();
    try {
      const { entry, lost } = await addInstrument(state.files, x, SYNTH_PRESETS, (v) => { state.done = v; const bar = d.node.querySelector('progress'); if (bar) bar.value = v; });
      app.status(`«${entry.name}» guardado: ${entry.notes} grabaciones, ${entry.mb} MB.${lost ? ` Faltaban ${lost} archivos y esas notas usan la más cercana.` : ''}`, lost ? 'warn' : 'good');
      app.refresh();
    } catch (error) {
      state.error = `No se pudo traer «${x.name}»: ${error.message}.`;
    }
    state.busy = null;
    draw();
  }

  function use(entry) {
    if (app.project.tracks.length >= MAX_TRACKS) return app.status(`La canción ya tiene ${MAX_TRACKS} pistas.`, 'warn');
    const t = makeTrack({ kind: 'lead', name: entry.name.slice(0, 40) });
    setTrackPreset(t, `lib:${entry.id}`);
    app.commit('Añadir un instrumento mío', (p) => { const audio = p.tracks.findIndex((x) => x.type === 'audio'); p.tracks.splice(audio < 0 ? p.tracks.length : audio, 0, t); });
    d.close();
    app.selectTrack(t.id);
    app.setUi({ dockTab: 'sound', dockOpen: true });
  }

  function draw() {
    const mine = libraryEntries().filter((x) => x.own);
    const shown = state.found.filter((x) => x.name.toLowerCase().includes(state.find.toLowerCase()));
    d.fill([
      el('p', '', 'Elige la carpeta principal de una librería SFZ (el formato abierto de casi todas las gratuitas) o una carpeta con grabaciones que lleven la nota en el nombre.'),
      el('p', 'muted', 'Se copian a este navegador y no salen de tu equipo. Las librerías de Kontakt y Omnisphere están cerradas: esas suenan desde «Mis VST».'),
      el('div', 'row-wrap', folder()),
      state.error ? el('p', 'problem', state.error) : null,
      state.found.length > 8 ? textField({ label: 'Buscar en la carpeta', value: state.find, onChange: (v) => { state.find = v; draw(); } }) : null,
      state.found.length ? el('div', 'own-list', ...shown.slice(0, 120).map((x, i) => el('div', 'own-row', el('span', '', x.name), state.busy === x
        ? Object.assign(document.createElement('progress'), { value: state.done, max: 1 })
        : button('Traer', () => add(x), { className: 'btn small', icon: 'plus', disabled: Boolean(state.busy), key: `own-add:${i}`, label: `Traer ${x.name}` })))) : null,
      el('h3', '', 'Los que ya tienes'),
      mine.length ? el('div', 'own-list', ...mine.map((x) => el('div', 'own-row', el('span', '', x.name, el('small', 'muted', ` ${x.notes} grabaciones, ${x.mb} MB`)), button('Usar en una pista', () => use(x), { className: 'btn small', key: `own-use:${x.id}` }),
        iconButton('trash', `Quitar ${x.name} de este navegador`, async () => {
          if (app.project.tracks.some((t) => t.synth?.lib === x.id)) return app.status(`«${x.name}» suena en esta canción. Cambia antes el sonido de esa pista.`, 'warn');
          if (!confirm(`¿Quitar «${x.name}» de este navegador? Tu carpeta original no se toca.`)) return;
          await forgetInstrument(x.id, SYNTH_PRESETS);
          draw();
        })))) : el('p', 'muted', 'Todavía ninguno.'),
    ]);
  }
  draw();
}
