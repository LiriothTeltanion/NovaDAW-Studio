// Playing styles used by the song generator: each one turns the chords of a pattern into notes.
import { STEPS_PER_BAR } from './project.js';
import { degreePitch, triad } from './theory.js';

const bassC = (key) => (key >= 4 ? 24 : 36); // keeps the root between E1 and D#2
const riffC = (key) => (key >= 7 ? 24 : 36); // low guitar strings
const midC = (key) => (key >= 5 ? 48 : 60);

/** Rhythm string to hits: «X» accent, «x» normal, «o» soft, «-» keeps the previous note ringing. */
function hits(r) {
  const out = [];
  [...r].forEach((c, i) => {
    if (c === '-') { if (out.length) out.at(-1).length++; } else if (c !== '.') out.push({ step: i, length: 1, vel: c === 'X' ? 0.98 : c === 'x' ? 0.8 : 0.55 });
  });
  return out;
}

// ---------- bass: one list of [rhythm, degrees] per style; degrees are relative to the chord ----------
const BASS = {
  slide808: [['X-----x---x-----', [0, 0, 4]], ['X--x------x--x--', [0, 7, 4, 2]]],
  funk: [['X..x..x.x..x.xx.', [0, 0, 7, 6, 4, 6, 7]], ['X.x...xx..x..x.x', [0, 0, 4, 6, 7, 4, 3]]],
  garage: [['X--x..x-..x--x..', [0, 7, 0, 4, 0]], ['X--..x-x..x-..x-', [0, 0, 7, 4, 2]]],
  log: [['....x..x--..x-x-', [7, 7, 4, 0]], ['X-..x..x-..xx-..', [0, 7, 4, 7, 0]]],
  onedrop: [['..x-x-..x---x-x-', [0, 2, 4, 2, 0]], ['x--x--x-..x-x---', [0, 0, 4, 2, 0]]],
  tumbao: [['......x-----x---', [4, 7]], ['......x-----x---', [4, 7]]],
  bachata: [['X-------x---x---', [0, 4, 7]], ['X-------x---x-x-', [0, 4, 7, 4]]],
  bossa: [['X-----x-x-----x-', [0, 4, 4, 0]]],
};

function bass(style, { key, mode, prog, bars }) {
  const notes = [];
  for (let bar = 0; bar < bars; bar++) {
    const deg = prog[bar % prog.length];
    if (style === 'walking') {
      // Four quarter notes that lead to the next chord.
      const next = prog[(bar + 1) % prog.length];
      const line = [deg, deg + 2, deg + 4, next > deg ? next - 1 : next + 1];
      line.forEach((d, i) => notes.push({ step: bar * STEPS_PER_BAR + i * 4, pitch: degreePitch(key, mode, d, bassC(key)), length: 4, velocity: i % 2 ? 0.8 : 0.9 }));
      continue;
    }
    const [rhythm, degrees] = BASS[style][bar % BASS[style].length];
    hits(rhythm).forEach((h, i) => notes.push({ step: bar * STEPS_PER_BAR + h.step, pitch: degreePitch(key, mode, deg + degrees[i % degrees.length], bassC(key)), length: h.length, velocity: h.vel }));
  }
  return notes;
}

// ---------- guitars: power chords on the low strings ----------
const POWER = {
  riff: ['X.xX..x.X..x.X--', 'X.xX..x.X.X.X---'], riff16: ['XxxxXxxxXxXxXxxx'], gallopRiff: ['X.xxX.xxX.xxX.xx'],
  powerLong: ['X---------------'], down8: ['X.x.X.x.X.x.X.x.'],
};

// ---------- chords in the middle register ----------
const CHORDS = {
  half: ['x-------x-------'], charleston: ['x--...x-........', '..x-....x--...x-'], chank: ['..x.xx.x..x.xx.o'], skank: ['..x...x...x...x.'], bubble: ['..xx..xx..xx..xx'],
  strumFolk: ['X---x-xx..xxx-x-'], pianoBallad: ['X---x---x---x---'], marcato: ['X-..x-..X-..x-..'], bossa: ['x-.x--.x..x-.x--', '..x-.x-.x--.x...'], brass: ['X-.x....X-.x.x..', '................'],
};

/** Broken chords, as chord-tone numbers: 0 root, 1 third, 2 fifth, 3 octave, 4 tenth. */
const BROKEN = {
  montuno: [['x.xx.xx.xx.xx.x.', [0, 3, 2, 1, 3, 2, 0, 3, 2, 3]]],
  requinto: [['x.x.x.x.x.x.xxx.', [0, 2, 3, 4, 3, 2, 3, 4, 3]]],
  cowbell: [['x..x..x.x..x.x..', [3, 3, 4, 3, 2, 3, 1]]],
};

