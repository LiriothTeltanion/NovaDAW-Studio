// Puts finished songs in the catalogue of the studio (`songs/`): one small project, its tracks in Opus and a taste of the mix.
// Usage: node scripts/build-songs.mjs <orders.json> [id …]. An order names either a package or the folder of the separated tracks:
// { id, name, lang, style, about, color, genre, words, pack } or { …, stems, mix, bpm, first, key, mode, lyrics, lines }.
// The covers are drawn by the app itself: see `portada` at the end of docs/LIBRERIAS.md.
import { spawn } from 'node:child_process';
import { mkdir, mkdtemp, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { propose } from '../js/cover/recipe.js';
import { songTraits } from '../js/cover/traits.js';
import { SwiftF0 } from '../js/ear/swift-f0.js';
import { beatShift, placeStems, STEM_LOOKS } from '../js/engine/place.js';
import { drumHits, lineNotes, voiceNotes } from '../js/engine/stem-notes.js';
import { bookFromText, createEmptyProject, normalizeProject } from '../js/project.js';
import { readZip } from '../js/zip.js';
import { readWav } from './read-wav.mjs';

const ROOT = fileURLToPath(new URL('../songs/', import.meta.url));
const RATES = { vocals: '112k', drums: '128k', bass: '72k', other: '144k' };
const LABELS = { intro: 'Intro', 'verse 1': 'Verso', verse: 'Verso', 'verse 2': 'Verso', 'pre-chorus': 'Precoro', chorus: 'Coro', 'final chorus': 'Coro', bridge: 'Puente', breakdown: 'Breakdown', drop: 'Drop', instrumental: 'Instrumental', hook: 'Coro', outro: 'Outro' };
const label = (h) => LABELS[h.toLowerCase()] ?? h;
const run = (args) => new Promise((resolve, reject) => { const c = spawn('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', ...args], { windowsHide: true }); let err = ''; c.stderr.on('data', (d) => { err += d; }); c.on('error', reject); c.on('close', (code) => (code ? reject(new Error(err)) : resolve())); });

