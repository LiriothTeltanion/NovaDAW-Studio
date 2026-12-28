// From the neutral song of an imported project to a song of this studio: tracks, patterns A–Z,
// clips, audio, sections and curves. Every note is accounted for: it comes in or it is counted.
import { createEmptyProject, isValidTarget, MAX_BARS, MAX_SONG_STEPS, MAX_STEPS, MAX_TRACKS, norm, PATTERN_IDS, STEPS_PER_BAR, TICKS } from '../project.js';
import { newTrack, setTrackPreset } from '../genres.js';
import { placeClip, placeTake } from '../arrange.js';
import { thin, tidy } from '../curves.js';
import { drumOf, layHits, marksOf } from '../midi-import.js';
import { normalizeExpression } from '../notedetail.js';
import { setDetail } from '../stepdetail.js';
import { KINDS } from '../tracks.js';
import { normalizeWarp } from '../warp.js';
import { clamp, uid } from '../util.js';
import { instrumentFor } from './instruments.js';
import { baseName } from './neutral.js';

const LOW = 12;
const HIGH = 108;
const MOST_CLIPS = 3900; // a little less than a song can hold, so that there is room to go on
const tick = (v) => Math.round(v * TICKS) / TICKS;
const round3 = (v) => Math.round(v * 1000) / 1000;

/** Rows for the dialog: one per channel, with the instrument that would play it. */
export function songRows(song) {
  const used = new Map(song.channels.map((c) => [c.id, []]));
  for (const p of song.patterns) for (const n of p.notes) used.get(n.channel)?.push(n);
  const audio = new Set(song.clips.map((c) => c.audio));
  // Cubase tracks are there because somebody made them. Of FL channels, only the ones that play:
  // new projects bring several that nobody touched. A project without music is a template: all of them.
  const template = !song.clips.length && !song.patterns.some((p) => p.notes.length);
  const wanted = (c) => used.get(c.id).length || (song.byTrack ? !audio.has(c.id) : template && c.source !== 'layer');
  return song.channels.filter(wanted).map((channel) => {
    const notes = used.get(channel.id);
    const guess = instrumentFor(channel, notes);
    return { id: channel.id, channel, name: channel.name.slice(0, 40), notes: notes.length, on: true, ...guess, type: guess.kind === 'kit' ? 'kit' : KINDS[guess.kind].type };
  });
}

/** Channels that play a recording: samplers, and audio clips triggered with notes. */
const playsFile = (c) => Boolean(c.file) && (c.source === 'sampler' || c.source === 'audio');
const fileKey = (name) => baseName(name).normalize('NFC').toLowerCase();
const stem = (key) => key.replace(/\.[a-z0-9]{1,5}$/, '');

/** Audio files the project plays: { file, path, uses, sampler }. A browser cannot fetch them by itself. */
export function songFiles(song) {
  const files = new Map();
  const channels = new Map(song.channels.map((c) => [c.id, c]));
  const need = (path, name, sampler) => {
    const file = baseName(path) || name;
    if (!file) return;
    const key = fileKey(file);
    if (!files.has(key)) files.set(key, { key, file, path: path || file, uses: 0, sampler });
    const f = files.get(key);
    f.uses += 1;
    f.sampler &&= sampler;
  };
  for (const c of song.clips) if (c.audio !== undefined) need(c.file ?? channels.get(c.audio).file, channels.get(c.audio).name, false);
  const playing = new Set(song.patterns.flatMap((p) => p.notes.map((n) => n.channel)));
  for (const c of song.channels) if (playsFile(c) && playing.has(c.id)) need(c.file, c.name, true);
  return [...files.values()].sort((a, b) => a.sampler - b.sampler || b.uses - a.uses);
}

/** Pair picked files with the ones the project needs: same name, or the same without the extension. */
export function matchFiles(needs, picked) {
  const exact = new Map(picked.map((f) => [fileKey(f.name), f]));
  const loose = new Map(picked.map((f) => [stem(fileKey(f.name)), f]));
  const pairs = new Map();
  for (const n of needs) {
    const f = exact.get(n.key) ?? loose.get(stem(n.key));
    if (f) pairs.set(n.key, f);
  }
  return pairs;
}

/** A slide has no sound of its own: it bends the notes that are ringing towards its height. */
export function resolveSlides(notes) {
  const slides = notes.filter((n) => n.slide).sort((a, b) => a.step - b.step);
  if (!slides.length) return { notes, slid: 0, stray: 0 };
  const out = notes.filter((n) => !n.slide).map((n) => ({ ...n }));
  let slid = 0;
  let stray = 0;
  for (const s of slides) {
    const ringing = out.filter((n) => n.voice === s.voice && n.step <= s.step + 0.01 && n.step + n.length > s.step + 0.05);
    if (!ringing.length) { stray += 1; continue; }
    slid += 1;
    for (const n of ringing) {
      const end = n.step + n.length;
      const arrive = Math.min(end, s.step + Math.max(0.25, s.length));
      // The bend of a note lasts until its end, so what follows the slide is a new note.
      if (end - arrive > 0.5) out.push({ ...n, step: arrive, length: end - arrive, pitch: s.pitch, fall: 0, tail: true });
      n.length = arrive - n.step;
      n.fall = clamp((s.pitch - n.pitch) * 100, -1200, 1200, 0);
    }
  }
  return { notes: out, slid, stray };
}

