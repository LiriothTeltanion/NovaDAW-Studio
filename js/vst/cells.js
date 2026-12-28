// Plugins in the scenes: every cell is computed before a hand launches it, and enters when a turn begins.
import { audible } from '../groups.js';
import { effectsOf, fingerprint, instrumentWork, openTurn, trackSignature, turnAt, usesPlugin } from './model.js';
import { computeTurn, effectsAudio, explain, mark, nameOf, obtain, ready, release } from './playback.js';

/** The song with one turn of a cell and nothing else on its track: what its effects receive. */
const alone = (p, t, clip, { steps, local }) => ({ ...p, cells: null, curves: [], sections: [], playMode: 'song', clips: [{ ...clip, id: 'cell', track: t.id, mute: false, start: 0, length: steps, ...(clip.takes ? {} : { offset: local }) }] });

/** Name of the audio of a turn and how to compute it, or null when the turn is silent. */
function workOf(p, t, clip, turn) {
  if (effectsOf(t).length) {
    const q = alone(p, t, clip, turn);
    return { key: fingerprint(trackSignature(q, t, 'song')), compute: (signal, takes) => effectsAudio(q, t, 'song', takes, signal) };
  }
  if (!t.synth?.vst || clip.takes) return null;
  const notes = openTurn(p, t, p.patterns[clip.pattern], turn);
  if (!notes) return null;
  const work = instrumentWork(p, t, notes);
  return { key: work.key, compute: (signal) => computeTurn(work, signal) };
}

/** Keeps the audio of the cells of a song and says which one sounds at each step of a performance. */
export function createCells({ takes = () => null } = {}) {
  const kept = new Map(); // key → buffer, so that the general memory never drops a cell of these scenes
  const now = new Map(); // track → { start, clip, turn }: what this turn plays, decided when it begins
  let claim = null;

  /** Every different turn the scenes can play. An odd entry sounds different only when the song swings. */
  function wanted(p, scenes) {
    const out = new Map(); // track → Map(key → work)
    const entries = p.swing > 0 && p.session?.quant === 1 ? [0, 1] : [0];
    for (const t of p.tracks) {
      if (!usesPlugin(t)) continue;
      const list = new Map();
      for (const { cells } of scenes) {
        const cell = cells[t.id];
        if (!cell || cell.keep || !(cell.takes || p.patterns[cell.pattern])) continue;
        for (const start of entries) {
          const clip = { ...cell, start };
          const first = turnAt(p, clip, start);
          for (const turn of [first, ...(first.local ? [turnAt(p, clip, start + first.steps)] : [])]) {
            const work = workOf(p, t, clip, turn);
            if (work) list.set(work.key, work);
          }
        }
      }
      if (list.size) out.set(t, list);
    }
    return out;
  }

  return {
    /** Compute what the scenes need. `first` goes before the rest and is what the returned promise waits for. */
    prepare(p, scenes, first = scenes) {
      const mine = {};
      const old = claim;
      claim = mine;
      const all = wanted(p, scenes);
      const soon = wanted(p, first);
      const load = async (t, list) => {
        const missing = [...list.values()].filter((w) => !kept.has(w.key));
        if (!missing.length) return;
        const say = setTimeout(() => { if (claim === mine) mark(t.id, { kind: 'working', text: `Preparando ${nameOf(t)} para las escenas…` }); }, 150);
        try {
          await Promise.all(missing.map(async (w) => { const b = await obtain(w.key, mine, (signal) => w.compute(signal, takes())); kept.set(w.key, b); }));
          if (claim === mine) mark(t.id, null);
        } catch (err) {
          if (claim === mine && audible(p, t)) mark(t.id, explain(t, err));
        } finally { clearTimeout(say); }
      };
      const run = (map) => Promise.all([...map].map(([t, list]) => load(t, list)));
      const urgent = run(soon);
      if (old) release(old); // after asking again for what both want
      urgent.then(() => { if (claim === mine) return run(all); });
      const keys = new Set([...all.values()].flatMap((list) => [...list.keys()]));
      for (const key of kept.keys()) if (!keys.has(key) && ![...now.values()].some((x) => x.key === key)) kept.delete(key);
      return urgent;
    },
    /** Same shape as the turns of an arrangement. Null: the track sounds by itself, without its plugins. */
    turns(p, t, step) {
      const clip = p.clips.find((c) => c.track === t.id && !c.mute && step >= c.start && step < c.start + c.length);
      const own = t.synth?.engine === 'vst';
      if (!clip) return own ? [] : null;
      const place = turnAt(p, clip, step);
      let x = now.get(t.id);
      // The choice stays for the whole turn: audio that arrives halfway waits for the next one.
      if (!x || x.clip !== clip.id || x.start !== place.start) {
        const work = workOf(p, t, clip, place);
        // Notes that changed while they play keep their previous audio until the new one is there.
        const before = x?.clip === clip.id && x.steps === place.steps ? x.buffer : null;
        x = { clip: clip.id, start: place.start, key: work?.key, buffer: work && (kept.get(work.key) ?? ready(work.key) ?? before), steps: place.steps };
        now.set(t.id, x);
      }
      if (x.buffer) return [{ start: x.start, steps: x.steps, buffer: x.buffer }];
      return own ? [] : null;
    },
    reset() { now.clear(); },
  };
}
