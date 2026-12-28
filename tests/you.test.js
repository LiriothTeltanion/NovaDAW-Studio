import assert from 'node:assert/strict';
import test from 'node:test';
import { ANY_KEYBOARD, connectedName, deviceKey, deviceName, keyboardTitle, skipStage, startTour, TOUR, tourDone, tourStep, tourTarget } from '../js/keyboards.js';
import { CATALOG } from '../js/library/bank.js';
import { STYLES } from '../js/styles.js';
import { byTaste, emptyProfile, firstPart, firstPlayer, hasProfile, readProfile } from '../js/you.js';

test('a keyboard has no brand until its port says one', () => {
  assert.equal(connectedName([]), '');
  assert.equal(keyboardTitle(''), ANY_KEYBOARD);
  assert.doesNotMatch(ANY_KEYBOARD, /arturia|keylab/i);
  assert.equal(deviceName('MIDIIN2 (KeyLab mkII 61)'), 'KeyLab mkII 61');
  assert.equal(deviceName('2- Launchkey 49 MIDI 1'), 'Launchkey 49');
  assert.equal(deviceName('MIDI'), 'MIDI');
  assert.equal(deviceKey('2- Launchkey 49'), deviceKey('Launchkey 49'));
  assert.equal(connectedName([{ name: 'Launchkey 49', active: false }, { name: 'MPK mini 3', active: true }]), 'MPK mini 3');
});

test('the tour gives each new control the next job and refuses repeats and buttons among knobs', () => {
  let tour = startTour();
  assert.equal(tourTarget(tour), 'slot:1');
  assert.equal(tourStep(tour, { source: 'pad36', button: true }), null);
  let r = tourStep(tour, { source: 'cc20', button: false });
  assert.deepEqual(r.learned, { source: 'cc20', target: 'slot:1' });
  assert.equal(tourStep(r.tour, { source: 'cc20', button: false }), null);
  tour = skipStage(r.tour);
  assert.equal(tourTarget(tour), 'strip:1');
  for (let i = 0; i < 9; i++) { r = tourStep(tour, { source: `cc${40 + i}`, button: false }); tour = r.tour; }
  assert.equal(r.learned.target, 'master');
  assert.equal(TOUR[tour.stage].kind, 'press');
  for (const s of ['cc1b', 'cc2b', 'cc3b']) tour = tourStep(tour, { source: s, button: true }).tour;
  assert.equal(tourDone(tour), true);
});

test('a profile starts empty, survives anything stored and only changes the order of what is offered', () => {
  assert.equal(hasProfile(emptyProfile()), false);
  assert.deepEqual(readProfile(null), emptyProfile());
  assert.deepEqual(readProfile({ artist: 7, plays: 'voz', families: [1, 'metal', 'metal'], lang: 'xx' }), { artist: '', plays: [], families: ['metal'], lang: '' });
  assert.equal(firstPart(readProfile({ plays: ['beatbox'] })), 'beat');
  assert.equal(firstPart(emptyProfile()), 'tune');
  for (const id of ['guitarra', 'bajo', 'teclado', 'voz']) assert.ok(CATALOG.some((x) => x.id === firstPlayer(readProfile({ plays: [id] }))), id);
  const family = STYLES.at(-1).family;
  const sorted = byTaste(STYLES, readProfile({ families: [family] }));
  assert.equal(sorted[0].family, family);
  assert.equal(sorted.length, STYLES.length);
  assert.deepEqual(byTaste(STYLES, emptyProfile()), STYLES);
});
