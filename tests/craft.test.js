import assert from 'node:assert/strict';
import { test } from 'node:test';
import { bounceSong, placeBounce } from '../js/bounce.js';
import { CRAFT_DEFAULTS, craftOf, isCrafted, normalizeCraft, setMotor, writeCraft } from '../js/craft.js';
import { applyPreset } from '../js/genres.js';
import { macroOf, macroValue, macroValues, MORE, offered, setMacro, setMacroValues, turnMacro, takeHand, withMacros } from '../js/macros.js';
import { automationTargets, createEmptyProject, isValidTarget, makeTrack, normalizeProject } from '../js/project.js';

const song = (synth) => { const p = createEmptyProject(); p.tracks = [makeTrack({ id: 'x', kind: 'keys', synth })]; return p; };
const saved = (p) => normalizeProject(JSON.parse(JSON.stringify(p)));

test('a sound without the second engine keeps no trace of it', () => {
  const p = saved(song(applyPreset(null, 'neonHimno')));
  assert.equal('craft' in p.tracks[0].synth, false);
  assert.equal(JSON.stringify(saved(p)), JSON.stringify(p));
  for (const junk of [null, 3, 'v', {}, { v: 9 }, { fx: {} }, { fx: { room: 0, warmType: 'cinta' } }]) assert.equal(normalizeCraft(junk), undefined);
});

test('only what differs from the defaults is stored, inside its limits', () => {
  const c = normalizeCraft({ v: 2, drift: 0.2, uni: 3.4, filter: 'escalera', lfo2Wave: 'nope', wheel: 9, solo: 'yes', fx: { room: 0.4, roomType: 'placa', echoTime: '1/8.', junk: 1 }, mods: [{ from: 'env', to: 'cutoff', amount: 4, via: 'x' }, { from: 'moon', to: 'pitch', amount: 1 }, { from: 'lfo2', to: 'pan', amount: -0.5, via: 'rueda' }] });
  assert.deepEqual(c, { v: 2, uni: 3, filter: 'escalera', wheel: 1, mods: [{ from: 'env', to: 'cutoff', amount: 1 }, { from: 'lfo2', to: 'pan', amount: -0.5, via: 'rueda' }], fx: { room: 0.4, roomType: 'placa' } });
  assert.deepEqual(normalizeCraft(c), c);
  assert.equal(craftOf({ craft: c }).drift, CRAFT_DEFAULTS.drift);
});

test('effects work on the first engine without changing it', () => {
  const p = song(applyPreset(null, 'neonHimno'));
  setMacro(p.tracks[0], MORE[3], 0.5);
  const s = saved(p).tracks[0].synth;
  assert.deepEqual(s.craft, { fx: { room: 0.5 } });
  assert.equal(isCrafted(s), false);
  setMotor(s, true);
  assert.equal(isCrafted(s), true);
  setMotor(s, false);
  assert.deepEqual(s.craft, { fx: { room: 0.5 } });
  writeCraft(s, 'craft.fx.room', undefined);
  assert.equal('craft' in s, false);
});

test('the shared big controls go back exactly to where they were', () => {
  const p = song({ ...applyPreset(null, 'neonHimno') });
  const [t] = p.tracks;
  const before = JSON.stringify(t);
  for (const macro of MORE) {
    const old = macroValues(t, macro);
    setMacro(t, macro, 0.73);
    assert.ok(Math.abs(macroValue(t, macro) - 0.73) < 1e-9);
    setMacroValues(t, macro, old);
  }
  assert.equal(JSON.stringify(t), before);
  const copy = withMacros(t, { m8: 0.9 });
  assert.equal(copy.craft.fx.room, 0.9);
  assert.equal(JSON.stringify(t), before, 'automation never writes on the song');
});

test('automation offers what the sound can do and keeps what was written', () => {
  const p = song(applyPreset(null, 'neonHimno'));
  const has = (id) => automationTargets(p).some((x) => x.id === id);
  assert.ok(has('x.m8') && !has('x.m9'));
  setMotor(p.tracks[0].synth, true);
  assert.ok(has('x.m9') && has('x.m10'));
  assert.ok(isValidTarget('x.m9', p.tracks) && !isValidTarget('x.m12', p.tracks));
  assert.equal(offered(p.tracks[0], macroOf(p.tracks[0], 'm9')), true);
  turnMacro(p.tracks[0], MORE[4], 1);
  assert.equal(takeHand(), 'x.m9');
  const voice = makeTrack({ id: 'v', kind: 'voice' });
  assert.equal(macroOf(voice, 'm1'), undefined);
  assert.equal(macroOf(voice, 'm8')[0], 'Espacio');
});

test('without its channel, a track is printed with the inserts that come before the effects of its sound', () => {
  const p = song({ ...applyPreset(null, 'neonHimno'), craft: { fx: { room: 0.4 } } });
  Object.assign(p.tracks[0].fx, { drive: 0.5, comp: 0.4 });
  assert.equal(bounceSong(p, 'x', { effects: false }).tracks[0].fx.drive, 0.5);
  assert.equal(bounceSong(p, 'x', { effects: false, dry: true }).tracks[0].fx.drive, 0);
  const { track } = placeBounce(p, 'x', { id: 'take', name: 'a', seconds: 4 }, { effects: false });
  assert.equal(track.fx.drive, 0);
  assert.equal(track.fx.comp, 0.4);
});
