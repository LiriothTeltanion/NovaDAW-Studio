// «Cantar» over the piano roll: sing over the beat, watch the line of your voice, and the notes stay in the pattern.
// The first look is live, sixteen milliseconds at a time; when it ends the whole take is heard again, calmly.
import { extractSegment } from '../audio/recorder.js';
import { followVoice, hearLine } from '../ear/client.js';
import { editNotes, MAX_BARS, notesOf, STEPS_PER_BAR } from '../project.js';
import { bestOctave } from '../humsong/play.js';
import { growPattern, seatOf, SING, sungNotes } from '../singing.js';
import { snapToScale } from '../theory.js';
import { midiToName } from '../util.js';
import { button, checkbox, el, iconButton, segmented, select } from './controls.js';
import { follower } from './humsong-live.js';
import { icon } from './icons.js';
import { pickChannels } from './record.js';

const BLOCK = 2048;
const LEAD = 0.25; // seconds kept before the first beat, for whoever comes in early
const WHY = { NotAllowedError: 'El navegador no tiene permiso para el micrófono. Actívalo en el candado de la barra de direcciones y prueba otra vez.', NotFoundError: 'No encuentro ningún micrófono conectado.', NotReadableError: 'Otro programa está usando el micrófono. Ciérralo y prueba otra vez.' };

