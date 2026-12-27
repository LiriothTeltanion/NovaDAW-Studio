// VST3 plugins for the local edition: list, offline render and live sessions, always through the helper process.
// The page only sends the id of a scanned plugin, numbers and opaque bytes: never a path nor a command.
import { runHelper, scanPlugins, systemFolders, HELPER } from './vst-scan.mjs';
import { spawn } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import { access, mkdir, open, readFile, readdir, rename, rm, stat, statfs, writeFile } from 'node:fs/promises';
import { basename, join, resolve, sep } from 'node:path';
import { pipeline } from 'node:stream/promises';

const MAX_BODY = 700 * 1024 * 1024; // half an hour of stereo float audio
const MAX_STATE = 64 * 1024 * 1024;
const MAX_FRAMES = 48000 * 60 * 30;
const MAX_EVENTS = 200_000;
const MAX_TAIL = 15;
const MAX_SESSIONS = 4;
const MAX_EFFECTS = 4;
const TOGETHER = 2;
const RENDER_TIME = 10 * 60_000;
const MIN_FREE = 1024 ** 3;
const PICTURE_TIME = 75_000;
const MAX_FOLDERS = 8;
const AUDIO = 1;
const JSON_TEXT = 2;
const STATE = 3;
const CRASH = 70; // the helper says so when a plugin takes it down
const exists = (p) => access(p).then(() => true, () => false);
const problem = (code, message) => Object.assign(new Error(message), { code });

/** Body of a request: length of the JSON (uint32), the JSON, the saved sounds (its own, then those of its effects) and the input audio. */
export function splitBody(body) {
  if (body.length < 4) throw problem(400, 'Petición vacía.');
  const n = body.readUInt32LE(0);
  if (n > body.length - 4 || n > 40 * 1024 * 1024) throw problem(400, 'Petición incompleta.');
  const json = JSON.parse(body.subarray(4, 4 + n).toString('utf8'));
  const effects = json.effects ?? [];
  if (!Array.isArray(effects) || effects.length > MAX_EFFECTS) throw problem(400, 'Demasiados efectos.');
  let at = 4 + n;
  const saved = [json, ...effects].map((x) => {
    const size = Number(x?.stateBytes) || 0;
    if (!Number.isInteger(size) || size < 0 || size > MAX_STATE || at + size > body.length) throw problem(400, 'Petición incompleta.');
    return body.subarray(at, at += size);
  });
  return { json, state: saved[0], effects: effects.map((x, i) => ({ plugin: x?.plugin, state: saved[i + 1] })), input: body.subarray(at) };
}

const num = (v, min, max, name) => {
  if (typeof v !== 'number' || !Number.isFinite(v) || v < min || v > max) throw problem(400, `Valor no válido: ${name}.`);
  return v;
};
const whole = (v, min, max, name) => Math.round(num(v, min, max, name));

/** The job as the helper reads it. Every value is checked and written as a number. */
export function jobLines(json) {
  const frames = whole(json.frames, 1, MAX_FRAMES, 'duración');
  const lines = [`rate ${whole(json.rate ?? 48000, 22050, 192000, 'frecuencia')}`, `tempo ${num(json.tempo ?? 120, 20, 400, 'tempo')}`, `frames ${frames}`, `tail ${Math.round(num(json.tail ?? 8, 0, MAX_TAIL, 'cola') * (json.rate ?? 48000))}`];
  const notes = json.notes ?? [];
  if (!Array.isArray(notes) || notes.length > MAX_EVENTS) throw problem(400, 'Demasiadas notas.');
  for (const note of notes) {
    const [from, to, pitch, velocity, cents = 0] = Array.isArray(note) ? note : [];
    const start = whole(from, 0, frames, 'nota');
    lines.push(`note ${start} ${whole(to, start, frames * 2 + 48000 * 60, 'nota')} ${whole(pitch, 0, 127, 'altura')} ${num(velocity, 0, 1, 'fuerza').toFixed(5)} ${num(cents, -120, 120, 'afinación').toFixed(3)}`);
  }
  const cents = json.cents ?? [];
  if (!Array.isArray(cents) || cents.length > MAX_EVENTS) throw problem(400, 'Demasiada expresión.');
  let last = -1;
  for (const point of cents) {
    const [at, value] = Array.isArray(point) ? point : [];
    const frame = whole(at, last + 1, frames * 2 + 48000 * 60, 'expresión');
    last = frame;
    lines.push(`cents ${frame} ${num(value, -2400, 2400, 'expresión').toFixed(2)}`);
  }
  return lines;
}

