// The lyric workshop: idea, story, chorus, verses and bridge, one step at a time. A language model proposes several
// versions of each step; the measures in lyric-measure.js choose. The model never grades itself.
import { contextForWords, normalizeContext } from './context.js';
import { inLanguage, measureLyric, measureSong, wornIn, copiedFrom, MEASURES } from './lyric-measure.js';
import { endingOf, hear, loadEnglish, rhymes, wordsOf } from './sounds-of-words.js';
import { rhymesFor, sectionKey } from '../lyrics.js';

/** Different doors into the same subject, so that three ideas are really three. */
const ANGLES = [
  'cuéntalo desde un objeto de la casa que lo ha visto todo', 'empieza por el final y vuelve atrás', 'una sola hora concreta de un día cualquiera',
  'háblale a la persona que no contesta', 'que lo diga quien tiene la culpa', 'una mentira piadosa que se descubre', 'algo que pasa en la calle, visto por la ventana',
  'una lista de cosas pequeñas que lo explican todo', 'una promesa hecha en broma que se cumple', 'el sitio donde ocurrió, ahora con otra gente',
  'la conversación que casi tuvieron', 'un consejo que alguien dio y nadie siguió', 'el último objeto que queda por recoger', 'una alegría que da un poco de vergüenza',
];

/** Written in the language of the song: small models keep to a language better when they are spoken to in it. */
const SAY = {
  es: {
    who: 'Eres letrista. Escribes en español natural de hoy, para ser cantado, con escenas concretas. Nunca mencionas artistas ni canciones reales ni copias letras.',
    lines: (n, s) => `${n} versos. ${s}`,
    syllables: (list) => (new Set(list).size === 1 ? `Cada verso con unas ${list[0]} sílabas.` : `Sílabas de cada verso: ${list.join(', ')}.`),
    scheme: { ABAB: 'Rima el 1 con el 3 y el 2 con el 4.', AABB: 'Rima de dos en dos: 1 con 2, 3 con 4.', ABCB: 'Riman el 2 y el 4.' },
    rhyme: 'La rima es de sonido (consonante o asonante), nunca la misma palabra.',
    chorus: (hook) => `Es el estribillo. Tiene que entenderse solo y cantarse a la primera. Repite tal cual, al menos en dos versos, esta frase: «${hook}».`,
    verse: 'Es una estrofa: cuenta algo que pasa, con un objeto, un lugar o un gesto. No repitas el estribillo.',
    pre: 'Es la subida al estribillo: frases cortas que crean ganas de que llegue.',
    puente: 'Es el puente: cambia la mirada, di lo que hasta ahora se callaba.',
    final: 'Es el final: cierra con una imagen del principio, cambiada.', intro: 'Es la entrada: una sola imagen que sitúa.',
    avoid: 'Nada de frases hechas ni palabras grandes sin una imagen detrás.',
    already: 'Ya está escrito (sigue la historia, no lo repitas):', only: 'Escribe solo los versos.',
    fix: (l, why) => `Este verso hay que rehacerlo: «${l}». Motivo: ${why}.`,
    fit: (n, end) => `Escribe 6 versiones distintas, de ${n} sílabas${end ? `, que acaben en una palabra que rime con «${end}»` : ''}, y que encajen en este texto:`,
    hows: { otra: 'dilo de otra manera', concreto: 'más concreto: cambia lo abstracto por un objeto, un lugar o un gesto que se pueda ver', intimo: 'más íntimo: como dicho al oído, en segunda persona, con un detalle que solo saben los dos', corto: 'más corto, sin perder la idea', largo: 'un poco más largo, con un detalle nuevo', rima: 'que rime mejor con los versos vecinos' },
    synonyms: (w, near) => `Da 14 palabras o expresiones cortas en español que puedan sustituir a «${w}»${near ? ` en el verso «${near}»` : ''}. De más sencilla a más sorprendente.`,
    rhymesWith: (w) => `Da 24 palabras corrientes en español que rimen con «${w}», de distintos temas. Solo palabras que existan.`,
  },
  en: {
    who: 'You are a songwriter. You write natural, present-day English meant to be sung, with concrete scenes. Never mention real artists or songs, never copy lyrics.',
    lines: (n, s) => `${n} lines. ${s}`,
    syllables: (list) => (new Set(list).size === 1 ? `About ${list[0]} syllables per line.` : `Syllables per line: ${list.join(', ')}.`),
    scheme: { ABAB: 'Line 1 rhymes with 3, and 2 with 4.', AABB: 'Rhyme in pairs: 1 with 2, 3 with 4.', ABCB: 'Lines 2 and 4 rhyme.' },
    rhyme: 'Rhyme by sound, never with the same word.',
    chorus: (hook) => `This is the chorus. It must make sense alone and be singable at once. Repeat this phrase word for word in at least two lines: "${hook}".`,
    verse: 'This is a verse: tell something that happens, with an object, a place or a gesture. Do not repeat the chorus.',
    pre: 'This is the lift into the chorus: short lines that build expectation.',
    puente: 'This is the bridge: change the point of view, say what was kept quiet until now.',
    final: 'This is the ending: close with an image from the start, changed.', intro: 'This is the opening: one single image that sets the place.',
    avoid: 'No stock phrases and no big words without a picture behind them.',
    already: 'Already written (carry the story on, do not repeat it):', only: 'Write only the lines.',
    fix: (l, why) => `This line needs rewriting: "${l}". Reason: ${why}.`,
    fit: (n, end) => `Write 6 different versions, ${n} syllables each${end ? `, ending in a word that rhymes with "${end}"` : ''}, that fit in this text:`,
    hows: { otra: 'say it another way', concreto: 'more concrete: trade the abstract for an object, a place or a gesture one can see', intimo: 'more intimate: as if whispered, in second person, with a detail only the two of them know', corto: 'shorter, keeping the idea', largo: 'a little longer, with one new detail', rima: 'make it rhyme better with its neighbours' },
    synonyms: (w, near) => `Give 14 English words or short phrases that could replace "${w}"${near ? ` in the line "${near}"` : ''}. From plainest to most surprising.`,
    rhymesWith: (w) => `Give 24 common English words that rhyme with "${w}", from different subjects. Only real words.`,
  },
  he: {
    who: 'אתה כותב מילים לשירים. אתה כותב עברית טבעית של היום, שנועדה לשירה, עם תמונות מוחשיות. לעולם אל תזכיר אמנים או שירים אמיתיים ואל תעתיק מילים קיימות.',
    lines: (n, s) => `${n} שורות. ${s}`,
    syllables: (list) => (new Set(list).size === 1 ? `בערך ${list[0]} הברות בכל שורה.` : `מספר ההברות בכל שורה: ${list.join(', ')}.`),
    scheme: { ABAB: 'שורה 1 מתחרזת עם 3, ו־2 עם 4.', AABB: 'חרוזים בזוגות: 1 עם 2, 3 עם 4.', ABCB: 'שורות 2 ו־4 מתחרזות.' },
    rhyme: 'החרוז הוא לפי הצליל, אף פעם לא אותה מילה.',
    chorus: (hook) => `זה הפזמון. הוא צריך להיות מובן לבדו וקל לשירה. חזור מילה במילה, לפחות בשתי שורות, על המשפט: «${hook}».`,
    verse: 'זה בית: ספר משהו שקורה, עם חפץ, מקום או תנועה. אל תחזור על הפזמון.',
    pre: 'זו העלייה לפזמון: שורות קצרות שבונות ציפייה.', puente: 'זה הגשר: שנה את נקודת המבט, אמור את מה שנשתק עד עכשיו.',
    final: 'זה הסיום: סגור בתמונה מההתחלה, אבל שונה.', intro: 'זו הפתיחה: תמונה אחת שממקמת אותנו.',
    avoid: 'בלי קלישאות ובלי מילים גדולות שאין מאחוריהן תמונה.',
    already: 'כבר נכתב (המשך את הסיפור, אל תחזור עליו):', only: 'כתוב רק את השורות.',
    fix: (l, why) => `צריך לכתוב מחדש את השורה: «${l}». הסיבה: ${why}.`,
    fit: (n, end) => `כתוב 6 גרסאות שונות, ${n} הברות כל אחת${end ? `, שמסתיימות במילה שמתחרזת עם «${end}»` : ''}, שמתאימות לטקסט הזה:`,
    hows: { otra: 'אמור את זה אחרת', concreto: 'יותר מוחשי: החלף את המופשט בחפץ, מקום או תנועה שאפשר לראות', intimo: 'יותר אינטימי: כאילו נלחש, בגוף שני, עם פרט שרק שניהם יודעים', corto: 'קצר יותר, בלי לאבד את הרעיון', largo: 'קצת ארוך יותר, עם פרט חדש', rima: 'שיתחרז טוב יותר עם השורות השכנות' },
    synonyms: (w, near) => `תן 14 מילים או ביטויים קצרים בעברית שיכולים להחליף את «${w}»${near ? ` בשורה «${near}»` : ''}. מהפשוט למפתיע.`,
    rhymesWith: (w) => `תן 24 מילים נפוצות בעברית שמתחרזות עם «${w}», מנושאים שונים. רק מילים קיימות.`,
  },
};
const LANG_NAME = { es: 'español', en: 'inglés', he: 'hebreo' };
const strings = (n, max = 90) => ({ type: 'array', minItems: n, maxItems: n, items: { type: 'string', maxLength: max } });
const clean = (v, n = 90) => String(v ?? '').replace(/[<>*_#"“”]/g, '').replace(/^\s*(?:[-–•]|\d+[.)])\s*/, '').replace(/\s*\(\d+[^)]*\)\s*$/, '').replace(/\s+/g, ' ').trim().slice(0, n);

/** What to write and how long each line should be. Phrases from the sung melody win over the chosen length. */
export function planSections(wanted, { syllables = 8, melodies = {} } = {}) {
  let schemes = 0;
  return wanted.map((w) => {
    const key = sectionKey(w.label);
    const kind = ['coro', 'verso', 'pre', 'puente', 'final', 'intro'].includes(key) ? key : /^coro|drop/.test(key) ? 'coro' : /^pre/.test(key) ? 'pre' : /^puente|breakdown/.test(key) ? 'puente' : /^outro/.test(key) ? 'final' : 'verso';
    const phrases = melodies[w.label] ?? [];
    const lines = Math.min(12, Math.max(2, w.lines ?? (phrases.length >= 2 ? phrases.length : { coro: 4, pre: 2, puente: 4, final: 2, intro: 2 }[kind] ?? 4)));
    const targets = Array.from({ length: lines }, (_, i) => phrases[i % (phrases.length || 1)]?.notes ?? syllables);
    return { label: w.label, kind, chorus: kind === 'coro', lines, targets, phrases, scheme: w.scheme ?? (lines < 4 ? 'AABB' : kind === 'coro' ? 'AABB' : ['ABAB', 'ABCB'][schemes++ % 2]) };
  });
}

/** How good an idea is before a single line exists: pictures instead of big words, nothing worn, a hook that can be sung. */
export function measureIdea(idea, lang, written = []) {
  const hook = hear(idea.hook, lang);
  const all = `${idea.story} ${idea.images.join('. ')}`;
  const worn = [idea.hook, idea.title, ...idea.images].reduce((s, x) => s + wornIn(x, lang).length, 0);
  const m = measureLyric([idea.hook, ...idea.images], { lang, written });
  const size = hook.syllables >= 4 && hook.syllables <= 10 ? 1 : Math.max(0, 1 - Math.abs(hook.syllables - 7) / 7);
  const distinct = new Set(idea.images.map((x) => wordsOf(x).at(-1))).size / Math.max(1, idea.images.length);
  return Math.round(100 * (0.3 * size + 0.25 * m.parts.concrete + 0.25 * Math.max(0, 1 - worn / 2) + 0.1 * m.parts.own + 0.1 * distinct) * (inLanguage(all, lang) ? 1 : 0.4));
}

/**
 * Write a whole lyric.
 * @param {object} o
 * @param {(q: { prompt, format, tokens, temperature }) => Promise<object>} o.ask the language model
 * @param {(m: object) => void} [o.note] progress
 * @param {'rapido'|'cuidado'} [o.care] how many versions of each step
 */
export async function writeSong({ ask, note = () => {}, lang = 'es', theme = '', mood = '', view = '', sections, syllables = 8, melodies = {}, written = [], context = null, care = 'cuidado', random = Math.random, hook = '' }) {
  const say = SAY[lang];
  if (lang === 'en') await loadEnglish();
  const plan = planSections(sections, { syllables, melodies });
  const tries = care === 'rapido' ? 2 : 3;
  const about = contextForWords(normalizeContext(context));
  const steps = 1 + plan.length + 1;
  let step = 0;
  const tell = (text, extra = {}) => note({ step: text, fraction: Math.min(0.99, step / steps), ...extra });

  // 1. Ideas: three doors, one chosen by measures.
  tell('Buscando la idea');
  const angles = [...ANGLES].sort(() => random() - 0.5).slice(0, tries);
  const ideas = [];
  for (const angle of angles) {
    const raw = await ask({
      prompt: `${say.who}\n\nPrepara UNA idea de canción en ${LANG_NAME[lang]}.\nTema: ${theme || 'libre, algo cotidiano y concreto'}.${mood ? ` Tono: ${mood}.` : ''}${view ? ` Quién habla: ${view}.` : ''}\nPunto de entrada: ${angle}.${about ? `\n${about}` : ''}${hook ? `\nLa frase del estribillo ya está elegida: «${hook}».` : ''}\n\nCampos, todos en ${LANG_NAME[lang]}:\n- title: título corto.\n- view: quién habla y a quién.\n- story: qué pasa, en dos frases, con un giro.\n- images: ${plan.length + 2} imágenes que se puedan fotografiar, una por línea.\n- hook: la frase del estribillo, entre 4 y 9 sílabas, sencilla y con fuerza.\n- beats: qué cuenta cada sección, en orden: ${plan.map((s) => s.label).join(', ')}. Una frase cada una.\nSin tópicos ni frases hechas.`,
      format: { type: 'object', required: ['title', 'view', 'story', 'images', 'hook', 'beats'], properties: { title: { type: 'string', maxLength: 60 }, view: { type: 'string', maxLength: 140 }, story: { type: 'string', maxLength: 320 }, images: strings(plan.length + 2, 110), hook: { type: 'string', maxLength: 70 }, beats: strings(plan.length, 180) } },
      tokens: 900, temperature: 1,
    });
    const idea = { angle, title: clean(raw.title, 60), view: clean(raw.view, 140), story: clean(raw.story, 320), images: (raw.images ?? []).map((x) => clean(x, 110)).filter(Boolean), hook: clean(hook || raw.hook, 70).replace(/[.,;]$/, ''), beats: (raw.beats ?? []).map((x) => clean(x, 180)) };
    if (!idea.hook || !idea.images.length) continue;
    ideas.push({ ...idea, score: measureIdea(idea, lang, written) });
    tell('Buscando la idea', { note: idea.title });
  }
  if (!ideas.length) throw new Error('la respuesta llegó incompleta');
  ideas.sort((a, b) => b.score - a.score);
  const idea = ideas[0];
  step++;

  // 2. The chorus first: everything else has to lead to it. Then the rest in the order they are sung.
  const done = {};
  const order = [...plan].sort((a, b) => Number(b.chorus) - Number(a.chorus));
  for (const s of order) {
    const at = plan.indexOf(s);
    tell(s.chorus ? 'Escribiendo el estribillo' : `Escribiendo ${s.label}`);
    const twin = s.chorus && plan.find((x) => x !== s && x.chorus && done[x.label]);
    if (twin) { done[s.label] = done[twin.label]; step++; continue; } // the same chorus comes back, as it should
    const before = plan.filter((x) => done[x.label] && x !== s).map((x) => `[${x.label}]\n${done[x.label].best.lines.join('\n')}`).join('\n\n');
    const old = [...written, ...plan.filter((x) => done[x.label]).map((x) => done[x.label].best.lines.join('\n'))];
    const how = { lang, targets: s.targets, phrases: s.phrases, chorus: s.chorus, written: old };
    const options = [];
    for (let k = 0; k < tries; k++) {
      const raw = await ask({
        prompt: `${say.who}\n\n${idea.title}. ${idea.view}. ${idea.story}\n${idea.beats[at] ?? ''} ${idea.images[(at + k) % idea.images.length]}\n${about}\n\n${s.chorus ? say.chorus(idea.hook) : say[s.kind] ?? say.verse}\n${say.lines(s.lines, say.syllables(s.targets))} ${say.scheme[s.scheme] ?? ''} ${say.rhyme} ${say.avoid}${mood ? `\n${mood}.` : ''}${before ? `\n\n${say.already}\n${before.slice(-1400)}` : ''}\n\n${say.only}`,
        format: { type: 'object', required: ['lines'], properties: { lines: strings(s.lines) } },
        tokens: 60 * s.lines + 120, temperature: 0.8 + 0.15 * k,
      });
      const lines = (raw.lines ?? []).map((l) => clean(l)).filter(Boolean).slice(0, s.lines);
      if (lines.length < 2) continue;
      options.push({ lines, measure: measureLyric(lines, how) });
      tell(s.chorus ? 'Escribiendo el estribillo' : `Escribiendo ${s.label}`, { note: `Versión ${k + 1} de ${tries}`, fraction: (step + (k + 1) / (tries + 1)) / steps });
    }
    if (!options.length) throw new Error('la respuesta llegó incompleta');
    options.sort((a, b) => b.measure.score - a.measure.score);
    // 3. Repair the weakest lines of the best one. A change stays only if the figures improve.
    let best = options[0];
    for (let r = 0; r < (care === 'rapido' ? 1 : 3); r++) {
      const i = worstLine(best.measure, s.chorus ? idea.hook : null);
      if (i < 0) break;
      const fixed = await repair({ ask, lang, lines: best.lines, at: i, how });
      if (!fixed || fixed.measure.score <= best.measure.score) break;
      best = fixed;
    }
    done[s.label] = { best, options: options.filter((o) => o !== best) };
    step++;
  }

  tell('Midiendo el conjunto');
  const out = plan.map((s) => ({ label: s.label, kind: s.kind, chorus: s.chorus, targets: s.targets, scheme: s.scheme, lines: done[s.label].best.lines, measure: done[s.label].best.measure, others: done[s.label].options.map((o) => ({ lines: o.lines, score: o.measure.score })) }));
  return { lang, idea, ideas: ideas.slice(1).map(({ title, hook: h, story, score }) => ({ title, hook: h, story, score })), sections: out, score: measureSong(out) };
}

/** The line that most needs work, or -1. The hook of a chorus is left alone. */
export function worstLine(measure, hook = null) {
  const weight = { language: 5, own: 4, fresh: 3, syllables: 2, rhyme: 2, stress: 1 };
  const kept = hook && wordsOf(hook).join(' ');
  let worst = -1;
  let most = 0;
  measure.lines.forEach((l, i) => {
    if (kept && wordsOf(l.text).join(' ').includes(kept)) return;
    const w = l.faults.reduce((s, f) => s + (weight[f.id] ?? 1), 0) + (l.wanted ? Math.max(0, Math.abs(l.syllables - l.wanted) - 1) * 0.5 : 0);
    if (w > most) { most = w; worst = i; }
  });
  return worst;
}

/** The nearby line this one should rhyme with, if any. */
function partner(lines, at, lang) {
  for (const d of [-2, -1, 2, 1]) {
    const other = lines[at + d];
    if (!other) continue;
    const taken = lines.some((l, i) => i !== at && i !== at + d && Math.abs(i - at - d) <= 2 && rhymes(endingOf(l, lang), endingOf(other, lang)) >= 0.7);
    if (!taken) return wordsOf(other).at(-1);
  }
  return null;
}

async function versions({ ask, lang, lines, at, how, why, syllables, end }) {
  const say = SAY[lang];
  const raw = await ask({
    prompt: `${say.who}\n\n${say.fix(lines[at], why)}\n${say.fit(syllables, end)}\n\n${lines.map((l, i) => (i === at ? '____' : l)).join('\n')}\n\n${say.avoid}`,
    format: { type: 'object', required: ['lines'], properties: { lines: strings(6) } }, tokens: 420, temperature: 1,
  });
  const found = [...new Set((raw.lines ?? []).map((l) => clean(l)).filter((l) => l && l !== lines[at]))];
  return found.map((text) => {
    const all = lines.with(at, text);
    const m = measureLyric(all, how);
    return { text, lines: all, measure: m };
  }).sort((a, b) => b.measure.score - a.measure.score);
}

async function repair({ ask, lang, lines, at, how }) {
  const m = measureLyric(lines, how).lines[at];
  const why = m.faults.map((f) => f.text).join('; ') || SAY[lang].hows.otra;
  return (await versions({ ask, lang, lines, at, how, why, syllables: m.wanted ?? m.syllables, end: partner(lines, at, lang) }))[0] ?? null;
}

/** Other ways to say one line: «otra», «concreto», «intimo», «corto», «largo», «rima». Best figures first. */
export async function rewriteLine({ ask, lang = 'es', lines, at, how = 'otra', targets = null, phrases = [], chorus = false, written = [] }) {
  if (lang === 'en') await loadEnglish();
  const now = hear(lines[at], lang);
  const size = Math.max(3, (phrases[at % (phrases.length || 1)]?.notes ?? now.syllables) + ({ corto: -2, largo: 2 }[how] ?? 0));
  const measured = { lang, targets: lines.map((l, i) => (i === at ? size : hear(l, lang).syllables)), phrases: ['corto', 'largo'].includes(how) ? [] : phrases, chorus, written };
  const mine = endingOf(lines[at], lang);
  const mate = lines.findIndex((l, i) => i !== at && Math.abs(i - at) <= 3 && rhymes(endingOf(l, lang), mine) >= 0.7);
  const end = mate >= 0 ? wordsOf(lines[mate]).at(-1) : how === 'rima' ? partner(lines, at, lang) : null;
  const before = measureLyric(lines, measured);
  const list = await versions({ ask, lang, lines, at, how: measured, why: SAY[lang].hows[how] ?? SAY[lang].hows.otra, syllables: size, end });
  if (!list.length) throw new Error('la respuesta llegó incompleta');
  return { before: before.score, options: list.map((v) => ({ text: v.text, score: v.measure.score, syllables: v.measure.lines[at].syllables, faults: v.measure.lines[at].faults.map((f) => f.text) })) };
}

/** Rhymes: the app's own list plus the model's proposals, each one checked by its sound before it is shown. */
export async function moreRhymes({ ask, word, lang = 'es', written = [] }) {
  if (lang === 'en') await loadEnglish();
  const goal = endingOf(word, lang);
  if (!goal) return [];
  const mine = rhymesFor(word, lang, 40).map((x) => x.word);
  const raw = ask ? await ask({ prompt: `${SAY[lang].who}\n\n${SAY[lang].rhymesWith(goal.last)}`, format: { type: 'object', required: ['words'], properties: { words: { type: 'array', minItems: 8, maxItems: 24, items: { type: 'string', maxLength: 24 } } } }, tokens: 320, temperature: 0.9 }) : { words: [] };
  const used = new Set(written.flatMap((t) => String(t).split('\n').map((l) => wordsOf(l).at(-1))));
  const out = new Map();
  for (const w of [...mine, ...(raw.words ?? [])]) {
    const one = wordsOf(clean(w, 24));
    if (one.length !== 1 || one[0] === goal.last || out.has(one[0]) || !inScript(one[0], lang)) continue;
    const r = rhymes(goal, endingOf(one[0], lang));
    if (r >= 0.7) out.set(one[0], { word: one[0], full: r === 1, used: used.has(one[0]) });
  }
  return [...out.values()].sort((a, b) => Number(b.full) - Number(a.full) || Number(a.used) - Number(b.used)).slice(0, 30);
}
const inScript = (w, lang) => (lang === 'he' ? /^[\u05b0-\u05ea'"״׳]+$/.test(w) : /^[\p{Script=Latin}']+$/u.test(w));

/** Words that could take the place of another. They come from the model: a suggestion, not a dictionary. */
export async function otherWords({ ask, word, line = '', lang = 'es' }) {
  const raw = await ask({ prompt: `${SAY[lang].who}\n\n${SAY[lang].synonyms(word, line)}`, format: { type: 'object', required: ['words'], properties: { words: { type: 'array', minItems: 6, maxItems: 14, items: { type: 'string', maxLength: 40 } } } }, tokens: 320, temperature: 0.8 });
  const base = wordsOf(word).join(' ');
  const seen = new Set([base]);
  return (raw.words ?? []).map((w) => clean(w, 40).replace(/[.,;]$/, '')).filter((w) => {
    const k = wordsOf(w).join(' ');
    if (!k || seen.has(k) || !wordsOf(w).every((x) => inScript(x, lang))) return false;
    seen.add(k);
    return true;
  }).map((w) => ({ word: w, syllables: hear(w, lang).syllables, worn: wornIn(w, lang).length > 0 }));
}

export { MEASURES, copiedFrom };
