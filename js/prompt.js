// «Crear desde una idea»: read a free Spanish (or English) description and turn it into
// generator settings. Pure keyword rules, no network: every decision is listed back to the user.
import { GENRES } from './genres.js';
import { KEY_LETTERS } from './theory.js';

const fold = (t) => String(t ?? '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');

/** Extra words that point at a subgenre, besides its own name. */
const SUB_WORDS = {
  outrun: ['outrun', 'retro', 'ochentas', '80s', 'neon', 'synthwave'],
  darksynth: ['darksynth', 'dark synth', 'cyberpunk'],
  dreamwave: ['dreamwave', 'nostalg', 'chillwave'],
  metalcore: ['metalcore', 'breakdown'],
  djent: ['djent', 'progresivo metal', 'tesseract'],
  blackgaze: ['blackgaze', 'shoegaze', 'post-metal'],
  posthardcore: ['post-hardcore', 'posthardcore', 'emo rock'],
  boombap: ['boom bap', 'boombap', 'old school', 'hip hop clasico'],
  trap: ['trap', '808'],
  lofi: ['lofi', 'lo-fi', 'chill beats', 'estudiar'],
  deep: ['deep house'],
  tech: ['tech house'],
  progressive: ['progressive house', 'progresivo'],
  minimal: ['minimal'],
  industrial: ['industrial'],
  melodic: ['melodic techno', 'techno melodico'],
  liquid: ['liquid', 'drum and bass', 'dnb', 'drum & bass'],
  neuro: ['neuro', 'neurofunk'],
  jungle: ['jungle', 'breakbeat'],
  synthpop: ['synthpop', 'synth pop', 'pop'],
  altpop: ['alt pop', 'altpop', 'indie pop'],
  emorap: ['emo rap', 'emorap', 'emo trap'],
  ambient: ['ambient', 'ambiental', 'relajante'],
  darkambient: ['dark ambient', 'terror', 'horror', 'misterio'],
  cinematic: ['cinematic', 'cinematico', 'epico', 'pelicula', 'trailer', 'orquestal'],
  reggaeton: ['reggaeton', 'regueton', 'dembow', 'perreo'],
  romantico: ['reggaeton romantico', 'regueton romantico', 'romantico', 'romantica', 'amor', 'sensual', 'balada urbana'],
  moombahton: ['moombahton'],
  altrock: ['rock alternativo', 'alt rock', 'alternative rock'], classicrock: ['rock clasico', 'classic rock', 'rock and roll'], punk: ['punk rock'], poppunk: ['pop punk', 'pop-punk'], bluesrock: ['blues'], surfrock: ['surf'],
  israelirock: ['rock israeli', 'rock hebreo', 'israeli'], mizrahi: ['mizraji', 'mizrahi', 'oud', 'darbuka'], thrash: ['thrash metal'], power: ['power metal', 'epico metal'], industrialmetal: ['metal industrial'], gothic: ['metal gotico', 'gothic metal', 'gotico'],
  hyperpop: ['hyper pop'], popvariant: ['pop comercial', 'pop de radio'], kpop: ['k-pop', 'k pop', 'pop coreano'], folkpop: ['folk'], ballad: ['balada pop', 'balada'], gfunk: ['g-funk', 'g funk', 'costa oeste'], trapmetal: ['trap metal', 'metal trap'],
  bossa: ['bossa', 'bosanova'], roots: ['reggae'], garage: ['uk garage', '2 step', '2-step'], electro: ['electro'], cumbia: ['cumbia'], soulvariant: ['soul'], rnb: ['rnb', 'r&b', 'r and b'], gospel: ['gospel'], afrobeat: ['afrobeat', 'afro'],
};

