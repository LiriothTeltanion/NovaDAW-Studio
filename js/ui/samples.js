// Samples: bring them in, look at their wave, trim them, cut a loop into pads and use them in the song.
import { emptyPattern, makeTrack, MAX_TRACKS, trackOf } from '../project.js';
import { takeToBuffer } from '../store.js';
import { addSample, bpmIn, forgetSample, hits, listSamples, SAMPLE_KINDS, sampleAudio, saveSample, shaped } from '../samples.js';
import { button, checkbox, dialog, el, fmt, iconButton, menu, segmented, select, slider, textField } from './controls.js';
import { filePicker } from './files.js';
import { icon } from './icons.js';
import { alike, fingerprint, placesOf, PRINT } from '../likeness.js';

const AUDIO = /\.(wav|mp3|flac|ogg|oga|opus|m4a|aac|aif|aiff|webm)$/i;
export const isAudioFile = (f) => f.type.startsWith('audio/') || AUDIO.test(f.name);
const seconds = (s) => (s < 10 ? `${s.toFixed(2)} s` : `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}`);

/** Shared state: the list is read once and every panel that shows it is told when it changes. */
const shelf = { list: null, watchers: new Set(), voice: null };
export const watchSamples = (fn) => { shelf.watchers.add(fn); return () => shelf.watchers.delete(fn); };
async function reload() { shelf.list = await listSamples().catch(() => []); for (const fn of shelf.watchers) fn(); }
export const samplesNow = () => { if (!shelf.list) reload(); return shelf.list ?? []; };

export async function bringSamples(app, files) {
  const list = [...files].filter(isAudioFile);
  if (!list.length) return app.status('Ahí no hay audio. Usa WAV, MP3, FLAC, OGG, M4A o AIFF.', 'warn');
  const { ctx } = app.ensureAudio();
  const added = [];
  const failed = [];
  for (const [i, file] of list.entries()) {
    if (list.length > 3) app.status(`Trayendo samples: ${i + 1} de ${list.length}…`);
    try {
      const audio = await ctx.decodeAudioData(await file.arrayBuffer());
      const channels = Array.from({ length: Math.min(2, audio.numberOfChannels) }, (_, c) => audio.getChannelData(c).slice());
      const name = file.name.replace(/\.\w+$/, '').slice(0, 60);
      const folder = file.webkitRelativePath?.split('/').slice(0, -1).at(-1);
      added.push(await addSample({ sampleRate: audio.sampleRate, channels, name }, folder ? { folder: folder.slice(0, 40) } : {}));
    } catch { failed.push(file.name); }
  }
  await reload();
  app.status(`${added.length === 1 ? `«${added[0].name}» ya está` : `${added.length} samples ya están`} en tus samples.${failed.length ? ` No pude leer: ${failed.slice(0, 3).join(', ')}.` : ''}`, failed.length ? 'warn' : 'good');
  return added;
}

export function hush(app) { shelf.voice?.stop(); shelf.voice = null; }
/** Hear a sample through the master, without touching the song. */
export async function hearSample(app, s, { from = 0, to = 1, reverse = false, level = false } = {}) {
  hush(app);
  const take = await sampleAudio(s.id);
  if (!take) return app.status('Ese sample ya no está en este navegador.', 'bad');
  const { ctx } = app.ensureAudio();
  const src = ctx.createBufferSource();
  src.buffer = takeToBuffer(from > 0 || to < 1 || reverse || level ? shaped(take, { from, to, reverse, level }) : take);
  const gain = ctx.createGain();
  gain.gain.value = 0.7;
  src.connect(gain).connect(app.audio.monitor.input);
  src.start();
  src.onended = () => { if (shelf.voice === src) shelf.voice = null; };
  shelf.voice = src;
  app.animate();
}

/** Make sure the song knows the audio. */
async function lend(app, s) {
  if (!app.buffers.has(s.id)) { const take = await sampleAudio(s.id); if (!take) throw new Error('falta el audio'); app.buffers.set(s.id, takeToBuffer(take)); }
  return { id: s.id, name: s.name, seconds: s.seconds, ...(s.bpm && { bpm: s.bpm }) };
}
const pool = (p, take) => { if (!p.pool.some((x) => x.id === take.id)) p.pool.push(take); };

