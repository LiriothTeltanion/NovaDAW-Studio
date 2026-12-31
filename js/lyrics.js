// Lyrics: syllables and rhymes in Spanish, English and Hebrew, [Section] parsing and placing
// syllables on the sung melody.

import { lyricText, notesOf } from './project.js';

const VOWEL = /[aeiouáéíóúü]/i;
const STRONG = /[aeoáéíóú]/i; // accented í/ú break a diphthong
const CLUSTERS = new Set(['bl', 'br', 'cl', 'cr', 'dr', 'fl', 'fr', 'gl', 'gr', 'kl', 'kr', 'pl', 'pr', 'tr', 'tl', 'ch', 'll', 'rr']);

/** Split one Spanish word into syllables (good enough for singing, not a dictionary). */
export function syllabify(word) {
  const w = word.toLowerCase();
  const letters = [...w];
  // «y» sings as a vowel only at the end of a word: hoy, muy, rey.
  const isV = (c, i) => VOWEL.test(c) || (c === 'y' && i === letters.length - 1 && i > 0);
  // Find vowel nuclei, splitting hiatus between two strong vowels.
  const nuclei = [];
  let i = 0;
  while (i < letters.length) {
    if (isV(letters[i], i)) {
      let j = i + 1;
      while (j < letters.length && isV(letters[j], j) && !(STRONG.test(letters[j - 1]) && STRONG.test(letters[j]))) j++;
      nuclei.push([i, j]);
      i = j;
    } else i++;
  }
  if (nuclei.length <= 1) return [word];
  const cuts = [];
  for (let k = 0; k < nuclei.length - 1; k++) {
    const from = nuclei[k][1];
    const to = nuclei[k + 1][0];
    const cons = w.slice(from, to);
    let split;
    if (cons.length <= 1) split = from;
    else if (cons.length === 2) split = CLUSTERS.has(cons) ? from : from + 1;
    else if (cons.length === 3) split = CLUSTERS.has(cons.slice(1)) ? from + 1 : from + 2;
    else split = from + 2;
    cuts.push(split);
  }
  const out = [];
  let start = 0;
  for (const c of cuts) {
    out.push(word.slice(start, c));
    start = c;
  }
  out.push(word.slice(start));
  return out.filter(Boolean);
}

const SECTION_ALIASES = {
  estribillo: 'coro', chorus: 'coro', hook: 'coro', gancho: 'coro', פזמון: 'coro',
  verse: 'verso', estrofa: 'verso', בית: 'verso', bridge: 'puente', גשר: 'puente',
  precoro: 'pre', preestribillo: 'pre', prechorus: 'pre', subida: 'pre', outro: 'final', cierre: 'final', סיום: 'final', פתיחה: 'intro',
};

