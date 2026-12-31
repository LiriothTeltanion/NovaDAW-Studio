// The app's own music and lyric engine, for the local server only. Every order goes into one waiting line on disk
// (engine-queue.mjs). Paths live in nova-engines.json, next to index.html and out of Git; without it, or on the
// public website, the page simply hides these tools.
import { createReadStream } from 'node:fs';
import { copyFile, mkdir, readdir, readFile, rename, rm, stat, writeFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { isAbsolute, join, resolve } from 'node:path';
import { pipeline } from 'node:stream/promises';
import { fileURLToPath } from 'node:url';
import { evenGains } from '../js/engine/take-measure.js';
import { learnScale } from '../js/engine/sense-scale.js';
import { withWords, wordsHeard } from '../js/engine/words-heard.js';
import { sungSpans, withCharacter } from '../js/engine/take-character.js';
import { moreRhymes, otherWords, rewriteLine, writeSong } from '../js/engine/workshop.js';
import { deviceProbe, readCard, readMemory } from './engine-device.mjs';
import { createQueue } from './engine-queue.mjs';
import { releaseLock, setAsideOrphan, takeLock } from './gpu-lock.mjs';
import { onTheCard, politeThreads, speaker, textModels, unload, wakeOllama } from './text-model.mjs';

const STEMS = ['drums', 'bass', 'other', 'vocals'];
const LANGS = ['es', 'en', 'he'];
const TASKS = ['song', 'cover', 'repaint'];
const FILE = /^(toma-\d{1,2}|drums|bass|other|vocals)$/;
const RESERVE = 8; // GB that must stay free once a model is loaded: other programs of the computer live there
const LISTEN = fileURLToPath(new URL('./engine-listen.mjs', import.meta.url));
const HEAR = fileURLToPath(new URL('../engine/nova_hear.py', import.meta.url));
const WORKER = fileURLToPath(new URL('../engine/nova_music.py', import.meta.url));
const isFile = (p) => stat(p).then((i) => i.isFile(), () => false);
const isDir = (p) => stat(p).then((i) => i.isDirectory(), () => false);
const text = (v, n) => String(v ?? '').replace(/[<>|]+/g, ' ').replace(/[ \t]+/g, ' ').trim().slice(0, n);
const num = (v, lo, hi, d) => (Number.isFinite(Number(v)) && v !== null && v !== '' ? Math.min(hi, Math.max(lo, Number(v))) : d);
const whole = (v, lo, hi, d) => Math.round(num(v, lo, hi, d));

const WHY = {
  memory: 'La tarjeta gráfica se quedó sin memoria. Prueba con una canción más corta o cierra lo que la use.',
  model: 'Falta el modelo de música en la carpeta del generador. Ejecuta «node scripts/setup-engine.mjs» para ver qué falta.',
  card: 'El generador no ve la tarjeta gráfica.', load: 'El modelo de música no se pudo cargar.',
  generate: 'El generador no terminó ninguna toma.', crash: 'El generador falló. El detalle queda en el registro del trabajo.',
};
/** The generators write for developers: turn what matters into plain words. */
export function explain(e) {
  const t = `${e?.message ?? e} ${e?.log ?? ''}`;
  if (WHY[e?.code]) return WHY[e.code];
  if (/Close FL Studio or Cubase/i.test(t)) return 'Cierra FL Studio o Cubase antes: el generador y ellos se quitan el sonido.';
  if (/owns the local media GPU|lock still exists/i.test(t)) return 'La tarjeta gráfica está ocupada con otro trabajo.';
  if (/free commit memory|16 GiB/i.test(t)) return 'No hay bastante memoria libre. Cierra programas y vuelve a probar.';
  if (/out of memory|CUDA out/i.test(t)) return WHY.memory;
  if (/fetch failed|ECONNREFUSED/i.test(t)) return 'El modelo de letra no responde. Comprueba que Ollama está abierto.';
  if (/respuesta llegó incompleta|JSON/i.test(t)) return 'El modelo dejó la respuesta a medias. Vuelve a probar.';
  if (e instanceof TypeError || e instanceof ReferenceError || e instanceof RangeError) return 'Algo falló dentro del motor. Vuelve a pedirlo; el detalle queda en el registro del trabajo.';
  return String(e?.message ?? 'No se pudo generar').split('\n')[0].slice(0, 200);
}

async function body(req, limit = 400_000) {
  const chunks = [];
  let size = 0;
  for await (const c of req) {
    size += c.length;
    if (size > limit) throw Object.assign(new Error('Es demasiado grande'), { status: 413 });
    chunks.push(c);
  }
  return Buffer.concat(chunks);
}
const json = (res, code, value) => res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }).end(JSON.stringify(value));

