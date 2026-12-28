// What each control of a MIDI keyboard means. Pure functions: bytes in, intentions out, no audio and no screen.
import { FX_SPEC, DRUM_SPEC, MASTER_SPEC, MIXER_SPEC, SYNTH_SPEC, VOICE_SPEC } from './project.js';
import { trackLook } from './tracks.js';
import { clamp } from './util.js';

export const BANK = 8;

// ---------- ports ----------

export const isKeyLab = (name) => /key ?lab/i.test(name ?? '');
/** The KeyLab's second port speaks to DAWs; Windows calls it «MIDIIN2 (KeyLab mkII 61)». */
export const isDawPort = (name) => isKeyLab(name) && /\bDAW\b|MIDIIN\d/i.test(name);
const device = (name) => String(name ?? '').replace(/^MIDIIN\d+\s*\((.*)\)$/i, '$1').replace(/\s+(MIDI|DAW)$/i, '').trim().toLowerCase();
export const sameDevice = (a, b) => device(a) === device(b);

// ---------- messages ----------

/** @returns {{type: 'note'|'cc'|'bend'|'touch', channel: number, on?: boolean, pitch?: number, velocity?: number, cc?: number, value?: number}|null} */
export function parse([status, d1 = 0, d2 = 0]) {
  const channel = (status & 0x0f) + 1;
  switch (status & 0xf0) {
    case 0x90: return { type: 'note', channel, on: d2 > 0, pitch: d1, velocity: d2 / 127 };
    case 0x80: return { type: 'note', channel, on: false, pitch: d1, velocity: 0 };
    case 0xb0: return { type: 'cc', channel, cc: d1, value: d2 };
    case 0xd0: return { type: 'touch', channel, value: d1 };
    case 0xa0: return { type: 'touch', channel, pitch: d1, value: d2 };
    case 0xe0: return { type: 'bend', channel, value: d1 | (d2 << 7) };
    default: return null;
  }
}

const KNOB_CC = [74, 71, 76, 77, 93, 18, 19, 16, 17];
const FADER_CC = [73, 75, 79, 72, 80, 81, 82, 83, 85];
const fader = (i) => (i === 8 ? 'master' : `strip:${i + 1}`);
const at = (list, name) => Object.fromEntries(list.map((cc, i) => [cc, name(i)]));

/** KeyLab MkII in Analog Lab mode: control change → target. */
const KEYLAB = {
  ...at(KNOB_CC, (i) => `slot:${i + 1}`), ...at(FADER_CC, fader),
  112: 'nav:track', 113: 'nav:sound', 22: 'nav:bankUp', 23: 'nav:bankDown', 28: 'nav:prevTrack', 29: 'nav:nextTrack', 116: 'nav:prevSound', 117: 'nav:nextSound',
};
/** Any other keyboard: the control numbers the MIDI standard gives a meaning to. */
const GENERIC = { 7: 'track:volume', 10: 'track:pan', 71: 'track:resonance', 72: 'track:release', 73: 'track:attack', 74: 'track:cutoff', 91: 'track:reverb', 94: 'track:delay' };
/** Buttons of the DAW port (Mackie Control notes). */
const MCU = {
  94: 'action:play', 93: 'action:stop', 95: 'action:record', 86: 'action:loop', 89: 'action:metronome', 81: 'action:undo', 80: 'action:save', 91: 'action:back', 92: 'action:forward',
  0: 'action:record', 8: 'action:soloTrack', 16: 'action:muteTrack', 46: 'nav:bankDown', 47: 'nav:bankUp', 48: 'nav:prevTrack', 49: 'nav:nextTrack',
  ...Object.fromEntries(Array.from({ length: BANK }, (_, i) => [24 + i, `select:${i + 1}`])),
};

/** Mackie knobs send steps: 1, 2, 3… to the right and 65, 66, 67… to the left. */
const mcuSteps = (v) => (v > 64 ? 64 - v : v === 64 ? 0 : v);

/**
 * One message as an intention.
 *   key / pad: play · wheel / mod / touch / sustain: expression · control: `source` moved a `target`
 *   (`x` 0–1 for faders and knobs, `delta` for endless knobs, `press` for buttons)
 */
