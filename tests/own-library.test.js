import assert from 'node:assert/strict';
import test from 'node:test';
import { noteOfName, zonesFromNames, zonesFromSfz } from '../js/library/own.js';
import { zonesFor } from '../js/library/bank.js';
import { readSfz } from '../js/library/sfz.js';

test('the note, strength and take are read from a file name', () => {
  assert.deepEqual(noteOfName('Flute_A#4_mf_rr2.wav'), { key: 70, layer: 4, take: 2 });
  assert.deepEqual(noteOfName('cello C2.flac'), { key: 36, layer: null, take: 0 });
  assert.deepEqual(noteOfName('pad-060.wav'), { key: 60, layer: null, take: 0 });
  assert.equal(noteOfName('readme.wav'), null);
});

test('loose recordings cover the whole keyboard', () => {
  const zones = zonesFromNames(['x/Gtr_C3_p.wav', 'x/Gtr_C3_f.wav', 'x/Gtr_C4.wav']);
  assert.equal(zonesFor(zones, { art: 'normal', midi: 40, vel: 0.2 })[0].f, 'x/Gtr_C3_p.wav');
  assert.equal(zonesFor(zones, { art: 'normal', midi: 40, vel: 0.9 })[0].f, 'x/Gtr_C3_f.wav');
  assert.equal(zonesFor(zones, { art: 'normal', midi: 100, vel: 0.9 })[0].f, 'x/Gtr_C4.wav');
});

test('an SFZ becomes zones with strengths and takes', async () => {
  const text = '<group> lovel=0 hivel=63\n<region> sample=a.wav key=60 seq_length=2 seq_position=1\n<region> sample=b.wav key=60 seq_length=2 seq_position=2\n<group> lovel=64 hivel=127\n<region> sample=c d.wav lokey=58 hikey=62 pitch_keycenter=60';
  const zones = zonesFromSfz(await readSfz('lib/x.sfz', async () => text));
  assert.equal(zonesFor(zones, { art: 'normal', midi: 60, vel: 0.3 }).length, 2);
  assert.equal(zonesFor(zones, { art: 'normal', midi: 61, vel: 0.9 })[0].f, 'lib/c d.wav');
  assert.equal(zonesFor(zones, { art: 'normal', midi: 60, vel: 0.502 }).length > 0, true);
});
