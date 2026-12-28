// Recording: input, takes on the timeline, import, vocal chains, take shelf and MIDI keyboard.
import { AUDIO_ACCEPT, decodeSound } from '../audio/decode.js';
import { extractSegment, InputRecorder } from '../audio/recorder.js';
import { placeTake, sectionAt } from '../arrange.js';
import { KEEP_SECONDS, placeInSong, soundingRange } from '../lastminute.js';
import { songSteps, STEPS_PER_BAR, trackOf } from '../project.js';
import { newTakeId, putTake, takeToBuffer } from '../store.js';
import { bestLap, lapsOf, MAX_TAKES } from '../takes.js';
import { trackLook } from '../tracks.js';
import { clamp, stepSeconds } from '../util.js';
import { warpKey } from '../warp.js';
import { stopAudition } from './audition.js';
import { compPanel } from './comp.js';
import { button, checkbox, el, fmt, group, redraw, select, slider } from './controls.js';
import { filePicker } from './files.js';
import { dirOf, pageAt } from './lyricbook.js';
import { addTrack } from './tools.js';

/** Starting points for a recorded voice: all of it stays editable in Sound and Mixer. */
const CHAINS = {
  front: ['Voz al frente', { reverb: 0.22, delay: 0.14, low: -3, mid: 1, high: 3 }, { filterType: 'highpass', filterFreq: 100, filterQ: 0.7, comp: 0.55, chorus: 0, drive: 0.06, amp: 0, crush: 0 }],
  close: ['Íntima y seca', { reverb: 0.1, delay: 0.04, low: -2, mid: 0.5, high: 2 }, { filterType: 'highpass', filterFreq: 85, filterQ: 0.7, comp: 0.45, chorus: 0, drive: 0, amp: 0, crush: 0 }],
  rap: ['Rap directo', { reverb: 0.06, delay: 0.08, low: -4, mid: 2, high: 3.5 }, { filterType: 'highpass', filterFreq: 120, filterQ: 0.7, comp: 0.7, chorus: 0, drive: 0.12, amp: 0, crush: 0 }],
  scream: ['Grito', { reverb: 0.2, delay: 0.1, low: -5, mid: 2.5, high: 1.5 }, { filterType: 'highpass', filterFreq: 140, filterQ: 0.7, comp: 0.85, chorus: 0, drive: 0.3, amp: 0, crush: 0 }],
  far: ['Lejana y flotante', { reverb: 0.7, delay: 0.3, low: -5, mid: -1, high: 1 }, { filterType: 'highpass', filterFreq: 200, filterQ: 0.7, comp: 0.4, chorus: 0.4, drive: 0, amp: 0, crush: 0 }],
  phone: ['Teléfono', { reverb: 0.05, delay: 0.1, low: 0, mid: 3, high: 0 }, { filterType: 'bandpass', filterFreq: 1500, filterQ: 1.2, comp: 0.6, chorus: 0, drive: 0.25, amp: 0, crush: 0.15 }],
  clean: ['Sin efectos', { reverb: 0, delay: 0, low: 0, mid: 0, high: 0 }, { filterType: 'off', comp: 0, chorus: 0, drive: 0, amp: 0, crush: 0 }],
};
const LONGEST = 15 * 60; // seconds kept in memory for one take
const AFTERTAKE = 0.25; // seconds kept after each lap, so its last note can be let ring

/** Keep the chosen interface input: input 1 of a two-channel interface arrives on the left. */
export function pickChannels(channels, which) {
  if (channels.length < 2 || which === 'LR') return channels;
  return [which === 'R' ? channels[1] : channels[0]];
}

