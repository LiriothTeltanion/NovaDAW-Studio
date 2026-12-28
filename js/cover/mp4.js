// A small MP4 writer: one H.264 picture track and, if there is sound, one AAC track. The index goes first, so the file starts at once.

const u8 = (...v) => Uint8Array.from(v);
const u16 = (v) => u8(v >>> 8, v & 255);
const u32 = (v) => u8(v >>> 24, (v >>> 16) & 255, (v >>> 8) & 255, v & 255);
const text = (s) => Uint8Array.from(s, (c) => c.charCodeAt(0));
export function join(parts) {
  const out = new Uint8Array(parts.reduce((s, p) => s + p.length, 0));
  let at = 0;
  for (const p of parts) { out.set(p, at); at += p.length; }
  return out;
}
const box = (type, ...parts) => { const inside = join(parts); return join([u32(inside.length + 8), text(type), inside]); };
const full = (type, version, flags, ...parts) => box(type, u32(((version << 24) | flags) >>> 0), ...parts);
const zeros = (n) => new Uint8Array(n);
const MATRIX = join([0x10000, 0, 0, 0, 0x10000, 0, 0, 0, 0x40000000].map(u32));
/** Same values in a row share one entry. */
const runs = (list) => list.reduce((out, v) => { if (out.at(-1)?.[1] === v) out.at(-1)[0]++; else out.push([1, v]); return out; }, []);

const descriptor = (tag, body) => join([u8(tag, 0x80, 0x80, 0x80, body.length), body]);
function esds(config, bitrate) {
  const info = descriptor(4, join([u8(0x40, 0x15, 0, 0, 0), u32(bitrate), u32(bitrate), descriptor(5, config)]));
  return full('esds', 0, 0, descriptor(3, join([u16(2), u8(0), info, descriptor(6, u8(2))])));
}

function track(id, t, offsets, movie) {
  const isVideo = t.kind === 'video';
  const length = t.samples.reduce((s, x) => s + x.duration, 0);
  // Sound comes in blocks: the last one may go past the end of the picture, and a loop would stumble there.
  const shown = Math.round(Math.min((length - (t.skip ?? 0)) / t.scale, t.seconds ?? Infinity) * movie);
  const entry = isVideo
    ? box('avc1', zeros(6), u16(1), zeros(16), u16(t.width), u16(t.height), u32(0x480000), u32(0x480000), u32(0), u16(1), zeros(32), u16(24), u16(0xffff), box('avcC', t.config), box('colr', text('nclx'), u16(1), u16(1), u16(1), u8(0)))
    : box('mp4a', zeros(6), u16(1), zeros(8), u16(t.channels), u16(16), u32(0), u32((t.scale << 16) >>> 0), esds(t.config, t.bitrate));
  const stbl = box('stbl', full('stsd', 0, 0, u32(1), entry),
    (() => { const r = runs(t.samples.map((x) => x.duration)); return full('stts', 0, 0, u32(r.length), ...r.flatMap(([n, d]) => [u32(n), u32(d)])); })(),
    ...(isVideo ? [(() => { const keys = t.samples.flatMap((x, i) => (x.key ? [i + 1] : [])); return full('stss', 0, 0, u32(keys.length), ...keys.map(u32)); })()] : []),
    full('stsc', 0, 0, u32(1), u32(1), u32(1), u32(1)),
    full('stsz', 0, 0, u32(0), u32(t.samples.length), ...t.samples.map((x) => u32(x.data.length))),
    full('stco', 0, 0, u32(offsets.length), ...offsets.map(u32)));
  return box('trak',
    full('tkhd', 0, 3, u32(0), u32(0), u32(id), u32(0), u32(shown), zeros(8), u16(0), u16(isVideo ? 0 : 1), u16(isVideo ? 0 : 0x100), u16(0), MATRIX, u32(isVideo ? (t.width << 16) >>> 0 : 0), u32(isVideo ? (t.height << 16) >>> 0 : 0)),
    box('edts', full('elst', 0, 0, u32(1), u32(shown), u32(t.skip ?? 0), u32(0x10000))),
    box('mdia', full('mdhd', 0, 0, u32(0), u32(0), u32(t.scale), u32(length), u16(0x55c4), u16(0)),
      full('hdlr', 0, 0, u32(0), text(isVideo ? 'vide' : 'soun'), zeros(12), text(isVideo ? 'Picture' : 'Sound'), u8(0)),
      box('minf', isVideo ? full('vmhd', 0, 1, zeros(8)) : full('smhd', 0, 0, zeros(4)), box('dinf', full('dref', 0, 0, u32(1), full('url ', 0, 1))), stbl)));
}

/**
 * @param tracks [{ kind: 'video', width, height, scale, config, samples: [{ data, duration, key }] },
 *                { kind: 'audio', channels, scale (sample rate), bitrate, config, samples, skip (samples the coder adds at the start) }]
 */
export function writeMp4(tracks, { title = '', artist = '' } = {}) {
  const movie = 1000;
  // Sound and picture alternate in the file by time, so that it plays while it loads.
  const order = tracks.flatMap((t, i) => { let at = 0; return t.samples.map((s, j) => { const x = [at / t.scale, i, j]; at += s.duration; return x; }); }).sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const words = (key, value) => (value ? [box(key, box('data', u32(1), u32(0), new TextEncoder().encode(value)))] : []);
  const tags = [...words('\u00a9nam', title), ...words('\u00a9ART', artist)];
  const index = (offsets) => {
    const seconds = Math.max(...tracks.map((t) => Math.min((t.samples.reduce((s, x) => s + x.duration, 0) - (t.skip ?? 0)) / t.scale, t.seconds ?? Infinity)));
    return box('moov', full('mvhd', 0, 0, u32(0), u32(0), u32(movie), u32(Math.round(seconds * movie)), u32(0x10000), u16(0x100), zeros(10), MATRIX, zeros(24), u32(tracks.length + 1)),
      ...tracks.map((t, i) => track(i + 1, t, offsets[i], movie)),
      ...(tags.length ? [box('udta', full('meta', 0, 0, full('hdlr', 0, 0, u32(0), text('mdir'), text('appl'), zeros(8), u8(0)), box('ilst', ...tags)))] : []));
  };
  const head = box('ftyp', text('isom'), u32(0x200), text('isom'), text('iso2'), text('avc1'), text('mp41'));
  const size = index(tracks.map((t) => t.samples.map(() => 0))).length;
  const offsets = tracks.map((t) => new Array(t.samples.length));
  let at = head.length + size + 8;
  for (const [, i, j] of order) { offsets[i][j] = at; at += tracks[i].samples[j].data.length; }
  return join([head, index(offsets), u32(at - head.length - size), text('mdat'), ...order.map(([, i, j]) => tracks[i].samples[j].data)]);
}
