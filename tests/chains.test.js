// Effect chains and mixes carried from one track or song to another.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createDemo } from '../js/demo.js';
import { applyChain, applyMix, blend, chainOf, CHAINS, chainsFor, matchMix, mixOf, normalizeChains, normalizeMixes, pedals } from '../js/chains.js';
import { normalizeFx } from '../js/groups.js';
import { createEmptyProject, normalizeProject } from '../js/project.js';
import { KINDS } from '../js/tracks.js';

test('every chain is valid, lights some pedal and is meant for kinds that exist', () => {
  assert.equal(new Set(CHAINS.map((c) => c.id)).size, CHAINS.length);
  for (const c of CHAINS) {
    assert.deepEqual(normalizeFx(c.chain.fx), c.chain.fx, `${c.id} is inside its limits`);
    assert.ok(pedals(c.chain).length > 0, c.id);
    assert.ok(c.fits.some((k) => KINDS[k]), c.id);
  }
  assert.ok(chainsFor('bass')[0].fits.includes('bass'));
  assert.equal(chainsFor('bass').length, CHAINS.length);
});

test('a chain leaves the level and the place of the track alone', () => {
  const t = createDemo().tracks.find((x) => x.type === 'synth');
  const { volume, pan, duck } = t.mixer;
  applyChain(t, CHAINS[0].chain);
  assert.deepEqual([t.mixer.volume, t.mixer.pan, t.mixer.duck], [volume, pan, duck]);
  assert.deepEqual(chainOf(t), CHAINS[0].chain);
});

test('the amount goes from nothing to the whole chain, and what was off starts from doing nothing', () => {
  const none = chainOf(createEmptyProject().tracks[0]);
  none.mixer = { low: 0, mid: 0, high: 0, reverb: 0, delay: 0 };
  const dive = CHAINS.find((c) => c.id === 'dive').chain;
  const firm = CHAINS.find((c) => c.id === 'firm').chain;
  assert.deepEqual(blend(none, dive, 0), none);
  assert.deepEqual(blend(none, dive, 1), dive);
  const little = blend(none, dive, 0.02);
  assert.equal(little.fx.filterType, 'lowpass');
  assert.ok(little.fx.filterFreq > 15000);
  const squeeze = blend(none, firm, 0.01).fx;
  assert.ok(squeeze.compRatio < 1.1 && squeeze.compMakeup < 0.1);
  assert.deepEqual(normalizeFx(blend(firm, dive, 0.5).fx), blend(firm, dive, 0.5).fx);
});

test('a kept mix finds its tracks in another song and does not touch the notes', () => {
  const from = createDemo();
  from.tracks[0].mixer.volume = 0.33;
  from.tracks[0].fx.drive = 0.4;
  from.master.push = 5;
  const [mix] = normalizeMixes(JSON.parse(JSON.stringify([mixOf(from, 'La buena')])));
  const to = createDemo();
  const notes = JSON.stringify(to.patterns);
  const pairs = matchMix(mix, to);
  assert.equal(pairs.size, to.tracks.length);
  assert.equal(new Set(pairs.values()).size, pairs.size, 'no strip is used twice');
  applyMix(to, mix, pairs, { master: false });
  assert.equal(to.tracks[0].mixer.volume, 0.33);
  assert.equal(to.tracks[0].fx.drive, 0.4);
  assert.notEqual(to.master.push, 5);
  applyMix(to, mix, pairs);
  assert.equal(to.master.push, 5);
  assert.equal(JSON.stringify(to.patterns), notes);
  assert.deepEqual(normalizeProject(JSON.parse(JSON.stringify(to))).tracks[0].fx, to.tracks[0].fx);
});

test('kept chains survive storage and rubbish is dropped', () => {
  const mine = { id: 'n1', name: 'Mía', from: 'Bajo', chain: CHAINS[3].chain };
  assert.deepEqual(normalizeChains(JSON.parse(JSON.stringify([mine, null, { name: 'x' }, { name: ' ', chain: {} }]))), [mine]);
  assert.deepEqual(normalizeChains('no'), []);
  assert.deepEqual(normalizeMixes([{ name: 'x', tracks: [] }]), []);
});
