// Sound files in and out: studio formats unpacked by hand, notes inside loops, and the app's own MP3 and AIFF.
import assert from 'node:assert/strict';
import test from 'node:test';
import { isSoundFile, soundNotes, unpack, whyNot } from '../js/audio/decode.js';
import { depthsFor, encodeAiff, FORMATS } from '../js/audio/formats.js';
import { encodeMp3 } from '../js/audio/mp3.js';
import { BOOKS, QUADS } from '../js/audio/mp3-tables.js';
import { encodeWav, encodeWavFloat } from '../js/audio/wav.js';
import { decodeAdpcm, decodeLossless, losslessTrack } from '../js/audio/packed.js';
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

// 1500 samples of two waves, packed as Apple Lossless; the formula below made them.
const LOSSLESS = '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';
test('Apple Lossless comes back sample by sample', () => {
  const { rate, channels: [l, r] } = decodeLossless(losslessTrack(Uint8Array.from(atob(LOSSLESS), (c) => c.charCodeAt(0))));
  assert.equal(rate, 44100);
  assert.equal(l.length, 1500);
  for (let i = 0; i < 1500; i++) {
    assert.ok(Math.abs(l[i] * 32768 - (9000 * Math.sin(i / 9) + 3000 * Math.sin(i / 2.3))) <= 0.51, `left ${i}`);
    assert.ok(Math.abs(r[i] * 32768 - 7000 * Math.sin(i / 11)) <= 0.51, `right ${i}`);
  }
  assert.equal(losslessTrack(bytesOf(be(4, 8), 'ftyp', be(8, 0))), null);
});

test('the ADPCM of old loops: steps grow and shrink as the standard says', () => {
  const view = (b) => new DataView(Uint8Array.from(b).buffer);
  // IMA: starts at 100, then +7 of step 7 (bits 4+2+1+step/8), and silence.
  const ima = decodeAdpcm(view([...le(2, 100), 0, 0, 0x07, 0, 0, 0]), 0, 8, { code: 17, channels: 1, block: 8 })[0];
  assert.deepEqual(Array.from(ima.slice(0, 3), (v) => Math.round(v * 32768)), [100, 111, 113]);
  // Microsoft: plan 0 repeats the last sample; a nibble of 1 adds one step of 16.
  const ms = decodeAdpcm(view([0, ...le(2, 16), ...le(2, 200), ...le(2, 100), 0x10]), 0, 8, { code: 2, channels: 1, block: 8 })[0];
  assert.deepEqual(Array.from(ms, (v) => Math.round(v * 32768)), [100, 200, 216, 216]);
});