/** Which model writes in each language: what the blind comparison said, then what the owner configured, then the smallest that is good enough. */
export function chooseModel(models, lang, { tested = null, configured = null } = {}) {
  if (!models?.length) return null;
  const has = (n) => models.find((m) => m.name === n || m.name === `${n}:latest`);
  const mine = typeof configured === 'string' ? configured : configured?.[lang];
  if (mine && has(mine)) return has(mine);
  const best = tested?.langs?.[lang]?.best;
  if (best && has(best)) return has(best);
  const known = models.filter((m) => /gemma|qwen|mistral|llama|aya/i.test(m.name) && m.gb > 2);
  return [...(known.length ? known : models)].sort((a, b) => a.gb - b.gb || a.name.length - b.name.length)[0];
}

export function aiEngine(root, { probe = deviceProbe(), models = textModels, talk = speaker, card = readCard } = {}) {
  const home = join(root, 'data', 'motor');
  const sources = join(home, 'audios');

  async function config() {
    let c = {};
    try { c = JSON.parse(await readFile(join(root, 'nova-engines.json'), 'utf8')); } catch { /* not set up */ }
    const at = (p) => (p ? (isAbsolute(p) ? p : resolve(root, p)) : null);
    const m = c.music ?? {}, s = c.stems ?? {}, h = c.hear ?? {};
    return {
      music: { launcher: at(m.launcher), output: at(m.output), shell: m.shell ?? 'pwsh', python: at(m.python), packages: at(m.packages), worker: at(m.worker) ?? WORKER, project: at(m.project), model: text(m.model, 60) || 'acestep-v15-turbo', planner: m.planner === false ? null : text(m.planner, 60) || 'acestep-5Hz-lm-1.7B', vram: num(m.vram, 1000, 48000, 8000), memory: num(m.memory, 2, 128, 16) },
      stems: { demucs: at(s.demucs), python: at(s.python), packages: at(s.packages), cache: at(s.cache), device: s.device ?? 'cpu' },
      hear: { python: at(h.python), packages: at(h.packages), worker: at(h.worker) ?? HEAR, model: at(h.model), device: h.device === 'cpu' ? 'cpu' : 'cuda' },
      text: { ollama: at(c.text?.ollama), models: at(c.text?.models), model: c.text?.model ?? null, offCard: c.text?.device === 'cpu', threads: whole(c.text?.threads, 1, 32, politeThreads()) },
      lock: at(process.env.NOVA_GPU_LOCK || c.gpuLock || s.gpuLock) ?? join(home, 'tarjeta.lock'),
      ownLock: !(process.env.NOVA_GPU_LOCK || c.gpuLock || s.gpuLock),
      card: c.card !== false && process.env.NOVA_ENGINE_CARD !== 'off',
      threads: whole(c.threads, 1, 32, politeThreads()),
    };
  }
  /** «full»: whole songs with this app's worker. «sketch»: an older launcher, two minutes at most. */
  async function musicKind(c) {
    if (c.music.python && c.music.project && await isFile(c.music.python) && await isDir(join(c.music.project, 'checkpoints', c.music.model))) return 'full';
    if (c.music.launcher && c.music.output && await isFile(c.music.launcher)) return 'sketch';
    return null;
  }
  const tested = async () => { try { return JSON.parse(await readFile(join(home, 'modelos.json'), 'utf8')); } catch { return null; } };

  const cardWay = (c, way) => (c.card ? { card: true, lock: c.lock, name: 'gráfica', ...way } : null);
  const needsCard = (way) => way ?? { missing: 'La tarjeta gráfica está desactivada en los ajustes del motor.' };

  /** Paths a job may read: a take or a stem of another job, or audio handed over by the page. */
  async function audioOf(ref) {
    if (ref?.source && /^[\w-]{8,40}$/.test(ref.source)) { const p = join(sources, `${ref.source}.wav`); if (await isFile(p)) return p; }
    if (ref?.id && /^[\w-]{8,40}$/.test(ref.id) && FILE.test(ref.file ?? '')) { const p = join(queue.dirOf(ref.id), `${ref.file}.wav`); if (await isFile(p)) return p; }
    throw Object.assign(new Error('Ese audio ya no está. Vuelve a elegirlo.'), { status: 404 });
  }

  async function listen(tools, order) {
    const file = join(tools.dir, `oir-${order.kind}.json`);
    await writeFile(file, JSON.stringify(order));
    tools.note({ step: order.kind === 'stems' ? 'Pasando a notas' : 'Midiendo las tomas', fraction: 0.985 });
    return tools.command(process.execPath, [LISTEN, file]);
  }

  const canHear = async (c) => Boolean(c.hear.python && c.hear.model && await isFile(c.hear.python) && await isDir(c.hear.model));
  /** How much of the lyric can be made out in each take. A song without this measure is still a song: it never fails for it. */
  async function heardIn(c, files, song, tools) {
    if (song.instrumental || !await canHear(c)) return null;
    try {
      const order = join(tools.dir, 'escuchar.json');
      await writeFile(order, JSON.stringify({ model: c.hear.model, device: c.hear.device, threads: c.threads, language: song.language === 'unknown' ? null : song.language, files }));
      const heard = await tools.command(c.hear.python, [c.hear.worker, order], c.hear.packages ? { env: { PYTHONPATH: c.hear.packages } } : {});
      return heard.map((words) => wordsHeard(song.lyrics, words));
    } catch (e) {
      if (tools.signal?.aborted) throw e;
      return null;
    }
  }

  /** Whether the chorus grows, and the air and room of each take. Like the words, a song without it is still a song. */
  async function characterOf(files, song, heard, tools) {
    try {
      return await listen(tools, { kind: 'character', files, spans: files.map((_, i) => (heard?.[i] ? sungSpans(song.lyrics, heard[i].lines) : [])) });
    } catch (e) {
      if (tools.signal?.aborted) throw e;
      return null;
    }
  }

  const kinds = {
    song: {
      async ways() {
        const c = await config();
        const kind = await musicKind(c);
        if (!kind) return [{ missing: 'Este PC no tiene el generador de audio.' }];
        return [needsCard(cardWay(c, { vram: c.music.vram, memory: c.music.memory, takesLock: kind === 'full' }))];
      },
      explain,
      async run(job, tools) {
        const c = await config();
        const p = job.params;
        const takes = await musicKind(c) === 'full' ? await fullSong(c, p, tools) : await sketches(c, p, tools);
        const files = takes.map((t) => join(tools.dir, `${t.file}.wav`));
        const measures = await listen(tools, { kind: 'takes', files, asked: p.asked });
        const gains = evenGains(measures);
        const heard = await heardIn(c, files, p.song, tools);
        const moves = await characterOf(files, p.song, heard, tools);
        const all = takes.map((t, i) => ({ ...t, measure: withCharacter(withWords(measures[i], heard?.[i]), moves?.[i]), gain: gains[i] })).sort((a, b) => b.measure.score - a.measure.score);
        // Many tries, a few to choose from. What nobody will be shown does not stay on the disk: a take weighs 60 MB.
        const list = all.slice(0, p.keep ?? all.length);
        await Promise.all(all.slice(list.length).map((t) => rm(join(tools.dir, `${t.file}.wav`), { force: true })));
        return { takes: list, tried: all.length, task: p.task, song: p.song, origin: p.origin ?? null };
      },
    },
    stems: {
      async ways() {
        const c = await config();
        if (!await isFile(c.stems.demucs ?? c.stems.python ?? '')) return [{ missing: 'Este PC no tiene el separador de pistas.' }];
        const cpu = { card: false, memory: 6, name: 'procesador' };
        return [c.stems.device !== 'cpu' && cardWay(c, { vram: 3000, memory: 6 }), cpu].filter(Boolean);
      },
      explain,
      async run(job, tools) {
        const c = await config();
        const from = await audioOf(job.params.from);
        tools.note({ step: 'Separando en pistas', fraction: 0.05 });
        const device = tools.way.card ? c.stems.device : 'cpu';
        await tools.command(c.stems.demucs ?? c.stems.python, [...(c.stems.demucs ? [] : ['-m', 'demucs']), '-n', 'htdemucs', '-d', device, ...(device === 'cpu' ? ['-j', '1'] : []), '-o', tools.dir, from], {
          env: { OMP_NUM_THREADS: String(c.threads), MKL_NUM_THREADS: String(c.threads), ...(c.stems.packages && { PYTHONPATH: c.stems.packages }), ...(c.stems.cache && { TORCH_HOME: c.stems.cache }) },
          onLine: (l) => { const m = l.match(/(\d{1,3})%\|/); if (m) tools.note({ step: 'Separando en pistas', fraction: 0.05 + 0.85 * (Number(m[1]) / 100) }); },
        });
        const made = join(tools.dir, 'htdemucs');
        const inside = (await readdir(made))[0];
        for (const s of STEMS) await rename(join(made, inside, `${s}.wav`), join(tools.dir, `${s}.wav`));
        await rm(made, { recursive: true, force: true });
        const stems = await listen(tools, { kind: 'stems', files: STEMS.map((s) => join(tools.dir, `${s}.wav`)), song: job.params.song });
        return { stems, song: job.params.song, from: job.params.from };
      },
    },
    lyrics: { ways: wordWays, explain, run: async (job, tools) => withModel(job, tools, async (ask, written) => writeSong({ ...job.params, written: [...(job.params.written ?? []), ...written], ask, note: tools.note })) },
    words: {
      ways: wordWays, explain,
      run: async (job, tools) => withModel(job, tools, async (ask, written) => {
        const p = job.params;
        tools.note({ step: { linea: 'Buscando otras maneras', rimas: 'Buscando rimas', sinonimos: 'Buscando palabras' }[p.what], fraction: null });
        if (p.what === 'linea') return { what: p.what, at: p.at, ...await rewriteLine({ ...p, written: [...p.written, ...written], ask }) };
        if (p.what === 'rimas') return { what: p.what, word: p.word, words: await moreRhymes({ ...p, ask }) };
        return { what: p.what, word: p.word, words: await otherWords({ ...p, ask }) };
      }),
    },
  };

  async function wordWays(job) {
    const c = await config();
    const all = await models() ?? (await wakeOllama(c.text) ? await models() : null);
    if (!all) return [{ missing: 'Ollama no está abierto. Es el programa que ejecuta el modelo de letra.' }];
    const best = chooseModel(all, job.params.lang, { tested: await tested(), configured: job.params.model ?? c.text.model });
    if (!best) return [{ missing: 'Ollama no tiene ningún modelo instalado.' }];
    const small = chooseModel(all, job.params.lang);
    const total = c.card && !c.text.offCard ? (await card())?.total ?? 0 : 0;
    const way = (m, onCard) => (onCard ? cardWay(c, { vram: m.gb * 1100 + 900, memory: 4, model: m.name }) : { card: false, memory: Math.ceil(m.gb + RESERVE), model: m.name, name: 'procesador' });
    // A model bigger than the card: part of it there. Memory has to hold all of it, because that is how it is loaded.
    const half = (m) => cardWay(c, { vram: Math.min(8000, total * 0.65), memory: Math.ceil(m.gb + RESERVE), model: m.name, shared: true, name: 'gráfica y procesador' });
    return [total && (best.gb * 1100 + 900 < total ? way(best, true) : half(best)), way(best, false), small.name !== best.name && way(small, false)].filter(Boolean);
  }
  /** The limits of a model in a language, learnt the first time it writes in it and kept in data/motor/oido.json. */
  async function scaleOf(ask, model, lang, tools) {
    const file = join(home, 'oido.json');
    const known = await readFile(file, 'utf8').then(JSON.parse, () => ({}));
    if (known[model] && lang in known[model]) return known[model][lang];
    let read = 0;
    const scale = await learnScale(ask.sense, lang, () => tools.note({ step: 'Afinando el oído del modelo (solo la primera vez)', note: `Frase ${++read} de 24`, fraction: null }));
    await writeFile(file, JSON.stringify({ ...known, [model]: { ...known[model], [lang]: scale } }, null, 1));
    return scale;
  }

  async function withModel(job, tools, work) {
    const c = await config();
    const { model, card: onCard, shared } = tools.way;
    const ask = talk({ model, cpu: !onCard, shared, threads: c.text.threads, signal: tools.signal });
    // What earlier jobs wrote counts as already said: the next song must not repeat it.
    const past = (await queue.list()).filter((j) => j.kind === 'lyrics' && j.state === 'done' && j.id !== job.id).slice(0, 25).flatMap((j) => j.result.sections.map((s) => s.lines.join('\n')));
    try {
      if (job.params.lang && ask.sense) ask.scale = { [job.params.lang]: await scaleOf(ask, model, job.params.lang, tools) };
      const out = await work(ask, past);
      return { ...out, model, ...(ask.scale && { scale: ask.scale[job.params.lang] ?? null }), where: tools.way.name, stats: ask.stats ?? null };
    } finally {
      if (onCard) await unload(model);
    }
  }

  async function fullSong(c, p, tools) {
    const order = { project: c.music.project, model: c.music.model, planner: p.task === 'song' ? c.music.planner : null, threads: c.threads, output: tools.dir, task: p.task, seeds: p.seeds, song: p.song };
    if (p.source) order.source = await audioOf(p.source);
    if (p.reference) order.reference = await audioOf(p.reference);
    if (p.task === 'cover') order.strength = p.strength;
    if (p.task === 'repaint') Object.assign(order, { start: p.start, end: p.end });
    const file = join(tools.dir, 'pedido.json');
    await writeFile(file, JSON.stringify(order));
    const r = await tools.command(c.music.python, [c.music.worker, file], { cwd: c.music.project, ...(c.music.packages && { env: { PYTHONPATH: c.music.packages } }) });
    if (!r?.ok) throw Object.assign(new Error(r?.error ?? 'El generador no devolvió ningún audio.'), { code: r?.code });
    return r.takes.map((t) => ({ file: t.file.replace(/\.wav$/, ''), seed: t.seed, took: t.seconds }));
  }

  /** The older launcher: one take per run, it takes the card's lock by itself. */
  async function sketches(c, p, tools) {
    if (p.task !== 'song') throw new Error('Para esto hace falta el generador completo. Ejecuta «node scripts/setup-engine.mjs».');
    const out = [];
    for (const [i, seed] of p.seeds.entries()) {
      tools.note({ step: `Toma ${i + 1} de ${p.seeds.length}`, take: i + 1, of: p.seeds.length, fraction: i / p.seeds.length });
      const folder = join(c.music.output, `${Date.now()}-${randomUUID().slice(0, 6)}`, 'segments');
      const args = ['-NoProfile', '-File', c.music.launcher, '-Caption', p.song.caption, '-Seconds', String(Math.min(120, Math.round(p.song.seconds))), '-Seed', String(seed), '-Bpm', String(p.song.bpm), '-Key', p.song.keyscale, '-WorkOutput', folder];
      if (!p.song.instrumental) {
        const file = join(tools.dir, 'letra.txt');
        await writeFile(file, p.song.lyrics);
        args.push('-LyricsFile', file, '-Language', p.song.language);
      }
      const raw = [];
      await tools.command(c.music.shell, args, { onLine: (l) => raw.push(l) });
      const all = raw.join('\n');
      const receipt = JSON.parse(all.slice(all.lastIndexOf('\n{') + 1, all.lastIndexOf('}') + 1));
      if (!receipt.ok || !receipt.files?.length) throw new Error(receipt.error || 'El generador no devolvió ningún audio.');
      await copyFile(receipt.files[0], join(tools.dir, `toma-${i + 1}.wav`));
      out.push({ file: `toma-${i + 1}`, seed, took: Math.round(receipt.gen_s ?? 0) });
    }
    return out;
  }

  const queue = createQueue({
    dir: home, kinds, take: takeLock, release: releaseLock,
    busyWith: async (need) => {
      if (need.lock) await mkdir(join(need.lock, '..'), { recursive: true });
      return probe(need);
    },
    // Not every program looks at the lock. When one loads a text model half way through, both crawl: say so.
    crowd: async (job, way) => {
      if (way.card === false || ['lyrics', 'words'].includes(job.kind)) return null;
      const [other] = await onTheCard();
      return other ? `Otro programa ha cargado ${other} en la tarjeta gráfica y los dos van mucho más lentos. Si tienes prisa, para esto y vuelve a pedirlo cuando termine.` : null;
    },
  });

  // ---------- what the page may ask for ----------

  const sound = (s) => {
    const seconds = num(s?.seconds, 10, 600, 60);
    const key = /^[A-G]#? (major|minor)$/.test(s?.keyscale ?? '') ? s.keyscale : 'C major';
    const sung = !s?.instrumental && Boolean(String(s?.lyrics ?? '').trim());
    return { caption: text(s?.caption, 500) || 'original song', lyrics: sung ? String(s.lyrics).replace(/[<>]/g, '').slice(0, 4000) : text(s?.lyrics, 4000).startsWith('[Instrumental]') ? String(s.lyrics).slice(0, 1000) : '[Instrumental]', instrumental: !sung, bpm: whole(s?.bpm, 30, 300, 120), keyscale: key, meter: '4', language: sung && LANGS.includes(s?.language) ? s.language : 'unknown', seconds, sections: (Array.isArray(s?.sections) ? s.sections : []).slice(0, 60).map((x) => ({ label: text(x?.label, 30), start: num(x?.start, 0, 600, 0), seconds: num(x?.seconds, 0, 600, 0), bars: whole(x?.bars, 1, 400, 4) })) };
  };
  const tone = (s) => ({ bpm: num(s?.bpm, 30, 300, 120), key: whole(s?.key, 0, 11, 0), mode: /^[a-z]{3,20}$/i.test(s?.mode ?? '') ? s.mode : 'aeolian', first: num(s?.first, -1, 30, 0) });

  const orders = {
    async song(p) {
      const task = TASKS.includes(p.task) ? p.task : 'song';
      const song = sound(p.song);
      const keep = whole(p.takes, 1, 6, 3);
      const takes = Math.max(keep, whole(p.tries, 1, 12, keep));
      const first = whole(p.seed, 1, 2 ** 31 - 10, 1 + Math.floor(Math.random() * 1e9));
      const out = { task, song, seeds: Array.from({ length: takes }, (_, i) => first + i * 7919), asked: { bpm: song.bpm, key: whole(p.key, 0, 11, 0), minor: Boolean(p.minor), seconds: song.seconds }, origin: p.origin ? { id: text(p.origin.id, 40), file: text(p.origin.file, 20), how: text(p.origin.how, 20) } : null };
      if (takes > keep) out.keep = keep;
      if (task !== 'song') { await audioOf(p.source); out.source = p.source; }
      if (p.reference) { await audioOf(p.reference); out.reference = p.reference; }
      if (task === 'cover') out.strength = num(p.strength, 0.1, 1, 0.7);
      if (task === 'repaint') {
        out.start = num(p.start, 0, 600, 0);
        out.end = num(p.end, 0, 690, out.start + 10);
        // The model's own guide sets this range.
        if (out.end - out.start < 3 || out.end - out.start > 90) throw Object.assign(new Error('El tramo tiene que durar entre 3 y 90 segundos.'), { status: 400 });
        out.asked.seconds = num(p.total, 3, 690, song.seconds);
      }
      if (task === 'cover') out.asked.seconds = num(p.total, 3, 690, song.seconds);
      return out;
    },
    async stems(p) {
      await audioOf(p.from);
      return { from: p.from, song: tone(p.song) };
    },
    async lyrics(p) {
      const list = (Array.isArray(p.sections) ? p.sections : []).slice(0, 12).map((s) => ({ label: text(s?.label, 40), lines: s?.lines ? whole(s.lines, 2, 12, 4) : undefined, scheme: ['ABAB', 'AABB', 'ABCB'].includes(s?.scheme) ? s.scheme : undefined })).filter((s) => s.label);
      if (!list.length) throw Object.assign(new Error('Elige al menos una sección.'), { status: 400 });
      const melodies = Object.fromEntries(Object.entries(p.melodies ?? {}).slice(0, 12).map(([k, v]) => [text(k, 40), phrasesOf(v)]));
      return { lang: LANGS.includes(p.lang) ? p.lang : 'es', theme: text(p.theme, 400), mood: text(p.mood, 160), view: text(p.view, 160), hook: text(p.hook, 80), syllables: whole(p.syllables, 3, 16, 8), sections: list, melodies, written: lines(p.written), context: p.context ?? null, care: p.care === 'rapido' ? 'rapido' : 'cuidado', model: p.model ? text(p.model, 80) : null };
    },
    async words(p) {
      const what = ['linea', 'rimas', 'sinonimos'].includes(p.what) ? p.what : 'rimas';
      const lang = LANGS.includes(p.lang) ? p.lang : 'es';
      if (what !== 'linea') return { what, lang, word: text(p.word, 60), line: text(p.line, 120), written: lines(p.written) };
      const all = (Array.isArray(p.lines) ? p.lines : []).slice(0, 16).map((l) => text(l, 140)).filter(Boolean);
      const at = whole(p.at, 0, all.length - 1, 0);
      if (!all[at]) throw Object.assign(new Error('Elige un verso.'), { status: 400 });
      return { what, lang, lines: all, at, how: ['otra', 'concreto', 'intimo', 'corto', 'largo', 'rima'].includes(p.how) ? p.how : 'otra', phrases: phrasesOf(p.phrases), chorus: Boolean(p.chorus), written: lines(p.written) };
    },
  };
  const lines = (v) => (Array.isArray(v) ? v : []).slice(0, 40).map((x) => String(x).slice(0, 3000));
  const phrasesOf = (v) => (Array.isArray(v) ? v : []).slice(0, 16).map((f) => ({ notes: whole(f?.notes, 1, 32, 8), strong: (Array.isArray(f?.strong) ? f.strong : []).slice(0, 32).map((x) => Number(Boolean(x))), bar: whole(f?.bar, 0, 64, 0) }));

  return {
    queue,
    close: () => queue.close(),
    async get(req, res, url) {
      const c = await config();
      if (url.pathname === '/__ai/status') {
        const music = await musicKind(c);
        const running = (await queue.list()).find((j) => j.state === 'running');
        return json(res, 200, { music: Boolean(music), full: music === 'full', stems: await isFile(c.stems.demucs ?? c.stems.python ?? ''), hear: await canHear(c), busy: running?.kind ?? null, engine: 1 });
      }
      if (url.pathname === '/__ai/engine') {
        const [gpu, memory, all, test] = await Promise.all([card(), readMemory(), models(), tested()]);
        const words = Object.fromEntries(LANGS.map((l) => { const m = chooseModel(all, l, { tested: test, configured: c.text.model }); return [l, m ? { name: m.name, gb: m.gb } : null]; }));
        return json(res, 200, { card: gpu, cardOff: !c.card, busy: c.card && gpu ? await probe({ card: true, lock: c.lock }) : null, memory, words, models: (all ?? []).map((m) => ({ name: m.name, gb: m.gb })), ollama: all !== null, test: test ? { when: test.when, langs: test.langs } : null, music: { kind: await musicKind(c), model: c.music.model } });
      }
      if (url.pathname === '/__ai/queue') return json(res, 200, { jobs: await queue.list() });
      const id = url.searchParams.get('id') ?? '';
      if (!/^[\w-]{8,40}$/.test(id)) return json(res, 404, { error: 'Ese trabajo ya no existe' });
      const job = await queue.get(id);
      if (!job) return json(res, 404, { error: 'Ese trabajo ya no existe' });
      if (url.pathname === '/__ai/job') {
        const files = job.kind === 'song' ? ['mix'] : STEMS;
        return json(res, 200, { ...job, seconds: Math.round(((job.ended ?? Date.now()) - (job.started ?? job.created)) / 1000), files: job.state === 'done' ? files : null, state: { waiting: 'running', cancelled: 'error' }[job.state] ?? job.state, queued: job.state === 'waiting', error: job.state === 'cancelled' ? 'Cancelado' : job.error });
      }
      if (url.pathname === '/__ai/audio') {
        let file = url.searchParams.get('file') ?? '';
        if (file === 'mix') file = job.result?.takes?.[0]?.file ?? '';
        if (!FILE.test(file)) return json(res, 404, { error: 'Archivo desconocido' });
        const path = join(queue.dirOf(id), `${file}.wav`);
        const info = await stat(path).catch(() => null);
        if (!info) return json(res, 404, { error: 'El audio ya no está' });
        // Parts on request, so that the player can jump inside a long song.
        const range = /^bytes=(\d+)-(\d*)$/.exec(req.headers.range ?? '');
        const from = range ? Math.min(Number(range[1]), info.size - 1) : 0;
        const to = range && range[2] ? Math.min(Number(range[2]), info.size - 1) : info.size - 1;
        res.writeHead(range ? 206 : 200, { 'Content-Type': 'audio/wav', 'Content-Length': to - from + 1, 'Accept-Ranges': 'bytes', 'Cache-Control': 'no-store', ...(range ? { 'Content-Range': `bytes ${from}-${to}/${info.size}` } : {}) });
        return pipeline(createReadStream(path, { start: from, end: to }), res).catch(() => {}); // the page moved on
      }
      return json(res, 404, { error: 'No existe' });
    },
    async post(req, res, url) {
      try {
        if (url.pathname === '/__ai/source') {
          const raw = await body(req, 260 * 1024 * 1024);
          if (raw.toString('latin1', 0, 4) !== 'RIFF') return json(res, 400, { error: 'Solo WAV' });
          await mkdir(sources, { recursive: true });
          const id = randomUUID();
          await writeFile(join(sources, `${id}.wav`), raw);
          return json(res, 200, { source: id });
        }
        const b = JSON.parse((await body(req)).toString('utf8') || '{}');
        if (url.pathname === '/__ai/queue') {
          if (!Object.hasOwn(orders, b.kind)) return json(res, 400, { error: 'Trabajo desconocido' });
          return json(res, 200, await queue.add(b.kind, text(b.title, 90), await orders[b.kind](b.params ?? {}), { parent: b.parent ? text(b.parent, 40) : null, ask: b.ask && typeof b.ask === 'object' ? JSON.parse(JSON.stringify(b.ask).slice(0, 4000)) : null }));
        }
        if (url.pathname === '/__ai/cancel') { const j = await queue.cancel(String(b.id)); return j ? json(res, 200, j) : json(res, 404, { error: 'Ese trabajo ya había terminado' }); }
        if (url.pathname === '/__ai/free') { const c = await config(); return await setAsideOrphan(c.lock) ? json(res, 200, { ok: true }) : json(res, 409, { error: 'La tarjeta la tiene un trabajo que puede seguir vivo. No la toco.' }); }
        if (url.pathname === '/__ai/forget') return json(res, 200, { ok: await queue.forget(String(b.id)) });
        // The two orders of earlier versions of the page.
        if (url.pathname === '/__ai/music') {
          const caption = text(b.caption, 500);
          if (!caption) return json(res, 400, { error: 'Falta la descripción' });
          return json(res, 200, await queue.add('song', caption.slice(0, 60), await orders.song({ task: 'song', takes: 1, seed: b.seed, song: { caption, lyrics: b.lyrics, instrumental: !b.lyrics, bpm: b.bpm, keyscale: b.key, seconds: b.seconds, language: b.lang }, key: ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'].indexOf(String(b.key).split(' ')[0]), minor: /minor/.test(b.key) })));
        }
        if (url.pathname === '/__ai/stems') {
          const src = await queue.get(String(b.id));
          if (src?.kind !== 'song' || src.state !== 'done') return json(res, 404, { error: 'Genera antes el audio' });
          return json(res, 200, await queue.add('stems', src.title, await orders.stems({ from: { id: src.id, file: src.result.takes[0].file }, song: { bpm: src.result.song.bpm } })));
        }
      } catch (e) {
        return json(res, e.status ?? 500, { error: explain(e) });
      }
      return json(res, 404, { error: 'No existe' });
    },
  };
}
