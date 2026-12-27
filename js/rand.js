// Seeded randomness for everything that ends up in audio (noise, plucks, humanized hits).
// The offline renderer resets the seed first, so the same project always exports the same file.

let state = 1;

export function seedAudio(seed = 1) {
  state = seed >>> 0;
}

/** mulberry32: uniform in [0, 1). */
export function rand() {
  state = (state + 0x6d2b79f5) >>> 0;
  let t = state;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

/** Independent generator that does not disturb the shared stream. */
export function rngFrom(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
