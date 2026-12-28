// Dialogs: export, command palette, settings, shortcuts, versions, and saving the song as a file.
import { ACTIONS, comboOf, comboProblem, comboText, keyFor } from '../actions.js';
import { musicXml } from '../export-score.js';
import { exportDawProject, exportMidiTracks, exportMix, exportPackage, exportReaper, exportStems, fileBase, lyricSheet, MIX_FORMATS, mixAdvice } from '../exporting.js';
import { projectToMidi } from '../midifile.js';
import { normalizeProject, songSeconds, songSteps } from '../project.js';
import { packSong } from '../songfile.js';
import { getVersion, listVersions } from '../store.js';
import { clock, slug } from '../util.js';
import { makeZip } from '../zip.js';
import { FORMATS } from '../audio/formats.js';
import { soundChoices } from './sound-choices.js';
import { button, checkbox, dialog, el, fmt, segmented, select, slider } from './controls.js';
import { download, megabytes } from './files.js';
import { coverThumb } from './cover-thumb.js';
import { icon } from './icons.js';
import { compareVersion } from './compare.js';
import { VERSION } from './news.js';

export async function saveSongFile(app) {
  try {
    const { blob, takes, missing } = await packSong(app.project);
    download(blob, `${slug(app.project.name)}.novadaw`);
    await app.version('Guardada en un archivo', { auto: false });
    app.status(`Guardada en ${slug(app.project.name)}.novadaw (${megabytes(blob.size)}${takes ? `, con ${takes} ${takes === 1 ? 'toma' : 'tomas'}` : ''}). Está en tu carpeta de descargas.${missing.length ? ` Faltaban ${missing.length} tomas en este navegador.` : ''}`, missing.length ? 'warn' : 'good');
  } catch (err) {
    app.status(`No se pudo crear el archivo: ${err.message}`, 'bad');
  }
}

// ---------- export ----------

const minus = (v) => (Number.isFinite(v) ? v.toFixed(1).replace('-', '−') : '−∞');

