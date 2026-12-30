// Everything the VST3 instruments read from their «Resources» folder: sounds, kits, styles, grooves and pictures.
//   node scripts/build-plugin-data.mjs <folder with the studio library> [another folder…]
import { readFile, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { CATALOG } from '../js/library/bank.js';
import { ensure, instrumentPack, kitPack, machinePack, writePack } from './plugin-packs.mjs';
import { allGrooves, allStyles, KITS, MACHINES } from './plugin-drums.mjs';
import { ampSounds, spaceSounds } from './plugin-effects.mjs';
import { allRecorded } from './plugin-library.mjs';
import { allSounds } from './plugin-sounds.mjs';

export const NATIVE = join(fileURLToPath(new URL('..', import.meta.url)), 'native', 'nova-vst');
export const RES = join(NATIVE, 'build', 'res');
const folders = [...process.argv.slice(2).map((x) => resolve(x)), join(NATIVE, '..', '..', 'library')];
const json = (file) => readFile(join(NATIVE, file), 'utf8').then(JSON.parse, () => ({}));
const mb = (n) => `${(n / 1e6).toFixed(1)} MB`;

const synth = join(RES, 'sintes');
const drums = join(RES, 'bateria');
const library = join(RES, 'sonoteca');
const [amp, space] = ['ampli', 'espacio'].map((x) => join(RES, x));
await Promise.all([synth, drums, library, amp, space].map(ensure));
await writeFile(join(amp, 'sonidos.txt'), ampSounds(await json('levels-amp.json')).join('\n'));
await writeFile(join(space, 'sonidos.txt'), spaceSounds(await json('levels-space.json')).join('\n'));
const levels = await json('levels.json');
await writeFile(join(synth, 'sonidos.txt'), allSounds(levels).join('\n'));

const kits = [...KITS.map(([id, name]) => ({ file: `${id}.nova`, name, make: () => kitPack(folders, [id], name) })), ...MACHINES.map(([id, name]) => ({ file: `${id}.nova`, name, make: () => machinePack(join(NATIVE, 'build', 'machines', id)) }))];
await writeFile(join(drums, 'baterias.txt'), kits.map((k) => `${k.file}|${k.name}`).join('\n'));
await writeFile(join(drums, 'ritmos.txt'), allGrooves().join('\n'));
await writeFile(join(drums, 'estilos.txt'), allStyles(await json('levels-drums.json')).join('\n'));
const drumSizes = await Promise.all([...kits.map(async (k) => writePack(await k.make(), join(drums, k.file))), writePack(await kitPack(folders, ['palmadas', 'percusion-latina'], 'Manos', 5), join(drums, 'manos.nova'))]);
console.log(`Batería: ${kits.length} baterías, ${mb(drumSizes.reduce((a, b) => a + b, 0))}`);

const own = CATALOG.filter((x) => x.kind !== 'drum');
await writeFile(join(library, 'instrumentos.txt'), own.map((x) => `${x.id}.nova|${x.name}`).join('\n'));
await writeFile(join(library, 'sonidos.txt'), allRecorded(await json('levels-library.json')).join('\n'));
const sizes = await Promise.all(own.map(async (x) => [x.id, await writePack(await instrumentPack(folders, x.id), join(library, `${x.id}.nova`))]));
console.log(`Sonoteca: ${own.length} instrumentos, ${mb(sizes.reduce((a, [, b]) => a + b, 0))}; los mayores ${sizes.sort((a, b) => b[1] - a[1]).slice(0, 5).map(([id, n]) => `${id} ${mb(n)}`).join(', ')}`);
