// Shape of what a cover knows about a song. Apart from traits.js, so that reading a project does not load the whole studio.
import { MODES } from '../theory.js';
import { clamp } from '../util.js';

export const SLICES = 64;
export const MOTIFS = ['noche', 'mar', 'fuego', 'ciudad', 'bosque', 'lluvia', 'sol', 'amor'];

const levels = (raw, n, max = 100) => Array.from({ length: n }, (_, i) => Math.round(clamp(raw?.[i], 0, max, 0)));
const word = (x, n = 40) => (typeof x === 'string' ? x.slice(0, n) : '');
/** What the words of the song name: things and one place, each with the word that said it and how often. Null when there is nothing. */
function toldOf(raw) {
  const one = (x) => (Array.isArray(x) && /^[a-z]{2,16}$/.test(x[0] ?? '') && typeof x[1] === 'string' ? [x[0], x[1].slice(0, 24), Math.round(clamp(x[2], 0, 999, 0) * 100) / 100] : null);
  const things = (Array.isArray(raw?.things) ? raw.things : []).slice(0, 12).map(one).filter(Boolean);
  const place = one(raw?.place);
  return things.length || place ? { things, place } : null;
}
/** Traits read from a file: every number in its range, nothing else kept. */
export function normalizeTraits(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const themes = (Array.isArray(raw.themes) ? raw.themes : []).slice(0, 5).filter((x) => /^[a-z]{2,14}$/.test(x?.[0] ?? '')).map((x) => [x[0], clamp(x[1], 0, 100, 1)]);
  const bands = Object.fromEntries(['energy', 'low', 'mid', 'high'].map((k) => [k, levels(raw[k], SLICES)]));
  const told = toldOf(raw.told);
  return {
    v: 1, bpm: Math.round(clamp(raw.bpm, 40, 220, 110)), key: Math.round(clamp(raw.key, 0, 11, 9)), mode: MODES[raw.mode] ? raw.mode : 'aeolian', minor: raw.minor === true,
    id: word(raw.id), family: word(raw.family) || 'pop', scene: /^[a-z0-9]{1,40}$/.test(raw.scene ?? '') ? raw.scene : null, ...bands,
    sections: (Array.isArray(raw.sections) ? raw.sections : []).slice(0, 24).map((s) => ({ label: word(s?.label, 24), at: Math.round(clamp(s?.at, 0, 1000, 0)), len: Math.round(clamp(s?.len, 0, 1000, 0)), energy: Math.round(clamp(s?.energy, 0, 100, 0)) })),
    beat: Object.fromEntries(['kick', 'snare', 'hat'].map((k) => [k, levels(raw.beat?.[k], 16)])),
    tune: (Array.isArray(raw.tune) ? raw.tune : []).slice(0, 48).map((n) => [Math.round(clamp(n?.[0], 0, 1000, 0)), Math.round(clamp(n?.[1], 0, 100, 0)), Math.round(clamp(n?.[2], 1, 64, 1))]),
    parts: (Array.isArray(raw.parts) ? raw.parts : []).slice(0, 14).map((x) => ({ kind: word(x?.kind, 12), amount: Math.round(clamp(x?.amount, 0, 100, 0)), play: /^[01]{48}$/.test(x?.play ?? '') ? x.play : '1'.repeat(48) })),
    solo: /^[a-z0-9-]{1,40}$/.test(raw.solo ?? '') ? raw.solo : null,
    mood: Object.fromEntries(['dark', 'force', 'acoustic'].map((k) => [k, Math.round(clamp(raw.mood?.[k], 0, 100, 50))])),
    motif: MOTIFS.includes(raw.motif) ? raw.motif : null,
    ...(themes.length && { themes }),
    ...(told && { told }),
    ...(raw.heard === true && { heard: true }),
  };
}