/** Steps a pattern lasts before it repeats. */
function lengthOf(pattern, bar) {
  const end = Math.max(...pattern.notes.map((n) => n.step + Math.min(n.length, 0.25)), ...pattern.notes.map((n) => n.step + n.length - 0.25));
  const natural = Math.max(1, Math.ceil(end / bar - 0.01)) * bar;
  if (!(pattern.length > 0)) return natural;
  return pattern.notes.some((n) => n.step >= pattern.length) ? Math.max(natural, pattern.length) : pattern.length;
}

/** Tracks before they exist: which channels each one plays, and which of their notes. */
function makeParts(rows, song, cap, report) {
  const parts = [];
  const mode = new Map(); // channel → the height it is normally played at
  for (const row of rows) {
    if (row.type === 'audio') continue;
    if (row.kind !== 'kit') { parts.push({ row, kind: row.kind, name: row.name, sources: [{ id: row.id, piece: null }], amount: row.notes }); continue; }
    const pieces = new Map();
    for (const p of song.patterns) for (const n of p.notes) if (n.channel === row.id) { const [kind] = drumOf(n.pitch); pieces.set(kind, (pieces.get(kind) ?? 0) + 1); }
    if (!pieces.size) pieces.set('kick', 0);
    const order = Object.keys(KINDS);
    for (const [kind, amount] of [...pieces].sort((a, b) => order.indexOf(a[0]) - order.indexOf(b[0]))) parts.push({ row, kind, name: `${KINDS[kind].name} · ${row.name}`.slice(0, 40), sources: [{ id: row.id, piece: kind }], amount });
  }
  // More channels than tracks: the ones that play least share a track with another of their kind.
  while (parts.length > cap) {
    const least = parts.reduce((a, b) => (b.amount < a.amount ? b : a));
    const type = KINDS[least.kind].type;
    const rest = parts.filter((x) => x !== least);
    const host = rest.filter((x) => x.kind === least.kind).sort((a, b) => a.amount - b.amount)[0] ?? rest.filter((x) => KINDS[x.kind].type === type).sort((a, b) => a.amount - b.amount)[0];
    parts.splice(parts.indexOf(least), 1);
    if (!host) { report.leftOut.push(least.name); report.count.off += least.amount; continue; }
    host.sources.push(...least.sources);
    host.amount += least.amount;
    host.shared = true;
    report.joined.push([least.name, host.name]);
  }
  for (const p of song.patterns) for (const n of p.notes) { if (!mode.has(n.channel)) mode.set(n.channel, new Map()); const m = mode.get(n.channel); m.set(n.pitch, (m.get(n.pitch) ?? 0) + 1); }
  const usual = new Map([...mode].map(([id, m]) => [id, [...m].reduce((a, b) => (b[1] > a[1] ? b : a))[0]]));
  return { parts, usual };
}

/** Hits that sound together: the same one twice is a single hit, two different ones need two tracks. */
function oneAtATime(hits) {
  const single = [];
  const chords = [];
  let doubled = 0;
  for (const h of [...hits].sort((a, b) => a.step - b.step || b.velocity - a.velocity)) {
    const near = single.at(-1);
    if (!near || h.step - near.step > 0.02) single.push(h);
    else if (near.sound === h.sound) doubled += 1;
    else chords.push(h);
  }
  return { single, chords, doubled };
}

