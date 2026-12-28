import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { mkdir, mkdtemp, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { setFlagsFromString } from 'node:v8';
import { runInNewContext } from 'node:vm';
import { createBlankProject } from '../js/genres.js';
import { normalizeProject } from '../js/project.js';
import { interleave, packBody, readWav } from '../js/vst/client.js';
import { frameReader } from '../js/vst/frames.js';
import { fingerprint, instrumentWork, normalizeEffects, normalizeRef, RATE, trackSignature, turnsOf } from '../js/vst/model.js';
import { audioKeys, pluginState, pluginTurns, preparePlugins, setBackend } from '../js/vst/playback.js';
import { wheelAt } from '../js/vst/live.js';
import { backupText, packPlugins, restoreSounds, unpackPlugins } from '../js/vst/songparts.js';
import { filterParams, statusOf, unassigned, valueWords } from '../js/vst/words.js';
import { asksForSetup, jobLines, liveLine, splitBody, vstEngine } from '../scripts/vst-engine.mjs';
import { verdict } from '../scripts/vst-scan.mjs';

const SYNTH = 'A'.repeat(32);
const EFFECT = 'B'.repeat(32);
const EMPTY = 'C'.repeat(32);

function song() {
  const p = createBlankProject();
  const t = p.tracks.find((x) => x.type === 'synth');
  Object.assign(t.synth, { engine: 'vst', vst: { id: SYNTH, name: 'Fake synth', vendor: 'Test', state: null } });
  const [id] = Object.keys(p.patterns);
  const pattern = p.patterns[id];
  pattern.bars = 1;
  pattern.notes[t.id] = [{ step: 0, pitch: 69, length: 4, velocity: 0.8 }, { step: 14, pitch: 60, length: 8, velocity: 0.5 }];
  p.clips = [{ id: 'c1', track: t.id, pattern: id, start: 0, length: 32, offset: 0 }, { id: 'c2', track: t.id, pattern: id, start: 32, length: 8, offset: 0 }];
  p.swing = 0;
  return { p: normalizeProject(p), id: t.id, pattern: id };
}

// ---------- the song ----------

test('a song keeps which plugin it uses and the fingerprint of its sound, and nothing else', () => {
  const state = fingerprint('one');
  assert.match(state, /^[0-9a-f]{28}$/);
  assert.notEqual(state, fingerprint('two'));
  assert.equal(fingerprint('abc'), fingerprint(new TextEncoder().encode('abc')));
  assert.deepEqual(normalizeRef({ id: SYNTH, name: ' Uno ', path: 'C:/x.vst3', state }), { id: SYNTH, name: 'Uno', vendor: '', state });
  assert.equal(normalizeRef({ id: '../../x', name: 'Uno' }), null);
  assert.equal(normalizeRef({ id: SYNTH, state: 'zz' }).state, null);
  const list = normalizeEffects([{ uid: 'a', id: EFFECT, name: 'E' }, { uid: 'a', id: EFFECT }, { uid: 'b', id: 'no' }, { uid: 'c', id: EFFECT, on: false }]);
  assert.deepEqual(list.map((x) => [x.uid, x.on]), [['a', true], ['c', false]]);
  assert.equal(normalizeEffects([]), null);
  const { p, id } = song();
  const again = normalizeProject(JSON.parse(JSON.stringify(p)));
  assert.equal(again.tracks.find((t) => t.id === id).synth.vst.id, SYNTH);
  assert.ok(!('vstfx' in again.tracks[0]));
});

test('repeated bars share one computation, and a cut clip gets its own', () => {
  const { p, id } = song();
  const t = p.tracks.find((x) => x.id === id);
  const turns = turnsOf(p, t, 'song');
  assert.deepEqual(turns.map((x) => [x.start, x.steps]), [[0, 16], [16, 16], [32, 8]]);
  const keys = turns.map((x) => instrumentWork(p, t, x).key);
  assert.equal(new Set(keys).size, 3, 'the note over the bar line is cut by the end of the clip');
  const step = (60 / p.bpm / 4) * RATE;
  assert.equal(turns[0].notes[1][0], Math.round(14 * step));
  assert.ok(turns[0].notes[1][1] > 16 * step, 'it rings into the next bar');
  assert.ok(turns[1].notes[1][1] <= 16 * step, 'and stops where the clip stops');
  assert.equal(turnsOf(p, t, 'pattern').length, 1);
  const before = keys[0];
  t.synth.vst.state = fingerprint('new sound');
  assert.notEqual(instrumentWork(p, t, turns[0]).key, before);
});

test('swing and frozen bars reach the plugin', () => {
  const { p, id, pattern } = song();
  const t = p.tracks.find((x) => x.id === id);
  p.patterns[pattern].notes[id] = [{ step: 1, pitch: 69, length: 1, velocity: 1 }];
  p.swing = 0.5;
  const [first] = turnsOf(p, t, 'song');
  assert.equal(first.notes[0][0], Math.round(1.5 * (60 / p.bpm / 4) * RATE));
  t.frozen = { to: p.tracks.find((x) => x.id !== id).id, start: 0, end: 16 };
  assert.deepEqual(turnsOf(p, t, 'song').map((x) => x.start), [16, 32]);
});

test('the audio of an effect only depends on its own track', () => {
  const { p, id, pattern } = song();
  const t = p.tracks.find((x) => x.id === id);
  t.vstfx = [{ uid: 'a', id: EFFECT, name: 'E', vendor: '', state: null, on: true }];
  const sign = () => fingerprint(trackSignature(p, t, 'song'));
  const first = sign();
  t.mixer.volume = 0.1;
  p.tracks.find((x) => x.id !== id).mixer.mute = true;
  assert.equal(sign(), first);
  p.patterns[pattern].notes[id][0].pitch += 1;
  assert.notEqual(sign(), first);
});

// ---------- between the page and the server ----------

test('bodies, audio files and live frames survive the trip', async () => {
  const state = new Uint8Array([1, 2, 3]);
  const input = new Float32Array([0.5, -0.5]);
  const body = Buffer.from(await packBody({ plugin: SYNTH }, state, input).arrayBuffer());
  const back = splitBody(body);
  assert.equal(back.json.plugin, SYNTH);
  assert.deepEqual([...back.state], [1, 2, 3]);
  assert.equal(back.input.length, 8);
  assert.throws(() => splitBody(body.subarray(0, 6)), /incompleta/);
  assert.deepEqual([...interleave([new Float32Array([1, 2]), new Float32Array([3, 4])])], [1, 3, 2, 4]);
  assert.throws(() => readWav(new ArrayBuffer(20)), /incompleto/);

  const got = [];
  const read = frameReader((type, data) => got.push([type, [...data]]));
  const bytes = new Uint8Array(8 + 3 + 8 + 1);
  const view = new DataView(bytes.buffer);
  view.setUint32(0, 1, true); view.setUint32(4, 3, true); bytes.set([7, 8, 9], 8);
  view.setUint32(11, 2, true); view.setUint32(15, 1, true); bytes[19] = 5;
  for (const b of bytes) read(new Uint8Array([b]));
  assert.deepEqual(got, [[1, [7, 8, 9]], [2, [5]]]);
});

test('only numbers and known words reach the helper', () => {
  const lines = jobLines({ frames: 100, tempo: 120, tail: 1, notes: [[0, 50, 60, 0.5]] });
  assert.ok(lines.includes('note 0 50 60 0.50000 0.000'));
  for (const bad of [{ frames: 0 }, { frames: '10\noutput x' }, { frames: 10, notes: [[0, 5, 200, 1]] }, { frames: 10, tempo: NaN }, { frames: 10, notes: ['x'] }]) assert.throws(() => jobLines(bad));
  assert.equal(liveLine(['on', 60, 0.5]), 'on 60 0.5000');
  assert.equal(liveLine(['save', 3]), 'save 3');
  for (const bad of [['on', '60', 1], ['save', 'x\nquit'], ['module', 'x'], ['show', 1], null]) assert.equal(liveLine(bad), null);
  assert.equal(verdict('instrument', { type: 'probe', peak: 0 }), 'empty');
  assert.ok(asksForSetup(['Product Activation']));
  assert.ok(!asksForSetup(['', 'Preset browser']));
});

test('a song file carries the sounds and the audio of its plugins', async () => {
  const { p, id } = song();
  const t = p.tracks.find((x) => x.id === id);
  const sound = new TextEncoder().encode('0.5');
  t.synth.vst.state = fingerprint(sound);
  const audio = { channels: [new Float32Array([0.1, 0.2]), new Float32Array([0.3, 0.4])], sampleRate: RATE };
  const files = await packPlugins(p, { getState: async (h) => (h === t.synth.vst.state ? sound : null), getAudio: async () => audio });
  assert.equal(files.length, 4);
  const states = new Map();
  const audios = new Map();
  await unpackPlugins([...files.map((f) => [f.name, new Uint8Array(f.data)]), ['vst/0000000000000000000000000000.state', sound], ['vst/../x.state', sound]], { putState: async (k, v) => states.set(k, v), putAudio: async (k, v, o) => audios.set(k, [v, o]) });
  assert.deepEqual([...states.keys()], [t.synth.vst.state], 'a sound that does not match its name is left out');
  assert.equal(audios.size, 3);
  const [first, options] = audios.values().next().value;
  assert.ok(options.kept);
  assert.deepEqual([...first.channels[1]], [...audio.channels[1]]);
});

test('a song opened without its plugins plays the finished audio of its file, whatever the order of its data', async (t) => {
  globalThis.AudioBuffer ??= class { constructor(o) { Object.assign(this, o); } copyToChannel() {} };
  const { p, id } = song();
  p.tracks.find((x) => x.id === id).vstfx = [{ uid: 'a', id: EFFECT, name: 'E', vendor: '', state: null, on: true }];
  // The same song, with its clips written in another order and without the blanks.
  const loose = structuredClone(p);
  loose.clips = loose.clips.map(({ mute, ...c }) => Object.fromEntries(Object.entries(c).reverse()));
  const [key] = audioKeys(loose);
  assert.deepEqual(audioKeys(normalizeProject(structuredClone(loose))), [key]);

  const audio = { channels: [new Float32Array(8), new Float32Array(8)], sampleRate: RATE };
  let asked = 0;
  setBackend({ getAudio: async (k) => (k === key ? audio : null), putAudio: async () => {}, render: async () => { asked++; throw new Error('missing'); } });
  t.after(() => setBackend({ getAudio: async () => null }));
  await preparePlugins(p, { strict: true });
  assert.equal(asked, 0, 'neither the instrument nor the effect is needed');
  assert.equal(pluginState(id), null);
  assert.equal(pluginTurns(p, p.tracks.find((x) => x.id === id), 'song')[0].buffer.length, 8);
});

// ---------- the server, with a stand-in for the helper ----------

async function studio(t) {
  const dir = await mkdtemp(join(tmpdir(), 'nova-vst-'));
  const folder = join(dir, 'VST3');
  await mkdir(folder);
  for (const name of ['synth', 'effect', 'empty', 'broken']) await writeFile(join(folder, `${name}.vst3`), name);
  const engine = vstEngine(dir, { helper: [process.execPath, fileURLToPath(new URL('./helpers/fake-vst.mjs', import.meta.url))], folders: [folder], dataDir: join(dir, 'data'), platform: 'win32' });
  const server = createServer((req, res) => { const url = new URL(req.url, 'http://x'); engine[req.method === 'POST' ? 'post' : 'get'](req, res, url); });
  await new Promise((done) => server.listen(0, '127.0.0.1', done));
  const at = `http://127.0.0.1:${server.address().port}/__vst/`;
  t.after(async () => { await engine.close(); server.closeAllConnections(); server.close(); await rm(dir, { recursive: true, force: true, maxRetries: 5 }); });
  const post = (path, body = '') => fetch(at + path, { method: 'POST', body });
  let list;
  do { list = await (await fetch(`${at}plugins`)).json(); await new Promise((r) => setTimeout(r, 40)); } while (list.scanning);
  return { at, dir, list, post };
}

test('the list says what works, what does not and never where it is', async (t) => {
  const { list } = await studio(t);
  assert.deepEqual(list.plugins.map((x) => [x.id, x.kind, x.status]).sort(), [[SYNTH, 'instrument', 'ready'], [EFFECT, 'effect', 'ready'], [EMPTY, 'instrument', 'empty']]);
  assert.deepEqual(list.broken.map((x) => [x.name, x.status]), [['broken', 'crash']]);
  assert.ok(!JSON.stringify(list).includes('.vst3'));
});

test('an instrument and an effect are rendered, and their files are cleaned', async (t) => {
  const { post, dir } = await studio(t);
  const ask = async (json, state, input) => { const r = await post('render', packBody(json, state, input)); return r.ok ? readWav(await r.arrayBuffer()) : [r.status, (await r.json()).error]; };
  const job = { plugin: SYNTH, frames: 4800, tempo: 120, rate: RATE, tail: 1, notes: [[0, 2400, 69, 1]] };
  const loud = await ask(job);
  assert.equal(loud.sampleRate, RATE);
  assert.equal(loud.channels[0].length, 9600);
  const quiet = await ask(job, new TextEncoder().encode('0.25'));
  const peak = (a) => a.channels[0].reduce((m, v) => Math.max(m, Math.abs(v)), 0);
  assert.ok(Math.abs(peak(quiet) / peak(loud) - 0.25) < 1e-3);
  const wet = await ask({ plugin: EFFECT, frames: 2, tempo: 120 }, null, new Float32Array([1, 1, 0.5, 0.5]));
  assert.deepEqual([...wet.channels[0].slice(0, 2)], [0.5, 0.25]);
  assert.deepEqual(await ask({ ...job, plugin: 'D'.repeat(32) }), [404, 'Falta este plugin en este PC.']);
  assert.equal((await ask({ ...job, plugin: 'C:/x.vst3' }))[0], 400);
  assert.equal((await ask({ ...job, frames: 1e12 }))[0], 400);
  await new Promise((r) => setTimeout(r, 100));
  assert.deepEqual(await readdir(join(dir, 'data', 'tmp')), []);
});

test('a page that leaves halfway through the audio does not take the server down', async (t) => {
  const { at, post } = await studio(t);
  const stop = new AbortController();
  const answer = await fetch(`${at}render`, { method: 'POST', body: packBody({ plugin: SYNTH, rate: 48000, frames: 48000 * 120, notes: [] }), signal: stop.signal });
  await answer.body.getReader().read();
  stop.abort();
  setFlagsFromString('--expose_gc');
  for (let i = 0; i < 10; i++) { await new Promise((r) => setTimeout(r, 50)); runInNewContext('gc')(); }
  assert.equal((await post('render', packBody({ plugin: SYNTH, rate: 48000, frames: 4800, notes: [] }))).status, 200);
});

test('pictures are taken once, try the second way and notice a licence window', async (t) => {
  const { post, at } = await studio(t);
  const shoot = async (plugin) => (await post('picture', JSON.stringify({ plugin }))).json();
  const first = await shoot(EMPTY); // black on the hidden desktop: the second way works
  assert.match(first.picture, /^C{32}-1\.0\.png$/);
  assert.equal((await fetch(`${at}picture?name=${first.picture}`)).headers.get('content-type'), 'image/png');
  assert.equal((await fetch(`${at}picture?name=..%2Fplugins.json`)).status, 404);
  assert.equal((await shoot(EFFECT)).setup, true);
  const list = await (await fetch(`${at}plugins`)).json();
  assert.equal(list.plugins.find((x) => x.id === EFFECT).status, 'setup');
  assert.equal(list.plugins.find((x) => x.id === EMPTY).picture, first.picture);
});

test('more folders are chosen in Windows, never sent by the page', async (t) => {
  const { post, dir } = await studio(t);
  const extra = join(dir, 'Extra');
  await mkdir(extra);
  assert.equal((await (await post('folder')).json()).added, null, 'closing the window changes nothing');
  process.env.FAKE_FOLDER = extra;
  t.after(() => { delete process.env.FAKE_FOLDER; });
  const answer = await (await post('folder', JSON.stringify({ path: 'C:/other' }))).json();
  assert.equal(answer.added, 'Extra');
  assert.deepEqual(answer.folders, [extra]);
  assert.deepEqual((await (await post('folder/remove', JSON.stringify({ index: 0 }))).json()).folders, []);
});

/** Open a session and read what it sends. */
async function open({ post, at }, body) {
  const { session } = await (await post('live', body)).json();
  const got = { audio: [], news: [], state: null };
  const stream = await fetch(`${at}stream?session=${session}`);
  const read = frameReader((type, data) => { if (type === 1) got.audio.push(...new Float32Array(new Uint8Array(data).buffer)); if (type === 2) got.news.push(JSON.parse(new TextDecoder().decode(data))); if (type === 3) got.state = new TextDecoder().decode(data); });
  const reading = (async () => { try { for await (const chunk of stream.body) read(chunk); } catch { /* closed */ } })();
  const until = async (ok) => { for (let i = 0; i < 2000 && !ok(); i++) await new Promise((r) => setTimeout(r, 20)); assert.ok(ok()); };
  const send = (...orders) => post(`send?session=${session}`, JSON.stringify(orders));
  return { session, got, reading, until, send, said: (type) => got.news.find((n) => n.type === type) };
}

test('a plugin that stays open sends its sound and its state, and closes with the page', async (t) => {
  const s = await studio(t);
  const { post } = s;
  const { session, got, reading, until } = await open(s, packBody({ plugin: SYNTH, rate: 48000, window: true }));
  await until(() => got.news.some((n) => n.type === 'window'));
  await post(`send?session=${session}`, JSON.stringify([['on', 60, 0.8], ['save', 7]]));
  await until(() => got.audio.length === 512 && got.state === '0.5' && got.news.some((n) => n.type === 'state' && n.tag === '7'));
  assert.equal((await post(`send?session=${session}`, JSON.stringify([['module', 'x']]))).status, 400);
  await post(`send?session=${session}`, JSON.stringify([['quit']]));
  await until(() => got.news.some((n) => n.type === 'ended' && n.clean));
  await reading;
  assert.equal((await post(`send?session=${session}`, '[]')).status, 410);
});

test('the keys go through the effects of the track, and the sound of the page through an effect', async (t) => {
  const s = await studio(t);
  const effects = [{ plugin: EFFECT, state: new TextEncoder().encode('0.7') }];
  const keys = await open(s, packBody({ plugin: SYNTH, rate: 48000 }, new TextEncoder().encode('0.5'), null, effects));
  await keys.until(() => keys.said('bend'));
  assert.equal(keys.said('open').chain, 1);
  assert.deepEqual([keys.said('bend').up, keys.said('bend').down], [300, 200], 'the wheel moves with the range measured in this sound');
  await keys.send(['quit']);

  const through = await open(s, packBody({ plugin: EFFECT, rate: 48000, stream: true }));
  await through.until(() => through.said('open'));
  assert.equal((await s.post(`feed?session=${through.session}`, new Float32Array(512).fill(0.8))).status, 204);
  await through.until(() => through.got.audio.length === 512);
  assert.ok(through.got.audio.every((v) => Math.abs(v - 0.4) < 1e-6));
  assert.equal((await s.post(`feed?session=${through.session}`, new Uint8Array(5))).status, 400);
  assert.equal((await s.post(`feed?session=${keys.session}`, new Float32Array(2))).status, 410);
  assert.equal((await s.post('live', packBody({ plugin: SYNTH }, null, null, Array(5).fill({ plugin: EFFECT })))).status, 400);
});

test('every control can be read and moved with the words of the plugin', async (t) => {
  const s = await studio(t);
  const x = await open(s, packBody({ plugin: EFFECT, rate: 48000 }));
  await x.until(() => x.said('open'));
  await x.send(['params'], ['names', 9]);
  await x.until(() => x.said('params') && x.said('names'));
  assert.deepEqual(x.said('params').list[0], [7, 'Cutoff', 'Hz', 'Filter', 0, 0.5, 0.5, '500']);
  await x.send(['set', 9, 0.5]);
  await x.until(() => x.said('values'));
  assert.deepEqual(x.said('values').list, [[9, 0.5, 'Band']]);
  assert.equal((await x.send(['set', 9, 2])).status, 400);
  const params = [{ title: 'Cutoff', group: 'Filtro' }, { title: 'Reverb Size', group: 'Efectos' }];
  assert.deepEqual(filterParams(params, { text: 'filtró cut' }), [params[0]]);
  assert.deepEqual(filterParams(params, { group: 'Efectos' }), [params[1]]);
  assert.deepEqual([{ text: 'unused' }, { text: '0.50' }].map(unassigned), [true, false]);
  assert.equal(valueWords({ text: '6,00ms', units: 'ms' }), '6,00ms');
  assert.equal(valueWords({ text: '-3.5', units: 'dB' }), '-3.5 dB');
});

test('a window that closes by itself is remembered, and its controls are offered', async (t) => {
  const s = await studio(t);
  const x = await open(s, packBody({ plugin: EMPTY, rate: 48000, window: true }));
  await x.until(() => x.said('ended'));
  assert.equal(x.said('ended').noWindow, true);
  const list = await (await fetch(`${s.at}plugins`)).json();
  const plugin = list.plugins.find((p) => p.id === EMPTY);
  assert.equal(plugin.noWindow, true);
  assert.equal(statusOf(plugin)[0], 'Solo mandos');
  assert.deepEqual(list.plugins.filter((p) => p.id !== EMPTY).map((p) => statusOf(p)[0]).sort(), ['Procesa', 'Suena']);
  assert.equal(statusOf({ ...plugin, noWindow: false })[0], 'Elige un sonido en su ventana');
});

test('the wheel of the keyboard uses the range of the plugin', () => {
  assert.equal(wheelAt(200, null), 1);
  assert.equal(wheelAt(150, { up: 300, down: 200 }), 0.75);
  assert.equal(wheelAt(-200, { up: 300, down: 200 }), 0);
  assert.equal(wheelAt(100, { up: 0, down: 0 }), 0.75);
});

test('the copy of the server carries the chosen sounds, and says which ones do not fit', async () => {
  const { p, id } = song();
  const bytes = new Uint8Array(1000).map((_, i) => i * 7);
  const hash = fingerprint(bytes);
  p.tracks.find((x) => x.id === id).synth.vst.state = hash;
  const from = { getState: async () => bytes };
  const whole = await backupText(p, { from });
  assert.deepEqual(whole.left, []);
  const back = new Map();
  const to = { putState: async (key, data) => back.set(key, data) };
  assert.equal(await restoreSounds(JSON.parse(whole.text), to), 1);
  assert.deepEqual(back.get(hash), bytes);
  assert.ok(!('vstSounds' in normalizeProject(JSON.parse(whole.text))));
  assert.equal(await restoreSounds({ vstSounds: { [hash]: btoa('other') } }, to), 0, 'a sound that is not the one of the song stays out');
  assert.deepEqual((await backupText(p, { from, most: 500 })).left, [{ name: 'Fake synth', size: 1000 }]);
  assert.deepEqual((await backupText(p, { from: { getState: async () => null } })).left, [{ name: 'Fake synth', size: 0 }]);
});