export function exportDialog(app) {
  const p = app.project;
  const hasSong = songSteps(p) > 0;
  const state = { range: hasSong ? 'song' : 'pattern', busy: false };
  const body = el('div', 'export');
  const bar = el('progress');
  bar.max = 1;
  bar.setAttribute('aria-label', 'Progreso de la exportación');
  const text = el('p', 'export-status');
  text.setAttribute('role', 'status');
  const report = el('div', 'export-report');
  const d = dialog('Exportar', body, { className: 'wide' });

  const options = () => ({ mode: state.range === 'pattern' ? 'pattern' : 'song', range: state.range === 'loop' ? { start: p.loop.start, end: p.loop.end } : null, buffers: app.buffers, onProgress: (x) => { bar.value = x; } });

  async function work(label, fn) {
    if (state.busy) return;
    if (app.playing) app.stop();
    state.busy = true;
    draw();
    text.textContent = `${label}…`;
    bar.value = 0;
    report.replaceChildren();
    const from = performance.now();
    try {
      const done = await fn();
      text.textContent = `${done} Tardó ${((performance.now() - from) / 1000).toFixed(0)} s. Está en tu carpeta de descargas.`;
      app.status(done, 'good');
    } catch (err) {
      text.textContent = `No se pudo exportar: ${err.message}`;
    }
    state.busy = false;
    draw();
  }

  function finished() {
    if (!app.project.done.export) app.commit('Marcar como exportada', (q) => { q.done.export = true; });
  }

  const mix = () => work('Mezclando', async () => {
    const r = await exportMix(p, { ...options(), ...soundChoices.read(app, app.ui.exportFormat), format: app.ui.exportFormat });
    const name = `${fileBase(p)}${state.range === 'song' ? '' : state.range === 'loop' ? '-bucle' : `-patron-${p.currentPattern}`}.${r.ext}`;
    download(r.bytes, name, r.type);
    report.replaceChildren(
      el('dl', 'facts', el('dt', '', 'Volumen percibido'), el('dd', '', `${minus(r.report.lufs)} LUFS`), el('dt', '', 'Pico'), el('dd', '', `${minus(r.report.peakDb)} dB`), el('dt', '', 'Duración'), el('dd', '', clock(r.seconds))),
      el('p', '', mixAdvice(r.report)),
      r.turnedDown ? el('p', 'muted', `Bajé el volumen ${minus(-r.turnedDown)} dB en esta copia: al comprimir, los picos crecen y podrían chasquear.`) : '',
      state.range === 'song' ? button('Ver cómo sonará en cada plataforma', () => { d.close(); app.run.loudness(); }, { className: 'btn small', icon: 'wave', key: 'export-loudness' }) : '');
    if (state.range === 'song') finished();
    return `${name}, ${megabytes(r.bytes.byteLength)}.`;
  });
  const stems = () => work('Separando pistas', async () => {
    const files = await exportStems(p, { ...options(), ...soundChoices.read(app, app.ui.exportStems), format: app.ui.exportStems });
    const blob = makeZip(files);
    download(blob, `${fileBase(p)}-pistas.zip`);
    return `${files.length} pistas en un zip, ${megabytes(blob.size)}.`;
  });
  const pack = () => work('Preparando el paquete', async () => {
    const r = await exportPackage(p, options());
    download(r.blob, `${fileBase(p)}-para-otro-daw.zip`);
    finished();
    return `Paquete con ${r.stems} pistas, MIDI, mezcla y guía, ${megabytes(r.blob.size)}.`;
  });

  const dawproject = () => work('Preparando el proyecto', async () => {
    const r = await exportDawProject(p, { ...options(), version: VERSION });
    download(r.blob, `${fileBase(p)}.dawproject`);
    finished();
    return `Proyecto con ${r.stems} pistas de audio y sus notas, ${megabytes(r.blob.size)}. En Cubase, crea antes un proyecto vacío a ${p.bpm} BPM y ve a Archivo > Importar > DAWproject.`;
  });

  const reaper = () => work('Preparando el proyecto', async () => {
    const r = await exportReaper(p, options());
    download(r.blob, `${fileBase(p)}-reaper.zip`);
    finished();
    return `Proyecto con ${r.stems} pistas de audio y sus notas, ${megabytes(r.blob.size)}. Descomprime el zip y abre el .rpp.`;
  });
  const quick = (fn) => { try { text.textContent = fn(); } catch (err) { text.textContent = `No se pudo exportar: ${err.message}`; } };

  function draw() {
    const card = (name, title, desc, action, fn, disabled) => el('div', 'export-row', icon(name, 24), el('div', '', el('h3', '', title), el('p', 'muted', desc)), button(action, fn, { className: 'btn', disabled: state.busy || disabled, key: `exp:${name}` }));
    body.replaceChildren(
      el('div', 'row-wrap',
        segmented([hasSong && ['song', `Canción (${clock(songSeconds(p))})`], hasSong && ['loop', 'Solo el bucle'], ['pattern', `Patrón ${p.currentPattern}`]].filter(Boolean), state.range, (v) => { state.range = v; draw(); }, 'Qué exportar'),
        el('span', 'spacer'), button('Convertir audio suelto', () => { d.close(); app.run.convert(); }, { className: 'btn small', icon: 'wave', key: 'exp:convert' })),
      el('h3', 'export-group', 'Para escuchar y compartir'),
      (() => {
        const chosen = MIX_FORMATS.find(([id]) => id === app.ui.exportFormat) ?? MIX_FORMATS[0];
        const row = card('wave', 'Mezcla final', chosen[2] + (p.cover ? ' Lleva dentro la carátula, el título y el artista.' : ''), `Exportar ${chosen[0] === 'light' ? 'ligero' : chosen[1]}`, mix);
        row.children[1].append(segmented(MIX_FORMATS.map(([id, name]) => [id, name]), chosen[0], (v) => { app.ui.exportFormat = v; app.saveUi(); draw(); body.querySelector(`[data-key="seg:Formato de la mezcla:${v}"]`)?.focus(); }, 'Formato de la mezcla'), soundChoices(app, chosen[0], draw, 'exp'));
        row.classList.add('has-formats');
        return row;
      })(),
      el('div', 'export-row', p.cover ? coverThumb(p.cover) : icon('image', 24), el('div', '', el('h3', '', 'Carátula'), el('p', 'muted', 'Imagen para tiendas y redes hecha a partir de tu canción, también animada.')), button(p.cover ? 'Abrir la carátula' : 'Crear carátula', () => { d.close(); app.run.cover(); }, { className: 'btn', disabled: state.busy, key: 'exp:cover' })),
      (() => {
        const row = card('faders', 'Una pista por archivo', 'Todas empiezan en el mismo punto y van sin el máster. Usan la calidad elegida arriba.', 'Exportar pistas', stems, state.range === 'pattern' || !hasSong);
        row.children[1].append(segmented(FORMATS.filter(([id]) => id !== 'light').map(([id, name]) => [id, name]), app.ui.exportStems, (v) => { app.ui.exportStems = v; app.saveUi(); draw(); body.querySelector(`[data-key="seg:Formato de las pistas:${v}"]`)?.focus(); }, 'Formato de las pistas'));
        row.classList.add('has-formats');
        return row;
      })(),
      el('h3', 'export-group', 'Para seguir en otro programa'),
      card('route', 'Abrir en Cubase, Studio One o Bitwig', 'Un archivo DAWproject con el tempo, las secciones, cada pista en su sitio y sus notas en una pista silenciada.', 'Crear proyecto', dawproject, state.range !== 'song'),
      card('share', 'Seguir en FL Studio o a mano', 'Pistas, MIDI con marcadores, mezcla de referencia, letra y una guía de importación.', 'Crear paquete', pack, state.range !== 'song'),
      card('route', 'Abrir en REAPER', 'Un zip con el proyecto .rpp: cada pista en su sitio, sus notas en una pista silenciada y las secciones como regiones.', 'Crear proyecto', reaper, state.range !== 'song'),
      el('h3', 'export-group', 'Notas y letra'),
      (() => {
        const row = card('keys', 'Solo MIDI', `Notas, tempo, tonalidad, marcadores y letra.${p.tracks.some((t) => t.tuning) ? ' La afinación de cada pista viaja con la rueda de tono.' : ''}`, 'Exportar MIDI', () => { download(projectToMidi(p, songSteps(p)), `${fileBase(p)}.mid`, 'audio/midi'); text.textContent = 'MIDI guardado en tu carpeta de descargas.'; }, !hasSong);
        row.children[1].append(button('Un MIDI por pista', () => quick(() => { const r = exportMidiTracks(p); download(r.blob, `${fileBase(p)}-midi.zip`); return `${r.count} archivos MIDI en un zip, en tu carpeta de descargas.`; }), { className: 'btn small', disabled: state.busy || !hasSong, key: 'exp:midi-tracks' }));
        return row;
      })(),
      card('pencil', 'Partitura', 'MusicXML para MuseScore, Sibelius, Dorico o Guitar Pro: un pentagrama por instrumento, acordes, secciones y letra.', 'Exportar partitura', () => quick(() => { download(musicXml(p), `${fileBase(p)}.musicxml`, 'application/vnd.recordare.musicxml+xml'); return 'Partitura guardada en tu carpeta de descargas.'; }), !hasSong),
      card('lyrics', 'Letra', 'Texto con las secciones, en UTF-8 (español, inglés o hebreo).', 'Exportar letra', () => { download(`\ufeff${lyricSheet(p).replace(/\n/g, '\r\n')}`, `${slug(p.name)}-letra.txt`, 'text/plain;charset=utf-8'); text.textContent = 'Letra guardada en tu carpeta de descargas.'; }, !lyricSheet(p)),
      state.busy ? bar : '', text, report);
  }
  draw();
  return d;
}

