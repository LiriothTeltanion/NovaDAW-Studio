import test from 'node:test';
import assert from 'node:assert/strict';
import { characterParts, measureCharacter, sungSpans, withCharacter } from '../js/engine/take-character.js';

const RATE = 24000;
const LYRIC = '[Intro]\n\n[Verse 1 - intimate]\none line\nanother line\n\n[Pre-Chorus]\nalmost\n\n[Final Chorus - explosive]\nhere it is\n';
const LINES = [{ start: 0, end: 1 }, { start: 1.2, end: 2 }, { start: 2.1, end: 2.9 }, { start: 3, end: 5 }];
/** Five seconds of a tone, with its level per second and how far apart both sides are. */
function song(level, { apart = 0, freq = 1000 } = {}) {
  const l = new Float32Array(RATE * 5), r = new Float32Array(RATE * 5);
  for (let i = 0; i < l.length; i++) {
    const v = level(i / RATE);
    l[i] = v * Math.sin((2 * Math.PI * freq * i) / RATE);
    r[i] = v * Math.sin((2 * Math.PI * freq * i) / RATE + apart);
  }
  return [l, r];
}

test('the spans follow the marks of the lyric, whatever is written after their name', () => {
  assert.deepEqual(sungSpans(LYRIC, LINES), [{ kind: 'verse', start: 0, end: 2 }, { kind: 'other', start: 2.1, end: 2.9 }, { kind: 'chorus', start: 3, end: 5 }]);
  assert.deepEqual(sungSpans(LYRIC, []), [], 'a lyric nobody heard has no spans');
  assert.equal(sungSpans('[Coro]\nya\n[Estrofa 2]\nno', [{ start: 0, end: 1 }, { start: 1, end: 2 }]).map((s) => s.kind).join(), 'chorus,verse');
});

test('a chorus twice as strong is six decibels over the verse, and a flat song has no lift', () => {
  const spans = sungSpans(LYRIC, LINES);
  assert.ok(Math.abs(measureCharacter(song((t) => (t < 2.95 ? 0.2 : 0.4)), RATE, spans).lift - 6.02) < 0.2);
  assert.ok(Math.abs(measureCharacter(song(() => 0.3), RATE, spans).lift) < 0.1);
  assert.equal(measureCharacter(song(() => 0.3), RATE, []).lift, null, 'without a lyric there is nothing to compare');
});

test('width and air tell a narrow, dark take from an open one', () => {
  const narrow = measureCharacter(song(() => 0.3), RATE), wide = measureCharacter(song(() => 0.3, { apart: 1.2 }), RATE);
  assert.ok(wide.width > narrow.width + 20);
  assert.ok(measureCharacter(song(() => 0.3, { freq: 9000 }), RATE).air > narrow.air + 30);
  const one = measureCharacter([song(() => 0.3)[0]], RATE);
  assert.ok(Number.isFinite(one.air) && Number.isFinite(one.width), 'a single channel is measured too');
});

test('between two equally correct takes, the one that grows wins, and a missing measure changes nothing', () => {
  const measure = { score: 90, parts: { tempo: 1 } };
  const flat = withCharacter(measure, { lift: 0.2, air: -14, width: -8 }), grows = withCharacter(measure, { lift: 3.8, air: -14, width: -8 });
  assert.ok(grows.score > flat.score + 8);
  assert.equal(grows.parts.tempo, 1);
  assert.equal(withCharacter(measure, null), measure);
  const silent = withCharacter(measure, { lift: null, air: -11, width: -4 });
  assert.equal(silent.score, Math.round(0.75 * 90 + 25), 'an instrumental is judged by what it has');
  for (const v of Object.values(characterParts({ lift: 40, air: -90, width: 9 }))) assert.ok(v >= 0 && v <= 1);
});
