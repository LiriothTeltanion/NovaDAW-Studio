// «Tararear y crear música»: sing something, see it as notes, give it to an instrument and grow a band around it.
// Four steps over one lit stage. Nothing touches the open song until the last button.
import { decodeSound } from '../audio/decode.js';
import { placeTake } from '../arrange.js';
import { extractSegment } from '../audio/recorder.js';
import { fetchZones, libraryEntry } from '../library/bank.js';
import { playSynthNote } from '../audio/instruments.js';
import { heardNotes } from '../humsong/listen.js';
import { nameHits, spread, teach } from '../humsong/mouth.js';
import { addToSong, barsOf, beatPattern, buildSong, harmonies, hear, heardHits, layersOf, LAYER_IDS, looksLikeBeats, PLAYER, sketchOf, styleOf, understand } from '../humsong.js';
import { pitchNow, voiceReader } from '../humsong/pitch.js';
import { findPulse } from '../humsong/pulse.js';
import { playerEntry, soundOf } from '../humsong/play.js';
import { liveSinger } from './humsong-live.js';
import { setTrackPreset } from '../genres.js';
import { firstPart, firstPlayer, readProfile } from '../you.js';
import { hasContent, makeTrack, songSteps } from '../project.js';
import { scaleClasses } from '../theory.js';
import { asset } from '../assets.js';
import { button, dialog, el } from './controls.js';
import { icon } from './icons.js';
import { bandPanel, playerPanel, tunePanel, voicePanel } from './humsong-panels.js';
import { humStage } from './humsong-stage.js';
import { pickChannels } from './record.js';

const DRAFT = 'hum-draft'; // the recording while the window is open, only in memory
const LONGEST = 90; // seconds
const LESSON = 7;
const STEPS = [['Tu voz', 'mic'], ['Tu melodía', 'pencil'], ['Quién la toca', 'keys'], ['La banda', 'spark']];
const FAMILY_COLOR = { cuerdas: '#ffb46b', maderas: '#8fe39a', metales: '#ffd24d', teclas: '#8fb8ff', guitarras: '#ff8a5c', bajos: '#9a9cff', laminas: '#7ee8ff', percusion: '#ffa36b', mundo: '#ff8fc7', tuyas: '#c79bff' };
let unfinished = null; // closing by accident does not lose the take: it waits until the page is left
const pause = () => new Promise((r) => { setTimeout(r, 0); });

