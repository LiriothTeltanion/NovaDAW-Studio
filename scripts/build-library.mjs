// Turns recorded open libraries (SFZ + WAV or FLAC) into the compact instruments the app loads.
// Usage: node scripts/build-library.mjs <recipes.json> <folder with the libraries> [only,these,ids] [--studio]
// --studio writes library-hq/ instead: every key, more strengths and takes, 24-bit FLAC. It stays on this computer (not in Git).
// Each instrument becomes library/<id>/ with its notes and an index.json; js/library/catalog.js lists them all.
import { mkdir, readdir, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { availableParallelism } from 'node:os';
import { readSfz, joinPath } from '../js/library/sfz.js';
import { constants, setPriority } from 'node:os';
setPriority(constants.priority.PRIORITY_BELOW_NORMAL); // leaves the computer free for listening to music
import { decode, encode, loudest, makeLoop, peakOf, pitchError, trim } from './library-audio.mjs';

const ROOT = resolve(fileURLToPath(new URL('..', import.meta.url)));
const STUDIO = process.argv.includes('--studio');
const OUT = STUDIO ? 'library-hq' : 'library';
const [recipeFile, sources, only] = process.argv.slice(2).filter((x) => x !== '--studio');
const { instruments, families } = JSON.parse(await readFile(recipeFile, 'utf8'));
const wanted = only ? new Set(only.split(',')) : null;
const TARGET = -20; // dB: every note is brought to this level, and the player adds the dynamics
const r3 = (x) => Math.round(x * 1000) / 1000;

const lanes = Math.max(2, Math.min(STUDIO ? 16 : 10, availableParallelism() - 6));
let running = 0;
const queue = [];
const limited = (job) => new Promise((ok, no) => {
  const go = () => { running++; job().then(ok, no).finally(() => { running--; queue.shift()?.(); }); };
  if (running < lanes) go();
  else queue.push(go);
});

/** Zones of one articulation after thinning: fewer keys, layers and takes than the full library. */
function thin(zones, { every = 1, layers = 9, takes = 2, lo = 0, hi = 127, art, keys }) {
  let list = zones.filter((z) => (!art || z.art === art) && z.hi >= lo && z.lo <= hi);
  if (keys) list = list.filter((z) => keys.some((k) => k >= z.lo && k <= z.hi));
  const roots = [...new Set(list.map((z) => z.root))].sort((a, b) => a - b);
  let last = -99;
  const kept = new Set(roots.filter((r, i) => (r - last >= every || (i === roots.length - 1 && r - last > every / 2)) && ((last = r), true)));
  if (!keys) list = list.filter((z) => kept.has(z.root));
  const out = [];
  for (const root of new Set(list.map((z) => (keys ? `${z.root}:${z.lo}` : z.root)))) {
    const here = list.filter((z) => (keys ? `${z.root}:${z.lo}` : z.root) === root);
    const bands = [...new Set(here.map((z) => z.vlo))].sort((a, b) => a - b);
    const pick = bands.length <= layers ? bands : Array.from({ length: layers }, (_, i) => bands[layers === 1 ? bands.length - 1 : Math.round((i * (bands.length - 1)) / (layers - 1))]);
    pick.forEach((vlo, i) => {
      const seen = new Set();
      const same = here.filter((z) => z.vlo === vlo && !seen.has(z.file) && seen.add(z.file));
      same.slice(0, takes).forEach((z, take) => out.push({ ...z, take, vlo: i ? pick[i] : 0, vhi: i === pick.length - 1 ? 1 : pick[i + 1] }));
    });
  }
  if (!keys) {
    // Each key plays its nearest recorded note.
    const list2 = [...kept].filter((r) => out.some((z) => z.root === r)).sort((a, b) => a - b);
    const low = Math.min(...zones.map((z) => z.lo));
    const high = Math.max(...zones.map((z) => z.hi));
    for (const z of out) {
      const i = list2.indexOf(z.root);
      z.lo = i ? Math.floor((list2[i - 1] + z.root) / 2) + 1 : Math.max(lo, Math.min(low, z.root));
      z.hi = i < list2.length - 1 ? Math.floor((z.root + list2[i + 1]) / 2) : Math.min(hi, Math.max(high, z.root));
    }
  }
  return out;
}

async function build(recipe) {
  const folder = join(ROOT, OUT, recipe.id);
  await rm(folder, { recursive: true, force: true }); // only ever holds files made by this script
  await mkdir(folder, { recursive: true });
  const zones = [];
  const up = recipe.shift ?? 0; // some makers name the octaves differently from how they sound
  const notes = { off: [], loops: 0, noloop: 0, missing: 0 };
  let bytes = 0;
  let n = 0;
  for (const part of recipe.parts) {
    const o = { ...recipe.opts, ...part };
    const base = join(sources, o.from ?? recipe.from);
    const map = o.map ? resolve(sources, o.map) : join(base, o.sfz);
    const at = o.map ? dirname(map).replaceAll('\\', '/') : base;
    const file = o.map ? map.slice(dirname(map).length + 1) : o.sfz;
    const { zones: all } = await readSfz(file, (p) => readFile(join(at, p), 'utf8'), { cc: o.cc, defines: o.defines });
    if (STUDIO) Object.assign(o, { every: 1, layers: 12, takes: Math.max(4, o.takes ?? 1), max: Math.min(14, (o.max ?? 8) * 1.5) });
    const picked = thin(all, { ...o, art: o.pick });
    if (!picked.length) throw new Error(`${recipe.id}: ${o.sfz ?? o.map} gives no notes`);
    await Promise.all(picked.map((z) => limited(async () => {
      const path = join(base, joinPath(o.base ?? "", o.path ? z.file.replace(/^Programs\//, `${o.path}/`) : z.file));
      let ch;
      try { ch = await decode(path); } catch { notes.missing++; return; }
      ch = trim(ch, { max: o.max ?? 8, floor: o.floor ?? 58, fade: o.fade ?? 0.12 });
      if (!ch) return;
      let loop = null;
      if (o.loop) {
        loop = makeLoop(ch, { cross: o.cross });
        if (loop) { ch = loop.ch; notes.loops++; } else notes.noloop++;
      }
      const level = loudest(ch);
      // Bells, drums and pianos are not harmonic enough for this measure: their makers' tuning stays.
      const cents = ['teclas', 'laminas', 'percusion'].includes(recipe.family) ? null : pitchError(ch, z.root);
      if (cents !== null && Math.abs(cents) > 8) notes.off.push(`${z.file.split('/').pop()} ${Math.round(cents)}`);
      // Files leave with their peak at −3 dB; the index carries the gain that evens out the instrument.
      const peak = peakOf(ch);
      const boost = 0.7 / peak;
      for (const c of ch) for (let i = 0; i < c.length; i++) c[i] *= boost;
      const name = `${String(n++).padStart(3, '0')}.${STUDIO ? 'flac' : 'ogg'}`;
      await encode(ch, join(folder, name), o.kbps ?? (o.mono ? 80 : 128), o.mono);
      bytes += (await stat(join(folder, name))).size;
      const down = 20 * Math.log10(boost);
      zones.push({
        f: name, a: o.art ?? 'normal', lo: z.lo + up, hi: z.hi + up, k: z.root + up, v0: r3(z.vlo), v1: r3(z.vhi), r: z.take, g: Math.round((TARGET - level - down) * 10) / 10,
        ...(cents !== null && Math.abs(cents) > 3 && Math.abs(cents) < 36 ? { t: -Math.round(cents) } : {}),
        ...(loop ? { ls: r3(loop.ls), le: r3(loop.le) } : {}),
      });
    })));
  }
  const key = (z) => `${z.a}|${String(z.k).padStart(3, '0')}|${z.v0}|${z.r}`;
  zones.sort((a, b) => (key(a) < key(b) ? -1 : 1));
  const arts = [...new Map(recipe.parts.filter((p) => p.name).map((p) => [p.art, { id: p.art, name: p.name, ...(p.short ? { short: true } : {}) }])).values()];
  await writeFile(join(folder, 'index.json'), JSON.stringify({ id: recipe.id, credit: recipe.credit, zones }));
  const { id, name, family, kind, desc, credit, set = {} } = recipe;
  const entry = { id, name, family, kind, desc, credit, set, arts, lo: recipe.range?.[0] ?? Math.min(...zones.map((z) => z.lo)), hi: recipe.range?.[1] ?? Math.max(...zones.map((z) => z.hi)), notes: zones.length, mb: Math.round(bytes / 1048576 * 10) / 10 };
  await writeFile(join(folder, 'entry.json'), JSON.stringify(entry));
  console.log(`${id}: ${zones.length} notas, ${entry.mb} MB, bucles ${notes.loops}/${notes.loops + notes.noloop}${notes.missing ? `, FALTAN ${notes.missing}` : ''}${notes.off.length ? `, afinadas ${notes.off.length} (${notes.off.slice(0, 3).join(', ')})` : ''}`);
}

// ---------- drum kits ----------

/** `layers` strengths with `takes` recordings each, spread over whatever the library has. */
function spread(hits, layers, takes) {
  const bands = [...new Set(hits.map((h) => h.vlo))].sort((a, b) => a - b);
  const out = [];
  if (bands.length >= layers * 2 && hits.length < bands.length * takes) {
    // Many strengths with one recording each: neighbours work as takes of the same layer.
    const all = Array.from({ length: layers * takes }, (_, i) => hits.find((h) => h.vlo === bands[Math.round((i * (bands.length - 1)) / (layers * takes - 1))]));
    all.forEach((h, i) => out.push({ ...h, layer: Math.floor(i / takes), take: i % takes }));
  } else {
    const n = Math.min(layers, bands.length);
    for (let i = 0; i < n; i++) {
      const band = bands[n === 1 ? 0 : Math.round((i * (bands.length - 1)) / (n - 1))];
      hits.filter((h) => h.vlo === band).slice(0, takes).forEach((h, take) => out.push({ ...h, layer: i, take }));
    }
  }
  return out;
}

/** Loudest 60 ms, in dB: the level the ear gives to a hit. */
function punch(ch) {
  const w = Math.round(0.06 * 48000);
  let sum = 0;
  let best = 0;
  for (let i = 0; i < ch[0].length; i++) {
    sum += ch[0][i] ** 2 + ch[1][i] ** 2;
    if (i >= w) sum -= ch[0][i - w] ** 2 + ch[1][i - w] ** 2;
    best = Math.max(best, sum);
  }
  return 10 * Math.log10(best / w / 2 + 1e-12);
}

async function numbered(folder, prefix) {
  const out = [];
  for (const piece of await readdir(folder)) {
    for (const name of await readdir(join(folder, piece))) {
      const hit = /^(\d+)-.+\.flac$/.exec(name);
      if (hit) out.push({ file: `${prefix}/${piece}/${name}`, vlo: Number(hit[1]), lo: 0, hi: 127 });
    }
  }
  return out;
}

async function buildKit(recipe) {
  const folder = join(ROOT, OUT, recipe.id);
  await rm(folder, { recursive: true, force: true });
  await mkdir(folder, { recursive: true });
  const base = join(sources, recipe.from);
  const read = (p) => readFile(join(base, p), 'utf8');
  const maps = new Map();
  // `files` lists the recordings themselves, for libraries without an instrument file: [path, lowest strength].
  // `folder` has one file per hit and microphone, called «12-Snare-OHL.flac»: the number says how strong the hit is.
  for (const x of recipe.sources) {
    if (x.folder) maps.set(x.id, await numbered(join(base, x.folder), x.folder));
    else maps.set(x.id, x.files ? x.files.map(([file, vlo]) => ({ file, vlo, lo: 0, hi: 127 })) : (await readSfz(x.sfz, read, { cc: x.cc })).zones);
  }
  const parts = [];
  for (const [piece, o] of Object.entries(recipe.pieces)) {
    for (const [mic, feeds] of Object.entries({ ...recipe.mics, ...o.mics })) {
      const groups = new Map();
      feeds.forEach(([source, match, gain = 0, side = 0, turned = false], feed) => { // turned: this microphone pushes when the others pull
        const re = new RegExp(match);
        const list = maps.get(source).filter((z) => o.key >= z.lo && o.key <= z.hi && re.test(z.file) && (!o.only || new RegExp(o.only).test(z.file)));
        const seen = new Map();
        for (const z of list) {
          const take = seen.get(z.vlo) ?? 0;
          seen.set(z.vlo, take + 1);
          const id = `${z.vlo}|${take}`;
          if (!groups.has(id)) groups.set(id, { vlo: z.vlo, take, feeds: [] });
          groups.get(id).feeds[feed] = { file: z.file, gain, side, turned };
        }
      });
      const hits = [...groups.values()].sort((a, b) => a.vlo - b.vlo || a.take - b.take);
      if (!hits.length) continue;
      const chosen = STUDIO ? spread(hits, Math.max(8, recipe.layers), Math.max(5, recipe.takes)) : spread(hits, o.layers ?? recipe.layers, o.takes ?? recipe.takes);
      const top = Math.max(...chosen.map((h) => h.layer)) + 1;
      for (const h of chosen) parts.push({ piece, mic, ...h, top, front: o.front ?? false, max: (o.max ?? 2) * (mic === 'sala' ? 1.3 : 1) });
    }
  }
  let n = 0;
  let bytes = 0;
  const zones = [];
  await Promise.all(parts.map((h) => limited(async () => {
    let sum = null;
    for (const feed of h.feeds.filter(Boolean)) {
      const ch = await decode(join(base, feed.file));
      const g = 10 ** (feed.gain / 20) * (feed.turned ? -1 : 1);
      const length = Math.max(sum?.[0].length ?? 0, ch[0].length);
      const next = [new Float32Array(length), new Float32Array(length)];
      for (let c = 0; c < 2; c++) {
        if (sum) next[c].set(sum[c]);
        const w = g * (feed.side ? (feed.side < 0) === (c === 0) ? 1 : 0.15 : 1);
        for (let i = 0; i < ch[c].length; i++) next[c][i] += ch[c][i] * w;
      }
      sum = next;
    }
    const ch = trim(sum, { max: h.max, floor: 62, fade: Math.min(0.5, h.max * 0.4), front: h.front }); // several microphones must keep their distance in time
    if (!ch) return;
    const level = punch(ch);
    const boost = 0.7 / peakOf(ch);
    for (const c of ch) for (let i = 0; i < c.length; i++) c[i] *= boost;
    const name = `${String(n++).padStart(3, '0')}.${STUDIO ? 'flac' : 'ogg'}`;
    const mono = h.mic === 'cerca';
    await encode(ch, join(folder, name), mono ? 112 : 144, mono);
    bytes += (await stat(join(folder, name))).size;
    zones.push({ f: name, p: h.piece, m: h.mic, lo: 0, hi: 127, k: 60, v0: r3(h.layer / h.top), v1: r3((h.layer + 1) / h.top), r: h.take, level, down: 20 * Math.log10(boost) });
  })));
  // One microphone sets the level of each hit and the others follow it; overheads and room keep one setting for the whole kit.
  const average = (list) => list.reduce((s, z) => s + z.level, 0) / Math.max(1, list.length);
  const ref = (z) => zones.find((x) => x.p === z.p && x.v0 === z.v0 && x.r === z.r && x.m === 'cerca') ?? zones.find((x) => x.p === z.p && x.v0 === z.v0 && x.r === z.r && x.m === 'aire') ?? z;
  const shift = {};
  for (const [mic, under] of [['aire', 5], ['sala', 8]]) {
    const close = zones.filter((z) => z.p === 'snare' && z.m === 'cerca');
    const other = zones.filter((z) => z.p === 'snare' && z.m === mic);
    shift[mic] = close.length && other.length ? average(close) - average(other) - under : 0;
  }
  for (const z of zones) {
    const lead = ref(z);
    const own = lead.m === 'cerca' ? shift[z.m] ?? 0 : (shift[z.m] ?? 0) - (shift[lead.m] ?? 0);
    z.gain = -14 - lead.level + own - z.down;
  }
  for (const z of zones) { z.g = Math.round(z.gain * 10) / 10; delete z.gain; delete z.level; delete z.down; delete z.top; }
  zones.sort((a, b) => (`${a.p}${a.m}${a.v0}${a.r}` < `${b.p}${b.m}${b.v0}${b.r}` ? -1 : 1));
  await writeFile(join(folder, 'index.json'), JSON.stringify({ id: recipe.id, credit: recipe.credit, zones }));
  const { id, name, family, desc, credit } = recipe;
  const entry = { id, name, family, kind: 'drum', desc, credit, pieces: Object.fromEntries(Object.entries(recipe.pieces).map(([k, o]) => [k, { name: o.name, kind: o.kind ?? k }])), mics: [...new Set(zones.map((z) => z.m))], notes: zones.length, mb: Math.round(bytes / 104857.6) / 10 };
  await writeFile(join(folder, 'entry.json'), JSON.stringify(entry));
  console.log(`${id}: ${zones.length} golpes, ${entry.mb} MB, micros ${entry.mics.join('+')}`);
}

const failed = [];
for (const recipe of instruments) {
  if (wanted && !wanted.has(recipe.id)) continue;
  try { await (recipe.pieces ? buildKit : build)(recipe); } catch (err) { failed.push(recipe.id); console.log(`${recipe.id}: ERROR ${err.message}`); }
}
const entries = [];
for (const { id } of instruments) {
  const text = await readFile(join(ROOT, OUT, id, 'entry.json'), 'utf8').catch(() => null);
  if (text) entries.push(JSON.parse(text));
}
if (STUDIO) await writeFile(join(ROOT, OUT, 'list.json'), JSON.stringify(entries.map((e) => e.id)));
else await writeFile(join(ROOT, 'js/library/catalog.js'), `// Generated by scripts/build-library.mjs. Recorded instruments that travel with the app.\nexport const FAMILIES = ${JSON.stringify(families)};\nexport const CATALOG = [\n${entries.map((e) => `  ${JSON.stringify(e)},`).join('\n')}\n];\n`);
console.log(`Catálogo: ${entries.length} instrumentos, ${Math.round(entries.reduce((s, e) => s + e.mb, 0))} MB${failed.length ? `. Fallaron: ${failed.join(', ')}` : ''}`);
