// Classic six-operator voice banks (.syx): reads the bytes and turns each voice into «Operador»
// settings. Times and levels follow the curves of those instruments closely, not exactly.
import { planNote, renderNote } from './audio/operador-dsp.js';
import { engineDefaults } from './engines.js';
import { algorithmMatrix, ALGORITHMS, normalizeFm, PITCH_RANGE, STAGE_MAX } from './operador.js';
import { defaultSynth } from './project.js';
import { clamp } from './util.js';

const LOUD = 0.4; // average of factory level times RMS
const PACKED = 128;
const VOICE = 155;
const BANK = 32 * PACKED;
/** Two's complement of the sum of the data, seven bits. */
export const checksum = (data) => -data.reduce((sum, b) => sum + b, 0) & 0x7f;

/** The 128 packed bytes of a voice in a bank, spread out into the 155 of a single voice. */
function unpack(p) {
  const v = new Uint8Array(VOICE);
  for (let i = 0; i < 6; i++) {
    const a = i * 17;
    const b = i * 21;
    v.set(p.subarray(a, a + 11), b);
    v.set([p[a + 11] & 3, (p[a + 11] >> 2) & 3, p[a + 12] & 7, p[a + 13] & 3, (p[a + 13] >> 2) & 7, p[a + 14], p[a + 15] & 1, (p[a + 15] >> 1) & 31, p[a + 16], (p[a + 12] >> 3) & 15], b + 11);
  }
  v.set(p.subarray(102, 110), 126);
  v.set([p[110] & 31, p[111] & 7, (p[111] >> 3) & 1, p[112], p[113], p[114], p[115], p[116] & 1, (p[116] >> 1) & 7, (p[116] >> 4) & 7, p[117]], 134);
  v.set(p.subarray(118, 128), 145);
  return v;
}

/**
 * Voices of a file with one or more dumps: banks of 32 voices (4104 bytes) or single ones (163).
 * @param {Uint8Array} bytes
 * @returns {{voices: Uint8Array[], damaged: number}} `damaged` counts dumps whose checksum fails
 */
export function readSyx(bytes) {
  const voices = [];
  let damaged = 0;
  for (let i = 0; i < bytes.length; i++) {
    if (bytes[i] !== 0xf0 || bytes[i + 1] !== 0x43 || bytes[i + 2] & 0xf0) continue;
    const [kind, size] = [bytes[i + 3], (bytes[i + 4] << 7) | bytes[i + 5]];
    if (!((kind === 9 && size === BANK) || (kind === 0 && size === VOICE))) continue;
    const data = bytes.subarray(i + 6, i + 6 + size);
    const end = i + 6 + size;
    if (bytes[end + 1] !== 0xf7 || data.some((b) => b > 127)) throw new Error('El banco está cortado o dañado: faltan datos.');
    if (checksum(data) !== bytes[end]) damaged++;
    if (kind) for (let n = 0; n < 32; n++) voices.push(unpack(data.subarray(n * PACKED, (n + 1) * PACKED)));
    else voices.push(Uint8Array.from(data));
    i = end + 1;
  }
  if (!voices.length) throw new Error('No hay sonidos FM de seis operadores en este archivo.');
  return { voices, damaged };
}

// ---------- values ----------

/** Level 0…99 in steps of 0.75 dB (127 is full). The lowest twenty fall away faster. */
const steps = (level) => (level >= 20 ? 28 + Math.min(level, 99) : 48 * (level / 20) ** 0.63);
const toLevel = (level) => clamp(1 - (127 - steps(level)) / 96, 0, 1);
/** Doublings per second of a rate 0…99. */
const speed = (rate) => {
  const q = (Math.min(rate, 99) * 41) >> 6;
  return (44100 * (4 + (q & 3)) * 2 ** (2 + (q >> 2))) / 2 ** 24;
};
/** Seconds between two levels: rising bends towards the top, falling is a straight line in decibels. */
function stageTime(rate, from, to) {
  const [a, b] = [(steps(from) + 1) / 8, (steps(to) + 1) / 8];
  if (b > a) return b <= 6.7 ? 0 : Math.log((17 - Math.max(a, 6.7)) / (17 - b)) / speed(rate);
  // Below our own silence there is nothing left to hear, so the rest of the fall takes no time.
  return (Math.max(a, 4) - Math.max(b, 4)) / speed(rate);
}
const envelope = (rates, levels) => ({
  t: [0, 1, 2, 3].map((i) => +clamp(stageTime(rates[i], levels[(i + 3) % 4], levels[i]), 0, STAGE_MAX).toFixed(4)),
  l: levels.map((l) => +toLevel(l).toFixed(4)),
});
/** Pitch levels: fine steps around the centre (50), up to four octaves at the ends. */
const pitchLevel = (l) => { const d = l - 50; const a = Math.abs(d); return Math.sign(d) * Math.min(PITCH_RANGE, a <= 33 ? a * 0.375 : 12.4 * (PITCH_RANGE / 12.4) ** ((a - 33) / 16)); };
const pitchSpeed = (r) => 0.55 * (150 / 0.55) ** ((r / 99) ** 0.9); // semitones per second
const lfoRate = (s) => (s < 66 ? Math.max(0.06, 0.165 * s) : 10.9 * 2 ** ((s - 66) / 15.7));
const LFO = ['triangle', 'sawtooth', 'sawtooth', 'square', 'sine', 'random'];
const CURVE = [[-1, 'lin'], [-1, 'exp'], [1, 'exp'], [1, 'lin']];

