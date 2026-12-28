// Title, artist and picture inside a sound file. WAV and MP3 share the ID3v2 tag; FLAC has blocks of its own.
const utf8 = new TextEncoder();
const join = (...parts) => {
  const out = new Uint8Array(parts.reduce((n, x) => n + x.length, 0));
  let at = 0;
  for (const x of parts) { out.set(x, at); at += x.length; }
  return out;
};
const ascii = (s) => Uint8Array.from(s, (c) => c.charCodeAt(0));
const be32 = (n) => Uint8Array.of(n >>> 24, (n >>> 16) & 255, (n >>> 8) & 255, n & 255);
const le32 = (n) => Uint8Array.of(n & 255, (n >>> 8) & 255, (n >>> 16) & 255, n >>> 24);
const synchsafe = (n) => Uint8Array.of((n >>> 21) & 127, (n >>> 14) & 127, (n >>> 7) & 127, n & 127);

const isPng = (b) => b[0] === 0x89 && b[1] === 0x50;
export const imageType = (bytes) => (isPng(bytes) ? 'image/png' : 'image/jpeg');
/** Width and height read from the file itself. */
export function imageSize(b) {
  const at16 = (i) => (b[i] << 8) | b[i + 1];
  if (isPng(b)) return [(at16(16) << 16) | at16(18), (at16(20) << 16) | at16(22)];
  for (let i = 2; i < b.length - 9; i += 2 + at16(i + 2)) {
    if (b[i] !== 0xff) break;
    if (b[i + 1] >= 0xc0 && b[i + 1] <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(b[i + 1])) return [at16(i + 7), at16(i + 5)];
  }
  return [0, 0];
}

const FIELDS = { title: 'TIT2', artist: 'TPE1', album: 'TALB', bpm: 'TBPM', key: 'TKEY', genre: 'TCON' };
const VORBIS = { title: 'TITLE', artist: 'ARTIST', album: 'ALBUM', bpm: 'BPM', key: 'INITIALKEY', genre: 'GENRE' };

/** ID3v2.4 tag. Text goes as UTF-8, so Spanish and Hebrew survive. */
export function id3(tags) {
  const frame = (id, body) => join(ascii(id), synchsafe(body.length), Uint8Array.of(0, 0), body);
  const frames = Object.entries(FIELDS).filter(([k]) => tags[k]).map(([k, id]) => frame(id, join(Uint8Array.of(3), utf8.encode(String(tags[k])))));
  if (tags.picture) frames.push(frame('APIC', join(Uint8Array.of(3), ascii(imageType(tags.picture)), Uint8Array.of(0, 3, 0), tags.picture)));
  const body = join(...frames);
  return join(ascii('ID3'), Uint8Array.of(4, 0, 0), synchsafe(body.length), body);
}

function tagWav(bytes, tags) {
  const tag = id3(tags);
  const pad = new Uint8Array(tag.length % 2);
  const out = join(bytes, new Uint8Array(bytes.length % 2), ascii('id3 '), le32(tag.length), tag, pad);
  out.set(le32(out.length - 8), 4);
  return out;
}

function tagAiff(bytes, tags) {
  const tag = id3(tags);
  const out = join(bytes, ascii('ID3 '), be32(tag.length), tag, new Uint8Array(tag.length % 2));
  out.set(be32(out.length - 8), 4);
  return out;
}

function tagMp3(bytes, tags) {
  let from = 0;
  if (bytes[0] === 0x49 && bytes[1] === 0x44 && bytes[2] === 0x33) from = 10 + ((bytes[6] << 21) | (bytes[7] << 14) | (bytes[8] << 7) | bytes[9]) + (bytes[5] & 16 ? 10 : 0);
  return join(id3(tags), bytes.subarray(from));
}

function tagFlac(bytes, tags) {
  const kept = [];
  let at = 4;
  for (let last = false; !last && at < bytes.length;) {
    last = (bytes[at] & 128) !== 0;
    const type = bytes[at] & 127;
    const size = (bytes[at + 1] << 16) | (bytes[at + 2] << 8) | bytes[at + 3];
    // Old comments and pictures give way to the new ones, and padding is not needed.
    if (![1, 4, 6].includes(type)) kept.push([type, bytes.subarray(at + 4, at + 4 + size)]);
    at += 4 + size;
  }
  const line = (s) => { const b = utf8.encode(s); return join(le32(b.length), b); };
  const notes = Object.entries(VORBIS).filter(([k]) => tags[k]).map(([k, name]) => line(`${name}=${tags[k]}`));
  kept.push([4, join(line('Nova DAW'), le32(notes.length), ...notes)]);
  if (tags.picture) {
    const mime = ascii(imageType(tags.picture));
    const [w, h] = imageSize(tags.picture);
    const block = join(be32(3), be32(mime.length), mime, be32(0), be32(w), be32(h), be32(24), be32(0), be32(tags.picture.length), tags.picture);
    if (block.length < 1 << 24) kept.push([6, block]);
  }
  return join(ascii('fLaC'), ...kept.flatMap(([type, body], i) => [Uint8Array.of(type | (i === kept.length - 1 ? 128 : 0), body.length >> 16, (body.length >> 8) & 255, body.length & 255), body]), bytes.subarray(at));
}

/** The same sound with its tags. A format it does not know comes back untouched. */
export function tagAudio(data, tags) {
  const bytes = data instanceof Uint8Array ? data : new Uint8Array(data);
  const head = String.fromCharCode(...bytes.subarray(0, 4));
  if (head === 'RIFF') return tagWav(bytes, tags);
  if (head === 'fLaC') return tagFlac(bytes, tags);
  if (head === 'FORM') return tagAiff(bytes, tags);
  if (head.startsWith('ID3') || (bytes[0] === 0xff && (bytes[1] & 0xe0) === 0xe0)) return tagMp3(bytes, tags);
  return bytes;
}