export function recordPanel(app) {
  const input = { devices: [], id: '', gain: 1, monitor: false };
  let busy = null;
  let words = null;

  /** Audio track that receives takes: the selected one, or the first one, or a new voice track. */
  function target() {
    const t = trackOf(app.project, app.sel.track);
    return t?.type === 'audio' ? t : app.project.tracks.find((x) => x.type === 'audio') ?? null;
  }
  const ensureTarget = () => target() ?? trackOf(app.project, addTrack(app, 'mic'));

  async function openInput() {
    const rec = app.getRecorder();
    try {
      const settings = await rec.open(input.id || undefined);
      input.devices = await InputRecorder.listInputs();
      input.id = settings.deviceId ?? input.id;
      rec.setGain(input.gain);
      rec.keepLast(app.ui.keepLast);
      app.status(`Entrada abierta (${rec.channels === 2 ? 'estéreo' : 'mono'}). Canta fuerte un momento: la barra debe quedarse en verde o ámbar.`, 'good');
      app.refresh();
      return true;
    } catch (err) {
      const why = { NotAllowedError: 'el navegador no tiene permiso para el micrófono. Actívalo en el candado de la barra de direcciones', NotFoundError: 'no encuentro ningún micrófono conectado', NotReadableError: 'otra aplicación lo está usando' }[err.name] ?? err.message;
      app.status(`No se pudo abrir la entrada: ${why}.`, 'bad');
      return false;
    }
  }
  function closeInput() {
    if (busy) return;
    input.monitor = false;
    app.getRecorder().setMonitor(false);
    app.getRecorder().close();
    app.refresh();
  }
  const latency = (rec) => (app.ui.latencyMs === null ? rec.latencyEstimate() : app.ui.latencyMs / 1000);

  /** Clip that already holds tries at this spot, exactly as they were recorded. */
  const stackAt = (p, track, from) => p.clips.find((c) => c.track === track && c.takes && c.start === from && c.trimMs === 0 && c.pitch === 0 && !warpKey(p, c, c.active));

  /**
   * Record from a step; `length` (steps) ends it by itself, otherwise until Stop.
   * With `laps` those steps repeat and every round becomes its own take.
   */
  async function start(from, length = null, { laps = false } = {}) {
    if (busy) return;
    stopAudition();
    const t = ensureTarget();
    app.sel.track = t.id;
    if (!app.getRecorder().isOpen) {
      app.setUi({ dockTab: 'record', dockOpen: true });
      if (await openInput()) app.status('Micrófono listo. Comprueba el nivel y pulsa grabar otra vez.', 'good');
      return;
    }
    if (app.playing) app.stop();
    const { ctx, transport, graph } = app.ensureAudio();
    await ctx.resume();
    const rec = app.getRecorder();
    if (input.monitor) rec.setMonitor(true, graph.input(t.id));
    const { bpm } = app.project;
    app.live((p) => {
      p.playMode = 'song';
      if (laps) p.loop = { on: true, start: from, end: from + length };
    });
    app.setPlayheadStart(from);
    transport.recording = t.id;
    const marks = [];
    const room = MAX_TAKES - (stackAt(app.project, t.id, from)?.takes.length ?? 0);
    if (laps) transport.cycle = { start: from, end: from + length, onLap };
    rec.start();
    const t0 = transport.start({ countInBars: app.ui.countIn, from });
    marks.push(t0);
    const seconds = length && !laps ? length * stepSeconds(bpm) : LONGEST;
    const mine = (busy = { track: t.id, from, t0, seconds, bpm, cancel: false, timer: null, marks: laps ? marks : null, steps: length });
    function onLap(time) {
      marks.push(time);
      if (marks.length > room) mine.seconds = Math.min(mine.seconds, time - t0); // the clip is full
      app.status(`Vuelta ${marks.length}. Cada vuelta se guarda como una toma. Espacio para terminar.`);
      app.refresh();
    }
    const check = () => {
      if (busy !== mine) return;
      if (ctx.currentTime >= t0 + mine.seconds) app.stop();
      else mine.timer = setTimeout(check, 40);
    };
    check();
    app.animate();
    app.refresh();
    app.status(`Grabando en ${t.name} desde el compás ${Math.floor(from / STEPS_PER_BAR) + 1}${app.ui.countIn ? `, tras ${app.ui.countIn} ${app.ui.countIn > 1 ? 'compases' : 'compás'} de cuenta` : ''}${laps ? ', en vueltas: cada una será una toma' : ''}. Espacio para terminar.`);
  }

  /** The transport stopped: keep what was recorded. */
  async function onStop() {
    if (!busy || busy.closing) return;
    const b = busy;
    b.closing = true;
    clearTimeout(b.timer);
    const { ctx } = app.audio;
    const rec = app.getRecorder();
    const lag = latency(rec);
    const heard = Math.min(b.seconds, ctx.currentTime - b.t0);
    // The last notes are still travelling through the interface: wait for them.
    await new Promise((r) => { setTimeout(r, (lag + 0.12) * 1000); });
    const chunks = await rec.stop();
    busy = null;
    if (b.cancel || heard < 0.25) {
      app.refresh();
      return app.status('Toma descartada; no se guardó nada.');
    }
    if (b.marks) return keepLaps(b, heard, chunks, lag);
    const channels = pickChannels(extractSegment(chunks, Math.round((b.t0 + lag) * ctx.sampleRate), Math.round(heard * ctx.sampleRate), rec.channels), app.ui.inputChannel);
    const where = sectionAt(app.project, b.from)?.label ?? `compás ${Math.floor(b.from / STEPS_PER_BAR) + 1}`;
    const n = app.project.pool.length + 1;
    const take = await keep({ sampleRate: ctx.sampleRate, channels, name: `${trackOf(app.project, b.track)?.name ?? 'Voz'} ${where} ${n}`.slice(0, 60), bpm: b.bpm });
    if (!take) return app.refresh();
    app.commit('Grabar toma', (p) => {
      const same = stackAt(p, b.track, b.from);
      if (same) {
        // Another try at the same spot: stack it, so takes can be compared.
        p.pool.push(take);
        same.takes.push(take.id);
        same.active = take.id; // a combination already chosen stays as it is
        same.length = Math.max(same.length, Math.ceil(take.seconds / stepSeconds(p.bpm)));
        app.sel.clips = new Set([same.id]);
      } else app.sel.clips = new Set([placeTake(p, b.track, take, b.from, take.seconds).id]);
    });
    reportLevel(peakOf(channels));
  }

  const peakOf = (channels) => channels.reduce((m, ch) => ch.reduce((a, v) => Math.max(a, Math.abs(v)), m), 0);
  function reportLevel(peak) {
    if (peak >= 0.99) app.status('Toma guardada, pero saturó: baja la ganancia de la interfaz y repítela.', 'warn');
    else if (peak < 0.02) app.status('Toma guardada, pero casi no se oye: comprueba el canal de la interfaz y la ganancia.', 'warn');
    else app.status(`Toma guardada en el arreglo (pico ${(20 * Math.log10(peak)).toFixed(1).replace('-', '−')} dB). Pulsa Espacio para escucharla.`, 'good');
  }

  /** Cut a recording in laps into takes, all inside one clip over the repeated bars. */
  async function keepLaps(b, heard, chunks, lag) {
    const { ctx } = app.audio;
    const rec = app.getRecorder();
    const lapSeconds = b.steps * stepSeconds(b.bpm);
    const laps = lapsOf(b.marks, b.t0 + heard, lapSeconds);
    const best = bestLap(laps, lapSeconds);
    const base = `${trackOf(app.project, b.track)?.name ?? 'Voz'} ${sectionAt(app.project, b.from)?.label ?? `compás ${Math.floor(b.from / STEPS_PER_BAR) + 1}`}`;
    const n = app.project.pool.length;
    const takes = [];
    let active = null;
    let peak = 0;
    for (const [i, lap] of laps.entries()) {
      const seconds = lap.seconds + (i < laps.length - 1 ? AFTERTAKE : 0);
      const channels = pickChannels(extractSegment(chunks, Math.round((lap.start + lag) * ctx.sampleRate), Math.round(seconds * ctx.sampleRate), rec.channels), app.ui.inputChannel);
      const take = await keep({ sampleRate: ctx.sampleRate, channels, name: `${base} ${n + i + 1}`.slice(0, 60), bpm: b.bpm });
      if (!take) break;
      takes.push(take);
      if (i <= best) active = take.id;
      if (i === best) peak = peakOf(channels);
    }
    if (!takes.length) return app.refresh();
    app.commit('Grabar en vueltas', (p) => {
      let c = stackAt(p, b.track, b.from);
      if (!c) {
        c = placeTake(p, b.track, takes[0], b.from, laps.length > 1 ? lapSeconds : laps[0].seconds);
        c.takes = [];
      } else c.length = Math.max(c.length, laps.length > 1 ? b.steps : 1);
      for (const take of takes) {
        if (!p.pool.some((x) => x.id === take.id)) p.pool.push(take);
        c.takes.push(take.id);
      }
      c.active = active;
      app.sel.clips = new Set([c.id]);
    });
    app.setUi({ dockTab: 'record', dockOpen: true });
    if (takes.length < laps.length) return; // the reason is already in the status line
    if (peak < 0.02 || peak >= 0.99) reportLevel(peak);
    else app.status(takes.length === 1 ? 'Una toma guardada en el arreglo.' : `${takes.length} tomas guardadas. Arrastra sobre cada una para quedarte con sus mejores tramos.`, 'good');
  }

  /** «Rescatar lo último»: what was sung without pressing record, back where the music was. */
  async function rescue() {
    const rec = app.getRecorder();
    const { sampleRate } = rec.ctx;
    const heard = soundingRange(rec.recent, sampleRate);
    if (!heard) return app.status('En el último minuto no ha sonado nada por el micrófono.');
    const lag = latency(rec);
    const spot = placeInSong(app.heardBars, heard.first / sampleRate - lag);
    // Over music it starts with that bar, so it stays in time; without music, a moment before the first sound.
    const begin = spot ? Math.max(rec.recent[0].frame, Math.round((spot.time + lag) * sampleRate)) : heard.start;
    const step = spot ? spot.step : app.playhead;
    const channels = pickChannels(extractSegment(rec.recent, begin, heard.end - begin, rec.channels), app.ui.inputChannel);
    const t = ensureTarget();
    const take = await keep({ sampleRate, channels, name: `${t.name} rescatada ${app.project.pool.length + 1}`.slice(0, 60), bpm: app.project.bpm });
    if (!take) return;
    app.commit('Rescatar lo último', (p) => { app.sel.clips = new Set([placeTake(p, t.id, take, step, take.seconds).id]); });
    app.sel.track = t.id;
    app.status(`Rescatados ${take.seconds.toFixed(1).replace('.', ',')} s en «${t.name}», compás ${Math.floor(step / STEPS_PER_BAR) + 1}${spot ? ', justo donde sonaba la canción' : ''}.`, 'good');
  }

  /** Store audio in this browser. Returns { id, name, seconds } or null. */
  async function keep(take) {
    const id = newTakeId();
    const full = { ...take, createdAt: new Date().toISOString() };
    try {
      await putTake(id, full);
    } catch (err) {
      app.status(`El audio no se pudo guardar en el navegador: ${err.message}`, 'bad');
      return null;
    }
    app.buffers.set(id, takeToBuffer(full));
    return { id, name: take.name, seconds: take.channels[0].length / take.sampleRate, ...(take.bpm && { bpm: take.bpm }) };
  }

  /** Decode audio files and store them. */
  async function store(files) {
    const { ctx } = app.ensureAudio();
    const out = [];
    for (const file of files) {
      try {
        const audio = await decodeSound(ctx, file);
        const channels = Array.from({ length: Math.min(2, audio.numberOfChannels) }, (_, c) => audio.getChannelData(c).slice());
        const take = await keep({ sampleRate: audio.sampleRate, channels, name: file.name.replace(/\.\w+$/, '').slice(0, 60), ...(audio.notes.bpm && { bpm: audio.notes.bpm }) });
        if (take) out.push(take);
      } catch (err) {
        app.status(`No se pudo leer «${file.name}». ${err.message}`, 'bad');
      }
    }
    return out;
  }

  async function importFiles(files, trackId = null, step = app.playhead) {
    return place(await store(files), trackId, step);
  }

  /** Put stored audio in the arrangement, one after another. */
  function place(takes, trackId = null, step = app.playhead) {
    if (!takes.length) return;
    const t = trackOf(app.project, trackId)?.type === 'audio' ? trackOf(app.project, trackId) : ensureTarget();
    app.commit('Importar audio', (p) => {
      for (const take of takes) if (!p.pool.some((x) => x.id === take.id)) p.pool.push(take);
      app.sel.clips = new Set();
      let at = step;
      for (const take of takes) {
        const c = placeTake(p, t.id, take, at, take.seconds);
        app.sel.clips.add(c.id);
        at = c.start + c.length;
      }
    });
    app.sel.track = t.id;
    app.refresh();
    app.status(`${takes.length === 1 ? `«${takes[0].name}» está` : `${takes.length} audios están`} en ${t.name}, desde el compás ${Math.floor(step / STEPS_PER_BAR) + 1}.`, 'good');
  }

  // ---------- drawing ----------

  function meter() {
    const bar = el('i', 'input-level');
    const box = el('div', 'input-meter', bar);
    box.setAttribute('role', 'img');
    box.setAttribute('aria-label', 'Nivel de entrada');
    let level = 0;
    const draw = () => {
      if (!box.isConnected) return;
      const rec = app.getRecorder();
      level = Math.max(rec.isOpen ? rec.level() : 0, level * 0.92);
      bar.style.setProperty('--level', clamp((20 * Math.log10(Math.max(level, 1e-4)) + 54) / 54, 0, 1, 0).toFixed(3));
      box.dataset.zone = level >= 0.98 ? 'clip' : level > 0.5 ? 'high' : level > 0.03 ? 'good' : 'low';
      requestAnimationFrame(draw);
    };
    requestAnimationFrame(draw);
    return box;
  }

  function showWords(step) {
    if (!words?.isConnected) return;
    const p = app.project;
    const s = sectionAt(p, Math.floor(step));
    const l = pageAt(p, Math.floor(step));
    words.dir = dirOf(l?.lang);
    words.replaceChildren(el('h3', '', s?.label ?? 'Fuera de sección'), ...(l?.text.trim() ? l.text.trim().split('\n').map((x) => el('p', '', x || '\u00a0')) : [el('p', 'muted', 'La letra de esta sección aparecerá aquí mientras grabas.')]));
  }

  function inputGroup(rec, open) {
    if (!open) return group('Entrada', [el('p', 'hint', 'Se usa la señal limpia: sin cancelación de eco ni volumen automático. Ponte auriculares para que la música no entre en el micrófono.'), button('Activar el micrófono', openInput, { className: 'btn accent', icon: 'mic', key: 'mic-open' })]);
    const estimate = Math.round(rec.latencyEstimate() * 1000);
    return group('Entrada', [
      select({ label: 'Dispositivo', key: 'mic-device', options: input.devices.map((d, i) => [d.deviceId, d.label || `Entrada ${i + 1}`]), value: input.id, onChange: (v) => { input.id = v; openInput(); } }),
      select({ label: 'Canal de la interfaz', key: 'mic-channel', options: [['L', 'Entrada 1'], ['R', 'Entrada 2'], ['LR', 'Las dos (estéreo)']], value: app.ui.inputChannel, onChange: (v) => { app.ui.inputChannel = v; app.saveUi(); } }),
      meter(),
      slider({ label: 'Ganancia digital', min: 0, max: 4, value: input.gain, format: fmt.gain, key: 'mic-gain', onInput: (v) => { input.gain = v; rec.setGain(v); } }),
      slider({ label: 'Compensar retraso', min: 0, max: 400, step: 1, value: app.ui.latencyMs ?? estimate, format: fmt.ms, key: 'mic-latency', title: `Medido: ${estimate} ms. Si tu voz suena tarde respecto a la música, súbelo. Para afinarlo, graba palmadas con el metrónomo.`, onInput: (v) => { app.ui.latencyMs = Math.round(v); app.saveUi(); } }),
      checkbox({ label: 'Oírme con los efectos (solo con auriculares)', checked: input.monitor, key: 'mic-monitor', onChange: (v) => { input.monitor = v; const t = ensureTarget(); rec.setMonitor(v, app.audio.graph.input(t.id)); } }),
      checkbox({ label: 'Guardar siempre el último minuto', checked: app.ui.keepLast, key: 'mic-last', title: 'Solo en la memoria y solo con el micrófono abierto. Al cerrarlo se olvida.', onChange: (v) => { app.ui.keepLast = v; app.saveUi(); rec.keepLast(v); app.refresh(); } }),
      button('Cerrar el micrófono', closeInput, { className: 'btn small', key: 'mic-close', disabled: Boolean(busy) }),
    ]);
  }

  const bar = (step) => Math.floor(step / STEPS_PER_BAR) + 1;
  function takeGroup(open) {
    const p = app.project;
    const t = target();
    const s = p.sections.find((x) => x.id === app.sel.section) ?? sectionAt(p, app.playhead);
    const tracks = p.tracks.filter((x) => x.type === 'audio').map((x) => [x.id, x.name]);
    return group('Grabar', [
      tracks.length > 0 && select({ label: 'En la pista', key: 'rec-track', options: tracks, value: t?.id, onChange: (v) => { app.selectTrack(v); if (input.monitor) app.getRecorder().setMonitor(true, app.audio.graph.input(v)); } }),
      select({ label: 'Cuenta antes de empezar', key: 'rec-count', options: [[0, 'Sin cuenta'], [1, '1 compás'], [2, '2 compases']], value: app.ui.countIn, onChange: (v) => { app.ui.countIn = Number(v); app.saveUi(); } }),
      busy?.marks && el('p', 'lap-count', el('b', '', `Vuelta ${busy.marks.length}`), ' Las anteriores ya cuentan como tomas.'),
      busy ? button('Terminar y guardar', () => app.stop(), { className: 'btn rec-btn big', icon: 'stop', key: 'rec-go' }) : button(`Grabar desde el compás ${Math.floor(app.playhead / STEPS_PER_BAR) + 1}`, () => start(app.playhead), { className: 'btn rec-btn big', icon: 'record', key: 'rec-go' }),
      busy ? button(busy.marks ? 'Descartar todas' : 'Descartar', () => { busy.cancel = true; app.stop(); }, { className: 'btn small', key: 'rec-cancel' }) : s && button(`Solo «${s.label}»`, () => start(s.start, s.length), { className: 'btn', icon: 'record', key: 'rec-section', title: 'Empieza y termina con la sección. Repítelo: las tomas se apilan y eliges la mejor.' }),
      !busy && button(`En vueltas, compases ${bar(p.loop.start)} a ${bar(p.loop.end - 1)}`, () => start(p.loop.start, p.loop.end - p.loop.start, { laps: true }), { className: 'btn', icon: 'loop', key: 'rec-loop', title: 'Repite el bucle sin parar y guarda cada vuelta como una toma. Cambia los compases en la regla del arreglo.' }),
      open && app.ui.keepLast && !busy && button('Rescatar lo que acabo de cantar', rescue, { className: 'btn', icon: 'undo', key: 'rec-rescue', title: `Recupera lo que sonó por el micrófono en los últimos ${KEEP_SECONDS} segundos, aunque no estuvieras grabando.` }),
      filePicker('Importar audio', (files) => importFiles(files), { accept: AUDIO_ACCEPT, multiple: true, key: 'rec-import' }),
      !open && el('p', 'hint', 'También puedes arrastrar un archivo de audio al arreglo.'),
    ].filter(Boolean));
  }

  function chainGroup() {
    const t = target();
    if (!t) return null;
    return group(`Sonido de «${t.name}»`, Object.values(CHAINS).map(([name, mixer, fx]) => button(name, () => {
      app.commit(`Cadena: ${name.toLowerCase()}`, (p) => { const x = trackOf(p, t.id); Object.assign(x.mixer, mixer); Object.assign(x.fx, fx); });
      app.status(`${name}: aplicada a ${t.name}. Afínala en Sonido.`);
    }, { className: 'btn small' })));
  }

  function shelf() {
    const p = app.project;
    const placed = new Set(p.clips.flatMap((c) => c.takes ?? []));
    const loose = p.pool.filter((x) => !placed.has(x.id));
    if (!loose.length) return null;
    return group('Tomas guardadas fuera del arreglo', loose.map((x) => button(`${x.name} (${x.seconds.toFixed(1)} s)`, () => {
      const t = ensureTarget();
      app.commit('Colocar toma', (q) => { app.sel.clips = new Set([placeTake(q, t.id, x, app.playhead, x.seconds || 4).id]); });
      app.loadBuffers();
    }, { className: 'btn small', icon: 'plus', title: 'Colocarla en el cursor' })));
  }

  function midiGroup() {
    return group('Teclado de notas', [
      button('Conectar o ajustar tu teclado', () => app.setUi({ dockTab: 'midi', dockOpen: true }), { className: 'btn small', icon: 'keyboard', key: 'midi-on' }),
      el('p', 'hint', 'Sin teclado: A W S E D F T G Y H U J K toca notas; Z y X cambian de octava. Con una pista de instrumento elegida, el botón de grabar escribe lo que toques.'),
    ]);
  }

  addEventListener('beforeunload', (e) => { if (busy) e.preventDefault(); });

  return {
    get busy() { return Boolean(busy); },
    onStop, store, importFiles, place, keep,
    /** The Record button: audio on audio tracks, played notes on instruments. */
    toggle() {
      if (busy) return app.stop();
      const t = trackOf(app.project, app.sel.track);
      if (t.type === 'audio') return start(app.playhead);
      app.setRecordingNotes(!app.recordingNotes);
      if (app.recordingNotes && !app.playing && (app.project.playMode === 'pattern' || songSteps(app.project))) app.play({ countInBars: app.ui.countIn });
    },
    section: (s, options) => { ensureTarget(); return start(s.start, s.length, options); },
    onBar: (pos) => { if (pos) showWords(pos.step); },
    render(root) {
      const rec = app.audio ? app.getRecorder() : null;
      const open = rec?.isOpen ?? false;
      words = el('div', 'teleprompter small');
      const chosen = app.project.clips.filter((c) => app.sel.clips.has(c.id));
      const stacked = !busy && chosen.length === 1 && chosen[0].takes?.length > 1 ? chosen[0] : null;
      const box = el('div', 'groups', ...[stacked && compPanel(app, stacked), takeGroup(open), inputGroup(rec, open), chainGroup(), shelf(), midiGroup()].filter(Boolean));
      box.dataset.scroll = 'record';
      const t = target();
      if (t) box.style.setProperty('--c', trackLook(t).color);
      redraw(root, el('div', 'record-wrap', box, words));
      showWords(app.position() ?? app.playhead);
    },
  };
}
