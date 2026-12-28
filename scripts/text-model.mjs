// The language model of this computer (Ollama), used from the server so that a lyric survives closing the page.
import { execFile, spawn } from 'node:child_process';
import { constants, cpus, setPriority } from 'node:os';

const HOST = process.env.NOVA_OLLAMA ?? 'http://127.0.0.1:11434';

export async function textModels() {
  try {
    const r = await fetch(`${HOST}/api/tags`, { signal: AbortSignal.timeout(2500) });
    const { models = [] } = await r.json();
    return models.filter((m) => !/embed|whisper/i.test(m.name)).map((m) => ({ name: m.name, gb: m.size / 1024 ** 3, params: m.details?.parameter_size ?? '', id: m.digest }));
  } catch { return null; } // no Ollama running
}

/** A few threads only: the sound of the computer goes first. */
export const politeThreads = () => Math.max(2, Math.min(6, Math.floor(cpus().length / 4)));

/**
 * Returns ask({ prompt, format, tokens, temperature }) → object, for the lyric workshop.
 * @param {{ model: string, cpu?: boolean, shared?: boolean, threads?: number, signal?: AbortSignal, onText?: (n: number) => void }} o
 */
export function speaker({ model, cpu = false, shared = false, threads = politeThreads(), context = 6144, signal, onText = () => {}, seed = null }) {
  let turn = 0;
  let quiet = false;
  const stats = { answers: 0, tokens: 0, seconds: 0, failed: 0 };
  const once = async ({ prompt, format, tokens = 500, temperature = 1 }) => {
    // min_p drops the words the model itself finds out of place: most of the nonsense came from there.
    const options = { temperature, min_p: 0.07, top_p: 1, top_k: 0, repeat_penalty: 1, num_predict: tokens, num_ctx: context, seed: seed === null ? Math.floor(Math.random() * 1e9) : seed + turn++, ...(cpu ? { num_gpu: 0, num_thread: threads, use_mmap: true } : shared ? { num_thread: threads } : {}) };
    // Streamed, so that a slow computer never runs into a silent timeout.
    const res = await fetch(`${HOST}/api/generate`, { method: 'POST', signal, body: JSON.stringify({ model, prompt, format, stream: true, think: false, keep_alive: '3m', options }) });
    if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error ?? `el modelo respondió ${res.status}`);
    let text = '';
    let rest = '';
    for await (const chunk of res.body.pipeThrough(new TextDecoderStream())) {
      rest += chunk;
      const lines = rest.split('\n');
      rest = lines.pop();
      for (const l of lines) if (l) {
        const m = JSON.parse(l);
        if (m.error) throw new Error(m.error);
        text += m.response ?? '';
        if (m.done) { stats.answers++; stats.tokens += m.eval_count ?? 0; stats.seconds += (m.total_duration ?? 0) / 1e9; }
      }
      onText(text.length);
      if ((cpu || shared) && !quiet) { quiet = true; stepAside(); }
    }
    return format ? JSON.parse(text) : text;
  };
  const ask = async (q) => {
    try { return await once(q); } catch (e) {
      if (signal?.aborted || !(e instanceof SyntaxError)) throw e;
      stats.failed++; // the answer was cut in the middle: one more try with more room
      return once({ ...q, tokens: Math.round((q.tokens ?? 500) * 1.8) });
    }
  };
  /** How expected each word is after the ones before it. Asks the model only for its word frequencies, never for a verdict. */
  ask.sense = async (line, before, intro) => {
    const words = String(line).trim().split(/\s+/);
    if (words.length < 2) return null;
    let raw = `${intro}\n\n${before.map((l) => `${l}\n`).join('')}${words[0]}`;
    let sum = 0;
    let odd = { word: '', value: 0 };
    for (const w of words.slice(1)) {
      let rest = ` ${w.replace(/[.,;:!?…"»)]+$/, '')}`;
      let value = 0;
      for (let k = 0; k < 4 && rest; k++) {
        const res = await fetch(`${HOST}/api/generate`, { method: 'POST', signal, body: JSON.stringify({ model, raw: true, prompt: raw, stream: false, think: false, logprobs: true, top_logprobs: 20, keep_alive: '3m', options: { temperature: 0, num_predict: 1, num_ctx: context, ...(cpu ? { num_gpu: 0, num_thread: threads, use_mmap: true } : shared ? { num_thread: threads } : {}) } }) });
        const top = res.ok ? (await res.json()).logprobs?.[0]?.top_logprobs ?? [] : [];
        if (!top.length) return null; // an older Ollama, or a model that does not tell
        const hit = top.filter((t) => t.token.trim() && rest.startsWith(t.token)).sort((a, b) => b.token.length - a.token.length)[0];
        value += hit ? hit.logprob : Math.min(-9, top.at(-1).logprob - 1.5);
        raw += hit ? hit.token : rest;
        rest = hit ? rest.slice(hit.token.length) : '';
      }
      raw += rest;
      value = Math.max(-12, value);
      sum += value;
      if (value < odd.value) odd = { word: w.replace(/[^\p{L}\p{M}']/gu, ''), value };
    }
    return { mean: sum / (words.length - 1), word: odd.word };
  };
  ask.stats = stats;
  ask.fast = !cpu; // the card answers ten times sooner: worth asking for more versions
  return ask;
}

let waking = null;
/**
 * Start the copy of Ollama that the installer left, when none is answering. It listens only to this computer and stops
 * with the app. Resolves to true when it answers.
 */
export function wakeOllama({ ollama, models }) {
  if (!ollama || !/^http:\/\/(127\.0\.0\.1|localhost):/.test(HOST)) return Promise.resolve(false);
  waking ??= (async () => {
    const child = spawn(ollama, ['serve'], { windowsHide: true, stdio: 'ignore', env: { ...process.env, OLLAMA_HOST: new URL(HOST).host, ...(models && { OLLAMA_MODELS: models }) } });
    let gone = false;
    child.once('error', () => { gone = true; });
    child.once('exit', () => { gone = true; waking = null; });
    process.once('exit', () => child.kill());
    for (let i = 0; i < 40 && !gone; i++) {
      if (await textModels()) return true;
      await new Promise((r) => { setTimeout(r, 500); });
    }
    waking = null;
    return false;
  })();
  return waking;
}

/** On the processor, the model that Ollama runs for us goes below everything else: it asks for the opposite by default. */
function stepAside() {
  if (process.platform !== 'win32') return;
  execFile('tasklist', ['/FI', 'IMAGENAME eq llama-server.exe', '/FO', 'CSV', '/NH'], { windowsHide: true }, (e, out) => {
    for (const m of String(out ?? '').matchAll(/"llama-server\.exe","(\d+)"/g)) try { setPriority(Number(m[1]), constants.priority.PRIORITY_BELOW_NORMAL); } catch { /* not ours to change */ }
  });
}

/** Take the model out of memory at once: the card is needed for something else. */
export const unload = (model) => fetch(`${HOST}/api/generate`, { method: 'POST', body: JSON.stringify({ model, keep_alive: 0 }), signal: AbortSignal.timeout(5000) }).catch(() => {});

/** The names of the text models that sit on the card right now, whoever loaded them. */
export const onTheCard = () => fetch(`${HOST}/api/ps`, { signal: AbortSignal.timeout(3000) }).then((r) => r.json()).then((j) => (j.models ?? []).filter((m) => m.size_vram > 0).map((m) => m.name)).catch(() => []);