export function translate(message, portName, map = {}) {
  if (!message) return null;
  const daw = isDawPort(portName);
  const { type, channel } = message;
  const control = (source, target, rest) => {
    const own = map[source];
    return { kind: 'control', source, target: own ?? target ?? null, custom: Boolean(own), ...rest };
  };
  if (type === 'note') {
    const { pitch, on, velocity } = message;
    if (daw) return control(`daw:note${pitch}`, MCU[pitch], { press: on, button: true });
    if (channel === 10) {
      const source = `pad${pitch}`;
      return map[source] ? control(source, null, { press: on, button: true }) : { kind: 'pad', source, pitch, index: pitch >= 36 && pitch <= 51 ? pitch - 36 : null, on, velocity };
    }
    return { kind: 'key', pitch, on, velocity };
  }
  if (type === 'bend') {
    if (daw) return control(`daw:fader${channel}`, channel <= 9 ? fader(channel - 1) : null, { x: message.value / 16383 });
    return { kind: 'wheel', value: clamp((message.value - 8192) / 8191, -1, 1, 0) };
  }
  if (type === 'touch') return daw ? null : { kind: 'touch', value: message.value / 127 };
  const { cc, value } = message;
  if (daw) {
    if (cc >= 16 && cc <= 23) return control(`daw:cc${cc}`, `slot:${cc - 15}`, { delta: mcuSteps(value) });
    if (cc === 60) return control('daw:cc60', 'nav:track', { delta: mcuSteps(value) });
    return control(`daw:cc${cc}`, null, { x: value / 127, press: value > 63 });
  }
  if (!map[`cc${cc}`]) {
    if (cc === 64) return { kind: 'sustain', on: value > 63 };
    if (cc === 1) return { kind: 'mod', value: value / 127 };
    if (cc >= 120) return null;
  }
  if (isKeyLab(portName)) {
    if (cc === 112) return control('cc112', KEYLAB[112], { delta: value - 64 });
    // The nine buttons over the faders share one number and tell themselves apart by value: 1, 3, 5…
    if (cc === 30) return value % 2 ? control(`cc30:${value}`, value < 17 ? `select:${(value + 1) / 2}` : null, { press: true, button: true }) : null;
    return control(`cc${cc}`, KEYLAB[cc], { x: value / 127, press: value > 63 });
  }
  return control(`cc${cc}`, GENERIC[cc], { x: value / 127, press: value > 63 });
}

/** Readable name of the physical control behind a source. */
export function sourceName(source) {
  let m;
  if ((m = source.match(/^pad(\d+)$/))) return Number(m[1]) >= 36 && Number(m[1]) <= 51 ? `Pad ${m[1] - 35}` : `Pad (nota ${m[1]})`;
  if ((m = source.match(/^daw:fader(\d+)$/))) return `Fader ${m[1]}`;
  if ((m = source.match(/^daw:note(\d+)$/))) return `Botón ${m[1]}`;
  if ((m = source.match(/^cc30:(\d+)$/))) return `Botón de pista ${(Number(m[1]) + 1) / 2}`;
  if ((m = source.match(/^daw:cc(\d+)$/))) return Number(m[1]) >= 16 && Number(m[1]) <= 23 ? `Mando ${m[1] - 15}` : `Control ${m[1]}`;
  const cc = Number(source.slice(2));
  if (KNOB_CC.includes(cc)) return `Mando ${KNOB_CC.indexOf(cc) + 1}`;
  if (FADER_CC.includes(cc)) return `Fader ${FADER_CC.indexOf(cc) + 1}`;
  return { 1: 'Rueda de modulación', 64: 'Pedal', 112: 'Mando central', 113: 'Pulsar el mando central' }[cc] ?? `Control ${cc}`;
}

// ---------- targets ----------

