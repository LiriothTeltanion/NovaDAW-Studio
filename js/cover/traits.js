// What a cover knows about a song: a small, plain summary taken from the notes, the mix and the words.
// It travels inside the cover, so the picture stays the same after the song changes, until somebody asks to read it again.
import { clipEnd } from '../arrange.js';
import { LIBRARY_PRESETS } from '../library/presets.js';
import { lyricText, notesOf, patternSteps, songSteps, stepsOf, STEPS_PER_BAR } from '../project.js';
import { sceneOf, STYLES } from '../styles.js';
import { MODES } from '../theory.js';
import { clamp } from '../util.js';

export const SLICES = 64;
const LOW = new Set(['kick', 'bass', 'tom']);
const HIGH = new Set(['hat', 'openhat', 'ride', 'crash', 'perc', 'cowbell', 'bells', 'arp']);
const PLAYED = new Set(['acoustic', 'keys', 'strings']);
const pc = (x) => Math.round(clamp(x, 0, 1, 0) * 100);

/** Places and weather a song talks about, in Spanish, English and Hebrew. The most named one wins. */
const MOTIFS = {
  noche: /\b(noches?|luna|estrellas?|madrugada|oscur\w*|sombras?|nights?|moon|stars?|midnight|dark\w*|shadows?)\b|ליל\S*|ירח|כוכב\S*|חושך/g,
  mar: /\b(mar|mares|olas?|playa|oc[eé]ano|orilla|barcos?|r[ií]o|agua|sea|ocean|waves?|beach|shore|river|water)\b|(?<![א-ת])ה?ים(?![א-ת])|גלים|חוף|מים|נהר/g,
  fuego: /\b(fuego|arde\w*|llamas?|cenizas?|quema\w*|incendio|fire|burn\w*|flames?|ash(?:es)?)\b|אש(?![א-ת])|להב\S*|אפר/g,
  ciudad: /\b(ciudad\w*|calles?|sem[aá]foros?|edificios?|taxis?|autobus\w*|city|streets?|lights?|traffic|downtown)\b|עיר|רחוב\S*|אורות/g,
  bosque: /\b(bosque|[aá]rbol\w*|hojas?|flores?|flor|jard[ií]n|ra[ií]ces|forest|trees?|leaves|flowers?|garden|roots)\b|יער|עצים|פרח\S*|גן(?![א-ת])/g,
  lluvia: /\b(lluvia|llueve|tormenta|nubes?|niebla|rain\w*|storm|clouds?|fog|mist)\b|גשם|סערה|ענן|עננים|ערפל/g,
  sol: /\b(sol|soles|amanec\w*|verano|d[ií]a|sun\w*|summer|dawn|sunrise|daylight)\b|שמש|קיץ|זריחה|שחר/g,
  amor: /\b(amor|coraz[oó]n|besos?|piel|abrazo\w*|love\w*|hearts?|kiss\w*|skin)\b|אהבה|לב(?![א-ת])|נשיק\S*/g,
};

export function motifOf(text) {
  const low = text.toLowerCase();
  let best = null;
  let most = 0;
  for (const [id, words] of Object.entries(MOTIFS)) {
    const n = low.match(words)?.length ?? 0;
    if (n > most) [best, most] = [id, n];
  }
  return best;
}

/** Family of styles and picture of the open song. */
export function styleOf(p) {
  const s = STYLES.find((x) => (x.template ? x.template === p.genre && !p.subgenre : x.genreId === p.genre && x.subId === p.subgenre));
  return { id: p.subgenre || p.genre || '', family: s?.family ?? 'pop', scene: s ? s.scene : sceneOf(p) };
}

const normal = (list) => { const max = Math.max(...list); return list.map((v) => (max > 0 ? pc(v / max) : 0)); };
/** Mean of `list` seen through `n` windows. */
export function resample(list, n) {
  return Array.from({ length: n }, (_, i) => {
    const from = (i * list.length) / n;
    const to = Math.max(from + 1, ((i + 1) * list.length) / n);
    let sum = 0;
    let count = 0;
    for (let k = Math.floor(from); k < Math.min(list.length, Math.ceil(to)); k++) { sum += list[k]; count++; }
    return count ? sum / count : 0;
  });
}

