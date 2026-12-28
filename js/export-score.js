// Sheet music of the arrangement (MusicXML 4.0), for MuseScore, Sibelius, Dorico, Finale or Guitar Pro. Each instrument is
// one part, on the grid of sixteenths; the drums share one percussion part.
import { arrangedNotes, sharpsOf } from './midifile.js';
import { chordLabel } from './chords.js';
import { songSteps, STEPS_PER_BAR } from './project.js';
import { KINDS } from './tracks.js';

const escape = (s) => String(s).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const SHARP = [['C', 0], ['C', 1], ['D', 0], ['D', 1], ['E', 0], ['F', 0], ['F', 1], ['G', 0], ['G', 1], ['A', 0], ['A', 1], ['B', 0]];
const FLAT = [['C', 0], ['D', -1], ['D', 0], ['E', -1], ['E', 0], ['F', 0], ['G', -1], ['G', 0], ['A', -1], ['A', 0], ['B', -1], ['B', 0]];
/** Lengths that can be written with one note: sixteenths → [figure, dot]. */
const FIGURES = new Map([[16, ['whole']], [12, ['half', 1]], [8, ['half']], [6, ['quarter', 1]], [4, ['quarter']], [3, ['eighth', 1]], [2, ['eighth']], [1, ['16th']]]);
/** Where each drum is written, and whether its head is a cross. */
const DRUM_LINES = { kick: ['F', 4], snare: ['C', 5], clap: ['C', 5, 1], rim: ['C', 5, 1], hat: ['G', 5, 1], openhat: ['G', 5, 1], ride: ['F', 5, 1], crash: ['A', 5, 1], tom: ['D', 5], perc: ['B', 4, 1], cowbell: ['E', 5, 1] };

/** Cut a stretch into lengths that can be written, never crossing a beat it does not start on. */
export function figures(from, length) {
  const out = [];
  let at = from;
  for (let left = length; left > 0;) {
    const inBar = at % STEPS_PER_BAR;
    const room = Math.min(left, STEPS_PER_BAR - inBar);
    const most = inBar % 4 ? Math.min(room, 4 - (inBar % 4)) : inBar % 8 ? Math.min(room, 8) : room;
    const size = [...FIGURES.keys()].find((k) => k <= Math.max(1, most));
    out.push({ at, size });
    at += size;
    left -= size;
  }
  return out;
}

/** Notes that start together are one chord; a chord ends where the next begins. */
function chordsOf(notes, end) {
  const groups = new Map();
  for (const n of notes) {
    const at = Math.min(end - 1, Math.round(n.step));
    if (!groups.has(at)) groups.set(at, { at, length: 1, notes: new Map() });
    const g = groups.get(at);
    g.length = Math.max(g.length, Math.round(n.length));
    if (!g.notes.has(n.key)) g.notes.set(n.key, n);
  }
  const list = [...groups.values()].sort((a, b) => a.at - b.at);
  list.forEach((g, i) => { g.length = Math.min(g.length, (list[i + 1]?.at ?? end) - g.at); });
  return list;
}