const SYNTH_NAMES = { cutoff: 'Corte del filtro', resonance: 'Resonancia', envAmount: 'Envolvente', attack: 'Ataque', decay: 'Caída', release: 'Final', drive: 'Saturación', lfoRate: 'Velocidad del LFO', lfoDepth: 'Cantidad de LFO', width: 'Anchura' };
const VOICE_NAMES = { formant: 'Tamaño de la voz', brightness: 'Brillo', breath: 'Aliento', vibDepth: 'Vibrato' };
const DRUM_NAMES = { tune: 'Afinación', decay: 'Duración', tone: 'Brillo', drive: 'Saturación', humanVel: 'Toque humano' };
const MIXER_NAMES = { volume: 'Volumen', pan: 'Paneo', reverb: 'Reverb', delay: 'Eco', low: 'Graves', mid: 'Medios', high: 'Agudos', duck: 'Hueco al bombo' };
const FX_NAMES = { filterFreq: 'Filtro de efecto', drive: 'Saturación', comp: 'Compresor', chorus: 'Chorus', crush: 'Baja fidelidad' };
/** Frequencies and times move evenly to the ear only on a logarithmic scale. */
const LOG = new Set(['cutoff', 'attack', 'decay', 'release', 'lfoRate', 'filterFreq']);

/** What the nine knobs move, by kind of track. */
const SLOTS = {
  synth: ['cutoff', 'resonance', 'envAmount', 'attack', 'release', 'reverb', 'delay', 'pan', 'drive'],
  vocal: ['formant', 'brightness', 'breath', 'vibDepth', 'release', 'reverb', 'delay', 'pan', 'comp'],
  drum: ['tune', 'decay', 'tone', 'drive', 'comp', 'reverb', 'delay', 'pan', 'humanVel'],
  audio: ['low', 'mid', 'high', 'comp', 'drive', 'reverb', 'delay', 'pan', 'duck'],
};
const kindOf = (t) => (t.synth?.engine === 'vocal' ? 'vocal' : t.type);

/** Where a parameter of a track lives; null when that track does not have it. */
function place(t, key) {
  if (t.type === 'drum' && DRUM_NAMES[key]) return ['drumParams', DRUM_SPEC, DRUM_NAMES[key], false];
  if (t.synth?.engine === 'vocal') {
    if (VOICE_NAMES[key]) return ['synth', VOICE_SPEC, VOICE_NAMES[key], false];
    if (['attack', 'decay', 'release'].includes(key)) return ['synth', SYNTH_SPEC, SYNTH_NAMES[key], true];
  } else if (t.synth && SYNTH_NAMES[key]) return ['synth', SYNTH_SPEC, SYNTH_NAMES[key], LOG.has(key)];
  if (MIXER_NAMES[key]) return ['mixer', MIXER_SPEC, MIXER_NAMES[key], false];
  if (FX_NAMES[key]) return ['fx', FX_SPEC, FX_NAMES[key], LOG.has(key)];
  return null;
}

const BUTTONS = {
  'action:play': 'Reproducir o parar', 'action:stop': 'Parar', 'action:record': 'Grabar', 'action:loop': 'Bucle', 'action:metronome': 'Metrónomo', 'action:undo': 'Deshacer', 'action:redo': 'Rehacer', 'action:save': 'Guardar en un archivo',
  'action:recall': 'Recuperar lo tocado', 'action:back': 'Un compás atrás', 'action:forward': 'Un compás adelante', 'action:toStart': 'Volver al principio', 'action:muteTrack': 'Silenciar la pista', 'action:soloTrack': 'Solo de la pista',
  'nav:track': 'Elegir pista', 'nav:sound': 'Abrir «Sonido»', 'nav:prevTrack': 'Pista anterior', 'nav:nextTrack': 'Pista siguiente', 'nav:prevSound': 'Sonido anterior', 'nav:nextSound': 'Sonido siguiente', 'nav:bankDown': 'Ocho pistas atrás', 'nav:bankUp': 'Ocho pistas adelante',
};

export const banksOf = (project) => Math.max(1, Math.ceil(project.tracks.length / BANK));

/**
 * A target seen from the open song.
 * @returns {{id, label, short, color, trackId, value, range: number[], log: boolean, set: (project, x: number) => void}|{id, label, button: true}|null}
 */
