// The local image model of the cover studio: it waits for the card, never removes a foreign lock and asks for no words, people or artists.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { mkdtemp, readFile, rm, unlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Readable } from 'node:stream';
import { imagePrompt, pictureOf, PLACES_OF_THEMES, PLACES_OF_WORDS, THINGS_OF_SYMBOLS } from '../js/cover/prompt.js';
import { WHERE_IDS } from '../js/cover/names.js';
import { SYMBOLS } from '../js/cover/symbols.js';
import { THEME_IDS } from '../js/cover/themes.js';
import { songTraits } from '../js/cover/traits.js';
import { createDemo } from '../js/demo.js';
import { coverEngine } from '../scripts/cover-engine.mjs';

const traits = songTraits(createDemo());
const call = async (engine, method, path, body) => {
  const out = {};
  const res = { writeHead(code) { out.code = code; return this; }, end(x) { out.body = x; return this; } };
  await engine[method](Object.assign(Readable.from(body ? [Buffer.from(JSON.stringify(body))] : []), {}), res, new URL(`http://x/__cover/${path}`));
  return { code: out.code, data: typeof out.body === 'string' ? JSON.parse(out.body) : out.body };
};

test('every theme has a scene, and no order asks for words, people or a known name', () => {
  for (const id of THEME_IDS) {
    assert.ok(PLACES_OF_THEMES[id], id);
    const p = imagePrompt({ ...traits, themes: [[id, 4]] }, ['#0c0620', '#ff3d8b', '#ffd9a0']);
    assert.match(p, /deserted place with bare, unmarked surfaces/);
    assert.doesNotMatch(p, /\bby [A-Z]/);
    // The model reads «no text» as «text»: neither side of the order may name it.
    assert.doesNotMatch(p, /in the style of|cover|\btext\b|\bletters?\b|logo|watermark|\b(man|woman|person|people|face|singer|crowd)\b/i);
  }
});

test('the order draws what the title and the words name, and carries no word of them', () => {
  assert.deepEqual(Object.keys(SYMBOLS).filter((id) => !THINGS_OF_SYMBOLS[id]), []);
  assert.deepEqual(WHERE_IDS.filter((id) => !PLACES_OF_WORDS[id]), []);
  for (const x of [...Object.values(THINGS_OF_SYMBOLS), ...Object.values(PLACES_OF_WORDS)]) assert.doesNotMatch(x, /\btext\b|letter|logo|\b(man|woman|person|people|face|singer|crowd)\b/i, x);
  const p = imagePrompt(traits, [], pictureOf(traits, 'Barrio de arena'));
  assert.match(p, /old apartment blocks.* among endless sand dunes/i);
  assert.doesNotMatch(p, /barrio|arena/i);
  assert.match(imagePrompt(traits, [], pictureOf({ ...traits, told: { things: [['lobo', 'lobo', 4]], place: ['espesura', 'bosque', 3] } }, 'Canción 4')), /a wolf deep in a forest/i);
  for (const bad of [{ things: 'x', place: {} }, { things: [{}, '__proto__', 'constructor'], place: 'toString' }, 7]) assert.equal(imagePrompt(traits, [], bad), imagePrompt(traits, []));
});

test('without a generator the page is told so', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'nova-cover-'));
  const e = coverEngine(dir);
  assert.equal((await call(e, 'get', 'status')).data.ready, false);
  assert.equal((await call(e, 'post', 'image', { traits })).code, 409);
  await rm(dir, { recursive: true, force: true });
});

test('it waits for the card, draws, and gives the lock back', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'nova-cover-'));
  const lock = join(dir, 'card.lock');
  await writeFile(join(dir, 'python'), ''); await writeFile(join(dir, 'draw.py'), '');
  await writeFile(join(dir, 'nova-engines.json'), JSON.stringify({ gpuLock: lock, cover: { python: 'python', script: 'draw.py', model: 'Prueba' } }));
  await writeFile(lock, 'somebody else');
  let runs = 0;
  const e = coverEngine(dir, { pause: 15, run: async (python, script, file) => { runs++; assert.match(await readFile(lock, 'utf8'), /nova-daw-cover/); const { jobs: [j] } = JSON.parse(await readFile(file, 'utf8')); assert.ok(j.prompt && j.width === 1024); await writeFile(j.output, 'png'); } });
  const { data: { id } } = await call(e, 'post', 'image', { traits, colors: ['#112233', 'nope'], seed: 7 });
  const message = async () => (await call(e, 'get', `job?id=${id}`)).data.job.message ?? '';
  for (let i = 0; i < 200 && !/Espero turno/.test(await message()); i++) await new Promise((done) => setTimeout(done, 25)); // a busy computer takes longer
  assert.match(await message(), /Espero turno/);
  assert.equal(runs, 0);
  assert.equal(await readFile(lock, 'utf8'), 'somebody else');
  await unlink(lock);
  await e.idle();
  assert.equal((await call(e, 'get', `job?id=${id}`)).data.job.state, 'done');
  assert.equal(String((await call(e, 'get', `file?id=${id}`)).data), 'png');
  assert.equal(existsSync(lock), false);
  await rm(dir, { recursive: true, force: true });
});

test('a failure is told in plain words and frees the card; a waiting order can be cancelled', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'nova-cover-'));
  const lock = join(dir, 'card.lock');
  await writeFile(join(dir, 'python'), ''); await writeFile(join(dir, 'draw.py'), '');
  await writeFile(join(dir, 'nova-engines.json'), JSON.stringify({ gpuLock: lock, cover: { python: 'python', script: 'draw.py' } }));
  const e = coverEngine(dir, { pause: 10, run: async () => { throw Object.assign(new Error('x'), { log: 'CUDA out of memory' }); } });
  await call(e, 'post', 'image', { traits }); await e.idle();
  assert.match((await call(e, 'get', 'job')).data.job.error, /sin memoria/);
  assert.equal(existsSync(lock), false);
  await writeFile(lock, 'other');
  await call(e, 'post', 'image', { traits });
  await call(e, 'post', 'cancel'); await e.idle();
  assert.equal((await call(e, 'get', 'job')).data.job.state, 'failed');
  assert.equal(await readFile(lock, 'utf8'), 'other');
  await rm(dir, { recursive: true, force: true });
});