/** Where each section of the lyrics starts, from the second each of its lines was heard. */
export function sectionsOf(lyrics, lines, { bpm, first, seconds }) {
  const bar = (s) => Math.max(0, Math.round(((s - first) * bpm) / 240));
  const marks = [];
  let at = 0;
  for (const part of lyrics.split(/\n(?=\[)/)) {
    const head = part.match(/^\s*\[(.+?)\]/)?.[1];
    if (!head) continue;
    const texts = part.replace(/^\s*\[.+?\]/, '').split('\n').map((x) => x.trim()).filter(Boolean);
    const heard = lines.slice(at, at + texts.length).filter((l) => Number.isFinite(l.start) && l.start > 0);
    const before = lines[at - 1]?.end;
    marks.push([label(head), texts.length ? heard[0]?.start ?? null : marks.length ? before ?? null : 0]);
    at += texts.length;
  }
  const out = [];
  for (const [name, second] of marks) {
    if (second === null) continue;
    // Singers come in a little before the bar they belong to.
    const start = out.length || name === 'Intro' ? bar(second + 0.12 * (240 / bpm)) : bar(second);
    if (out.length && start <= out.at(-1).bar) continue;
    out.push({ label: name, bar: out.length ? start : 0 });
  }
  const end = Math.ceil((seconds * bpm) / 240);
  return out.filter((s) => s.bar < end).map((s, i, all) => ({ id: `s-${i}`, label: s.label, start: s.bar * 16, length: ((all[i + 1]?.bar ?? end) - s.bar) * 16 }));
}

async function fromStems(o, dir, ear) {
  const { bpm, key, mode, first } = o;
  const shift = beatShift({ firstBeat: first, steady: 1 }, bpm);
  const p = { ...createEmptyProject(), id: o.id, name: o.name, bpm, key, mode, genre: o.genre, tracks: [], playMode: 'song' };
  Object.assign(p.master, { volume: 0.933, compRatio: 1, compThreshold: 0 });
  const parts = [];
  const waves = new Map();
  for (const name of ['vocals', 'drums', 'bass', 'other']) {
    const file = join(o.stems, `${name}.wav`);
    const { channels, sampleRate } = await readWav(file);
    const song = { bpm, key, mode, first: shift };
    const info = name === 'vocals' ? voiceNotes(ear, channels, sampleRate, song) : name === 'bass' ? lineNotes(channels, sampleRate, { ...song, low: true }) : name === 'drums' ? drumHits(channels, sampleRate, song) : {};
    waves.set(name, file);
    parts.push({ stem: name, take: { id: `${o.id}-${name}`, name: `${o.name} · ${STEM_LOOKS[name].name}`, seconds: channels[0].length / sampleRate }, info });
  }
  const seconds = parts[0].take.seconds;
  const made = placeStems(p, parts, { start: 0, shift, label: 'Pistas' });
  for (const id of made.tracks) p.tracks.find((t) => t.id === id).mixer.volume = 1;
  p.tracks = [...made.tracks, ...made.notes].map((id) => p.tracks.find((t) => t.id === id));
  p.sections = sectionsOf(o.lyrics, o.lines, { bpm, first: shift, seconds });
  const end = p.sections.at(-1).start + p.sections.at(-1).length;
  p.clips = p.clips.filter((c) => c.start < end).map((c) => ({ ...c, length: Math.min(c.length, end - c.start) }));
  p.lyricBook = bookFromText(o.lyrics.replace(/^\[(.+)\]$/gm, (_, h) => `[${label(h)}]`), o.lang).filter((s) => s.text);
  return { p, waves, seconds, mix: o.mix };
}

async function fromPack(o, dir) {
  const files = readZip((await readFile(o.pack)).buffer);
  const p = JSON.parse(new TextDecoder().decode(files.get('proyecto.json')));
  const waves = new Map();
  const old = p.id;
  for (const [name, data] of files) {
    const stem = name.match(/-(vocals|drums|bass|other)\.wav$/)?.[1];
    if (!stem) continue;
    const file = join(dir, `${stem}.wav`);
    await writeFile(file, data);
    waves.set(stem, file);
  }
  for (const s of p.lyricBook ?? []) for (const [a, b] of o.fix ?? []) s.text = s.text.replaceAll(a, b);
  const text = JSON.stringify({ ...p, genre: o.genre ?? p.genre }).replaceAll(`"${old}-`, `"${o.id}-`);
  const q = { ...JSON.parse(text), id: o.id, name: o.name };
  return { p: q, waves, seconds: q.pool.find((x) => x.id === `${o.id}-vocals`).seconds, mix: null };
}

const orders = process.argv[2] ? JSON.parse(await readFile(process.argv[2], 'utf8')) : [];
const only = process.argv.slice(3);
const listFile = join(ROOT, 'index.json');
if (orders.length) {
  await mkdir(ROOT, { recursive: true });
  const model = await readFile(new URL('../models/swift-f0/model.onnx', import.meta.url));
  const ear = new SwiftF0(new Uint8Array(model).buffer);
  const list = JSON.parse(await readFile(listFile, 'utf8').catch(() => '[]'));
  for (const o of orders) {
    if (only.length && !only.includes(o.id)) continue;
    const dir = await mkdtemp(join(tmpdir(), 'nova-song-'));
    try {
      const { p, waves, seconds, mix } = o.pack ? await fromPack(o, dir) : await fromStems(o, dir, ear);
      const out = join(ROOT, o.id);
      await mkdir(out, { recursive: true });
      await Promise.all([...waves].map(([name, file]) => run(['-i', file, '-map_metadata', '-1', '-fflags', '+bitexact', '-c:a', 'libopus', '-b:a', RATES[name], '-ar', '48000', join(out, `${name}.ogg`)])));
      const chorus = p.sections.find((s) => s.label === 'Coro') ?? p.sections[1];
      const from = Math.max(0, (chorus.start * 60) / p.bpm / 4 - (o.before ?? 8));
      const sources = mix ? ['-ss', String(from), '-t', '48', '-i', mix] : [...waves.values()].flatMap((f) => ['-ss', String(from), '-t', '48', '-i', f]);
      await run([...sources, '-filter_complex', `${mix ? '[0:a]anull' : `amix=inputs=${waves.size}:normalize=0`},alimiter=limit=0.89:level=0,afade=t=in:d=0.4,afade=t=out:st=45:d=3`, '-map_metadata', '-1', '-c:a', 'libopus', '-b:a', '112k', '-ar', '48000', join(out, 'muestra.ogg')]);
      p.cover = propose(songTraits(p), { count: 6, seed: o.seed ?? 1, title: p.name, artist: o.artist ?? 'Lirioth Teltanion' })[o.cover ?? 0];
      const clean = normalizeProject(JSON.parse(JSON.stringify({ ...p, reference: null })));
      await writeFile(join(out, 'proyecto.json'), JSON.stringify(clean));
      const stems = [];
      for (const name of waves.keys()) stems.push({ file: name, name: STEM_LOOKS[name].name, take: `${o.id}-${name}`, bytes: (await stat(join(out, `${name}.ogg`))).size });
      const row = { id: o.id, name: o.name, lang: o.lang, style: o.style, about: o.about, color: o.color, bpm: clean.bpm, seconds: Math.round(seconds), words: o.words, stems };
      const at = list.findIndex((x) => x.id === o.id);
      if (at < 0) list.push(row); else list[at] = row;
      console.log(o.id, Math.round(stems.reduce((s, x) => s + x.bytes, 0) / 1e5) / 10, 'MB', clean.tracks.map((t) => t.name).join(', '), '|', clean.sections.map((s) => `${s.label}@${s.start / 16 + 1}`).join(' '));
    } finally { await rm(dir, { recursive: true, force: true }); }
  }
  const order = orders.map((o) => o.id);
  list.sort((a, b) => (order.indexOf(a.id) + 1 || 99) - (order.indexOf(b.id) + 1 || 99));
  await writeFile(listFile, `${JSON.stringify(list, null, 1)}\n`);
}