export function resolve(target, { project, trackId, bank = 0 }) {
  if (!target) return null;
  if (BUTTONS[target]) return { id: target, label: BUTTONS[target], short: BUTTONS[target], button: true };
  const [type, name] = target.split(':');
  const build = (id, holder, spec, key, label, short, log, extra) => {
    const [min, max] = spec[key];
    const value = holder(project)[key];
    return { id, label, short, log, range: [min, max], value, x: toUnit(value, min, max, log), set: (p, x) => { holder(p)[key] = fromUnit(x, min, max, log); }, ...extra };
  };
  if (type === 'master') return build('master', (p) => p.master, MASTER_SPEC, 'volume', 'Volumen general', 'General', false, { color: null });
  if (type === 'select' || type === 'strip') {
    const t = project.tracks[bank * BANK + Number(name) - 1];
    if (!t) return null;
    if (type === 'select') return { id: `select:${t.id}`, label: `Elegir ${t.name}`, short: t.name, button: true, trackId: t.id };
    return build(`${t.id}:volume`, (p) => p.tracks.find((x) => x.id === t.id).mixer, MIXER_SPEC, 'volume', `Volumen de ${t.name}`, t.name, false, { trackId: t.id, color: trackLook(t).color });
  }
  const t = project.tracks.find((x) => x.id === trackId);
  if (!t) return null;
  const key = type === 'slot' ? SLOTS[kindOf(t)][Number(name) - 1] : name;
  const found = key && place(t, key);
  if (!found) return null;
  const [holder, spec, label, log] = found;
  return build(`${t.id}:${holder}.${key}`, (p) => p.tracks.find((x) => x.id === t.id)[holder], spec, key, `${label} de ${t.name}`, label, log, { trackId: t.id, color: trackLook(t).color });
}

export const toUnit = (v, min, max, log) => clamp(log ? Math.log(v / min) / Math.log(max / min) : (v - min) / (max - min), 0, 1, 0);
export const fromUnit = (x, min, max, log) => (log ? min * (max / min) ** clamp(x, 0, 1, 0) : min + clamp(x, 0, 1, 0) * (max - min));

/** Targets that can be learned, grouped for the list of the panel. */
export const LEARNABLE = [
  ['Pista elegida', ['volume', 'pan', 'cutoff', 'resonance', 'envAmount', 'attack', 'decay', 'release', 'drive', 'lfoDepth', 'reverb', 'delay', 'low', 'mid', 'high', 'comp', 'duck', 'chorus', 'crush', 'tune', 'tone'].map((k) => [`track:${k}`, MIXER_NAMES[k] ?? SYNTH_NAMES[k] ?? FX_NAMES[k] ?? DRUM_NAMES[k]])],
  ['Mandos del dibujo', Array.from({ length: 9 }, (_, i) => [`slot:${i + 1}`, `Mando ${i + 1}, según la pista`])],
  ['Volúmenes', [...Array.from({ length: BANK }, (_, i) => [`strip:${i + 1}`, `Volumen de la pista ${i + 1} del grupo`]), ['master', 'Volumen general']]],
  ['Botones', [...Object.entries(BUTTONS), ...Array.from({ length: BANK }, (_, i) => [`select:${i + 1}`, `Elegir la pista ${i + 1} del grupo`])]],
];
const NAMES = Object.fromEntries(LEARNABLE.flatMap(([, list]) => list));
export const targetName = (target) => NAMES[target] ?? target;
export const isButtonTarget = (target) => Boolean(BUTTONS[target]) || /^select:/.test(target);

/** Teach `source` to move `target`. Each control has one job and each job one control of its own. */
export function assign(map, source, target) {
  const next = Object.fromEntries(Object.entries(map).filter(([s, t]) => s !== source && t !== target));
  next[source] = target;
  return { map: next, replaced: map[source] && map[source] !== target ? map[source] : null, moved: Object.keys(map).find((s) => s !== source && map[s] === target) ?? null };
}

// ---------- soft takeover ----------

const NEAR = 0.03;
/**
 * A fader rarely stands where the song has its value. It takes over when it reaches or crosses it, so nothing jumps.
 * @param {{id: string, x: number, caught: boolean, set: number}|undefined} last state of that physical control
 */
export function takeover(last, id, x, current) {
  const same = last?.id === id;
  // Still in charge while nothing else changed the value meanwhile.
  let caught = same && last.caught && Math.abs(last.set - current) < 0.006;
  if (!caught) caught = Math.abs(x - current) <= NEAR || (same && (last.x - current) * (x - current) <= 0);
  return { id, x, caught, set: caught ? x : current, fresh: !same || last.caught !== caught };
}
