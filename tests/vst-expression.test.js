import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { packBody } from '../js/vst/client.js';
import { blend, colour, layersOf, pitchCurve, usable } from '../js/vst/expression.js';
import { instrumentWork, RATE } from '../js/vst/model.js';
import { jobLines, vstEngine } from '../scripts/vst-engine.mjs';

const S = RATE;
const at = (curve, t) => { const i = curve.findLastIndex((p) => p[0] <= t); const [a, b] = [curve[Math.max(0, i)], curve[i + 1]]; return !b || i < 0 ? a[1] : a[1] + ((b[1] - a[1]) * (t - a[0])) / (b[0] - a[0]); };

test('plain notes stay in one layer and cost what they did', () => {
  const plain = [[0, S, 60, 0.8], [0, S, 64, 0.8]];
  assert.deepEqual(layersOf(plain, S), [{ notes: plain }]);
  const track = { synth: { vst: { id: 'A'.repeat(32), state: null } } };
  const work = instrumentWork({ bpm: 120 }, track, { steps: 16, notes: plain });
  assert.ok(!work.layers && !('cents' in work.job));
  const mixed = instrumentWork({ bpm: 120 }, track, { steps: 16, notes: [...plain, [0, S, 67, 0.8, { bend: -200 }]] });
  assert.equal(mixed.layers[0].key, work.key, 'the layer of plain notes is the audio they already had');
  assert.notEqual(mixed.key, work.key);
  assert.equal(usable({ art: 'x' }), null);
});

test('notes that slide never overlap inside a layer; a chord placed on one side stays together', () => {
  const slide = { bend: -200 };
  const layers = layersOf([[0, S, 60, 1, slide], [100, S, 64, 1, slide], [3 * S, 4 * S, 60, 1, slide]], S);
  assert.deepEqual(layers.map((l) => l.notes.length), [2, 1]);
  assert.ok(layers.every((l) => l.cents));
  const chord = layersOf([[0, S, 60, 1, { pan: -1 }], [0, S, 64, 1, { pan: -1 }], [0, S, 67, 1, { pan: 1 }]], S);
  assert.deepEqual(chord.map((l) => [l.notes.length, l.marks, l.cents]), [[2, [[0, -1, 0]], undefined], [1, [[0, 1, 0]], undefined]]);
  const many = layersOf(Array.from({ length: 200 }, (_, i) => [i * 4800, i * 4800 + 4000, 60, 1, { vib: 20 + i / 10 }]), S);
  assert.ok(many.length <= 7, `${many.length} layers for a fast line`);
});

test('the wheel follows the same shapes as our own engines', () => {
  const curve = pitchCurve([[S, 2 * S, 60, 1, { bend: -200, fall: 500 }], [4 * S, 5 * S, 60, 1, { vib: 50 }]], S);
  assert.ok(curve.every((p, i) => !i || p[0] > curve[i - 1][0]), 'the points go forward');
  assert.equal(at(curve, S), -200);
  assert.ok(Math.abs(at(curve, S + 0.07 * S) + 100) < 1);
  assert.equal(at(curve, S + 0.2 * S), 0);
  assert.equal(Math.round(at(curve, 1.89 * S)), 250);
  assert.equal(at(curve, 3 * S), 500, 'its tail keeps the last pitch');
  assert.equal(at(curve, 4 * S), 0);
  const wave = Array.from({ length: 4000 }, (_, i) => at(curve, 4.6 * S + i * 4));
  assert.ok(Math.max(...wave) > 48 && Math.min(...wave) < -48);
  assert.equal(at(curve, 8 * S), 0);
});

test('place and brightness act on the audio of a layer', () => {
  const tone = (hz) => Float32Array.from({ length: 9600 }, (_, i) => Math.sin((2 * Math.PI * hz * i) / S));
  const peak = (d) => d.slice(4800).reduce((m, v) => Math.max(m, Math.abs(v)), 0);
  const left = [tone(500), tone(500)];
  colour(left, [[0, -1, 0]], S);
  assert.ok(peak(left[0]) > 1.9 && peak(left[1]) < 1e-6);
  const dark = [tone(8000), tone(8000)];
  colour(dark, [[0, 0, -1]], S);
  assert.ok(peak(dark[0]) < 0.02);
  const bright = [tone(8000), tone(8000)];
  colour(bright, [[0, 0, 1]], S);
  assert.ok(peak(bright[0]) > 4.5 && peak(bright[0]) < 5.1, '14 dB');
  const source = { channels: [tone(500), tone(500)], marks: [[0, 1, 0]] };
  const mix = blend([source, { channels: [new Float32Array(4).fill(1), new Float32Array(4)] }], S);
  assert.equal(mix.channels[0].length, 9600);
  assert.equal(source.channels[0][100], tone(500)[100], 'the kept layer is not touched');
});

test('the range of the wheel is measured once per sound and goes with the job', async (t) => {
  const dir = await mkdtemp(join(tmpdir(), 'nova-vst-'));
  await mkdir(join(dir, 'VST3'));
  const file = join(dir, 'VST3', 'synth.vst3');
  await writeFile(file, 'synth');
  const engine = vstEngine(dir, { helper: [process.execPath, fileURLToPath(new URL('./helpers/fake-vst.mjs', import.meta.url))], folders: [join(dir, 'VST3')], dataDir: join(dir, 'data'), platform: 'win32' });
  const server = createServer((req, res) => engine.post(req, res, new URL(req.url, 'http://x')));
  await new Promise((done) => server.listen(0, '127.0.0.1', done));
  t.after(async () => { await engine.close(); server.close(); await rm(dir, { recursive: true, force: true, maxRetries: 5 }); });
  const job = { plugin: 'A'.repeat(32), frames: 4800, tail: 1, notes: [[0, 2400, 69, 1]] };
  const ask = async (json, state) => { const r = await fetch(`http://127.0.0.1:${server.address().port}/__vst/render`, { method: 'POST', body: packBody(json, state) }); await r.arrayBuffer(); return JSON.parse(r.headers.get('x-nova-vst')); };
  assert.equal((await ask(job)).range, undefined);
  const cents = [[0, -200], [4800, 0]];
  const said = await Promise.all([ask({ ...job, cents }), ask({ ...job, cents })]);
  assert.deepEqual(said.map((x) => x.range), [{ up: 300, down: 200 }, { up: 300, down: 200 }]);
  await ask({ ...job, cents });
  const log = async () => (await readFile(`${file}.log`, 'utf8')).trim().split('\n');
  assert.equal((await log()).filter((x) => x === 'bend').length, 1);
  assert.equal((await log()).filter((x) => x === 'range 300 200 points 2').length, 3);
  await ask({ ...job, cents }, new TextEncoder().encode('0.5'));
  assert.equal((await log()).filter((x) => x === 'bend').length, 2, 'another sound has its own range');
  for (const bad of [[[5, 1], [5, 2]], [[0, 9000]], ['x'], [[0, '1\nquit']]]) assert.throws(() => jobLines({ ...job, cents: bad }));
});
