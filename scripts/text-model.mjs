// The language model of this computer (Ollama), used from the server so that a lyric survives closing the page.
import { cpus } from 'node:os';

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
 * @param {{ model: string, cpu?: boolean, threads?: number, signal?: AbortSignal, onText?: (n: number) => void }} o
 */
export function speaker({ model, cpu = false, threads = politeThreads(), context = 6144, signal, onText = () => {}, seed = null }) {
  let turn = 0;
  const stats = { answers: 0, tokens: 0, seconds: 0, failed: 0 };
  const once = async ({ prompt, format, tokens = 500, temperature = 1 }) => {
    const options = { temperature, num_predict: tokens, num_ctx: context, seed: seed === null ? Math.floor(Math.random() * 1e9) : seed + turn++, ...(cpu ? { num_gpu: 0, num_thread: threads, use_mmap: true } : {}) };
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
    }
    return JSON.parse(text);
  };
  const ask = async (q) => {
    try { return await once(q); } catch (e) {
      if (signal?.aborted || !(e instanceof SyntaxError)) throw e;
      stats.failed++; // the answer was cut in the middle: one more try with more room
      return once({ ...q, tokens: Math.round((q.tokens ?? 500) * 1.8) });
    }
  };
  ask.stats = stats;
  return ask;
}

/** Take the model out of memory at once: the card is needed for something else. */
export const unload = (model) => fetch(`${HOST}/api/generate`, { method: 'POST', body: JSON.stringify({ model, keep_alive: 0 }), signal: AbortSignal.timeout(5000) }).catch(() => {});