/** Put a sample on the track it suits: as a hit, as a playable instrument or as audio in the arrangement. */
export async function useSample(app, s, as, { track = null, step = app.playhead } = {}) {
  const take = await lend(app, s);
  const chosen = trackOf(app.project, track ?? app.sel.track);
  if (as === 'audio') return app.panels.dock.record.place([take], chosen?.type === 'audio' ? chosen.id : null, step);
  const drum = as === 'golpe';
  const fits = chosen && track && (drum ? chosen.type === 'drum' : chosen.type === 'synth' && chosen.kind !== 'voice');
  if (!fits && app.project.tracks.length >= MAX_TRACKS) return app.status(`La canción ya tiene ${MAX_TRACKS} pistas.`, 'warn');
  const t = fits ? chosen : makeTrack({ kind: drum ? 'perc' : 'keys', name: s.name.slice(0, 40) });
  app.commit(fits ? 'Cambiar el sonido por un sample' : 'Pista con un sample', (p) => {
    pool(p, take);
    if (!fits) p.tracks.splice(Math.max(0, p.tracks.findIndex((x) => x.id === app.sel.track)) + 1, 0, t);
    const x = trackOf(p, t.id);
    if (drum) x.drumParams.sample = take.id;
    else { Object.assign(x.synth, { engine: 'sampler', sample: take.id, root: 60 }); x.preset = null; }
  });
  app.selectTrack(t.id);
  app.setUi({ dockTab: drum ? 'channels' : 'sound', dockOpen: true });
  app.status(drum ? `«${s.name}» suena en ${t.name}. Pinta sus golpes en Canales.` : `Toca «${s.name}» con tu teclado. Si suena desafinado, cambia su nota original.`, 'good');
}

/** Cut a loop in its hits: one drum track per hit and the rhythm already written. */
async function toPads(app, s, points, take) {
  const p = app.project;
  const room = MAX_TRACKS - p.tracks.length;
  const n = Math.min(points.length, room, 12);
  if (n < 2) return app.status(room < 2 ? 'No caben más pistas.' : 'No encuentro golpes que separar.', 'warn');
  const total = take.channels[0].length / take.sampleRate;
  const step = 15 / (s.bpm ?? p.bpm);
  const made = [];
  for (let i = 0; i < n; i++) made.push(await addSample(shaped({ ...take, name: `${s.name.slice(0, 40)} ${i + 1}` }, { from: points[i] / total, to: (points[i + 1] ?? total) / total }), { kind: 'golpe', folder: s.name.slice(0, 40) }));
  const takes = [];
  for (const m of made) takes.push(await lend(app, m));
  app.commit('Repartir un bucle en pads', (q) => {
    const pattern = q.patterns[q.currentPattern] ?? emptyPattern(4);
    const bars = Math.max(1, Math.round(total / (16 * step)));
    const at = Math.max(0, q.tracks.findIndex((x) => x.id === app.sel.track)) + 1;
    takes.forEach((tk, i) => {
      pool(q, tk);
      const t = makeTrack({ kind: 'perc', name: tk.name });
      t.drumParams.sample = tk.id;
      q.tracks.splice(at + i, 0, t);
      const steps = (pattern.drums[t.id] = new Array(128).fill(0));
      for (let b = 0; b < pattern.bars; b += bars) { const k = Math.round(points[i] / step) + b * 16; if (k < pattern.bars * 16) steps[k] = 0.85; }
    });
  });
  await reload();
  app.setUi({ dockTab: 'channels', dockOpen: true });
  app.status(`${n} golpes en ${n} pistas, con su ritmo en el patrón ${p.currentPattern}. Cámbialos de sitio y tendrás un ritmo nuevo.`, 'good');
}

/** Wave as an SVG, from the stored outline. */
export function waveOf(shape = [], className = 'sample-wave') {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', `0 0 ${shape.length || 1} 20`);
  svg.setAttribute('preserveAspectRatio', 'none');
  svg.setAttribute('class', className);
  svg.setAttribute('aria-hidden', 'true');
  const path = document.createElementNS(ns, 'path');
  path.setAttribute('d', `M0 10${shape.map((v, i) => `L${i} ${(10 - v * 9.4).toFixed(1)}`).join('')}${[...shape].reverse().map((v, i) => `L${shape.length - 1 - i} ${(10 + v * 9.4).toFixed(1)}`).join('')}Z`);
  svg.append(path);
  return svg;
}