// ---------- shortcuts ----------

export function shortcutsDialog(app) {
  const body = el('div', 'shortcuts');
  dialog('Atajos de teclado', body, { className: 'wide' });
  let waiting = null;
  let problem = '';
  function listen(e) {
    const combo = comboOf(e);
    if (!combo) return;
    e.preventDefault();
    e.stopPropagation();
    if (combo !== 'Escape') {
      const taken = ACTIONS.find((a) => a.id !== waiting && keyFor(app.ui, a.id) === combo);
      problem = comboProblem(combo) ?? (taken ? `${comboText(combo)} ya es «${taken.name}». Cambia ese primero.` : '');
      if (!problem) { app.ui.keys[waiting] = combo; app.saveUi(); app.refresh(); }
    }
    const back = waiting;
    waiting = null;
    draw();
    body.querySelector(`[data-key="sc:${back}"]`)?.focus();
  }
  const draw = () => {
    const groups = Map.groupBy(ACTIONS, (a) => a.group);
    const alert = el('p', 'shortcut-problem', problem);
    alert.setAttribute('role', 'alert');
    body.replaceChildren(
      el('p', 'muted', 'Pulsa un atajo para cambiarlo. Funcionan igual con el teclado en hebreo. Las dos filas centrales de letras tocan notas.'), alert,
      el('div', 'shortcut-groups', ...[...groups].map(([name, list]) => el('section', '', el('h3', '', name), ...list.map((a) => {
        const on = waiting === a.id;
        const b = button(on ? 'Pulsa las teclas…' : comboText(keyFor(app.ui, a.id)) || 'Sin atajo', () => { waiting = a.id; problem = ''; draw(); body.querySelector(`[data-key="sc:${a.id}"]`).focus(); }, { className: `key${on ? ' waiting' : ''}`, key: `sc:${a.id}`, label: `${a.name}: ${comboText(keyFor(app.ui, a.id)) || 'sin atajo'}. Cambiar` });
        if (on) { b.addEventListener('keydown', listen); b.addEventListener('blur', () => { if (waiting === a.id) { waiting = null; draw(); } }); }
        return el('div', 'shortcut', el('span', '', a.name), b);
      })))),
      button('Volver a los de fábrica', () => { app.ui.keys = {}; app.saveUi(); app.refresh(); problem = ''; draw(); }, { className: 'btn small', disabled: !Object.keys(app.ui.keys).length }));
  };
  draw();
}

