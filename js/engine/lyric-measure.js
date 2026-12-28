// Judges a lyric with numbers taken from the words themselves. The language model that wrote it is never asked for its opinion.
import { madeUp } from './hebrew-words.js';
import { hear, rhymes, wordsOf } from './sounds-of-words.js';
import { notesOf, STEPS_PER_BAR } from '../project.js';
import { sectionKey } from '../lyrics.js';

const plain = (s) => String(s).normalize('NFC').toLowerCase().normalize('NFD').replace(/[\u0300\u0301\u0302\u0308]/g, '').normalize('NFC');

// Worn-out phrases and the pictures that machine-written lyrics fall into. Own list, compared without accents.
const WORN = {
  es: ['corazon roto', 'corazon partido', 'luz de la luna', 'bajo la luna', 'luces de neon', 'neon', 'fuego en la piel', 'fuego en mi', 'mar de lagrimas', 'rios de lagrimas', 'hasta el infinito', 'para siempre jamas', 'eres mi todo', 'mi razon de vivir', 'sin ti no soy', 'sin ti no puedo', 'volar alto', 'tocar el cielo', 'tocar las estrellas', 'alcanzar las estrellas', 'susurros del viento', 'el viento susurra', 'eco', 'ecos', 'susurro', 'susurros', 'sombras', 'sombra', 'destellos', 'vacio en', 'un nuevo amanecer', 'hoja en blanco', 'laberinto', 'danza de', 'baile de sombras', 'entre sombras', 'en la oscuridad', 'luz en la oscuridad', 'el destino', 'almas gemelas', 'alma en pena', 'tormenta interior', 'cicatrices', 'cenizas', 'nada es para siempre', 'contra viento y marea', 'el tiempo vuela', 'cada latido', 'latidos del corazon', 'melodia del alma', 'versos rotos', 'suenos rotos', 'alas rotas', 'tejiendo', 'tapiz', 'frio como el hielo', 'como el hielo', 'sin par', 'sin igual', 'algo singular', 'mi alma espera', 'mi alma llora', 'el tiempo ha borrado', 'el tiempo se detuvo', 'se pierde en el aire', 'aire denso', 'un nuevo dia', 'cielo azul', 'gran desengaño', 'dulce aroma', 'con calma', 'sin razon', 'me roba el aliento', 'la vida pasa'],
  en: ['broken heart', 'heart of gold', 'neon', 'city lights', 'shattered', 'echoes', 'echo', 'shadows', 'whispers', 'whisper in the', 'in the dark', 'through the night', 'dancing in the', 'chasing dreams', 'chasing shadows', 'set me free', 'touch the sky', 'reach for the stars', 'like a fire', 'burning desire', 'hold me tight', 'by my side', 'forever and ever', 'end of time', 'you complete me', 'meant to be', 'lost without you', 'tears fall', 'like rain', 'against all odds', 'fading light', 'tapestry', 'symphony of', 'electric', 'midnight sky', 'endless night', 'broken wings', 'scars', 'ashes', 'rise again', 'embers', 'labyrinth', 'cold as ice', 'time stood still', 'lost in time', 'a brand new day', 'clear blue sky', 'without a trace', 'memory lane', 'hollow', 'silent night', 'bittersweet', 'fade away', 'slip away', 'deep inside', 'heart and soul', 'the world outside'],
  he: ['לב שבור', 'לנצח נצחים', 'עד הסוף', 'אור בקצה המנהרה', 'כוכבים בשמיים', 'אש בלב', 'אש בוערת', 'לילה אפל', 'ים של דמעות', 'את כל עולמי', 'אתה כל עולמי', 'בלעדייך אני לא', 'בלעדיך אני לא', 'לגעת בשמיים', 'לחישות', 'הדים', 'צללים', 'צלקות', 'אורות העיר', 'ניאון', 'חלומות שבורים', 'קר כמו קרח', 'הזמן עצר', 'עמוק בפנים', 'יום חדש', 'שמיים כחולים', 'הזמן עובר', 'גורל', 'כנפיים שבורות'],
};
// Big words that say little by themselves.
const VAGUE = {
  es: 'amor alma corazon vida dolor tiempo destino sueno suenos libertad felicidad tristeza esperanza soledad pasion eternidad infinito mundo universo sentimiento sentimientos emocion emociones verdad oscuridad silencio olvido ilusion memoria recuerdo recuerdos paz magia deseo miedo fe esencia existencia mente razon calma alegria bruma instante momento momentos ser',
  en: 'love heart soul life pain time destiny dream dreams freedom happiness sadness hope loneliness passion eternity infinite world universe feeling feelings emotion emotions truth darkness silence memory memories peace magic desire fear faith forever essence mind reason calm joy moment moments being',
  he: 'אהבה לב נשמה חיים כאב זמן גורל חלום חלומות חופש אושר עצב תקווה בדידות תשוקה נצח עולם יקום רגש רגשות אמת חושך שקט זיכרון זכרונות שלום קסם רצון פחד אמונה מוח היגיון שמחה רגע רגעים',
};
const VAGUE_SETS = Object.fromEntries(Object.entries(VAGUE).map(([k, v]) => [k, new Set(v.split(' '))]));
const FILLERS = {
  es: new Set('el la los las un una unos unas de del a al en con por para sin y e o u que se me te le lo nos les mi tu su mis tus sus si no ni como pero mas ya es son fue era estoy estas esta soy eres yo ella nosotros cuando donde porque todo toda muy hay he has ha este esto ese eso'.split(' ')),
  en: new Set("a an the of to in on at for from with and or but as is are was were be been am it its i'm my your his her our their me him them us that this than if so i you he she we they do does don't not no all when where there here just what".split(' ')),
  he: new Set('את של על עם אל כי לא גם או אם זה מה אני אתה היא הוא אנחנו הם לי לך יש אין כל רק עוד כבר'.split(' ')),
};
// Words that cannot close a sentence: a line that ends there was cut in the middle.
const OPEN_ENDS = {
  es: new Set('el la los las un una unos unas de del al en con por para sin y o u que se me te le nos les mi tu su mis tus sus como pero tan muy cuando donde'.split(' ')),
  en: new Set('a an the of to and or but as my your his her our their so if than very is are was were be been am with from into'.split(' ')),
  he: new Set('את של על עם אל כי או אם'.split(' ')),
};
// Verbs, by form or by stem. A lyric may leave some lines without one; a list of things with no verbs tells nothing.
const VERBS = {
  es: new Set('es son era eran fue fui fuimos fueron soy eres somos esta estas estan estoy estaba hay habia hubo he has ha hemos han voy vas va vamos van iba ve ven veo vio vi ves vemos hago hace haces hacen hizo hice digo dice dices dicen dijo dije puedo puede puedes pudo quiero quiere quieres quiso tengo tiene tienes tienen tuvo tuve vengo viene vienes vino vine pongo pone puse puso se sabe sabes supe cae caen traigo trae traen trajo oigo oye oyen doy da das dan dio di salgo sale salen queda quedan huele huelen duele suena suenan cierra abre abren llueve duerme muere vuelve vuelvo vuelves cuento cuenta cuesta encuentro pierdo pierde sigo sigue siguen pido pide sirve siento siente miente rie rien juega juego empieza tiembla recuerdo recuerda muestra cuelga'.split(' ')),
  en: new Set("is are was were am be been has have had do does did can could will would should might must go goes went come comes came get gets got say says said see sees saw know knows knew think take takes took make makes made keep keeps kept leave leaves left tell tells told find found hear hears heard hold holds held stand stands stood sit sits sat run runs ran turn turns look looks call calls smell smells fall falls fell write writes wrote sing sings sang sleep sleeps slept wait waits want wants need needs feel feels felt let lets put puts read lose lost won't can't don't didn't isn't ain't i'm you're we're they're it's he's she's i've you've we've i'll you'll we'll there's that's shut shuts open opens close closes ring rings hang hangs drink drinks eat eats pay pays paid buy bought sell sells sold break breaks broke bring brings brought".split(' ')),
};
const STEMS = 'abraz abr acab acost agarr aguant alquil and apag apart apret arranc arrastr asom baj bail barr bes bord borr brill busc cal calent call cambi camin cant carg cerr cocin cog colg compr conoc conozc contest cort corr cos crec cruz cumpl deb dej desayun desped destroz dibuj dobl duch ech empuj encend enfri enseñ entr envolv escond escrib escuch esper extrañ firm fren frot fum gir golpe grit guard gust habl hered intent invit lav lade lanz levant limpi llam lleg llen llev llor mand manch marc mir moj mord necesit ol olvid pag par parec parti pas pein pele pes pint pis planch pleg pregunt prend promet quem quit rasc reconoc reconozc recog reg regal repart respir respond romp sac salud sent serv sob sopl sub suspir tap tard tembl tend termin tir toc tom toqu trabaj trag uel us vend viaj viv vol'.split(' ');
const ENDS = /^(o|a|as|e|es|amos|emos|imos|an|en|aba|abas|aban|ia|ias|ian|aste|iste|io|ieron|aron|are|ara|aras|aran|ando|iendo|ado|ido)$/;
const STEM_SET = new Set(STEMS.map(plain));
/** Does the line say that something happens? null when this language is not covered. */
export function hasVerb(text, lang) {
  if (!VERBS[lang]) return null;
  const words = wordsOf(text);
  if (lang === 'en') return words.some((w) => VERBS.en.has(w) || /(?:'ll|'ve|'re)$/.test(w) || (/.{2}(?:ed|ing)$/.test(w) && !/^(thing|nothing|something|everything|morning|evening|king|ring|spring|string|bed|red)$/.test(w)));
  return words.some((word, i) => {
    const w = plain(word);
    if (VERBS.es.has(w) && !(w === 'se' || w === 'da')) return true;
    if (/[óéí]$/.test(word) && w.length > 3) return true; // cerró, dejé, volví
    if (/(aba|abas|aban|abamos|ieron|aron|aste|iste|amos|emos|imos|ando|iendo|ria|rian)$/.test(w) && w.length > 5) return true;
    if (i && /^(me|te|se|nos|no|ya|lo|le|les)$/.test(plain(words[i - 1])) && /[aeo]n?s?$/.test(w)) return true;
    for (let k = 2; k < w.length; k++) if (STEM_SET.has(w.slice(0, k)) && ENDS.test(w.slice(k)) && !/^(el|la|los|las|un|una|del|al|mi|tu|su|de)$/.test(plain(words[i - 1] ?? ''))) return true;
    return false;
  });
}
const contentOf = (line, lang) => wordsOf(line).map(plain).filter((w) => w.length > 1 && !FILLERS[lang]?.has(w));

/** Worn phrases found in a line. */
export function wornIn(line, lang) {
  const text = ` ${wordsOf(line).map(plain).join(' ')} `;
  return (WORN[lang] ?? []).filter((x) => text.includes(` ${plain(x)}`));
}

const near = (value, wanted, slack) => Math.max(0, 1 - Math.max(0, Math.abs(value - wanted) - slack * 0.5) / Math.max(2, wanted * 0.4));

/**
 * Phrases of the sung melody of a section: [{ notes, strong: [0|1…] }]. A rest of a quarter note ends a phrase.
 * `strong` marks the notes that fall on a beat or are held.
 */
export function melodyPhrases(p, label, voice = null) {
  const track = voice ?? p.tracks.find((t) => t.kind === 'voice')?.id ?? p.tracks.find((t) => t.type === 'synth' && /voz|melod/i.test(t.name))?.id;
  const pattern = Object.values(p.patterns).find((x) => sectionKey(x.label) === sectionKey(label) && notesOf(x, track).length);
  if (!track || !pattern) return [];
  const notes = [...notesOf(pattern, track)].sort((a, b) => a.step - b.step || b.pitch - a.pitch).filter((n, i, all) => !i || n.step - all[i - 1].step >= 0.5);
  const phrases = [];
  let end = -Infinity;
  for (const n of notes) {
    if (n.step - end >= 4 || !phrases.length) phrases.push({ from: n.step, notes: 0, strong: [] });
    const f = phrases.at(-1);
    f.notes++;
    f.strong.push(Number(n.step % 4 < 0.5 || n.length >= 4));
    end = Math.max(end, n.step + n.length);
  }
  return phrases.filter((f) => f.notes > 1).slice(0, 16).map(({ from, ...f }) => ({ ...f, bar: Math.floor(from / STEPS_PER_BAR) }));
}

/** Share of a line's stresses that fall on strong notes, counting only the syllables that have a note. */
export function stressFit(stress, strong) {
  const n = Math.min(stress.length, strong.length);
  let hits = 0;
  let all = 0;
  for (let i = 0; i < n; i++) if (stress[i]) { all++; hits += strong[i]; }
  return all ? hits / all : 0.5;
}

/** Four words in a row that already appear in something written before. */
export function copiedFrom(line, written, lang, size = 4) {
  const w = wordsOf(line).map(plain);
  if (w.length < size) return false;
  const old = written.map((t) => ` ${wordsOf(t).map(plain).join(' ')} `);
  for (let i = 0; i + size <= w.length; i++) {
    const run = ` ${w.slice(i, i + size).join(' ')} `;
    if (old.some((t) => t.includes(run))) return true;
  }
  return false;
}

/** Is the line in the language that was asked for? Cheap check by letters and common words. */
export function inLanguage(text, lang) {
  const letters = String(text).match(/\p{L}/gu) ?? [];
  if (!letters.length) return false;
  const hebrew = letters.filter((c) => /[\u05d0-\u05ea]/.test(c)).length / letters.length;
  if (lang === 'he') return hebrew > 0.9;
  if (hebrew > 0.02 || letters.some((c) => /[^\p{Script=Latin}]/u.test(c))) return false;
  const words = wordsOf(text).map(plain);
  const mine = words.filter((w) => FILLERS[lang].has(w)).length;
  const other = words.filter((w) => FILLERS[lang === 'es' ? 'en' : 'es'].has(w) && !FILLERS[lang].has(w)).length;
  return other <= Math.max(1, mine);
}

const WEIGHTS = { sense: 0.22, syllables: 0.17, rhyme: 0.19, hook: 0.12, told: 0.08, stress: 0.05, fresh: 0.07, own: 0.04, concrete: 0.06 };
export const MEASURES = { sense: 'Frases naturales', syllables: 'Sílabas', rhyme: 'Rima', hook: 'Gancho', told: 'Cuenta algo', stress: 'Acentos', fresh: 'Sin tópicos', own: 'Originalidad', concrete: 'Imágenes concretas' };
/**
 * Limits for a model that has not been measured yet (see sense-scale.js).
 * How expected each word of a line is after the ones before it, on average (natural logarithm). Set with sentences of
 * our own, half plain and half absurd: below LOW it is almost always a sentence nobody would say.
 */
export const SENSE = { es: { high: -4.3, low: -7, odd: -6 }, en: { high: -4.3, low: -7, odd: -6 }, he: { high: -5.5, low: -10.5, odd: -8.7 } };
const senseOf = (mean, scale) => Math.max(0, Math.min(1, (mean - scale.low) / (scale.high - scale.low)));

/**
 * Measure one section.
 * @param {string[]} lines
 * @param {{ lang?: string, targets?: number[]|number, phrases?: object[], chorus?: boolean, hook?: string, sense?: object[], scale?: object, written?: string[] }} o
 *   hook: the phrase a chorus has to bring back. sense: per line, { mean, word } from the language model's own
 *   word frequencies, or null when nobody measured it. scale: the limits of that model, from learnScale.
 *   targets: syllables wanted per line. phrases: from melodyPhrases. written: other lyrics it must not repeat.
 * @returns {{ score: number, parts: Record<string, number>, lines: object[], sure: boolean }}
 */
export function measureLyric(lines, { lang = 'es', targets = null, phrases = [], chorus = false, hook = '', sense = null, scale = null, written = [] } = {}) {
  const limits = scale ?? SENSE[lang];
  const heard = lines.map((l) => hear(l, lang));
  const wanted = heard.map((_, i) => phrases[i % (phrases.length || 1)]?.notes ?? (Array.isArray(targets) ? targets[i % targets.length] : targets));
  const plainLines = lines.map((l) => wordsOf(l).map(plain).join(' '));
  const key = wordsOf(hook).map(plain).join(' ');
  const carries = plainLines.map((l) => Boolean(key) && ` ${l} `.includes(` ${key} `));
  const seen = new Set();
  const rows = heard.map((h, i) => {
    const faults = [];
    const again = seen.has(plainLines[i]); // a line that comes back on purpose is not a poor rhyme
    seen.add(plainLines[i]);
    let best = 0;
    let mate = -1;
    let twin = '';
    for (const d of [1, 2, 3, -1, -2, -3]) {
      const other = heard[i + d];
      if (!other) continue;
      let r = rhymes(h.end, other.end);
      const same = plainLines[i] === plainLines[i + d];
      if (r === 0.25) r = same ? 0.8 : 0; // a word does not rhyme with itself, unless the whole line comes back
      if (r && !same && h.end.last !== other.end.last && Math.min(h.end.last.length, other.end.last.length) > 3 && (h.end.last.endsWith(other.end.last) || other.end.last.endsWith(h.end.last))) r *= 0.5; // cantar, encantar
      if (h.end && h.end.last === other.end?.last && !same && !(carries[i] && carries[i + d])) twin = h.end.last;
      if (Math.abs(d) === 3) r *= 0.8;
      if (r > best) { best = r; mate = i + d; }
    }
    // A sung melody sets the count. Without one the number is a wish, and what matters is that lines pair up.
    const loose = phrases.length ? 1 : 3;
    const pair = heard[i + 2] ?? heard[i - 2] ?? heard[i + 1] ?? heard[i - 1];
    const count = wanted[i] ? (phrases.length || !pair ? near(h.syllables, wanted[i], loose) : 0.4 * near(h.syllables, wanted[i], loose) + 0.6 * Math.max(0, 1 - Math.max(0, Math.abs(h.syllables - pair.syllables) - 1) / 4)) : null;
    if (wanted[i] && Math.abs(h.syllables - wanted[i]) > loose) faults.push({ id: 'syllables', text: `${h.syllables} sílabas, mejor ${wanted[i]}` });
    if (twin) faults.push({ id: 'self', text: `«${twin}» rima consigo misma` });
    if (OPEN_ENDS[lang]?.has(plain(h.words.at(-1) ?? '')) || h.words.some((w, k) => w === h.words[k - 1] && w.length < 4 && !/^(no|si|sí|ya|la|oh|ah|ay)$/.test(w))) faults.push({ id: 'broken', text: 'La frase se queda a medias' });
    const natural = sense?.[i] ?? null;
    if (natural && natural.mean < limits.odd) faults.push({ id: 'sense', text: `Esta frase suena rara${natural.word ? `, sobre todo en «${natural.word}»` : ''}` });
    const worn = wornIn(h.text, lang);
    if (worn.length) faults.push({ id: 'fresh', text: `Frase muy usada: «${worn[0]}»` });
    const copied = copiedFrom(h.text, written, lang);
    if (copied) faults.push({ id: 'own', text: 'Repite algo que ya tienes escrito' });
    if (!inLanguage(h.text, lang)) faults.push({ id: 'language', text: 'No está en el idioma pedido' });
    const invented = lang === 'he' ? madeUp(h.text) ?? [] : [];
    if (invented.length) faults.push({ id: 'spelling', text: `«${invented[0]}» no existe en hebreo o está mal escrita` });
    const content = contentOf(h.text, lang);
    const vague = content.filter((w) => VAGUE_SETS[lang]?.has(w)).length;
    const fit = phrases.length ? stressFit(h.stress, phrases[i % phrases.length].strong) : null;
    if (fit !== null && fit < 0.4) faults.push({ id: 'stress', text: 'Los acentos caen fuera de los golpes de la melodía' });
    return { text: h.text, syllables: h.syllables, wanted: wanted[i] ?? null, stress: h.stress, end: h.end?.last ?? '', count, rhyme: again ? 0.8 : best, mate, worn: worn.length, copied, twin, natural: natural && senseOf(natural.mean, limits), verb: hasVerb(h.text, lang), vague: content.length ? vague / content.length : 0, fit, sure: h.sure, faults };
  });
  // Every other line may stay loose (ABCB), but nothing rhyming at all is a fault.
  const rhymed = rows.map((r) => r.rhyme).sort((a, b) => b - a);
  const half = rhymed.slice(0, Math.max(2, Math.ceil(rows.length / 2)));
  const rhyme = rows.length > 1 ? 0.8 * avg(half) + 0.2 * avg(rhymed) : 0.5;
  for (const [i, r] of rows.entries()) if (rows.length > 1 && r.rhyme < 0.2 && rows[r.mate]?.rhyme !== 1 && i % 2) r.faults.push({ id: 'rhyme', text: 'No rima con ningún verso cercano' });
  if (chorus && key && !carries.some(Boolean)) rows[0]?.faults.push({ id: 'hook', text: `Falta la frase del estribillo: «${hook}»` });
  const verbs = rows.filter((r) => r.verb !== null);
  const known = rows.filter((r) => r.natural !== null);
  const parts = {
    // The worst sentence is the one people notice.
    ...(known.length && { sense: 0.5 * avg(known.map((r) => r.natural)) + 0.5 * Math.min(...known.map((r) => r.natural)) }),
    syllables: rows.some((r) => r.count !== null) ? avg(rows.map((r) => r.count ?? 1)) : evenness(rows.map((r) => r.syllables)),
    rhyme,
    stress: rows.some((r) => r.fit !== null) ? avg(rows.map((r) => r.fit ?? 0.5)) : swing(rows),
    hook: chorus && key ? [0, 0.6][carries.filter(Boolean).length] ?? 1 : comesBack(plainLines, chorus),
    ...(verbs.length > 1 && { told: Math.min(1, (verbs.filter((r) => r.verb).length / verbs.length) * 1.5) }),
    fresh: Math.max(0, 1 - (rows.reduce((s, r) => s + r.worn, 0) / rows.length) * 2),
    own: Math.max(0, 1 - (rows.filter((r) => r.copied).length / rows.length) * 2),
    concrete: Math.max(0, Math.min(1, 1.15 - avg(rows.map((r) => r.vague)) * 2.6)),
  };
  const used = Object.entries(WEIGHTS).filter(([k]) => k in parts);
  let score = used.reduce((s, [k, w]) => s + w * parts[k], 0) / used.reduce((s, [, w]) => s + w, 0);
  // One thing done badly pulls the whole down: a perfect rhyme does not make up for a borrowed phrase.
  score *= 0.6 + 0.4 * Math.min(...Object.values(parts).map((v) => Math.min(1, v * 1.4)));
  // What nobody forgives: a word rhymed with itself, a sentence cut in half, a sentence that says nothing.
  score *= 0.85 ** rows.filter((r) => r.faults.some((f) => ['self', 'broken', 'sense', 'spelling'].includes(f.id))).length;
  const foreign = rows.filter((r) => r.faults.some((f) => f.id === 'language')).length / rows.length;
  score *= 1 - 0.8 * foreign;
  return { score: Math.round(score * 100), parts, lines: rows, sure: rows.every((r) => r.sure) };
}

const avg = (a) => (a.length ? a.reduce((s, x) => s + x, 0) / a.length : 0);
/** Lines of similar length, two by two, when nobody said how long they should be. */
function evenness(counts) {
  if (counts.length < 2) return 0.6;
  const steps = counts.slice(0, -1).map((c, i) => Math.min(Math.abs(c - counts[i + 1]), Math.abs(c - (counts[i + 2] ?? c + 9))));
  return Math.max(0, 1 - avg(steps) / 5);
}
/** Without a melody: neighbouring lines that carry their stresses in the same places sing to the same tune. */
function swing(rows) {
  const pairs = rows.slice(0, -1).map((r, i) => {
    const o = [rows[i + 1], rows[i + 2]].filter(Boolean).map((x) => {
      const n = Math.min(r.stress.length, x.stress.length);
      let same = 0;
      for (let k = 0; k < n; k++) same += Number(r.stress[k] === x.stress[k]);
      return n ? same / Math.max(r.stress.length, x.stress.length) : 0;
    });
    return Math.max(...o);
  });
  return pairs.length ? Math.min(1, avg(pairs) * 1.15) : 0.5;
}
/** A chorus needs something that comes back; a verse should not say the same twice. */
function comesBack(lines, chorus) {
  const repeated = lines.filter((l, i) => l && lines.some((o, j) => j !== i && o === l)).length / lines.length;
  const words = lines.map((l) => l.split(' '));
  const starts = words.filter((w, i) => w.length > 2 && words.some((o, j) => j !== i && o.slice(0, 3).join(' ') === w.slice(0, 3).join(' '))).length / lines.length;
  if (!chorus) return Math.max(0, 1 - repeated * 1.5);
  const amount = Math.max(repeated, starts * 0.85);
  return amount < 0.2 ? 0.35 + amount : amount > 0.75 ? 0.7 : 1;
}

/** How much of what the idea promised can be found in the lyric: 0…1. Endings may change, so words are compared by their start. */
export function thread(sections, things, lang) {
  const stem = (w) => (lang === 'he' ? w.replace(/^[והבלכמש](?=.{3})/, '') : w.slice(0, 5));
  const said = new Set(sections.flatMap((s) => s.lines).flatMap((l) => contentOf(l, lang)).map(stem));
  const list = things.map((t) => contentOf(t, lang).map(stem)).filter((t) => t.length);
  return list.length ? Math.min(1, list.filter((t) => t.some((w) => said.has(w))).length / Math.min(4, list.length)) : 1;
}

/** End words that close lines in two different sections: the sign of a lyric that goes round in circles. */
export function tiredEnds(sections) {
  const where = new Map();
  const seen = new Set();
  sections.forEach((s, i) => {
    const text = s.lines.join('|');
    if (seen.has(text)) return; // the chorus, coming back
    seen.add(text);
    for (const l of new Set(s.lines.map((x) => wordsOf(x).map(plain).at(-1)))) if (l) where.set(l, [...(where.get(l) ?? []), i]);
  });
  return [...where].filter(([, at]) => at.length > 1).map(([word]) => word);
}
/** One figure for the whole lyric. The chorus counts double, and the weakest part pulls everything down. */
export function measureSong(sections) {
  const all = sections.map((s) => ({ w: s.chorus ? 2 : 1, score: s.measure.score }));
  const mean = all.reduce((s, x) => s + x.w * x.score, 0) / Math.max(1, all.reduce((s, x) => s + x.w, 0));
  const tired = sections[0]?.lines ? tiredEnds(sections).length : 0;
  return Math.max(0, Math.round(0.75 * mean + 0.25 * Math.min(100, ...all.map((x) => x.score)) - 3 * tired));
}
