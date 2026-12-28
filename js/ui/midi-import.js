// Dialog to bring a MIDI file in: which tracks, played by what, and where they go. The summary
// comes from a trial run on a copy, so what it says is what will happen.
import { MAX_SONG_STEPS, normalizeProject, songSteps, STEPS_PER_BAR } from '../project.js';
import { describeImport, importMidi, midiRows, songFor } from '../midi-import.js';
import { parseMidi } from '../midifile.js';
import { KIND_IDS, KINDS } from '../tracks.js';
import { clamp } from '../util.js';
import { button, checkbox, dialog, el, segmented, select, textField } from './controls.js';
import { trackArt } from './icons.js';

const MAX_BYTES = 8 * 1048576;
export const MIDI_ACCEPT = '.mid,.midi,.kar,.rmi,audio/midi,audio/x-midi,audio/mid';
export const isMidiFile = (f) => /\.(midi?|kar|rmi)$/i.test(f.name) || /^audio\/(x-)?midi?$/.test(f.type);

/** Open the file picker of the browser. */
export function pickMidi(app) {
  const input = document.createElement('input');
  Object.assign(input, { type: 'file', accept: MIDI_ACCEPT });
  input.addEventListener('change', () => { if (input.files[0]) midiDialog(app, input.files[0]); });
  input.click();
}

