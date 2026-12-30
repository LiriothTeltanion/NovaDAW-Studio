import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Writable } from 'node:stream';
import test from 'node:test';
import { createEmptyProject } from '../js/project.js';
import { makeZip } from '../js/zip.js';
import { songShelf } from '../scripts/song-shelf.mjs';

function answer() {
  const chunks = [];
  const res = new Writable({ write(chunk, _, done) { chunks.push(chunk); done(); } });
  res.writeHead = (status) => { res.status = status; return res; };
  res.body = () => Buffer.concat(chunks);
  return res;
}
async function ask(shelf, path) {
  const res = answer();
  const ended = new Promise((resolve) => res.on('finish', resolve));
  await shelf.get({}, res, new URL(path, 'http://127.0.0.1'));
  await ended;
  return res;
}

test('the shelf lists the songs of the folder and serves only them', async (t) => {
  const root = await mkdtemp(join(tmpdir(), 'nova-shelf-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const shelf = songShelf(root);
  assert.deepEqual(JSON.parse((await ask(shelf, '/__songs/')).body()), [], 'no folder yet: an empty list, not an error');

  const dir = join(root, 'data', 'canciones');
  await mkdir(dir, { recursive: true });
  const song = { ...createEmptyProject(), id: 'song-a', name: 'Aquí', bpm: 96 };
  const mic = song.tracks.find((x) => x.kind === 'mic').id;
  song.clips.push({ id: 'c1', track: mic, start: 0, length: 16, takes: ['take-1'], active: 'take-1' });
  const pack = Buffer.from(await makeZip([{ name: 'proyecto.json', data: JSON.stringify(song) }, { name: 'audio/take-1.wav', data: new Uint8Array(64) }]).arrayBuffer());
  await writeFile(join(dir, '10 Aquí.novadaw'), pack);
  await writeFile(join(dir, '2 Quiet.novadaw'), Buffer.from(await makeZip([{ name: 'proyecto.json', data: JSON.stringify({ ...createEmptyProject(), id: 'song-b', name: 'Quiet' }) }]).arrayBuffer()));
  await writeFile(join(dir, 'broken.novadaw'), 'not a package');
  await writeFile(join(root, 'data', 'secret.txt'), 'private');

  const rows = JSON.parse((await ask(shelf, '/__songs/')).body());
  assert.deepEqual(rows.map((r) => [r.name, r.voice]), [['Quiet', false], ['Aquí', true]], 'in natural order, without the damaged one');
  assert.equal(rows[1].bpm, 96);

  const file = await ask(shelf, `/__songs/${encodeURIComponent('10 Aquí.novadaw')}`);
  assert.equal(file.status, 200);
  assert.deepEqual(file.body(), pack);
  for (const bad of ['..%2Fsecret.txt', '..%2F..%2Fpackage.json', '..%5Csecret.txt', 'missing.novadaw', 'secret.txt']) assert.equal((await ask(shelf, `/__songs/${bad}`)).status, 404, bad);
});

test('opening from the shelf keeps the changes made in the browser', async () => {
  const start = await readFile(new URL('../js/ui/start.js', import.meta.url), 'utf8');
  assert.match(start, /project \?\?= read\.project/);
});