/** @param {{ track: () => object, redraw: () => void, layer: () => HTMLCanvasElement|null, place: (step: number|null, pitch?: number) => void, y: (pitch: number) => number, zoom: () => number, row: number }} roll */
export function singPanel(app, roll) {
  const s = { on: false, phase: 'idle', bars: 0, base: true, error: '', how: { ...SING }, line: null, done: 0, before: null, last: '', lead: 0 };
  const node = el('section', 'sing-bar');
  node.setAttribute('aria-label', 'Cantar una melodía');
  let live = null; // the take under way
  let trace = []; // [{ step, midi }] what the voice drew
  let drawn = 0;
  let marks = []; // [{ step, end, pitch }] first idea of the notes
  let octave = 0;
  const name = el('b', 'sing-note', '–');
  const needle = el('i', 'sing-needle');
  const meter = el('i', 'sing-level');
  const clock = el('span', 'sing-clock', '');

  const total = () => s.bars * STEPS_PER_BAR;
  const seconds = () => 60 / app.project.bpm / 4;
  const height = (h) => { app.ui.dockHeight = h; document.documentElement.style.setProperty('--dock-h', `${h}px`); };

  function open() {
    s.on = true;
    s.bars = app.pattern().bars;
    s.phase = 'idle';
    s.error = '';
    // Room to see the voice go up and down; the panel goes back to its height afterwards.
    const tall = Math.min(470, Math.round(innerHeight * 0.56));
    s.height = app.ui.dockHeight < tall ? app.ui.dockHeight : null;
    if (s.height) height(tall);
    render();
    roll.redraw();
  }
  function close() {
    if (live) cancel();
    Object.assign(s, { on: false, line: null, before: null, phase: 'idle' });
    trace = [];
    marks = [];
    if (s.height) height(s.height);
    s.height = null;
    render();
    roll.redraw();
  }

  // ---------- the take ----------

  async function record() {
    if (live) return finish();
    const rec = app.getRecorder();
    const mine = (live = { rec, close: !rec.isOpen, off: false });
    s.error = '';
    if (app.playing) app.stop();
    try {
      if (!rec.isOpen) await rec.open();
      await rec.ctx.resume();
    } catch (err) {
      if (live === mine) live = null;
      s.error = WHY[err.name] ?? `No se pudo abrir el micrófono: ${err.message}`;
      return render();
    }
    if (mine.off) return undefined;
    // «Otra vez»: what the last take left goes away first.
    if (s.before && s.last === JSON.stringify(notesOf(app.pattern(), s.track))) putBack();
    s.before = null;
    const { ctx } = rec;
    const { transport } = app.ensureAudio();
    const track = roll.track();
    s.track = track.id;
    trace = [];
    marks = [];
    drawn = 0;
    octave = null;
    mine.lag = app.ui.latencyMs === null || app.ui.latencyMs === undefined ? rec.latencyEstimate() : app.ui.latencyMs / 1000;
    mine.brain = follower({ settle: 4, away: 0.62, quiet: 5 });
    mine.voice = followVoice(ctx.sampleRate, (heard) => hearing(mine, heard));
    let parts = [];
    let held = 0;
    rec.onBlock = ({ frame, chans }) => {
      mine.first ??= frame;
      const [one, two] = pickChannels(chans, app.ui.inputChannel);
      parts.push(two ? one.map((v, i) => (v + two[i]) / 2) : one);
      held += one.length;
      if (held < BLOCK) return;
      const block = new Float32Array(held);
      let at = 0;
      for (const p of parts) { block.set(p, at); at += p.length; }
      let peak = 0;
      for (const v of block) peak = Math.max(peak, Math.abs(v));
      mine.peak = peak;
      parts = [];
      held = 0;
      mine.voice.push(block);
    };
    rec.start();
    const countInBars = Math.max(1, app.ui.countIn);
    if (s.base) {
      app.live((p) => { p.playMode = 'pattern'; });
      transport.recording = 'voz'; // the click sounds, and nothing is muted
      mine.t0 = app.play({ countInBars, from: 0 });
      mine.transport = true;
    } else mine.t0 = clicks(mine, ctx, countInBars);
    s.phase = 'live';
    render();
    roll.redraw();
    const look = () => {
      if (live !== mine) return;
      const step = (ctx.currentTime - (ctx.outputLatency || 0) - mine.t0) / seconds();
      if (mine.transport && !app.playing) return finish(); // Space or Stop: it ends here
      if (step >= total() + 0.5) return finish();
      clock.textContent = step < 0 ? `Entras en ${Math.ceil(-step / 4)}` : `Compás ${Math.floor(step / STEPS_PER_BAR) + 1} de ${s.bars}`;
      node.dataset.count = String(step < 0);
      meter.style.setProperty('--v', String(Math.min(1, Math.sqrt(mine.peak ?? 0))));
      meter.dataset.hot = String((mine.peak ?? 0) > 0.97);
      roll.place(step >= 0 ? step : null);
      mine.frame = requestAnimationFrame(look);
    };
    mine.frame = requestAnimationFrame(look);
    return undefined;
  }

  /** Without the band: only the click, on the beat. */
  function clicks(mine, ctx, countInBars) {
    const beat = seconds() * 4;
    const from = ctx.currentTime + 0.1;
    let next = 0;
    const { monitor } = app.ensureAudio();
    const more = () => {
      while (from + next * beat < ctx.currentTime + 0.4) {
        const at = from + next * beat;
        const o = new OscillatorNode(ctx, { frequency: next % 4 ? 1000 : 1500 });
        const v = new GainNode(ctx, { gain: 0 });
        v.gain.setValueAtTime(next % 4 ? 0.16 : 0.28, at);
        v.gain.exponentialRampToValueAtTime(0.0008, at + 0.05);
        o.connect(v).connect(monitor.input);
        o.start(at);
        o.stop(at + 0.06);
        next++;
      }
    };
    more();
    mine.timer = setInterval(more, 120);
    return from + countInBars * 4 * beat;
  }

  /** New instants of the voice: draw them and guess the note. */
  function hearing(mine, { first, midi, sure }) {
    if (live !== mine) return;
    const { sampleRate } = mine.rec.ctx;
    const seat = seatOf(roll.track());
    midi.forEach((m, i) => {
      const time = mine.first / sampleRate + (first + i) * 0.016 - mine.lag - mine.t0;
      const step = time / seconds();
      if (step < -0.5 || step > total()) return;
      const on = sure[i] > 0.5;
      if (on) octave ??= 12 * (s.how.octave === 'auto' ? bestOctave([{ pitch: Math.round(m), length: 4 }], seat) : s.how.octave);
      trace.push({ step, midi: on ? m + (octave ?? 0) : 0 });
      const change = mine.brain.hear(on ? m : 0);
      const open = marks.at(-1);
      if (open && !open.shut) open.end = step;
      if (change.off && open) open.shut = true;
      if (change.on) { if (open) open.shut = true; marks.push({ step: Math.max(0, step - 3 * 0.016 / seconds()), end: step, pitch: change.on + (octave ?? 0), shut: false }); }
    });
    const m = trace.at(-1)?.midi;
    if (m) {
      const near = Math.round(m);
      name.textContent = midiToName(near);
      name.dataset.home = String(snapToScale(near, app.project.key, app.project.mode) === near);
      needle.style.setProperty('--c', String(Math.max(-1, Math.min(1, (m - near) * 2))));
      roll.place(undefined, near);
    }
    paint();
  }

  function release(mine) {
    mine.off = true;
    live = null;
    cancelAnimationFrame(mine.frame);
    clearInterval(mine.timer);
    mine.voice?.stop();
    mine.rec.onBlock = null;
    roll.place(null);
  }
  function cancel() {
    const mine = live;
    if (!mine) return;
    release(mine);
    if (mine.transport && app.playing) app.stop();
    mine.rec.stop?.();
    if (mine.close) mine.rec.close();
  }

  async function finish() {
    const mine = live;
    if (!mine || mine.ending) return;
    mine.ending = true;
    cancelAnimationFrame(mine.frame);
    const { rec } = mine;
    const { ctx } = rec;
    const until = Math.min(ctx.currentTime, mine.t0 + total() * seconds() + 0.1);
    if (mine.transport && app.playing) app.stop();
    clearInterval(mine.timer);
    // The last syllable is still on its way through the interface.
    await new Promise((r) => { setTimeout(r, (mine.lag + 0.12) * 1000); });
    const chunks = await rec.stop();
    const length = Math.round((until - mine.t0 + LEAD) * ctx.sampleRate);
    const channels = length > ctx.sampleRate * (LEAD + 0.3) ? pickChannels(extractSegment(chunks, Math.round((mine.t0 + mine.lag - LEAD) * ctx.sampleRate), length, rec.channels), app.ui.inputChannel) : null;
    release(mine);
    if (mine.close) rec.close();
    if (!s.on) return;
    if (!channels) { s.phase = 'idle'; s.error = 'Fue muy corto. Canta al menos un compás.'; render(); return; }
    s.phase = 'reading';
    s.done = 0;
    render();
    const bar = node.querySelector('.sing-read i');
    s.line = await hearLine(channels, ctx.sampleRate, (v) => bar?.style.setProperty('--v', String(v)));
    if (!s.on) return;
    s.lead = LEAD;
    write(true);
  }

  // ---------- the notes ----------

  const notes = () => sungNotes(s.line, { bpm: app.project.bpm, key: app.project.key, mode: app.project.mode, lead: s.lead, steps: total(), track: roll.track() }, s.how);

  /** Put the notes in the pattern. The first time is a step of the history; then they follow the options. */
  function write(fresh = false) {
    const found = notes();
    trace = [];
    marks = [];
    if (!found.length) {
      s.phase = 'idle';
      s.error = 'No oí una nota clara. Canta con «la» o «ta», cerca del micrófono y con auriculares si suena la base.';
      if (!fresh && s.before) putBack();
      render();
      return roll.redraw();
    }
    const change = (p) => {
      const pattern = p.patterns[p.currentPattern];
      s.before ??= { pattern: p.currentPattern, notes: structuredClone(notesOf(pattern, s.track)) };
      const reach = Math.ceil(Math.max(...found.map((n) => n.step + 0.01)) / STEPS_PER_BAR);
      if (reach > pattern.bars) growPattern(pattern, reach, s.track);
      const own = editNotes(pattern, s.track);
      own.splice(0, own.length, ...(s.how.replace ? [] : structuredClone(s.before.notes)), ...found);
    };
    if (fresh) app.commit('Cantar una melodía', change);
    else { app.live(change); app.refresh(); }
    s.last = JSON.stringify(notesOf(app.pattern(), s.track));
    s.phase = 'done';
    s.count = found.length;
    render();
    if (fresh) app.status(`${found.length} notas en «${roll.track().name}». Pulsa Espacio para oírlas; Ctrl + Z las quita.`, 'good');
    return undefined;
  }
  function putBack() {
    app.live((p) => { const pattern = p.patterns[s.before.pattern]; if (s.before.notes.length) pattern.notes[s.track] = s.before.notes; else delete pattern.notes[s.track]; });
    app.refresh();
  }
  const mine = () => s.phase === 'done' && s.before?.pattern === app.project.currentPattern && s.track === roll.track()?.id && s.last === JSON.stringify(notesOf(app.pattern(), s.track));
  function set(change) {
    Object.assign(s.how, change);
    if (mine()) write();
    else render();
  }

  // ---------- drawing ----------

  /** The voice over the grid: only what is new, unless the grid was drawn again. */
  function paint(all = false) {
    const canvas = roll.layer();
    if (!canvas) return;
    const g = canvas.getContext('2d');
    const z = roll.zoom();
    const middle = (midi) => roll.y(midi) + roll.row / 2;
    if (all) drawn = 0;
    if (!drawn) { g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, canvas.width, canvas.height); g.restore(); }
    const color = getComputedStyle(node).getPropertyValue('--sing') || '#ff6fae';
    const open = marks.at(-1);
    g.fillStyle = color;
    for (const n of drawn ? (open ? [open] : []) : marks) {
      // Each stretch is painted once: its alpha would add up otherwise.
      const from = n.painted && drawn ? n.painted : n.step;
      if (n.end <= from) continue;
      g.globalAlpha = 0.3;
      g.fillRect(from * z, roll.y(n.pitch) + 1, (n.end - from) * z, roll.row - 3);
      n.painted = n.end;
    }
    g.globalAlpha = 1;
    g.strokeStyle = color;
    g.lineWidth = 2;
    g.lineCap = 'round';
    g.beginPath();
    for (let i = Math.max(1, drawn); i < trace.length; i++) {
      const [a, b] = [trace[i - 1], trace[i]];
      if (!a.midi || !b.midi || Math.abs(a.midi - b.midi) > 4) continue;
      g.moveTo(a.step * z, middle(a.midi));
      g.lineTo(b.step * z, middle(b.midi));
    }
    g.stroke();
    drawn = trace.length;
  }

  function render() {
    node.hidden = !s.on;
    node.dataset.phase = s.phase;
    if (!s.on) return node.replaceChildren();
    const busy = s.phase === 'live' || s.phase === 'reading';
    const round = el('button', 'sing-mic', icon(s.phase === 'live' ? 'stop' : 'mic'));
    round.type = 'button';
    round.dataset.key = 'sing-mic';
    round.disabled = s.phase === 'reading';
    round.setAttribute('aria-label', s.phase === 'live' ? 'Parar y escribir las notas' : 'Empezar a cantar');
    round.addEventListener('click', () => (s.phase === 'live' ? finish() : record()));
    const parts = [round];
    if (s.phase === 'live') parts.push(el('div', 'sing-now', name, el('div', 'sing-tune', needle), el('div', 'sing-meter', meter)), clock, el('span', 'hint', 'Púlsalo otra vez, o Espacio, para terminar antes.'));
    else if (s.phase === 'reading') parts.push(el('div', 'sing-read', el('span', '', 'Escuchando tu voz con calma…'), el('i')));
    else {
      parts.push(el('p', s.error ? 'problem' : 'sing-say', s.error || (s.phase === 'done' ? `${s.count} notas escritas. Ajústalas aquí o retócalas a mano en la rejilla.` : 'Pulsa y canta con «la», «ta» o silbando. Hay un compás de cuenta.')));
      const synths = app.project.tracks.filter((x) => x.type === 'synth');
      parts.push(select({ label: 'Para', className: 'inline', key: 'sing-track', options: synths.map((x) => [x.id, x.name]), value: roll.track()?.id, onChange: (v) => { app.selectTrack(v); render(); } }));
      if (s.phase !== 'done') parts.push(
        select({ label: 'Compases', className: 'inline', key: 'sing-bars', options: Array.from({ length: MAX_BARS }, (_, i) => [i + 1, String(i + 1)]), value: s.bars, onChange: (v) => { s.bars = Number(v); render(); roll.redraw(); } }),
        segmented([[true, 'Con la base'], [false, 'Solo el clic']], s.base, (v) => { s.base = v === true || v === 'true'; render(); }, 'Qué suena mientras cantas'));
      parts.push(
        select({ label: 'Ritmo', className: 'inline', key: 'sing-grid', options: [[0, 'Como lo canté'], [1, 'Semicorchea'], [2, 'Corchea'], [4, 'Negra']], value: s.how.grid, onChange: (v) => set({ grid: Number(v) }) }),
        select({ label: 'Octava', className: 'inline', key: 'sing-octave', options: [['auto', 'La del instrumento'], [-1, 'Una menos'], [0, 'La mía'], [1, 'Una más'], [2, 'Dos más']], value: s.how.octave, onChange: (v) => set({ octave: v === 'auto' ? v : Number(v) }) }),
        checkbox({ label: 'A la escala', checked: s.how.scale, key: 'sing-scale', onChange: (v) => set({ scale: v }) }),
        checkbox({ label: 'Con mi expresión', checked: s.how.feeling, key: 'sing-feel', onChange: (v) => set({ feeling: v }) }),
        checkbox({ label: 'Quitar lo que había', checked: Boolean(s.how.replace), key: 'sing-swap', onChange: (v) => set({ replace: v }) }));
      if (s.phase === 'done') parts.push(button('Oír', () => { app.live((p) => { p.playMode = 'pattern'; }); app.run.play?.(); }, { className: 'btn small', icon: 'play', key: 'sing-hear' }));
    }
    parts.push(el('span', 'spacer'), iconButton('close', busy ? 'Dejarlo' : 'Cerrar', close, { key: 'sing-close' }));
    node.replaceChildren(...parts);
    return undefined;
  }

  render();
  return {
    node, open, close, record, paint: () => paint(true),
    get on() { return s.on; },
    get live() { return Boolean(live); },
    get steps() { return s.on && s.phase !== 'done' ? total() : 0; },
    toggle() { if (s.on) close(); else open(); },
  };
}
