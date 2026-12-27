// «What I just sang»: which part of the last minute of microphone is worth keeping, and where it goes.
export const KEEP_SECONDS = 60;
const QUIET = 0.012; // about −38 dB: room noise of an open microphone
const BREATH = 0.35; // seconds kept before the first sound and after the last

/** Drop blocks older than a minute. `chunks` are { frame, chans } in order; returns the same list. */
export function trimOld(chunks, now, sampleRate, seconds = KEEP_SECONDS) {
  const oldest = now - seconds * sampleRate;
  let i = 0;
  while (i < chunks.length && chunks[i].frame + chunks[i].chans[0].length < oldest) i++;
  if (i) chunks.splice(0, i);
  return chunks;
}

/** First and last sound of the kept blocks, in frames, with a breath around them. Null if nothing sounded. */
export function soundingRange(chunks, sampleRate, quiet = QUIET) {
  let first = null;
  let last = null;
  for (const { frame, chans } of chunks) {
    for (const data of chans) for (let i = 0; i < data.length; i++) {
      if (Math.abs(data[i]) < quiet) continue;
      first = Math.min(first ?? Infinity, frame + i);
      last = Math.max(last ?? 0, frame + i);
    }
  }
  if (first === null) return null;
  const pad = Math.round(BREATH * sampleRate);
  const begin = chunks[0].frame;
  const end = chunks.at(-1).frame + chunks.at(-1).chans[0].length;
  return { first, start: Math.max(begin, first - pad), end: Math.min(end, last + pad) };
}

/**
 * Bars heard in the last minute: { time, step } on the audio clock, with step null when the music
 * stopped. Returns the bar that was sounding at `time`, or null if there was no music.
 */
export function placeInSong(bars, time) {
  const bar = bars.findLast((b) => b.time <= time + 0.05);
  return bar && bar.step !== null ? bar : null;
}