/** What a part plays in a whole pattern: cells on the grid, or notes. */
function musicOf(part, bySource, usual, channels, report) {
  const drum = KINDS[part.kind].type === 'drum';
  const all = [];
  for (const { id, piece } of part.sources) {
    const c = channels.get(id);
    const base = playsFile(c) ? c.root : usual.get(id);
    for (const n of bySource.get(id) ?? []) {
      if (piece && drumOf(n.pitch)[0] !== piece) continue;
      if (n.velocity <= 0) { report.count.silent += 1; continue; }
      if (!drum) { all.push(n); continue; }
      const tune = c.slices ? 0 : (piece ? drumOf(n.pitch)[1] ?? 0 : n.pitch - base) + Math.round(n.cents / 100);
      if (Math.abs(tune) > 12) report.folded += 1;
      if (!n.slide) all.push({ step: n.step, velocity: Math.max(0.05, n.velocity), tune: clamp(tune, -12, 12, 0), pan: round3(n.pan) || 0, sound: `${id}|${n.pitch}` });
      else report.count.slides += 1;
    }
  }
  if (!all.length) return null;
  if (drum) {
    const layers = [];
    let hits = all;
    // One hit at a time on each track: what does not fit goes to another one with the same sound.
    for (let k = 0; k < 4 && hits.length; k++) {
      const { single, chords, doubled } = oneAtATime(hits);
      const { cells, extra } = layHits(single);
      report.count.merged += doubled + single.length - [...cells.values()].reduce((sum, x) => sum + x.roll, 0) - extra.length;
      layers.push({ cells: [...cells].sort((a, b) => a[0] - b[0]) });
      hits = [...chords, ...extra];
    }
    report.count.crowded += hits.length;
    return layers;
  }
  const { notes, slid, stray } = resolveSlides(all);
  report.count.slides += slid + stray;
  report.slid += slid;
  report.stray += stray;
  return [{ notes: notes.map((n) => {
    let { pitch } = n;
    while (pitch < LOW) pitch += 12;
    while (pitch > HIGH) pitch -= 12;
    if (pitch !== n.pitch) report.folded += 1;
    if (Math.abs(n.cents) >= 5 && !n.tail) report.fine += 1;
    const x = normalizeExpression({ pan: n.pan, tone: n.tone, fall: n.fall });
    return { step: tick(n.step), length: Math.max(0.25, tick(n.length)), pitch, velocity: round3(clamp(n.velocity, 0.05, 1, 0.8)), ...(x && { x }), ...(n.tail && { tail: true }) };
  }).sort((a, b) => a.step - b.step || a.pitch - b.pitch) }];
}

/** The stretch of a pattern that fits in one of ours. */
function cut(music, from, to, last, report) {
  if (music.cells) {
    const cells = music.cells.filter(([s]) => s >= from && s < to).map(([s, c]) => [s - from, { ...c }]);
    // A hit just before the end is written as an early first step of a bar that is not there.
    for (const [s, c] of last ? music.cells.filter(([x]) => x >= to) : []) {
      const before = cells.find(([x]) => x === s - from - 1);
      if (!before) cells.push([s - from - 1, { ...c, shift: Math.round(clamp(c.shift + 1, 0, 0.5, 0) * 100) / 100 }]);
      else if (before[1].roll === 1 && c.roll === 1) before[1].roll = 2;
      else report.count.crowded += c.roll;
    }
    return cells.length ? { cells, amount: cells.reduce((sum, [, c]) => sum + c.roll, 0) } : null;
  }
  const notes = [];
  let amount = 0;
  for (const n of music.notes) {
    const { tail, ...note } = n;
    if (n.step >= from && n.step < to) { notes.push({ ...note, step: tick(n.step - from), length: Math.min(n.length, MAX_STEPS - (n.step - from)) }); if (!tail) amount += 1; }
    else if (n.step < from && n.step + n.length - from >= 1) { notes.push({ ...note, step: 0, length: Math.min(tick(n.step + n.length - from), MAX_STEPS) }); report.split += 1; }
  }
  return notes.length ? { notes: notes.sort((a, b) => a.step - b.step || a.pitch - b.pitch), amount } : null;
}

function pour(pattern, id, content, bars) {
  const times = pattern.bars % bars ? 1 : pattern.bars / bars;
  const span = bars * STEPS_PER_BAR;
  if (content.notes) {
    const list = [];
    for (let k = 0; k < times; k++) list.push(...content.notes.map((n) => ({ ...n, step: n.step + k * span, length: Math.min(n.length, MAX_STEPS - n.step - k * span) })));
    pattern.notes[id] = list;
    return;
  }
  const steps = (pattern.drums[id] = new Array(MAX_STEPS).fill(0));
  for (let k = 0; k < times; k++) for (const [s, c] of content.cells) {
    const step = s + k * span;
    steps[step] = c.velocity;
    if (c.roll > 1) (pattern.rolls[id] ??= {})[step] = c.roll;
    for (const param of ['shift', 'tune', 'pan']) if (c[param]) setDetail(pattern, id, step, param, c[param]);
  }
}

/** Share the letters A to Z among the blocks of music. */
function dealLetters(blocks, letters, report) {
  const open = (block) => {
    if (letters.length >= PATTERN_IDS.length) return null;
    const letter = { id: PATTERN_IDS[letters.length], names: [], bars: block.bars, music: new Map() };
    letters.push(letter);
    return letter;
  };
  const roomy = blocks.length <= PATTERN_IDS.length;
  const fits = (letter, items) => items.every(([lane, c]) => !letter.music.has(lane) || letter.music.get(lane).key === c.key);
  const put = (letter, block, items) => {
    for (const [lane, c] of items) { if (!letter.music.has(lane)) letter.music.set(lane, { ...c, bars: block.bars }); block.at.set(lane, letter); }
    letter.bars = Math.max(letter.bars, block.bars);
    if (!letter.names.includes(block.name)) letter.names.push(block.name);
  };
  // The best place is one with the same length, then one it divides evenly, then any.
  const search = (block, items) => {
    const free = letters.filter((l) => fits(l, items));
    return free.find((l) => l.bars === block.bars) ?? free.find((l) => l.bars > block.bars && l.bars % block.bars === 0) ?? free[0] ?? null;
  };
  for (const block of blocks) {
    const items = [...block.music].map(([lane, c]) => [lane, c]);
    if (roomy) { put(open(block), block, items); continue; }
    const whole = letters.length < PATTERN_IDS.length ? letters.find((l) => l.bars === block.bars && fits(l, items)) ?? open(block) : search(block, items);
    if (whole) { put(whole, block, items); continue; }
    for (const item of items) {
      const own = search(block, [item]);
      if (own) put(own, block, [item]);
      else block.homeless.push(item);
    }
  }
  report.shared = !roomy;
}

