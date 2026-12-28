// The FLAC writer against a small reader written from the same public format: every sample has to come back.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { flacFromWav, wavSamples } from '../js/audio/flac.js';
import { encodeWav } from '../js/audio/wav.js';

function readFlac(bytes) {
  let at = 0;
  let bit = 0;
  const get = (n) => { let v = 0; for (let i = 0; i < n; i++) { v = v * 2 + ((bytes[at] >> (7 - bit)) & 1); if (++bit === 8) { bit = 0; at++; } } return v; };
  const signed = (n) => { const v = get(n); return v >= 2 ** (n - 1) ? v - 2 ** n : v; };
  assert.equal(String.fromCharCode(...bytes.slice(0, 4)), 'fLaC');
  at = 4;
  let info = null;
  let text = '';
  for (let last = false; !last;) {
    last = get(1) === 1;
    const kind = get(7);
    const size = get(24);
    if (kind === 0) { get(80); info = { rate: get(20), channels: get(3) + 1, bits: get(5) + 1, frames: get(36) }; get(128); } else { text = new TextDecoder().decode(bytes.slice(at, at + size)); at += size; }
  }
  const out = Array.from({ length: info.channels }, () => []);
  while (at < bytes.length) {
    assert.equal(get(16), 0xfff8);
    assert.equal(get(4), 7);
    get(4);
    const layout = get(4);
    get(4);
    const first = get(8);
    for (let more = first >= 0xf0 ? 3 : first >= 0xe0 ? 2 : first >= 0xc0 ? 1 : 0; more > 0; more--) get(8);
    const n = get(16) + 1;
    get(8);
    const lanes = [];
    for (let c = 0; c < info.channels; c++) {
      const width = info.bits + ((layout === 8 && c === 1) || (layout === 9 && c === 0) || (layout === 10 && c === 1) ? 1 : 0);
      const type = get(8) >> 1;
      const x = [];
      if (type === 0) { const v = signed(width); for (let i = 0; i < n; i++) x.push(v); } else if (type === 1) for (let i = 0; i < n; i++) x.push(signed(width));
      else {
        const lpc = type >= 32;
        const order = lpc ? type - 31 : type - 8;
        for (let i = 0; i < order; i++) x.push(signed(width));
        const precision = lpc ? get(4) + 1 : 0;
        const shift = lpc ? get(5) : 0;
        const q = lpc ? Array.from({ length: order }, () => signed(precision)) : [[], [1], [2, -1], [3, -3, 1], [4, -6, 4, -1]][order];
        assert.equal(get(2), 1);
        const parts = 2 ** get(4);
        for (let p = 0; p < parts; p++) {
          const k = get(5);
          for (let i = p ? 0 : order; i < n / parts; i++) {
            let high = 0;
            while (!get(1)) high++;
            const v = high * 2 ** k + get(k);
            const guess = Math.floor(q.reduce((s, c2, j) => s + c2 * x[x.length - 1 - j], 0) / 2 ** shift);
            x.push(guess + (v % 2 ? -(v + 1) / 2 : v / 2));
          }
        }
      }
      lanes.push(x);
    }
    if (bit) get(8 - bit);
    get(16);
    const [a, b] = lanes;
    for (let i = 0; i < n; i++) {
      if (layout < 8) lanes.forEach((x, c) => out[c].push(x[i]));
      else if (layout === 8) { out[0].push(a[i]); out[1].push(a[i] - b[i]); } else if (layout === 9) { out[0].push(a[i] + b[i]); out[1].push(b[i]); } else { const sum = 2 * a[i] + (Math.abs(b[i]) % 2); out[0].push((sum + b[i]) / 2); out[1].push((sum - b[i]) / 2); }
    }
  }
  return { ...info, text, out };
}

let seed = 5;
const noise = () => { seed = (seed * 16807) % 2147483647; return seed / 1073741824 - 1; };
const make = (n, fn) => Float32Array.from({ length: n }, (_, i) => fn(i / 48000));
const cases = {
  music: [make(10000, (t) => 0.4 * Math.sin(2 * Math.PI * 220 * t) + 0.1 * Math.sin(2 * Math.PI * 1330 * t)), make(10000, (t) => 0.38 * Math.sin(2 * Math.PI * 220 * t) + 0.02 * noise())],
  noise: [make(5000, () => noise() * 0.97), make(5000, () => noise() * 0.97)],
  silence: [make(4096, () => 0), make(4096, () => 0)],
  mono: [make(4099, (t) => Math.sign(Math.sin(2 * Math.PI * 90 * t)) * 0.9)],
  short: [make(3, () => noise() * 0.5), make(3, () => noise() * 0.5)],
};

for (const bitDepth of [16, 24]) {
  test(`every sample comes back at ${bitDepth} bits`, async () => {
    for (const [name, channels] of Object.entries(cases)) {
      const wav = encodeWav(channels, 48000, { bitDepth, dither: false });
      const flac = await flacFromWav(wav, { tags: [['TITLE', 'Canción de prueba'], ['ARTIST', '']], rest: async () => {} });
      const back = readFlac(flac);
      assert.deepEqual([back.rate, back.channels, back.bits, back.frames], [48000, channels.length, bitDepth, channels[0].length], name);
      wavSamples(wav).channels.forEach((x, c) => assert.deepEqual(back.out[c], [...x], `${name}, channel ${c}`));
      assert.ok(back.text.includes('TITLE=Canción de prueba') && !back.text.includes('ARTIST'));
      if (name === 'music') assert.ok(flac.length < wav.byteLength * 0.8, `${flac.length} of ${wav.byteLength}`);
    }
  });
}
