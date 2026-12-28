// The lyric workshop: idea, story, chorus, verses and bridge, one step at a time. A language model proposes several
// versions of each step; the measures in lyric-measure.js choose. The model never grades itself.
import { contextForWords, normalizeContext } from './context.js';
import { inLanguage, measureLyric, measureSong, thread, wornIn, copiedFrom, MEASURES } from './lyric-measure.js';
import { loadHebrew, madeUp } from './hebrew-words.js';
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
    // Three or four sections at once, in plain text: a small model loses the thread when it fills boxes one by one.
    song: 'Escribe la letra de una canción en español de hoy, como hablaría alguien de verdad.',
    facts: { title: 'Título', story: 'Qué pasa', view: 'Quién habla', things: 'Cosas que aparecen', mood: 'Tono', hook: 'Frase del estribillo' },
    rules: (hook, chorus) => ['Una sola historia, contada en orden. Frases completas, con verbo, que se entiendan a la primera.', 'Cosas que se ven y se tocan. Ninguna palabra puesta solo para rimar: si la rima no sale natural, cambia la frase entera.', 'En cada grupo de cuatro versos riman el segundo y el cuarto, siempre con palabras distintas. Si son dos versos, riman entre ellos.', chorus && `El estribillo empieza con «${hook}» y repite esa frase tal cual en el tercer verso.`, 'No repitas la misma palabra al final de dos versos. Nada de frases hechas.'],
    words: { rules: 'Reglas', shape: 'Estructura, con estos títulos entre corchetes', of: (n, k, loose) => `${n} versos de ${loose ? `${k} a ${k + 3}` : `unas ${k}`} sílabas`, only: 'Escribe solo la letra, sin explicaciones.' },
    part: { verso: ['dónde estamos y qué pasa', 'qué ocurre después, con un detalle nuevo', 'lo que cambia al final'], coro: ['la frase del estribillo y por qué importa'], pre: ['la tensión antes del estribillo'], puente: ['lo que hasta ahora se callaba'], final: ['una imagen del principio, cambiada'], intro: ['una sola imagen que sitúa'] },
    idea: (n) => `Prepara la idea de una canción. Campos:\n- title: título corto.\n- story: qué pasa, en dos frases sencillas, con un giro.\n- images: ${n} objetos, gestos o lugares de esa historia, de dos a cinco palabras cada uno. Cosas muy concretas que solo saldrían en esta historia (una marca en la pared, un número en la cola), no planos de cámara ni sentimientos.\n- hooks: 6 frases distintas para el estribillo, de 4 a 9 sílabas. Que las diría esa persona en voz alta, tal cual, y que tengan sentido solas. Literales, sin metáforas raras.`,
    end: (list) => `El verso tiene que acabar en una de estas palabras: ${list.join(', ')}.`,
    ear: 'Letra de una canción, con frases sencillas y claras.',
    who: 'Eres letrista. Escribes en español natural de hoy, para ser cantado, con escenas concretas. Nunca mencionas artistas ni canciones reales ni copias letras.',
    avoid: 'Nada de frases hechas ni palabras grandes sin una imagen detrás.',
    fix: (l, why) => `Este verso hay que rehacerlo: «${l}». Motivo: ${why}.`,
    fit: (n, end) => `Escribe 6 versiones distintas, de ${n} sílabas${end ? `, que acaben en una palabra que rime con «${end}»` : ''}, y que encajen en este texto:`,
    hows: { otra: 'dilo de otra manera', concreto: 'más concreto: cambia lo abstracto por un objeto, un lugar o un gesto que se pueda ver', intimo: 'más íntimo: como dicho al oído, en segunda persona, con un detalle que solo saben los dos', corto: 'más corto, sin perder la idea', largo: 'un poco más largo, con un detalle nuevo', rima: 'que rime mejor con los versos vecinos' },
    synonyms: (w, near) => `Da 14 palabras o expresiones cortas en español que puedan sustituir a «${w}»${near ? ` en el verso «${near}»` : ''}. De más sencilla a más sorprendente.`,
    rhymesWith: (w) => `Da 24 palabras corrientes en español que rimen con «${w}», de distintos temas. Solo palabras que existan.`,
  },
  en: {
    song: 'Write the lyrics of a song in present-day English, the way a real person talks.',
    facts: { title: 'Title', story: 'What happens', view: 'Who is speaking', things: 'Things that appear', mood: 'Tone', hook: 'Chorus phrase' },
    rules: (hook, chorus) => ['One single story, told in order. Complete sentences with a verb, clear on first hearing.', 'Things one can see and touch. No word placed only for the rhyme: if a rhyme does not come naturally, change the whole sentence.', 'In every group of four lines, lines 2 and 4 rhyme, always with different words. Pairs of lines rhyme with each other.', chorus && `The chorus starts with "${hook}" and repeats that phrase word for word as its third line.`, 'Never end two lines with the same word. No stock phrases.'],
    words: { rules: 'Rules', shape: 'Structure, with these titles in brackets', of: (n, k, loose) => `${n} lines of ${loose ? `${k} to ${k + 3}` : `about ${k}`} syllables`, only: 'Write only the lyrics, no comments.' },
    part: { verso: ['where we are and what is happening', 'what happens next, with a new detail', 'what changes in the end'], coro: ['the chorus phrase and why it matters'], pre: ['the tension before the chorus'], puente: ['what was kept quiet until now'], final: ['an image from the start, changed'], intro: ['one single image that sets the place'] },
    idea: (n) => `Prepare the idea for a song. Fields:\n- title: a short title.\n- story: what happens, in two plain sentences, with a turn.\n- images: ${n} objects, gestures or places from that story, two to five words each. Very specific things that belong only to this story (a mark on the wall, a number in the queue), not camera shots or feelings.\n- hooks: 6 different phrases for the chorus, 4 to 9 syllables. Things that person would really say out loud and that make sense alone. Literal, no odd metaphors.`,
    end: (list) => `The line has to end with one of these words: ${list.join(', ')}.`,
    ear: 'The lyrics of a song, in plain and clear sentences.',
    who: 'You are a songwriter. You write natural, present-day English meant to be sung, with concrete scenes. Never mention real artists or songs, never copy lyrics.',
    avoid: 'No stock phrases and no big words without a picture behind them.',
    fix: (l, why) => `This line needs rewriting: "${l}". Reason: ${why}.`,
    fit: (n, end) => `Write 6 different versions, ${n} syllables each${end ? `, ending in a word that rhymes with "${end}"` : ''}, that fit in this text:`,
    hows: { otra: 'say it another way', concreto: 'more concrete: trade the abstract for an object, a place or a gesture one can see', intimo: 'more intimate: as if whispered, in second person, with a detail only the two of them know', corto: 'shorter, keeping the idea', largo: 'a little longer, with one new detail', rima: 'make it rhyme better with its neighbours' },
    synonyms: (w, near) => `Give 14 English words or short phrases that could replace "${w}"${near ? ` in the line "${near}"` : ''}. From plainest to most surprising.`,
    rhymesWith: (w) => `Give 24 common English words that rhyme with "${w}", from different subjects. Only real words.`,
  },
  he: {
    song: 'כתוב מילים לשיר בעברית של היום, כמו שאדם אמיתי מדבר.',
    facts: { title: 'שם השיר', story: 'מה קורה', view: 'מי מדבר', things: 'דברים שמופיעים', mood: 'אווירה', hook: 'המשפט של הפזמון' },
    rules: (hook, chorus) => ['סיפור אחד, לפי הסדר. משפטים שלמים ותקינים, שמבינים בשמיעה ראשונה.', 'דברים שרואים ונוגעים בהם. אף מילה לא נמצאת שם רק בשביל החרוז: אם החרוז לא טבעי, שנה את כל המשפט.', 'בכל קבוצה של ארבע שורות, השורה השנייה והרביעית מתחרזות, תמיד במילים שונות. שתי שורות מתחרזות ביניהן.', chorus && `הפזמון מתחיל ב«${hook}» וחוזר על המשפט הזה מילה במילה בשורה השלישית.`, 'אל תסיים שתי שורות באותה מילה. בלי קלישאות.'],
    words: { rules: 'כללים', shape: 'מבנה, עם הכותרות האלה בסוגריים מרובעים', of: (n, k, loose) => `${n} שורות של ${loose ? `${k} עד ${k + 3}` : `בערך ${k}`} הברות`, only: 'כתוב רק את מילות השיר, בלי הסברים.' },
    part: { verso: ['איפה אנחנו ומה קורה', 'מה קורה אחר כך, עם פרט חדש', 'מה משתנה בסוף'], coro: ['המשפט של הפזמון ולמה הוא חשוב'], pre: ['המתח לפני הפזמון'], puente: ['מה שנשתק עד עכשיו'], final: ['תמונה מההתחלה, אבל שונה'], intro: ['תמונה אחת שממקמת אותנו'] },
    idea: (n) => `הכן רעיון לשיר, הכול בעברית. השדות:\n- title: שם קצר.\n- story: מה קורה, בשני משפטים פשוטים, עם תפנית.\n- images: ${n} חפצים, תנועות או מקומות מהסיפור, שתיים עד חמש מילים כל אחד. דברים מאוד מסוימים ששייכים רק לסיפור הזה (סימן על הקיר, מספר בתור), לא זוויות צילום ולא רגשות.\n- hooks: 6 משפטים שונים לפזמון, 4 עד 9 הברות. משפטים שהאדם הזה באמת היה אומר בקול ושמובנים גם לבד. מילוליים, בלי מטפורות מוזרות.`,
    end: (list) => `השורה חייבת להסתיים באחת המילים האלה: ${list.join(', ')}.`,
    ear: 'מילים לשיר, במשפטים פשוטים וברורים.',
    who: 'אתה כותב מילים לשירים. אתה כותב עברית טבעית של היום, שנועדה לשירה, עם תמונות מוחשיות. לעולם אל תזכיר אמנים או שירים אמיתיים ואל תעתיק מילים קיימות.',
    avoid: 'בלי קלישאות ובלי מילים גדולות שאין מאחוריהן תמונה.',
    fix: (l, why) => `צריך לכתוב מחדש את השורה: «${l}». הסיבה: ${why}.`,
    fit: (n, end) => `כתוב 6 גרסאות שונות, ${n} הברות כל אחת${end ? `, שמסתיימות במילה שמתחרזת עם «${end}»` : ''}, שמתאימות לטקסט הזה:`,
    hows: { otra: 'אמור את זה אחרת', concreto: 'יותר מוחשי: החלף את המופשט בחפץ, מקום או תנועה שאפשר לראות', intimo: 'יותר אינטימי: כאילו נלחש, בגוף שני, עם פרט שרק שניהם יודעים', corto: 'קצר יותר, בלי לאבד את הרעיון', largo: 'קצת ארוך יותר, עם פרט חדש', rima: 'שיתחרז טוב יותר עם השורות השכנות' },
    real: (line, bad) => `בשורה «${line}» ${bad.length > 1 ? `המילים ${bad.map((w) => `«${w}»`).join(', ')} לא קיימות` : `המילה «${bad[0]}» לא קיימת`} בעברית. כתוב 6 גרסאות של השורה הזאת, באותו אורך ועם אותו רעיון, רק במילים נפוצות שכל אחד מכיר.`,
    synonyms: (w, near) => `תן 14 מילים או ביטויים קצרים בעברית שיכולים להחליף את «${w}»${near ? ` בשורה «${near}»` : ''}. מהפשוט למפתיע.`,
    proof: (song, list) => `אתה עורך לשון, ועברית היא שפת אמך. לפניך מילים לשיר, רגע לפני ההקלטה.\n\n${song}\n\nבדוק את השורות האלה אחת אחת:\n${list}\n\nלכל שורה:\n- n: מספר השורה.\n- says: מה השורה אומרת, מילה במילה, בספרדית (español).\n- problem: מה לא תקין, במילים ספורות: התאמה בין זכר לנקבה או בין יחיד לרבים, מילת יחס לא נכונה, פועל לא מתאים, או משפט שאף דובר עברית לא היה אומר. אם השורה תקינה וטבעית, השאר ריק.\n- better: אם יש בעיה, אותו רעיון במשפט שאנשים באמת אומרים, באותו אורך בערך ועם אותה מילה בסוף אם אפשר. אם אין בעיה, השאר ריק.\nאל תשנה שורה טובה רק כדי לשנות.`,
    rhymesWith: (w) => `תן 24 מילים נפוצות בעברית שמתחרזות עם «${w}», מנושאים שונים. רק מילים קיימות.`,
  },
};
/** What each language needs to be judged: how English sounds, which Hebrew words exist. */
const ready = async (lang) => { if (lang === 'en') await loadEnglish(); if (lang === 'he') await loadHebrew(); };
const strings = (n, max = 90) => ({ type: 'array', minItems: n, maxItems: n, items: { type: 'string', maxLength: max } });
const clean = (v, n = 90) => String(v ?? '').replace(/[<>*_#"“”]/g, '').replace(/^\s*(?:[-–•]|\d+[.)])\s*/, '').replace(/\s*\(\d+[^)]*\)\s*$/, '').replace(/\s+/g, ' ').trim().slice(0, n);

/** What to write and how long each line should be. Phrases from the sung melody win over the chosen length. */
export function planSections(wanted, { syllables = 8, melodies = {} } = {}) {
  return wanted.map((w) => {
    const key = sectionKey(w.label);
    const kind = ['coro', 'verso', 'pre', 'puente', 'final', 'intro'].includes(key) ? key : /^coro|drop/.test(key) ? 'coro' : /^pre/.test(key) ? 'pre' : /^puente|breakdown/.test(key) ? 'puente' : /^outro/.test(key) ? 'final' : 'verso';
    const phrases = melodies[w.label] ?? [];
    const lines = Math.min(12, Math.max(2, w.lines ?? (phrases.length >= 2 ? phrases.length : { coro: 4, pre: 2, puente: 4, final: 2, intro: 2 }[kind] ?? 4)));
    const targets = Array.from({ length: lines }, (_, i) => phrases[i % (phrases.length || 1)]?.notes ?? syllables);
    return { label: w.label, kind, chorus: kind === 'coro', lines, targets, phrases, scheme: w.scheme ?? (lines < 4 ? 'AABB' : 'ABCB') };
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

/** The phrase people will remember: easy to say, natural, with nothing worn, and it can be rhymed. */
export async function bestHook(list, { lang, written = [], sense = null, scale = null }) {
  let best = { text: '', value: -1 };
  for (const text of list) {
    const h = hear(text, lang);
    const size = h.syllables >= 4 && h.syllables <= 9 ? 1 : Math.max(0, 1 - Math.abs(h.syllables - 6.5) / 6);
    const m = measureLyric([text], { lang, written, sense: sense ? [await sense(text)] : null, scale });
    const row = m.lines[0];
    const value = size * (1 - 0.35 * row.faults.length) * (0.35 + 0.65 * (row.natural ?? 0.6)) * (row.verb === false ? 0.8 : 1);
    if (value > best.value) best = { text, value };
  }
  return best.text;
}

/** Same words, ignoring capitals and marks. */
const same = (a, b) => wordsOf(a).join(' ') === wordsOf(b).join(' ');
const carries = (line, hook) => ` ${wordsOf(line).join(' ')} `.includes(` ${wordsOf(hook).join(' ')} `);

/** What the model is told for a whole draft. `parts` are the sections to write, each different one once. */
export function draftPrompt({ lang, idea, mood, view, about, parts, turn = 0 }) {
  const say = SAY[lang];
  const f = say.facts;
  const things = idea.images.length ? [...idea.images.slice(turn % idea.images.length), ...idea.images.slice(0, turn % idea.images.length)] : [];
  const verses = {};
  const shape = parts.map((s) => {
    const list = say.part[s.kind] ?? say.part.verso;
    const at = verses[s.kind] = (verses[s.kind] ?? -1) + 1;
    return `[${s.title}] ${say.words.of(s.lines, Math.round(s.targets.reduce((x, y) => x + y, 0) / s.targets.length), !s.phrases.length)}: ${list[Math.min(at, list.length - 1)]}.`;
  });
  return `${say.song}\n\n${f.title}: ${idea.title}\n${f.story}: ${idea.story}${view ? `\n${f.view}: ${view}` : ''}${things.length ? `\n${f.things}: ${things.join(', ')}` : ''}${mood ? `\n${f.mood}: ${mood}` : ''}${about ? `\n${about}` : ''}\n${f.hook}: «${idea.hook}»\n\n${say.words.rules}:\n${say.rules(idea.hook, parts.some((s) => s.chorus)).filter(Boolean).map((r) => `- ${r}`).join('\n')}\n\n${say.words.shape}:\n${shape.join('\n')}\n\n${say.words.only}`;
}
/** Read a draft back: { title of the section → lines }. Titles may come translated, so the order also counts. */
export function readDraft(text, parts) {
  const blocks = [];
  for (const raw of String(text).split('\n')) {
    const head = /^[\s*#]*\[([^\]]+)\]/.exec(raw);
    if (head) { blocks.push({ title: head[1], lines: [] }); continue; }
    const l = clean(raw).replace(/^\((.*)\)$/, '$1');
    if (l && blocks.length) blocks.at(-1).lines.push(l);
  }
  const full = blocks.filter((b) => b.lines.length);
  return parts.map((s, i) => (full.find((b) => b.title.trim() === s.title) ?? full.find((b) => sectionKey(b.title) === sectionKey(s.title)) ?? full[i])?.lines.slice(0, s.lines) ?? []);
}
/** A chorus that forgot its phrase gets it back where it belongs: first line, and third when there is one. */
export function withHook(lines, hook) {
  const out = [...lines];
  if (!hook) return out;
  const spots = out.length >= 4 ? [0, 2] : [0];
  if (out.filter((l) => carries(l, hook)).length < spots.length) for (const i of spots) if (!carries(out[i], hook)) out[i] = hook;
  return out;
}

/**
 * Write a whole lyric: an idea, several complete drafts, the best one by its figures, and repairs line by line.
 * @param {object} o
 * @param {(q: { prompt, format, tokens, temperature }) => Promise<object|string>} o.ask the language model. Without a
 *   format it answers plain text. It may carry `ask.sense(line, before, intro)` → { mean, word }.
 * @param {(m: object) => void} [o.note] progress
 * @param {'rapido'|'cuidado'} [o.care] how many ideas, drafts and repairs
 */
export async function writeSong({ ask, note = () => {}, lang = 'es', theme = '', mood = '', view = '', sections, syllables = 8, melodies = {}, written = [], context = null, care = 'cuidado', random = Math.random, hook = '' }) {
  const say = SAY[lang];
  await ready(lang);
  const plan = planSections(sections, { syllables, melodies });
  const quick = care === 'rapido';
  // ideas asked for, ideas written out, drafts of each, drafts read word by word, repairs
  const [ideasWanted, kept, each, readFully, repairs] = quick ? [1, 1, ask.fast ? 4 : 2, 1, 3] : ask.fast ? [4, 2, 6, 3, 8] : [2, 1, 3, 1, 6];
  const draftsWanted = kept * each;
  const about = contextForWords(normalizeContext(context));
  const steps = ideasWanted + draftsWanted * 2 + readFully * 3 + repairs;
  let step = 0;
  const tell = (text, more = '') => note({ step: text, fraction: Math.min(0.99, step / steps), ...(more && { note: more }) });

  const natural = ask.sense && ask.scale?.[lang] !== null; // null: this model cannot tell

  // 1. Ideas: different doors into the subject, one chosen by its figures.
  tell('Buscando la idea');
  const ideas = [];
  for (const angle of [...ANGLES].sort(() => random() - 0.5).slice(0, ideasWanted)) {
    const raw = await ask({
      prompt: `${say.idea(5)}\n\n${say.facts.story}: ${theme || '…'}${view ? `\n${say.facts.view}: ${view}` : ''}${mood ? `\n${say.facts.mood}: ${mood}` : ''}${hook ? `\n${say.facts.hook}: «${hook}»` : ''}${quick ? '' : `\n(${angle})`}${about ? `\n${about}` : ''}`,
      format: { type: 'object', required: ['title', 'story', 'images', 'hooks'], properties: { title: { type: 'string', maxLength: 60 }, story: { type: 'string', maxLength: 300 }, images: strings(5, 50), hooks: strings(6, 60) } },
      tokens: 520, temperature: 0.9,
    });
    const idea = { angle: quick ? '' : angle, title: clean(raw.title, 60), view: clean(view, 140), story: clean(raw.story, 300), images: (raw.images ?? []).map((x) => clean(x, 60).replace(/[.,;]$/, '')).filter(Boolean), hook: '' };
    const phrases = (hook ? [hook] : [...(raw.hooks ?? []), raw.hook ?? '']).map((x) => clean(x, 70).replace(/[.,;:]+$/g, '').replace(/[«»]/g, '')).filter((x) => wordsOf(x).length > 1);
    idea.hook = hook ? phrases[0] ?? '' : await bestHook(phrases, { lang, written, sense: natural && ((x) => ask.sense(x, [], say.ear)), scale: ask.scale?.[lang] ?? null });
    step++;
    if (!idea.hook || !idea.story) continue;
    ideas.push({ ...idea, score: measureIdea(idea, lang, written) });
    tell('Buscando la idea', idea.title);
  }
  if (!ideas.length) throw new Error('la respuesta llegó incompleta');
  ideas.sort((a, b) => b.score - a.score);
  // 2. Whole drafts. A chorus that comes back is written once.
  const parts = [];
  const from = plan.map((s) => {
    const twin = s.chorus ? parts.findIndex((x) => x.chorus) : -1;
    if (twin >= 0) return twin;
    const again = parts.filter((x) => x.label === s.label).length;
    return parts.push({ ...s, title: again ? `${s.label} ${again + 1}` : s.label }) - 1;
  });
  const how = (s, idea) => ({ lang, targets: s.targets, phrases: s.phrases, chorus: s.chorus, hook: s.chorus ? idea.hook : '', scale: ask.scale?.[lang] ?? null, written });
  const judge = (idea, all) => {
    const list = parts.map((s, i) => ({ label: s.label, chorus: s.chorus, lines: all[i].lines, measure: measureLyric(all[i].lines, { ...how(s, idea), sense: all[i].sense }) }));
    return { idea, all, list, score: Math.round(measureSong(list) * (0.85 + 0.15 * thread(list, idea.images, lang))) };
  };
  const drafts = [];
  for (let k = 0; k < draftsWanted; k++) {
    const idea = ideas[k % Math.min(kept, ideas.length)];
    tell('Escribiendo la letra entera', `Borrador ${k + 1} de ${draftsWanted}`);
    const text = await ask({ prompt: draftPrompt({ lang, idea, mood, view, about, parts, turn: k }), tokens: 80 + parts.reduce((s, x) => s + x.lines * 22 + 8, 0), temperature: 0.75 + 0.08 * (k % 4) });
    const lines = readDraft(text, parts);
    step += 2;
    if (lines.some((l) => l.length < 2)) continue;
    drafts.push(judge(idea, lines.map((l, i) => ({ lines: parts[i].chorus ? withHook(l, idea.hook) : l, sense: null }))));
  }
  if (!drafts.length) throw new Error('la respuesta llegó incompleta');
  drafts.sort((a, b) => b.score - a.score);

  // 3. How natural each sentence sounds, word by word, when the model can tell. It is slow: only for the best drafts.
  const sense = async (lines, i) => (natural ? ask.sense(lines[i], lines.slice(Math.max(0, i - 2), i), say.ear) : null);
  if (natural) {
    for (let d = 0; d < Math.min(readFully, drafts.length); d++) {
      const all = [];
      for (const [k, { lines }] of drafts[d].all.entries()) {
        tell('Leyendo cada frase', parts[k].label);
        const got = [];
        for (let i = 0; i < lines.length; i++) {
          const first = lines.findIndex((l) => same(l, lines[i]));
          got.push(first < i ? got[first] : await sense(lines, i));
        }
        all.push({ lines, sense: got });
      }
      drafts[d] = judge(drafts[d].idea, all);
      step += 3;
    }
    drafts.splice(0, drafts.length, ...drafts.slice(0, readFully).sort((a, b) => b.score - a.score), ...drafts.slice(readFully));
  }
  let best = drafts[0];
  // The same story was told several times: a section that came out better elsewhere may take the place of this one.
  for (const [k] of parts.entries()) for (const d of drafts.slice(1, natural ? readFully : undefined)) {
    if (d.idea !== best.idea) continue;
    const now = judge(best.idea, best.all.with(k, d.all[k]));
    if (now.score > best.score + 2) best = now;
  }

  // 4. Repairs: only what is really wrong, the worst line of the whole song each time. A change stays if the figures improve.
  const { idea } = best;
  const given = new Set();
  for (let r = 0; r < repairs; r++) {
    let at = null;
    best.list.forEach((s, k) => {
      const w = worstLine(s.measure, parts[k].chorus ? idea.hook : null, (i) => given.has(`${k}:${i}`));
      if (w.at >= 0 && w.weight >= 3 && (!at || w.weight > at.weight)) at = { k, i: w.at, weight: w.weight };
    });
    if (!at) break;
    given.add(`${at.k}:${at.i}`);
    const s = parts[at.k];
    const { lines, sense: heard } = best.all[at.k];
    tell('Puliendo verso a verso', lines[at.i]);
    const row = best.list[at.k].measure.lines[at.i];
    const list = await versions({ ask, lang, lines, at: at.i, how: { ...how(s, idea), sense: heard }, why: row.faults.map((f) => f.text).join('; '), syllables: s.phrases.length ? row.wanted : row.syllables, end: mateOf(lines, at.i, lang, s.scheme), story: `${idea.story} (${idea.images.join(', ')})`, ends: best.all.flatMap((x) => x.lines).map((l) => wordsOf(l).at(-1)) });
    step++;
    let won = null;
    for (const v of list.slice(0, 4)) {
      const said = await sense(v.lines, at.i);
      const now = judge(idea, best.all.with(at.k, { lines: v.lines, sense: heard ? heard.with(at.i, said) : null }));
      if (now.score > (won ?? best).score || (now.score === (won ?? best).score && now.list[at.k].measure.score > (won ?? best).list[at.k].measure.score)) won = now;
    }
    if (won) { best = won; given.delete(`${at.k}:${at.i}`); }
  }

  // 5. A word that does not exist is worse than a loose rhyme: its line is asked for again until every word is real.
  if (say.real) for (let r = 0; r < 8; r++) {
    const at = best.all.flatMap(({ lines }, k) => lines.map((l, i) => ({ k, i, l, bad: madeUp(l) ?? [] }))).find((x) => x.bad.length && !given.has(`real:${x.l}:2`));
    if (!at) break;
    given.add(`real:${at.l}:${given.has(`real:${at.l}:1`) ? 2 : 1}`);
    tell('Revisando las palabras', at.l);
    const { lines } = best.all[at.k];
    const raw = await ask({ prompt: `${say.who}\n\n${lines.join('\n')}\n\n${say.real(at.l, at.bad)}`, format: { type: 'object', required: ['lines'], properties: { lines: strings(6) } }, tokens: 260, temperature: 0.6 + 0.1 * (r % 4) });
    const real = [...new Set((raw.lines ?? []).map((l) => clean(l)))].filter((l) => wordsOf(l).length > 1 && inLanguage(l, lang) && !madeUp(l)?.length && !lines.some((x) => same(x, l)));
    let won = null;
    for (const text of real.slice(0, 4)) {
      const all = [];
      for (const x of best.all) {
        const next = x.lines.map((l) => (same(l, at.l) ? text : l));
        all.push({ lines: next, sense: x.sense && await Promise.all(x.sense.map((v, i) => (next[i] === x.lines[i] ? v : sense(next, i)))) });
      }
      const now = judge(idea, all);
      if (!won || now.score > won.score) won = now;
    }
    if (won) best = won; // even when its figures are a little lower: the others cannot be sung
  }

  // 6. A last reading by somebody who corrects for a living: the figures cannot tell a wrong gender or a verb nobody uses there.
  // What each line says travels along, for whoever sings a language without speaking it.
  const says = new Map();
  if (say.proof) try {
    let toRead = parts.map((_, k) => k);
    for (let r = 0; r < 3 && toRead.length; r++) {
      const changed = new Set();
      for (const k of toRead) {
        tell('Corrigiendo como un nativo', parts[k].label);
        const { lines } = best.all[k];
        const raw = await ask({
          prompt: say.proof(best.all.map((x) => x.lines.join('\n')).join('\n\n'), lines.map((l, i) => `${i + 1}. ${l}`).join('\n')), tokens: 160 + lines.length * 110, temperature: 0.2,
          format: { type: 'object', required: ['lines'], properties: { lines: { type: 'array', minItems: lines.length, maxItems: lines.length, items: { type: 'object', required: ['n', 'says', 'problem', 'better'], properties: { n: { type: 'integer' }, says: { type: 'string', maxLength: 160 }, problem: { type: 'string', maxLength: 90 }, better: { type: 'string', maxLength: 90 } } } } } },
        });
        for (const x of raw.lines ?? []) {
          const old = lines[x?.n - 1];
          if (!old) continue;
          if (inSpanish(x.says)) says.set(old, clean(x.says, 160));
          const why = clean(x.problem);
          if (r === 2 || !why || given.has(`proof:${old}`)) continue;
          given.add(`proof:${old}`);
          let text = clean(x.better);
          let next = corrected(best, old, text);
          // It often sees what is wrong and does not know how to put it right: then it is asked for other ways to say it.
          const at = best.all[k].lines.indexOf(old);
          if (!next && at >= 0) for (const v of await versions({ ask, lang, lines: best.all[k].lines, at, how: how(parts[k], best.idea), why, syllables: hear(old, lang).syllables, end: null, story: best.idea.story })) {
            text = v.text;
            next = corrected(best, old, text);
            if (next) break;
          }
          if (!next) continue;
          best = next;
          best.all.forEach((v, i) => { if (v.lines.some((l) => l === text)) changed.add(i); });
        }
      }
      toRead = [...changed];
    }
    // Small models forget a line or answer in the wrong language: what is left is asked for by itself.
    const left = [...new Set(best.all.flatMap((x) => x.lines))].filter((l) => !says.has(l));
    if (left.length) {
      tell('Traduciendo lo que dice');
      const raw = await ask({ prompt: `Traduce al español, con naturalidad y sin añadir nada, cada uno de estos ${left.length} versos en hebreo. Una traducción por verso, en el mismo orden.\n\n${left.map((l, i) => `${i + 1}. ${l}`).join('\n')}`, format: { type: 'object', required: ['lines'], properties: { lines: strings(left.length, 160) } }, tokens: 80 + left.length * 50, temperature: 0.1 });
      left.forEach((l, i) => { if (inSpanish(raw.lines?.[i])) says.set(l, clean(raw.lines[i], 160)); });
    }
  } catch (e) { if (e?.name === 'AbortError') throw e; } // without this reading the lyric is still whole
  function inSpanish(text) { return /\p{Script=Latin}{2}/u.test(text ?? '') && !/[\u05d0-\u05ea]/.test(text); }
  /** The song with one line said properly, or null when the change is not an improvement. */
  function corrected(song, old, text) {
    if (same(old, text) || wordsOf(text).length < 2 || !inLanguage(text, lang) || madeUp(text)?.length) return null;
    if (Math.abs(hear(text, lang).syllables - hear(old, lang).syllables) > 3 || song.all.some((x) => x.lines.some((l) => same(l, text)))) return null;
    const key = song.idea.hook;
    const isHook = key && same(old, key);
    if (key && ((isHook && hook) || (!isHook && carries(old, key) && !carries(text, key)))) return null; // the phrase somebody asked for is theirs
    const all = song.all.map((x) => ({ lines: x.lines.map((l) => (same(l, old) ? text : l)), sense: x.sense && x.sense.map((v, i) => (same(x.lines[i], old) ? null : v)) }));
    const now = judge(isHook ? { ...song.idea, hook: text } : song.idea, all);
    return now.score >= song.score - 6 ? now : null; // a loose rhyme is a lower price than a sentence nobody says
  }

  tell('Midiendo el conjunto');
  const others = drafts.filter((d) => d.idea === idea);
  const told = best.idea;
  const out = plan.map((s, i) => {
    const k = from[i];
    const now = best.list[k];
    return { label: s.label, kind: s.kind, chorus: s.chorus, targets: s.targets, scheme: s.scheme, lines: now.lines, says: says.size ? now.lines.map((l) => says.get(l) || null) : null, sense: best.all[k].sense, measure: now.measure, others: others.map((d) => ({ lines: d.list[k].lines, score: d.list[k].measure.score })).filter((o, n, a) => o.lines.join() !== now.lines.join() && a.findIndex((x) => x.lines.join() === o.lines.join()) === n).slice(0, 3) };
  });
  return { lang, idea: told, ideas: ideas.filter((x) => x !== idea).map(({ title, hook: h, story, score }) => ({ title, hook: h, story, score })), sections: out, score: best.score };
}

/** The line that most needs work: { at, weight }, at -1 when all is well. The phrase of a chorus is left alone. */
export function worstLine(measure, hook = null, skip = () => false) {
  const weight = { language: 6, spelling: 6, sense: 5, self: 5, broken: 5, own: 4, fresh: 3, rhyme: 3, syllables: 2, stress: 1 };
  let worst = { at: -1, weight: 0 };
  measure.lines.forEach((l, i) => {
    if ((hook && carries(l.text, hook)) || skip(i)) return;
    const w = l.faults.reduce((s, f) => s + (weight[f.id] ?? 0), 0) + (l.wanted ? Math.max(0, Math.abs(l.syllables - l.wanted) - 1) * 0.5 : 0);
    if (w > worst.weight) worst = { at: i, weight: w };
  });
  return worst;
}

/** The word this line has to rhyme with, following the shape of the section. */
function mateOf(lines, at, lang, scheme) {
  if (scheme === 'AABB') return wordsOf(lines[at % 2 ? at - 1 : at + 1] ?? '').at(-1) ?? null;
  if (at % 2) return wordsOf(lines[at % 4 === 1 ? at + 2 : at - 2] ?? '').at(-1) ?? partner(lines, at, lang);
  return null; // lines 1 and 3 may stay loose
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

async function versions({ ask, lang, lines, at, how, why, syllables, end, story = '', ends = [] }) {
  const say = SAY[lang];
  // Rhymes that were checked by ear beat asking a small model to rhyme.
  const taken = new Set([...ends, end]);
  const words = end ? rhymesFor(end, lang, 40).map((x) => x.word).filter((w) => !taken.has(w) && rhymes(endingOf(w, lang), endingOf(end, lang)) >= 0.7).sort(() => Math.random() - 0.5).slice(0, 14) : [];
  const raw = await ask({
    prompt: `${say.who}${story ? `\n\n${say.facts.story}: ${story}` : ''}\n\n${say.fix(lines[at], why)}\n${say.fit(syllables, words.length >= 5 ? null : end)}${words.length >= 5 ? ` ${say.end(words)}` : ''}\n\n${lines.map((l, i) => (i === at ? '____' : l)).join('\n')}\n\n${say.avoid}`,
    format: { type: 'object', required: ['lines'], properties: { lines: strings(6) } }, tokens: 260, temperature: 0.9,
  });
  const found = [...new Set((raw.lines ?? []).map((l) => clean(l)).filter((l) => l && !lines.some((x) => same(x, l))))]; // a line that is already there says nothing new
  return found.map((text) => {
    const all = lines.with(at, text);
    const m = measureLyric(all, how);
    return { text, lines: all, measure: m };
  }).sort((a, b) => b.measure.score - a.measure.score);
}

/** Other ways to say one line: «otra», «concreto», «intimo», «corto», «largo», «rima». Best figures first. */
export async function rewriteLine({ ask, lang = 'es', lines, at, how = 'otra', targets = null, phrases = [], chorus = false, written = [] }) {
  await ready(lang);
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
  await ready(lang);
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