/** Window to trim, reverse, level, rename and cut one sample. */
export async function sampleEditor(app, s) {
  const take = await sampleAudio(s.id);
  if (!take) return app.status('Ese sample ya no está en este navegador.', 'bad');
  const st = { from: 0, to: 1, reverse: false, level: false, sense: 0.5, points: hits(take) };
  const canvas = Object.assign(document.createElement('canvas'), { width: 1200, height: 260, className: 'sample-canvas' });
  canvas.tabIndex = 0;
  canvas.setAttribute('role', 'img');
  const d = dialog(s.name, '', { className: 'sample-editor', onClose: () => hush(app) });
  const total = take.channels[0].length / take.sampleRate;
  const fine = [];
  for (let i = 0; i < 1200; i++) { let m = 0; const a = Math.floor((i / 1200) * take.channels[0].length); const b = Math.floor(((i + 1) / 1200) * take.channels[0].length); for (let j = a; j < b; j++) m = Math.max(m, Math.abs(take.channels[0][j])); fine.push(m); }
  function paint() {
    const g = canvas.getContext('2d');
    const css = getComputedStyle(document.documentElement);
    g.clearRect(0, 0, 1200, 260);
    fine.forEach((v, i) => { const inside = i / 1200 >= st.from && i / 1200 <= st.to; g.fillStyle = inside ? css.getPropertyValue('--accent') : 'rgb(140 140 170 / .35)'; const h = Math.max(1, v * 240); g.fillRect(i, 130 - h / 2, 1, h); });
    g.fillStyle = css.getPropertyValue('--warn');
    for (const t of st.points) g.fillRect((t / total) * 1200, 0, 2, 260);
    g.fillStyle = css.getPropertyValue('--text');
    for (const [x, dir] of [[st.from, 1], [st.to, -1]]) { g.fillRect(x * 1200 - (dir < 0 ? 4 : 0), 0, 4, 260); g.fillRect(x * 1200 + (dir > 0 ? 0 : -18), 0, 18, 26); }
    canvas.setAttribute('aria-label', `Onda de ${seconds(total)}. Se usa de ${seconds(st.from * total)} a ${seconds(st.to * total)}. ${st.points.length} golpes marcados.`);
  }
  const at = (e) => { const r = canvas.getBoundingClientRect(); return Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)); };
  canvas.addEventListener('pointerdown', (e) => {
    canvas.setPointerCapture(e.pointerId);
    const which = Math.abs(at(e) - st.from) < Math.abs(at(e) - st.to) ? 'from' : 'to';
    const move = (m) => { st[which] = which === 'from' ? Math.min(at(m), st.to - 0.005) : Math.max(at(m), st.from + 0.005); paint(); };
    move(e);
    canvas.addEventListener('pointermove', move);
    canvas.addEventListener('lostpointercapture', () => { canvas.removeEventListener('pointermove', move); draw(); }, { once: true });
  });
  const changed = () => st.from > 0 || st.to < 1 || st.reverse || st.level;
  const again = async (patch) => { Object.assign(s, patch); await saveSample(s); reload(); };
  const run = (fn) => async () => { try { await fn(); d.close(); } catch (err) { app.status(`No se pudo usar el sample: ${err.message}`, 'bad'); } };
  /** What will be used: the sample as it is, or a new copy with the changes. */
  const result = async () => (changed() ? addSample(shaped({ ...take, name: `${s.name.slice(0, 50)} recortado` }, st), { kind: s.kind, folder: s.folder }).then(async (x) => { await reload(); return x; }) : s);
  function draw() {
    d.fill([
      el('p', 'muted', 'Arrastra los bordes para recortar. Las líneas marcan los golpes que ha encontrado.'), canvas,
      el('div', 'row-wrap',
        button('Oír', () => hearSample(app, s, st), { className: 'btn accent', icon: 'play', key: 'smp-play' }), button('Parar', () => hush(app), { icon: 'stop', key: 'smp-stop' }),
        checkbox({ label: 'Al revés', checked: st.reverse, key: 'smp-rev', onChange: (v) => { st.reverse = v; } }), checkbox({ label: 'Subir al máximo', checked: st.level, key: 'smp-level', onChange: (v) => { st.level = v; } }),
        slider({ label: 'Sensibilidad a los golpes', min: 0, max: 1, value: st.sense, format: fmt.pct, key: 'smp-sense', onInput: (v) => { st.sense = v; st.points = hits(take, { sense: v }); paint(); } })),
      el('div', 'row-wrap',
        textField({ label: 'Nombre', value: s.name, maxLength: 60, onChange: (v) => v.trim() && again({ name: v.trim() }) }),
        select({ label: 'Tipo', options: SAMPLE_KINDS, value: s.kind, key: 'smp-kind', onChange: (v) => again({ kind: v }) }),
        textField({ label: 'Tempo, si es un bucle', value: s.bpm ? String(s.bpm) : '', maxLength: 3, placeholder: 'BPM', onChange: (v) => again({ bpm: bpmIn(`${v}bpm`) }) })),
      el('h3', '', 'Usarlo'),
      el('div', 'row-wrap',
        button('Como golpe', run(async () => useSample(app, await result(), 'golpe')), { icon: 'grid', key: 'smp-hit' }), button('Tocarlo con el teclado', run(async () => useSample(app, await result(), 'nota')), { icon: 'keys', key: 'smp-keys' }),
        button('En el arreglo', run(async () => useSample(app, await result(), 'audio')), { icon: 'wave', key: 'smp-audio' }), button(`Repartir en ${Math.min(12, st.points.length)} pads`, run(() => toPads(app, s, st.points, take)), { icon: 'scissors', key: 'smp-pads', disabled: st.points.length < 2 }),
        changed() && button('Guardar como sample nuevo', run(async () => { await result(); app.status('Guardado. El original sigue igual.', 'good'); }), { icon: 'save', key: 'smp-save' })),
    ].filter(Boolean));
    paint();
  }
  draw();
}

