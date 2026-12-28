// Mouth drums with and without teaching. Usage: node tests/lab/mouth-report.mjs
import { rngFrom } from '../../js/rand.js';
import { heardHits } from '../../js/humsong/beatbox.js';
import { teach } from '../../js/humsong/mouth.js';
import { beatbox } from './hums.js';

export function lesson(kinds, options, each = 5) {
  let mouth = {};
  kinds.forEach((kind, k) => {
    const take = beatbox(Array.from({ length: each }, (_, i) => [0.3 + i * 0.7, kind, 0.6 + 0.1 * i]), { ...options, seed: 100 + k });
    mouth = teach(mouth, kind, heardHits([take.samples], take.rate).map((h) => h.colour));
  });
  return mouth;
}
export function exam(kinds, options, mouth, { seed = 1, count = 48 } = {}) {
  const random = rngFrom(seed);
  const list = Array.from({ length: count }, (_, i) => [0.3 + i * 0.32, kinds[Math.floor(random() * kinds.length)], 0.45 + 0.55 * random()]);
  const take = beatbox(list, { ...options, seed });
  const hits = heardHits([take.samples], take.rate, mouth);
  let right = 0;
  for (const [t, kind] of list) { const h = hits.find((x) => Math.abs(x.start - t) < 0.06); if (h?.kind === kind) right++; }
  return { right: right / count, extra: hits.length - count };
}
if (process.argv[1]?.endsWith('mouth-report.mjs')) {
  const four = ['kick', 'snare', 'hat', 'openhat'];
  const eight = [...four, 'tom', 'clap', 'rim', 'crash'];
  for (const [name, kinds, options] of [['4 sonidos, cerca', four, { rough: 0.5 }], ['4 sonidos, móvil', four, { rough: 0.8, phone: true }], ['8 sonidos, cerca', eight, { rough: 0.5 }], ['8 sonidos, móvil', eight, { rough: 0.8, phone: true }]]) {
    const mouth = lesson(kinds, options);
    const score = (m) => { const r = [1, 2, 3].map((seed) => exam(kinds, options, m, { seed })); return `${((r.reduce((s, x) => s + x.right, 0) / 3) * 100).toFixed(1)} %`.padStart(8); };
    console.log(name.padEnd(20), 'sin enseñar', score(null), ' enseñado', score(mouth));
  }
}
