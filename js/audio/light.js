// A small file to send by message: the browser's own encoder (AAC, or Opus where there is no AAC) and the box around it.
import { comments } from './flac.js';

const KBPS = 192;
const text = (s) => Array.from(s, (c) => c.charCodeAt(0));
const be = (n, v) => Array.from({ length: n }, (_, i) => Math.floor(v / 2 ** (8 * (n - 1 - i))) & 255);
const le = (n, v) => be(n, v).reverse();
const join = (parts) => { const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0)); let at = 0; for (const p of parts) { out.set(p, at); at += p.length; } return out; };

// ---------- MP4 ----------
const box = (name, ...parts) => { const body = join(parts); return join([be(4, body.length + 8), text(name), body]); };
const full = (name, flags, ...parts) => box(name, be(4, flags), ...parts);
const tag = (id, ...parts) => { const body = join(parts); return join([[id, 0x80, 0x80, 0x80, body.length], body]); };
const MATRIX = [1, 0, 0, 0, 1, 0, 0, 0, 0x4000].flatMap((v, i) => be(4, i === 8 ? 0x40000000 : v * 65536));

/** @param packets [{ data, samples }…] AAC frames in order; @param config AudioSpecificConfig */
export function mp4(packets, { config, sampleRate, channels, title = '', artist = '', picture = null, kbps = KBPS, length = null }) {
  const samples = packets.reduce((n, p) => n + p.samples, 0);
  const heard = Math.min(length ?? samples, samples); // the last frame is filled up with silence
  const sizes = packets.map((p) => p.data.length);
  const runs = [];
  for (const p of packets) if (runs.at(-1)?.[1] === p.samples) runs.at(-1)[0]++; else runs.push([1, p.samples]);
  const esds = full('esds', 0, tag(3, be(2, 1), [0], tag(4, [0x40, 0x15], be(3, 6144), be(4, kbps * 1000), be(4, kbps * 1000), tag(5, config)), tag(6, [2])));
  const sound = box('mp4a', be(6, 0), be(2, 1), be(8, 0), be(2, channels), be(2, 16), be(4, 0), be(2, sampleRate), be(2, 0), esds);
  const ftyp = box('ftyp', text('M4A '), be(4, 0), text('M4A mp42isom'));
  // Title, artist and picture, where phones and players look for them (1 is text, 13 is JPEG).
  const note = (id, kind, bytes) => box(id, box('data', be(4, kind), be(4, 0), bytes));
  const notes = [['\u00a9nam', title], ['\u00a9ART', artist]].filter(([, words]) => words).map(([id, words]) => note(id, 1, new TextEncoder().encode(words)));
  if (picture) notes.push(note('covr', 13, picture));
  const moov = (offset) => box('moov',
    full('mvhd', 0, be(8, 0), be(4, sampleRate), be(4, heard), be(4, 0x10000), be(2, 0x100), be(10, 0), MATRIX, be(24, 0), be(4, 2)),
    box('trak',
      full('tkhd', 7, be(8, 0), be(4, 1), be(4, 0), be(4, heard), be(8, 0), be(4, 0), be(2, 0x100), be(2, 0), MATRIX, be(8, 0)),
      box('edts', full('elst', 0, be(4, 1), be(4, heard), be(4, 0), be(4, 0x10000))),
      box('mdia',
        full('mdhd', 0, be(8, 0), be(4, sampleRate), be(4, samples), be(2, 0x55c4), be(2, 0)),
        full('hdlr', 0, be(4, 0), text('soun'), be(12, 0), text('Audio'), [0]),
        box('minf', full('smhd', 0, be(4, 0)), box('dinf', full('dref', 0, be(4, 1), full('url ', 1))),
          box('stbl', full('stsd', 0, be(4, 1), sound),
            full('stts', 0, be(4, runs.length), ...runs.map(([n, d]) => [...be(4, n), ...be(4, d)])),
            full('stsc', 0, be(4, 1), be(4, 1), be(4, packets.length), be(4, 1)),
            full('stsz', 0, be(4, 0), be(4, packets.length), sizes.flatMap((n) => be(4, n))),
            full('stco', 0, be(4, 1), be(4, offset)))))),
    notes.length ? box('udta', full('meta', 0, full('hdlr', 0, be(4, 0), text('mdirappl'), be(9, 0)), box('ilst', ...notes))) : []);
  const head = moov(0).length + ftyp.length + 8;
  return join([ftyp, moov(head), be(4, sizes.reduce((a, b) => a + b, 8)), text('mdat'), ...packets.map((p) => p.data)]);
}