/** One line of the browser: click to hear, drag to place, menu for the rest. */
function sampleRow(app, s) {
  const main = el('button', 'sample-main', waveOf(s.shape), el('span', 'sample-name', s.name), el('small', 'muted', `${seconds(s.seconds)}${s.bpm ? ` · ${s.bpm} BPM` : ''}`));
  main.type = 'button';
  main.draggable = true;
  main.dataset.key = `smp:${s.id}`;
  main.title = 'Pulsa para oírlo. Arrástralo a una pista para usarlo.';
  main.addEventListener('click', () => hearSample(app, s));
  main.addEventListener('dblclick', () => sampleEditor(app, s));
  main.addEventListener('dragstart', (e) => { e.dataTransfer.setData('text/x-nova-sample', s.id); e.dataTransfer.effectAllowed = 'copy'; });
  const more = iconButton('dots', `Usar o editar «${s.name}»`, (e) => menu(e.currentTarget, [
    { text: 'Recortar y editar', icon: 'scissors', run: () => sampleEditor(app, s) }, { text: 'Buscar parecidos', icon: 'search', run: () => findAlike(app, s) }, '-',
    { text: 'Usar como golpe', icon: 'grid', run: () => useSample(app, s, 'golpe') }, { text: 'Tocarlo con el teclado', icon: 'keys', run: () => useSample(app, s, 'nota') }, { text: 'Ponerlo en el arreglo', icon: 'wave', run: () => useSample(app, s, 'audio') }, '-',
    { text: s.fav ? 'Quitar de favoritos' : 'Marcar como favorito', icon: 'heart', run: async () => { s.fav = !s.fav; await saveSample(s); reload(); } },
    { text: 'Quitar de la lista', icon: 'trash', danger: true, run: async () => { await forgetSample(s.id); await reload(); app.status(`«${s.name}» ya no está en la lista. Las canciones que lo usan siguen sonando.`); } },
  ]));
  return el('div', `sample-row${s.fav ? ' fav' : ''}`, main, more);
}

const view = { kind: 'todo', find: '', map: false, like: null };

