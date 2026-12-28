// How well hums are understood, measured on synthetic singers. Usage: node tests/lab/hum-report.mjs [songs per case]
import { hear } from '../../js/humsong.js';
import { MODE_IDS } from '../../js/theory.js';
import { scoreHum } from './hum-score.js';
import { sing, writeMelody } from './hums.js';

const count = Number(process.argv[2]) || 12;
const only = process.argv[3];
const CASES = [
  ['limpio, hombre, ta', { singer: 'hombre', syllable: 'ta' }], ['limpio, mujer, ta', { singer: 'mujer', syllable: 'ta' }],
  ['limpio, tarareo, da', { singer: 'mmm', syllable: 'da' }], ['limpio, mujer, la', { singer: 'mujer', syllable: 'la' }],
  ['limpio, hombre, ligado', { singer: 'hombre', syllable: 'legato' }], ['limpio, silbido', { singer: 'silbido', syllable: 'da' }],
  ['rudo, hombre, ta', { singer: 'hombre', syllable: 'ta', rough: 1 }], ['rudo, mujer, da', { singer: 'mujer', syllable: 'da', rough: 1 }],
  ['rudo, tarareo, la', { singer: 'mmm', syllable: 'la', rough: 1 }], ['rudo, hombre, ligado', { singer: 'hombre', syllable: 'legato', rough: 1 }],
  ['rudo, silbido', { singer: 'silbido', syllable: 'da', rough: 1 }], ['muy rudo, hombre, da', { singer: 'hombre', syllable: 'da', rough: 1.6 }], ['saltos de octava', { singer: 'mujer', syllable: 'da', rough: 0.4, leaps: 0.45 }],
];
const pct = (x) => `${(x * 100).toFixed(1)} %`.padStart(8);
const groups = { limpio: [], rudo: [] };
for (const [name, options] of CASES) {
  if (only && !name.includes(only)) continue;
  const rows = [];
  for (let i = 0; i < count; i++) {
    const seed = i * 101 + name.length * 7 + 1;
    const key = (i * 5 + 2) % 12;
    const mode = ['ionian', 'aeolian', 'ionian', 'aeolian', 'dorian', 'mixolydian'][i % 6];
    const bpm = 72 + ((i * 37) % 76);
    const center = { hombre: 52, mujer: 66, mmm: 57, silbido: 87 }[options.singer];
    const melody = writeMelody({ key, mode, bars: 8, center, seed, leaps: options.leaps });
    const take = sing(melody, { bpm, seed, ...options });
    const got = hear([take.samples], take.rate, process.env.COUNT ? { bpm } : {}); // COUNT=1: sung over a count, so the tempo is known
    rows.push(scoreHum(take, melody, got, { bpm, key, mode }));
  }
  const avg = (k) => rows.reduce((s, r) => s + r[k], 0) / rows.length;
  console.log(name.padEnd(24), 'notas', pct(avg('notes')), 'pasos', pct(avg('steps')), 'ataque', `${(avg('onset') * 1000).toFixed(0)} ms`.padStart(6), 'sobran', pct(avg('extra')), 'tono', pct(avg('key')), 'tempo', pct(avg('tempo')), '(x2)', pct(avg('tempoLoose')), 'compás', pct(avg('bar')), 'vib', avg('vib').toFixed(0));
  (name.startsWith('limpio') ? groups.limpio : groups.rudo).push(...rows);
}
for (const [name, rows] of Object.entries(groups)) if (rows.length) console.log('TOTAL', name, 'notas', pct(rows.reduce((s, r) => s + r.notes, 0) / rows.length), 'tono', pct(rows.reduce((s, r) => s + r.key, 0) / rows.length), 'tempo', pct(rows.reduce((s, r) => s + r.tempo, 0) / rows.length));
if (!MODE_IDS.length) process.exit(1);
