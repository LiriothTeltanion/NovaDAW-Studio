// Bring a MIDI file into a song: which instrument plays each part, how the music is cut into
// patterns and clips, and an honest account of what came in and what did not fit.
import { createEmptyProject, MAX_BARS, MAX_SONG_STEPS, MAX_STEPS, MAX_TRACKS, PATTERN_IDS, ROLLS, STEPS_PER_BAR, TICKS } from './project.js';
import { newTrack, setTrackPreset, SYNTH_PRESETS } from './genres.js';
import { placeClip } from './arrange.js';
import { setDetail } from './stepdetail.js';
import { kindFromName, KINDS } from './tracks.js';
import { clamp, uid } from './util.js';

const LOW = 12; // the lowest and highest notes a song can hold
const HIGH = 108;
const tick = (v) => Math.round(v * TICKS) / TICKS;

/** General MIDI percussion: note → [drum kind, semitones away from its normal pitch]. */
const DRUM_NOTES = {
  35: ['kick'], 36: ['kick'], 37: ['rim'], 38: ['snare'], 39: ['clap'], 40: ['snare'], 41: ['tom', -5], 42: ['hat'], 43: ['tom', -3], 44: ['hat'], 45: ['tom'], 46: ['openhat'],
  47: ['tom', 2], 48: ['tom', 4], 49: ['crash'], 50: ['tom', 6], 51: ['ride'], 52: ['crash'], 53: ['ride'], 54: ['perc'], 55: ['crash'], 56: ['cowbell'], 57: ['crash'], 59: ['ride'],
  60: ['tom', 11], 61: ['tom', 8], 62: ['tom', 7], 63: ['tom', 5], 64: ['tom', 1], 65: ['tom', 9], 66: ['tom', 4], 67: ['cowbell', 5], 68: ['cowbell', 0], 75: ['rim'], 76: ['rim'], 77: ['rim'],
};
export const drumOf = (pitch) => DRUM_NOTES[pitch] ?? ['perc'];

/** General MIDI programs in ranges: [last program, kind, sound]. The sound is optional. */
const PROGRAMS = [
  [3, 'keys', 'piano'], [7, 'keys', 'keys'], [10, 'bells'], [11, 'bells', 'maderaVibrafono'], [13, 'bells', 'maderaMarimba'], [15, 'bells', 'maderaCampana'], [23, 'keys', 'organ'], [24, 'acoustic', 'nylon'], [25, 'acoustic'], [28, 'guitar', 'guitarLead'], [31, 'guitar'],
  [37, 'bass'], [39, 'bass', 'bassSynthwave'], [52, 'strings'], [54, 'voice'], [55, 'strings'], [79, 'lead'], [87, 'lead'], [95, 'pad'], [103, 'pad', 'padGlass'], [107, 'acoustic'], [108, 'bells', 'maderaKalimba'], [111, 'lead'], [119, 'bells'], [127, 'pad'],
];
const programOf = (program) => PROGRAMS.find(([last]) => program <= last);

/** Instrument for a melodic part: its name says it best, then its program, then how low it plays. */
function kindOfPart(part) {
  const named = kindFromName(part.name);
  if (KINDS[named]?.type === 'synth') return named;
  if (named === 'mic') return 'voice';
  if (part.program !== null) return programOf(part.program)[1];
  const middle = part.notes.reduce((sum, n) => sum + n.pitch, 0) / part.notes.length;
  return middle < 45 ? 'bass' : 'keys';
}