/** Song made of a neutral one. `takes` holds the audio already picked: file key → { id, name, seconds }. */
export function buildSong(song, { rows = songRows(song), bpm = null, takes = new Map(), name = '' } = {}) {
  const report = {
    app: song.app, version: song.version, masked: song.masked, damaged: song.damaged, missing: [...song.missing], effects: song.effects,
    count: { file: 0, in: 0, off: 0, merged: 0, crowded: 0, slides: 0, silent: 0, unused: 0, homeless: 0 },
    tracks: [], silent: [], loud: [], joined: [], leftOut: [], patterns: 0, clips: 0, sections: 0, bars: 0, slid: 0, stray: 0, folded: 0, fine: 0, split: 0, shared: false, unusedPatterns: [], laid: false, woken: 0, muted: 0, nudged: 0, tail: 0, crushed: 0, crushedAt: [],
    fileBpm: song.bpm, bpm: 0, tempos: [], swing: song.swing, meter: song.meter, meters: [], curves: [], unmoved: [], files: [], audioTracks: 0, audioIn: 0, audioOut: 0,
  };
  const p = Object.assign(createEmptyProject(), { name: (name || song.name || 'Proyecto importado').slice(0, 80), tracks: [], patterns: {}, clips: [], sections: [], playMode: 'song' });
  const fileBpm = bpm ?? song.bpm ?? 130;
  p.bpm = Math.round(clamp(fileBpm, 40, 220, 120));
  p.swing = round3(clamp(song.swing * 0.5, 0, 0.5, 0));
  report.bpm = p.bpm;
  const speeds = song.tempos.filter((t, i, list) => i === 0 || Math.abs(t.bpm - list[i - 1].bpm) > 0.5);
  if (new Set(speeds.map((t) => Math.round(t.bpm))).size > 1) report.tempos = speeds;
  const bar = Math.max(4, (song.meter.num * 16) / song.meter.den);
  report.meters = [...new Set([song.meter, ...song.meters].map((m) => `${m.num}/${m.den}`))].filter((m) => m !== '4/4');

  const channels = new Map(song.channels.map((c) => [c.id, c]));
  const on = rows.filter((r) => r.on);
  const active = new Set(on.map((r) => r.id));
  for (const x of song.patterns) report.count.file += x.notes.length;
  const listed = new Set([...rows.map((r) => r.id), ...song.clips.map((c) => c.audio)]);
  report.silent = song.channels.filter((c) => !listed.has(c.id) && c.source !== 'layer' && (c.plugin || c.file)).map((c) => `${c.name}${c.plugin && c.plugin !== c.name ? ` (${c.plugin})` : ''}`);
  for (const r of rows) if (!r.on) { report.count.off += r.notes; report.leftOut.push(r.name); }

  // ---------- which clips play ----------
  let clips = song.clips;
  const sounding = clips.filter((c) => !c.mute).length;
  if (clips.length > 3 && sounding < clips.length * 0.1) { report.woken = clips.length - sounding; clips = clips.map((c) => ({ ...c, mute: false })); }
  if (!clips.some((c) => c.pattern !== undefined) && song.patterns.length) {
    let at = Math.ceil(Math.max(0, ...clips.map((c) => c.start + (c.length ?? 0))) / STEPS_PER_BAR) * STEPS_PER_BAR;
    if (clips.length) at = 0;
    report.laid = true;
    clips = [...clips, ...song.patterns.map((x) => { const length = lengthOf(x, bar); const c = { pattern: x.id, start: at, length, offset: 0, mute: false, lane: 0 }; at += Math.ceil(length / STEPS_PER_BAR) * STEPS_PER_BAR; return c; })];
  }

  // ---------- tracks ----------
  const audioClips = clips.filter((c) => c.audio !== undefined);
  const known = new Map(songFiles(song).map((f) => [f.key, takes.has(f.key)]));
  const fileOf = (c) => fileKey(c.file ?? (baseName(channels.get(c.audio).file) || channels.get(c.audio).name));
  const lanesNeeded = Math.min(12, new Set(audioClips.filter((c) => known.get(fileOf(c))).map((c) => c.lane)).size + on.filter((r) => r.type === 'audio').length);
  const { parts, usual } = makeParts(on, song, MAX_TRACKS - lanesNeeded, report);
  const lanes = []; // a lane is a track to be: a part, or the second voice of one
  const laneOf = (part, layer) => {
    let lane = lanes.find((l) => l.part === part && l.layer === layer);
    if (!lane) {
      if (layer && lanes.length >= MAX_TRACKS - lanesNeeded) return null;
      lane = { id: uid('t'), part, layer, spans: [] };
      lanes.push(lane);
    }
    return lane;
  };
  for (const part of parts) laneOf(part, 0);

  // ---------- music, in blocks of up to eight bars ----------
  const patterns = new Map();
  const played = new Set(clips.filter((c) => c.pattern !== undefined).map((c) => c.pattern));
  const same = new Map(); // equal blocks are written once
  const blocks = [];
  const readPattern = (source) => {
    const bySource = new Map();
    for (const n of source.notes) if (active.has(n.channel)) { if (!bySource.has(n.channel)) bySource.set(n.channel, []); bySource.get(n.channel).push(n); }
    const length = lengthOf(source, bar);
    const own = [];
    for (const part of parts) {
      (musicOf(part, bySource, usual, channels, report) ?? []).forEach((music, layer) => {
        const lane = laneOf(part, layer);
        if (lane) own.push([lane, music]);
        else report.count.crowded += music.cells.reduce((sum, [, c]) => sum + c.roll, 0);
      });
    }
    const pieces = [];
    for (let from = 0; from < length - 0.01; from += MAX_STEPS) {
      const to = Math.min(length, from + MAX_STEPS);
      const music = new Map();
      for (const [lane, m] of own) { const c = cut(m, from, to, to === length, report); if (c) music.set(lane, { ...c, key: JSON.stringify(c.cells ?? c.notes) }); }
      const steps = to - from;
      const amount = [...music.values()].reduce((sum, c) => sum + c.amount, 0);
      const key = `${steps}|${[...music].map(([lane, c]) => `${lane.id}:${c.key}`).join('|')}`;
      let block = music.size ? same.get(key) : null;
      if (block) report.count.in += amount;
      else if (music.size) {
        block = { name: source.name + (length > MAX_STEPS ? ` ${pieces.length + 1}` : ''), steps, bars: Math.max(1, Math.ceil(steps / STEPS_PER_BAR - 0.001)), music, at: new Map(), homeless: [], amount };
        same.set(key, block);
        blocks.push(block);
      }
      pieces.push({ from, to, block });
    }
    patterns.set(source.id, { length, pieces });
  };
  const idle = song.patterns.filter((x) => !played.has(x.id));
  for (const x of song.patterns) if (played.has(x.id)) readPattern(x);
  for (const x of idle) {
    // Patterns that nobody placed come along while there are letters for them.
    if (blocks.length + Math.ceil(lengthOf(x, bar) / MAX_STEPS) <= PATTERN_IDS.length) readPattern(x);
    else { report.count.unused += x.notes.filter((n) => active.has(n.channel)).length; report.unusedPatterns.push(x.name); }
  }

  const letters = [];
  dealLetters(blocks, letters, report);
  // No letter free for this music: a second track with the same sound can use them again.
  for (const block of blocks) {
    for (const [lane, c] of block.homeless) {
      let placed = false;
      for (let layer = lane.layer + 2; layer < 12 && !placed; layer += 2) {
        const twin = laneOf(lane.part, layer);
        if (!twin) break;
        const letter = letters.filter((l) => !twin.used?.has(l)).sort((a, b) => (b.bars === block.bars) - (a.bars === block.bars) || (b.bars % block.bars === 0) - (a.bars % block.bars === 0))[0];
        if (!letter) continue;
        (twin.used ??= new Set()).add(letter);
        letter.music.set(twin, { ...c, bars: block.bars });
        letter.bars = Math.max(letter.bars, block.bars);
        block.at.set(lane, letter);
        (block.twins ??= new Map()).set(lane, twin);
        placed = true;
      }
      if (!placed) { report.count.homeless += c.amount; block.amount -= c.amount; block.music.delete(lane); }
    }
    report.count.in += block.amount;
  }

  // ---------- arrangement ----------
  const laid = [];
  const book = (lane, start, length) => {
    // Two clips cannot share a track at the same time: the second one goes to a twin.
    for (let layer = lane.layer; layer < lane.layer + 24; layer += 2) {
      const own = layer === lane.layer ? lane : laneOf(lane.part, layer);
      if (!own) return null;
      if (own.spans.some(([a, b]) => a < start + length && start < b)) continue;
      own.spans.push([start, start + length]);
      return own;
    }
    return null;
  };
  const extentOf = (c) => (c.cells ? [c.cells[0][0], c.cells.at(-1)[0] + 1] : [Math.floor(c.notes[0].step), Math.ceil(Math.max(...c.notes.map((n) => n.step + n.length)) - 0.02)]);
  const lay = (block, lane, start, length, offset, mute) => {
    const music = block.music.get(lane);
    const letter = block.at.get(lane);
    const home = block.twins?.get(lane) ?? lane;
    let spot = book(home, start, length);
    if (!spot || spot !== home) {
      // Perhaps only its silence is in the way: keep just the stretch with music.
      const [a, b] = extentOf(music);
      const from = Math.max(offset, a);
      const to = Math.min(offset + length, b);
      if (offset + length <= block.steps + 0.01 && to > from && (from > offset || to < offset + length)) {
        if (spot) spot.spans.pop();
        spot = book(home, start + from - offset, to - from);
        [start, length, offset] = [start + from - offset, to - from, from];
      }
    }
    const crush = () => { report.crushed += 1; report.crushedAt.push({ name: lane.part.name, bar: Math.floor(start / STEPS_PER_BAR) + 1 }); };
    if (!spot) return crush();
    if (spot !== home) {
      // The twin needs the music written under its own name.
      const there = letter.music.get(spot);
      if (there && there.key !== music.key) return crush();
      letter.music.set(spot, { ...music, bars: block.bars });
    }
    laid.push({ track: spot, pattern: letter.id, start, length, offset, mute });
  };
  for (const clip of clips.filter((c) => c.pattern !== undefined).sort((a, b) => a.start - b.start)) {
    const source = patterns.get(clip.pattern);
    if (!source || !(clip.length > 0)) continue;
    if (Math.abs(clip.start - Math.round(clip.start)) > 0.02) report.nudged += 1;
    if (clip.mute) report.muted += 1;
    const [{ block: only }] = source.pieces;
    const end = clip.start + clip.length;
    if (source.pieces.length === 1) {
      if (!only) continue;
      for (const lane of only.music.keys()) {
        const letter = only.at.get(lane);
        const even = only.steps === only.bars * STEPS_PER_BAR && letter.bars % only.bars === 0;
        if (!even) continue;
        const start = Math.round(clip.start);
        if (start >= MAX_SONG_STEPS) { report.tail += 1; continue; }
        lay(only, lane, start, Math.min(MAX_SONG_STEPS - start, Math.max(1, Math.round(end) - start)), Math.round(clip.offset) % only.steps, clip.mute);
      }
    }
    const turns = Math.floor(clip.offset / source.length);
    for (let turn = turns, zero = clip.start - clip.offset + turns * source.length; zero < end - 0.4 && turn < turns + 6400; turn++, zero += source.length) {
      for (const { from, to, block } of source.pieces) {
        if (!block) continue;
        const a = Math.max(clip.start, zero + from);
        const b = Math.min(end, zero + to);
        if (b - a < 0.5) continue;
        const start = Math.round(a);
        const length = Math.max(1, Math.round(b) - start);
        if (start >= MAX_SONG_STEPS) { report.tail += 1; continue; }
        for (const lane of block.music.keys()) {
          const letter = block.at.get(lane);
          if (source.pieces.length === 1 && block.steps === block.bars * STEPS_PER_BAR && letter.bars % block.bars === 0) continue; // already placed, it repeats by itself
          lay(block, lane, start, Math.min(length, MAX_SONG_STEPS - start), Math.max(0, Math.round(a - zero - from)), clip.mute);
        }
      }
    }
  }

  // ---------- write it down ----------
  for (const letter of letters) {
    const names = letter.names.length > 1 ? `${letter.names[0].slice(0, 19)} +${letter.names.length - 1}` : letter.names[0];
    p.patterns[letter.id] = { label: names.slice(0, 24), bars: Math.min(MAX_BARS, letter.bars), drums: {}, rolls: {}, notes: {}, automation: [] };
    for (const [lane, c] of letter.music) pour(p.patterns[letter.id], lane.id, c, c.bars);
  }
  if (!letters.length) p.patterns.A = { label: '', bars: 4, drums: {}, rolls: {}, notes: {}, automation: [] };
  report.patterns = letters.length;
  lanes.sort((a, b) => parts.indexOf(a.part) - parts.indexOf(b.part) || a.layer - b.layer);
  const voices = new Map();
  const origin = new Map(); // track → channel it comes from
  for (const lane of lanes) {
    const { part } = lane;
    const heard = letters.some((l) => l.music.has(lane));
    if (lane.layer && !heard) continue;
    const c = channels.get(part.sources[0].id);
    const n = (voices.get(part) ?? 0) + 1;
    voices.set(part, n);
    const track = newTrack(part.kind, { id: lane.id, name: `${part.name.slice(0, n > 1 ? 36 : 40)}${n > 1 ? ` (${n})` : ''}` });
    if (part.row.preset && part.kind === part.row.kind) setTrackPreset(track, part.row.preset);
    track.color = c.color;
    const take = playsFile(c) && !part.shared ? takes.get(fileKey(c.file)) : null;
    if (take) {
      if (!p.pool.some((x) => x.id === take.id)) p.pool.push({ ...take });
      if (track.type === 'drum') track.drumParams.sample = take.id;
      else { Object.assign(track.synth, { engine: 'sampler', sample: take.id, root: clamp(c.root, LOW, HIGH, 60) }); track.preset = null; }
    }
    lane.base = take ? 0.8 : track.mixer.volume;
    track.mixer.volume = round3(clamp(lane.base * c.gain * c.bus, 0, 1.2, 0.8));
    if (c.pan) track.mixer.pan = round3(c.pan);
    track.mixer.mute = c.mute;
    if (lane.base * c.gain * c.bus > 1.25) report.loud.push(part.name);
    lane.track = track;
    origin.set(track.id, c.id);
    p.tracks.push(track);
    if (n === 1) report.tracks.push({ name: part.name, was: wasOf(c), kind: part.kind, preset: track.preset, sample: Boolean(take), sure: part.row.sure, mute: c.mute, file: playsFile(c) ? baseName(c.file) : '' });
    else report.tracks.find((t) => t.name === part.name).twins = n;
  }
  laid.sort((a, b) => a.start - b.start);
  for (const { track, ...c } of laid.slice(0, MOST_CLIPS)) p.clips.push({ id: uid('c'), track: track.id, pattern: c.pattern, start: c.start, length: c.length, offset: c.offset % (p.patterns[c.pattern].bars * STEPS_PER_BAR), mute: c.mute });
  report.crushed += Math.max(0, laid.length - MOST_CLIPS);

  placeAudio(p, { song, audioClips, rows: on, channels, takes, fileBpm, report, origin });
  // Most programs keep their tracks in the order they are seen; in FL only the channels have one.
  if (song.byTrack) p.tracks.sort((a, b) => origin.get(a.id) - origin.get(b.id));
  report.clips = p.clips.length;

  if (!p.tracks.length && !report.audioOut) p.tracks.push(newTrack('keys'));

  // ---------- markers, curves ----------
  const end = Math.max(0, ...p.clips.map((c) => c.start + c.length), ...audioClips.map((c) => Math.min(MAX_SONG_STEPS, Math.ceil(c.start + lengthOfAudio(c, fileBpm)))));
  report.bars = Math.ceil(end / STEPS_PER_BAR);
  const marks = marksOf({ markers: song.markers }, end);
  marks.forEach((m, i) => p.sections.push({ id: uid('s'), start: m.step, length: Math.max(1, (marks[i + 1]?.step ?? Math.max(m.step + STEPS_PER_BAR, report.bars * STEPS_PER_BAR)) - m.step), label: m.text }));
  report.sections = marks.length;
  drawCurves(p, song, lanes, channels, report);
  p.currentPattern = letters[0]?.id ?? 'A';
  return { project: p, report };
}

