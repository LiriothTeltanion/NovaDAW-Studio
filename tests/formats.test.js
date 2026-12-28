// Sound files in and out: studio formats unpacked by hand, notes inside loops, and the app's own MP3 and AIFF.
import assert from 'node:assert/strict';
import test from 'node:test';
import { isSoundFile, soundNotes, unpack, whyNot } from '../js/audio/decode.js';
import { depthsFor, encodeAiff, FORMATS } from '../js/audio/formats.js';
import { encodeMp3 } from '../js/audio/mp3.js';
import { BOOKS, QUADS } from '../js/audio/mp3-tables.js';
import { encodeWav, encodeWavFloat } from '../js/audio/wav.js';
import { tagAudio } from '../js/cover/tags.js';

const RATE = 44100;
const tone = (n, hz = 440, level = 0.5) => Float32Array.from({ length: n }, (_, i) => level * Math.sin((2 * Math.PI * hz * i) / RATE));
const near = (a, b, most) => { assert.equal(a.length, b.length); for (let i = 0; i < a.length; i += 7) assert.ok(Math.abs(a[i] - b[i]) <= most, `${i}: ${a[i]} ${b[i]}`); };
const bytesOf = (...parts) => Uint8Array.from(parts.flatMap((p) => (typeof p === 'string' ? Array.from(p, (c) => c.charCodeAt(0)) : [...p])));
const be = (n, v) => Array.from({ length: n }, (_, i) => Math.floor(v / 2 ** (8 * (n - 1 - i))) & 255);
const le = (n, v) => be(n, v).reverse();
const f64 = (v) => { const d = new DataView(new ArrayBuffer(8)); d.setFloat64(0, v); return [...new Uint8Array(d.buffer)]; };
const pcm16 = (x, order) => Array.from(x, (v) => order(2, (Math.round(v * 32767) + 65536) % 65536)).flat();

test('an AIFF comes back as it went out, at 16 and 24 bits', () => {
  const [l, r] = [tone(1000), tone(1000, 880, 0.2)];
  for (const [bitDepth, most] of [[16, 1 / 30000], [24, 1 / 8000000]]) {
    const out = unpack(encodeAiff([l, r], RATE, { bitDepth }));
    assert.equal(out.rate, RATE);
    near(out.channels[0], l, most);
    near(out.channels[1], r, most);
  }
  assert.equal(unpack(encodeAiff([l], 48000)).rate, 48000);
  // The tag with the title goes in a box of its own and the sound stays whole.
  near(unpack(tagAudio(encodeAiff([l], RATE), { title: 'Canción', artist: 'Yo' })).channels[0], l, 1 / 8000000);
});

test('Logic and old Mac loops: AIFC little endian, CAF and AU', () => {
  const x = tone(500);
  const aifc = bytesOf('FORM', be(4, 0), 'AIFC', 'COMM', be(4, 24), be(2, 1), be(4, 500), be(2, 16), [0x40, 0x0e, 0xac, 0x44, 0, 0, 0, 0, 0, 0], 'sowt', [0, 0], 'SSND', be(4, 1008), be(8, 0), pcm16(x, le));
  assert.equal(unpack(aifc).rate, RATE);
  near(unpack(aifc).channels[0], x, 1 / 30000);
  const caf = bytesOf('caff', be(4, 0x10000), 'desc', be(8, 32), f64(RATE), 'lpcm', be(4, 2), be(4, 2), be(4, 1), be(4, 1), be(4, 16), 'data', be(4, 0xffffffff), be(4, 0xffffffff), be(4, 0), pcm16(x, le));
  near(unpack(caf).channels[0], x, 1 / 30000);
  const au = bytesOf('.snd', be(4, 24), be(4, 1000), be(4, 3), be(4, RATE), be(4, 1), pcm16(x, be));
  near(unpack(au).channels[0], x, 1 / 30000);
});

test('long WAV files: RF64 and Wave64', () => {
  const x = tone(500);
  const fmt = [...le(2, 1), ...le(2, 1), ...le(4, RATE), ...le(4, RATE * 2), ...le(2, 2), ...le(2, 16)];
  const rf64 = bytesOf('RF64', le(4, 0xffffffff), 'WAVE', 'ds64', le(4, 28), le(8, 1100), le(8, 1000), le(8, 500), le(4, 0), 'fmt ', le(4, 16), fmt, 'data', le(4, 0xffffffff), pcm16(x, le));
  near(unpack(rf64).channels[0], x, 1 / 30000);
  const id = (s) => [...bytesOf(s), ...Array(12).fill(0)];
  const w64 = bytesOf(id('riff'), le(8, 1200), id('wave'), id('fmt '), le(8, 40), fmt, id('data'), le(8, 1024), pcm16(x, le));
  near(unpack(w64).channels[0], x, 1 / 30000);
});

test('a plain WAV is left to the browser', () => assert.equal(unpack(new Uint8Array(encodeWav([tone(200)], RATE))), null));

test('loops tell their tempo, their note and their marks', () => {
  const wav = new Uint8Array(encodeWavFloat([tone(RATE * 2)], RATE));
  const acid = bytesOf('acid', le(4, 24), le(4, 2), le(2, 45), le(2, 0), le(4, 0), le(4, 4), le(2, 4), le(2, 4), [0, 0, 0xf0, 0x42]);
  const cue = bytesOf('cue ', le(4, 28), le(4, 1), le(4, 1), le(4, 0), 'data', le(4, 0), le(4, 0), le(4, RATE));
  assert.deepEqual(soundNotes(bytesOf(wav, acid, cue)), { bpm: 120, root: 45, marks: [1] });
  // Without a written tempo, its beats and its length say it.
  acid.set([0, 0, 0, 0], 28);
  assert.equal(soundNotes(bytesOf(wav, acid)).bpm, 120);
  assert.deepEqual(soundNotes(wav), {});
  assert.deepEqual(soundNotes(bytesOf('RIFF', [1, 2, 3])), {});
});

