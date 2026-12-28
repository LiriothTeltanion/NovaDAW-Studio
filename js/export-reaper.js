// Project for REAPER (.rpp): every track as audio in its place, its notes on a muted twin, and the sections as regions.
import { arrangedNotes } from './midifile.js';
import { songSteps } from './project.js';
import { trackLook } from './tracks.js';

const PPQ = 960;
/** Text between the first quotes it does not use inside; there are no escapes in this format. */
export function quoted(s) {
  const text = String(s ?? '').replace(/[\r\n\t]+/g, ' ');
  for (const q of ['"', "'", '`']) if (!text.includes(q)) return q + text + q;
  return `\`${text.replaceAll('`', "'")}\``;
}
const num = (v) => String(Math.round(v * 1e9) / 1e9);
const byte = (v) => v.toString(16).padStart(2, '0');
/** Colours of Windows go blue first, with a mark that says «this one was chosen». */
const colour = (hex) => { const n = Number.parseInt(hex.slice(1), 16); return 0x1000000 | ((n & 255) << 16) | (n & 0xff00) | (n >> 16); };

/** @param stems [{ track, name, seconds }] files in «audio», all starting at bar 1 */
export function reaperProject(p, stems) {
  const step = 15 / p.bpm;
  const out = [`<REAPER_PROJECT 0.1 "7.0/win64" ${Math.floor(Date.now() / 1000)}`, `  TITLE ${quoted(p.name)}`, `  TEMPO ${p.bpm} 4 4`, '  SAMPLERATE 48000 0 0'];
  p.sections.forEach((s, i) => out.push(`  MARKER ${i + 1} ${num(s.start * step)} ${quoted(s.label)} 1`, `  MARKER ${i + 1} ${num((s.start + s.length) * step)} "" 1`));
  const track = (name, color, muted, items) => out.push('  <TRACK', `    NAME ${quoted(name)}`, `    PEAKCOL ${colour(color)}`, '    VOLPAN 1 0 -1', `    MUTESOLO ${muted ? 1 : 0} 0 0`, '    ISBUS 0 0', ...items, '  >');
  for (const s of stems) track(s.track.name, trackLook(s.track).color, false, ['    <ITEM', '      POSITION 0', `      LENGTH ${num(s.seconds)}`, '      LOOP 0', `      NAME ${quoted(s.track.name)}`, `      <SOURCE ${/flac$/i.test(s.name) ? 'FLAC' : /mp3$/i.test(s.name) ? 'MP3' : 'WAVE'}`, `        FILE ${quoted(`audio/${s.name}`)}`, '      >', '    >']);
  const end = songSteps(p);
  for (const t of p.tracks) {
    if (t.type === 'audio') continue;
    const notes = arrangedNotes(p, t);
    if (!notes.length) continue;
    const channel = t.type === 'drum' ? 9 : 0;
    const events = notes.flatMap((n) => {
      const from = Math.round((n.step * PPQ) / 4);
      const pitch = Math.max(0, Math.min(127, n.pitch));
      return [[from, 1, 0x90 | channel, pitch, Math.max(1, Math.round(n.velocity * 127))], [Math.max(from + 1, Math.round(((n.step + n.length) * PPQ) / 4) - 1), 0, 0x80 | channel, pitch, 0]];
    }).sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    let last = 0;
    const lines = events.map(([at, , status, a, b]) => { const line = `        E ${at - last} ${byte(status)} ${byte(a)} ${byte(b)}`; last = at; return line; });
    track(`${t.name} (notas)`, trackLook(t).color, true, ['    <ITEM', '      POSITION 0', `      LENGTH ${num(end * step)}`, '      LOOP 0', `      NAME ${quoted(t.name)}`, '      <SOURCE MIDI', `        HASDATA 1 ${PPQ} QN`, ...lines, `        E ${Math.max(0, (end * PPQ) / 4 - last)} b0 7b 00`, '      >', '    >']);
  }
  return `${[...out, '>'].join('\r\n')}\r\n`;
}