// ---------- versions ----------

const when = (at) => new Date(at).toLocaleString('es', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

export async function versionsDialog(app) {
  const body = el('div', 'versions', el('p', 'muted', 'Cargando…'));
  const d = dialog('Versiones de esta canción', body, { className: 'wide' });
  const draw = async () => {
    const list = await listVersions(app.project.id);
    const name = document.createElement('input');
    Object.assign(name, { type: 'text', className: 'text', maxLength: 60, placeholder: 'Antes de cambiar el coro' });
    name.setAttribute('aria-label', 'Nombre de la versión');
    body.replaceChildren(
      el('form', 'row-wrap', name, button('Guardar versión ahora', async () => { await app.version(name.value.trim() || 'Guardada a mano', { auto: false }); draw(); }, { className: 'btn accent', icon: 'plus' })),
      list.length ? el('div', 'version-list', ...list.map((v) => el('div', `version${v.auto ? '' : ' named'}`,
        el('div', '', el('strong', '', v.reason), el('span', 'muted', `${when(v.at)} · ${v.tracks} pistas, ${v.sections} secciones, ${v.clips} clips`)),
        button('Comparar', async () => { d.close(); compareVersion(app, await getVersion(v.n), when(v.at)); }, { className: 'btn small', icon: 'copy', key: `compare:${v.n}` }),
        button('Recuperar', async () => {
          const full = await getVersion(v.n);
          d.close();
          await app.openProject(normalizeProject(full.project), `Recuperada la versión del ${when(v.at)}. Ctrl + Z vuelve a la de antes.`, { label: 'Recuperar una versión' });
        }, { className: 'btn small' }))))
        : el('p', '', 'Todavía no hay versiones. Se crea una sola cada pocos minutos de trabajo, o cuando tú quieras.'));
    body.querySelector('form').addEventListener('submit', (e) => { e.preventDefault(); body.querySelector('form button').click(); });
  };
  await draw().catch((err) => body.replaceChildren(el('p', '', `No se pueden leer las versiones: ${err.message}`)));
}
