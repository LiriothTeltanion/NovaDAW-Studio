// Dialogs: export, command palette, settings, shortcuts, versions, and saving the song as a file.
import { ACTIONS, comboOf, comboProblem, comboText, keyFor } from '../actions.js';
import { exportDawProject, exportMix, exportPackage, exportStems, fileBase, lyricSheet, mixAdvice } from '../exporting.js';
import { projectToMidi } from '../midifile.js';
import { normalizeProject, songSeconds, songSteps } from '../project.js';
import { packSong } from '../songfile.js';
import { getVersion, listVersions } from '../store.js';
import { trackLook } from '../tracks.js';
import { clock, slug } from '../util.js';
import { makeZip } from '../zip.js';
import { button, checkbox, dialog, el, fmt, segmented, select, slider } from './controls.js';
import { download, megabytes } from './files.js';
import { icon } from './icons.js';
import { compareVersion } from './compare.js';
import { VERSION } from './news.js';
import { ACCENTS, DENSITIES, THEMES } from './theme.js';
import { STYLES } from '../styles.js';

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
    const bits = app.ui.exportBits;
    const r = await exportMix(p, { ...options(), bits });
    const name = `${fileBase(p)}${state.range === 'song' ? '' : state.range === 'loop' ? '-bucle' : `-patron-${p.currentPattern}`}.wav`;
    download(r.bytes, name, 'audio/wav');
    report.replaceChildren(
      el('dl', 'facts', el('dt', '', 'Volumen percibido'), el('dd', '', `${minus(r.report.lufs)} LUFS`), el('dt', '', 'Pico'), el('dd', '', `${minus(r.report.peakDb)} dB`), el('dt', '', 'Duración'), el('dd', '', clock(r.seconds))),
      el('p', '', mixAdvice(r.report)));
    if (state.range === 'song') finished();
    return `${name}, ${megabytes(r.bytes.byteLength)}.`;
  });
  const stems = () => work('Separando pistas', async () => {
    const files = await exportStems(p, options());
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

  function draw() {
    const card = (name, title, desc, action, fn, disabled) => el('div', 'export-row', icon(name, 24), el('div', '', el('h3', '', title), el('p', 'muted', desc)), button(action, fn, { className: 'btn', disabled: state.busy || disabled, key: `exp:${name}` }));
    body.replaceChildren(
      el('div', 'row-wrap',
        segmented([hasSong && ['song', `Canción (${clock(songSeconds(p))})`], hasSong && ['loop', 'Solo el bucle'], ['pattern', `Patrón ${p.currentPattern}`]].filter(Boolean), state.range, (v) => { state.range = v; draw(); }, 'Qué exportar'),
        select({ label: 'Calidad', className: 'inline', options: [[24, '24 bits (para seguir trabajando)'], [16, '16 bits (compatible con todo)']], value: app.ui.exportBits, onChange: (v) => { app.ui.exportBits = Number(v); app.saveUi(); } })),
      card('wave', 'Mezcla final', 'Un WAV estéreo a 48 kHz, con medida de volumen.', 'Exportar WAV', mix),
      card('faders', 'Una pista por archivo', 'WAV de 24 bits alineados, sin el máster.', 'Exportar pistas', stems, state.range === 'pattern' || !hasSong),
      card('route', 'Abrir en Cubase, Studio One o Bitwig', 'Un archivo DAWproject con el tempo, las secciones, cada pista en su sitio y sus notas en una pista silenciada.', 'Crear proyecto', dawproject, state.range !== 'song'),
      card('share', 'Seguir en FL Studio o a mano', 'Pistas, MIDI con marcadores, mezcla de referencia, letra y una guía de importación.', 'Crear paquete', pack, state.range !== 'song'),
      card('keys', 'Solo MIDI', 'Notas, tempo, tonalidad, marcadores y letra.', 'Exportar MIDI', () => { download(projectToMidi(p, songSteps(p)), `${fileBase(p)}.mid`, 'audio/midi'); text.textContent = 'MIDI guardado en tu carpeta de descargas.'; }, !hasSong),
      card('lyrics', 'Letra', 'Texto con las secciones, en UTF-8 (español, inglés o hebreo).', 'Exportar letra', () => { download(`\ufeff${lyricSheet(p).replace(/\n/g, '\r\n')}`, `${slug(p.name)}-letra.txt`, 'text/plain;charset=utf-8'); text.textContent = 'Letra guardada en tu carpeta de descargas.'; }, !lyricSheet(p)),
      state.busy ? bar : '', text, report);
  }
  draw();
  return d;
}

// ---------- command palette ----------

export function paletteDialog(app) {
  const p = app.project;
  const fold = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const all = [
    ...ACTIONS.map((a) => ({ name: a.name, group: a.group, hint: comboText(keyFor(app.ui, a.id)), icon: 'right', run: () => app.run[a.id]() })),
    ...p.tracks.map((t) => ({ name: `Ir a la pista ${t.name}`, group: 'Pistas', art: trackLook(t).icon, run: () => app.selectTrack(t.id) })),
    ...p.sections.map((s) => ({ name: `Ir a ${s.label}, compás ${s.start / 16 + 1}`, group: 'Secciones', icon: 'route', run: () => { app.setPlayheadStart(s.start); app.sel.section = s.id; app.refresh(); } })),
    ...THEMES.map(([id, name]) => ({ name: `Tema: ${name}`, group: 'Aspecto', icon: 'sun', run: () => app.setUi({ theme: id }) })),
  ];
  const input = document.createElement('input');
  Object.assign(input, { type: 'text', className: 'text palette-input', placeholder: 'Escribe qué quieres hacer', autocomplete: 'off', spellcheck: false });
  input.setAttribute('role', 'combobox');
  input.setAttribute('aria-label', 'Buscar una orden');
  input.setAttribute('aria-expanded', 'true');
  input.setAttribute('aria-controls', 'palette-list');
  const list = el('div', 'palette-list');
  list.id = 'palette-list';
  list.setAttribute('role', 'listbox');
  let hits = [];
  let at = 0;
  const go = (x) => { d.close(); x.run(); };
  const draw = () => {
    const words = fold(input.value).split(/\s+/).filter(Boolean);
    hits = all.filter((x) => words.every((w) => fold(`${x.name} ${x.group}`).includes(w))).slice(0, 60);
    at = Math.min(at, Math.max(0, hits.length - 1));
    list.replaceChildren(...hits.map((x, i) => {
      const b = button(x.name, () => go(x), { className: 'menu-item', icon: x.icon, art: x.art });
      b.id = `pal-${i}`;
      b.tabIndex = -1;
      b.setAttribute('role', 'option');
      b.setAttribute('aria-selected', String(i === at));
      b.append(el('kbd', '', x.hint || x.group));
      return b;
    }), hits.length ? '' : el('p', 'hint', 'Nada con ese nombre. Prueba con «grabar», «tema» o el nombre de una pista.'));
    input.setAttribute('aria-activedescendant', hits.length ? `pal-${at}` : '');
    list.children[at]?.scrollIntoView({ block: 'nearest' });
  };
  input.addEventListener('input', () => { at = 0; draw(); });
  input.addEventListener('keydown', (e) => {
    const step = { ArrowDown: 1, ArrowUp: -1 }[e.key];
    if (step && hits.length) { e.preventDefault(); at = (at + step + hits.length) % hits.length; draw(); }
    if (e.key === 'Enter' && hits[at]) { e.preventDefault(); go(hits[at]); }
  });
  const d = dialog('Buscar una orden', [input, list], { className: 'palette' });
  draw();
  input.focus();
}

// ---------- settings and shortcuts ----------

/** One entry per picture, named after the first style that uses it. */
function scenes() {
  const seen = new Map();
  for (const s of STYLES) if (!seen.has(s.scene)) seen.set(s.scene, s.name);
  return [...seen].sort((a, b) => a[1].localeCompare(b[1], 'es'));
}

export function settingsDialog(app) {
  const body = el('div', 'settings');
  const d = dialog('Ajustes', body, { className: 'wide' });
  const draw = async () => {
    const { ui } = app;
    const set = (patch) => { app.setUi(patch); draw(); };
    const storage = el('p', 'muted', 'Calculando el espacio…');
    body.replaceChildren(
      el('h3', '', 'Aspecto'),
      el('div', 'theme-cards', ...THEMES.map(([id, name]) => { const b = button(name, () => set({ theme: id }), { className: 'theme-card', pressed: ui.theme === id }); b.dataset.themePreview = id; b.prepend(el('i'), el('i'), el('i')); return b; })),
      el('div', 'row-wrap accent-row', el('span', 'muted', 'Color de los controles'), ...ACCENTS.map(([c, name]) => {
        const b = button('', () => set({ accent: c }), { className: `swatch${c ? '' : ' auto'}`, pressed: (ui.accent ?? '') === c, label: name, title: name, key: `acc:${c}` });
        if (c) b.style.setProperty('--c', c);
        return b;
      })),
      el('div', 'row-wrap', el('span', 'muted', 'Tamaño'), segmented(DENSITIES, ui.density, (v) => set({ density: v }), 'Densidad')),
      el('h3', '', 'Fondo'),
      el('div', 'row-wrap', select({ label: 'Imagen', className: 'inline', key: 'set-scene', options: [['auto', 'La del estilo de cada canción'], ['off', 'Ninguna'], ...scenes()], value: ui.scene, onChange: (v) => set({ scene: v }) }),
        slider({ label: 'Presencia', min: 0.15, max: 1, step: 0.05, value: ui.sceneLevel, format: fmt.pct, onInput: (v) => { ui.sceneLevel = v; app.saveUi(); app.refresh(); } })),
      !ui.glass && ui.scene !== 'off' ? el('p', 'muted', 'El fondo se ve a través del cristal: actívalo aquí abajo para verlo.') : '',
      checkbox({ label: 'Iconos ilustrados en las pistas', checked: ui.richIcons !== false, onChange: (v) => set({ richIcons: v }) }),
      checkbox({ label: 'Efecto cristal en paneles y menús', checked: ui.glass, onChange: (v) => set({ glass: v }) }),
      checkbox({ label: 'El arreglo sigue a la música mientras suena', checked: ui.follow, onChange: (v) => set({ follow: v }) }),
      el('h3', '', 'Guardado'),
      el('p', '', 'La canción se guarda sola en este navegador a cada cambio, y cada pocos minutos se añade una versión que puedes recuperar.'),
      storage,
      el('div', 'row-wrap', button('Ver versiones', () => { d.close(); versionsDialog(app); }, { icon: 'clock' }), button('Guardar en un archivo', () => saveSongFile(app), { icon: 'save' }), button('Atajos de teclado', () => { d.close(); shortcutsDialog(app); }, { icon: 'keyboard' })));
    const { usage = 0, quota = 0 } = (await navigator.storage?.estimate?.().catch(() => null)) ?? {};
    const kept = await navigator.storage?.persisted?.().catch(() => false);
    storage.textContent = `Canciones y tomas ocupan ${megabytes(usage)} de ${megabytes(quota)} disponibles.${kept ? ' El navegador no las borrará por su cuenta.' : ''}`;
    if (!kept && navigator.storage?.persist) storage.after(button('Pedir al navegador que no las borre', async () => { app.status(await navigator.storage.persist() ? 'Concedido: tus canciones quedan protegidas.' : 'El navegador no lo concedió. Guarda también en un archivo.', 'info'); draw(); }, { className: 'btn small' }));
  };
  draw();
}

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
