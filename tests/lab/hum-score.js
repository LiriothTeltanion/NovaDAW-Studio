// Compares what was heard with what was sung.
import { scaleClasses } from '../../js/theory.js';

/**
 * notes: share of sung notes found with the right pitch and an attack within 80 ms (one global semitone shift is
 * forgiven: a singer between two keys may be written in either). extra: invented notes per sung note.
 */
export function scoreHum(take, melody, got, truth) {
  const match = (shift) => {
    const used = new Set();
    let right = 0;
    let late = 0;
    let steps = 0;
    let vib = 0;
    let vibs = 0;
    take.notes.forEach((t, i) => {
      let best = -1;
      got.heard.forEach((n, j) => { if (!used.has(j) && Math.abs(n.start - t.start) < 0.08 && (best < 0 || Math.abs(n.start - t.start) < Math.abs(got.heard[best].start - t.start))) best = j; });
      if (best < 0) return;
      used.add(best);
      if (got.heard[best].pitch !== t.pitch + shift) return;
      right++;
      late += Math.abs(got.heard[best].start - t.start);
      if (t.vib) { vib += Math.abs(got.heard[best].vibrato.cents - t.vib); vibs++; }
      const first = melody[0].step;
      if (Math.abs(got.notes[best]?.step - got.notes[0]?.step - (t.step - first)) < 0.01) steps++;
      void i;
    });
    return { notes: right / take.notes.length, steps: steps / take.notes.length, onset: right ? late / right : 0.1, extra: (got.heard.length - used.size) / take.notes.length, vib: vibs ? vib / vibs : 0, shift };
  };
  const best = [0, 1, -1].map(match).reduce((a, b) => (b.notes > a.notes ? b : a));
  const same = (a, b) => [...a].every((x) => b.has(x));
  const key = (truth.key + best.shift + 12) % 12;
  const near = (a, b) => Math.abs(a / b - 1) < 0.03;
  const tempo = near(got.bpm, truth.bpm);
  const loose = [0.5, 1, 2].some((k) => near(got.bpm * k, truth.bpm));
  return { ...best, key: got.key === key && (got.mode === truth.mode || same(scaleClasses(got.key, got.mode), scaleClasses(key, truth.mode)) || ['ionian', 'mixolydian', 'lydian'].includes(got.mode) === ['ionian', 'mixolydian', 'lydian'].includes(truth.mode)) ? 1 : 0, tempo: tempo ? 1 : 0, tempoLoose: loose ? 1 : 0, bar: tempo && got.notes[0]?.step % 16 === melody[0].step % 16 ? 1 : 0 };
}
