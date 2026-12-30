// How loud each piece of a new kit has to be to stand next to the kits that are already levelled: plays its hardest hits
// with the usual blend of microphones, measures them and compares them with the same kind of drum in the others.
//   node scripts/kit-gains.mjs bateria-forja bateria-cripta
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { LIBRARY_DRUM_GAIN } from '../js/library/levels.js';
import { decode, RATE } from './library-audio.mjs';

const ROOT = join(fileURLToPath(new URL('..', import.meta.url)), 'library');
const BLEND = { cerca: 1, aire: 0.75, sala: 0.35 };
const REFERENCE = ['bateria-estudio', 'bateria-oxido', 'bateria-salvaje', 'bateria-marcha'];

/** K-weighted loudness of the loudest 100 ms, in dB. */
function loudness(ch) {
  const K = Math.tan((Math.PI * 1681.97) / RATE); const Vh = 10 ** (3.99984 / 20); const Vb = Vh ** 0.4996667; const Q = 0.7071752; const a0 = 1 + K / Q + K * K;
  const k = Math.tan((Math.PI * 38.1355) / RATE); const q = 0.500327; const d = 1 + k / q + k * k;
  const stages = [[(Vh + (Vb * K) / Q + K * K) / a0, (2 * (K * K - Vh)) / a0, (Vh - (Vb * K) / Q + K * K) / a0, (2 * (K * K - 1)) / a0, (1 - K / Q + K * K) / a0], [1, -2, 1, (2 * (k * k - 1)) / d, (1 - k / q + k * k) / d]];
  const power = new Float64Array(ch[0].length);
  for (const c of ch) {
    let y = Float64Array.from(c);
    for (const [b0, b1, b2, a1, a2] of stages) { let z1 = 0; let z2 = 0; y = y.map((x) => { const o = b0 * x + z1; z1 = b1 * x - a1 * o + z2; z2 = b2 * x - a2 * o; return o; }); }
    for (let i = 0; i < y.length; i++) power[i] += y[i] ** 2;
  }
  const w = Math.round(RATE * 0.1);
  let sum = 0; let best = 0;
  for (let i = 0; i < power.length; i++) { sum += power[i]; if (i >= w) sum -= power[i - w]; best = Math.max(best, sum); }
  return 10 * Math.log10(best / w + 1e-12);
}
async function measure(kit) {
  const { zones } = JSON.parse(await readFile(join(ROOT, kit, 'index.json'), 'utf8'));
  const { pieces } = JSON.parse(await readFile(join(ROOT, kit, 'entry.json'), 'utf8'));
  const out = {};
  await Promise.all(Object.keys(pieces).map(async (piece) => {
    const top = Math.max(...zones.filter((z) => z.p === piece).map((z) => z.v0));
    const hits = zones.filter((z) => z.p === piece && z.v0 === top);
    const takes = [...new Set(hits.map((z) => z.r))].slice(0, 2);
    const levels = await Promise.all(takes.map(async (r) => {
      let mix = [new Float32Array(0), new Float32Array(0)];
      for (const z of hits.filter((h) => h.r === r)) {
        const ch = await decode(join(ROOT, kit, z.f));
        const g = 10 ** (z.g / 20) * (BLEND[z.m] ?? 1);
        mix = mix.map((m, c) => { const y = new Float32Array(Math.max(m.length, ch[c].length)); y.set(m); for (let i = 0; i < ch[c].length; i++) y[i] += ch[c][i] * g; return y; });
      }
      return loudness(mix);
    }));
    out[piece] = { kind: pieces[piece].kind, db: levels.reduce((a, b) => a + b, 0) / levels.length };
  }));
  return out;
}
const known = {};
for (const kit of REFERENCE) for (const [piece, { kind, db }] of Object.entries(await measure(kit))) (known[kind] ??= []).push(db + 20 * Math.log10(LIBRARY_DRUM_GAIN[kit]?.[piece] ?? 1));
const target = Object.fromEntries(Object.entries(known).map(([kind, list]) => [kind, list.reduce((a, b) => a + b, 0) / list.length]));
for (const kit of process.argv.slice(2)) {
  const gains = Object.fromEntries(Object.entries(await measure(kit)).map(([piece, { kind, db }]) => [piece, Number((10 ** ((target[kind] - db) / 20)).toPrecision(3))]).sort());
  console.log(`  '${kit}': ${JSON.stringify(gains).replace(/"([a-z]+)":/g, '$1: ').replace(/"([^"]+)":/g, "'$1': ").replace(/,/g, ', ')},`);
}