/** Rows for the import dialog: one per instrument, with the drum channel split into its pieces. */
export function midiRows(midi) {
  const rows = [];
  const add = (row) => rows.push({ id: rows.length, on: true, program: null, ...row, name: row.name.slice(0, 40) });
  midi.tracks.forEach((part, index) => {
    const named = kindFromName(part.name);
    const kit = part.channel === 9 || /\b(drums?|drum ?kit|bater[ií]a|percus)/i.test(part.name);
    if (!kit && KINDS[named]?.type !== 'drum') {
      const kind = kindOfPart(part);
      return add({ name: part.name || KINDS[kind].name, type: 'synth', kind, program: part.program, notes: part.notes, part: index });
    }
    const pieces = new Map();
    for (const n of part.notes) {
      const [kind, tune = 0] = kit ? drumOf(n.pitch) : [named];
      if (!pieces.has(kind)) pieces.set(kind, []);
      pieces.get(kind).push({ step: n.step, velocity: n.velocity, tune });
    }
    const single = pieces.size === 1;
    for (const [kind, notes] of [...pieces].sort((a, b) => Object.keys(KINDS).indexOf(a[0]) - Object.keys(KINDS).indexOf(b[0]))) {
      const own = single && KINDS[named]?.type === 'drum' ? named : kind;
      add({ name: (single && part.name) || KINDS[own].name, type: 'drum', kind: own, notes, part: index });
    }
  });
  return rows;
}

/**
 * Drum hits on the step grid: even bursts become repeats, and what is off the grid keeps its timing.
 * Hits with no room left are counted in `lost` and handed back in `extra`.
 */
export function layHits(hits) {
  const cells = new Map();
  const list = [];
  for (const h of [...hits].sort((a, b) => a.step - b.step)) {
    const last = list.at(-1);
    // Two layers of the same hit (say, two kicks at once) are one hit here.
    if (last && h.step - last.step < 0.05 && h.tune === last.tune) last.velocity = Math.max(last.velocity, h.velocity);
    else list.push({ ...h });
  }
  const extra = [];
  for (let i = 0; i < list.length;) {
    const h = list[i];
    const base = Math.floor(h.step + 0.06);
    let n = 1;
    while (list[i + n] && list[i + n].step < base + 0.94) n += 1;
    const run = list.slice(i, i + n);
    if (n > 1 && ROLLS.includes(n) && !cells.has(base) && run.every((x, k) => Math.abs(x.step - base - k / n) <= 0.06 && x.tune === h.tune)) {
      cells.set(base, { velocity: Math.max(...run.map((x) => x.velocity)), roll: n, shift: 0, tune: h.tune, ...(h.pan && { pan: h.pan }) });
      i += n;
      continue;
    }
    const near = Math.round(h.step);
    const free = [near, near + (h.step < near ? -1 : 1)].find((c) => c >= 0 && !cells.has(c) && Math.abs(h.step - c) <= 0.5);
    if (free === undefined) extra.push(h);
    else {
      const shift = h.step - free;
      cells.set(free, { velocity: h.velocity, roll: 1, shift: Math.abs(shift) < 0.03 ? 0 : Math.round(shift * 100) / 100, tune: h.tune, ...(h.pan && { pan: h.pan }) });
    }
    i += 1;
  }
  return { cells, lost: extra.length, extra };
}

/** Where the arrangement is cut: at every marker and, in between, every `size` bars. */
function blocksOf(end, marks, size) {
  const blocks = [];
  const cuts = [...new Set([0, ...marks.map((m) => m.step), end])].filter((x) => x <= end).sort((a, b) => a - b);
  cuts.slice(0, -1).forEach((from, i) => {
    const mark = marks.find((m) => m.step === from);
    for (let start = from; start < cuts[i + 1]; start += size * STEPS_PER_BAR) blocks.push({ start, length: Math.min(size * STEPS_PER_BAR, cuts[i + 1] - start), mark: start === from ? mark ?? null : null, label: mark?.text ?? '' });
  });
  return blocks;
}