export function songTraits(p) {
  const placed = songSteps(p) > 0 && p.clips.some((c) => c.pattern);
  const pattern = p.patterns[p.currentPattern];
  const total = placed ? songSteps(p) : patternSteps(pattern);
  const clips = placed ? p.clips.filter((c) => !c.mute && c.track !== 'master')
    : p.tracks.filter((t) => t.type !== 'audio').map((t) => ({ track: t.id, pattern: p.currentPattern, start: 0, length: total, offset: 0 }));
  const bars = Math.max(1, Math.ceil(total / STEPS_PER_BAR));

  // Every hit and note, where it sounds in the song.
  const bands = { low: new Array(bars * 4).fill(0), mid: new Array(bars * 4).fill(0), high: new Array(bars * 4).fill(0) };
  const parts = new Map();
  const tunes = new Map();
  const beat = { kick: new Array(16).fill(0), snare: new Array(16).fill(0), hat: new Array(16).fill(0) };
  let events = 0;
  for (const c of clips) {
    const t = p.tracks.find((x) => x.id === c.track);
    if (!t || t.mixer.mute) continue;
    const part = parts.get(t.id) ?? parts.set(t.id, { kind: t.kind, preset: t.preset, amount: 0, play: new Array(48).fill(0) }).get(t.id);
    for (let i = Math.floor((c.start / total) * 48); i < Math.min(48, (clipEnd(c) / total) * 48); i++) part.play[i] = 1;
    const band = bands[LOW.has(t.kind) ? 'low' : HIGH.has(t.kind) ? 'high' : 'mid'];
    const loud = 0.25 + t.mixer.volume;
    const put = (at, v, length) => {
      if (at < c.start || at >= clipEnd(c)) return;
      events++;
      part.amount += v * Math.min(4, length);
      for (let q = Math.floor(at / 4); q <= Math.min(band.length - 1, Math.floor((at + length - 0.01) / 4)); q++) band[q] += v * loud * (length > 4 ? 0.55 : 1);
    };
    if (!c.pattern) { put(c.start, 0.7, c.length); continue; }
    const pat = p.patterns[c.pattern];
    const size = patternSteps(pat);
    const steps = t.type === 'drum' ? stepsOf(pat, t.id) : null;
    const notes = t.type === 'drum' ? [] : notesOf(pat, t.id);
    for (let from = c.start - (c.offset ?? 0); from < clipEnd(c); from += size) {
      if (steps) {
        const role = { kick: 'kick', snare: 'snare', clap: 'snare', hat: 'hat', openhat: 'hat', ride: 'hat', perc: 'hat' }[t.kind];
        for (let i = 0; i < size; i++) if (steps[i] > 0) { put(from + i, steps[i], 1); if (role) beat[role][i % 16] += steps[i]; }
      }
      for (const n of notes) if (n.step < size) {
        put(from + n.step, n.velocity, n.length);
        if (!['bass', 'pad'].includes(t.kind)) (tunes.get(t.id) ?? tunes.set(t.id, []).get(t.id)).push([from + n.step, n.pitch, n.length]);
      }
    }
  }
  const slices = (list) => normal(resample(list, SLICES));
  const all = bands.low.map((v, i) => v + bands.mid[i] + bands.high[i]);

  // The tune: the voice guide or the lead if they sing, else the busiest high part.
  const singing = (id) => ({ voice: 4, lead: 3, keys: 1.5, strings: 1.4, bells: 1.2 }[p.tracks.find((t) => t.id === id)?.kind] ?? 1);
  const melody = [...tunes].map(([id, notes]) => [notes, singing(id) * Math.min(40, notes.length) * (notes.reduce((s, n) => s + n[1], 0) / notes.length)]).sort((a, b) => b[1] - a[1])[0]?.[0] ?? [];
  melody.sort((a, b) => a[0] - b[0]);
  const every = Math.max(1, melody.length / 48);
  const shown = Array.from({ length: Math.min(48, melody.length) }, (_, i) => melody[Math.floor(i * every)]);
  const low = Math.min(...shown.map((n) => n[1]));
  const span = Math.max(1, Math.max(...shown.map((n) => n[1])) - low);

  const sum = (test) => [...parts.values()].filter(test).reduce((s, x) => s + x.amount, 0);
  const amount = Math.max(1, sum(() => true));
  const seconds = (total * 15) / p.bpm;
  const minor = MODES[p.mode].steps.includes(3);
  const style = styleOf(p);
  const recorded = [...parts.values()].filter((x) => LIBRARY_PRESETS[x.preset]).sort((a, b) => b.amount - a.amount);
  const force = clamp((p.bpm - 60) / 130, 0, 1) * 0.35 + clamp(events / seconds / 16, 0, 1) * 0.4 + clamp(sum((x) => ['kick', 'snare', 'guitar', 'crash'].includes(x.kind)) / amount, 0, 0.5) * 0.5;
  return {
    v: 1, bpm: p.bpm, key: p.key, mode: p.mode, minor, ...style,
    energy: slices(all), low: slices(bands.low), mid: slices(bands.mid), high: slices(bands.high),
    sections: (placed ? p.sections : []).slice(0, 24).map((s) => {
      const mine = all.slice(Math.floor(s.start / 4), Math.ceil((s.start + s.length) / 4));
      return { label: s.label, at: Math.round((s.start / total) * 1000), len: Math.round((s.length / total) * 1000), energy: pc(mine.reduce((a, b) => a + b, 0) / Math.max(1, mine.length) / Math.max(1e-6, ...all)) };
    }),
    beat: { kick: normal(beat.kick), snare: normal(beat.snare), hat: normal(beat.hat) },
    tune: shown.map(([at, pitch, length]) => [Math.round((at / total) * 1000), pc((pitch - low) / span), Math.min(64, Math.round(length))]),
    parts: [...parts.values()].sort((a, b) => b.amount - a.amount).slice(0, 14).map((x) => ({ kind: x.kind, amount: pc(x.amount / amount), play: x.play.join('') })),
    solo: recorded.map((x) => LIBRARY_PRESETS[x.preset].synth?.lib ?? LIBRARY_PRESETS[x.preset].synth?.library ?? null).find(Boolean) ?? null,
    mood: { dark: pc((minor ? 0.6 : 0.2) + (['phrygian', 'locrian', 'harmonicMinor'].includes(p.mode) ? 0.25 : 0) + (0.5 - clamp((p.bpm - 60) / 130, 0, 1)) * 0.2), force: pc(force), acoustic: pc(sum((x) => PLAYED.has(x.kind) || LIBRARY_PRESETS[x.preset]) / amount) },
    motif: motifOf(`${p.name}\n${p.name}\n${lyricText(p)}`),
  };
}