/** Normalize a section or pattern label for matching: «Coro 2», «Estribillo» and «פזמון» → «coro». */
export function sectionKey(label) {
  const key = String(label ?? '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z\u05d0-\u05ea]/g, '');
  return SECTION_ALIASES[key] ?? (key || 'verso');
}

/**
 * The page of lyrics of the section number `i` of a song. Several pages can share a name: the second
 * «Verso» of the song reads the second page called «Verso». With fewer pages than sections, a chorus
 * keeps its last page for the last time it sounds; anything else repeats the last page it has.
 * @param {{ label: string }[]} pages in the order of the notebook
 * @param {string[]} labels names of the sections, in the order they sound
 */
export function pageFor(pages, labels, i) {
  const name = (label) => String(label ?? '').trim().toLowerCase();
  const key = sectionKey(labels[i]);
  const same = pages.filter((l) => sectionKey(l.label) === key);
  const exact = same.filter((l) => name(l.label) === name(labels[i]));
  const twins = labels.map((label, at) => at).filter((at) => (exact.length ? name(labels[at]) === name(labels[i]) : sectionKey(labels[at]) === key));
  // «Verso» and «Verso 2» written, and two sections called just «Verso»: a page that no section claims fills in.
  const claimed = new Set(labels.map(name));
  const list = !exact.length ? same : exact.length < twins.length ? same.filter((l) => exact.includes(l) || !claimed.has(name(l.label))) : exact;
  if (list.length < 2) return list[0] ?? null;
  const turn = twins.indexOf(i);
  if (key === 'coro' && twins.length > list.length) return turn === twins.length - 1 ? list.at(-1) : list[Math.min(turn, list.length - 2)];
  return list[Math.min(turn, list.length - 1)];
}

/** The page of a section of a project. */
export function pageOf(p, section, pages = p.lyricBook) {
  const order = [...p.sections].sort((a, b) => a.start - b.start);
  return pageFor(pages, order.map((s) => s.label), order.indexOf(section));
}

/**
 * Parse lyrics with [Section] headers into syllables per section.
 * Text before the first header belongs to «verso». A repeated header adds nothing (the pattern repeats).
 */
export function parseLyrics(text) {
  const sections = {};
  let current = 'verso';
  for (const raw of String(text ?? '').split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) continue;
    const header = line.match(/^\[(.+)\]$/);
    if (header) {
      const key = sectionKey(header[1]);
      current = sections[key] ? null : key; // a repeated header is the same pattern again: skip it
      continue;
    }
    if (!current) continue;
    const words = line.replace(/[¿?¡!.,;:()"«»…]/g, ' ').split(/\s+/).filter(Boolean);
    (sections[current] ??= []).push(...words.flatMap(syllabify));
  }
  return sections;
}

/** Syllable counts per section, used by the generator to write one note per syllable. */
export function lyricCounts(text) {
  return Object.fromEntries(Object.entries(parseLyrics(text)).map(([k, v]) => [k, v.length]));
}

/**
 * Put each section's syllables on the «voice» notes of the patterns with that label, in time order.
 * Returns how many syllables were placed and how many were left over.
 */
export function assignLyrics(project, voiceId = 'voice') {
  const sections = parseLyrics(lyricText(project));
  let placed = 0;
  let leftover = 0;
  for (const pattern of Object.values(project.patterns)) {
    const syl = sections[sectionKey(pattern.label)];
    const notes = [...notesOf(pattern, voiceId)].sort((a, b) => a.step - b.step || b.pitch - a.pitch);
    if (!syl) continue;
    notes.forEach((n, i) => {
      if (i < syl.length) {
        n.syl = syl[i];
        placed++;
      } else delete n.syl;
    });
    leftover += Math.max(0, syl.length - notes.length);
  }
  return { placed, leftover };
}

// ---------- songwriting help: metre and rhyme ----------

const wordsOf = (line) => String(line).normalize('NFC').toLowerCase().match(/[\p{L}\p{M}'’]+/gu) ?? [];
const plain = (w) => w.normalize('NFD').replace(/[\u0300\u0301\u0302\u0308]/g, '').normalize('NFC');

function englishSyllables(word) {
  let w = word.replace(/['’]/g, '');
  if (w.length <= 3) return 1;
  w = w.replace(/(?:[^laeiouy]es|[^td]ed|[^laeiouy]e)$/, (m) => m[0]).replace(/^y/, '');
  return Math.max(1, (w.match(/[aeiouy]{1,2}/g) ?? []).length);
}

/** Hebrew without vowel points hides most vowels, so this is an estimate (exact when niqqud is written). */
function hebrewSyllables(word) {
  const points = word.match(/[\u05b1-\u05bb\u05c7]/g);
  if (points) return points.length;
  const letters = [...word.replace(/[^\u05d0-\u05ea]/g, '')];
  let count = 0;
  let loose = 0;
  const flush = (atEnd) => {
    count += atEnd && count > 0 && loose === 1 ? 0 : Math.ceil(loose / 2);
    loose = 0;
  };
  letters.forEach((c, i) => {
    const last = i === letters.length - 1;
    if (i > 0 && ('וי'.includes(c) || (last && c === 'ה')) && loose > 0) {
      loose--;
      flush(false);
      count++;
    } else if ('אהע'.includes(c) && !last && !'וי'.includes(letters[i + 1])) {
      flush(false);
      count++;
    } else loose++;
  });
  flush(true);
  return Math.max(1, count);
}

/** Sung syllables of a line. Spanish joins vowels between words («la‿arena»), as singers do. */
export function countSyllables(line, lang = 'es') {
  const words = wordsOf(line);
  if (lang === 'en') return words.reduce((sum, w) => sum + englishSyllables(w), 0);
  if (lang === 'he') return words.reduce((sum, w) => sum + hebrewSyllables(w), 0);
  let total = 0;
  words.forEach((w, i) => {
    total += syllabify(w).length;
    const next = words[i + 1];
    if (next && /[aeiouáéíóúü]$|[^aeiou]y$|^y$/.test(w) && /^h?[aeiouáéíóú]/.test(next) && !/^h?[iu][eao]/.test(next)) total--;
  });
  return Math.max(0, total);
}

const HE_FINALS = { ך: 'כ', ם: 'מ', ן: 'נ', ף: 'פ', ץ: 'צ', ט: 'ת', ק: 'כ', ח: 'כ', ע: 'א' };

/** Sound of a word from its last stressed vowel: { full, vowels } (consonant and assonant rhyme). */
export function rhymeKey(word, lang = 'es') {
  const w = wordsOf(word).at(-1);
  if (!w) return null;
  if (lang === 'he') {
    const letters = [...w.replace(/[^\u05d0-\u05ea]/g, '')].map((c) => HE_FINALS[c] ?? c);
    return letters.length ? { full: letters.slice(-2).join(''), vowels: null } : null;
  }
  if (lang === 'en') {
    const base = w.replace(/['’]/g, '');
    const m = base.match(/([aeiouy]+[^aeiouy]*(?:e[sd]?)?)$/);
    const full = (m?.[1] ?? base).replace(/^(?:igh|y|ie|ye)(?=t?$)/, 'ai').replace(/^i([^aeiou])e$/, 'ai$1').replace(/^ea|^ee/, 'ii').replace(/ght$/, 't');
    return { full, vowels: null };
  }
  const syl = syllabify(w);
  let stress = syl.findIndex((s) => /[áéíóú]/.test(s));
  if (stress < 0) stress = syl.length === 1 || /[^aeiouns]$/.test(w) ? syl.length - 1 : syl.length - 2;
  const tail = syl.slice(stress).join('');
  const nucleus = tail.search(/[aeiouáéíóúü]/);
  // In a diphthong the strong or accented vowel carries the rhyme: «cielo» → «elo».
  const from = tail.slice(nucleus).replace(/^[iuü](?=[aeoáéó])/, '').replace(/^qu/, '');
  const full = plain(from).replace(/qu/g, 'k').replace(/c(?=[ei])|z/g, 's').replace(/c/g, 'k').replace(/v/g, 'b').replace(/ll/g, 'y').replace(/h/g, '').replace(/y$/, 'i');
  const v = [...full].filter((c) => 'aeiou'.includes(c));
  return { full, vowels: v.length > 1 ? `${v[0]}${v.at(-1)}` : v[0] ?? full };
}

/** Rhyme letters of a stanza: [{ letter, soft }] per line; soft marks an assonant match. Blank lines give null. */
export function rhymeScheme(lines, lang = 'es') {
  const groups = [];
  const out = lines.map((line) => {
    const key = rhymeKey(line, lang);
    if (!key) return null;
    let g = groups.find((x) => x.full === key.full);
    let soft = false;
    if (!g && key.vowels) {
      g = groups.find((x) => x.vowels === key.vowels);
      soft = Boolean(g);
    }
    if (!g) groups.push((g = { ...key, letter: String.fromCharCode(65 + (groups.length % 26)), count: 0 }));
    g.count++;
    return { g, soft };
  });
  return out.map((x) => x && { letter: x.g.letter, soft: x.soft, alone: x.g.count < 2 });
}

const BANK = {
  es: 'amor calor dolor color motor temblor rumor interior alrededor mejor corazón canción razón prisión habitación perdón estación neón rincón balcón avión ciudad verdad soledad oscuridad libertad mitad tempestad edad noche coche reproche derroche cielo hielo vuelo suelo consuelo desvelo anhelo vida herida salida partida medida perdida dormida encendida día melodía todavía alegría fantasía energía poesía melancolía mío frío vacío río desafío luna fortuna ninguna laguna una fuego juego luego ciego ruego viento momento lento intento aliento movimiento tiento mar volar soñar gritar cantar lugar bailar respirar empezar esperar despertar brillar sol control alcohol farol caracol voz veloz atroz feroz adiós dos reloj piel miel papel cruel cartel hotel nivel fiel luz cruz autobús azul camino destino vecino divino latino mañana ventana lejana campana semana gana alma calma palma arena cadena condena pena llena buena sirena sueño dueño pequeño empeño risa brisa prisa camisa ceniza sonrisa lluvia rubia mirada nada madrugada carretera espera primavera frontera afuera bandera primera marea pelea idea tarea roto foto moto remoto espejo lejos reflejo consejo viejo sombra alfombra nombra silencio nadie aire baile calle valle detalle fin jardín sinfín pasado lado helado callado mojado cansado tejado norte corte puerta despierta abierta incierta desierta secreto quieto completo amuleto ruido olvido latido perdido sentido vestido corrido estrella huella botella bella centella',
  en: 'night light sight fight right tonight bright flight fire wire higher desire liar choir heart start apart part dark spark park mark rain pain chain again train brain insane vein sky high fly lie die cry goodbye why eye alone stone phone home bone unknown grown thrown day away stay say play grey gray decay love above glove shove enough time rhyme climb crime dream scream stream team seem cream sea free me be key memory gravity energy sound ground around found bound down town crown drown clown blue you true through new knew few view room bloom doom soon moon tune fall call wall small all gold cold old hold told bold soul control roll hole whole mind find kind blind behind signed sun run one gun done undone fade made shade afraid parade name flame game same shame frame door floor more before war shore word heard bird breath death air there care stare everywhere nowhere glass past last fast blast cast hand land stand sand understand song long wrong strong belong road load code ghost most coast lost cost frost street beat heat feet sleep deep keep weep',
  he: 'אהבה תקווה מנגינה תשובה לבד פחד יד לילה שמיים מים ירושלים בינתיים עיניים ידיים כוכבים חברים אנשים ימים געגועים פרחים דרכים מילים חלומות לילות דמעות מקומות שנות רחובות קולות אור שחור לחזור מור גבול כחול חול גדול הכול יום חלום שלום מקום אדום פתאום לב כואב אוהב כוכב עכשיו זהב סתיו גשם שם נשם רוח כוח לברוח לשכוח פתוח שמש נפש חופש אש רגש זמן לאן כאן ישן עשן מוכן בית זית דרך ערך שקט רגע מגע נוגע יודע שומע לרקוד לעמוד סוד עוד כבוד שיר עיר מהיר קיר להגיד תמיד עתיד נגיד מחר אחר נשאר מדבר דבר עבר',
};

/** Words that rhyme with the given one, exact sounds first. A small own list, to unblock ideas. */
export function rhymesFor(word, lang = 'es', limit = 14) {
  const key = rhymeKey(word, lang);
  const self = wordsOf(word).at(-1);
  if (!key) return [];
  const exact = [];
  const soft = [];
  for (const w of new Set(BANK[lang].split(' '))) {
    if (w === self) continue;
    const k = rhymeKey(w, lang);
    if (k.full === key.full) exact.push({ word: w, soft: false });
    else if (key.vowels && k.vowels === key.vowels) soft.push({ word: w, soft: true });
  }
  return [...exact, ...soft].slice(0, limit);
}