export function musicXml(p) {
  const bars = Math.max(1, Math.ceil(songSteps(p) / STEPS_PER_BAR));
  const end = bars * STEPS_PER_BAR;
  const key = sharpsOf(p);
  const names = key && key.sharps < 0 ? FLAT : SHARP;
  const parts = [];
  const drums = p.tracks.filter((t) => t.type === 'drum').map((t) => ({ t, notes: arrangedNotes(p, t) })).filter((x) => x.notes.length);
  for (const t of p.tracks) {
    if (t.type !== 'synth') continue;
    const notes = arrangedNotes(p, t).map((n) => ({ ...n, key: n.pitch }));
    if (notes.length) parts.push({ name: t.name, program: KINDS[t.kind].gm, notes });
  }
  if (drums.length) parts.push({ name: 'Batería', drums: drums.map((x) => x.t), notes: drums.flatMap(({ t, notes }) => notes.map((n) => ({ ...n, length: 1, key: t.id, track: t }))) });
  if (!parts.length) throw new Error('La canción no tiene notas que escribir.');

  const body = parts.map((part, index) => {
    const own = `P${index + 1}`;
    const middle = part.notes.reduce((sum, n) => sum + n.pitch, 0) / part.notes.length;
    const clef = part.drums ? '<clef><sign>percussion</sign></clef>' : middle < 52 ? '<clef><sign>F</sign><line>4</line></clef>' : `<clef><sign>G</sign><line>2</line>${middle > 88 ? '<clef-octave-change>1</clef-octave-change>' : ''}</clef>`;
    const measures = Array.from({ length: bars }, () => []);
    const write = (at, length, group) => {
      const cuts = figures(at, length);
      cuts.forEach(({ at: here, size }, i) => {
        const [type, dot] = FIGURES.get(size);
        const tail = `<voice>1</voice><type>${type}</type>${dot ? '<dot/>' : ''}`;
        const into = measures[Math.floor(here / STEPS_PER_BAR)];
        if (!group) { into.push(`<note><rest/><duration>${size}</duration>${tail}</note>`); return; }
        const ties = [i > 0 && 'stop', i < cuts.length - 1 && 'start'].filter(Boolean);
        [...group.notes.values()].sort((a, b) => a.pitch - b.pitch).forEach((n, k) => {
          let what;
          let head = '';
          if (n.track) { const [line, octave, cross] = DRUM_LINES[n.track.kind] ?? DRUM_LINES.perc; what = `<unpitched><display-step>${line}</display-step><display-octave>${octave}</display-octave></unpitched>`; head = cross ? '<notehead>x</notehead>' : ''; } else {
            const [letter, alter] = names[((n.pitch % 12) + 12) % 12];
            what = `<pitch><step>${letter}</step>${alter ? `<alter>${alter}</alter>` : ''}<octave>${Math.floor(n.pitch / 12) - 1}</octave></pitch>`;
          }
          const word = i === 0 && n.syl ? `<lyric><syllabic>single</syllabic><text>${escape(n.syl)}</text></lyric>` : '';
          into.push(`<note>${k ? '<chord/>' : ''}${what}<duration>${size}</duration>${ties.map((x) => `<tie type="${x}"/>`).join('')}${n.track ? `<instrument id="${own}-${part.drums.indexOf(n.track) + 1}"/>` : ''}${tail}${head}${ties.length ? `<notations>${ties.map((x) => `<tied type="${x}"/>`).join('')}</notations>` : ''}${word}</note>`);
        });
      });
    };
    let at = 0;
    for (const g of chordsOf(part.notes, end)) { if (g.at > at) write(at, g.at - at, null); write(g.at, g.length, g); at = g.at + g.length; }
    if (at < end) write(at, end - at, null);
    const xml = measures.map((m, i) => {
      const from = i * STEPS_PER_BAR;
      const start = i ? '' : `<attributes><divisions>4</divisions>${key ? `<key><fifths>${part.drums ? 0 : key.sharps}</fifths><mode>${key.minor ? 'minor' : 'major'}</mode></key>` : ''}<time><beats>4</beats><beat-type>4</beat-type></time>${clef}</attributes>`;
      const marks = index ? '' : [
        !i && `<direction placement="above"><direction-type><metronome><beat-unit>quarter</beat-unit><per-minute>${p.bpm}</per-minute></metronome></direction-type><sound tempo="${p.bpm}"/></direction>`,
        ...p.sections.filter((s) => Math.floor(s.start / STEPS_PER_BAR) === i).map((s) => `<direction placement="above"><direction-type><rehearsal>${escape(s.label)}</rehearsal></direction-type></direction>`),
        ...p.chords.filter((c) => c.start >= from && c.start < from + STEPS_PER_BAR).map((c) => `<direction placement="above"><direction-type><words>${escape(chordLabel(c))}</words></direction-type><offset>${c.start - from}</offset></direction>`),
      ].filter(Boolean).join('');
      return `<measure number="${i + 1}">${start}${marks}${m.join('')}</measure>`;
    }).join('\n');
    return { own, xml, part };
  });
  const list = body.map(({ own, part }) => `<score-part id="${own}"><part-name>${escape(part.name)}</part-name>${part.drums
    ? part.drums.map((t, i) => `<score-instrument id="${own}-${i + 1}"><instrument-name>${escape(t.name)}</instrument-name></score-instrument>`).join('') + part.drums.map((t, i) => `<midi-instrument id="${own}-${i + 1}"><midi-channel>10</midi-channel><midi-unpitched>${KINDS[t.kind].gm + 1}</midi-unpitched></midi-instrument>`).join('')
    : `<score-instrument id="${own}-1"><instrument-name>${escape(part.name)}</instrument-name></score-instrument><midi-instrument id="${own}-1"><midi-program>${part.program + 1}</midi-program></midi-instrument>`}</score-part>`).join('');
  return `<?xml version="1.0" encoding="UTF-8"?>\n<!DOCTYPE score-partwise PUBLIC "-//Recordare//DTD MusicXML 4.0 Partwise//EN" "http://www.musicxml.org/dtds/partwise.dtd">\n<score-partwise version="4.0"><work><work-title>${escape(p.name)}</work-title></work><identification><encoding><software>Nova DAW</software></encoding></identification><part-list>${list}</part-list>${body.map(({ own, xml }) => `<part id="${own}">\n${xml}\n</part>`).join('')}</score-partwise>\n`;
}
