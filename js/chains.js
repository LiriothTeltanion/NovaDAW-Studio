// Effect chains and mixes that can be kept and used again, on another track or in another song.
// A chain is every insert of a track plus its tone and its sends; volume, pan and ducking stay with the track.
import { addGroup, groupById, groupsOf, normalizeFx } from './groups.js';
import { defaultFx, FX_SPEC, MASTER_SPEC, MIXER_SPEC, pick } from './project.js';
import { clamp, uid } from './util.js';

const TONE = ['low', 'mid', 'high'];
const SENDS = ['reverb', 'delay'];
const LOG = new Set(['filterFreq', 'filterQ', 'lowCut', 'highCut', 'lowFreq', 'bellFreq', 'midFreq', 'highFreq', 'chorusRate', 'compAttack', 'compRelease', 'compRatio']);
const some = (keys, src) => Object.fromEntries(keys.map((k) => [k, clamp(src?.[k], MIXER_SPEC[k][0], MIXER_SPEC[k][1], 0)]));

export const chainOf = (x) => ({ fx: normalizeFx(x.fx), mixer: some([...TONE, ...SENDS], x.mixer) });
export const MAX_KEPT = 60;
export const MAX_MIXES = 20;

/** Chains that come with the app. `fits` lists the kinds of track they were thought for. */
const make = (id, name, text, fits, fx = {}, mixer = {}) => ({ id, name, text, fits, chain: { fx: { ...defaultFx(), ...fx }, mixer: some([...TONE, ...SENDS], mixer) } });
const comp = (compThreshold, compRatio, compAttack, compRelease, compMakeup = 0, compKnee = 8) => ({ compMode: 'full', compEdited: true, compThreshold, compRatio, compAttack, compRelease, compMakeup, compKnee });
const DRUMS = ['kick', 'snare', 'clap', 'hat', 'openhat', 'crash', 'ride', 'tom', 'perc', 'rim', 'cowbell', 'shaker'];
const VOICES = ['mic', 'voice', 'audio'];
export const CHAINS = [
  make('firm', 'Golpe firme', 'Aprieta el golpe y limpia el barro.', ['kick', 'snare', 'tom'], { ...comp(-16, 4, 0.02, 0.12, 3), drive: 0.12, bell: -3, bellFreq: 320, bellQ: 1.1, lowCut: 28 }, { high: 2 }),
  make('crushed', 'Aplastada a propósito', 'Batería gorda, sucia y con cuerpo.', DRUMS, { ...comp(-30, 9, 0.004, 0.09, 7), drive: 0.35, crush: 0.12, highCut: 12000 }, { mid: 2 }),
  make('air', 'Brillo con aire', 'Quita graves que no suenan y abre arriba.', ['hat', 'openhat', 'crash', 'ride', 'shaker', 'clap', 'snare'], { lowCut: 320, highFreq: 9000 }, { high: 3, reverb: 0.12 }),
  make('anchor', 'Bajo anclado', 'Parejo de nota a nota y con armónicos para el móvil.', ['bass'], { ...comp(-20, 4, 0.012, 0.16, 3), drive: 0.2, lowCut: 32, bell: 2, bellFreq: 850, bellQ: 0.8, midFreq: 260 }, { mid: -2 }),
  make('teeth', 'Bajo con dientes', 'Saturado y presente, para que se oiga entre guitarras.', ['bass'], { ...comp(-24, 6, 0.006, 0.12, 4), drive: 0.55, lowCut: 38, bell: 3, bellFreq: 1600, bellQ: 0.9, highCut: 7000 }),
  make('backdrop', 'Al fondo', 'Ancho y lejano: acompaña sin estorbar.', ['pad', 'strings', 'keys', 'organ', 'choir'], { chorus: 0.45, chorusRate: 0.35, lowCut: 180, bell: -3, bellFreq: 2500, bellQ: 0.7, highCut: 9500 }, { reverb: 0.5 }),
  make('tape', 'Cinta vieja', 'Agudos gastados, algo de vaivén y calor.', ['keys', 'pad', 'arp', 'lead', 'guitar', 'pluck', 'audio'], { drive: 0.3, chorus: 0.28, chorusRate: 0.22, lowCut: 90, highCut: 6500, ...comp(-22, 3, 0.03, 0.25, 2) }, { delay: 0.12 }),
  make('front', 'Delante de todos', 'Presencia para que la melodía cuente la historia.', ['lead', 'guitar', 'pluck', 'brass', 'bells', 'arp'], { ...comp(-20, 3.5, 0.012, 0.14, 3), lowCut: 150, bell: 3, bellFreq: 3000, bellQ: 0.8, drive: 0.1 }, { delay: 0.2, reverb: 0.15 }),
  make('clear', 'Voz clara', 'Limpia, pareja y cercana.', VOICES, { ...comp(-22, 3.5, 0.006, 0.12, 4), lowCut: 90, bell: -3, bellFreq: 300, bellQ: 1.2, midFreq: 3500, highFreq: 10000 }, { mid: 2, high: 3, reverb: 0.16, delay: 0.06 }),
  make('hall', 'Voz enorme', 'Para el coro: brillante, con eco y mucha sala.', VOICES, { ...comp(-26, 4.5, 0.005, 0.14, 5), lowCut: 130, highFreq: 9000, chorus: 0.14 }, { high: 4, reverb: 0.42, delay: 0.26 }),
  make('phone', 'Por teléfono', 'Estrecha y rota, para una frase o una intro.', [...VOICES, 'keys', 'lead'], { lowCut: 420, highCut: 3300, drive: 0.42, bell: 5, bellFreq: 1400, bellQ: 1.3 }),
  make('robot', 'Radio rota', 'Pocos bits, filtro y mala señal.', [...VOICES, ...DRUMS, 'keys', 'lead', 'arp'], { crush: 0.6, drive: 0.25, filterType: 'bandpass', filterFreq: 1500, filterQ: 0.9 }),
  make('stack', 'Muro de guitarras', 'Amplificador, corte de graves y un hueco para la voz.', ['guitar'], { amp: 0.72, lowCut: 95, bell: -3, bellFreq: 2800, bellQ: 0.9, highCut: 9500, ...comp(-14, 2.5, 0.02, 0.15, 1) }),
  make('dive', 'Bajo el agua', 'Todo tapado, para transiciones y despedidas.', ['pad', 'keys', 'arp', 'lead', 'audio', 'strings'], { filterType: 'lowpass', filterFreq: 620, filterQ: 2.2, chorus: 0.3, chorusRate: 0.18 }, { reverb: 0.4 }),
];

