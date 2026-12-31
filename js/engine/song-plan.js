// From the open project to an order the music model understands: sections, words, tempo, key and length.
import { KEY_LETTERS, MODES } from '../theory.js';
import { pageFor, sectionKey } from '../lyrics.js';
import { songSteps, STEPS_PER_BAR } from '../project.js';
import { stepSeconds } from '../util.js';
import { normalizeContext } from './context.js';

export const LIMITS = { least: 10, most: 600, caption: 500, lyrics: 4000, repaint: [3, 90] };
export const isMinor = (mode) => MODES[mode].steps[2] === 3;

const TAGS = { intro: 'Intro', verso: 'Verse', pre: 'Pre-Chorus', coro: 'Chorus', puente: 'Bridge', drop: 'Drop', breakdown: 'Breakdown', final: 'Outro', solo: 'Solo' };
export function tagOf(label) {
  const key = sectionKey(label);
  return TAGS[key] ?? Object.entries(TAGS).find(([k]) => key.startsWith(k))?.[1] ?? 'Verse';
}

/** The song's sections in order. An empty arrangement gets a common shape at the project's tempo. */
export function sectionsOf(p) {
  if (p.sections.length && songSteps(p)) return [...p.sections].sort((a, b) => a.start - b.start).map((s) => ({ label: s.label, bars: Math.max(1, Math.round(s.length / STEPS_PER_BAR)) }));
  return [['Intro', 4], ['Verso', 8], ['Coro', 8], ['Verso 2', 8], ['Coro', 8], ['Puente', 4], ['Coro', 8], ['Outro', 4]].map(([label, bars]) => ({ label, bars }));
}

/**
 * @param {object} p project
 * @param {{ caption: string, sing?: boolean, sections?: object[], pages?: object[], lang?: string, context?: object, voice?: string }} o
 */
export function songOrder(p, { caption, sing = false, sections = sectionsOf(p), pages = p.lyricBook, lang = null, context = null, voice = '' }) {
  const bars = sections.reduce((s, x) => s + x.bars, 0);
  const bar = STEPS_PER_BAR * stepSeconds(p.bpm);
  const used = pages.filter((l) => l.text.trim());
  const singing = sing && used.length > 0;
  // A choice of sections remembers its place (`i`) in the whole song: the second verse alone still sings its own words.
  const whole = sections.every((s) => Number.isInteger(s.i)) ? sectionsOf(p).map((s) => s.label) : null;
  const wordsOf = sections.map((s, n) => pageFor(used, whole ?? sections.map((x) => x.label), whole ? s.i : n)?.text.trim() ?? '');
  let at = 0;
  const map = sections.map((s) => { const x = { label: s.label, bars: s.bars, start: at * bar, seconds: s.bars * bar, tag: tagOf(s.label) }; at += s.bars; return x; });
  const seen = {};
  const lyrics = map.map((s, n) => {
    seen[s.tag] = (seen[s.tag] ?? 0) + 1;
    const head = `[${s.tag}${s.tag === 'Verse' ? ` ${seen[s.tag]}` : ''}]`;
    const words = singing ? wordsOf[n] : '';
    return words ? `${head}\n${words}` : head;
  }).join('\n\n');
  const c = normalizeContext(context);
  // Tempo, key and metre travel in their own fields; repeating them in the text confuses the model (its own guide says so).
  const text = [caption, c.english, singing && voice].filter(Boolean).join(', ').replace(/\s+/g, ' ');
  const problems = [];
  const seconds = Math.round(bars * bar * 100) / 100;
  if (seconds > LIMITS.most) problems.push(`La canción dura ${Math.round(seconds / 60)} minutos y el generador llega a 10. Elige menos secciones.`);
  if (seconds < LIMITS.least) problems.push('Hacen falta al menos 10 segundos.');
  if (lyrics.length > LIMITS.lyrics) problems.push('La letra es demasiado larga para una sola canción. Quita alguna sección.');
  if (singing) for (const [at, s] of map.entries()) {
    const n = wordsOf[at].split('\n').filter((l) => l.trim()).length;
    if (n && s.seconds / n < 1.4) problems.push(`En «${s.label}» hay ${n} versos para ${Math.round(s.seconds)} segundos: se cantarán a toda prisa.`);
  }
  return {
    caption: text.slice(0, LIMITS.caption), lyrics: singing ? lyrics : `[Instrumental]\n\n${lyrics}`, instrumental: !singing,
    bpm: Math.round(p.bpm), key: p.key, minor: isMinor(p.mode), keyscale: `${KEY_LETTERS[p.key]} ${isMinor(p.mode) ? 'minor' : 'major'}`, meter: '4',
    language: singing ? lang ?? used[0].lang : 'unknown', seconds: Math.max(LIMITS.least, Math.min(LIMITS.most, seconds)), sections: map, problems,
  };
}
