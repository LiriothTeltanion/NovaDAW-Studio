// Waveform of an audio region: its trim, pitch, direction, tempo and chosen takes.
import { piecesOf } from '../takes.js';
import { timeMap, workOf } from '../tune.js';
import { ratioOf } from '../warp.js';

const PER = 512;
const peakCache = new WeakMap();
function peaksOf(buffer) {
  let peaks = peakCache.get(buffer);
  if (!peaks) {
    const data = buffer.getChannelData(0);
    peaks = new Float32Array(Math.ceil(data.length / PER));
    for (let i = 0; i < data.length; i++) peaks[(i / PER) | 0] = Math.max(peaks[(i / PER) | 0], Math.abs(data[i]));
    peakCache.set(buffer, peaks);
  }
  return peaks;
}

/** SVG path in a box of length×24. Takes missing from this browser stay flat. */
export function wavePath(p, c, buffers) {
  const speed = 2 ** ((c.pitch + c.fine / 100) / 12) / ratioOf(p, c);
  const pieces = piecesOf(c).map((x) => {
    const buffer = buffers.get(x.take);
    const rate = (buffer?.sampleRate ?? 48000) / PER;
    const marks = workOf(c, x.take)?.marks;
    return { bend: buffer && marks?.length ? timeMap(marks, buffer.duration) : null, rate, to: x.to, peaks: buffer ? peaksOf(buffer) : [], perStep: (15 / p.bpm) * speed * rate, from: (c.trimMs / 1000) * rate };
  });
  const n = Math.min(900, Math.max(24, Math.round(c.length * 3)));
  const top = [];
  let k = 0;
  for (let i = 0; i < n; i++) {
    const at = (i / n) * c.length;
    while (k < pieces.length - 1 && at >= pieces[k].to) k++;
    const { peaks, perStep, from, bend, rate } = pieces[k];
    const read = bend ? (v) => bend.back(v / rate) * rate : (v) => v;
    const a = read(from + at * perStep);
    const b = Math.max(a + 1, read(from + ((i + 1) / n) * c.length * perStep));
    let m = 0;
    for (let j = a | 0; j < b; j++) m = Math.max(m, peaks[c.reverse ? peaks.length - 1 - j : j] ?? 0);
    top.push(Math.min(11, m * c.gain * 12));
  }
  const x = (i) => ((i / n) * c.length).toFixed(2);
  return `M0 12${top.map((v, i) => `L${x(i)} ${(12 - v).toFixed(1)}`).join('')}L${c.length} 12${top.map((_, i) => `L${x(n - 1 - i)} ${(12 + top[n - 1 - i]).toFixed(1)}`).join('')}z`;
}