/** Chains for a kind of track: the ones thought for it first. */
export const chainsFor = (kind) => [...CHAINS].sort((a, b) => b.fits.includes(kind) - a.fits.includes(kind));

const OPEN = { lowpass: 18000, highpass: 40 };
const between = (key, a, b, x) => (LOG.has(key) && a > 0 && b > 0 ? a * (b / a) ** x : a + (b - a) * x);

/** The point between two chains: 0 leaves the first, 1 is the second. */
export function blend(from, to, x) {
  if (x >= 1) return structuredClone(to);
  if (x <= 0) return structuredClone(from);
  const a = { ...from.fx };
  const b = { ...to.fx };
  const quick = (fx) => fx.compMode === 'quick' && !(fx.comp > 0);
  // What was off starts from doing nothing, not from its resting numbers.
  if (a.filterType === 'off') a.filterFreq = OPEN[b.filterType] ?? b.filterFreq;
  if (b.filterType === 'off') b.filterFreq = OPEN[a.filterType] ?? a.filterFreq;
  if (quick(a) && b.compMode === 'full') Object.assign(a, { compThreshold: b.compThreshold, compRatio: 1, compMakeup: 0, compAttack: b.compAttack, compRelease: b.compRelease });
  if (quick(b) && a.compMode === 'full') Object.assign(b, { compThreshold: a.compThreshold, compRatio: 1, compMakeup: 0, compAttack: a.compAttack, compRelease: a.compRelease });
  const fx = Object.fromEntries(Object.keys(FX_SPEC).map((k) => [k, between(k, a[k], b[k], x)]));
  const full = a.compMode === 'full' || b.compMode === 'full';
  return {
    fx: { ...fx, filterType: b.filterType === 'off' ? a.filterType : b.filterType, compMode: full ? 'full' : 'quick', compEdited: full },
    mixer: Object.fromEntries([...TONE, ...SENDS].map((k) => [k, between(k, from.mixer[k], to.mixer[k], x)])),
  };
}
export function applyChain(x, chain) {
  x.fx = normalizeFx(chain.fx);
  Object.assign(x.mixer, some([...TONE, ...SENDS], chain.mixer));
}

/** Pedals that are on, in the order the sound goes through them: [name, how much 0…1]. */
export function pedals({ fx, mixer }) {
  const eq = Math.max(...TONE.map((k) => Math.abs(mixer[k])), Math.abs(fx.bell)) / 6;
  const list = [
    ['Filtro', fx.filterType === 'off' ? 0 : 0.8],
    ['Amplificador', fx.amp], ['Saturación', fx.drive], ['Bits', fx.crush],
    ['Tono', Math.max(eq, fx.lowCut > 21 || fx.highCut < 19900 ? 0.5 : 0)],
    ['Compresor', fx.compMode === 'full' ? clamp((fx.compRatio - 1) / 6, 0, 1, 0) : fx.comp],
    ['Chorus', fx.chorus], ['Eco', mixer.delay], ['Sala', mixer.reverb],
  ];
  return list.filter(([, v]) => v > 0.005).map(([name, v]) => [name, Math.min(1, v)]);
}