// ---------- Ogg ----------
const CRC = Uint32Array.from({ length: 256 }, (_, i) => { let c = i << 24; for (let k = 0; k < 8; k++) c = (c << 1) ^ (c & 0x80000000 ? 0x04c11db7 : 0); return c >>> 0; });
function page(kind, granule, index, bodies) {
  const laces = bodies.flatMap((b) => [...new Array(Math.floor(b.length / 255)).fill(255), b.length % 255]);
  const out = join([text('OggS'), [0, kind], le(8, granule), le(4, 0x4e4f5641), le(4, index), be(4, 0), [laces.length], laces, ...bodies]);
  let crc = 0;
  for (const b of out) crc = ((crc << 8) ^ CRC[((crc >>> 24) ^ b) & 255]) >>> 0;
  out.set(le(4, crc), 22);
  return out;
}
/** @param packets [{ data, samples }…] Opus frames at 48 kHz; the last page says where the song really ends */
export function ogg(packets, { channels, total, title = '', skip = 312 }) {
  const pages = [page(2, 0, 0, [join([text('OpusHead'), [1, channels], le(2, skip), le(4, 48000), le(2, 0), [0]])]), page(0, 0, 1, [join([text('OpusTags'), comments([['TITLE', title]])])])];
  let at = 0;
  let held = [];
  let laces = 0;
  packets.forEach((p, i) => {
    held.push(p.data);
    laces += Math.floor(p.data.length / 255) + 1;
    at += p.samples;
    const last = i === packets.length - 1;
    if (!last && held.length < 50 && laces + Math.floor(packets[i + 1].data.length / 255) + 1 <= 255) return;
    pages.push(page(last ? 4 : 0, last ? Math.min(at, total + skip) : at, pages.length, held));
    held = [];
    laces = 0;
  });
  return join(pages);
}

// ---------- the encoder ----------
const KINDS = [
  { codec: 'mp4a.40.2', ext: 'm4a', type: 'audio/mp4', name: 'AAC', extra: { aac: { format: 'aac' } } },
  { codec: 'opus', ext: 'ogg', type: 'audio/ogg', name: 'Opus', extra: { opus: { format: 'opus' } } },
];
/** What this browser can write, or null: { codec, ext, type, name }. */
export async function lightKind(channels = 2, sampleRate = 48000) {
  if (typeof AudioEncoder === 'undefined') return null;
  for (const kind of KINDS) {
    const ask = { codec: kind.codec, sampleRate, numberOfChannels: channels, bitrate: KBPS * 1000, ...kind.extra };
    if ((await AudioEncoder.isConfigSupported(ask).catch(() => null))?.supported) return { ...kind, ask };
  }
  return null;
}

/** Encode planar channels. @returns {{ bytes, ext, type, name }} */
export async function encodeLight(channels, sampleRate, { title = '', artist = '', picture = null, onProgress } = {}) {
  const kind = await lightKind(channels.length, sampleRate);
  if (!kind) throw new Error('este navegador no sabe crear archivos ligeros. Usa FLAC o WAV, o abre la app en Chrome o Edge');
  const total = channels[0].length;
  const packets = [];
  let config = null;
  let failed = null;
  const encoder = new AudioEncoder({
    output(chunk, meta) {
      const data = new Uint8Array(chunk.byteLength);
      chunk.copyTo(data);
      packets.push({ data, samples: Math.round(((chunk.duration ?? 0) * sampleRate) / 1e6) || (kind.ext === 'm4a' ? 1024 : 960) });
      if (meta?.decoderConfig?.description) config ??= new Uint8Array(ArrayBuffer.isView(meta.decoderConfig.description) ? meta.decoderConfig.description.buffer : meta.decoderConfig.description).slice();
    },
    error(e) { failed = e; },
  });
  encoder.configure(kind.ask);
  // The top of the mix is trimmed a hair: a lossy copy peaks a little over the original.
  let peak = 0;
  for (const x of channels) for (let i = 0; i < total; i++) { const v = Math.abs(x[i]); if (v > peak) peak = v; }
  const gain = peak > 0.89 ? 0.89 / peak : 1;
  const size = 9600;
  for (let at = 0; at < total && !failed; at += size) {
    const n = Math.min(size, total - at);
    const data = new Float32Array(n * channels.length);
    channels.forEach((x, c) => { for (let i = 0; i < n; i++) data[c * n + i] = x[at + i] * gain; });
    const frame = new AudioData({ format: 'f32-planar', sampleRate, numberOfFrames: n, numberOfChannels: channels.length, timestamp: Math.round((at / sampleRate) * 1e6), data });
    encoder.encode(frame);
    frame.close();
    while (encoder.encodeQueueSize > 40) await new Promise((done) => setTimeout(done, 4));
    onProgress?.(at / total);
  }
  if (!failed) await encoder.flush().catch((e) => { failed = e; });
  if (encoder.state !== 'closed') encoder.close();
  if (failed) throw new Error(`el navegador no pudo comprimir el audio (${failed.message})`);
  // Some encoders answer in ADTS or without telling their setup: the usual one for AAC-LC says the same.
  const rate = [96000, 88200, 64000, 48000, 44100, 32000, 24000, 22050].indexOf(sampleRate);
  config ??= Uint8Array.from([(2 << 3) | (rate >> 1), ((rate & 1) << 7) | (channels.length << 3)]);
  const bytes = kind.ext === 'm4a'
    ? mp4(packets, { config, sampleRate, channels: channels.length, title, artist, picture, length: total })
    : ogg(packets, { channels: channels.length, total, title });
  return { bytes, ext: kind.ext, type: kind.type, name: kind.name, turnedDown: gain < 1 ? 20 * Math.log10(gain) : 0 };
}
