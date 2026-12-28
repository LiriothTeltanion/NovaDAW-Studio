// Hearing the instrument while you sing: each instant of the voice becomes a held note that follows it.
import { playerEntry, soundOf } from '../humsong/play.js';
import { bestOctave } from '../humsong.js';
import { startVoice } from '../audio/instruments.js';
import { fetchZones } from '../library/bank.js';
import { setTrackPreset } from '../genres.js';
import { makeTrack } from '../project.js';
import { snapToScale } from '../theory.js';

/**
 * Decides which note the voice holds. Pure: it can be tested without sound.
 * A new note needs to be clear for a few frames, so a wobble or a consonant does not play anything.
 */
export function follower({ key = null, mode = null, settle = 3, away = 0.62, quiet = 5 } = {}) {
  let held = 0;
  let next = 0;
  let count = 0;
  let silent = 0;
  return {
    get held() { return held; },
    /** @returns {{ on?: number, off?: boolean, cents?: number }} what changed in this frame */
    hear(midi) {
      if (!midi) { count = 0; if (held && ++silent >= quiet) { held = 0; return { off: true }; } return {}; }
      silent = 0;
      if (held && Math.abs(midi - held) < away) { count = 0; return { cents: (midi - held) * 100 }; }
      const wanted = key === null ? Math.round(midi) : snapToScale(Math.round(midi), key, mode);
      if (wanted === held) { count = 0; return { cents: (midi - held) * 100 }; }
      count = wanted === next ? count + 1 : 1;
      next = wanted;
      if (count < settle) return {};
      held = wanted;
      count = 0;
      return { on: wanted };
    },
  };
}

/** The held instrument: feed it the pitch and loudness of every frame. */
export function liveSinger(app, player, song = {}) {
  const { ctx, monitor } = app.ensureAudio();
  const entry = playerEntry(player.lib);
  const look = soundOf(player);
  const t = makeTrack({ kind: 'lead' });
  setTrackPreset(t, look.preset);
  Object.assign(t.synth, look.synth);
  const brain = follower(player.follow === 'voz' ? {} : song);
  let voice = null;
  let octave = null;
  let loud = 0.05;
  const seat = (p) => { let x = p + 12 * octave; while (x < entry.lo) x += 12; while (x > entry.hi) x -= 12; return x; };
  // The samples must be in memory before the first note.
  if (t.synth.lib) for (let p = entry.lo; p <= entry.hi; p += 5) fetchZones(t.synth.lib, { art: t.synth.art, midi: p, vel: 0.75 });
  const quiet = () => { voice?.release(ctx.currentTime); voice = null; };
  return {
    feed(midi, level) {
      loud = Math.max(loud * 0.999, level);
      const r = brain.hear(midi);
      if (r.off) quiet();
      if (r.on) {
        octave ??= bestOctave([{ pitch: r.on, length: 4 }], entry);
        quiet();
        voice = startVoice(ctx, t.synth, seat(r.on), ctx.currentTime + 0.004, Math.max(0.35, Math.min(1, Math.sqrt(level / loud))), monitor.input);
      } else if (r.cents !== undefined && player.follow === 'voz') voice?.bend?.(r.cents, ctx.currentTime);
    },
    stop: quiet,
  };
}
