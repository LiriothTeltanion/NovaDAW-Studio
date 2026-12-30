// Evens out the factory sounds of the VST3 instruments: plays each one with the real instrument, measures it and writes
// how many decibels it needs. Run it after adding or changing sounds:  node scripts/level-plugin.mjs [synth|drums|sampler|amp|space]
import { execFile } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { allStyles } from './plugin-drums.mjs';
import { ampSounds, spaceSounds } from './plugin-effects.mjs';
import { allRecorded } from './plugin-library.mjs';
import { allSounds } from './plugin-sounds.mjs';

const run = promisify(execFile);
const NATIVE = join(fileURLToPath(new URL('..', import.meta.url)), 'native', 'nova-vst');
/** target: LUFS of a chord of four notes, of a bass line or of two bars of drums. */
const PLUGINS = {
  synth: { folder: 'sintes', file: 'sonidos.txt', levels: 'levels.json', target: -15, write: allSounds, most: 26 },
  drums: { folder: 'bateria', file: 'estilos.txt', levels: 'levels-drums.json', target: -16, write: allStyles, most: 24 },
  sampler: { folder: 'sonoteca', file: 'sonidos.txt', levels: 'levels-library.json', target: -15, write: allRecorded, most: 24 },
  amp: { folder: 'ampli', file: 'sonidos.txt', levels: 'levels-amp.json', target: -16, write: ampSounds, most: 24 },
  space: { folder: 'espacio', file: 'sonidos.txt', levels: 'levels-space.json', target: -20, write: spaceSounds, most: 18 },
};
const wanted = process.argv.slice(2);
await Promise.all(Object.entries(PLUGINS).filter(([id]) => !wanted.length || wanted.includes(id)).map(async ([id, x]) => {
  const res = join(NATIVE, 'build', 'res', x.folder);
  const file = join(NATIVE, x.levels);
  mkdirSync(res, { recursive: true });
  let trims = {};
  try { trims = JSON.parse(readFileSync(file, 'utf8')); } catch { /* first time */ }
  const write = () => writeFileSync(join(res, x.file), x.write(trims).join('\n'));
  for (let pass = 1; pass <= 3; pass++) {
    write();
    const { stdout } = await run(join(NATIVE, 'build', `probe-${id}.exe`), [res, 'levels', '48000'], { encoding: 'utf8', maxBuffer: 1e8 });
    let worst = 0;
    for (const line of stdout.trim().split('\n')) {
      const [name, lufs, peak] = line.split('|');
      const need = Math.min(x.target - lufs, 20 * Math.log10(0.95 / Math.min(0.999, peak)) + (peak > 0.9 ? -Math.max(0, lufs - x.target) : 0));
      worst = Math.max(worst, Math.abs(need));
      trims[name] = Math.round(Math.max(-x.most, Math.min(22, (trims[name] ?? 0) + need)) * 10) / 10;
    }
    console.log(`${id}, pass ${pass}: the furthest sound was ${worst.toFixed(1)} dB away`);
  }
  writeFileSync(file, `${JSON.stringify(trims, null, 1)}\n`);
  write();
}));