/** Two-bar hooks: the generator picks one and repeats it with a new ending so that it sticks. */
const HOOKS = ['x--x--x-x---x---x--x--x-x-------', 'x-x-x---..x-x-x-x-x-x-------....', 'x---x-x-x-----x-x---x---x-------', '..x-x-x---x-x---..x-x-x-x-------', 'x-----x-x-x-x---x-----x-x-------'];

function hook(ctx, high) {
  const { key, mode, prog, bars, random } = ctx;
  const rhythm = HOOKS[Math.floor(random() * HOOKS.length)];
  const base = midC(key) + (high ? 12 : 0);
  const motif = hits(rhythm);
  let d = [2, 4][Math.floor(random() * 2)];
  const shape = motif.map((h) => { const here = d; d = Math.max(0, Math.min(7, d + [-1, 1, -2, 2, 0][Math.floor(random() * 5)])); return h.step % 8 === 0 && here % 2 ? here - 1 : here; });
  const notes = [];
  for (let two = 0; two < bars; two += 2) {
    motif.forEach((h, i) => {
      const bar = two + Math.floor(h.step / STEPS_PER_BAR);
      if (bar >= bars) return;
      const last = i === motif.length - 1;
      const deg = prog[bar % prog.length];
      const n = deg > 3 ? deg - 7 : deg; // chords above the fourth sing from below, so the hook stays in one register
      const rel = last ? (two % 4 ? 0 : 4) : shape[i];
      notes.push({ step: two * STEPS_PER_BAR + h.step, pitch: degreePitch(key, mode, n + rel, base), length: h.length, velocity: h.vel });
    });
  }
  return notes;
}

function wobble({ key, mode, prog, bars, random }) {
  // A talking bass: the same low note cut at speeds that change every half bar.
  const notes = [];
  for (let half = 0; half < bars * 2; half++) {
    const cut = [1, 2, 4, 2][Math.floor(random() * 4)];
    if (half % 4 === 3 && random() < 0.5) continue;
    const pitch = degreePitch(key, mode, prog[Math.floor(half / 2) % prog.length], bassC(key)) + (half % 4 === 2 ? 12 : 0);
    for (let i = 0; i < 8; i += cut) notes.push({ step: half * 8 + i, pitch, length: Math.max(1, cut - (cut > 2 ? 1 : 0)), velocity: i ? 0.8 : 1 });
  }
  return notes;
}

/** Notes for a style, or null when the style belongs to the classic generator. */
export function stylePart(style, ctx, role) {
  const { key, mode, prog, bars } = ctx;
  if (role === 'bass') return BASS[style] || style === 'walking' ? bass(style, ctx) : null;
  if (style === 'hook') return hook(ctx, role === 'lead' && !ctx.low);
  if (style === 'wobble') return wobble(ctx);
  const table = POWER[style] ?? CHORDS[style] ?? BROKEN[style];
  if (!table) return null;
  const notes = [];
  for (let bar = 0; bar < bars; bar++) {
    const deg = prog[bar % prog.length];
    const at = bar * STEPS_PER_BAR;
    if (POWER[style]) {
      const root = degreePitch(key, mode, deg > 4 ? deg - 7 : deg, riffC(key));
      const low = root < 28 ? root + 12 : root;
      for (const h of hits(table[bar % table.length])) for (const s of [0, 7, 12]) notes.push({ step: at + h.step, pitch: low + s, length: h.length, velocity: h.vel });
    } else if (CHORDS[style]) {
      const seventh = ['charleston', 'bossa'].includes(style) ? [0, 2, 4, 6] : [0, 2, 4];
      const base = midC(key);
      for (const h of hits(table[bar % table.length])) seventh.forEach((x) => notes.push({ step: at + h.step, pitch: degreePitch(key, mode, (deg > 4 ? deg - 7 : deg) + x, base), length: h.length, velocity: h.vel * 0.85 }));
    } else {
      const c = triad(key, mode, deg > 4 ? deg - 7 : deg, midC(key));
      const tones = [...c, c[0] + 12, c[1] + 12];
      const [r, order] = table[bar % table.length];
      hits(r).forEach((h, i) => notes.push({ step: at + h.step, pitch: tones[order[i % order.length]], length: style === 'requinto' ? 2 : 1, velocity: h.vel }));
    }
  }
  return notes.filter((n) => n.step + n.length <= bars * STEPS_PER_BAR);
}

export const STYLE_NAMES = { bass: [...Object.keys(BASS), 'walking'], other: [...Object.keys(POWER), ...Object.keys(CHORDS), ...Object.keys(BROKEN), 'hook', 'wobble'] };
