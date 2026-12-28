// Dialog to open a project of another program: what would play each track, the audio files it
// asks for, and an honest report. The report comes from a trial run, so it says what will happen.
import { AUDIO_ACCEPT, decodeSound } from '../audio/decode.js';
import { songRows, songFiles, matchFiles, buildSong } from '../import/to-project.js';
import { describeProject, reportText } from '../import/report.js';
import { baseName } from '../import/neutral.js';
import { openMusic, PROJECT_ACCEPT } from '../import/open.js';
import { midiDialog } from './midi-import.js';
import { normalizeProject } from '../project.js';
import { newTakeId, putTake, takeToBuffer } from '../store.js';
import { KIND_IDS, KINDS } from '../tracks.js';
import { button, checkbox, dialog, el, select, textField } from './controls.js';
import { download, filePicker } from './files.js';
import { trackArt } from './icons.js';

const MAX_AUDIO = 300 * 1048576;
let reading = false; // one project at a time

/** Open the file picker of the browser. */
export function pickProject(app) {
  const input = document.createElement('input');
  Object.assign(input, { type: 'file', accept: PROJECT_ACCEPT });
  input.addEventListener('change', () => { if (input.files[0]) projectDialog(app, input.files[0]); });
  input.click();
}

/** @param {{ onOpen?: () => void, onError?: (text: string) => void }} o what to do when the song opens or cannot be read */
export async function projectDialog(app, file, { onOpen, onError = (text) => app.status(text, 'bad') } = {}) {
  if (reading || document.querySelector('.project-dialog[open]')) return;
  reading = true;
  let song;
  try {
    app.status(`Leyendo «${file.name}»…`);
    const found = await openMusic(new Uint8Array(await file.arrayBuffer()), file.name);
    if (found.midi) { onOpen?.(); app.status(''); return midiDialog(app, file, { music: found.midi }); }
    song = found.song;
  } catch (err) {
    return onError(err.message);
  } finally {
    reading = false;
  }
  const name = song.name || file.name.replace(/\.\w+$/, '');
  const rows = songRows(song);
  const files = songFiles(song);
  const takes = new Map(); // key of the file → take ready to be stored
  const state = { bpm: song.bpm ? null : 130, note: '' };
  const body = el('div', 'pi');
  const summary = el('div', 'pi-report');
  const headline = el('p', 'pi-head');
  headline.setAttribute('role', 'status');
  const audio = el('div', 'pi-audio');
  const go = button('Abrir la canción', () => accept(), { className: 'btn accent big', key: 'pi-go' });
  const d = dialog(`Abrir «${name.slice(0, 60)}»`, body, { className: 'wide project-dialog' });

  const known = () => new Map([...takes].map(([key, t]) => [key, t.take]));
  const build = () => buildSong(song, { rows, bpm: state.bpm, takes: known(), name });

  function measure() {
    const { report } = build();
    if (state.own) { for (const f of report.files) f.found = true; report.audioOut = 0; } // they are on their way
    const { head, came, changed, missing } = describeProject(report);
    headline.textContent = head || 'El proyecto está vacío.';
    const part = (title, tone, lines) => lines.length > 0 && el('section', `pi-part ${tone}`, el('h3', '', title), el('ul', '', ...lines.map((x) => el('li', '', x))));
    summary.replaceChildren(...[part('Qué entra', 'good', came), part('Qué cambia', 'warn', changed), part('Qué falta', 'bad', missing)].filter(Boolean));
    return report;
  }

  async function accept() {
    go.disabled = true;
    const { project, report } = build();
    const used = new Set(project.pool.map((x) => x.id));
    try {
      for (const { take, data } of takes.values()) if (used.has(take.id)) {
        await putTake(take.id, data);
        app.buffers.set(take.id, takeToBuffer(data));
      }
    } catch {
      go.disabled = false;
      return app.status('No queda espacio en el navegador para esos audios. Libera sitio o abre la canción sin ellos.', 'bad');
    }
    d.close();
    onOpen?.();
    const waiting = report.files.filter((f) => !f.found).length;
    await app.openProject(normalizeProject(project), `«${project.name}» abierta: ${describeProject(report).head}.${waiting ? ` ${waiting === 1 ? 'Falta un audio' : `Faltan ${waiting} audios`}.` : ''} La canción anterior sigue en «Mis canciones».`, { label: `Abrir un proyecto de ${song.app}` });
    app.refresh();
    requestAnimationFrame(() => requestAnimationFrame(() => app.run.zoomFit()));
  }

  /** Sounds that came inside the same file: nobody has to look for them. */
  async function bringOwn() {
    const wanted = [];
    for (const [name, open] of song.media) {
      const short = baseName(name);
      if (matchFiles(files, [{ name: short }]).size) wanted.push(new File([await open()], short));
    }
    if (!wanted.length || !d.node.isConnected) return;
    state.own = true;
    go.disabled = true;
    measure();
    await bring(wanted);
    state.own = false;
    go.disabled = false;
    if (!d.node.isConnected) return;
    drawAudio();
    measure();
    go.focus({ preventScroll: true });
  }

  /** Decode the picked files the project asks for; the rest are ignored. */
  async function bring(picked) {
    const pairs = matchFiles(files, picked);
    let done = 0;
    const failed = [];
    const { ctx } = app.ensureAudio();
    for (const [key, f] of pairs) {
      state.note = `Leyendo ${done + failed.length + 1} de ${pairs.size}…`;
      drawAudio();
      try {
        if (f.size > MAX_AUDIO) throw new Error('size');
        const sound = await decodeSound(ctx, f);
        const channels = Array.from({ length: Math.min(2, sound.numberOfChannels) }, (_, c) => sound.getChannelData(c).slice());
        const take = { id: newTakeId(), name: f.name.replace(/\.\w+$/, '').slice(0, 60), seconds: channels[0].length / sound.sampleRate };
        takes.set(key, { take, data: { sampleRate: sound.sampleRate, channels, name: take.name, createdAt: Date.now() } });
        done += 1;
      } catch {
        failed.push(f.name);
      }
    }
    if (!d.node.isConnected) return;
    state.note = [
      done ? `${done === 1 ? 'Un audio encontrado' : `${done} audios encontrados`}.` : pairs.size ? '' : 'Ninguno de esos archivos se llama como los que busca el proyecto.',
      failed.length && `No se pudo leer ${failed.slice(0, 3).map((x) => `«${x}»`).join(', ')}. Conviértelo a WAV, conserva el nombre y vuelve a elegirlo.`,
    ].filter(Boolean).join(' ');
    drawAudio();
    measure();
  }

  function drawAudio() {
    const left = files.filter((f) => !takes.has(f.key));
    const folder = filePicker('Buscar en una carpeta', bring, { multiple: true, className: 'btn', key: 'pi-folder' });
    folder.querySelector('input').webkitdirectory = true;
    const note = el('p', 'hint', state.note);
    note.setAttribute('role', 'status');
    audio.replaceChildren(...[
      el('div', 'pi-line', el('h3', '', state.own ? 'Preparando los audios que venían dentro' : left.length ? `Audios que faltan: ${left.length} de ${files.length}` : 'Audios: están todos'),
        el('span', 'spacer'), filePicker('Elegir archivos', bring, { accept: AUDIO_ACCEPT, multiple: true, className: 'btn', key: 'pi-files' }), folder),
      left.length > 0 && !state.own && el('p', 'hint', 'El navegador no puede entrar solo en tu disco. Elige los archivos o su carpeta y los reconozco por el nombre.'),
      note,
      left.length > 0 && !state.own && Object.assign(el('ul', 'pi-files', ...left.slice(0, 60).map((f) => {
        const li = el('li', '', el('span', 'pi-file', f.file), el('span', 'muted', f.sampler ? 'sonido de un canal' : f.uses === 1 ? '1 clip' : `${f.uses} clips`));
        li.title = f.path;
        return li;
      }), left.length > 60 && el('li', 'muted', `y ${left.length - 60} más, en el informe`)), { tabIndex: 0 }),
    ].filter(Boolean));
  }

  function rowNode(row) {
    const audible = row.type === 'audio';
    const art = el('span', 'midi-art', trackArt(KINDS[row.kind === 'kit' ? 'kick' : row.kind].icon, 28));
    const kinds = [...(row.channel.kit || row.type === 'kit' ? [['kit', 'Batería: una pista por pieza']] : []), ...KIND_IDS.filter((k) => (KINDS[k].type === 'audio') === audible).map((k) => [k, KINDS[k].name])];
    const was = row.channel.plugin || row.channel.file.split(/[\\/]/).at(-1);
    const line = el('div', `pi-row${row.on ? '' : ' off'}`,
      checkbox({ label: row.name, checked: row.on, key: `pi-on:${row.id}`, onChange: (v) => { row.on = v; line.classList.toggle('off', !v); measure(); } }),
      el('span', 'pi-was', was || ''), art,
      select({ label: `Instrumento de ${row.name}`, hideLabel: true, options: kinds, value: row.kind, key: `pi-kind:${row.id}`, onChange: (v) => {
        Object.assign(row, { kind: v, preset: null, sure: true, type: v === 'kit' ? 'kit' : KINDS[v].type });
        art.replaceChildren(trackArt(KINDS[v === 'kit' ? 'kick' : v].icon, 28));
        measure();
      } }),
      el('span', 'midi-count', audible ? 'audio' : row.notes.toLocaleString('es')));
    if (was) line.querySelector('.pi-was').title = was;
    return line;
  }

  const tempo = textField({ label: song.bpm ? 'Tempo' : 'Tempo (el archivo lo oculta)', className: 'inline pi-bpm', value: String(state.bpm ?? Math.round(song.bpm)), maxLength: 3, key: 'pi-bpm', onChange: (v) => {
    const bpm = Math.round(Number(v));
    if (bpm >= 40 && bpm <= 220) state.bpm = bpm;
    tempo.querySelector('input').value = String(state.bpm ?? Math.round(song.bpm));
    measure();
  } });
  const every = checkbox({ label: 'Pista', checked: true, key: 'pi-all', onChange: (v) => { for (const box of list.querySelectorAll('.pi-row:not(.pi-top) input[type="checkbox"]')) if (box.checked !== v) box.click(); } });
  const list = el('div', 'pi-rows', el('div', 'pi-row pi-top', every, el('span', 'pi-was', 'Sonaba con'), el('span'), el('span', 'muted', 'Suena con'), el('span', 'midi-count', 'Notas')), ...rows.map(rowNode));
  body.replaceChildren(...[
    el('div', 'pi-line', headline, el('span', 'spacer'), tempo),
    rows.length > 0 && list,
    files.length > 0 && audio,
    summary,
    el('div', 'row-wrap pi-foot', button('Guardar el informe', () => download(`\ufeff${reportText(build().report, name)}`, `Importación de ${name}.txt`.replace(/[\\/:*?"<>|]/g, '-'), 'text/plain;charset=utf-8'), { className: 'btn', icon: 'save', key: 'pi-save' }), el('span', 'spacer'), button('Cancelar', () => d.close(), { className: 'btn big' }), go),
  ].filter(Boolean));
  if (files.length) drawAudio();
  measure();
  app.status('');
  if (song.media?.size) bringOwn();
  go.focus({ preventScroll: true });
}
