// Your own mouth drums: a few examples of each sound, and every new hit goes to the one it resembles most.
// An example is ten numbers per hit (its colour) plus how long it rings. No recording is kept.
export const MOUTH = [
  ['kick', 'Bombo', 'pum'], ['snare', 'Caja', 'ka'], ['hat', 'Charles', 'ts'], ['openhat', 'Charles abierto', 'tsss'],
  ['clap', 'Palma', 'pah'], ['rim', 'Aro', 'toc'], ['tom', 'Tom', 'dum'], ['crash', 'Plato', 'pshhh'],
];
export const MOUTH_KINDS = MOUTH.map(([id]) => id);
export const MOST = 12; // examples of one sound
const EDGES = [60, 140, 250, 420, 700, 1200, 2000, 3300, 5400, 8600, 14000];
const SIZE = 1024;

const real = new Float64Array(SIZE);
const imag = new Float64Array(SIZE);
function transform() {
  for (let i = 1, j = 0; i < SIZE; i++) {
    let bit = SIZE >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) { [real[i], real[j]] = [real[j], real[i]]; [imag[i], imag[j]] = [imag[j], imag[i]]; }
  }
  for (let len = 2; len <= SIZE; len <<= 1) {
    const angle = (-2 * Math.PI) / len;
    for (let i = 0; i < SIZE; i += len) for (let k = 0; k < len / 2; k++) {
      const [c, s] = [Math.cos(angle * k), Math.sin(angle * k)];
      const [a, b] = [i + k, i + k + len / 2];
      const [r, m] = [real[b] * c - imag[b] * s, real[b] * s + imag[b] * c];
      real[b] = real[a] - r; imag[b] = imag[a] - m;
      real[a] += r; imag[a] += m;
    }
  }
}

/** The colour of a hit that starts at `start` seconds and rings for `ring`: eleven numbers of about the same weight. */
export function colourOf(channels, rate, start, ring) {
  const from = Math.max(0, Math.round((start - 0.002) * rate));
  const bands = new Float64Array(EDGES.length - 1);
  // The attack says what it is; the next instants say whether there is a body under it.
  for (const [skip, weight] of [[0, 1], [SIZE >> 1, 0.7], [SIZE, 0.5]]) {
    for (let i = 0; i < SIZE; i++) {
      let v = 0;
      for (const c of channels) v += c[from + skip + i] ?? 0;
      real[i] = (v / channels.length) * (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / SIZE));
      imag[i] = 0;
    }
    transform();
    for (let k = 1; k < SIZE / 2; k++) {
      const hz = (k * rate) / SIZE;
      const band = EDGES.findLastIndex((e) => hz >= e);
      if (band >= 0 && band < bands.length) bands[band] += weight * (real[k] ** 2 + imag[k] ** 2);
    }
  }
  const top = Math.max(...bands, 1e-12);
  // Decibels under its strongest band: the same sound louder or softer gives the same colour.
  return [...[...bands].map((v) => Math.max(-40, 10 * Math.log10(v / top + 1e-12)) / 10), Math.log2(Math.max(0.02, ring) / 0.08) * 1.2].map((v) => Math.round(v * 100) / 100);
}

export const distance = (a, b) => Math.sqrt(a.reduce((s, v, i) => s + (v - b[i]) ** 2, 0) / a.length);

/** Whatever was stored → { kind: colours[] } with known sounds only. */
export function readMouth(raw) {
  const out = {};
  for (const kind of MOUTH_KINDS) {
    const list = Array.isArray(raw?.[kind]) ? raw[kind].filter((v) => Array.isArray(v) && v.length === EDGES.length && v.every(Number.isFinite)).slice(-MOST) : [];
    if (list.length) out[kind] = list;
  }
  return out;
}
export const taught = (mouth) => Object.keys(readMouth(mouth)).length;

/** Add examples of one sound; the oldest give way. */
export function teach(mouth, kind, colours) {
  const now = readMouth(mouth);
  return readMouth({ ...now, [kind]: [...(now[kind] ?? []), ...colours].slice(-MOST) });
}
export function forget(mouth, kind) {
  const { [kind]: _, ...rest } = readMouth(mouth);
  return rest;
}

/**
 * Which taught sound a colour resembles: { kind, sure } or null with fewer than two sounds taught.
 * The three nearest examples of each sound are averaged, so one bad example does not decide.
 */
export function recognise(colour, mouth) {
  const known = readMouth(mouth);
  const list = Object.entries(known).map(([kind, all]) => {
    const near = all.map((v) => distance(v, colour)).sort((a, b) => a - b).slice(0, 3);
    return { kind, far: near.reduce((a, b) => a + b, 0) / near.length };
  }).sort((a, b) => a.far - b.far);
  if (list.length < 2) return null;
  return { kind: list[0].kind, sure: Math.max(0, Math.min(1, (list[1].far - list[0].far) / (list[1].far || 1))) };
}

/** Hits named after the taught sounds. Those corrected by hand stay. */
export const nameHits = (hits, mouth) => hits.map((h) => { const r = !h.fixed && h.colour && recognise(h.colour, mouth); return r ? { ...h, kind: r.kind, sure: r.sure } : h; });

/** Corrections of one take spread to the hits that sound like them. */
export function spread(hits) {
  const fixed = hits.filter((h) => h.fixed && h.colour);
  if (!fixed.length) return hits;
  // «Alike» is measured against how different the sounds of this same take are.
  const all = hits.filter((h) => h.colour).slice(0, 80);
  const far = all.flatMap((a, i) => all.slice(i + 1).map((b) => distance(a.colour, b.colour))).sort((a, b) => a - b);
  const alike = Math.min(0.85, 0.6 * (far[Math.floor(far.length * 0.6)] ?? 1));
  return hits.map((h) => {
    if (h.fixed || !h.colour) return h;
    const near = fixed.map((f) => ({ kind: f.kind, far: distance(f.colour, h.colour) })).sort((a, b) => a.far - b.far)[0];
    return near.far < alike ? { ...h, kind: near.kind } : h;
  });
}