/** What a channel was in the program it comes from. */
function wasOf(c) {
  if (c.source === 'sampler' || c.source === 'audio') return c.plugin || (c.file ? `la muestra «${baseName(c.file)}»` : 'un sampler vacío');
  if (c.source === 'layer') return 'una capa de otros canales';
  return c.plugin ? `${c.plugin}${c.vendor ? ` (${c.vendor})` : ''}` : '';
}

const lengthOfAudio = (c, bpm) => c.length ?? (c.seconds * bpm * 4) / 60;

function placeAudio(p, { song, audioClips, rows, channels, takes, fileBpm, report, origin }) {
  const files = new Map(songFiles(song).map((f) => [f.key, { ...f, placed: 0, bars: [] }]));
  const own = new Map(); // lane of the program → tracks here
  const room = () => MAX_TRACKS - p.tracks.length;
  const addTrack = (lane, c, first) => {
    if (room() < 1) return null;
    const voice = instrumentFor({ ...c, source: 'audio' }, []);
    const track = newTrack(voice.kind, { name: (first ? c.name : `${c.name.slice(0, 36)} (2)`).slice(0, 40) });
    track.color = c.color;
    if (song.byTrack) {
      if (track.mixer.volume * c.gain * c.bus > 1.25) report.loud.push(c.name);
      track.mixer.volume = round3(clamp(track.mixer.volume * c.gain * c.bus, 0, 1.2, 0.8));
      track.mixer.mute = c.mute;
    }
    if (c.pan) track.mixer.pan = round3(c.pan);
    origin.set(track.id, c.id);
    p.tracks.push(track);
    report.audioTracks += 1;
    const t = { track, spans: [] };
    if (!own.has(lane)) own.set(lane, []);
    own.get(lane).push(t);
    return t;
  };
  const queue = [...audioClips].sort((a, b) => a.start - b.start);
  for (const clip of queue) {
    const c = channels.get(clip.audio);
    const file = files.get(fileKey(clip.file ?? (baseName(c.file) || c.name)));
    const take = file && takes.get(file.key);
    file?.bars.push(Math.floor(clip.start / STEPS_PER_BAR) + 1);
    if (!take) {
      // Its track waits empty, with the name and the colour, for the file to be brought later.
      if (!own.has(clip.lane) && report.audioTracks < 12) addTrack(clip.lane, c, true);
      report.audioOut += 1;
      continue;
    }
    const start = Math.round(clip.start);
    // `speed` says how much recording goes by in each second of the song.
    const speed = clip.speed > 0 ? clip.speed : 1;
    const wanted = (lengthOfAudio(clip, fileBpm) * 15) / fileBpm;
    const seconds = Math.min(wanted, (take.seconds - clip.trim) / speed);
    if (seconds <= 0.005 || start >= MAX_SONG_STEPS) { report.audioOut += 1; continue; }
    const steps = Math.max(1, Math.ceil((seconds * p.bpm * 4) / 60));
    const free = (t) => t.spans.every(([a, b]) => a >= start + steps || b <= start);
    const mine = own.get(clip.lane) ?? [];
    const spot = mine.find(free) ?? addTrack(clip.lane, c, !mine.length) ?? [...own.values()].flat().find(free);
    if (!spot) { report.audioOut += 1; continue; }
    spot.spans.push([start, start + steps]);
    const region = placeTake(p, spot.track.id, take, start, seconds);
    Object.assign(region, { trimMs: Math.round(clip.trim * 1000), mute: clip.mute, gain: round3(clamp(song.byTrack ? clip.gain ?? 1 : c.gain * c.bus, 0, 2, 1)) });
    const semis = Math.round(clip.pitch ?? 0);
    const warp = normalizeWarp({ bpm: Math.abs(speed - 1) > 0.002 ? p.bpm / speed : null, follow: Math.abs(speed - 1) > 0.002, semis, cents: ((clip.pitch ?? 0) - semis) * 100 });
    if (warp) region.warp = warp;
    // A recording shorter than its clip starts over, as in the program it comes from.
    const left = wanted - seconds;
    if (clip.loops && left > 0.05 && take.seconds > 0.05 && queue.length < 4000) queue.push({ ...clip, start: clip.start + (seconds * fileBpm) / 15, length: (left * fileBpm) / 15, trim: 0 });
    file.placed += 1;
    report.audioIn += 1;
  }
  // Empty audio tracks of a project still say what they were for.
  for (const r of rows) if (r.type === 'audio' && !audioClips.some((x) => x.audio === r.id)) addTrack(`row-${r.id}`, channels.get(r.id), true);
  for (const f of files.values()) {
    const found = takes.has(f.key);
    report.files.push({ file: f.file, path: f.path, uses: f.uses, sampler: f.sampler, found, bars: [...new Set(f.bars)], placed: f.placed });
    if (!found && f.bars.length && p.notes.length < 12) p.notes.push({ id: uid('n'), step: Math.min(MAX_SONG_STEPS - 1, (f.bars[0] - 1) * STEPS_PER_BAR), text: `Falta el audio «${f.file}»${f.uses > 1 ? `, que suena ${f.uses} veces` : ''}.`.slice(0, 300), done: false });
  }
}