/** One live order from the page, or null when it is not one. */
export function liveLine(order) {
  const [word, a, b] = Array.isArray(order) ? order : [];
  const int = (v, max) => Number.isInteger(v) && v >= 0 && v <= max;
  if (word === 'on' && int(a, 127) && Number.isFinite(b) && b > 0 && b <= 1) return `on ${a} ${b.toFixed(4)}`;
  if (word === 'off' && int(a, 127)) return `off ${a}`;
  if (word === 'cc' && int(a, 129) && Number.isFinite(b) && b >= 0 && b <= 1) return `cc ${a} ${b.toFixed(4)}`;
  if (['quiet', 'show', 'hide', 'play', 'pause'].includes(word) && a === undefined) return word;
  if (word === 'save' && int(a, 1e9)) return `save ${a}`;
  // The controls of the plugin: all of them, some of them, move one, the words of one that goes by steps.
  if (word === 'params' && a === undefined) return word;
  if (word === 'read' && order.length > 1 && order.length < 200 && order.slice(1).every((id) => int(id, 0xffffffff))) return order.join(' ');
  if (word === 'set' && int(a, 0xffffffff) && Number.isFinite(b) && b >= 0 && b <= 1) return `set ${a} ${b.toFixed(6)}`;
  if (word === 'names' && int(a, 0xffffffff)) return `names ${a}`;
  return null;
}

/** Windows a plugin opens by itself when it wants a licence, an account or an activation. */
export const asksForSetup = (titles) => titles.some((t) => /activat|licen[cs]|sign.?in|log.?in|regist|trial|authori[sz]|serial|activar|licencia|iniciar sesi/i.test(t));

const explain = (text) => {
  if (/could not be loaded/.test(text)) return 'El plugin no aceptó el sonido guardado.';
  if (/LoadLibrary|not found|package/i.test(text)) return 'Windows no pudo abrir el plugin.';
  return 'El plugin no pudo arrancar.';
};

