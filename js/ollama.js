// Optional: one more idea from the language model that runs on this same computer (Ollama). Nothing leaves the machine.
import { TEMPLATES } from './templates.js';
import { MODES } from './theory.js';
import { clamp } from './util.js';
import { LOCAL_SERVER } from './runtime.js';

const HOST = 'http://127.0.0.1:11434';
const PREFERRED = ['gemma4:e4b-it-qat-16k', 'gemma4'];

async function pickModel(signal) {
  if (!LOCAL_SERVER) return undefined;
  const { models = [] } = await (await fetch(`${HOST}/api/tags`, { signal })).json();
  const names = models.map((m) => m.name).filter((n) => !/embed|vision-only|whisper/i.test(n));
  return PREFERRED.map((x) => names.find((n) => n.startsWith(x))).find(Boolean) ?? names[0];
}

export const ollama = {
  available: () => pickModel(AbortSignal.timeout(2500)).then((m) => m ?? null, () => null),
  /** One JSON answer. The model leaves the memory soon after, since the same card also draws and makes audio. */
  async ask({ prompt, format, tokens = 500, temperature = 1, signal = AbortSignal.timeout(180000) }) {
    const model = await pickModel(signal);
    if (!model) throw new Error('no hay ningún modelo instalado');
    const res = await fetch(`${HOST}/api/generate`, { method: 'POST', signal, body: JSON.stringify({ model, prompt, format, stream: false, think: false, keep_alive: '2m', options: { temperature, num_predict: tokens, seed: Math.floor(Math.random() * 1e9) } }) });
    if (!res.ok) throw new Error(`el modelo respondió ${res.status}`);
    return JSON.parse((await res.json()).response);
  },
};

/** @returns {Promise<object>} an idea with the same fields as js/ideas.js, checked before it is shown */
export async function askIdea(styleId, hint = '') {
  const tpl = TEMPLATES.find((t) => t.id === styleId) ?? TEMPLATES[0];
  const str = (maxLength) => ({ type: 'string', maxLength });
  const format = { type: 'object', required: ['title', 'pitch', 'hook', 'twist', 'bpm', 'mode'], properties: { title: str(50), pitch: str(180), hook: str(110), twist: str(150), bpm: { type: 'integer' }, mode: { type: 'string', enum: Object.keys(MODES) } } };
  const prompt = `Eres letrista. Escribe en español UNA idea original para una canción de estilo «${tpl.name}» (${tpl.desc}).${hint ? ` Pista del autor: ${hint.slice(0, 200)}.` : ''}
Una escena concreta y cotidiana con un giro, nada de tópicos (ni neones, ni corazones rotos, ni volar). No menciones artistas ni canciones reales.
title: título corto. pitch: la historia en una frase. hook: dos versos cantables que rimen, separados por un salto de línea. twist: un truco de producción posible en casa. bpm: cerca de ${tpl.bpm}. mode: una escala que pegue.`;
  const raw = await ollama.ask({ prompt, format, temperature: 1.05 });
  const text = (v, n) => String(v ?? '').replace(/[<>]/g, '').trim().slice(0, n);
  const idea = { style: tpl.id, title: text(raw.title, 60), pitch: text(raw.pitch, 200), hook: text(raw.hook, 140).replace(/\s*\/\s*/g, '\n'), twist: text(raw.twist, 170), bpm: Math.round(clamp(raw.bpm, tpl.bpm - 25, tpl.bpm + 25, tpl.bpm)), key: Math.floor(Math.random() * 12), mode: MODES[raw.mode] ? raw.mode : tpl.mode, fresh: true };
  if (!idea.title || !idea.hook) throw new Error('la respuesta llegó incompleta');
  return idea;
}