function drawCurves(p, song, lanes, channels, report) {
  const unmoved = new Set();
  for (const curve of song.curves) {
    if (!curve.param) { unmoved.add(curve.name); continue; }
    const targets = [];
    if (curve.master && curve.param === 'volume') targets.push(['master.volume', (v) => p.master.volume * v]);
    for (const lane of lanes) {
      const c = channels.get(lane.part.sources[0].id);
      if (!lane.track || lane.part.shared || !curve.channels.includes(c.id)) continue;
      const rest = curve.over === 'gain' ? c.bus : curve.over === 'bus' ? c.gain : c.gain * c.bus;
      targets.push([`${lane.id}.${curve.param}`, curve.param === 'volume' ? (v) => lane.base * rest * v : (v) => v]);
    }
    let drawn = 0;
    for (const [target, real] of targets) {
      const param = target.split('.')[1];
      if (!isValidTarget(target, p.tracks) || p.curves.some((x) => x.target === target)) continue;
      const points = curve.points.filter((q) => q.step <= MAX_SONG_STEPS).map((q) => ({ step: tick(q.step), value: round3(param === 'cutoff' ? clamp(q.value, 0, 1, 0) : norm(param, real(q.value))), shape: q.hold ? 'hold' : 'line' }));
      if (!points.length) continue;
      const clean = tidy(points);
      p.curves.push({ target, points: (clean.length > 60 && clean.every((q) => q.shape === 'line') ? thin(clean, 0.004) : clean).slice(0, 4000) });
      drawn += 1;
    }
    if (drawn) report.curves.push({ name: curve.name, param: curve.param });
    else unmoved.add(curve.name);
  }
  report.unmoved = [...unmoved];
}
