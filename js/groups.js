// Track groups (buses): plain data, routing rules and who is heard.
// A group sums its tracks and has its own strip: fader, pan, sends, equalizer and effects.
import { FX_FILTERS, FX_SPEC, MIXER_SPEC, pick } from './project.js';
import { isFrozen } from './frozen.js';
import { KINDS } from './tracks.js';
import { uid } from './util.js';

export const MAX_GROUPS = 8;
export const GROUP_COLORS = ['#ff7a6b', '#6f8cff', '#4fd6a8', '#f3c14b', '#c58bff', '#45c8e8', '#ff8fc0', '#a9c46c'];

/** Usual families, offered when a group is created. */
export const FAMILIES = [
  { id: 'drums', name: 'Batería', color: '#ff7a6b', has: (t) => t.type === 'drum' },
  { id: 'bass', name: 'Bajo', color: '#6f8cff', has: (t) => t.kind === 'bass' },
  { id: 'music', name: 'Música', color: '#4fd6a8', has: (t) => t.type === 'synth' && !['bass', 'voice'].includes(t.kind) },
  { id: 'voices', name: 'Voces', color: '#f3c14b', has: (t) => ['voice', 'mic'].includes(t.kind) },
];

export const groupsOf = (p) => p.groups ?? [];
export const groupById = (p, id) => (id ? groupsOf(p).find((g) => g.id === id) : undefined);
export const isGroup = (x) => !x.type; // tracks always have one
export const membersOf = (p, id) => p.tracks.filter((t) => t.group === id);

/** A new group changes nothing by itself: 0 dB, centred, no effects. */
export function makeGroup(p, { name, color } = {}) {
  const n = groupsOf(p).length;
  return normalizeGroup({ id: uid('g'), name: name ?? `Grupo ${n + 1}`, color: color ?? GROUP_COLORS.find((c) => !groupsOf(p).some((g) => g.color === c)) ?? GROUP_COLORS[n % GROUP_COLORS.length] });
}

function normalizeGroup(src) {
  return {
    id: src.id,
    name: typeof src.name === 'string' && src.name.trim() ? src.name.trim().slice(0, 40) : 'Grupo',
    color: /^#[0-9a-f]{6}$/i.test(src.color ?? '') ? src.color.toLowerCase() : GROUP_COLORS[0],
    folded: src.folded === true,
    mixer: { ...pick(MIXER_SPEC, src.mixer, { volume: 1 }), duckFrom: src.mixer?.duckFrom ?? null, mute: src.mixer?.mute === true, solo: src.mixer?.solo === true },
    fx: normalizeFx(src.fx),
  };
}

export function normalizeFx(fx) {
  return { ...pick(FX_SPEC, fx), filterType: FX_FILTERS.includes(fx?.filterType) ? fx.filterType : 'off', compMode: fx?.compMode === 'full' ? 'full' : 'quick', compEdited: fx?.compEdited === true || fx?.compMode === 'full' };
}

/** Repair groups, the group of each track and the source of each ducking. `p.tracks` is already clean. */
export function normalizeRouting(p, raw) {
  const taken = new Set(p.tracks.map((t) => t.id));
  p.groups = [];
  for (const src of Array.isArray(raw.groups) ? raw.groups : []) {
    if (p.groups.length >= MAX_GROUPS || typeof src?.id !== 'string' || !/^[\w-]{1,64}$/.test(src.id) || src.id === 'master' || taken.has(src.id)) continue;
    taken.add(src.id);
    p.groups.push(normalizeGroup(src));
  }
  const wanted = new Map(raw.tracks.filter(Boolean).map((t) => [t.id, t]));
  for (const t of p.tracks) {
    const src = wanted.get(t.id);
    t.group = groupById(p, src?.group) ? src.group : null;
    t.mixer.duckFrom = src?.mixer?.duckFrom ?? null;
  }
  for (const x of [...p.tracks, ...p.groups]) if (!p.tracks.some((t) => t.id === x.mixer.duckFrom && t.id !== x.id)) x.mixer.duckFrom = null;
}

