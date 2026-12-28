// The keyboard on the desk: joins its MIDI ports (audio/midi.js) and their meaning (midimap.js) to the open song.
import { MidiInput } from './audio/midi.js';
import { VOICES } from './banks/index.js';
import { isCrafted } from './craft.js';
import { presetOf, setTrackPreset, SYNTH_PRESETS } from './genres.js';
import { connectedName, deviceKey, deviceName, isKnown, skipStage, startTour, tourDone, tourStep, tourTarget, TOUR } from './keyboards.js';
import { MORE, turnMacro } from './macros.js';
import { assign, BANK, banksOf, isButtonTarget, isDawPort, parse, resolve, sourceName, takeover, targetName, translate } from './midimap.js';
import { DRUM_MODELS, drumTracks, trackOf } from './project.js';
import { CAT_OF_KIND } from './sounds.js';
import { KINDS, trackLook } from './tracks.js';
import { clamp } from './util.js';

const [, , , , WHEEL, PRESS] = MORE;
const FRAME = 40; // ms between redraws of the panel: 25 per second
const APP_FRAME = 130; // the rest of the app follows more slowly
const BEND = 200; // cents of the pitch wheel
const VIBRATO = [5.5, 45]; // Hz and cents of the modulation wheel at the top

export function createControl(app) {
  const physical = new Map(); // where each fader and knob really stands
  const keys = new Map(); // keys and pads held, by port, to release them if the cable comes out
  const lit = new Map(); // what moved last, for the lights of the panel
  const pressed = new Map();
  const listeners = new Set();
  let bank = 0;
  let learning = null;
  let tour = null; // the guided assignment under way
  let last = null;
  let message = '';
  let wheel = 0;
  let mod = 0;
  let vibrato = null;

  const prefs = () => {
    const m = app.ui.midi ??= { on: false, map: {}, input: '' };
    m.map ??= {}; // what was assigned before each device kept its own
    m.maps ??= {};
    return m;
  };
  /** Assignments belong to a device: two keyboards can use the same number for different knobs. */
  const mapOf = (port) => prefs().maps[deviceKey(port)] ?? prefs().map;
  const setMap = (port, map) => { prefs().maps[deviceKey(port)] = map; app.saveUi(); };
  /** The port the panel is about. */
  const desk = () => { const list = midi.inputs(); return (list.find((i) => midi.listening.get(i.id) === i && !isDawPort(i.name)) ?? list[0])?.name ?? ''; };
  const midi = new MidiInput({ onMessage: receive, onDevices });

  // ---------- redraws ----------

  let timer = null;
  let appTimer = null;
  function notify() {
    timer ??= setTimeout(() => { timer = null; for (const fn of listeners) fn(); }, FRAME);
  }
  const redrawApp = () => { appTimer ??= setTimeout(() => { appTimer = null; app.refresh(); }, APP_FRAME); };
  const inline = (label) => label[0].toLowerCase() + label.slice(1);
  const say = (text, kind) => { message = text; app.status(text, kind); notify(); };

  // ---------- devices ----------

  let seen = new Set();
  function onDevices(gone) {
    const now = midi.inputs();
    const fresh = now.filter((i) => !seen.has(deviceKey(i.name)) && !isDawPort(i.name));
    if (seen.size || !midi.greeted) for (const i of fresh) greet(i.name);
    seen = new Set(now.map((i) => deviceKey(i.name)));
    for (const port of gone) {
      for (const [key, h] of keys) if (h.port === port) { keys.delete(key); app.noteOff(h.pitch, h.pad ? { key: h.pad } : {}); }
    }
    if (gone.length) { app.sustain(false); physical.clear(); wheel = mod = 0; bend(); }
    notify();
    app.refresh();
  }

  // ---------- playing ----------

  const cents = (now = performance.now()) => wheel * BEND + (mod > 0.01 ? mod * VIBRATO[1] * Math.sin((2 * Math.PI * VIBRATO[0] * now) / 1000) : 0);
  function bend() {
    app.bendHeld(cents());
    if (mod > 0.01) vibrato ??= setInterval(() => app.bendHeld(cents()), 16);
    else if (vibrato) { clearInterval(vibrato); vibrato = null; }
  }

  /** The wheel and the pressure move what the sound says they move; false when the sound has no use for them. */
  function expression(macro, from, value) {
    const t = trackOf(app.project, app.sel.track);
    if (t?.type !== 'synth' || !isCrafted(t.synth) || !t.synth.craft.mods?.some((m) => m.from === from || m.via === from)) return false;
    app.gesture(macro[0]);
    app.live((p) => turnMacro(trackOf(p, t.id), macro, value));
    redrawApp();
    return true;
  }

  function play(port, a) {
    const pad = a.kind === 'pad' ? a.source : null;
    const id = `${port.id}/${pad ?? a.pitch}`;
    if (!a.on) {
      const h = keys.get(id);
      keys.delete(id);
      return app.noteOff(a.pitch, h?.pad || pad ? { key: pad } : {});
    }
    if (pad) {
      const drums = drumTracks(app.project);
      const t = a.index === null ? drums.find((x) => KINDS[x.kind].gm === a.pitch) : drums[a.index];
      if (!t) return say(`${sourceName(pad)}: esta canción no tiene tantas pistas de batería.`);
      keys.set(id, { port, pitch: a.pitch, pad });
      lit.set(pad, performance.now());
      return app.noteOn(a.pitch, a.velocity, { track: t.id, key: pad });
    }
    keys.set(id, { port, pitch: a.pitch });
    app.noteOn(a.pitch, a.velocity, {});
    if (wheel || mod > 0.01) bend();
  }

  // ---------- controls ----------

  const view = () => ({ project: app.project, trackId: app.sel.track, bank });

  function setBank(n) {
    const banks = banksOf(app.project);
    bank = clamp(n, 0, banks - 1, 0);
    const from = bank * BANK;
    say(`Faders: pistas ${from + 1} a ${Math.min(app.project.tracks.length, from + BANK)}.`);
  }

  function goTrack(d) {
    const list = app.project.tracks;
    const i = list.findIndex((t) => t.id === app.sel.track);
    const t = list[clamp(i + d, 0, list.length - 1, 0)];
    if (t.id === app.sel.track) return;
    app.selectTrack(t.id);
    say(`Pista: ${t.name}.`);
  }

  function goSound(d) {
    const t = trackOf(app.project, app.sel.track);
    const change = (label, mutate) => { app.gesture(label); app.live(mutate); redrawApp(); };
    if (t.type === 'drum') {
      const i = DRUM_MODELS.indexOf(t.drumParams.model);
      const model = DRUM_MODELS[(i + d + DRUM_MODELS.length) % DRUM_MODELS.length];
      change('Cambiar batería', (p) => { trackOf(p, t.id).drumParams.model = model; });
      return say(`Batería de ${t.name}: ${DRUM_MODELS.indexOf(model) + 1} de ${DRUM_MODELS.length}.`);
    }
    if (t.type !== 'synth') return say(`${t.name} no tiene lista de sonidos.`);
    const cat = SYNTH_PRESETS[t.preset]?.cat ?? CAT_OF_KIND[t.kind];
    const ids = t.synth.engine === 'vocal' ? Object.keys(VOICES) : Object.keys(SYNTH_PRESETS).filter((id) => !cat || SYNTH_PRESETS[id].cat === cat);
    const i = ids.indexOf(t.preset);
    const id = ids[i < 0 ? 0 : (i + d + ids.length) % ids.length];
    change('Cambiar sonido', (p) => setTrackPreset(trackOf(p, t.id), id));
    say(`${t.name}: ${presetOf(id).name}.`);
  }

  const buttons = {
    'action:stop': () => (app.playing ? app.run.play() : app.run.toStart()),
    'action:back': () => app.setPlayheadStart(Math.max(0, app.playhead - 16)),
    'action:forward': () => app.setPlayheadStart(app.playhead + 16),
    'nav:sound': () => app.setUi({ dockTab: 'sound', dockOpen: true }),
    'nav:track': () => goTrack(1), 'nav:prevTrack': () => goTrack(-1), 'nav:nextTrack': () => goTrack(1), 'nav:prevSound': () => goSound(-1), 'nav:nextSound': () => goSound(1),
    'nav:bankDown': () => setBank(bank - 1), 'nav:bankUp': () => setBank(bank + 1),
  };

  function press(target) {
    if (buttons[target]) return buttons[target]();
    const [type, name] = target.split(':');
    if (type === 'select') {
      const t = app.project.tracks[bank * BANK + Number(name) - 1];
      if (t) { app.selectTrack(t.id); say(`Pista: ${t.name}.`); }
    } else app.run[name]?.();
  }

  function move(a) {
    const r = resolve(a.target, view());
    lit.set(a.target, performance.now());
    if (!r) return say(`${sourceName(a.source)}: aquí no hay nada que mover.`);
    let x;
    if (a.delta !== undefined) x = clamp(r.x + a.delta / 100, 0, 1, r.x);
    else {
      const state = takeover(physical.get(a.source), r.id, a.x, r.x);
      physical.set(a.source, { ...state, target: a.target });
      if (!state.caught) {
        if (state.fresh) say(`${sourceName(a.source)}, ${inline(r.label)}: ${a.x < r.x ? 'súbelo' : 'bájalo'} hasta su valor para tomar el mando.`);
        return;
      }
      if (state.fresh) say(`${sourceName(a.source)}: ${inline(r.label)}.`);
      x = a.x;
    }
    app.gesture(r.label);
    app.live((p) => r.set(p, x));
    redrawApp();
  }

  function control(a) {
    if (!a.target) return;
    if (!isButtonTarget(a.target)) {
      if (a.button) return;
      return move(a);
    }
    if (a.delta !== undefined) {
      if (a.delta && a.target === 'nav:track') goTrack(Math.sign(a.delta));
      else if (a.delta) press(a.target);
    } else {
      // A button that sends a value acts when it goes down, not again when it comes back up.
      const was = pressed.get(a.source);
      pressed.set(a.source, a.press && !/^cc30:/.test(a.source));
      if (a.press && !was) press(a.target);
    }
    lit.set(a.target, performance.now());
  }

  /** Say the name of what was just plugged in, and offer the tour the first time. */
  function greet(port) {
    const known = isKnown(port) || prefs().maps[deviceKey(port)] || Object.keys(prefs().map).length;
    app.status(`${deviceName(port)} conectado.${known ? '' : ' Sus teclas ya suenan. Para repartir sus mandos, abre «Teclado» y pulsa «Repartir los mandos».'}`, 'good');
  }

  // ---------- the tour ----------

  function walk(a, port) {
    const source = a.source ?? (a.kind === 'mod' ? 'cc1' : null);
    const button = Boolean(a.button || a.kind === 'pad');
    if (button && !(a.press || a.on)) return;
    const step = tourStep(tour, { source, button });
    if (!step) return;
    setMap(port.name, assign(mapOf(port.name), step.learned.source, step.learned.target).map);
    physical.delete(source);
    if (a.press) pressed.set(source, true);
    tour = step.tour;
    message = `${sourceName(source)}: ${targetName(step.learned.target)}.`;
    if (tourDone(tour)) endTour();
  }
  function endTour() {
    const n = tour?.used.length ?? 0;
    tour = null;
    say(n ? `Listo: ${n} ${n === 1 ? 'control asignado' : 'controles asignados'} a ${deviceName(desk())}. Se recuerdan cada vez que lo conectes.` : 'No se asignó ningún control.', n ? 'good' : 'warn');
  }

  // ---------- learning ----------

  function teach(a, port) {
    const source = a.kind === 'mod' ? 'cc1' : a.kind === 'sustain' ? 'cc64' : a.source;
    if (!source || a.on === false || a.press === false && a.button) return;
    const button = a.kind === 'pad' || a.button || a.kind === 'sustain';
    if (button && !isButtonTarget(learning)) return say(`${sourceName(source)} es un botón y «${targetName(learning)}» necesita un mando o un fader.`, 'warn');
    const target = learning;
    const { map, replaced, moved } = assign(mapOf(port.name), source, target);
    setMap(port.name, map);
    learning = null;
    physical.delete(source);
    if (a.press) pressed.set(source, true);
    say(`${sourceName(source)} ahora mueve «${targetName(target)}».${replaced ? ` Antes movía «${targetName(replaced)}».` : ''}${moved ? ` ${sourceName(moved)} vuelve a su trabajo de siempre.` : ''}`, 'good');
  }

  // ---------- one message ----------

  function receive(data, port) {
    if (!app.project) return;
    const a = translate(parse(data), port.name, mapOf(port.name));
    if (!a) return;
    last = { source: a.source ?? { key: 'Tecla', wheel: 'Rueda de afinación', mod: 'Rueda de modulación', touch: 'Presión', sustain: 'Pedal' }[a.kind], bytes: [...data], port: port.name, at: performance.now() };
    if (tour && ['control', 'mod', 'pad'].includes(a.kind)) walk(a, port);
    else if (learning && !['key', 'wheel', 'touch'].includes(a.kind)) teach(a, port);
    else if (a.kind === 'key' || a.kind === 'pad') play(port, a);
    else if (a.kind === 'wheel') { wheel = a.value; bend(); }
    else if (a.kind === 'mod') { mod = expression(WHEEL, 'rueda', a.value) ? 0 : a.value; bend(); }
    else if (a.kind === 'touch') expression(PRESS, 'presion', a.value);
    else if (a.kind === 'sustain') app.sustain(a.on);
    else control(a);
    notify();
  }

  // ---------- what the panel shows ----------

  function state() {
    const map = mapOf(desk());
    const now = performance.now();
    const glow = (id) => now - (lit.get(id) ?? -1e9) < 260;
    const cell = (target) => {
      const r = app.project && resolve(target, view());
      const hand = [...physical.values()].find((h) => h.target === target && h.id === r?.id);
      return { target, label: r?.label ?? 'Libre', short: r?.short ?? 'Libre', x: r?.x ?? 0, hand: hand && !hand.caught ? hand.x : null, color: r?.color ?? null, trackId: r?.trackId ?? null, free: !r, glow: glow(target) };
    };
    const ports = midi.inputs().map((i) => ({ id: i.id, name: i.name, daw: isDawPort(i.name), active: midi.listening.get(i.id) === i }));
    const drums = app.project ? drumTracks(app.project) : [];
    return {
      supported: midi.supported, on: Boolean(midi.access), ports, input: midi.wanted, name: connectedName(ports), known: isKnown(desk()),
      tour: tour && { stage: tour.stage, at: tour.at, target: tourTarget(tour), title: TOUR[tour.stage].title, say: TOUR[tour.stage].say, total: TOUR[tour.stage].targets.length, stages: TOUR.length }, waiting: Boolean(midi.access && !midi.input),
      bank, banks: app.project ? banksOf(app.project) : 1, track: app.project ? trackOf(app.project, app.sel.track)?.name ?? '' : '',
      knobs: Array.from({ length: 9 }, (_, i) => cell(`slot:${i + 1}`)), faders: Array.from({ length: 9 }, (_, i) => cell(i === 8 ? 'master' : `strip:${i + 1}`)),
      pads: Array.from({ length: 16 }, (_, i) => ({ index: i, pitch: 36 + i, name: drums[i]?.name ?? '', trackId: drums[i]?.id ?? null, color: drums[i] ? trackLook(drums[i]).color : null, custom: map[`pad${36 + i}`] ?? null, glow: glow(`pad${36 + i}`) })),
      learning, custom: Object.entries(map).map(([source, target]) => ({ source, name: sourceName(source), target, does: targetName(target) })),
      last: last && { ...last, name: /^(cc|pad|daw:)/.test(last.source) ? sourceName(last.source) : last.source, ago: now - last.at }, message,
    };
  }

  return {
    get supported() { return midi.supported; },
    get access() { return midi.access; },
    get input() { return midi.input; },
    get bank() { return bank; },
    inputs: () => midi.inputs(),
    async enable() {
      midi.wanted = prefs().input ?? '';
      return midi.enable();
    },
    select(id) {
      const port = midi.select(id);
      prefs().input = midi.wanted;
      app.saveUi();
      notify();
      return port;
    },
    setBank, state,
    learn(target) {
      learning = target || null;
      tour = null;
      message = learning ? `Mueve o pulsa ahora el control que quieras para «${targetName(learning)}».` : '';
      notify();
    },
    forget(source) {
      const { [source]: gone, ...rest } = mapOf(desk());
      setMap(desk(), rest);
      if (gone) say(`${sourceName(source)} vuelve a su trabajo de siempre.`);
    },
    reset() {
      learning = null;
      physical.clear();
      setMap(desk(), {});
      say('Todos los controles vuelven a su trabajo de siempre.');
    },
    /** Play a pad with the mouse. */
    tapPad(index) {
      const port = { id: 'screen' };
      const a = { kind: 'pad', source: `pad${36 + index}`, pitch: 36 + index, index, velocity: 0.85 };
      play(port, { ...a, on: true });
      play(port, { ...a, on: false });
      notify();
    },
    /** Name of what is plugged in, or nothing: menus never say a brand that is not there. */
    get device() { return midi.access ? connectedName(midi.inputs().map((i) => ({ name: i.name, active: midi.listening.get(i.id) === i }))) : ''; },
    startTour() { learning = null; tour = startTour(); message = ''; notify(); },
    skipTour() { if (!tour) return; tour = skipStage(tour); if (tourDone(tour)) endTour(); else notify(); },
    stopTour() { if (tour) endTour(); },
    subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); },
  };
}
