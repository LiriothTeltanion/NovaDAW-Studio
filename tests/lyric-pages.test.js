import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { songOrder } from '../js/engine/song-plan.js';
import { pageFor, pageOf } from '../js/lyrics.js';
import { createEmptyProject, normalizeProject } from '../js/project.js';

const page = (label, text = label) => ({ label, text });
const read = (pages, labels) => labels.map((_, i) => pageFor(pages, labels, i)?.text ?? null);

test('the second verse reads the second page with that name', () => {
  assert.deepEqual(read([page('Verso', 'a'), page('Coro', 'c'), page('Verso', 'b')], ['Intro', 'Verso', 'Coro', 'Verso', 'Coro']), [null, 'a', 'c', 'b', 'c']);
});

test('a page with the exact name goes before one of the same kind', () => {
  assert.deepEqual(read([page('Verso 2', 'b'), page('Verso', 'a')], ['Verso', 'Verso 2', 'Verso']), ['a', 'b', 'a']);
  assert.deepEqual(read([page('Estribillo', 'c')], ['Coro', 'Coro 2']), ['c', 'c']);
  assert.deepEqual(read([page('Verso', 'a'), page('Verso 2', 'b')], ['Verso', 'Coro', 'Verso']), ['a', null, 'b']);
});

test('with two choruses written and three sung, the last one is the final one', () => {
  assert.deepEqual(read([page('Coro', 'c'), page('Coro', 'final')], ['Coro', 'Coro', 'Coro']), ['c', 'c', 'final']);
  assert.deepEqual(read([page('Verso', 'a'), page('Verso', 'b')], ['Verso', 'Verso', 'Verso']), ['a', 'b', 'b']);
});

test('the engine sings each verse once, also when only the second one is asked for', () => {
  const p = createEmptyProject();
  p.sections = ['Verso', 'Coro', 'Verso'].map((label, i) => ({ id: `s${i}`, label, start: i * 128, length: 128 }));
  p.lyricBook = [['Verso', 'first words\nof the song'], ['Coro', 'the hook\nof the song'], ['Verso', 'second words\nof the song']].map(([label, text], i) => ({ id: `l${i}`, label, lang: 'en', text, note: '' }));
  const sections = p.sections.map((s, i) => ({ label: s.label, bars: 8, i }));
  const all = songOrder(p, { caption: 'pop', sing: true, sections }).lyrics;
  assert.equal(all.match(/first words/g).length, 1);
  assert.match(all, /\[Verse 2\]\nsecond words/);
  assert.match(songOrder(p, { caption: 'pop', sing: true, sections: [sections[2]] }).lyrics, /second words/);
});

test('in the songs of the studio no two verses read the same words', async () => {
  for (const { id } of JSON.parse(await readFile(new URL('../songs/index.json', import.meta.url), 'utf8'))) {
    const p = normalizeProject(JSON.parse(await readFile(new URL(`../songs/${id}/proyecto.json`, import.meta.url), 'utf8')));
    const verses = p.sections.filter((s) => s.label === 'Verso').map((s) => pageOf(p, s)?.text);
    assert.equal(new Set(verses).size, verses.length, id);
  }
});