/** Work out how each sample sounds, once. The ones brought in before this existed do it here. */
async function listen(app) {
  const missing = samplesNow().filter((s) => s.print === undefined || (s.print && s.print.v !== PRINT));
  for (const [i, s] of missing.entries()) {
    if (i % 8 === 0 && missing.length > 8) app.status(`Escuchando tus samples: ${i} de ${missing.length}…`);
    const take = await sampleAudio(s.id).catch(() => null);
    s.print = take ? fingerprint(take) : null;
    await saveSample(s);
    await new Promise((done) => setTimeout(done)); // let the window breathe
  }
  if (missing.length > 8) app.status(`${missing.length} samples escuchados.`, 'good');
}
async function findAlike(app, s) {
  await listen(app);
  if (!s.print) return app.status(`«${s.name}» está en silencio: no hay con qué compararlo.`, 'warn');
  view.like = s.id;
  for (const fn of shelf.watchers) fn();
}

const TINT = { golpe: '#ff8a5c', bucle: '#3ef0ff', nota: '#9dff6b', voz: '#ff7ab8', efecto: '#b18cff' };
/** Samples as dots: dark to bright from left to right, long above and short below. */
function soundMap(app, shown) {
  const field = el('div', 'sound-map');
  field.setAttribute('role', 'group');
  field.setAttribute('aria-label', 'Mapa de tus sonidos. Los que se parecen están cerca. Flechas para ir al vecino, Intro para oírlo');
  const dots = placesOf(shown.slice(0, 240));
  const byId = new Map(shown.map((s) => [s.id, s]));
  const say = el('p', 'sound-map-name', 'Pasa por encima o pulsa un punto.');
  let on = dots.find((d) => d.id === view.like) ?? dots[0];
  const nodes = new Map();
  for (const d of dots) {
    const s = byId.get(d.id);
    const b = button('', () => { move(d); hearSample(app, s); }, { className: 'sound-dot', key: `dot:${d.id}`, label: `${s.name}, ${seconds(s.seconds)}` });
    b.style.cssText = `left:${(4 + d.x * 92).toFixed(2)}%;bottom:${(5 + d.y * 90).toFixed(2)}%;--c:${TINT[s.kind]}`;
    b.tabIndex = d === on ? 0 : -1;
    b.draggable = true;
    b.addEventListener('dragstart', (e) => { e.dataTransfer.setData('text/x-nova-sample', s.id); e.dataTransfer.effectAllowed = 'copy'; });
    b.addEventListener('pointerenter', () => name(s));
    b.addEventListener('focus', () => name(s));
    b.addEventListener('contextmenu', (e) => { e.preventDefault(); findAlike(app, s); });
    nodes.set(d.id, b);
    field.append(b);
  }
  function name(s) {
    say.replaceChildren(el('b', '', s.name), ` · ${seconds(s.seconds)}`);
    const near = new Set(alike(s.print, shown, s.id).slice(0, 4).filter((x) => x.like > 0.35).map((x) => x.sample.id));
    for (const [id, n] of nodes) { n.classList.toggle('near', near.has(id)); n.classList.toggle('here', id === s.id); }
  }
  function move(d) { nodes.get(on.id).tabIndex = -1; on = d; nodes.get(d.id).tabIndex = 0; }
  field.addEventListener('keydown', (e) => {
    const way = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[e.key];
    if (!way || !on) return;
    e.preventDefault();
    e.stopPropagation();
    // The nearest dot on that side; going sideways costs double.
    const ahead = dots.filter((d) => d !== on && (d.x - on.x) * way[0] + (d.y - on.y) * way[1] > 0.005);
    const cost = (d) => Math.abs((d.x - on.x) * way[0] + (d.y - on.y) * way[1]) + 2 * Math.abs((d.x - on.x) * way[1] + (d.y - on.y) * way[0]);
    const to = ahead.sort((a, b) => cost(a) - cost(b))[0];
    if (to) { move(to); nodes.get(to.id).focus(); }
  });
  return el('div', 'sound-map-box', el('div', 'sound-map-frame', field, el('span', 'axis x0', 'Oscuro'), el('span', 'axis x1', 'Brillante'), el('span', 'axis y1', 'Largo'), el('span', 'axis y0', 'Corto')), say);
}
/** The browser itself: it lives in the side panel and in the big window. */
export function samplesPanel(app) {
  const box = el('div', 'samples');
  const list = el('div', 'samples-list');
  list.dataset.scroll = 'samples';
  const find = Object.assign(document.createElement('input'), { type: 'search', className: 'text', placeholder: 'Buscar entre tus samples', value: view.find });
  find.setAttribute('aria-label', 'Buscar entre tus samples');
  find.addEventListener('input', () => { view.find = find.value; fill(); });
  const kinds = el('div', 'sample-kinds');
  const folder = filePicker('Carpeta', (files) => bringSamples(app, files), { multiple: true, key: 'smp-folder' });
  folder.querySelector('input').webkitdirectory = true;
  const looks = el('div', 'sample-looks');
  function fill() {
    const all = samplesNow();
    const base = view.like && all.find((s) => s.id === view.like);
    if (!base) view.like = null;
    const words = view.find.toLowerCase().split(/\s+/).filter(Boolean);
    const shown = all.filter((s) => (view.kind === 'todo' || (view.kind === 'fav' ? s.fav : s.kind === view.kind)) && words.every((w) => `${s.name} ${s.folder ?? ''}`.toLowerCase().includes(w)));
    kinds.replaceChildren(...[['todo', 'Todos'], ['fav', 'Favoritos'], ...SAMPLE_KINDS].map(([id, name]) => button(name, () => { view.kind = id; fill(); }, { className: 'chip', pressed: view.kind === id, key: `smpk:${id}` })));
    looks.replaceChildren(...(base
      ? [el('span', 'like-chip', icon('search', 14), el('span', '', 'Parecidos a ', el('b', '', base.name)), iconButton('close', 'Volver a la lista entera', () => { view.like = null; fill(); }, { key: 'like-off' }))]
      : all.length > 3 ? [segmented([[false, 'Lista'], [true, 'Mapa']], view.map, async (v) => { if (v) await listen(app); view.map = v; fill(); }, 'Cómo ver tus samples')] : []));
    if (base) {
      const found = alike(base.print, all.filter((s) => view.kind === 'todo' || (view.kind === 'fav' ? s.fav : s.kind === view.kind)), base.id).filter((x) => x.like > 0.08).slice(0, 40);
      const rows = found.map(({ sample, like }) => {
        const row = sampleRow(app, sample);
        const mark = el('span', 'like', `${Math.round(like * 100)} %`);
        mark.style.setProperty('--v', like.toFixed(2));
        row.querySelector('.sample-main').append(mark);
        return row;
      });
      return list.replaceChildren(sampleRow(app, base), ...(rows.length ? rows : [el('p', 'hint', 'Nada se le parece por ahora. Trae más sonidos.')]));
    }
    if (view.map && shown.some((s) => s.print?.v === PRINT)) return list.replaceChildren(soundMap(app, shown));
    list.replaceChildren(...(shown.length ? shown.slice(0, 300).map((s) => sampleRow(app, s)) : [el('div', 'samples-empty', icon('wave', 30), el('b', '', all.length ? 'Ninguno coincide' : 'Trae tus sonidos'), el('p', 'muted', all.length ? 'Prueba con otra palabra u otro tipo.' : 'Suelta aquí audios o una carpeta entera. Se quedan en este equipo y están en todas tus canciones.'))]));
  }
  for (const type of ['dragover', 'dragleave', 'drop']) box.addEventListener(type, (e) => {
    if (!e.dataTransfer.types.includes('Files')) return;
    e.preventDefault();
    box.classList.toggle('drop', type === 'dragover');
    if (type === 'drop') { e.stopPropagation(); bringSamples(app, e.dataTransfer.files); }
  });
  box.append(el('div', 'samples-top', filePicker('Subir samples', (files) => bringSamples(app, files), { accept: 'audio/*,.flac,.aif,.aiff,.opus', multiple: true, className: 'btn small accent', key: 'smp-add' }), folder), find, looks, kinds, list);
  fill();
  const stop = watchSamples(() => (box.isConnected ? fill() : stop()));
  return box;
}

export function samplesDialog(app) {
  const d = dialog('Tus samples', samplesPanel(app), { className: 'samples-dialog', onClose: () => hush(app) });
  return d;
}
export const sampleById = (id) => samplesNow().find((s) => s.id === id);