/** What each track plays inside a block, ready to be compared and stored in a pattern. */
function contentOf(block, tracks, report) {
  const end = block.start + block.length;
  return tracks.map(({ row, cells, notes }) => {
    if (row.type === 'drum') {
      const own = [...cells].filter(([step]) => step >= block.start && step < end).map(([step, c]) => [step - block.start, c]);
      return own.length ? { cells: own } : null;
    }
    const own = [];
    for (const n of notes) {
      if (n.step >= end || n.step + n.length <= block.start + 0.2) continue;
      if (n.step >= block.start) own.push({ ...n, step: tick(n.step - block.start), length: tick(Math.min(n.length, end - n.step)) });
      else {
        // A long note that crosses the cut is struck again in the next pattern.
        const left = Math.min(n.step + n.length, end) - block.start;
        if (left < 1) continue;
        report.split += 1;
        const { syl, ...rest } = n;
        own.push({ ...rest, step: 0, length: tick(left) });
      }
    }
    return own.length ? { notes: own.sort((a, b) => a.step - b.step || a.pitch - b.pitch) } : null;
  });
}

function pour(pattern, id, content) {
  if (content.notes) {
    pattern.notes[id] = content.notes.map((n) => ({ ...n }));
    return;
  }
  const steps = (pattern.drums[id] = new Array(MAX_STEPS).fill(0));
  for (const [step, c] of content.cells) {
    steps[step] = c.velocity;
    if (c.roll > 1) (pattern.rolls[id] ??= {})[step] = c.roll;
    if (c.shift) setDetail(pattern, id, step, 'shift', c.shift);
    if (c.tune) setDetail(pattern, id, step, 'tune', c.tune);
  }
}

/** Different music in a list of blocks: how many patterns they need when equal ones are shared. */
const different = (contents) => new Set(contents.filter((c) => c.some(Boolean)).map((c) => JSON.stringify(c))).size;

/** Song with nothing in it, to import into. */
export function songFor(midi, name) {
  const p = createEmptyProject();
  return Object.assign(p, { name: (midi.name || name || 'Canción importada').slice(0, 80), tracks: [], patterns: {}, clips: [], sections: [], playMode: 'song' });
}

const MODE_OF = { true: 'aeolian', false: 'ionian' };

/**
 * Put the chosen rows into a song (it is changed in place).
 * @param {object} o rows, at (step where it goes, a bar line), tempo, markers, key: take each from the file
 * @returns the report of what came in
 */
