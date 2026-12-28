// Sheet music (.musicxml, .xml, .mxl) from MuseScore, Sibelius, Finale, Dorico or Guitar Pro. It comes out with the same
// shape as a MIDI file, so it enters the song through the same dialog.
import { ImportError, MAX_NOTES } from './neutral.js';

const STEPS = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const num = (v, fallback = 0) => { const n = Number.parseFloat(v); return Number.isFinite(n) ? n : fallback; };
const LOUD = { pppp: 0.16, ppp: 0.22, pp: 0.32, p: 0.44, mp: 0.56, mf: 0.68, f: 0.8, ff: 0.9, fff: 0.97, ffff: 1, sf: 0.9, sfz: 0.95, fp: 0.75 };
const UNITS = { whole: 4, half: 2, quarter: 1, eighth: 0.5, '16th': 0.25, '32nd': 0.125 };

/** Order in which the measures are played, with their repeats and their first and second endings. */
export function playOrder(measures) {
  const marks = measures.map((m) => {
    const bars = m.all('barline');
    const repeat = (d) => bars.map((b) => b.one('repeat')).find((r) => r?.at.direction === d);
    const endings = bars.map((b) => b.one('ending')).filter(Boolean);
    return { open: Boolean(repeat('forward')), times: repeat('backward') ? num(repeat('backward').at.times, 2) || 2 : 0, start: endings.find((e) => e.at.type === 'start')?.at.number, stop: endings.some((e) => e.at.type !== 'start') };
  });
  const own = []; // the endings each measure belongs to
  let ending = null;
  marks.forEach((m, i) => { if (m.start) ending = String(m.start).split(/[ ,]+/).map(Number); own[i] = ending; if (m.stop) ending = null; });
  const out = [];
  let from = 0;
  let turn = 1;
  for (let i = 0; i < measures.length && out.length < 4000; i++) {
    if (marks[i].open && turn === 1) from = i;
    if (own[i] && !own[i].includes(turn)) {
      // An ending of another turn: jump over it, unless it is the last thing left.
      if (i === measures.length - 1) break;
      continue;
    }
    out.push(i);
    const last = own.slice(from).filter(Boolean).flat();
    const total = marks[i].times && Math.max(marks[i].times, ...last);
    if (marks[i].times && turn < total) { turn += 1; i = from - 1; continue; }
    if (marks[i].times || (own[i] && !own[i + 1])) { turn = 1; from = i + 1; }
  }
  return out;
}

