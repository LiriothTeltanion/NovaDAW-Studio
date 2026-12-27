// The undo history: walking far, and never losing what was undone.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ago, createHistory, MOST_PATHS, MOST_STEPS } from '../js/history.js';

/** A «song» that is only a letter, with the same moves the app makes. */
function walker() {
  const h = createHistory(() => 1000);
  let song = 'a';
  return {
    h, get song() { return song; },
    edit(next) { h.push(`Poner ${next}`, song); song = next; },
    walk(n) { const r = h.walk(n, song); if (r) song = r.json; return r; },
  };
}

test('jumping several steps is the same as undoing one by one', () => {
  const w = walker();
  for (const x of 'bcde') w.edit(x);
  assert.equal(w.h.at(-3, w.song), 'b');
  w.walk(-3);
  assert.equal(w.song, 'b');
  assert.deepEqual(w.h.list().map((s) => [s.label, s.offset, s.done]), [['Poner b', 0, true], ['Poner c', 1, false], ['Poner d', 2, false], ['Poner e', 3, false]]);
  assert.equal(w.h.at(2, w.song), 'd');
  w.walk(2);
  assert.equal(w.song, 'd');
  w.walk(1);
  assert.equal(w.song, 'e');
  assert.equal(w.walk(1), null);
  w.walk(-99);
  assert.equal(w.song, 'a');
});

test('changing something after undoing keeps the path that was left', () => {
  const w = walker();
  for (const x of 'bcd') w.edit(x);
  w.walk(-2);
  w.edit('z');
  assert.equal(w.h.redo.length, 0);
  assert.deepEqual(w.h.paths.map((x) => [x.json, x.labels, x.from]), [['d', ['Poner c', 'Poner d'], 'Poner b']]);
  w.h.forget(w.h.paths[0]);
  assert.equal(w.h.paths.length, 0);
});

test('the history is bounded', () => {
  const w = walker();
  for (let i = 0; i < MOST_STEPS + 20; i++) w.edit(`s${i}`);
  assert.equal(w.h.undo.length, MOST_STEPS);
  for (let i = 0; i < MOST_PATHS + 5; i++) { w.walk(-1); w.edit(`p${i}`); }
  assert.equal(w.h.paths.length, MOST_PATHS);
});

test('times read at a glance', () => {
  assert.equal(ago(1000, 20000), 'ahora mismo');
  assert.equal(ago(0, 180000), 'hace 3 min');
});
