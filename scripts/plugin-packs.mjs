// Packs the recorded kits and instruments for the VST3 plugins: one file per kit or instrument with a small text index
// and its recordings in Vorbis. Work already done is kept, so running it again only makes what changed.
import { spawn } from 'node:child_process';
import { mkdir, readFile, stat, writeFile } from 'node:fs/promises';
import { availableParallelism } from 'node:os';
import { join } from 'node:path';
import { LIBRARY_DRUM_GAIN } from '../js/library/levels.js';
import { KINDS } from '../js/tracks.js';

const MICS = ['cerca', 'aire', 'sala'];
const flat = (text) => String(text ?? '').replace(/[|\n]/g, ' ');
const num = (x) => String(Math.round(x * 1e5) / 1e5);

function vorbis(file, quality) {
  return new Promise((done, fail) => {
    const p = spawn('ffmpeg', ['-v', 'error', '-i', file, '-map_metadata', '-1', '-c:a', 'libvorbis', '-q:a', String(quality), '-f', 'ogg', '-']);
    const out = [];
    let trouble = '';
    p.stdout.on('data', (x) => out.push(x));
    p.stderr.on('data', (x) => { trouble += x; });
    p.on('close', (code) => (code ? fail(new Error(`${file}: ${trouble}`)) : done(Buffer.concat(out))));
  });
}
let free = Math.max(2, Math.floor(availableParallelism() * 0.6));
const queue = [];
async function limited(job) {
  if (free) free--; else await new Promise((go) => queue.push(go));
  try { return await job(); } finally { const next = queue.shift(); if (next) next(); else free++; }
}

/** @param {{ id, name, desc, credit, set?: object, groups: [string, string][], zones: object[], folders: string[], quality: number }} pack */
export async function writePack(pack, file) {
  const stamp = JSON.stringify([3, pack.quality, pack.name, pack.set, pack.groups, pack.zones]);
  if ((await readFile(`${file}.stamp`, 'utf8').catch(() => '')) === stamp) return (await stat(file)).size;
  const blobs = await Promise.all(pack.zones.map((z) => limited(() => vorbis(z.path, pack.quality))));
  let at = 0;
  const lines = [`pack|${pack.id}|${flat(pack.name)}|${flat(pack.desc)}|${flat(pack.credit)}`, ...Object.entries(pack.set ?? {}).map(([k, v]) => `set|${k}|${v}`), ...pack.groups.map(([id, name]) => `group|${id}|${flat(name)}`)];
  pack.zones.forEach((z, i) => {
    lines.push(['z', z.group, z.mic ?? 0, z.lo, z.hi, z.k, num(z.v0), num(z.v1), z.r ?? 0, num(10 ** (z.g / 20)), num(z.t ?? 0), z.ls ?? -1, z.le ?? -1, at, blobs[i].length].join('|'));
    at += blobs[i].length;
  });
  const text = Buffer.from(lines.join('\n'));
  const head = Buffer.alloc(12);
  head.write('NOVAPAK1');
  head.writeUInt32LE(text.length, 8);
  await writeFile(file, Buffer.concat([head, text, ...blobs]));
  await writeFile(`${file}.stamp`, stamp);
  return at + text.length + 12;
}

async function open(folders, id) {
  for (const folder of folders) {
    const index = await readFile(join(folder, id, 'index.json'), 'utf8').catch(() => null);
    if (!index) continue;
    return { zones: JSON.parse(index).zones, entry: JSON.parse(await readFile(join(folder, id, 'entry.json'), 'utf8')), folder: join(folder, id) };
  }
  throw new Error(`${id} is not in ${folders.join(' or ')}`);
}

/** The faders of a new song belong to the kit here: the plugin has one channel for several pieces. */
const balance = (kind) => (KINDS[kind]?.volume ?? 0.5) / KINDS.kick.volume;

/** A recorded kit, or several of them together (the hand percussion). */
export async function kitPack(folders, ids, name, quality = 6) {
  const all = await Promise.all(ids.map((id) => open(folders, id)));
  const set = {};
  for (const [i, id] of ids.entries()) for (const piece of Object.keys(all[i].entry.pieces)) set[`gain.${piece}`] = num((LIBRARY_DRUM_GAIN[id]?.[piece] ?? 1) * balance(all[i].entry.pieces[piece].kind));
  return {
    id: ids[0], name: name ?? all[0].entry.name, desc: all[0].entry.desc, credit: [...new Set(all.map((x) => x.entry.credit))].join(' · '), set, quality,
    groups: all.flatMap(({ entry }) => Object.entries(entry.pieces).map(([id, p]) => [id, p.name])),
    zones: all.flatMap(({ zones, folder }) => zones.map(({ f, p, m, ...z }) => ({ ...z, group: p, mic: Math.max(0, MICS.indexOf(m)), path: join(folder, f) }))),
  };
}

/** A drum machine recorded by scripts/render-machines.mjs. */
export async function machinePack(folder, quality = 6) {
  const { id, name, desc, zones } = JSON.parse(await readFile(join(folder, 'machine.json'), 'utf8'));
  const kinds = Object.fromEntries(zones.map((z) => [z.p, z.kind]));
  return {
    id, name, desc, credit: 'Nova DAW', quality, set: Object.fromEntries(Object.entries(kinds).map(([p, kind]) => [`gain.${p}`, num(balance(kind))])), groups: Object.keys(kinds).map((p) => [p, p]),
    zones: zones.map(({ f, p, kind, ...z }) => ({ ...z, group: p, mic: 0, path: join(folder, f) })),
  };
}

/** A recorded instrument with at most four strengths and two takes of each note, which is what fits in a download. */
export async function instrumentPack(folders, id, quality = 5) {
  const { zones, entry, folder } = await open(folders, id);
  const strengths = new Map();
  for (const z of zones) { const key = `${z.a}|${z.k}`; if (!strengths.has(key)) strengths.set(key, new Set()); strengths.get(key).add(z.v0); }
  const kept = zones.filter((z) => {
    if ((z.r ?? 0) > 1) return false;
    const list = [...strengths.get(`${z.a}|${z.k}`)].sort((a, b) => a - b);
    return list.length <= 4 || [0, 1, 2, 3].some((q) => list[Math.round((q * (list.length - 1)) / 3)] === z.v0);
  });
  // Without the strengths that were left out, the ones that stay reach up to the next.
  for (const z of kept) {
    const list = [...new Set(kept.filter((x) => x.a === z.a && x.k === z.k).map((x) => x.v0))].sort((a, b) => a - b);
    z.v1 = list[list.indexOf(z.v0) + 1] ?? 1;
    if (z.v0 === list[0]) z.first = true;
  }
  const arts = entry.arts?.length ? entry.arts : [{ id: 'normal', name: 'Normal' }];
  return {
    id, name: entry.name, desc: entry.desc, credit: entry.credit, quality,
    set: Object.fromEntries(arts.filter((a) => a.short).map((a) => [`brief.${a.id}`, 1])),
    groups: arts.map((a) => [a.id, a.name]),
    zones: kept.map(({ f, a, first, ...z }) => ({ ...z, v0: first ? 0 : z.v0, group: a ?? 'normal', path: join(folder, f) })),
  };
}
export const ensure = (folder) => mkdir(folder, { recursive: true });