export function importMidi(p, midi, { rows, at = 0, tempo = true, markers = true, key = false }) {
  const report = { tracks: 0, notes: 0, bars: 0, patterns: 0, sections: 0, at, bpm: null, fileBpm: midi.tempos[0]?.bpm ?? 120, tempoChanges: Math.max(0, new Set(midi.tempos.map((t) => Math.round(t.bpm))).size - 1), meters: midi.meters.filter((m) => m.num !== 4 || m.den !== 4), crowded: 0, folded: 0, split: 0, tail: 0, homeless: 0, leftOut: 0, damaged: midi.damaged };
  const room = MAX_SONG_STEPS - at;
  const chosen = rows.filter((r) => r.on && r.notes.length);
  const space = Math.max(0, MAX_TRACKS - p.tracks.length);
  report.leftOut = Math.max(0, chosen.length - space);
  const tracks = chosen.slice(0, space).map((row) => {
    const track = newTrack(row.kind, { name: row.name });
    const sound = row.type === 'synth' && row.program !== null && programOf(row.program);
    if (sound && sound[1] === row.kind && SYNTH_PRESETS[sound[2]]) setTrackPreset(track, sound[2]);
    if (row.type === 'drum') {
      const { cells, lost } = layHits(row.notes);
      report.crowded += lost;
      for (const step of [...cells.keys()]) if (step >= room) { cells.delete(step); report.tail += 1; }
      return { row, track, cells };
    }
    const notes = [];
    for (const n of row.notes) {
      let { pitch } = n;
      while (pitch < LOW) pitch += 12;
      while (pitch > HIGH) pitch -= 12;
      if (pitch !== n.pitch) report.folded += 1;
      const step = tick(n.step);
      if (step >= room) { report.tail += 1; continue; }
      // A note a hair before the bar line belongs to the bar that starts there.
      const bar = Math.ceil(step / STEPS_PER_BAR) * STEPS_PER_BAR;
      const start = bar - step < 0.25 && step + n.length > bar + 0.25 ? bar : step;
      notes.push({ step: start, length: Math.max(0.25, tick(step + n.length - start)), pitch, velocity: Math.round(clamp(n.velocity, 0.05, 1) * 1000) / 1000, ...(n.syl && { syl: n.syl.slice(0, 12) }) });
    }
    return { row, track, notes };
  });
  const last = Math.max(0, ...tracks.map((t) => (t.cells ? Math.max(0, ...[...t.cells.keys()].map((s) => s + 1)) : Math.max(0, ...t.notes.map((n) => n.step + n.length)))));
  const end = Math.min(room, Math.ceil(last / STEPS_PER_BAR - 0.02) * STEPS_PER_BAR);
  if (tempo) {
    p.bpm = Math.round(clamp(report.fileBpm, 40, 220, 120));
    report.bpm = p.bpm;
  }
  if (key && midi.key) {
    p.key = ((midi.key.sharps * 7 + (midi.key.minor ? 9 : 0)) % 12 + 12) % 12;
    p.mode = MODE_OF[midi.key.minor];
  }
  if (!end) return report;

  const marks = markers ? marksOf(midi, end) : [];
  const free = PATTERN_IDS.filter((id) => !p.patterns[id]);
  const plan = (size) => {
    const counts = { split: 0 };
    const blocks = blocksOf(end, marks, size);
    const contents = blocks.map((b) => contentOf(b, tracks, counts));
    return { blocks, contents, split: counts.split, needs: different(contents) };
  };
  // Four bars are easier to edit; a long song needs longer patterns to fit in the letters A to Z.
  const short = plan(4);
  const { blocks, contents, split, needs } = short.needs <= Math.min(free.length, 12) ? short : plan(MAX_BARS);
  report.split = split;

  const whole = new Map(); // same music on every track → pattern
  const parts = tracks.map(() => new Map()); // same music on one track → pattern
  const made = [];
  const open = (block) => {
    const id = free.shift();
    if (!id) return null;
    p.patterns[id] = { label: (block.label || `Compases ${(at + block.start) / STEPS_PER_BAR + 1}–${(at + block.start + block.length) / STEPS_PER_BAR}`).slice(0, 24), bars: block.length / STEPS_PER_BAR, drums: {}, rolls: {}, notes: {}, automation: [] };
    made.push(id);
    return id;
  };
  const tight = needs > free.length;
  const clips = tracks.map(() => []);
  blocks.forEach((block, b) => {
    const music = contents[b];
    if (!music.some(Boolean)) return;
    const signature = JSON.stringify(music);
    let id = whole.get(signature) ?? null;
    if (!id && !tight) {
      id = open(block);
      whole.set(signature, id);
      music.forEach((c, t) => c && pour(p.patterns[id], tracks[t].track.id, c));
    }
    music.forEach((c, t) => {
      if (!c) return;
      let own = id;
      if (tight) {
        // Not enough letters for every combination: each track looks for its own music, then for a gap.
        const mine = JSON.stringify(c);
        own = parts[t].get(mine);
        if (!own) {
          const taken = new Set(parts[t].values());
          own = made.find((x) => !taken.has(x) && p.patterns[x].bars * STEPS_PER_BAR >= block.length) ?? open(block);
          if (own) {
            pour(p.patterns[own], tracks[t].track.id, c);
            parts[t].set(mine, own);
          }
        }
      }
      if (!own) { report.homeless += c.notes?.length ?? c.cells.length; return; }
      report.notes += c.notes?.filter((n) => n.step > 0 || !crossed(tracks[t], block, n)).length ?? c.cells.reduce((sum, [, x]) => sum + x.roll, 0);
      const before = clips[t].at(-1);
      const joins = before && !block.mark && before.pattern === own && before.start + before.length === at + block.start && before.length % (p.patterns[own].bars * STEPS_PER_BAR) === 0;
      if (joins) before.length += block.length;
      else clips[t].push({ track: tracks[t].track.id, pattern: own, start: at + block.start, length: block.length });
    });
  });
  tracks.forEach(({ track }, t) => {
    if (!clips[t].length) return;
    p.tracks.push(track);
    report.tracks += 1;
    for (const c of clips[t]) placeClip(p, c);
  });
  // The last section lasts as long as the file says, within reason: many files end with a long silence.
  const close = Math.ceil(midi.end / STEPS_PER_BAR - 0.02) * STEPS_PER_BAR;
  const finish = close <= Math.min(room, end + MAX_STEPS) ? Math.max(end, close) : end;
  marks.forEach((m, i) => {
    p.sections.push({ id: uid('s'), start: at + m.step, length: (marks[i + 1]?.step ?? finish) - m.step, label: m.text });
    report.sections += 1;
  });
  p.sections.sort((a, b) => a.start - b.start);
  if (made.length) p.currentPattern = made[0];
  report.patterns = made.length;
  report.bars = end / STEPS_PER_BAR;
  return report;
}

