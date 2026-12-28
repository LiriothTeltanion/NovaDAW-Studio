// The front of each instrument: every control inside its panel, none on top of another, and its three pictures in place.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, statSync } from 'node:fs';
import { CABINET, PANEL } from '../js/ui/plugins/cabinet-plan.js';
import { chordClasses, chordNotes, keyChords } from '../js/chords.js';
import { BANKS, VOICES } from '../js/banks/index.js';
import { ALL_TAGS } from '../js/banks/kit.js';

test('knobs, plates and the view fit in the panel without touching', () => {
  const [W, H] = PANEL;
  for (const [id, c] of Object.entries(CABINET)) {
    assert.equal(c.knobs.length, 4, id);
    const boxes = c.knobs.flatMap(([x, y]) => [[x - c.r, y - c.r, x + c.r, y + c.r], [x - c.plate[0] / 2, y + c.plate[2] - c.plate[1] / 2, x + c.plate[0] / 2, y + c.plate[2] + c.plate[1] / 2]]);
    const [vx, vy, vw, vh] = c.view;
    boxes.push([vx, vy, vx + vw, vy + vh], [25, c.acts - 34, W - 25, c.acts + 34]);
    for (const [a, b, d, e] of boxes) assert.ok(a >= 0 && b >= 0 && d <= W && e <= H, `${id}: outside`);
    for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) {
      const [p, q] = [boxes[i], boxes[j]];
      const [ox, oy] = [Math.min(p[2], q[2]) - Math.max(p[0], q[0]), Math.min(p[3], q[3]) - Math.max(p[1], q[1])];
      assert.ok(ox <= 0 || oy <= 12, `${id}: ${i} over ${j} (${ox} × ${oy})`);
    }
    for (const part of ['panel', 'base', 'knob']) {
      const file = new URL(`../art/plugins/${part}-${id}.webp`, import.meta.url);
      assert.ok(existsSync(file), `${part}-${id}`);
      assert.ok(statSync(file).size < 160e3, `${part}-${id} is heavy`);
    }
  }
});

test('the chord keys play the whole chord with its root below', () => {
  for (const chord of keyChords(0, 'aeolian')) {
    const notes = chordNotes(chord);
    assert.deepEqual([...new Set(notes.map((n) => n % 12))].sort(), [...new Set(chordClasses(chord))].sort());
    assert.equal(notes[0] % 12, chord.root);
    assert.ok(notes.every((n) => n >= 42 && n < 66));
  }
});

test('twelve sounds per instrument, each with words to find it by', () => {
  const count = {};
  for (const [id, s] of Object.entries({ ...BANKS, ...VOICES })) {
    const engine = s.synth.engine ?? 'subtractive';
    count[engine] = (count[engine] ?? 0) + 1;
    assert.ok(s.desc.length > 20 && s.tags.length >= 2 && s.tags.every((t) => ALL_TAGS.includes(t)), id);
  }
  assert.equal(Object.keys(count).length, 12);
  assert.ok(Object.values(count).every((n) => n >= 12));
});