/** @returns the shape of parseMidi() */
export function parseMusicXml(root) {
  if (root.name === 'score-timewise') throw new ImportError('Esa partitura está guardada por compases en lugar de por instrumentos. Ábrela en tu editor y expórtala otra vez como MusicXML.');
  if (root.name !== 'score-partwise') throw new ImportError('Ese XML no es una partitura.');
  const out = { name: root.say('work/work-title') || root.say('movement-title'), tempos: [], meters: [], markers: [], key: null, end: 0, damaged: false, tracks: [] };
  const list = new Map((root.one('part-list')?.all('score-part') ?? []).map((p) => [p.at.id, p]));
  let count = 0;
  root.all('part').forEach((part, index) => {
    const about = list.get(part.at.id);
    const tool = about?.one('midi-instrument');
    const drums = new Map((about?.all('midi-instrument') ?? []).filter((m) => m.say('midi-unpitched')).map((m) => [m.at.id, num(m.say('midi-unpitched')) - 1]));
    const name = about?.say('part-name') || `Parte ${index + 1}`;
    const measures = part.all('measure');
    const notes = [];
    const held = new Map(); // pitch and voice → note waiting for the end of its tie
    let divisions = 1;
    let shift = 0;
    let loud = 0.75;
    let kit = num(tool?.say('midi-channel')) === 10;
    let bar = 0; // beats
    let beatsIn = 4;
    let last = null;
    for (const i of playOrder(measures)) {
      let at = 0;
      let furthest = 0;
      let previous = 0;
      for (const x of measures[i].kids) {
        const here = bar + at;
        if (x.name === 'attributes') {
          divisions = num(x.say('divisions'), divisions) || divisions;
          const time = x.one('time');
          if (time) {
            const [n, d] = [String(time.say('beats')).split('+').reduce((a, b) => a + num(b), 0) || 4, num(time.say('beat-type'), 4) || 4];
            beatsIn = (n * 4) / d;
            if (!index && `${n}/${d}` !== last) { out.meters.push({ step: here * 4, num: n, den: d }); last = `${n}/${d}`; }
          }
          if (x.one('key') && !index) out.key ??= { sharps: num(x.say('key/fifths')), minor: x.say('key/mode') === 'minor' };
          if (x.one('transpose')) shift = num(x.say('transpose/chromatic')) + 12 * num(x.say('transpose/octave-change'));
        } else if (x.name === 'backup') at -= num(x.say('duration')) / divisions;
        else if (x.name === 'forward') at += num(x.say('duration')) / divisions;
        else if (x.name === 'direction' || x.name === 'sound') {
          const sound = x.name === 'sound' ? x : x.one('sound');
          const where = here + num(x.say('offset')) / divisions;
          let bpm = num(sound?.at.tempo);
          const beat = x.path('direction-type/metronome');
          for (const type of x.all('direction-type')) {
            for (const d of type.one('dynamics')?.kids ?? []) loud = LOUD[d.name] ?? loud;
            const mark = type.say('rehearsal');
            if (mark && !index) out.markers.push({ step: where * 4, text: mark });
          }
          if (!bpm && beat) bpm = num(beat.say('per-minute')) * (UNITS[beat.say('beat-unit')] ?? 1) * (beat.one('beat-unit-dot') ? 1.5 : 1);
          if (sound?.at.dynamics) loud = Math.min(1, (num(sound.at.dynamics) * 90) / 100 / 127);
          if (bpm > 0) out.tempos.push({ step: where * 4, bpm });
        } else if (x.name === 'note') {
          const chord = Boolean(x.one('chord'));
          const length = num(x.say('duration')) / divisions;
          const start = chord ? previous : at;
          if (!chord) { previous = at; at += length; }
          if (x.one('rest') || x.one('grace') || x.one('cue') || !length) continue;
          let pitch = null;
          if (x.one('pitch')) pitch = 12 * (num(x.say('pitch/octave'), 4) + 1) + (STEPS[x.say('pitch/step')] ?? 0) + Math.round(num(x.say('pitch/alter'))) + shift;
          else if (x.one('unpitched')) { kit = true; pitch = drums.get(x.one('instrument')?.at.id) ?? drumByLine(x.one('unpitched')); }
          if (pitch === null || pitch < 0 || pitch > 127) continue;
          const ties = x.all('tie').map((t) => t.at.type);
          const id = `${pitch}|${x.say('voice')}|${x.say('staff')}`;
          const waiting = held.get(id);
          if (ties.includes('stop') && waiting && Math.abs(waiting.step + waiting.length - (bar + start) * 4) < 0.02) {
            waiting.length += length * 4;
            if (!ties.includes('start')) held.delete(id);
            continue;
          }
          const word = x.all('lyric').find((l) => l.say('text'));
          const accent = x.path('notations/articulations/accent') ? 0.12 : 0;
          const note = { step: (bar + start) * 4, length: length * 4 * (x.path('notations/articulations/staccato') ? 0.5 : 1), pitch, velocity: Math.min(1, loud + accent), ...(word && !chord && { syl: word.say('text') }) };
          notes.push(note);
          if (ties.includes('start')) held.set(id, note);
          if (++count > MAX_NOTES) throw new ImportError('Esa partitura tiene más notas de las que puedo abrir.');
        }
        furthest = Math.max(furthest, at);
      }
      // A pick-up measure is as long as its notes; the rest, as their time signature says.
      bar += measures[i].at.implicit === 'yes' ? furthest : Math.max(furthest, beatsIn);
    }
    out.end = Math.max(out.end, bar * 4);
    const sung = notes.filter((n) => n.syl).length > notes.length * 0.3;
    if (notes.length) out.tracks.push({ name, channel: kit ? 9 : index % 9, program: sung ? 53 : kit || !tool?.say('midi-program') ? null : num(tool.say('midi-program')) - 1, notes: notes.sort((a, b) => a.step - b.step || a.pitch - b.pitch) });
  });
  out.tempos.sort((a, b) => a.step - b.step);
  return out;
}

/** A drum without an instrument number: by the line where it is written, as most drum parts do. */
function drumByLine(node) {
  const at = `${node.say('display-step')}${node.say('display-octave')}`;
  return { F4: 36, E4: 36, D4: 44, G4: 41, A4: 43, B4: 45, C5: 38, D5: 45, E5: 47, F5: 51, G5: 42, A5: 49, B5: 49 }[at] ?? 38;
}