export function humSongDialog(app) {
  const s = {
    step: 0, part: firstPart(readProfile(app.ui.you)), phase: 'idle', done: 0, error: '', note: '',
    count: 0, countBpm: Math.round(app.project.bpm), selected: null, bar: null,
    tune: null, beat: null, // what was brought: { channels, rate, name, line, … }
    player: { ...PLAYER, lib: firstPlayer(readProfile(app.ui.you)) }, chosen: false, family: 'cuerdas',
    style: 'balada', layers: layersOf('balada'), harmony: null, harmonyId: 'emotiva', chords: null, edited: false, form: 'corta', take: 0,
    live: false, teaching: null, name: 'Canción tarareada', keepVoice: false, where: 'final', fitKey: true,
  };
  if (unfinished) Object.assign(s, unfinished, { phase: 'idle', error: '', preparing: null, note: 'Sigues donde lo dejaste.' });
  unfinished = null;
  let gone = false;
  let done = false;
  let playing = null; // { what, at, from, length, bpm }
  let asked = 0; // number of the last thing asked to sound: older ones are ignored
  let session = null; // recording under way
  let again = null;

  const d = dialog('Tararear y crear música', '', { className: 'humsong', onClose: close });
  const scene = el('div', 'hs-scene');
  const hero = el('div', 'hs-hero');
  const chordRow = el('div', 'hs-chords');
  const hud = el('div', 'hs-hud');
  const stage = humStage({
    onSelect(i) { s.selected = i; draw(); if (i !== null && s.part === 'tune') sound(notes()[i].pitch); },
    onPitch(i, pitch) { sound(pitch); },
    onDrop(i, pitch) { editNote(i, pitch); },
    onKind(i, kind) {
      s.beat.hits[i] = { ...s.beat.hits[i], kind, fixed: true };
      if (s.alike !== false) s.beat.hits = spread(s.beat.hits);
      readBeat();
      touched();
    },
    onDelete: remove, onMerge: merge,
  });
  const roll = el('div', 'hs-roll', stage.node, chordRow);
  const view = el('div', 'hs-stage', scene, hud, roll, hero);
  const rail = el('nav', 'hs-rail');
  rail.setAttribute('aria-label', 'Pasos');
  const panel = el('section', 'hs-panel');
  panel.dataset.scroll = 'panel';
  const foot = el('footer', 'hs-foot');
  d.fill(el('div', 'hs', rail, view, panel, foot));

  // ---------- what is known ----------

  const got = () => s.tune?.got ?? null;
  const notes = () => got()?.notes ?? [];
  const bpm = () => got()?.bpm ?? s.beat?.bpm ?? 100;
  const tone = () => ({ key: got()?.key ?? s.beat?.key ?? 9, mode: got()?.mode ?? s.beat?.mode ?? 'aeolian' });
  const bars = () => barsOf(notes(), s.beat);
  const ready = () => notes().length > 0 || Boolean(s.beat?.pattern.hits.length);
  const color = () => FAMILY_COLOR[playerEntry(s.player.lib)?.family] ?? (s.player.lib.startsWith('preset:') ? '#8f9bff' : '#ffb46b');

  function readTune() {
    s.tune.got = understand(s.tune.line, s.tune.found, s.tune.opt);
    if (s.beat) readBeat();
    harmonise();
  }
  /** A beat follows the tempo of the tune when there is one. */
  function readBeat() {
    const b = s.beat;
    const times = b.hits.map((h) => h.start);
    const weights = b.hits.map((h) => h.level);
    const pulse = findPulse(times, { fixed: got()?.bpm ?? b.fixed ?? null, weights });
    const kicks = b.hits.filter((h) => h.kind === 'kick');
    let first = b.first ?? kicks[0]?.start ?? times[0] ?? 0;
    if (b.first === null) first = pulse.first + Math.round((first - pulse.first) / pulse.beat) * pulse.beat;
    while (times[0] < first - pulse.beat / 8) first -= 4 * pulse.beat; // something came before the first kick
    Object.assign(b, { bpm: Math.round(pulse.bpm * 10) / 10, clock: { beat: pulse.beat, first, beats: null } });
    b.pattern = beatPattern(b.hits, b.clock);
    Object.assign(b, { lanes: b.pattern.lanes, bars: b.pattern.bars });
    if (!s.tune) harmonise();
  }
  function harmonise() {
    s.options = harmonies(notes(), { ...tone(), bars: bars() });
    if (!s.edited || s.chords?.length !== bars()) { s.edited = false; s.chords = s.options.find((h) => h.id === s.harmonyId).chords; }
  }
  /** Something changed: redraw, and if it was sounding, let it sound changed. */
  function touched() {
    draw();
    touchedSoft();
  }
  function touchedSoft() {
    if (!playing) return;
    clearTimeout(again);
    const { what } = playing;
    again = setTimeout(() => { if (playing && !gone) listen(what); }, 380);
  }

  function editNote(i, pitch) {
    const n = s.tune.found[i];
    s.tune.found[i] = { ...n, pitch, midi: pitch, fixed: true };
    s.selected = i;
    readTune();
    sound(pitch);
    touched();
  }
  function remove(i = s.selected) {
    if (i === null) return;
    const list = s.part === 'tune' ? s.tune.found : s.beat.hits;
    if (list.length < 2) return say('Queda una sola. Si no te sirve, graba otra vez.');
    list.splice(i, 1);
    s.selected = Math.min(i, list.length - 1);
    if (s.part === 'tune') readTune(); else readBeat();
    touched();
  }
  function merge(i = s.selected) {
    const list = s.tune?.found;
    if (s.part !== 'tune' || i === null || !list[i + 1]) return;
    const [a, b] = [list[i], list[i + 1]];
    list.splice(i, 2, { ...a, end: b.end, level: Math.max(a.level, b.level), fall: b.fall, phraseEnd: b.phraseEnd, fixed: true, midi: a.pitch });
    readTune();
    touched();
  }
  function retune(change) {
    Object.assign(s.tune.opt, change);
    readTune();
    s.tune.opt.first = got().first;
    s.edited = 'key' in change || 'mode' in change ? false : s.edited;
    harmonise();
    touched();
  }

  // ---------- bringing the sound ----------

  const friendly = (err) => ({ NotAllowedError: 'El navegador no tiene permiso para el micrófono. Actívalo en el candado de la barra de direcciones y vuelve a pulsar.', NotFoundError: 'No encuentro ningún micrófono conectado. Conéctalo o elige un archivo.', NotReadableError: 'Otra aplicación está usando el micrófono. Ciérrala y vuelve a probar.' }[err.name] ?? `No se pudo abrir el micrófono: ${err.message}`);

  async function record() {
    if (session) return finishRecording();
    hush();
    if (app.playing) app.stop();
    const rec = app.getRecorder();
    const mine = { rec, close: !rec.isOpen, off: false };
    session = mine;
    s.error = '';
    try {
      if (!rec.isOpen) await rec.open();
    } catch (err) {
      session = null;
      s.error = friendly(err);
      return draw();
    }
    if (gone || mine.off) return dropSession(mine);
    const { ctx } = rec;
    mine.ear = new AnalyserNode(ctx, { fftSize: 4096 });
    mine.block = new Float32Array(4096);
    rec.gain.connect(mine.ear);
    const beat = 60 / s.countBpm;
    const beats = s.count * 4;
    if (s.live && s.part === 'tune' && !s.teaching) mine.singer = liveSinger(app, s.player, got() ? tone() : {});
    mine.t0 = ctx.currentTime + (beats ? 0.12 : 0);
    for (let i = 0; i < beats; i++) tick(ctx, mine.t0 + i * beat, i % 4 === 0);
    mine.start = mine.t0 + beats * beat;
    mine.beat = beat;
    rec.start();
    s.phase = beats ? 'count' : 'live';
    s.selected = null;
    draw();
    stage.show({ mode: 'live' });
    const look = () => {
      if (session !== mine) return;
      const t = ctx.currentTime;
      if (s.phase === 'count') {
        const left = Math.ceil((mine.start - t) / beat);
        if (left <= 0) { s.phase = 'live'; draw(); } else if (left !== mine.left) { mine.left = left; mine.number?.replaceChildren(String(((beats - left) % 4) + 1)); }
      }
      mine.ear.getFloatTimeDomainData(mine.block);
      let peak = 0;
      for (let i = 3072; i < 4096; i++) peak = Math.max(peak, Math.abs(mine.block[i]));
      mine.top = Math.max(mine.top ?? 0, peak);
      const heard = peak > 0.006 && s.part === 'tune' ? pitchNow(mine.block, ctx.sampleRate) : 0;
      // For playing along only the last instants count: half the delay.
      if (mine.singer && s.phase === 'live') mine.singer.feed(peak > 0.006 ? pitchNow(mine.block.subarray(2048), ctx.sampleRate) : 0, peak);
      stage.feed({ t, midi: heard, level: Math.min(1, peak) });
      if (mine.time && s.phase === 'live') mine.time.textContent = clockText(t - mine.start);
      if (mine.meter) { mine.meter.style.setProperty('--v', String(Math.min(1, Math.sqrt(peak)))); mine.meter.dataset.hot = peak > 0.97; }
      if (t - mine.start > (s.teaching ? LESSON : LONGEST)) return finishRecording();
      mine.frame = requestAnimationFrame(look);
    };
    mine.frame = requestAnimationFrame(look);
  }
  function tick(ctx, at, strong) {
    const o = new OscillatorNode(ctx, { frequency: strong ? 1500 : 1000 });
    const v = new GainNode(ctx, { gain: 0 });
    v.gain.setValueAtTime(strong ? 0.35 : 0.22, at);
    v.gain.exponentialRampToValueAtTime(0.0008, at + 0.05);
    o.connect(v).connect(app.audio.monitor.input);
    o.start(at);
    o.stop(at + 0.06);
  }
  function dropSession(mine) {
    if (!mine) return;
    mine.off = true;
    mine.singer?.stop();
    cancelAnimationFrame(mine.frame);
    try { mine.rec.gain.disconnect(mine.ear); } catch { /* it never got connected */ }
    if (mine.close) mine.rec.close();
    if (session === mine) session = null;
  }
  async function finishRecording() {
    const mine = session;
    if (!mine?.start || mine.ending) return;
    mine.ending = true;
    const { rec } = mine;
    const chunks = await rec.stop();
    const { ctx } = rec;
    const lag = s.count ? (app.ui.latencyMs === null || app.ui.latencyMs === undefined ? rec.latencyEstimate() : app.ui.latencyMs / 1000) : 0;
    // A count leaves half a beat of room, for whoever comes in early.
    const lead = s.count ? Math.min(0.3, mine.beat / 2) : 0;
    const from = Math.round((mine.start + lag - lead) * ctx.sampleRate);
    const last = chunks.at(-1);
    const length = last ? last.frame + (last.chans[0]?.length ?? 0) - from : 0;
    const channels = length > 0 ? pickChannels(extractSegment(chunks, from, length, rec.channels), app.ui.inputChannel) : null;
    dropSession(mine);
    if (gone) return;
    if (s.teaching) return learn(channels, ctx.sampleRate);
    if (!channels || length < ctx.sampleRate * 0.4) { s.phase = 'idle'; s.error = 'Fue muy corto. Canta al menos un par de segundos.'; return draw(); }
    await take({ channels, rate: ctx.sampleRate, name: 'Tarareo' }, s.count ? { bpm: s.countBpm, first: lead } : {});
  }

  /** Several times the same mouth sound: its colour is kept, never the recording. */
  function learn(channels, rate) {
    const kind = s.teaching;
    s.teaching = null;
    s.phase = 'idle';
    const hits = channels ? heardHits(channels, rate) : [];
    if (hits.length < 2) s.error = 'Necesito oírlo al menos dos veces, con un poco de silencio entre medias.';
    else {
      app.ui.mouth = teach(app.ui.mouth, kind, hits.map((h) => h.colour));
      app.saveUi();
      s.note = `Aprendido con ${hits.length} ejemplos.`;
      if (s.beat) { s.beat.hits = nameHits(s.beat.hits, app.ui.mouth); readBeat(); }
    }
    draw();
  }
  function lesson(kind) { s.teaching = kind; s.part = 'beat'; s.note = ''; record(); }
  /** Listen again to the same take with other ears. */
  function rehear(change) {
    s.tune.ear = { ...s.tune.ear, ...change };
    const found = heardNotes(s.tune.line, s.tune.ear);
    if (!found.length) return say('Con esos ajustes no queda ninguna nota. Sube el detalle o baja la duración mínima.');
    s.tune.found = found;
    s.selected = null;
    readTune();
    touched();
  }

  async function fromFile(file) {
    try {
      const audio = await decodeSound(app.ensureAudio().ctx, file);
      await take(fromBuffer(audio, file.name.replace(/\.\w+$/, '')));
    } catch (err) {
      s.phase = 'idle';
      s.error = `No pude leer «${file.name}». ${err.message}`;
      draw();
    }
  }
  const fromBuffer = (audio, name) => ({ rate: audio.sampleRate, name: name.slice(0, 40), channels: Array.from({ length: Math.min(2, audio.numberOfChannels) }, (_, c) => audio.getChannelData(c).slice(0, Math.floor(LONGEST * audio.sampleRate))) });

  /** Listen to what came in, tell a tune from a beat, and move on. */
  async function take(sound, known = {}) {
    hush();
    s.phase = 'reading';
    s.error = '';
    s.note = '';
    s.done = 0;
    draw();
    const reader = voiceReader(sound.channels, sound.rate);
    while (reader.read(120)) { s.done = reader.progress; progress(); await pause(); if (gone) return; }
    const line = reader.finish();
    const top = Math.max(0, ...line.level);
    s.phase = 'idle';
    if (top < 0.002) { s.error = 'Casi no llega sonido. Revisa que el micrófono sea el correcto y sube su volumen.'; return draw(); }
    const drums = s.part === 'beat' || (!s.tune && !s.beat && looksLikeBeats(line));
    if (drums) {
      const hits = heardHits(sound.channels, sound.rate, app.ui.mouth);
      if (hits.length < 3) { s.error = 'No oigo golpes claros. Prueba «pum, chis, ka» cerca del micrófono, con un poco de aire entre ellos.'; return draw(); }
      if (s.part !== 'beat') s.note = 'Esto suena a beatbox: lo leo como batería. Si era una melodía, vuelve a «Tu voz», elige «Una melodía» y prueba otra vez.';
      s.part = 'beat';
      s.beat = { ...sound, line, hits, first: null, fixed: known.bpm ?? null, key: 9, mode: 'aeolian' };
      readBeat();
      s.beat.fixed ??= s.beat.bpm;
      s.layers.bateria.on = true;
      if (!s.tune) Object.assign(s, { style: 'trap', layers: { ...layersOf('trap'), bateria: { on: true, amount: 0.8 } }, form: 'melodia' });
      harmonise();
    } else {
      const found = hear(sound.channels, sound.rate, { line, hint: empty() ? null : app.project.bpm, ...known });
      if (!found.notes.length) { s.error = 'No oigo una nota clara. Canta con «la» o «ta», una voz sola, cerca del micrófono y sin música de fondo.'; return draw(); }
      s.tune = { ...sound, line, found: found.heard, ear: {}, sure: found.sure, got: found, opt: { bpm: found.bpm, first: found.first, key: found.key, mode: found.mode, grid: 1, free: false, strict: false } };
      if (!s.chosen) { const id = found.bpm < 86 ? 'balada' : found.bpm > 126 ? 'altrock' : 'pop'; Object.assign(s, { style: id, layers: layersOf(id), player: { ...PLAYER, lib: styleOf(id).lead, grit: styleOf(id).grit ?? 0 }, family: libraryEntry(styleOf(id).lead).family }); }
      s.edited = false;
      readTune();
    }
    s.selected = null;
    s.step = 1;
    draw();
  }

  // ---------- sounding ----------

  function hush() {
    asked++;
    clearTimeout(again);
    playing = null;
    s.preparing = null;
    stage.follow(null);
    app.preview(null);
  }
  /** One note with the chosen instrument, while a note is moved. */
  function sound(pitch) {
    if (playing) return;
    const { ctx, monitor } = app.ensureAudio();
    const look = soundOf(s.player);
    const t = makeTrack({ kind: 'lead' });
    setTrackPreset(t, look.preset);
    Object.assign(t.synth, look.synth);
    const entry = playerEntry(s.player.lib);
    let p = pitch;
    while (p < entry.lo) p += 12;
    while (p > entry.hi) p -= 12;
    const mine = (sound.last = {});
    (t.synth.lib ? fetchZones(t.synth.lib, { art: t.synth.art, midi: p, vel: 0.8 }) : Promise.resolve(true)).then((ok) => { if (ok && sound.last === mine && !gone && !playing) playSynthNote(ctx, t.synth, p, ctx.currentTime + 0.01, 0.4, 0.55, monitor.input); });
  }
  const sketch = (more = {}) => sketchOf({ notes: notes(), bpm: bpm(), ...tone(), style: s.style, form: s.form, player: s.player, layers: s.layers, chords: s.chords, harmony: s.harmony, beats: s.beat, name: s.name, take: s.take, ...more });
  const silent = () => Object.fromEntries(LAYER_IDS.map((id) => [id, { on: id === 'bateria' && !s.tune, amount: 0.7 }]));

  /** The recording as a track that lines up with the notes. */
  function addVoice(p, at, mute) {
    const src = s.part === 'beat' && s.beat ? s.beat : s.tune ?? s.beat;
    const { beat, first } = src.got?.clock ?? src.clock;
    const t = makeTrack({ kind: 'mic', name: s.tune ? 'Mi tarareo' : 'Mi beatbox' });
    t.mixer.mute = mute;
    p.tracks.push(t);
    const start = first < 0 ? Math.ceil((-first / beat) * 4) : 0;
    const clip = placeTake(p, t.id, { id: src.id ?? DRAFT, name: src.name }, at + start, src.channels[0].length / src.rate - Math.max(0, first));
    clip.trimMs = Math.max(0, first * 1000);
    return clip;
  }
  function compared(what) {
    const p = buildSong(sketch({ layers: silent(), form: 'melodia', ...(s.part === 'beat' && s.beat && { notes: [], layers: { ...silent(), bateria: { on: true, amount: 0.75 } } }) }));
    p.bpm = bpm(); // the exact one, so the voice does not drift away
    if (what === 'voz') { p.clips = []; p.tracks = []; }
    if (what !== 'notas') {
      const src = s.part === 'beat' && s.beat ? s.beat : s.tune ?? s.beat;
      app.buffers.set(DRAFT, toBuffer(src));
      addVoice(p, 0, false);
      if (what === 'voz') p.tracks[0].mixer.volume = 1.1;
    }
    return { song: p, range: { start: 0, end: bars() * 16 } };
  }
  function toBuffer(src) {
    const b = new AudioBuffer({ length: src.channels[0].length, numberOfChannels: src.channels.length, sampleRate: src.rate });
    src.channels.forEach((x, c) => b.copyToChannel(x, c));
    return b;
  }

  /** what: voz | notas | ambas | frase | parte | todo */
  async function listen(what) {
    const mine = ++asked;
    clearTimeout(again);
    s.preparing = what;
    playing = null;
    stage.follow(null);
    drawHands();
    await new Promise((r) => { requestAnimationFrame(() => setTimeout(r, 0)); });
    if (gone || mine !== asked) return;
    try {
      let job;
      if (['voz', 'notas', 'ambas'].includes(what)) job = compared(what);
      else if (what === 'frase') { const { song } = compared('notas'); job = { song, range: { start: 0, end: Math.min(4, bars()) * 16 } }; } else {
        const song = buildSong(sketch());
        const best = song.sections.reduce((a, x) => (x.label === 'Coro' && a.label !== 'Coro' ? x : a));
        job = { song, range: what === 'todo' ? { start: 0, end: songSteps(song) } : { start: best.start, end: best.start + best.length }, sections: song.sections };
      }
      const ok = await app.preview(job.song, () => { if (mine === asked) { playing = null; stage.follow(null); if (!gone) drawHands(); } }, { range: job.range, loops: 1 });
      if (gone || mine !== asked) { if (gone) app.preview(null); return; }
      s.preparing = null;
      if (!ok) return drawHands();
      const rate = (job.song.bpm * 4) / 60000;
      const began = performance.now();
      playing = { what };
      stage.follow(() => {
        const at = job.range.start + (performance.now() - began) * rate;
        if (at > job.range.end) return null;
        const part = job.sections?.find((x) => at >= x.start && at < x.start + x.length);
        // The last section only brings back the final bars.
        return part ? at - part.start + (part.label === 'Outro' ? Math.max(0, bars() * 16 - part.length) : 0) : at;
      });
      drawHands();
    } catch (err) {
      if (mine !== asked) return;
      s.preparing = null;
      s.error = err.message;
      draw();
    }
  }
  const toggle = (what) => { if (playing?.what === what || s.preparing === what) { hush(); drawHands(); } else listen(what); };

  // ---------- finishing ----------

  async function keepVoice() {
    const src = s.tune ?? s.beat;
    const kept = await app.panels.dock.record.keep({ sampleRate: src.rate, channels: src.channels, name: s.tune ? 'Mi tarareo' : 'Mi beatbox', bpm: Math.round(bpm()) });
    if (kept) src.id = kept.id;
    return kept;
  }
  /** Semitones that bring the tune to the key of the open song. */
  function shiftToSong() {
    const own = tone();
    const home = scaleClasses(app.project.key, app.project.mode);
    let best = { by: 0, same: -1 };
    for (const by of [0, 1, -1, 2, -2, 3, -3, 4, -4, 5, -5, 6]) {
      const same = [...scaleClasses((own.key + by + 12) % 12, own.mode)].filter((n) => home.has(n)).length;
      if (same > best.same) best = { by, same };
    }
    return best.by;
  }
  async function create() {
    hush();
    let song;
    try { song = buildSong(sketch()); } catch (err) { return say(err.message); }
    if (s.keepVoice && await keepVoice()) addVoice(song, 0, true);
    done = true;
    d.close();
    await app.openProject(song, `«${song.name}» lista: ${song.tracks.length} pistas con notas que puedes editar. Pulsa reproducir. Con Deshacer vuelves a la canción de antes.`, { label: 'Crear canción de un tarareo' });
    app.run.zoomFit();
  }
  const empty = () => !app.project.clips.length && !Object.values(app.project.patterns).some((x) => app.project.tracks.some((t) => hasContent(x, t.id)));
  async function add() {
    hush();
    const by = s.fitKey && s.tune && !empty() ? shiftToSong() : 0;
    const turn = (n) => (n === null || n === undefined ? n : (n + by + 12) % 12);
    const at = s.where === 'inicio' ? 0 : s.where === 'cursor' ? Math.floor(app.playhead / 16) * 16 : Math.ceil(songSteps(app.project) / 16) * 16;
    let song;
    try {
      song = buildSong(sketch({ key: turn(tone().key), notes: notes().map((n) => ({ ...n, pitch: n.pitch + by })), chords: s.chords.map((c) => ({ ...c, root: turn(c.root), bass: turn(c.bass) })) }));
      addToSong(app.cloneProject(), song, { at }); // a rehearsal: if it does not fit, the song stays untouched
    } catch (err) { return say(err.message); }
    const voice = s.keepVoice && await keepVoice();
    const before = app.project.tracks.length;
    app.commit('Añadir la música del tarareo', (p) => {
      const added = addToSong(p, song, { at });
      if (voice && p.tracks.length < 48) addVoice(p, at, true);
      p.playMode = 'song';
      app.sel.clips = new Set(added.clips);
      app.sel.track = added.tracks[0];
    });
    done = true;
    d.close();
    app.setPlayheadStart(at);
    app.run.zoomFit();
    app.status(`${app.project.tracks.length - before} pistas nuevas desde el compás ${at / 16 + 1}${by ? `, llevadas al tono de tu canción (${by > 0 ? '+' : '−'}${Math.abs(by)} semitonos)` : ''}. Lo que ya tenías sigue igual; Deshacer las quita de una vez.`, 'good');
  }
  function say(text) { s.error = text; draw(); }

  // ---------- drawing ----------

  const clockText = (t) => `${Math.floor(Math.max(0, t) / 60)}:${String(Math.floor(Math.max(0, t)) % 60).padStart(2, '0')}`;
  function paintScene() {
    const family = libraryEntry(s.player.lib)?.family ?? (s.player.lib.startsWith('preset:') ? 'horizonte' : 'cuerdas');
    const [main, spare] = s.step === 3 ? [`art/fondos/${styleOf(s.style).art}.webp`, 'art/fondos/epica.webp'] : s.step === 2 ? [`art/plugins/${family}.webp`, `art/synths/${family}.webp`] : ['art/plugins/garganta.webp', 'art/synths/garganta.webp'];
    if (scene.dataset.src === main) return;
    scene.dataset.src = main;
    const img = Object.assign(new Image(), { alt: '', draggable: false, src: asset(main) });
    img.addEventListener('error', () => { if (!img.dataset.spare) { img.dataset.spare = '1'; img.src = asset(spare); } else img.remove(); });
    img.addEventListener('load', () => { img.classList.add('in'); setTimeout(() => { while (scene.children.length > 1 && scene.firstChild !== img) scene.firstChild.remove(); }, 700); });
    scene.append(img);
  }

  function paintHero() {
    const show = s.phase !== 'idle' || (s.step === 0 && !(s.part === 'tune' ? s.tune : s.beat)) || s.step === 0;
    hero.hidden = !show;
    if (!show) return;
    hero.dataset.phase = s.phase;
    if (s.phase === 'reading') { hero.replaceChildren(el('div', 'hs-ring'), el('strong', '', 'Escuchando lo que cantaste…'), el('span', 'hs-done', '0 %')); return progress(); }
    if (s.phase === 'count' || s.phase === 'live') {
      const number = el('div', 'hs-count', s.phase === 'count' ? '·' : '');
      const time = el('span', 'hs-time', '0:00');
      const meter = el('div', 'hs-meter', el('i'));
      Object.assign(session, { number, time, meter });
      hero.replaceChildren(...(s.phase === 'count' ? [number] : []), el('div', 'hs-live', el('span', 'hs-dot'), time, meter, button('Terminar', () => finishRecording(), { className: 'btn hs-stop', icon: 'stop', key: 'hs-stop' })));
      return;
    }
    const has = s.part === 'tune' ? s.tune : s.beat;
    const b = button('', record, { className: 'hs-mic', label: has ? 'Grabar otra vez' : 'Empezar a grabar', key: 'hs-rec' });
    b.append(icon('mic', 54));
    hero.replaceChildren(b, el('strong', '', has ? 'Grabar otra vez' : s.part === 'beat' ? 'Haz un ritmo con la boca' : 'Tararea lo que tienes en la cabeza'), el('span', '', s.part === 'beat' ? '«Pum» para el bombo, «ka» para la caja, «ts» para el charles.' : 'Vale «la», «ta-ta», silbar o cantar. Pulsa y empieza; pulsa otra vez al terminar.'));
  }
  function progress() {
    const text = hero.querySelector('.hs-done');
    if (text) text.textContent = `${Math.round(s.done * 100)} %`;
    hero.style.setProperty('--done', String(s.done));
  }
  function paintStage() {
    view.dataset.step = String(s.step);
    if (s.phase === 'live' || s.phase === 'count') return;
    if (s.phase === 'reading' || s.step === 0 || !ready()) return stage.show({ mode: 'idle' });
    if (s.part === 'beat' && s.beat) return stage.show({ mode: 'beat', kinds: Object.keys(app.ui.mouth ?? {}), line: s.beat.line, clock: s.beat.clock, hits: s.beat.pattern.hits.map((h) => ({ ...h, power: Math.sqrt(h.level / Math.max(...s.beat.hits.map((x) => x.level))) })), bars: bars(), selected: s.selected });
    const top = Math.max(...notes().map((n) => n.level));
    stage.show({ mode: 'tune', line: s.tune.line, clock: got().clock, notes: notes().map((n) => ({ ...n, velocity: Math.sqrt(n.level / top) })), bars: bars(), key: tone().key, color: color(), selected: s.selected });
  }

  const listenButton = (what, text) => {
    const on = playing?.what === what;
    const wait = s.preparing === what;
    return button(wait ? 'Preparando…' : text, () => toggle(what), { className: `btn hs-listen${on ? ' on' : ''}${wait ? ' wait' : ''}`, icon: on ? 'stop' : 'play', pressed: on, key: `hs-play-${what}` });
  };
  function drawHands() {
    const key = foot.contains(document.activeElement) ? document.activeElement.dataset.key : null;
    const go = (step) => () => { s.step = step; s.error = ''; hush(); draw(); };
    const listens = !ready() || s.phase !== 'idle' ? [] : s.step === 3 ? [listenButton('parte', FORM_WORD[s.form]), listenButton('todo', 'La canción entera')] : [listenButton('voz', 'Mi voz'), listenButton('notas', s.part === 'beat' ? 'La batería' : 'Las notas'), listenButton('ambas', 'Las dos juntas')];
    const next = s.phase !== 'idle' ? [] : s.step < 3
      ? [s.step > 0 && button('Atrás', go(s.step - 1), { icon: 'left', key: 'hs-back' }), button(['Ver mi melodía', 'Elegir quién la toca', 'Montar la banda'][s.step], go(s.step + 1), { className: 'btn accent big', icon: 'right', disabled: !ready(), key: 'hs-next' })]
      : [button('Atrás', go(2), { icon: 'left', key: 'hs-back' }), button('Añadir a esta canción', add, { className: 'btn big', icon: 'plus', key: 'hs-add' }), button('Crear canción nueva', create, { className: 'btn accent big', icon: 'spark', key: 'hs-create' })];
    foot.replaceChildren(el('div', 'hs-listens', ...listens), el('p', s.error ? 'hs-problem' : 'hs-tip', s.error || s.note), el('div', 'hs-next', ...next));
    foot.querySelector('.hs-problem')?.setAttribute('role', 'alert');
    if (key) foot.querySelector(`[data-key="${key}"]`)?.focus({ preventScroll: true });
  }
  const FORM_WORD = { melodia: 'Escuchar', corta: 'Escuchar el coro', completa: 'Escuchar el coro' };

  const ctx = {
    app, s, d, lesson, rehear, got, notes, bpm, tone, bars, ready, draw, touched, touchedSoft, retune, readBeat, harmonise, fromFile, take, fromBuffer, remove, merge, editNote, listen, hush, shiftToSong, empty, color,
    heard: () => playing !== null,
    setPart(part) { s.part = part; s.selected = null; s.error = ''; s.note = ''; if (s.step > 0 && !(part === 'tune' ? s.tune : s.beat)) s.step = 0; hush(); draw(); },
    again() { s.step = 0; hush(); draw(); },
    fresh() { Object.assign(s, { step: 0, part: 'tune', tune: null, beat: null, selected: null, bar: null, chosen: false, edited: false, error: '', note: '' }); hush(); draw(); },
  };
  const PANELS = [voicePanel, tunePanel, playerPanel, bandPanel];

  function draw() {
    if (gone) return;
    const key = d.node.contains(document.activeElement) ? document.activeElement.dataset?.key : null;
    const top = panel.scrollTop;
    const sides = [...panel.querySelectorAll('[data-keep]')].map((n) => [n.dataset.keep, n.scrollLeft, n.scrollTop]);
    const busy = s.phase !== 'idle';
    rail.replaceChildren(...STEPS.map(([name, ico], i) => {
      const b = button('', () => { s.step = i; s.error = ''; hush(); draw(); }, { className: `hs-node${i < s.step ? ' done' : ''}`, disabled: busy || (i > 0 && !ready()), key: `hs-step-${i}` });
      b.append(el('i', '', icon(ico, 16)), el('span', '', name));
      if (i === s.step) b.setAttribute('aria-current', 'step');
      return b;
    }));
    d.node.dataset.step = String(s.step);
    d.node.style.setProperty('--hue', s.step === 3 ? styleOf(s.style).color : s.step === 2 ? color() : '#ffb46b');
    paintScene();
    paintHero();
    paintStage();
    const { body, head = [], chords = [] } = PANELS[s.step](ctx);
    hud.replaceChildren(...(busy || s.step === 0 ? [] : head));
    hud.hidden = !hud.children.length;
    chordRow.replaceChildren(...chords);
    chordRow.hidden = !chords.length;
    roll.style.setProperty('--bars', String(busy || s.step === 0 ? 1 : bars()));
    panel.replaceChildren(...body);
    panel.toggleAttribute('inert', busy);
    panel.scrollTop = panel.dataset.step === String(s.step) ? top : 0;
    panel.dataset.step = String(s.step);
    for (const [id, x, y] of sides) { const n = panel.querySelector(`[data-keep="${id}"]`); if (n) { n.scrollLeft = x; n.scrollTop = y; } }
    drawHands();
    if (key) d.node.querySelector(`[data-key="${CSS.escape(key)}"]`)?.focus({ preventScroll: true });
  }
  function close() {
    gone = true;
    if (!done && (s.tune || s.beat)) unfinished = s;
    hush();
    if (session) { const mine = session; if (mine.start) mine.rec.stop().finally(() => dropSession(mine)); else dropSession(mine); }
    stage.close();
    app.buffers.delete(DRAFT);
    app.refresh();
  }
  draw();
  hero.querySelector('.hs-mic')?.focus({ preventScroll: true });
  if (!navigator.mediaDevices) say('Este navegador no deja usar el micrófono aquí. Puedes traer un archivo.');
  return ctx;
}