/** Kept chains from storage or a file. */
export const normalizeChains = (list) => (Array.isArray(list) ? list : []).filter((c) => c?.chain && typeof c.name === 'string' && c.name.trim()).slice(0, MAX_KEPT)
  .map((c) => ({ id: typeof c.id === 'string' ? c.id.slice(0, 40) : uid('n'), name: c.name.trim().slice(0, 40), from: typeof c.from === 'string' ? c.from.slice(0, 40) : '', chain: { fx: normalizeFx(c.chain.fx), mixer: some([...TONE, ...SENDS], c.chain.mixer) } }));

// ---------- whole mixes ----------

const plain = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\d+/g, '').trim();
const MASTER_KEYS = Object.keys(MASTER_SPEC).filter((k) => k !== 'countIn');

/** Everything about how a song is mixed and nothing about what it plays. */
export function mixOf(p, name) {
  const strip = (x) => ({ id: x.id, name: x.name, mixer: pick(MIXER_SPEC, x.mixer), fx: normalizeFx(x.fx) });
  return {
    id: uid('n'), name,
    tracks: p.tracks.map((t) => ({ ...strip(t), kind: t.kind, group: t.group ?? null, duckFrom: t.mixer.duckFrom ?? null })),
    groups: groupsOf(p).map((g) => ({ ...strip(g), color: g.color })),
    master: { ...Object.fromEntries(MASTER_KEYS.map((k) => [k, p.master[k]])), limiter: p.master.limiter, delayBeats: p.master.delayBeats },
  };
}
export const normalizeMixes = (list) => (Array.isArray(list) ? list : []).filter((m) => m && Array.isArray(m.tracks) && m.tracks.length && typeof m.name === 'string' && m.name.trim()).slice(0, MAX_MIXES).map((m) => {
  const strip = (x) => ({ id: String(x.id ?? '').slice(0, 64), name: String(x.name ?? '').slice(0, 40), mixer: pick(MIXER_SPEC, x.mixer), fx: normalizeFx(x.fx) });
  return {
    id: typeof m.id === 'string' ? m.id.slice(0, 40) : uid('n'), name: m.name.trim().slice(0, 40),
    tracks: m.tracks.filter((t) => t && typeof t === 'object').slice(0, 64).map((t) => ({ ...strip(t), kind: String(t.kind ?? '').slice(0, 20), group: typeof t.group === 'string' ? t.group : null, duckFrom: typeof t.duckFrom === 'string' ? t.duckFrom : null })),
    groups: (Array.isArray(m.groups) ? m.groups : []).filter((g) => g && typeof g === 'object').slice(0, 8).map((g) => ({ ...strip(g), color: /^#[0-9a-f]{6}$/i.test(g.color ?? '') ? g.color : undefined })),
    master: { ...pick(MASTER_SPEC, m.master), limiter: m.master?.limiter !== false, delayBeats: m.master?.delayBeats },
  };
});

/** Which strip of a kept mix goes with each track: same name and kind, then same kind, never twice. */
export function matchMix(mix, p) {
  const left = new Set(mix.tracks);
  const out = new Map();
  const take = (test) => {
    for (const t of p.tracks) {
      if (out.has(t.id)) continue;
      const found = [...left].find((x) => test(x, t));
      if (found) { out.set(t.id, found); left.delete(found); }
    }
  };
  take((x, t) => x.kind === t.kind && x.name === t.name);
  take((x, t) => x.kind === t.kind && plain(x.name) === plain(t.name));
  take((x, t) => x.kind === t.kind);
  return out;
}

/** Bring a mix to this song. `pairs`: Map track id → strip. `parts`: what to bring. */
export function applyMix(p, mix, pairs, { level = true, chain = true, groups = true, master = true } = {}) {
  const now = new Map([...pairs].map(([id, strip]) => [strip.id, id])); // old track → track here
  const buses = new Map();
  if (groups) {
    for (const g of mix.groups) {
      if (![...pairs.values()].some((s) => s.group === g.id)) continue;
      const bus = groupsOf(p).find((x) => x.name === g.name) ?? addGroup(p, { name: g.name, color: g.color });
      if (!bus) continue;
      const mine = groupById(p, bus.id);
      Object.assign(mine.mixer, g.mixer);
      mine.fx = normalizeFx(g.fx);
      buses.set(g.id, bus.id);
    }
  }
  for (const [id, strip] of pairs) {
    const t = p.tracks.find((x) => x.id === id);
    if (!t) continue;
    if (chain) applyChain(t, strip);
    if (level) {
      const { volume, pan, duck } = strip.mixer;
      Object.assign(t.mixer, { volume, pan, duck });
      const from = now.get(strip.duckFrom);
      if (from && from !== id) t.mixer.duckFrom = from;
    }
    if (buses.has(strip.group)) t.group = buses.get(strip.group);
  }
  if (master) Object.assign(p.master, Object.fromEntries(MASTER_KEYS.map((k) => [k, mix.master[k]])), { limiter: mix.master.limiter }, mix.master.delayBeats ? { delayBeats: mix.master.delayBeats } : {});
}
