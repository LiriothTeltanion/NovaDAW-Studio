// Turn sound files into another format without touching the song. Everything happens on this computer.
import { AUDIO_ACCEPT, decodeSound, FORMAT_LIST } from '../audio/decode.js';
import { encodeSound, FORMATS } from '../audio/formats.js';
import { makeZip } from '../zip.js';
import { button, dialog, el, segmented } from './controls.js';
import { soundChoices } from './sound-choices.js';
import { download, filePicker, megabytes } from './files.js';

const MOST = 400 * 1048576;

export function convertDialog(app, first = []) {
  const body = el('div', 'export convert');
  const list = el('ul', 'convert-list');
  const status = el('p', 'export-status');
  status.setAttribute('role', 'status');
  const bar = el('progress');
  bar.max = 1;
  const state = { files: [], busy: false, format: 'mp3' };
  const d = dialog('Convertir audio', body, { className: 'wide' });

  function add(files) {
    state.files.push(...files.map((file) => ({ file, note: megabytes(file.size) })));
    draw();
  }

  async function go() {
    state.busy = true;
    draw();
    const made = [];
    const ctx = new OfflineAudioContext(2, 1, 48000);
    for (const [i, x] of state.files.entries()) {
      status.textContent = `Convirtiendo ${i + 1} de ${state.files.length}…`;
      try {
        if (x.file.size > MOST) throw new Error('Pesa más de 400 MB.');
        const audio = await decodeSound(ctx, x.file);
        const channels = Array.from({ length: Math.min(2, audio.numberOfChannels) }, (_, c) => audio.getChannelData(c));
        const r = await encodeSound(channels, audio.sampleRate, { ...soundChoices.read(app, state.format), format: state.format, normalize: false, onProgress: (p) => { bar.value = (i + p) / state.files.length; } });
        let name = `${x.file.name.replace(/\.\w+$/, '')}.${r.ext}`;
        for (let n = 2; made.some((m) => m.name === name); n++) name = name.replace(/( \d+)?\.(\w+)$/, ` ${n}.$2`);
        made.push({ name, data: r.bytes, type: r.type });
        x.note = `${megabytes(x.file.size)} → ${megabytes(r.bytes.byteLength)}`;
        x.bad = false;
      } catch (err) { x.note = err.message; x.bad = true; }
      if (!d.node.isConnected) return;
      bar.value = (i + 1) / state.files.length;
      drawList();
    }
    if (made.length === 1) download(made[0].data, made[0].name, made[0].type);
    if (made.length > 1) download(makeZip(made), 'audio-convertido.zip');
    const failed = state.files.length - made.length;
    status.textContent = `${made.length === 1 ? 'Un archivo convertido' : `${made.length} archivos convertidos`}. ${made.length ? `Está${made.length > 1 ? 'n en un zip' : ''} en tu carpeta de descargas.` : ''}${failed ? ` ${failed === 1 ? 'Uno no se pudo leer' : `${failed} no se pudieron leer`}; al lado pone por qué.` : ''}`;
    state.busy = false;
    draw();
  }

  function drawList() {
    list.replaceChildren(...state.files.map((x, i) => {
      const line = el('li', x.bad ? 'bad' : '', el('strong', '', x.file.name), el('span', 'muted', x.note));
      if (!state.busy) line.append(button('Quitar', () => { state.files.splice(i, 1); draw(); }, { className: 'btn small', label: `Quitar ${x.file.name}` }));
      return line;
    }));
  }

  function draw() {
    drawList();
    const chosen = FORMATS.find(([id]) => id === state.format);
    body.replaceChildren(
      el('p', 'muted', `Lee ${FORMAT_LIST}. Nada sale de este equipo.`),
      el('div', 'row-wrap', filePicker('Elegir archivos', add, { accept: AUDIO_ACCEPT, multiple: true, className: 'btn', key: 'cv-files' }), state.files.length > 1 && !state.busy && button('Vaciar', () => { state.files = []; draw(); }, { className: 'btn small' })),
      list,
      el('div', 'convert-to', el('div', 'has-formats', el('h3', '', 'Convertir en'), el('p', 'muted', chosen[2]),
        segmented(FORMATS.map(([id, name]) => [id, name]), state.format, (v) => { state.format = v; draw(); body.querySelector(`[data-key="seg:Formato de salida:${v}"]`)?.focus(); }, 'Formato de salida'),
        soundChoices(app, state.format, draw, 'cv')),
      button(state.busy ? 'Convirtiendo…' : 'Convertir', go, { className: 'btn accent big', icon: 'share', disabled: state.busy || !state.files.length, key: 'cv-go' })),
      state.busy ? bar : '', status);
  }
  body.addEventListener('dragover', (e) => { if (e.dataTransfer.types.includes('Files')) e.preventDefault(); });
  body.addEventListener('drop', (e) => { e.preventDefault(); e.stopPropagation(); if (!state.busy) add([...e.dataTransfer.files]); });
  draw();
  if (first.length) add([...first]);
  return d;
}
