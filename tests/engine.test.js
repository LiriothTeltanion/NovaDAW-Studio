import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { createServer } from 'node:http';
import { mkdtemp, readFile, rm, writeFile, mkdir, readdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { aiEngine, chooseModel } from '../scripts/ai-engine.mjs';
import { deviceProbe } from '../scripts/engine-device.mjs';
import { createQueue } from '../scripts/engine-queue.mjs';
import { isOrphan, lockOwner, releaseLock, setAsideOrphan, takeLock } from '../scripts/gpu-lock.mjs';
import { readWav } from '../scripts/read-wav.mjs';
import { encodeWav } from '../js/audio/wav.js';
import { contextForWords, musicalContext, normalizeContext, provideContext } from '../js/engine/context.js';
import { inLanguage, measureLyric, measureSong, melodyPhrases, wornIn } from '../js/engine/lyric-measure.js';
import { songOrder } from '../js/engine/song-plan.js';
import { endingOf, hear, loadEnglish, rhymes, stressOf } from '../js/engine/sounds-of-words.js';
import { drumHits, lineNotes } from '../js/engine/stem-notes.js';
import { evenGains, KEY_TIE, keyPart, measureTake } from '../js/engine/take-measure.js';
import { createEmptyProject, normalizeProject } from '../js/project.js';
import { beatShift, placeStems, slices } from '../js/engine/place.js';
import { compose } from '../js/composer.js';
import { contextOfSong } from '../js/engine/atlas-context.js';
import { learnScale, limits } from '../js/engine/sense-scale.js';
import { download, fingerprint, saveConfig } from '../scripts/setup-engine.mjs';
import { moreRhymes, otherWords, readDraft, rewriteLine, withHook, writeSong } from '../js/engine/workshop.js';
import { buildStyle, styleById } from '../js/styles.js';

const folders = [];
const temp = async () => { const d = await mkdtemp(join(tmpdir(), 'nova-motor-')); folders.push(d); return d; };
after(() => Promise.all(folders.map((d) => rm(d, { recursive: true, force: true, maxRetries: 5 }))));
const until = async (check, ms = 40000) => { for (const end = Date.now() + ms; Date.now() < end;) { const v = await check(); if (v) return v; await new Promise((r) => { setTimeout(r, 20); }); } throw new Error('It took too long'); };
const free = async () => null;

// ---------- the waiting line ----------

test('jobs run one at a time and a lyric goes ahead while the card is taken', async () => {
  const dir = await temp();
  let taken = true;
  let now = 0;
  let most = 0;
  const log = [];
  const run = (name) => async () => { now++; most = Math.max(most, now); log.push(name); await new Promise((r) => { setTimeout(r, 30); }); now--; return { name }; };
  const q = createQueue({
    dir, every: 25, take: async () => 'x', release: async () => true,
    busyWith: async (w) => (w.card && taken ? { code: 'card', text: 'La tarjeta gráfica la tiene otro trabajo.' } : null),
    kinds: { song: { ways: async () => [{ card: true, lock: 'l' }], run: run('song') }, words: { ways: async () => [{ card: true, lock: 'l', name: 'gráfica' }, { card: false, name: 'procesador' }], run: run('words') } },
  });
  const song = await q.add('song', 'Canción', {});
  const words = await q.add('words', 'Letra', {});
  const waiting = await until(async () => (await q.list()).find((j) => j.id === song.id && j.waiting));
  assert.equal(waiting.waiting.code, 'card');
  assert.equal(waiting.place, 1);
  await until(async () => (await q.get(words.id)).state === 'done');
  assert.deepEqual(log, ['words']);
  taken = false;
  await until(async () => (await q.get(song.id)).state === 'done');
  assert.equal(most, 1);
});

test('the list survives a restart and an interrupted job goes back to its place', async () => {
  const dir = await temp();
  const lock = join(dir, 'l.lock');
  await writeFile(lock, 'mine');
  await writeFile(join(dir, 'cola.json'), JSON.stringify([
    { id: 'antiguo-0001', kind: 'song', title: 'Hecha', params: {}, state: 'done', created: 1, result: { ok: 1 } },
    { id: 'antiguo-0002', kind: 'song', title: 'A medias', params: { n: 2 }, state: 'running', created: 2, token: 'mine', lock },
  ]));
  const seen = [];
  const q = createQueue({ dir, every: 20, busyWith: free, take: takeLock, release: releaseLock, kinds: { song: { ways: async () => [{ card: true, lock }], run: async (j) => { seen.push(j.params.n); return { again: true }; } } } });
  await until(async () => (await q.get('antiguo-0002')).state === 'done');
  assert.deepEqual(seen, [2]);
  assert.equal((await q.get('antiguo-0001')).result.ok, 1);
  assert.equal(await lockOwner(lock), null);
});

test('a running job says when another program gets in the way, and forgets it afterwards', async () => {
  let other = 'Otro programa va por medio.';
  let finish;
  const q = createQueue({
    dir: await temp(), every: 20, beat: 10, busyWith: free, take: takeLock, release: releaseLock, crowd: async () => other,
    kinds: { song: { ways: async () => [{ card: false }], run: () => new Promise((r) => { finish = () => r({ ok: 1 }); }) } },
  });
  const { id } = await q.add('song', 'x', {});
  await until(async () => (await q.get(id)).progress?.crowd === other);
  other = null;
  await until(async () => (await q.get(id)).progress?.crowd === null);
  finish();
  assert.equal((await until(async () => { const j = await q.get(id); return j.state === 'done' && j; })).progress, null);
});

test('cancelling stops the real program, and the card is given back', async () => {
  const dir = await temp();
  const lock = join(dir, 'card.lock');
  const mark = join(dir, 'vivo.txt');
  const q = createQueue({
    dir, every: 20, busyWith: free, take: takeLock, release: releaseLock,
    kinds: { song: { ways: async () => [{ card: true, lock }], run: (j, t) => t.command(process.execPath, ['-e', `console.log('@@ {"step":"Toma 1","fraction":0.5}');setInterval(()=>require('fs').writeFileSync(${JSON.stringify(mark)},String(Date.now())),40)`]) } },
  });
  const { id } = await q.add('song', 'x', {});
  await until(async () => (await q.get(id)).progress?.fraction === 0.5);
  assert.ok(await lockOwner(lock));
  await until(() => readFile(mark, 'utf8').catch(() => null));
  await q.cancel(id);
  await until(async () => (await q.get(id)).state === 'cancelled' && await lockOwner(lock) === null);
  const last = await readFile(mark, 'utf8');
  await new Promise((r) => { setTimeout(r, 250); });
  assert.equal(await readFile(mark, 'utf8'), last);
});

test('a lock that belongs to somebody else is never removed', async () => {
  const dir = await temp();
  const lock = join(dir, 'x.lock');
  await writeFile(lock, '4242 otro_trabajo 2026-01-01 10:00');
  assert.equal(await takeLock(lock), null);
  assert.equal(await releaseLock(lock, 'something'), false);
  assert.equal((await lockOwner(lock)).label, 'otro_trabajo');
});

test('the probe explains why a job waits', async () => {
  const parts = { card: async () => ({ name: 'x', total: 12000, free: 3000, use: 5 }), memory: async () => ({ free: 30, promise: 9 }), studio: async () => null, owner: async () => null };
  assert.match((await deviceProbe(parts)({ card: true, vram: 8000 })).text, /4,9 GB/);
  assert.equal((await deviceProbe(parts)({ card: false, memory: 14 })).code, 'memory');
  assert.equal((await deviceProbe({ ...parts, studio: async () => 'Cubase' })({ card: false })).code, 'studio');
  assert.equal((await deviceProbe({ ...parts, card: async () => null })({ card: true })).code, 'none');
  assert.equal(await deviceProbe(parts)({ card: true, vram: 2000, memory: 4 }), null);
});

// ---------- words ----------

test('rhymes follow the sound, not the spelling', async () => {
  await loadEnglish();
  const r = (a, b, l) => rhymes(endingOf(a, l), endingOf(b, l));
  assert.equal(r('though', 'go', 'en'), 1);
  assert.equal(r('cough', 'though', 'en'), 0);
  assert.equal(r('corazón', 'canción', 'es'), 1);
  assert.equal(r('casa', 'cama', 'es'), 0.7);
  assert.equal(r('mesa', 'mesa', 'es'), 0.25);
  assert.equal(r('שמיים', 'מים', 'he'), 1);
  assert.deepEqual(hear('La arena del mar', 'es').stress, [0, 1, 0, 0, 1]);
});

test('worn phrases and loose metre lower the score', () => {
  const good = measureLyric(['Dejé la llave debajo del cactus', 'por si volvías a por el paraguas', 'la vecina riega nuestras plantas', 'yo le repito que estás de viaje'], { targets: 11 });
  const bad = measureLyric(['Mi corazón roto en la oscuridad', 'bajo la luna busca libertad', 'eres mi todo', 'sin ti no puedo seguir adelante en esta vida'], { targets: 11 });
  assert.ok(good.score > bad.score + 25, `${good.score} / ${bad.score}`);
  assert.deepEqual(wornIn('Bajo la Luna', 'es'), ['bajo la luna']);
  assert.ok(measureLyric(['uno dos tres cuatro cinco'], { written: ['y uno dos tres cuatro más'] }).lines[0].copied);
  assert.ok(inLanguage('אני הולך הביתה', 'he') && !inLanguage('I walk home', 'he') && !inLanguage('the night is on the road', 'es'));
});

test('a chorus wants something that comes back and a verse does not', () => {
  const again = ['guárdame un sitio en la mesa', 'guárdame un sitio en la mesa', 'llego con la chaqueta mojada', 'guárdame un sitio en la mesa'];
  assert.ok(measureLyric(again, { chorus: true }).parts.hook > measureLyric(again).parts.hook);
});

const LINES = ['El vecino riega la acera', 'yo miro el portal desde fuera', 'la llave no entra en la puerta', 'mi madre la tiene cubierta'];
/** Stand-in for the model: answers with the shape it was asked for. */
const standIn = (seen = []) => async ({ prompt, format }) => {
  seen.push(prompt);
  if (!format) { // a whole draft: the titles it was asked for, each with its lines
    let i = seen.length;
    return [...prompt.matchAll(/^\[(.+?)\] (\d+)/gm)].map(([, title, n]) => `[${title}]\n${Array.from({ length: Number(n) }, () => LINES[i++ % 4]).join('\n')}`).join('\n\n');
  }
  if (format.properties.hooks) return { title: 'La acera', view: 'Un hijo a su madre', story: 'Vuelve y la llave ya no abre.', images: Array(format.properties.images.minItems).fill(0).map((_, i) => `una llave en la mesa ${i}`), hooks: ['Mi corazón roto', 'La llave ya no abre'] };
  if (format.properties.words) return { words: ['camino', 'destino', 'vino', 'árbol', 'vino', 'home'] };
  const n = format.properties.lines.minItems;
  return { lines: Array.from({ length: n }, (_, i) => LINES[(i + seen.length) % 4]) };
};

test('the workshop writes every section, repeats the same chorus and keeps the others as options', async () => {
  const steps = [];
  const r = await writeSong({ ask: standIn(), note: (m) => steps.push(m), lang: 'es', theme: 'volver', sections: [{ label: 'Verso' }, { label: 'Coro' }, { label: 'Verso 2' }, { label: 'Coro' }, { label: 'Puente' }], random: () => 0.4 });
  assert.deepEqual(r.sections.map((s) => s.label), ['Verso', 'Coro', 'Verso 2', 'Coro', 'Puente']);
  assert.deepEqual(r.sections[1].lines, r.sections[3].lines);
  assert.ok(r.sections[1].lines.filter((l) => l === 'La llave ya no abre').length >= 2);
  assert.ok(r.sections.every((s) => s.measure.score >= 0 && s.measure.score <= 100));
  assert.equal(r.ideas.length, 1);
  assert.equal(r.idea.hook, 'La llave ya no abre'); // the worn phrase lost
  assert.ok(steps.every((s, i) => !i || s.fraction >= 0));
});

test('a lyric that rhymes words with themselves, forgets its chorus and stops half way gets a poor mark', () => {
  const hook = 'El barrio no es el mío';
  const weak = [
    ['Ladrillo gris sin color', 'El cristal refleja un hueco', 'Olvido de aquel calor', 'Donde el ayer se hizo hueco'],
    ['El motor gime al arrancar', 'La calle huele a pesar', 'Ya no hay aroma a canela', 'Solo un brillo tan tela'],
    ['La esquina parece vacía', 'El aire en la diaria, vacía'],
  ].map((lines, i) => ({ chorus: i === 1, lines, measure: measureLyric(lines, { targets: 8, chorus: i === 1, hook: i === 1 ? hook : '' }) }));
  assert.ok(weak[0].measure.lines[1].faults.some((f) => f.id === 'self'));
  assert.ok(weak[1].measure.lines[0].faults.some((f) => f.id === 'hook'));
  assert.ok(measureSong(weak) <= 50, String(measureSong(weak)));
  const odd = measureLyric(weak[1].lines, { sense: [{ mean: -4 }, { mean: -5 }, { mean: -5 }, { mean: -8, word: 'tela' }] });
  assert.ok(odd.lines[3].faults.some((f) => f.id === 'sense' && f.text.includes('tela')) && odd.score < 70);
  assert.ok(measureLyric(['Me dejé la bolsa en la']).lines[0].faults.some((f) => f.id === 'broken'));
});

test('drafts are read by their titles, and a chorus gets its phrase back', () => {
  const parts = [{ title: 'Verso', lines: 2 }, { title: 'Coro', lines: 4 }];
  const read = readDraft('Claro, aquí va:\n**[Verso]**\n- Uno dos\nTres cuatro\n\n[Chorus]\na b\nc d\ne f\ng h', parts);
  assert.deepEqual(read, [['Uno dos', 'Tres cuatro'], ['a b', 'c d', 'e f', 'g h']]);
  assert.deepEqual(withHook(read[1], 'Vuelvo a casa'), ['Vuelvo a casa', 'c d', 'Vuelvo a casa', 'g h']);
});

test('rewriting measures each version, and proposed rhymes are checked by ear', async () => {
  const r = await rewriteLine({ ask: standIn(), lang: 'es', lines: ['Guardé tu taza en el camino', 'Subo despacio y sin aviso', 'Nadie me espera con el vino', 'Queda la radio en el pasillo'], at: 1, how: 'concreto' });
  assert.ok(r.options.length && r.options.every((o, i, a) => !i || a[i - 1].score >= o.score));
  const words = (await moreRhymes({ ask: standIn(), word: 'latino', lang: 'es' })).map((x) => x.word);
  assert.ok(words.includes('vino') && !words.includes('árbol') && !words.includes('home'));
  assert.deepEqual((await otherWords({ ask: standIn(), word: 'camino', lang: 'es' })).map((x) => x.word), ['destino', 'vino', 'árbol', 'home']);
});

test('a broken source of context never stops the engine', () => {
  const off = provideContext('roto', () => { throw new Error('no'); });
  const off2 = provideContext('atlas', () => ({ style: 'Tango', instruments: ['bandoneón', '<b>'], method: { name: 'Pregunta', steps: ['Empieza preguntando.'] }, sources: [{ title: 'x', url: 'javascript:1' }] }));
  const c = musicalContext();
  assert.equal(c.style, 'Tango');
  assert.equal(c.method.steps.length, 1);
  assert.equal(c.sources[0].url, '');
  off(); off2();
  assert.equal(musicalContext().style, '');
  assert.equal(normalizeContext(null).method, null);
});

// ---------- sound ----------

const RATE = 24000;
function band(bpm, root, seconds, { cut = false } = {}) {
  const x = new Float32Array(RATE * seconds);
  const beat = 60 / bpm;
  for (let i = 0; i < x.length; i++) {
    const t = i / RATE;
    const b = t % beat;
    let v = 0.7 * Math.exp(-b * 30) * Math.sin(2 * Math.PI * 70 * b);
    for (const n of [[0, 3, 7], [8, 0, 3], [3, 7, 10], [10, 2, 5]][Math.floor(t / (beat * 4)) % 4]) v += 0.07 * Math.sin(2 * Math.PI * 261.63 * 2 ** ((root + n) / 12) * t);
    x[i] = v * (cut ? 1 : Math.min(1, (seconds - t) / 2));
  }
  return x;
}
test('a take is measured: tempo, key, ending and equal loudness', () => {
  const x = band(97, 9, 24);
  const m = measureTake([x, x], RATE, { bpm: 97, key: 9, minor: true, seconds: 24 });
  assert.ok(Math.abs(m.bpm - 97) < 0.4, String(m.bpm));
  assert.equal(m.key.name, 'Am');
  assert.equal(m.cut, false);
  const c = measureTake([band(97, 9, 24, { cut: true })], RATE, { bpm: 97, key: 2, minor: false, seconds: 24 });
  assert.equal(c.cut, true);
  assert.ok(c.score < m.score);
  const gains = evenGains([{ lufs: -10, peakDb: -1 }, { lufs: -20, peakDb: -3 }]);
  assert.ok(Math.abs((-10 + 20 * Math.log10(gains[0])) - (-20 + 20 * Math.log10(gains[1]))) < 1e-9);
});

test('separated bass and drums become notes, and noise does not', () => {
  const bpm = 100;
  const step = 60 / bpm / 4;
  const pitches = [33, 33, 40, 36, 33, 33, 43, 40];
  const bass = new Float32Array(Math.round(RATE * step * 4 * pitches.length));
  pitches.forEach((p, k) => { const f = 440 * 2 ** ((p - 69) / 12); for (let i = 0; i < RATE * step * 3.6; i++) { const t = i / RATE; bass[Math.round(k * step * 4 * RATE) + i] = 0.5 * Math.min(1, t * 200) * (Math.sin(2 * Math.PI * f * t) + 0.4 * Math.sin(4 * Math.PI * f * t)); } });
  const r = lineNotes([bass], RATE, { bpm, key: 9, mode: 'aeolian', low: true });
  assert.deepEqual(r.notes.map((n) => [n.pitch, n.step]), pitches.map((p, k) => [p, k * 4]));
  assert.ok(r.sure > 0.6, String(r.sure));
  let s = 1;
  const noise = Float32Array.from({ length: RATE * 6 }, () => ((s = (s * 16807) % 2147483647) / 2147483647 - 0.5));
  assert.ok(lineNotes([noise], RATE, { bpm, key: 0, mode: 'aeolian' }).sure < 0.6);
  const kit = new Float32Array(RATE * 10);
  for (let k = 0; k < 16; k++) for (let i = 0; i < 3000; i++) { const t = i / RATE; const at = Math.round(k * 4 * step * RATE) + i; if (at < kit.length) kit[at] += k % 2 ? 0.6 * Math.exp(-t * 35) * (Math.sin(2 * Math.PI * 330 * t) + noise[i] * 1.4) : 0.9 * Math.exp(-t * 25) * Math.sin(2 * Math.PI * 55 * t); }
  const d = drumHits([kit], RATE, { bpm });
  assert.deepEqual(d.hits.filter((h) => h.kind === 'kick').map((h) => h.step).slice(0, 4), [0, 8, 16, 24]);
  assert.deepEqual(d.hits.filter((h) => h.kind === 'snare').map((h) => h.step).slice(0, 4), [4, 12, 20, 28]);
});

test('the order for a song keeps its sections, tempo and key, and says what will not fit', () => {
  const p = buildStyle(styleById('tpl:synthwave'));
  p.lyricBook = [{ id: 'a', label: 'Coro', lang: 'es', text: 'La llave ya no abre\nLa llave ya no abre', note: '' }];
  const o = songOrder(p, { caption: 'synthwave, analog synths', sing: true });
  assert.equal(o.bpm, p.bpm);
  assert.match(o.lyrics, /\[Chorus\]\nLa llave ya no abre/);
  assert.equal(o.language, 'es');
  assert.ok(Math.abs(o.sections.at(-1).start + o.sections.at(-1).seconds - o.seconds) < 0.1);
  assert.match(songOrder(p, { caption: 'x' }).lyrics, /^\[Instrumental\]/);
  assert.ok(songOrder(p, { caption: 'x', sections: Array(80).fill({ label: 'Coro', bars: 8 }) }).problems.length);
  assert.ok(melodyPhrases(p, 'Coro').every((f) => f.notes === f.strong.length));
});

test('wav files of 16 and 24 bits are read back', async () => {
  const file = join(await temp(), 'x.wav');
  const x = Float32Array.from({ length: 480 }, (_, i) => 0.5 * Math.sin(i / 9));
  for (const bitDepth of [16, 24]) {
    await writeFile(file, Buffer.from(encodeWav([x, x], 48000, { bitDepth, normalize: false })));
    const w = await readWav(file);
    assert.equal(w.channels.length, 2);
    assert.ok(Math.abs(w.channels[1][100] - x[100]) < 1e-3);
  }
});

// ---------- the whole engine with a stand-in for the generator ----------

test('page, queue, worker and measures work together', async () => {
  const root = await temp();
  const project = join(root, 'gen');
  await mkdir(join(project, 'checkpoints', 'acestep-v15-turbo'), { recursive: true });
  const wav = join(root, 'base.wav');
  await writeFile(wav, Buffer.from(encodeWav([band(97, 9, 12), band(97, 9, 12)], RATE)));
  // Node plays the part of Python: it receives (worker, order) and answers as the worker does.
  const fake = join(root, 'worker.cjs');
  await writeFile(fake, `const fs=require('fs');const o=JSON.parse(fs.readFileSync(process.argv[2],'utf8'));fs.writeFileSync(o.output+'/visto.json',JSON.stringify(o));o.seeds.forEach((s,i)=>{console.log('@@ '+JSON.stringify({step:'Toma '+(i+1),fraction:i/2}));fs.copyFileSync(${JSON.stringify(wav)},o.output+'/toma-'+(i+1)+'.wav')});console.log('@@ '+JSON.stringify({result:{ok:true,takes:o.seeds.map((s,i)=>({file:'toma-'+(i+1)+'.wav',seed:s,seconds:1}))}}));process.exit(0)`);
  // The one who listens: the first take is mumbled, the second one is clear.
  const ear = join(root, 'ear.cjs');
  await writeFile(ear, `const o=JSON.parse(require('fs').readFileSync(process.argv[2],'utf8'));console.log('@@ '+JSON.stringify({result:o.files.map((f)=>f.includes('toma-2')&&o.language==='es'?[{text:'Hola',start:1,end:2}]:[{text:'mmm',start:1,end:2}])}))`);
  await writeFile(join(root, 'nova-engines.json'), JSON.stringify({ music: { python: process.execPath, worker: fake, project }, hear: { python: process.execPath, worker: ear, model: project }, gpuLock: join(root, 'c.lock') }));
  const models = async () => [{ name: 'small:4b', gb: 5 }, { name: 'gemma-big:30b', gb: 20 }];
  const ai = aiEngine(root, { probe: free, models, card: async () => ({ name: 'x', total: 12000, free: 11000, use: 0 }), talk: () => standIn() });
  const server = createServer((req, res) => { const url = new URL(req.url, 'http://x'); (req.method === 'POST' ? ai.post : ai.get)(req, res, url); });
  await new Promise((r) => { server.listen(0, '127.0.0.1', r); });
  const at = `http://127.0.0.1:${server.address().port}/__ai`;
  const post = async (p, b) => (await fetch(`${at}/${p}`, { method: 'POST', body: JSON.stringify(b) })).json();
  const get = async (p) => (await fetch(`${at}/${p}`)).json();
  try {
    assert.equal((await get('status')).full, true);
    const song = { caption: 'synthwave', lyrics: '[Chorus]\nhola', bpm: 97, keyscale: 'A minor', seconds: 12, language: 'es' };
    const { id } = await post('queue', { kind: 'song', title: 'Prueba', params: { takes: 2, seed: 5, key: 9, minor: true, song } });
    const done = await until(async () => { const j = await get(`job?id=${id}`); return j.state !== 'running' && j; });
    assert.equal(done.error, null);
    assert.equal(done.result.takes.length, 2);
    assert.ok(done.result.takes[0].measure.score > 60);
    assert.deepEqual(done.result.takes.map((t) => [t.file, t.measure.heard.share]), [['toma-2', 1], ['toma-1', 0]], 'the take that can be understood goes first');
    const seen = JSON.parse(await readFile(join(root, 'data', 'motor', id, 'visto.json'), 'utf8'));
    assert.deepEqual([seen.task, seen.song.keyscale, seen.song.language, seen.seeds.length], ['song', 'A minor', 'es', 2]);
    const part = await fetch(`${at}/audio?id=${id}&file=toma-2`, { headers: { Range: 'bytes=0-3' } });
    assert.equal(part.status, 206);
    assert.equal(await part.text(), 'RIFF');
    assert.match((await post('queue', { kind: 'song', params: { task: 'repaint', source: { id, file: 'toma-1' }, start: 0, end: 120, song } })).error, /entre 3 y 90/);
    assert.match((await post('queue', { kind: 'song', params: { task: 'cover', source: { id, file: '../../x' }, song } })).error, /ya no está/);
    assert.match((await post('queue', { kind: 'constructor' })).error, /desconocido/);
    const l = await post('queue', { kind: 'lyrics', title: 'Letra', params: { lang: 'es', theme: 'volver', sections: [{ label: 'Coro' }], care: 'rapido' } });
    const words = await until(async () => { const j = await get(`job?id=${l.id}`); return j.state === 'done' && j; });
    assert.equal(words.result.sections[0].label, 'Coro');
    assert.equal((await get('queue')).jobs.length, 2);
    // Many tries and only the best ones kept: what is not shown is not left on the disk either.
    const more = await post('queue', { kind: 'song', title: 'Buscar', params: { takes: 1, tries: 3, seed: 5, key: 9, minor: true, song } });
    const best = await until(async () => { const j = await get(`job?id=${more.id}`); return j.state === 'done' && j; });
    assert.deepEqual([best.result.takes.map((t) => t.file), best.result.tried], [['toma-2'], 3]);
    assert.ok(best.result.takes[0].measure.character.air < 0, 'its character was measured too');
    assert.deepEqual((await readdir(join(root, 'data', 'motor', more.id))).filter((f) => f.endsWith('.wav')), ['toma-2.wav']);
    assert.equal(JSON.parse(await readFile(join(root, 'data', 'motor', more.id, 'visto.json'), 'utf8')).seeds.length, 3);
    assert.equal((await post('forget', { id })).ok, true);
    assert.equal((await fetch(`${at}/audio?id=${id}&file=toma-1`)).status, 404);
  } finally {
    await ai.close();
    server.close();
  }
});

test('the model for each language comes from the owner, then the comparison, then the smallest good one', () => {
  const all = [{ name: 'gemma4:e4b', gb: 5.7 }, { name: 'qwen3.6:35b', gb: 21 }, { name: 'tiny:1b', gb: 0.8 }];
  assert.equal(chooseModel(all, 'es').name, 'gemma4:e4b');
  assert.equal(chooseModel(all, 'he', { tested: { langs: { he: { best: 'qwen3.6:35b' } } } }).name, 'qwen3.6:35b');
  assert.equal(chooseModel(all, 'he', { tested: { langs: { he: { best: 'qwen3.6:35b' } } }, configured: { he: 'tiny:1b' } }).name, 'tiny:1b');
  assert.equal(chooseModel([], 'es'), null);
});

test('separated tracks land in the song with their name, colour and only the notes that can be trusted', () => {
  const p = createEmptyProject();
  const before = p.tracks.length;
  const now = p.currentPattern;
  const notes = Array.from({ length: 40 }, (_, i) => ({ step: i * 4, length: 3, pitch: 40 + (i % 5), velocity: 0.8 }));
  const hits = Array.from({ length: 24 }, (_, i) => ({ step: i * 4, kind: i % 2 ? 'snare' : 'kick', velocity: 0.9 }));
  const take = (id) => ({ id, name: id, seconds: 20 });
  const r = placeStems(p, [
    { stem: 'drums', take: take('a1'), info: { hits, sure: 0.9 } }, { stem: 'bass', take: take('a2'), info: { notes, sure: 0.8 } }, { stem: 'vocals', take: take('a3'), info: { notes, sure: 0.3 } },
  ], { start: 32, shift: -0.1 });
  assert.equal(r.tracks.length, 3);
  assert.equal(r.notes.length, 3); // kick, snare and bass; the voice was not clear enough
  assert.equal(p.tracks.length, before + 6);
  assert.equal(p.currentPattern, now);
  const bass = p.tracks.find((t) => t.name === 'Bajo en notas');
  assert.ok(bass.mixer.mute && bass.color === '#7b8cff');
  const clips = p.clips.filter((c) => c.track === bass.id);
  assert.equal(Math.min(...clips.map((c) => c.start)), 32);
  assert.equal(clips.reduce((s, c) => s + p.patterns[c.pattern].notes[bass.id].length, 0), 40);
  assert.equal(p.clips.find((c) => c.track === r.tracks[0]).nudgeMs, 100);
  assert.ok(normalizeProject(structuredClone(p)).tracks.length === p.tracks.length); // it survives saving
});

test('a take is moved less than half a beat to fall on the grid, and left alone without a clear pulse', () => {
  assert.ok(Math.abs(beatShift({ firstBeat: 0.1, steady: 0.9 }, 120) - 0.1) < 1e-9);
  assert.ok(Math.abs(beatShift({ firstBeat: 0.4, steady: 0.9 }, 120) + 0.1) < 1e-9);
  assert.equal(beatShift({ firstBeat: 0.4, steady: 0.1 }, 120), 0);
  assert.deepEqual(slices([{ step: 0 }, { step: 130, length: 200 }], 8).map((s) => [s.start, s.items.length, s.items[0].step]), [[0, 1, 0], [128, 1, 2]]);
  assert.equal(slices([{ step: 130, length: 200 }], 8)[0].items[0].length, 126);
});

test('each model gets its own limits, and none when it cannot tell sense from nonsense', async () => {
  const good = [-6, -5.5, -7, -6.4];
  const bad = [-9, -8.5, -10, -6.8];
  const r = limits(good, bad);
  assert.ok(r.odd < -7 && r.odd > -8.5, String(r.odd)); // the good line at -7 stays inside
  assert.ok(r.low < r.high && r.sure > 0.9);
  assert.equal(limits([-6, -9], [-6, -9]), null);
  const line = 'La marca de hollín se borró del muro';
  const sense = [{ mean: -6.6, word: 'marca' }];
  assert.ok(measureLyric([line], { sense }).lines[0].faults.some((f) => f.id === 'sense'));
  assert.ok(!measureLyric([line], { sense, scale: r }).lines[0].faults.some((f) => f.id === 'sense'));
  assert.equal(await learnScale(async () => null, 'es'), null);
});

test('a song made from the atlas tells the engine its style, instruments, chords and shape', () => {
  const made = compose({ style: 'tango' }, { seed: 4 });
  const c = normalizeContext(contextOfSong(made.project ?? made));
  assert.equal(c.style, 'Tango');
  assert.ok(c.english.includes('bandoneon') && !/bpm|minor|major/i.test(c.english)); // tempo and key travel apart
  assert.ok(c.harmony.includes('BPM') && c.harmony.includes('|') && c.form.includes('Intro'));
  assert.ok(contextForWords(c).includes('Tango'));
  const plain = contextOfSong(createEmptyProject());
  assert.equal(plain.english, '');
});

test('an English word outside the dictionary still has syllables', async () => {
  await loadEnglish();
  assert.deepEqual(stressOf('x-ray', 'en').length > 0, true);
  assert.ok(measureLyric(["x-ray the window", "rockin' tsk Zubrowka"], { lang: 'en' }).score >= 0);
});

test('the installer continues a cut download, and never keeps a file that is not the published one', async () => {
  const root = await mkdtemp(join(tmpdir(), 'nova-kit-'));
  const body = Buffer.from('modelo de mentira '.repeat(5000));
  const asked = [];
  let cut = true;
  const server = createServer((req, res) => {
    asked.push(req.headers.range ?? 'todo');
    if (req.url === '/malo') return res.end(Buffer.alloc(body.length, 1));
    const from = Number(/bytes=(\d+)-/.exec(req.headers.range ?? '')?.[1] ?? 0);
    res.writeHead(from ? 206 : 200, { 'content-length': body.length - from });
    if (cut) { cut = false; res.write(body.subarray(from, 30000)); setTimeout(() => res.destroy(), 80); return; }
    res.end(body.subarray(from));
  });
  await new Promise((r) => { server.listen(0, '127.0.0.1', r); });
  try {
    const url = `http://127.0.0.1:${server.address().port}`;
    const item = { name: 'prueba', bytes: body.length, hash: createHash('sha256').update(body).digest('hex'), url: `${url}/bueno`, to: 'a/b.bin' };
    const file = await download(item, root);
    assert.deepEqual(await readFile(file), body);
    assert.equal(asked[0], 'todo');
    assert.match(asked[1], /^bytes=\d+-$/);
    const before = asked.length;
    await download(item, root); // already there and right: nothing is asked for
    assert.equal(asked.length, before);
    await assert.rejects(download({ ...item, url: `${url}/malo`, to: 'malo.bin' }, root, { tries: 1 }), /no coincide/);
    await assert.rejects(readFile(join(root, 'malo.bin')));
    assert.equal(await fingerprint(file, 'git:'), `git:${createHash('sha1').update(`blob ${body.length}\0`).update(body).digest('hex')}`);
    await mkdir(join(root, 'data'));
    await writeFile(join(root, 'nova-engines.json'), JSON.stringify({ music: { launcher: 'x' }, otro: 1 }));
    await saveConfig(root, () => ({ music: { python: 'y' } }));
    assert.deepEqual(JSON.parse(await readFile(join(root, 'nova-engines.json'), 'utf8')), { music: { launcher: 'x', python: 'y' }, otro: 1 });
  } finally { server.closeAllConnections(); server.close(); await rm(root, { recursive: true, force: true }); }
});

test('the English pronunciation table and its licence are part of the repository', async () => {
  const { execFileSync } = await import('node:child_process');
  const { fileURLToPath } = await import('node:url');
  const root = fileURLToPath(new URL('..', import.meta.url));
  let listed;
  try { listed = execFileSync('git', ['ls-files', '--cached', '--others', '--exclude-standard', 'js/engine'], { cwd: root, encoding: 'utf8' }); } catch { return; } // a copy without Git
  if (!listed) return;
  for (const file of ['js/engine/english-sounds.txt', 'js/engine/LICENSE-cmudict.txt']) assert.ok(listed.includes(file), file);
});

test('a take without a clear key is not marked as out of key', () => {
  const tie = [{ key: 5, minor: false, fit: 0.71 }, { key: 5, minor: true, fit: 0.71 - KEY_TIE / 2 }];
  const clear = [{ key: 6, minor: false, fit: 0.71 }, { key: 6, minor: true, fit: 0.71 - KEY_TIE * 3 }];
  assert.equal(keyPart(tie, { key: 0, minor: true }), 0.5);
  assert.equal(keyPart(clear, { key: 0, minor: true }), 0);
  assert.equal(keyPart(clear, { key: 6, minor: false }), 1);
});

test('a reservation older than the last restart has no owner and is only put aside then', async () => {
  const lock = join(await temp(), 'card.lock');
  assert.equal(await isOrphan(lock), false);
  await writeFile(lock, '123 other_job');
  const now = Date.now();
  assert.equal(await isOrphan(lock, { now, up: 3600 }), false); // written after the start: it may be alive
  assert.equal(await setAsideOrphan(lock, { now, up: 3600 }), false);
  assert.ok(await lockOwner(lock));
  const later = { now: now + 3600000, up: 600 }; // the computer started ten minutes ago, long after
  assert.equal(await isOrphan(lock, later), true);
  assert.equal(await setAsideOrphan(lock, later), true);
  assert.equal(await lockOwner(lock), null);
  const probe = deviceProbe({ card: async () => ({ free: 9e3 }), memory: async () => ({ free: 64, promise: 64 }), studio: async () => null, owner: async () => ({ label: 'other_job', orphan: true }) });
  assert.equal((await probe({ card: true, lock })).code, 'orphan');
});