/** Is this note at the start of a block the rest of one that began before? */
const crossed = ({ notes }, block, n) => !notes.some((x) => x.pitch === n.pitch && Math.abs(x.step - block.start - n.step) < 0.02);

/** Markers on their nearest bar line: one per bar, inside the music. */
export function marksOf(midi, end) {
  const marks = new Map();
  for (const m of midi.markers) {
    const step = Math.round(m.step / STEPS_PER_BAR) * STEPS_PER_BAR;
    if (m.text && step < end && !marks.has(step)) marks.set(step, m.text.slice(0, 24));
  }
  return [...marks].map(([step, text]) => ({ step, text })).sort((a, b) => a.step - b.step).slice(0, 150);
}

const many = (n, one, more) => `${n.toLocaleString('es')} ${n === 1 ? one : more}`;

/** The report in plain words: what comes in, and what to know about it. */
export function describeImport(r) {
  const what = [many(r.tracks, 'pista', 'pistas'), many(r.notes, 'nota', 'notas'), many(r.bars, 'compás', 'compases'), many(r.patterns, 'patrón', 'patrones')];
  if (r.sections) what.push(many(r.sections, 'sección', 'secciones'));
  const know = [];
  if (r.damaged) know.push('El archivo está incompleto: entra lo que se pudo leer.');
  if (r.meters.length) know.push(`Tiene compases de ${[...new Set(r.meters.map((m) => `${m.num}/${m.den}`))].slice(0, 3).join(', ')}. Aquí todo va en 4/4: suena igual, pero las líneas de compás no coincidirán.`);
  if (r.tempoChanges) know.push(r.bpm ? `El tempo cambia durante la canción. Aquí se queda en ${r.bpm} BPM, el del principio.` : 'El tempo cambia durante la canción. Aquí sonará al tempo que ya tienes.');
  else if (r.bpm && Math.abs(r.bpm - r.fileBpm) > 0.05) know.push(`El tempo pasa de ${r.fileBpm.toLocaleString('es', { maximumFractionDigits: 2 })} a ${r.bpm} BPM.`);
  if (r.leftOut) know.push(`${many(r.leftOut, 'pista se queda', 'pistas se quedan')} fuera: caben ${MAX_TRACKS} en total.`);
  if (r.homeless) know.push(`${many(r.homeless, 'nota se queda', 'notas se quedan')} fuera: no hay más patrones libres (caben 26). Quita pistas para que entre todo.`);
  if (r.tail) know.push(`${many(r.tail, 'nota pasa', 'notas pasan')} del compás ${MAX_SONG_STEPS / STEPS_PER_BAR}, el último, y se quedan fuera.`);
  if (r.crowded) know.push(`${many(r.crowded, 'golpe estaba', 'golpes estaban')} demasiado cerca de otro y no ${r.crowded === 1 ? 'entra' : 'entran'}.`);
  if (r.folded) know.push(`${many(r.folded, 'nota demasiado grave o aguda cambia', 'notas demasiado graves o agudas cambian')} de octava.`);
  if (r.split) know.push(`${many(r.split, 'nota larga se vuelve', 'notas largas se vuelven')} a tocar al cambiar de patrón.`);
  return { what, know };
}