export function vstEngine(root, { helper = join(root, HELPER), folders = systemFolders(), dataDir = join(root, 'data', 'vst'), platform = process.platform } = {}) {
  const cacheFile = join(dataDir, 'plugins.json');
  const settingsFile = join(dataDir, 'settings.json');
  const pictures = join(dataDir, 'pictures'); // they show the makers' own work: they stay on this computer
  const tmp = join(dataDir, 'tmp');
  let plugins = null;
  let scanning = null;
  let progress = null;
  let scanError = null;
  const sessions = new Map();
  let running = 0;
  const waiting = [];
  const cleaned = rm(tmp, { recursive: true, force: true }).catch(() => {}); // what a power cut left behind

  const built = async () => platform === 'win32' && await exists([helper].flat().at(-1));

  /** What the owner decided here: more folders to look in, and plugins that asked to be activated. */
  const settings = readFile(settingsFile, 'utf8').then(JSON.parse).catch(() => ({})).then((x) => ({ folders: Array.isArray(x.folders) ? x.folders.filter((f) => typeof f === 'string') : [], setup: Array.isArray(x.setup) ? x.setup : [], blank: Array.isArray(x.blank) ? x.blank : [], tried: Array.isArray(x.tried) ? x.tried : [], noWindow: Array.isArray(x.noWindow) ? x.noWindow : [] }));
  async function keep() {
    await mkdir(dataDir, { recursive: true });
    await writeFile(`${settingsFile}.tmp`, JSON.stringify(await settings, null, 1));
    await rename(`${settingsFile}.tmp`, settingsFile);
  }

  // ---------- pitch wheel ----------

  const bendsFile = join(dataDir, 'bends.json');
  const bends = readFile(bendsFile, 'utf8').then((x) => new Map(JSON.parse(x))).catch(() => new Map());
  const measuring = new Map();
  let saving = Promise.resolve();
  const bendKey = (plugin, state) => `${plugin.id}|${plugin.version}|${state.length ? createHash('sha256').update(state).digest('hex').slice(0, 24) : ''}`;
  /** How far the wheel goes in this sound. Each sound has its own range, so it is measured once and remembered. */
  async function rangeOf(plugin, state) {
    const key = bendKey(plugin, state);
    const known = await bends;
    if (known.has(key)) return known.get(key);
    if (!measuring.has(key)) measuring.set(key, (async () => {
      const dir = await folder();
      try {
        const text = [...await lay(dir, plugin, { state, input: Buffer.alloc(0) }), 'go', ''].join('\n');
        const said = (await runHelper(helper, ['bend'], { time: PICTURE_TIME, input: text })).lines.find((l) => l.type === 'bend');
        if (!said) return { up: 0, down: 0 }; // then the whole slide is made on its audio
        const range = { up: Number(said.up) || 0, down: Number(said.down) || 0 };
        known.set(key, range);
        while (known.size > 2000) known.delete(known.keys().next().value);
        saving = saving.then(async () => { await writeFile(`${bendsFile}.tmp`, JSON.stringify([...known])); await rename(`${bendsFile}.tmp`, bendsFile); }).catch(() => {});
        return range;
      } finally {
        measuring.delete(key);
        await rm(dir, { recursive: true, force: true, maxRetries: 5 }).catch(() => {});
      }
    })());
    return measuring.get(key);
  }

  function scan(again = false) {
    scanning ??= settings.then((own) => scanPlugins({ helper, folders: [...folders, ...own.folders], cacheFile, again, onStep: (x) => { progress = x; } }))
      .then((list) => { plugins = list; scanError = null; tryWindows(); }, (err) => { scanError = err.message; })
      .finally(() => { scanning = null; progress = null; });
    return scanning;
  }

  async function status() {
    const available = await built();
    if (available && !plugins && !scanning && !scanError) scan();
    const own = await settings;
    const taken = new Set(await readdir(pictures).catch(() => []));
    return {
      supported: platform === 'win32', available, scanning: scanning ? progress ?? { done: 0, total: 0, name: '' } : null, error: scanError,
      folders: own.folders,
      plugins: (plugins ?? []).filter((p) => p.id).map((p) => {
        const { id, name, vendor, version, kind, categories, detail, load } = p;
        const mark = pictureName(p);
        return { id, name, vendor, version, kind, categories, status: own.setup.includes(mark) ? 'setup' : p.status, noWindow: own.noWindow.includes(mark), detail, load, picture: taken.has(pictureName(p)) ? pictureName(p) : null, noPicture: own.blank.includes(pictureName(p)) };
      }),
      broken: (plugins ?? []).filter((p) => !p.id).map(({ name, status: state, detail }) => ({ name, status: state, detail })),
    };
  }

  async function find(id) {
    if (typeof id !== 'string' || !/^[0-9A-F]{32}$/.test(id)) throw problem(400, 'Plugin no válido.');
    if (!await built()) throw problem(503, 'El ayudante de VST no está construido.');
    if (!plugins) await scan();
    const found = plugins?.find((p) => p.id === id);
    if (!found) throw problem(404, 'Falta este plugin en este PC.');
    return found;
  }

  async function folder() {
    await cleaned;
    await mkdir(tmp, { recursive: true });
    const disk = await statfs(tmp);
    if (disk.bavail * disk.bsize < MIN_FREE) throw problem(507, 'Queda menos de 1 GB libre en el disco.');
    const dir = join(tmp, randomUUID());
    await mkdir(dir);
    return dir;
  }

  /** Files of one job and the lines that name them. */
  async function lay(dir, plugin, { state, input }) {
    const lines = [`module ${plugin.path.split(sep).join('/')}`, `class ${plugin.id}`];
    if (state.length) { await writeFile(join(dir, 'state'), state); lines.push(`state ${join(dir, 'state')}`); }
    if (input.length) {
      if (input.length % 8) throw problem(400, 'Audio no válido.');
      await writeFile(join(dir, 'input'), input);
      lines.push(`input ${join(dir, 'input')}`);
    }
    return lines;
  }

  const turn = () => new Promise((go) => { waiting.push(go); next(); });
  const next = () => { while (running < TOGETHER && waiting.length) { running++; waiting.shift()(); } };

  /** Offline render: the answer is the WAV. When the page gives up, the helper stops. */
  async function render(req, res, body) {
    const { json, state, input } = splitBody(body);
    const plugin = await find(json.plugin);
    const lines = jobLines(json);
    const job = { gone: false, child: null };
    res.on('close', () => { if (!res.writableFinished) { job.gone = true; job.child?.kill(); } });
    await turn();
    let dir = null;
    try {
      if (job.gone) return;
      dir = await folder();
      const output = join(dir, 'output.wav');
      const range = json.cents?.length ? await rangeOf(plugin, state) : null;
      const text = [...await lay(dir, plugin, { state, input }), `output ${output}`, ...lines, ...(range ? [`up ${range.up}`, `down ${range.down}`] : []), 'go', ''].join('\n');
      let r;
      for (let i = 0; i < 2 && !job.gone; i++) {
        r = await runHelper(helper, ['render'], { time: RENDER_TIME, input: text, job });
        if (r.lines.some((l) => l.type === 'done' || l.type === 'error') || r.late) break; // only a crash deserves a second try
      }
      if (job.gone) return;
      const done = r.lines.find((l) => l.type === 'done');
      if (!done) throw problem(502, r.late ? 'El plugin tardó demasiado.' : r.lines.some((l) => l.type === 'error') ? explain(r.lines.find((l) => l.type === 'error').error) : 'El plugin se cerró solo dos veces.');
      const { size } = await stat(output);
      const { type, windows, ...facts } = done;
      res.writeHead(200, { 'Content-Type': 'audio/wav', 'Content-Length': size, 'Cache-Control': 'no-store', 'X-Nova-Vst': JSON.stringify({ ...facts, ...(range ? { range } : {}) }) });
      const file = await open(output);
      // The page may leave halfway: the file is closed all the same, or Node would stop the whole server later.
      try { await pipeline(file.createReadStream(), res).catch(() => {}); } finally { await file.close().catch(() => {}); }
    } finally {
      running--;
      next();
      if (dir) await rm(dir, { recursive: true, force: true, maxRetries: 5 }).catch(() => {});
    }
  }

  // ---------- windows that close by themselves ----------

  /** Remember that a window takes its plugin down, so that nobody opens it again: its controls are offered instead. */
  async function noWindow(plugin) {
    const own = await settings;
    if (own.noWindow.includes(pictureName(plugin))) return;
    own.noWindow.push(pictureName(plugin));
    await keep();
  }
  /** Plugins without a picture and nobody knows why: look once, out of sight, whether their window stays open. */
  async function tryWindows() {
    const own = await settings;
    for (const plugin of plugins.filter((p) => p.id && own.blank.includes(pictureName(p)) && !own.tried.includes(pictureName(p)))) {
      taking = taking.then(async () => {
        const dir = await folder();
        const input = [...await lay(dir, plugin, { state: Buffer.alloc(0), input: Buffer.alloc(0) }), 'trial 1', 'go', ''].join('\n');
        const r = await runHelper(helper, ['picture', 'aside'], { time: PICTURE_TIME, input });
        own.tried.push(pictureName(plugin));
        await keep();
        if (r.code === CRASH) await noWindow(plugin);
        await rm(dir, { recursive: true, force: true, maxRetries: 5 });
      }).catch(() => {});
    }
  }

  // ---------- pictures ----------

  let taking = Promise.resolve();
  const pictureName = (p) => `${p.id}-${String(p.version).replace(/[^\w.]/g, '').slice(0, 24)}.png`;

  /** Open the plugin where nobody sees it, take one picture and close it. One at a time. */
  async function takePicture(req, res, json) {
    const plugin = await find(json.plugin);
    const name = pictureName(plugin);
    const job = { gone: false, child: null };
    res.on('close', () => { if (!res.writableFinished) { job.gone = true; job.child?.kill(); } });
    const mine = taking.then(async () => {
      if (job.gone) return null;
      const dir = await folder();
      try {
        const output = join(dir, 'picture.png');
        const text = [...await lay(dir, plugin, { state: [], input: [] }), `output ${output}`, 'width 560'];
        let crashed = false;
        const shoot = async (limit, ...way) => {
          const r = await runHelper(helper, ['picture', ...way], { time: PICTURE_TIME, job, input: [...text, `limit ${limit}`, 'go', ''].join('\n') });
          crashed = r.code === CRASH;
          return r.lines.find((l) => l.type === 'picture');
        };
        // First on a desktop nobody sees. Editors drawn by the graphics card stay empty there: they get a second try on the real one, cloaked.
        let said = await shoot(8);
        const setup = asksForSetup(said?.windows ?? []);
        if (!said?.ok && !setup && !job.gone) said = await shoot(14, 'aside');
        if (job.gone) return null;
        if (crashed) await noWindow(plugin);
        const own = await settings;
        if (crashed && !own.tried.includes(name)) own.tried.push(name);
        // What it asks for and what could not be seen are remembered, so that opening the gallery does not try it every time.
        for (const [list, yes] of [['setup', setup], ['blank', !said?.ok]]) {
          if (yes === own[list].includes(name)) continue;
          own[list] = yes ? [...own[list], name] : own[list].filter((x) => x !== name);
          await keep();
        }
        if (!said?.ok) {
          if (!crashed && !setup) tryWindows(); // it may still close by itself a little later
          return { picture: null, setup, noWindow: crashed };
        }
        await mkdir(pictures, { recursive: true });
        await rename(output, join(pictures, name));
        return { picture: name, setup };
      } finally {
        await rm(dir, { recursive: true, force: true, maxRetries: 5 }).catch(() => {});
      }
    });
    taking = mine.catch(() => {});
    const done = await mine;
    if (done) json200(res, done);
  }

  async function showPicture(res, name) {
    if (!/^[0-9A-F]{32}-[\w.]{0,24}\.png$/.test(name)) return res.writeHead(404).end('Not found');
    const data = await readFile(join(pictures, name)).catch(() => null);
    if (!data) return res.writeHead(404).end('Not found');
    res.writeHead(200, { 'Content-Type': 'image/png', 'Content-Length': data.length, 'Cache-Control': 'private, max-age=60' }).end(data);
  }

  // ---------- folders ----------

  /** Windows asks for the folder in its own window: the page never sends a path. */
  async function addFolder(res) {
    if (!await built()) throw problem(503, 'El ayudante de VST no está construido.');
    const own = await settings;
    if (own.folders.length >= MAX_FOLDERS) throw problem(409, 'Ya hay ocho carpetas añadidas.');
    const r = await runHelper(helper, ['folder'], { time: 10 * 60_000 });
    const path = r.lines.find((l) => l.type === 'folder')?.path;
    if (path) {
      const full = resolve(path);
      if (full.startsWith('\\\\')) throw problem(400, 'Elige una carpeta de este PC, no de la red.');
      if (![...folders, ...own.folders].some((f) => resolve(f).toLowerCase() === full.toLowerCase())) {
        own.folders.push(full);
        await keep();
        await scanning;
        scan();
      }
    }
    return json200(res, { ...await status(), added: path ? basename(path) : null });
  }
  async function dropFolder(res, json) {
    const own = await settings;
    if (!Number.isInteger(json.index) || !own.folders[json.index]) throw problem(400, 'Carpeta no válida.');
    own.folders.splice(json.index, 1);
    await keep();
    await scanning;
    scan();
    return json200(res, await status());
  }

  // ---------- live sessions ----------

  const frame = (type, data) => {
    const head = Buffer.alloc(8);
    head.writeUInt32LE(type, 0);
    head.writeUInt32LE(data.length, 4);
    return [head, data];
  };
  function send(session, type, data) {
    const { res } = session;
    if (!res) { if (type !== AUDIO || session.feed) session.kept.push([type, data]); return; } // in a stream every sample counts: the page measures its trip with them
    if (type === AUDIO && res.writableLength > 256 * 1024) return; // the page is not listening: do not pile up audio
    for (const part of frame(type, data)) res.write(part);
  }
  const tell = (session, value) => send(session, JSON_TEXT, Buffer.from(JSON.stringify(value)));

  async function live(req, res, body) {
    const { json, state, effects, input } = splitBody(body);
    const plugin = await find(json.plugin);
    const after = await Promise.all(effects.map(async (x) => ({ plugin: await find(x.plugin), state: x.state })));
    const rate = whole(json.rate ?? 48000, 22050, 192000, 'frecuencia');
    const tempo = num(json.tempo ?? 120, 20, 400, 'tempo');
    if (sessions.size >= MAX_SESSIONS) throw problem(429, 'Ya hay cuatro plugins abiertos. Cierra una ventana y vuelve a probar.');
    const dir = await folder();
    const saved = join(dir, 'saved');
    const more = [];
    for (const [i, x] of after.entries()) {
      const own = join(dir, `fx${i}`);
      await mkdir(own);
      more.push(...(await lay(own, x.plugin, { state: x.state, input: Buffer.alloc(0) })).map((line) => `fx${i}${line}`));
    }
    const lines = [...await lay(dir, plugin, { state, input }), ...more, ...(json.stream ? ['stream 1'] : []), `save ${saved}`, `rate ${rate}`, `tempo ${tempo}`, `window ${json.window ? 1 : 0}`, `title ${plugin.name} · Nova DAW`, 'go', ''];
    const [file, ...first] = [helper].flat();
    const child = spawn(file, [...first, 'live'], { windowsHide: true, stdio: ['pipe', 'pipe', 'ignore', 'pipe', ...(json.stream ? ['pipe'] : [])] });
    const session = { id: randomUUID(), child, dir, feed: child.stdio[4] ?? null, showing: Boolean(json.window), res: null, kept: [], over: false };
    sessions.set(session.id, session);
    child.stdin.on('error', () => {});
    child.stdin.write(lines.join('\n'));
    session.feed?.on('error', () => {});
    child.stdio[3].on('data', (d) => send(session, AUDIO, d)).on('error', () => {});
    let rest = '';
    let order = Promise.resolve();
    child.stdout.setEncoding('utf8').on('data', (d) => {
      const parts = (rest + d).split('\n');
      rest = parts.pop().slice(-1e6);
      for (const text of parts) {
        let line;
        try { line = JSON.parse(text); } catch { continue; }
        order = order.then(async () => {
          if (line.type === 'state' && line.ok) {
            const bytes = await readFile(saved).catch(() => null);
            if (bytes?.length && bytes.length <= MAX_STATE) send(session, STATE, bytes);
          }
          if (line.type === 'error') line.error = explain(String(line.error));
          if (line.type === 'window') session.showing = false; // it opened, or it said that it cannot
          if (line.type === 'open' && plugin.kind === 'instrument') rangeOf(plugin, state).then((range) => { if (!session.over) tell(session, { type: 'bend', ...range }); }, () => {});
          tell(session, line);
        });
      }
    });
    const end = (code) => {
      if (session.over) return;
      session.over = true;
      order.then(async () => {
        if (session.showing && code === CRASH) await noWindow(plugin).catch(() => {});
        tell(session, { type: 'ended', clean: code === 0, ...(session.showing && code === CRASH ? { noWindow: true } : {}) });
        session.res?.end();
        clearTimeout(session.alone);
        if (session.res || code !== 0) sessions.delete(session.id);
        else setTimeout(() => sessions.delete(session.id), 5000);
        await rm(dir, { recursive: true, force: true, maxRetries: 5 }).catch(() => {});
      });
    };
    child.on('error', () => end(-1));
    child.on('close', end);
    session.alone = setTimeout(() => { if (!session.res) quit(session); }, 15_000);
    return json200(res, { session: session.id });
  }

  function quit(session) {
    session.child.stdin.end('quit\n');
    session.feed?.end();
    setTimeout(() => { if (!session.over) session.child.kill(); }, 8000).unref();
  }

  function stream(res, id) {
    const session = sessions.get(id);
    if (!session || session.res) return res.writeHead(404).end('Not found');
    clearTimeout(session.alone);
    res.writeHead(200, { 'Content-Type': 'application/octet-stream', 'Cache-Control': 'no-store', 'X-Accel-Buffering': 'no' });
    res.socket?.setNoDelay(true);
    session.res = res;
    for (const [type, data] of session.kept.splice(0)) send(session, type, data);
    if (session.over) return res.end();
    res.on('close', () => { if (!session.over) quit(session); }); // the page is gone
  }

  async function orders(res, id, body) {
    const session = sessions.get(id);
    if (!session || session.over) throw problem(410, 'El plugin ya no está abierto.');
    const list = JSON.parse(body.toString('utf8'));
    if (!Array.isArray(list) || list.length > 256) throw problem(400, 'Orden no válida.');
    if (list.some((o) => o?.[0] === 'quit')) quit(session);
    else {
      const lines = list.map(liveLine);
      if (lines.includes(null)) throw problem(400, 'Orden no válida.');
      if (lines.includes('show')) session.showing = true;
      session.child.stdin.write(`${lines.join('\n')}\n`);
    }
    return json200(res, { ok: true });
  }

  /** Audio of the page for an effect that is played live. */
  function feed(res, id, body) {
    const session = sessions.get(id);
    if (!session?.feed || session.over) throw problem(410, 'El plugin ya no está abierto.');
    if (body.length % 8) throw problem(400, 'Audio no válido.');
    if (session.feed.writableLength < 512 * 1024) session.feed.write(body); // a busy plugin loses audio instead of falling behind
    return res.writeHead(204).end();
  }

  // ---------- http ----------

  const json200 = (res, value) => res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }).end(JSON.stringify(value));

  async function read(req, max) {
    if (Number(req.headers['content-length']) > max) throw problem(413, 'Demasiado grande.');
    const chunks = [];
    let size = 0;
    for await (const chunk of req) {
      size += chunk.length;
      if (size > max) throw problem(413, 'Demasiado grande.');
      chunks.push(chunk);
    }
    return Buffer.concat(chunks);
  }

  const guard = async (res, work) => {
    try { await work(); } catch (err) {
      if (res.headersSent) return res.destroy();
      res.writeHead(Number.isInteger(err.code) ? err.code : 500, { 'Content-Type': 'application/json' }).end(JSON.stringify({ error: Number.isInteger(err.code) ? err.message : 'No se pudo completar.' }));
    }
  };

  return {
    get: (req, res, url) => guard(res, async () => {
      if (url.pathname === '/__vst/plugins') return json200(res, await status());
      if (url.pathname === '/__vst/picture') return showPicture(res, url.searchParams.get('name') ?? '');
      if (url.pathname === '/__vst/stream') return stream(res, url.searchParams.get('session') ?? '');
      res.writeHead(404).end('Not found');
    }),
    post: (req, res, url) => guard(res, async () => {
      if (url.pathname === '/__vst/scan') {
        await read(req, 1024);
        if (!await built()) throw problem(503, 'El ayudante de VST no está construido.');
        scan(true);
        return json200(res, await status());
      }
      if (url.pathname === '/__vst/picture') return takePicture(req, res, JSON.parse((await read(req, 1024)).toString('utf8')));
      if (url.pathname === '/__vst/folder') { await read(req, 1024); return addFolder(res); }
      if (url.pathname === '/__vst/folder/remove') return dropFolder(res, JSON.parse((await read(req, 1024)).toString('utf8')));
      if (url.pathname === '/__vst/render') return render(req, res, await read(req, MAX_BODY));
      if (url.pathname === '/__vst/live') return live(req, res, await read(req, MAX_BODY));
      if (url.pathname === '/__vst/feed') return feed(res, url.searchParams.get('session') ?? '', await read(req, 1024 * 1024));
      if (url.pathname === '/__vst/send') return orders(res, url.searchParams.get('session') ?? '', await read(req, 64 * 1024));
      res.writeHead(404).end('Not found');
    }),
    /** Close every plugin (tests and shutdown). */
    close: () => Promise.all([...sessions.values()].map((s) => new Promise((done) => { if (s.over) return done(); s.child.on('close', done); quit(s); }))),
  };
}
