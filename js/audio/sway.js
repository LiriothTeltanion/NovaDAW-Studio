// The slow waves inside a chorus, an ensemble or a tape echo. They run on their own, so without help the
// live sound meets them at a different point every time; tied to the song they repeat, live and exported.
// Browsers also put a silent track to sleep, at a moment that depends on when they tidy their memory, and its waves
// would stop with it: a second path to the output, at zero volume, keeps them moving.

const TURN = 2 * Math.PI;
/** A sine that starts at a part of its cycle, 0 to 1. */
const sineFrom = (ctx, turn) => ctx.createPeriodicWave(new Float32Array([0, Math.sin(TURN * turn)]), new Float32Array([0, Math.cos(TURN * turn)]), { disableNormalization: true });

/**
 * A slow sine that plays into `to` and can be moved to another moment of the song.
 * @param {{ rate?: number, wave?: PeriodicWave, turn?: number }} o `turn`: where its cycle is at the start of the song, with the `wave` that says so
 */
export function sway(ctx, to, { rate = 440, wave = null, turn = 0 } = {}) {
  let osc = null;
  const awake = ctx.createGain();
  awake.gain.value = 0;
  awake.connect(ctx.destination);
  const start = (at, shape) => {
    osc = ctx.createOscillator();
    if (shape) osc.setPeriodicWave(shape);
    osc.frequency.value = rate;
    osc.connect(to);
    osc.connect(awake);
    osc.start(at);
  };
  start(0, wave);
  return {
    /** `set` is the graph's own way of writing a value. */
    pace(x, set) { rate = x; set(osc.frequency, x); },
    /** From `at` on, sound as `seconds` into the song. */
    place(at, seconds) {
      osc.stop(at);
      const place = turn + rate * seconds;
      start(at, sineFrom(ctx, place - Math.floor(place)));
    },
    stop() { osc.stop(); awake.disconnect(); },
  };
}