const MOOD = [
  { words: ['triste', 'melancol', 'nostalg', 'llorar', 'sad'], mode: 'aeolian', bpm: -6, note: 'triste → menor natural, un poco más lento' },
  { words: ['alegre', 'feliz', 'happy', 'verano', 'fiesta'], mode: 'ionian', bpm: 4, note: 'alegre → mayor' },
  { words: ['oscur', 'dark', 'sombr', 'tenebros'], mode: 'phrygian', note: 'oscuro → frigio' },
  { words: ['epic', 'sonador', 'magic', 'espacial'], mode: 'lydian', note: 'épico o soñador → lidio' },
  { words: ['esperanz', 'funk', 'groove'], mode: 'dorian', note: 'esperanza → dórico' },
  { words: ['exotic', 'arabe', 'oriental', 'desierto'], mode: 'phrygianDominant', note: 'exótico → frigio dominante' },
  { words: ['dramatic', 'neoclasic'], mode: 'harmonicMinor', note: 'dramático → menor armónica' },
  { words: ['romantic', 'amor', 'sensual', 'enamor'], mode: 'aeolian', bpm: -4, note: 'romántico → menor cálido, tempo relajado' },
];

const MODE_WORDS = [
  ['menor armonica', 'harmonicMinor'], ['frigio dominante', 'phrygianDominant'], ['pentatonica menor', 'minorPentatonic'],
  ['pentatonica mayor', 'majorPentatonic'], ['pentatonica', 'minorPentatonic'], ['dorico', 'dorian'], ['frigio', 'phrygian'],
  ['lidio', 'lydian'], ['mixolidio', 'mixolydian'], ['eolico', 'aeolian'], ['locrio', 'locrian'], ['jonico', 'ionian'], ['blues', 'blues'],
];

const SOLFEGE = { do: 0, re: 2, mi: 4, fa: 5, sol: 7, la: 9, si: 11 };

const VOICES = [
  { words: ['femenin', 'mujer', 'aguda', 'soprano', 'chica', 'female'], set: { formant: 1.17, octave: 0 }, note: 'voz femenina' },
  { words: ['masculin', 'hombre', 'grave', 'baritono', 'chico', 'male'], set: { formant: 0.88, octave: -1 }, note: 'voz masculina' },
  { words: ['robot', 'vocoder', 'autotune', 'auto-tune'], set: { vibDepth: 0, drift: 0, glide: 15, brightness: 0.8 }, note: 'voz robótica y afinada' },
  { words: ['susurr', 'whisper', 'intima', 'suave'], set: { breath: 0.55, consonants: 0.4 }, note: 'voz íntima con aire' },
  { words: ['potente', 'rasgad', 'grito', 'power'], set: { brightness: 0.9, vibDepth: 55 }, note: 'voz potente' },
];