// ---------- who is heard ----------

/** Is this track heard? Its own mute and its group's always win; a solo on a group opens all its tracks. */
export function audible(p, t) {
  const g = groupById(p, t.group);
  if (t.mixer.mute || g?.mixer.mute) return false;
  if (t.mixer.solo || g?.mixer.solo) return true;
  return !p.tracks.some((x) => x.mixer.solo && !isFrozen(p, x)) && !groupsOf(p).some((x) => x.mixer.solo && p.tracks.some((y) => y.group === x.id));
}
/** Level of a track while others are soloed: 0, or `rest` when the listener wants the others in the background. */
export const heardLevel = (p, t, rest = 0) => (audible(p, t) ? 1 : muted(p, t) ? 0 : rest);
/** Muted by its own button or by its group's, whatever is soloed. */
export const muted = (p, t) => t.mixer.mute || Boolean(groupById(p, t.group)?.mixer.mute);

export const usesComp = (x) => (x.fx.compMode === 'full' ? true : x.fx.comp >= 0.01);
/** Effects that react to the sum: their result is not the sum of each track on its own. */
export const isNonLinear = (g) => usesComp(g) || g.fx.drive >= 0.01 || g.fx.amp >= 0.01 || g.fx.crush >= 0.01;

/** Tracks that must be rendered together: those of one group, or one track alone. */
export function renderUnits(p, tracks) {
  const units = [];
  const byGroup = new Map();
  for (const t of tracks) {
    const g = groupById(p, t.group);
    if (g && byGroup.has(g.id)) byGroup.get(g.id).tracks.push(t);
    else {
      const unit = { group: g ?? null, tracks: [t] };
      units.push(unit);
      if (g) byGroup.set(g.id, unit);
    }
  }
  return units;
}

/** One entry per exported stem. A group whose effects react to the sum leaves as one file. */
export function stemUnits(p, tracks) {
  return renderUnits(p, tracks).flatMap((u) => (u.group && isNonLinear(u.group)
    ? [{ track: { id: u.group.id, name: u.group.name, group: true, members: u.tracks.map((t) => t.name) }, ids: u.tracks.map((t) => t.id) }]
    : u.tracks.map((t) => ({ track: t, ids: [t.id] }))));
}

/** Order of the strips in the mixer: each group appears with its tracks where its first track is. */
export function mixerOrder(p) {
  const units = renderUnits(p, p.tracks);
  for (const g of groupsOf(p)) if (!units.some((u) => u.group === g)) units.push({ group: g, tracks: [] });
  return units;
}

// ---------- edits (call them inside app.commit) ----------

export function addGroup(p, options = {}) {
  if (groupsOf(p).length >= MAX_GROUPS) return null;
  const g = makeGroup(p, options);
  (p.groups ??= []).push(g);
  for (const id of options.tracks ?? []) routeTrack(p, id, g.id);
  return g;
}

export function routeTrack(p, trackId, groupId) {
  const t = p.tracks.find((x) => x.id === trackId);
  if (t) t.group = groupById(p, groupId)?.id ?? null;
}

/** The tracks stay and go back to the master. */
export function removeGroup(p, id) {
  p.groups = groupsOf(p).filter((g) => g.id !== id);
  for (const t of p.tracks) if (t.group === id) t.group = null;
}

/** Call after deleting a track: whoever made room for it goes back to the kick. */
export function forgetTrack(p, id) {
  for (const x of [...p.tracks, ...groupsOf(p)]) if (x.mixer.duckFrom === id) x.mixer.duckFrom = null;
}

/** Families that still have ungrouped tracks, ready to become a group. */
export function suggestedGroups(p) {
  return FAMILIES.map((f) => ({ ...f, tracks: p.tracks.filter((t) => !t.group && KINDS[t.kind] && f.has(t)).map((t) => t.id) })).filter((f) => f.tracks.length);
}
