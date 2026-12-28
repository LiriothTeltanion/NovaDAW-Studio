// Expression of single notes (see notedetail.js) for plugins. The pitch wheel moves every note that sounds, so
// notes with a slide or vibrato go in layers where they never overlap; each layer is computed apart, with the
// wheel drawn over time, and place and brightness are applied to its audio. Plain notes share one layer.
// The shapes are the ones of our own engines (express and notePath in audio/instruments.js).
const REST = 0.5; // seconds between two notes of a layer, so that the wheel does not catch the tail of the first
const LEAST = 0.03;
const SOFT = 6; // layers before notes are allowed closer than REST
const HARD = 24;
const VIBRATO = 5.4;
const GRID = 256;
const LEAD = 0.03;

const PITCH = ['bend', 'fall', 'vib', 'line'];
const ALL = [...PITCH, 'pan', 'tone', 'off']; // `off`: cents of the tuning of the track, the same for the whole note
const moves = (x) => Boolean(x && PITCH.some((k) => x[k]));

/** What a plugin can use of the expression of a note, or null. */
export function usable(x) {
  const own = ALL.filter((k) => x?.[k]).map((k) => [k, x[k]]);
  return own.length ? Object.fromEntries(own) : null;
}

/** Notes [from, to, pitch, velocity, x?] in frames, sorted → layers { notes, cents?, marks? } for the plugin. */
export function layersOf(notes, rate) {
  const plain = notes.filter((n) => !n[4]);
  const layers = [];
  for (const n of notes) {
    const x = n[4];
    if (!x) continue;
    const look = `${x.pan ?? 0}|${x.tone ?? 0}|${x.off ?? 0}`;
    const fits = (gap) => layers.filter((l) => (l.look === look && !l.moves && !moves(x)) || n[0] - l.end >= gap * rate).sort((a, b) => (b.look === look) - (a.look === look) || a.end - b.end)[0];
    let layer = fits(REST) ?? (layers.length >= SOFT ? fits(LEAST) : null);
    if (!layer && layers.length >= HARD) layer = layers.toSorted((a, b) => a.end - b.end)[0];
    if (!layer) layers.push(layer = { list: [], end: 0 });
    layer.list.push(n);
    Object.assign(layer, { end: Math.max(layer.end, n[1]), look, moves: moves(x) });
  }
  return [
    ...(plain.length ? [{ notes: plain }] : []),
    ...layers.map(({ list }) => ({ notes: list.map((n) => n.slice(0, 4)), ...(list.some((n) => moves(n[4]) || n[4].off) ? { cents: pitchCurve(list, rate) } : {}), ...(list.some((n) => n[4].pan || n[4].tone) ? { marks: marksOf(list, rate) } : {}) })),
  ];
}

const leadOf = (list, i, rate) => { const gap = i ? list[i][0] - list[i - 1][1] : Infinity; return Math.max(0, Math.round(list[i][0] - Math.max(0, Math.min(LEAD * rate, gap / 2)))); };

/** The wheel over time as points [frame, cents] joined by straight lines. */
export function pitchCurve(list, rate) {
  const out = [];
  const put = (at, cents) => {
    const v = Math.round(cents * 100) / 100;
    const f = Math.round(at);
    if (out.length && out.at(-1)[0] >= f) { if (out.at(-1)[0] === f) out.at(-1)[1] = v; return; }
    out.push([f, v]);
  };
  list.forEach(([from, to, , , x], i) => {
    const { off = 0, line: path = null } = x ?? {};
    const { bend = 0, fall = 0, vib = 0 } = path ? { bend: path[0], fall: path.at(-1) } : x ?? {};
    const long = Math.max(0.02 * rate, to - from);
    const limit = i + 1 < list.length ? leadOf(list, i + 1, rate) - 1 : Infinity;
    const slid = from + Math.min(0.14 * rate, long * 0.45);
    const drop = Math.max(from + long * 0.5, to - 0.22 * rate);
    const start = leadOf(list, i, rate);
    if (start && out.length) put(start - 1, out.at(-1)[1]);
    put(start, off + bend);
    if (bend || off) put(from, off + bend);
    if (path) { path.forEach((v, k) => { if (k) put(from + (long * k) / (path.length - 1), off + v); }); return; }
    const line = (t) => (t < slid ? bend * (1 - (t - from) / (slid - from)) : t > drop ? fall * Math.min(1, (t - drop) / (to - drop)) : 0);
    if (vib) {
      const late = from + Math.min(0.25 * rate, long * 0.35);
      const full = Math.min(0.3 * rate, long * 0.4);
      const fade = 0.25 * rate; // it dies with the note
      for (let t = from + GRID; t < Math.min(limit, to + fade); t += GRID) {
        const depth = vib * Math.max(0, Math.min(1, (t - late) / full)) * Math.max(0, Math.min(1, 1 - (t - to) / fade));
        put(t, off + line(t) + depth * Math.sin((2 * Math.PI * VIBRATO * (t - from)) / rate));
      }
      if (to + fade < limit) put(to + fade, off + fall);
    } else {
      if (bend) put(slid, off);
      if (fall) { put(drop, off); put(to, off + fall); }
    }
  });
  return out;
}