/** @param {{ at?: number }} o step of the song where the file was dropped, if it was */
/** @param {{ at?: number, music?: object }} o `music`: already read, with the shape of parseMidi() */
export async function midiDialog(app, file, { at = null, music = null } = {}) {
  let midi = music;
  try {
    if (!midi && file.size > MAX_BYTES) throw new Error('Ese archivo es demasiado grande para ser un MIDI.');
    midi ??= parseMidi(new Uint8Array(await file.arrayBuffer()));
    if (!midi.tracks.length) throw new Error(music ? 'Esa partitura no tiene notas.' : 'Ese MIDI no tiene notas.');
  } catch (err) {
    return app.status(err.message, 'bad');
  }
  const name = midi.name || file.name.replace(/\.\w+$/, '');
  const rows = midiRows(midi);
  const state = { mode: at === null ? 'new' : 'add', bar: Math.floor((at ?? Math.ceil(songSteps(app.project) / STEPS_PER_BAR) * STEPS_PER_BAR) / STEPS_PER_BAR) + 1, tempo: at === null, markers: at === null };
  const body = el('div', 'midi-in');
  const summary = el('div', 'midi-sum');
  summary.setAttribute('role', 'status');
  const go = button('', () => accept(), { className: 'btn accent big', key: 'mi-go' });
  go.append(el('span'));
  const d = dialog(`Traer «${name.slice(0, 50)}»`, body, { className: 'wide midi-dialog' });

  const options = () => ({ rows, at: state.mode === 'add' ? (state.bar - 1) * STEPS_PER_BAR : 0, tempo: state.tempo, markers: state.markers, key: state.mode === 'new' });
  const target = () => (state.mode === 'add' ? app.cloneProject() : songFor(midi, name));

  function measure() {
    const p = target();
    const r = importMidi(p, midi, options());
    const { what, know } = describeImport(r);
    const last = what.pop();
    summary.replaceChildren(el('p', 'midi-what', r.tracks ? `Entran ${what.join(', ')} y ${last}.` : r.homeless ? 'No entra nada: ya usas los 26 patrones.' : 'Elige al menos una pista.'), ...(know.length ? [el('ul', '', ...know.map((x) => el('li', '', x)))] : []));
    go.disabled = !r.tracks;
    go.lastChild.textContent = state.mode === 'add' ? 'Añadir a la canción' : 'Crear la canción';
    return r;
  }

  async function accept() {
    const r = measure();
    if (!r.tracks) return;
    d.close();
    const count = `${r.tracks} ${r.tracks === 1 ? 'pista' : 'pistas'} y ${r.notes.toLocaleString('es')} notas`;
    if (state.mode === 'add') {
      app.commit('Añadir un MIDI', (p) => {
        const known = new Set(p.clips.map((c) => c.id));
        importMidi(p, midi, options());
        const fresh = p.clips.filter((c) => !known.has(c.id));
        app.sel.clips = new Set(fresh.map((c) => c.id));
        app.sel.track = fresh[0]?.track ?? app.sel.track;
      });
      return app.status(`«${name}» añadida desde el compás ${state.bar}: ${count}. Ctrl + Z lo deshace.`, 'good');
    }
    const p = target();
    importMidi(p, midi, options());
    await app.openProject(normalizeProject(p), `«${p.name}» creada: ${count}. La canción anterior sigue en «Mis canciones».`, { label: 'Traer un MIDI' });
    app.refresh();
    requestAnimationFrame(() => requestAnimationFrame(() => app.run.zoomFit()));
  }

  function rowNode(row) {
    const art = el('span', 'midi-art', trackArt(KINDS[row.kind].icon, 28));
    const box = checkbox({ label: row.name, checked: row.on, key: `mi-on:${row.id}`, onChange: (v) => { row.on = v; line.classList.toggle('off', !v); all.checked = rows.every((x) => x.on); measure(); } });
    const line = el('div', `midi-row${row.on ? '' : ' off'}`, box, art,
      select({ label: `Instrumento de ${row.name}`, hideLabel: true, options: KIND_IDS.filter((k) => KINDS[k].type === row.type).map((k) => [k, KINDS[k].name]), value: row.kind, key: `mi-kind:${row.id}`, onChange: (v) => { row.kind = v; art.replaceChildren(trackArt(KINDS[v].icon, 28)); measure(); } }),
      el('span', 'midi-count', `${row.notes.length.toLocaleString('es')} ${row.type === 'drum' ? 'golpes' : 'notas'}`));
    return line;
  }

  let all = null;
  function draw() {
    const file = [`${rows.length} ${rows.length === 1 ? 'instrumento' : 'instrumentos'}`, `${(midi.tempos[0]?.bpm ?? 120).toLocaleString('es', { maximumFractionDigits: 1 })} BPM`, midi.markers.length && `${midi.markers.length} ${midi.markers.length === 1 ? 'marcador' : 'marcadores'}`].filter(Boolean).join(' · ');
    const every = checkbox({ label: 'Todas', checked: rows.every((r) => r.on), key: 'mi-all', onChange: (v) => { rows.forEach((r) => { r.on = v; }); draw(); body.querySelector('[data-key="mi-all"]').focus(); } });
    all = every.querySelector('input');
    const add = state.mode === 'add';
    body.replaceChildren(
      el('div', 'midi-top',
        segmented([['new', 'Canción nueva'], ['add', 'Añadir a esta canción']], state.mode, (v) => { state.mode = v; state.tempo = v === 'new'; state.markers = v === 'new'; draw(); body.querySelector('.segmented [aria-pressed="true"]').focus(); }, 'Dónde va'),
        add && textField({ label: 'Desde el compás', className: 'inline midi-bar', value: String(state.bar), maxLength: 3, key: 'mi-bar', onChange: (v) => { state.bar = Math.round(clamp(v, 1, MAX_SONG_STEPS / STEPS_PER_BAR, state.bar)); draw(); } }),
        el('span', 'spacer'), el('span', 'muted', file)),
      el('div', 'midi-rows', el('div', 'midi-row midi-all', every, el('span'), el('span', 'muted', 'Suena con'), el('span')), ...rows.map(rowNode)),
      el('div', 'row-wrap',
        checkbox({ label: add ? 'Usar el tempo del archivo en toda la canción' : 'Usar su tempo', checked: state.tempo, key: 'mi-tempo', onChange: (v) => { state.tempo = v; measure(); } }),
        midi.markers.length > 0 && checkbox({ label: 'Crear secciones con sus marcadores', checked: state.markers, key: 'mi-marks', onChange: (v) => { state.markers = v; measure(); } })),
      summary,
      el('div', 'row-wrap midi-foot', el('span', 'spacer'), button('Cancelar', () => d.close(), { className: 'btn big' }), go));
    measure();
  }
  draw();
  go.focus({ preventScroll: true });
}