function findKey(text) {
  // «en la menor», «en fa# mayor» or «tonalidad de re»; a bare «en la playa» is not a key.
  const solfa = text.match(/\ben (do|re|mi|fa|sol|la|si)( ?(#|sostenido|bemol|b))?( (mayor|menor))/)
    ?? text.match(/\btonalidad (?:de )?(do|re|mi|fa|sol|la|si)( ?(#|sostenido|bemol|b))?( (mayor|menor))?/);
  if (solfa) {
    let key = SOLFEGE[solfa[1]];
    if (/#|sostenido/.test(solfa[3] ?? '')) key += 1;
    if (/^b|bemol/.test(solfa[3] ?? '')) key -= 1;
    return { key: (key + 12) % 12, quality: solfa[5] };
  }
  const letter = text.match(/\b([a-g])(#|b)?(m|min|maj| minor| major| menor| mayor)\b/);
  if (letter) {
    let key = KEY_LETTERS.indexOf(letter[1].toUpperCase());
    if (letter[2] === '#') key += 1;
    if (letter[2] === 'b') key -= 1;
    const q = letter[3].trim();
    return { key: (key + 12) % 12, quality: q === 'm' || q === 'min' || q === 'minor' || q === 'menor' ? 'menor' : 'mayor' };
  }
  return null;
}

/**
 * Turn an idea into generator options.
 * @returns {{genreId, subId, key, mode, bpm, parts, voice, notes: string[]}}
 */
export function parseIdea(idea) {
  const text = ` ${fold(idea)} `;
  const notes = [];
  // Subgenre: most specific match wins (longest matched word).
  let best = null;
  for (const genre of GENRES) {
    for (const sub of genre.subgenres) {
      for (const w of [fold(sub.name), ...(SUB_WORDS[sub.id] ?? [])]) {
        if (text.includes(w) && (!best || w.length > best.len)) best = { genre, sub, len: w.length };
      }
    }
    if (!best && text.includes(fold(genre.name))) best = { genre, sub: genre.subgenres[0], len: 0 };
  }
  // «Reggaetón» plus a romantic word means the romantic subgenre.
  if (best?.sub.id === 'reggaeton' && /romant|amor|sensual|enamor/.test(text)) best = { ...best, sub: best.genre.subgenres.find((s) => s.id === 'romantico') ?? best.sub };
  const { genre, sub } = best ?? { genre: GENRES[0], sub: GENRES[0].subgenres[0] };
  notes.push(best ? `estilo: ${genre.name} · ${sub.name}` : `estilo no reconocido: uso ${genre.name} · ${sub.name}`);

  let mode = sub.mode;
  let bpm = sub.bpm;
  for (const m of MOOD) {
    if (m.words.some((w) => text.includes(w))) {
      if (!(m.mode === 'aeolian' && ['aeolian', 'harmonicMinor', 'phrygian', 'dorian'].includes(mode))) mode = m.mode;
      bpm += m.bpm ?? 0;
      notes.push(m.note);
      break;
    }
  }
  const modeWord = MODE_WORDS.find(([w]) => text.includes(w));
  if (modeWord) {
    mode = modeWord[1];
    notes.push(`modo pedido: ${modeWord[0]}`);
  }

  let key = sub.key;
  const k = findKey(text);
  if (k) {
    key = k.key;
    if (!modeWord && k.quality === 'menor' && ['ionian', 'lydian', 'mixolydian', 'majorPentatonic'].includes(mode)) mode = 'aeolian';
    if (!modeWord && k.quality === 'mayor' && !['ionian', 'lydian', 'mixolydian', 'majorPentatonic'].includes(mode)) mode = 'ionian';
    notes.push(`tonalidad pedida: ${KEY_LETTERS[key]}${k.quality === 'menor' ? 'm' : k.quality === 'mayor' ? '' : ''}`);
  }

  const bpmMatch = text.match(/(\d{2,3})\s*(bpm|pulsos|ppm)/) ?? text.match(/\ba (\d{2,3})\b(?! ?(voces|personas|veces|anos))/);
  if (bpmMatch) {
    bpm = Number(bpmMatch[1]);
    notes.push(`tempo pedido: ${bpm} BPM`);
  } else if (/\blent[oa]\b|\bslow\b|tranquil/.test(text)) {
    bpm -= 10;
    notes.push('lento → −10 BPM');
  } else if (/rapid[oa]|\bfast\b|energ|intens/.test(text)) {
    bpm += 10;
    notes.push('rápido → +10 BPM');
  }
  bpm = Math.max(40, Math.min(220, Math.round(bpm)));

  const parts = { drums: true, bass: true, arp: true, pad: true, voice: true };
  if (/instrumental|sin voz|sin vocal/.test(text)) {
    parts.voice = false;
    notes.push('instrumental: sin voz');
  }
  if (/sin bateria|sin drums|sin percusion/.test(text)) {
    parts.drums = false;
    notes.push('sin batería');
  }
  if (/sin bajo/.test(text)) parts.bass = false;
  if (/sin acordes|sin colchon|sin pad/.test(text)) parts.pad = false;

  const voice = {};
  if (parts.voice) {
    for (const v of VOICES) {
      if (v.words.some((w) => text.includes(w))) {
        Object.assign(voice, v.set);
        notes.push(v.note);
      }
    }
  }
  return { genreId: genre.id, subId: sub.id, key, mode, bpm, parts, voice, notes };
}