const list = (raw, n, max = 100) => Array.from({ length: n }, (_, i) => Math.round(clamp(raw?.[i], 0, max, 0)));
const word = (x, n = 40) => (typeof x === 'string' ? x.slice(0, n) : '');
/** Traits read from a file: every number in its range, nothing else kept. */
export function normalizeTraits(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const bands = Object.fromEntries(['energy', 'low', 'mid', 'high'].map((k) => [k, list(raw[k], SLICES)]));
  return {
    v: 1, bpm: Math.round(clamp(raw.bpm, 40, 220, 110)), key: Math.round(clamp(raw.key, 0, 11, 9)), mode: MODES[raw.mode] ? raw.mode : 'aeolian', minor: raw.minor === true,
    id: word(raw.id), family: word(raw.family) || 'pop', scene: /^[a-z0-9]{1,40}$/.test(raw.scene ?? '') ? raw.scene : null, ...bands,
    sections: (Array.isArray(raw.sections) ? raw.sections : []).slice(0, 24).map((s) => ({ label: word(s?.label, 24), at: Math.round(clamp(s?.at, 0, 1000, 0)), len: Math.round(clamp(s?.len, 0, 1000, 0)), energy: Math.round(clamp(s?.energy, 0, 100, 0)) })),
    beat: Object.fromEntries(['kick', 'snare', 'hat'].map((k) => [k, list(raw.beat?.[k], 16)])),
    tune: (Array.isArray(raw.tune) ? raw.tune : []).slice(0, 48).map((n) => [Math.round(clamp(n?.[0], 0, 1000, 0)), Math.round(clamp(n?.[1], 0, 100, 0)), Math.round(clamp(n?.[2], 1, 64, 1))]),
    parts: (Array.isArray(raw.parts) ? raw.parts : []).slice(0, 14).map((x) => ({ kind: word(x?.kind, 12), amount: Math.round(clamp(x?.amount, 0, 100, 0)), play: /^[01]{48}$/.test(x?.play ?? '') ? x.play : '1'.repeat(48) })),
    solo: /^[a-z0-9-]{1,40}$/.test(raw.solo ?? '') ? raw.solo : null,
    mood: Object.fromEntries(['dark', 'force', 'acoustic'].map((k) => [k, Math.round(clamp(raw.mood?.[k], 0, 100, 50))])),
    motif: MOTIFS[raw.motif] ? raw.motif : null,
    ...(raw.heard === true && { heard: true }),
  };
}

/** The same traits with the shape of the finished mix, measured on its samples instead of read from the notes. */
export function withMix(traits, channels, rate) {
  const size = channels[0].length;
  const slots = 256;
  const sums = { all: new Array(slots).fill(0), low: new Array(slots).fill(0), high: new Array(slots).fill(0) };
  const kLow = 1 - Math.exp((-2 * Math.PI * 180) / rate);
  const kHigh = 1 - Math.exp((-2 * Math.PI * 3500) / rate);
  let low = 0;
  let smooth = 0;
  for (let i = 0; i < size; i++) {
    let x = 0;
    for (const c of channels) x += c[i];
    x /= channels.length;
    low += (x - low) * kLow;
    smooth += (x - smooth) * kHigh;
    const s = Math.min(slots - 1, Math.floor((i / size) * slots));
    sums.all[s] += x * x;
    sums.low[s] += low * low;
    sums.high[s] += (x - smooth) ** 2;
  }
  const level = (list) => normal(resample(list.map((v) => Math.sqrt(v / (size / slots))), SLICES));
  return { ...traits, energy: level(sums.all), low: level(sums.low), mid: level(sums.all.map((v, i) => Math.max(0, v - sums.low[i] - sums.high[i]))), high: level(sums.high), heard: true };
}
