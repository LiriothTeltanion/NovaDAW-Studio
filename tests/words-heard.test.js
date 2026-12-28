// The lyric that was asked for against the words somebody heard in the take.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readKey } from '../js/engine/take-measure.js';
import { likeness, plainWords, withWords, wordsHeard, worstStretch } from '../js/engine/words-heard.js';

const said = (text, from = 0) => text.split(' ').map((w, i) => ({ text: w, start: from + i, end: from + i + 0.8 }));

test('words are compared by their letters, in the three languages', () => {
  assert.deepEqual(plainWords('¿Volverás, Corazón?'), ['volveras', 'corazon']);
  assert.deepEqual(plainWords("Don't stop"), ['dont', 'stop']);
  assert.deepEqual(plainWords('שָׁלוֹם'), plainWords('שלום'), 'vowel points do not count');
  assert.equal(likeness('casa', 'casa'), 1);
  assert.equal(likeness('casa', 'caza'), 0.75);
});

test('a clear take is understood whole and section marks are not words', () => {
  const h = wordsHeard('[Verse 1]\nAbro la puerta\n\n[Chorus]\nVuelvo a casa', said('abro la puerta vuelvo a casa'));
  assert.equal(h.share, 1);
  assert.equal(h.words, 6);
  assert.deepEqual(h.lines.map((l) => [l.text, l.start]), [['Abro la puerta', 0], ['Vuelvo a casa', 3]]);
  assert.equal(worstStretch(h, 60), null);
});

test('the line that got lost is named, with the seconds to sing it again', () => {
  const h = wordsHeard('uno dos tres\ncuatro cinco seis\nsiete ocho nueve', [...said('uno dos tres', 10), ...said('siete ocho nueve', 30)]);
  assert.ok(Math.abs(h.share - 6 / 9) < 1e-9);
  assert.deepEqual([h.lines[1].share, h.lines[1].start, h.lines[1].end], [0, 12.8, 30]);
  assert.deepEqual(worstStretch(h, 60), { line: 'cuatro cinco seis', from: 11.8, to: 31 });
});

test('a repeated chorus is matched in order and a near word keeps some credit', () => {
  const h = wordsHeard('me voy lejos\nme voy lejos', said('me voy lejos me voy lejas'));
  assert.equal(h.lines[0].share, 1);
  assert.ok(h.lines[1].share > 0.8 && h.lines[1].share < 1);
  assert.ok(Math.abs(h.share - 5 / 6) < 1e-9);
});

test('the words count in the mark of a take, and a take without that measure stays as it was', () => {
  const m = { score: 90, parts: { tempo: 1 } };
  assert.equal(withWords(m, null), m);
  assert.equal(withWords(m, { share: 1, lines: [] }).score, 94);
  assert.equal(withWords(m, { share: 0.2, lines: [] }).score, 66);
  assert.equal(wordsHeard('[Instrumental]\n[Intro]', []), null);
});

test('a take is compared with its own key, whatever song is open', () => {
  assert.deepEqual([readKey('A minor'), readKey('F# major'), readKey('?')], [{ key: 9, minor: true }, { key: 6, minor: false }, null]);
});
