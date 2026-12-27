// Local AI: lyrics from a language model (Ollama) and audio from the generators behind this app's own server. Nothing leaves the computer.
import { SINGLE_FILE } from './assets.js';
import { LOCAL_SERVER } from './runtime.js';
import { countSyllables } from './lyrics.js';
import { KEY_LETTERS, MODES } from './theory.js';
import { ollama } from './ollama.js';

/** English tags the audio model understands, by family. */
const TAGS = {
  metal: 'heavy distorted electric guitars, tight double kick drums, powerful bass', rock: 'electric guitars, live drum kit, bass guitar', synthwave: 'analog synthesizers, gated snare, arpeggiated bass, neon night mood',
  pop: 'polished pop production, catchy hook, clean drums', hiphop: '808 bass, crisp hi-hats, sparse melody', latin: 'latin percussion, warm bass, danceable groove', reggae: 'offbeat skank guitar, deep dub bass, organ bubble',
  house: 'four on the floor kick, offbeat hi-hats, rolling bassline', techno: 'driving kick, hypnotic synth pattern, industrial textures', dnb: 'fast breakbeats, deep reese bass', soul: 'electric piano, groovy bass, live drums, warm brass',
  mundo: 'acoustic instruments, hand percussion, traditional feel', ambient: 'slow evolving pads, cinematic textures, soft piano',
};
const ENGLISH = { 'Reggaetón romántico': 'romantic reggaeton', 'Cumbia electrónica': 'electronic cumbia', 'Rock israelí': 'Israeli rock', 'Pop mizrají': 'mizrahi pop', 'Rock clásico': 'classic rock', Balada: 'piano ballad', 'Pop de radio': 'mainstream pop', 'Pop coreano': 'k-pop', 'Pop surrealista': 'quirky indie pop', 'Góspel': 'gospel', 'Cinematográfico': 'cinematic orchestral', 'Reguetón': 'reggaeton', 'Metal gótico': 'gothic metal', 'Metal industrial': 'industrial metal', 'Rock alternativo': 'alternative rock', 'Alt-pop con rap': 'alternative pop with rap verses', 'Indie surreal': 'quirky indie pop', 'Emo-rap melódico': 'melodic emo rap', 'Metalcore y djent': 'djent metalcore', 'House y techno': 'house and techno', 'Ambient y cine': 'cinematic ambient' };

export const audioKey = (p) => `${KEY_LETTERS[p.key]} ${MODES[p.mode].steps[2] === 4 ? 'major' : 'minor'}`;
export const captionFor = (style) => `${ENGLISH[style.name] ?? style.name}, ${TAGS[style.family] ?? TAGS.pop}, original song, high quality studio recording`;

async function call(path, body) {
  if (SINGLE_FILE || !LOCAL_SERVER) throw new Error('Para generar audio con modelos necesitas el servidor local de Nova DAW.');
  let res;
  try {
    res = await fetch(`/__ai/${path}`, body ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : {});
  } catch {
    throw new Error('La app no encuentra su servidor local.');
  }
  const data = await res.json().catch(() => null);
  if (!data) throw new Error('Este servidor no tiene motores de IA.');
  if (!res.ok) throw new Error(data.error ?? `error ${res.status}`);
  return data;
}

/** Which engines this computer has. Never throws: without them the rest of the app works the same. */
export async function engines() {
  const [local, text] = await Promise.all([call('status').catch(() => ({ music: false, stems: false, busy: null })), ollama.available()]);
  return { ...local, text };
}
export const makeMusic = (body) => call('music', body);
export const splitStems = (id) => call('stems', { id });
export const jobState = (id) => call(`job?id=${encodeURIComponent(id)}`);
export async function jobAudio(id, file, name) {
  if (!LOCAL_SERVER) throw new Error('Abre el estudio local para recuperar este audio.');
  const res = await fetch(`/__ai/audio?id=${encodeURIComponent(id)}&file=${file}`);
  if (!res.ok) throw new Error('El audio ya no está disponible.');
  return new File([await res.blob()], `${name}.wav`, { type: 'audio/wav' });
}

const LANG = { es: 'español', en: 'inglés', he: 'hebreo' };
/** One section of lyrics. The syllable count is measured here, never trusted to the model. */
export async function writeLyrics({ section, lang, lines, syllables, theme, mood, context = '' }, signal) {
  const prompt = `Escribe la letra original de la sección «${section}» de una canción, en ${LANG[lang]}.
Tema: ${theme || 'libre, algo concreto y cotidiano'}. Tono: ${mood || 'libre'}.
${lines} versos de unas ${syllables} sílabas cada uno, con rima natural en versos alternos. Imágenes concretas, sin tópicos ni frases hechas. ${section === 'Coro' ? 'Es el estribillo: que se pueda cantar a la primera y repita una frase.' : ''}
No menciones artistas ni canciones reales, ni copies letras existentes.${context ? `\nLo que ya está escrito (mantén la historia, no lo repitas):\n${context.slice(0, 900)}` : ''}`;
  const format = { type: 'object', required: ['lines'], properties: { lines: { type: 'array', minItems: lines, maxItems: lines, items: { type: 'string', maxLength: 90 } } } };
  const raw = await ollama.ask({ prompt, format, tokens: 700, signal });
  const out = (raw.lines ?? []).map((l) => String(l).replace(/[<>]/g, '').replace(/^\s*[-–•\d.]+\s*/, '').trim()).filter(Boolean).slice(0, lines);
  if (out.length < 2) throw new Error('la respuesta llegó incompleta');
  return out.map((text) => ({ text, syllables: countSyllables(text, lang) }));
}
