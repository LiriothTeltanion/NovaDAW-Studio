import assert from 'node:assert/strict';
import { readdir, readFile, stat } from 'node:fs/promises';
import test from 'node:test';
import { normalizeProject, referencedTakes } from '../js/project.js';
import { sectionsOf } from '../scripts/build-songs.mjs';

globalThis.document ??= { baseURI: 'http://127.0.0.1/' };
const { lastWins, readList } = await import('../js/novasongs.js');
const HOME = new URL('../songs/', import.meta.url);
const raw = JSON.parse(await readFile(new URL('index.json', HOME), 'utf8'));

test('every song of the studio is whole: its list, its project and its sound', async () => {
  const list = readList(raw);
  assert.equal(list.length, raw.length);
  assert.ok(list.length >= 5);
  assert.equal(new Set(list.map((s) => s.id)).size, list.length);
  for (const s of list) {
    const p = normalizeProject(JSON.parse(await readFile(new URL(`${s.id}/proyecto.json`, HOME), 'utf8')));
    assert.equal(p.id, s.id);
    assert.equal(p.name, s.name);
    assert.deepEqual([...referencedTakes(p)].sort(), s.stems.map((x) => x.take).sort(), `${s.id}: the clips use the tracks of the list`);
    assert.ok(p.lyricBook.length > 1 && p.sections.length > 3 && p.cover, `${s.id}: lyrics, sections and cover`);
    assert.ok(p.sections.every((x, i) => !i || x.start === p.sections[i - 1].start + p.sections[i - 1].length), `${s.id}: sections one after another`);
    assert.ok(s.about && s.style && s.words.length && ['es', 'en', 'he'].includes(s.lang) && s.seconds > 90);
    for (const x of s.stems) {
      assert.equal((await stat(new URL(`${s.id}/${x.file}.ogg`, HOME))).size, x.bytes);
      assert.ok(x.bytes < 9e6);
    }
    for (const f of ['muestra.ogg', 'portada.webp']) assert.ok((await stat(new URL(`${s.id}/${f}`, HOME))).size > 10000, `${s.id}/${f}`);
  }
  const folders = (await readdir(HOME, { withFileTypes: true })).filter((x) => x.isDirectory()).map((x) => x.name).sort();
  assert.deepEqual(folders, list.map((s) => s.id).sort(), 'no folder is left out of the list');
});

test('asking for another song while one goes in opens the last one, and only it', async () => {
  const nextTurn = lastWins();
  const opened = [];
  const song = (id, ms) => { const turn = nextTurn(); return turn.finish(async () => { await new Promise((r) => { setTimeout(r, ms); }); opened.push(id); }); };
  const answers = [song('a', 20)];
  await new Promise((r) => { setTimeout(r, 5); });
  answers.push(song('b', 1), song('c', 1));
  assert.deepEqual(await Promise.all(answers), [true, false, true]);
  assert.deepEqual(opened, ['a', 'c']);
  await assert.rejects(nextTurn().finish(async () => { throw new Error('broken'); }), /broken/);
  assert.equal(await song('d', 1), true, 'a song that fails does not block the next one');
});

test('a damaged list does not reach the page', () => {
  assert.deepEqual(readList(null), []);
  assert.deepEqual(readList([{ ...raw[0], id: '../secret' }, { ...raw[0], stems: [] }, { ...raw[0], stems: [{ file: '../../x', bytes: 5, take: 'a' }] }, { ...raw[0], bpm: 'fast' }]), []);
});

test('sections come from the second each line was heard', () => {
  const lyrics = '[Intro]\n\n[Verse 1]\none\ntwo\n\n[Chorus]\nthree\n\n[Instrumental]\n\n[Outro]\n';
  const lines = [{ start: 8, end: 11 }, { start: 12, end: 15 }, { start: 16.1, end: 22 }];
  const s = sectionsOf(lyrics, lines, { bpm: 120, first: 0, seconds: 40 });
  assert.deepEqual(s.map((x) => [x.label, x.start / 16]), [['Intro', 0], ['Verso', 4], ['Coro', 8], ['Instrumental', 11]]);
  assert.equal(s.at(-1).start + s.at(-1).length, 20 * 16);
});