/** Changes of place and brightness: [frame, pan, tone]. */
function marksOf(list, rate) {
  const out = [];
  list.forEach((n, i) => {
    const mark = [i ? leadOf(list, i, rate) : 0, n[4].pan ?? 0, n[4].tone ?? 0];
    if (!out.length || out.at(-1)[1] !== mark[1] || out.at(-1)[2] !== mark[2]) out.push(mark);
  });
  return out;
}

// ---------- place and brightness ----------

/** The same filters as the browser's: darker is a low-pass, brighter a shelf from 1.8 kHz. */
function coefficients(tone, rate) {
  if (!tone) return null;
  const w = (2 * Math.PI * (tone < 0 ? 16000 * 2 ** (tone * 5.2) : 1800)) / rate;
  const [cos, sin] = [Math.cos(w), Math.sin(w)];
  let b;
  let a;
  if (tone < 0) {
    const alpha = sin / (2 * 10 ** (0.7 / 20));
    b = [(1 - cos) / 2, 1 - cos, (1 - cos) / 2];
    a = [1 + alpha, -2 * cos, 1 - alpha];
  } else {
    const A = 10 ** ((tone * 14) / 40);
    const k = Math.sqrt(A) * sin * Math.SQRT2;
    b = [A * (A + 1 + (A - 1) * cos + k), -2 * A * (A - 1 + (A + 1) * cos), A * (A + 1 + (A - 1) * cos - k)];
    a = [A + 1 - (A - 1) * cos + k, 2 * (A - 1 - (A + 1) * cos), A + 1 - (A - 1) * cos - k];
  }
  return [...b, a[1], a[2]].map((v) => v / a[0]);
}

/** Apply the marks of a layer to its two channels, in place. */
export function colour([left, right], marks, rate) {
  marks.forEach(([from, pan, tone], i) => {
    const to = Math.min(left.length, marks[i + 1]?.[0] ?? Infinity);
    const c = coefficients(tone, rate);
    if (c) for (const data of [left, right]) {
      let [x1, x2, y1, y2] = [data[from - 1] ?? 0, data[from - 2] ?? 0, data[from - 1] ?? 0, data[from - 2] ?? 0];
      for (let k = from; k < to; k++) {
        const x = data[k];
        const y = c[0] * x + c[1] * x1 + c[2] * x2 - c[3] * y1 - c[4] * y2;
        x2 = x1; x1 = x; y2 = y1; y1 = y;
        data[k] = y;
      }
    }
    if (!pan) return;
    const angle = ((pan <= 0 ? pan + 1 : pan) * Math.PI) / 2;
    const [near, far] = [Math.cos(angle), Math.sin(angle)];
    for (let k = from; k < to; k++) {
      const [l, r] = [left[k], right[k]];
      left[k] = pan <= 0 ? l + r * near : l * near;
      right[k] = pan <= 0 ? r * far : r + l * far;
    }
  });
}

/** One audio from the audio of every layer. */
export function blend(parts, rate) {
  const long = Math.max(1, ...parts.map((x) => x.channels[0].length));
  const out = [new Float32Array(long), new Float32Array(long)];
  for (const { channels, marks } of parts) {
    const own = marks ? channels.map((c) => c.slice()) : channels;
    if (marks) colour(own, marks, rate);
    own.forEach((data, c) => { for (let i = 0; i < data.length; i++) out[c][i] += data[i]; });
  }
  return { channels: out, sampleRate: rate };
}
