// The boxes around a compressed song: sizes, order and the words a player looks for.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mp4, ogg } from '../js/audio/light.js';

const packets = Array.from({ length: 120 }, (_, i) => ({ data: new Uint8Array(200 + (i % 90)).fill(i), samples: 1024 }));
const name = (b, at) => String.fromCharCode(...b.slice(at, at + 4));
function boxes(b, from = 0, to = b.length) {
  const view = new DataView(b.buffer, b.byteOffset);
  const out = [];
  for (let at = from; at < to;) { const size = view.getUint32(at); assert.ok(size >= 8 && at + size <= to, `${name(b, at + 4)} fits`); out.push({ name: name(b, at + 4), from: at + 8, to: at + size }); at += size; }
  return out;
}

test('an MP4 file holds its boxes, and the audio starts where the table says', () => {
  const b = mp4(packets, { config: [0x11, 0x90], sampleRate: 48000, channels: 2, title: 'Canción', length: 119 * 1024 + 7 });
  const top = boxes(b);
  assert.deepEqual(top.map((x) => x.name), ['ftyp', 'moov', 'mdat']);
  const down = (parent, id) => boxes(b, parent.from, parent.to).find((x) => x.name === id);
  const table = ['trak', 'mdia', 'minf', 'stbl'].reduce(down, top[1]);
  const view = new DataView(b.buffer);
  assert.equal(view.getUint32(down(table, 'stco').from + 8), top[2].from);
  assert.equal(view.getUint32(down(table, 'stsz').from + 8), 120);
  assert.equal(top[2].to - top[2].from, packets.reduce((n, p) => n + p.data.length, 0));
  assert.equal(view.getUint32(down(top[1], 'mvhd').from + 16), 119 * 1024 + 7);
});

test('an Ogg file is a chain of whole pages that ends with the song', () => {
  const b = ogg(packets.map((p) => ({ ...p, samples: 960 })), { channels: 2, total: 100000, title: 'Canción' });
  let at = 0;
  let pages = 0;
  let last = null;
  let audio = 0;
  while (at < b.length) {
    assert.equal(name(b, at), 'OggS');
    const count = b[at + 26];
    const size = b.slice(at + 27, at + 27 + count).reduce((s, v) => s + v, 0);
    last = { kind: b[at + 5], granule: new DataView(b.buffer).getUint32(at + 6, true) };
    if (pages > 1) audio += size;
    at += 27 + count + size;
    pages++;
  }
  assert.equal(at, b.length);
  assert.equal(audio, packets.reduce((n, p) => n + p.data.length, 0));
  assert.deepEqual(last, { kind: 4, granule: 100312 });
});