const nameOf = (v) => String.fromCharCode(...v.subarray(145, 155)).replace(/[^\x20-\x7e]/g, ' ').replace(/\s+/g, ' ').trim();

/** A voice of a bank as «Operador» settings. @returns {{name: string, synth: object}} */
export function voiceToSynth(v) {
  const transpose = 2 ** ((clamp(v[144], 0, 48, 24) - 24) / 12);
  const chart = ALGORITHMS[v[134] & 31];
  const ops = Array.from({ length: 6 }, (_, i) => {
    const o = v.subarray((5 - i) * 21, (6 - i) * 21); // the file starts with operator 6
    const [bp, ld, rd, lc, rc, rs, ams, kvs, level, mode, coarse, fine, detune] = o.subarray(8);
    const [left, klc] = CURVE[lc & 3];
    const [right, krc] = CURVE[rc & 3];
    return {
      wave: 'seno', fixed: mode === 1,
      ratio: (coarse || 0.5) * (1 + fine / 100) * transpose, hz: 10 ** ((coarse & 3) + fine / 100), fine: detune - 7,
      level: toLevel(level), vel: kvs / 7, rate: rs / 7, ams: [0, 0.26, 0.43, 1][ams & 3],
      out: chart.carriers.includes(i) ? 1 : 0, pan: 0, kbp: 21 + bp, kl: (left * ld) / 99, kr: (right * rd) / 99, klc, krc,
      env: envelope(o.subarray(0, 4), [...o.subarray(4, 8)]),
    };
  });
  const levels = [...v.subarray(130, 134)].map(pitchLevel);
  const pitch = { t: [0, 1, 2, 3].map((i) => Math.abs(levels[i] - levels[(i + 3) % 4]) / pitchSpeed(v[126 + i])), l: levels };
  const feedback = v[135] & 7;
  const reach = v[143] & 7; // how much of the vibrato gets through
  const fm = normalizeFm({ ops, mat: algorithmMatrix((v[134] & 31) + 1, feedback ? 2 ** ((feedback - 7) / 2) : 0), pitch });
  return {
    name: nameOf(v) || 'Sin nombre',
    synth: {
      ...defaultSynth(), engine: 'operador', ...engineDefaults('operador'),
      cutoff: 14000, resonance: 0.5, envAmount: 0, drive: 0, attack: 0.002, sustain: 1, sub: 0, noise: 0, width: 0.6, velSens: 0, lfoDepth: 0,
      // The shared envelope waits for the slowest operator that is heard.
      release: clamp(Math.max(0.05, ...ops.filter((o) => o.out).map((o) => o.env.t[3])), 0.02, 4),
      fmWave: LFO[v[142]] ?? 'triangle', fmRate: clamp(lfoRate(v[137]), 0.05, 40), fmDelay: 3.5 * (v[138] / 99) ** 2,
      fmVib: reach ? clamp(1200 * (v[139] / 99) * 0.6 ** (7 - reach), 0, 400) : 0, fmTrem: v[140] / 99, fm,
    },
  };
}

/** Output level that brings a converted voice to the loudness of the factory sounds. */
export function levelOf(synth) {
  const rate = 24000;
  const [left] = renderNote(planNote(synth, 60, 0.8), rate, 0.9, 0.8);
  const rms = Math.sqrt(left.reduce((sum, y) => sum + y * y, 0) / left.length);
  return +clamp(LOUD / Math.max(rms, 1e-4), 0.05, 6).toPrecision(3);
}