test('what cannot be read says what it is and what to do', () => {
  assert.match(whyNot(bytesOf([0x30, 0x26, 0xb2, 0x75], Array(40).fill(0))), /WMA/);
  assert.match(whyNot(bytesOf('wvpk', Array(40).fill(0))), /FLAC/);
  assert.match(whyNot(bytesOf(be(4, 24), 'ftypM4A ', Array(40).fill(0), 'alac')), /Apple Lossless/);
  assert.match(whyNot(bytesOf(be(4, 24), 'ftypM4P ', Array(40).fill(0), 'drms')), /protegido/);
  assert.match(whyNot(bytesOf('MThd', Array(40).fill(0))), /MIDI/);
  assert.match(whyNot(bytesOf(Array(64).fill(7))), /WAV, AIFF, FLAC/);
});

test('file dialogs know a sound by its name or its type', () => {
  for (const name of ['a.WAV', 'b.aiff', 'c.caf', 'd.mov', 'e.opus', 'f.w64']) assert.ok(isSoundFile({ name, type: '' }), name);
  assert.ok(isSoundFile({ name: 'x', type: 'audio/mpeg' }));
  assert.ok(!isSoundFile({ name: 'song.mid', type: 'audio/midi' }));
  assert.ok(!isSoundFile({ name: 'song.flp', type: '' }));
});

test('every format has its choices', () => {
  assert.deepEqual(FORMATS.map(([id]) => id), ['wav', 'flac', 'aiff', 'mp3', 'light']);
  assert.ok(depthsFor('wav').some(([b]) => b === 32));
  assert.ok(!depthsFor('flac').some(([b]) => b === 32));
});

// ---------- MP3 ----------

test('the code books of the MP3 are complete and no code starts another', () => {
  for (const [id, [size, lens, values]] of Object.entries(BOOKS)) {
    const codes = values.split(' ').map((v, i) => parseInt(v, 36).toString(2).padStart(parseInt(lens[i], 36), '0'));
    assert.equal(codes.length, size * size, id);
    assert.equal(codes.reduce((s, c) => s + 2 ** -c.length, 0), 1, id);
    const sorted = [...codes].sort();
    assert.ok(sorted.every((c, i) => !i || !c.startsWith(sorted[i - 1])), id);
  }
  assert.equal(QUADS.reduce((s, c) => s + 2 ** -c.length, 0), 1);
});

/** Walk the frames as a player does: every header in its place and no granule reading past what was sent. */
function walk(bytes) {
  const kbps = [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320];
  const frames = [];
  for (let at = 0; at < bytes.length;) {
    assert.equal((bytes[at] << 8) | bytes[at + 1], 0xfffb, `frame ${frames.length}`);
    const rate = [44100, 48000][(bytes[at + 2] >> 2) & 3];
    const size = Math.floor((144000 * kbps[bytes[at + 2] >> 4]) / rate) + ((bytes[at + 2] >> 1) & 1);
    const mono = bytes[at + 3] >> 6 === 3;
    const bit = (p, n) => { let v = 0; for (let i = 0; i < n; i++) v = v * 2 + ((bytes[at + 4 + ((p + i) >> 3)] >> (7 - ((p + i) & 7))) & 1); return v; };
    const head = mono ? 18 : 20;
    const parts = Array.from({ length: mono ? 2 : 4 }, (_, i) => bit(head + i * 59, 12));
    frames.push({ size, rate, back: bit(0, 9), bits: parts.reduce((a, b) => a + b, 0), room: size - 4 - (mono ? 17 : 32) });
    at += size;
  }
  return frames;
}

test('an MP3 is a chain of whole frames that never ask for bits that were not sent', async () => {
  let seed = 3;
  const noise = () => { seed = (seed * 16807) % 2147483647; return seed / 1073741823.5 - 1; };
  // Silence, a blow, a tone and noise: every kind of block.
  const x = Float32Array.from({ length: RATE }, (_, i) => (i < 8000 ? 0 : i < 9000 ? noise() * 0.9 : 0.4 * Math.sin(i * 0.05) + (i > 30000 ? noise() * 0.3 : 0)));
  for (const [channels, rate, kbps] of [[[x, x.map((v) => -v)], 44100, 320], [[x], 48000, 128], [[x, x], 48000, 192]]) {
    const frames = walk(await encodeMp3(channels, rate, { kbps }));
    assert.equal(frames.length, 1 + Math.ceil((RATE + 1105 + 576) / 1152));
    let sent = 0;
    let from = 0;
    for (const f of frames.slice(1)) {
      const start = sent - f.back;
      assert.ok(start >= from, 'the bits of a frame start after the ones of the last');
      from = start + Math.ceil(f.bits / 8);
      sent += f.room;
      assert.ok(from <= sent, 'and end inside it');
    }
    const real = (frames.reduce((n, f) => n + f.size, 0) * 8 * rate) / (frames.length * 1152) / 1000;
    assert.ok(Math.abs(real - kbps) < 1, `${real}`);
  }
});

test('an MP3 of nothing is still an MP3, and odd rates say so', async () => {
  assert.ok(walk(await encodeMp3([new Float32Array(3000)], 48000, { kbps: 192 })).length > 2);
  await assert.rejects(encodeMp3([new Float32Array(100)], 22050), /44,1/);
});
