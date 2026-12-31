// «Que crezca el estribillo»: the music steps back in the verses so that the chorus has somewhere to go.
// Turning the chorus up only pushes the limiter; what makes it feel big is what comes before it.
import { curveOf, tidy } from './curves.js';
import { baseValue, norm } from './project.js';

/** Decibels under the chorus for each part of a song, at full strength. */
const BELOW = [
  [/coro|estribillo|drop|chorus|hook/i, 0], [/precoro|subida|build|pre-?chorus/i, 2.2], [/par[oó]n|breakdown/i, 1.2],
  [/verso|estrofa|verse/i, 4], [/puente|bridge/i, 4.5], [/intro/i, 2.5], [/solo|instrumental/i, 0.6], [/final|outro/i, 2],
];
const PRE = /precoro|pre-?chorus|subida|build/i;
export const isChorus = (label) => !PRE.test(label) && BELOW[0][0].test(label);
export function stepBack(label) {
  if (PRE.test(label)) return 2.2;
  return BELOW.find(([re]) => re.test(label))?.[1] ?? 2;
}
export const isSinger = (t) => t.synth?.engine === 'vocal' || (t.type === 'audio' && /\b(voz|voces|voice|vocal|vocals|vox|canto|cantante|coros?)\b/i.test(t.name));

export const GROWTH = { soft: ['Un poco', 0.4], clear: ['Se nota', 0.7], big: ['A lo grande', 1] };
const RAMP = 4; // steps: one beat is enough not to hear a fader

/** Why a song cannot grow, in words for the person; null when it can. */
export function whyNot(p) {
  const labels = p.sections.map((s) => s.label);
  if (!labels.length) return 'La canción no tiene secciones. Ponles nombre en el arreglo y vuelve.';
  if (!labels.some(isChorus)) return 'No hay ninguna sección que se llame Coro, Estribillo o Drop.';
  if (labels.every(isChorus)) return 'Todas las secciones son estribillo: no hay de dónde crecer.';
  return null;
}

/**
 * Write the volume of the music, and the room of the voice, along the sections. A track that already
 * has a curve drawn by hand keeps it.
 * @returns {{ moved: string[], kept: string[] }} names of the tracks
 */
export function growChorus(p, amount = 0.7) {
  const out = { moved: [], kept: [] };
  if (whyNot(p)) return out;
  const sections = [...p.sections].sort((a, b) => a.start - b.start);
  const used = new Set(p.clips.map((c) => c.track));
  const write = (target, valueOf) => {
    const points = [];
    for (const s of sections) {
      const value = valueOf(s.label);
      const last = points.at(-1);
      if (last && Math.abs(last.value - value) < 1e-6) continue;
      // The way up happens before the chorus lands; the way down, once the next part has begun.
      if (last) {
        const up = value > last.value;
        points.push({ step: Math.max(last.step, up ? s.start - RAMP : s.start), value: last.value, shape: 'line' });
        points.push({ step: up ? s.start : s.start + RAMP, value, shape: 'line' });
      } else points.push({ step: s.start, value, shape: 'line' });
    }
    p.curves.push({ target, points: tidy(points) });
  };
  for (const t of p.tracks) {
    if (t.mixer.mute || (!used.has(t.id) && t.type === 'audio')) continue;
    const param = isSinger(t) ? 'reverb' : 'volume';
    const target = `${t.id}.${param}`;
    if (curveOf(p, target)) { out.kept.push(t.name); continue; }
    const base = baseValue(p, target);
    if (param === 'volume') write(target, (label) => norm('volume', base * 10 ** ((-stepBack(label) * amount) / 20)));
    else write(target, (label) => norm('reverb', Math.min(1, base + (isChorus(label) ? 0.14 * amount : 0))));
    out.moved.push(t.name);
  }
  return out;
}
