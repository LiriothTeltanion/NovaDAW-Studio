// Automation of the big controls: what can be automated, how it is recorded and what the notes get.
import test from 'node:test';
import assert from 'node:assert/strict';
import { applyPreset, SYNTH_PRESETS } from '../js/genres.js';
import { heardWhen, macroOf, MACRO_PARAMS, MACROS, macroValue, movesInside, setMacro, takeHand, turnMacro, withMacros } from '../js/macros.js';
import { movedTargets, originalOf, readValues, setBaseValue, writePass } from '../js/moves.js';
import { automationTargets, autoName, baseValue, cloneProject, createEmptyProject, isValidTarget, makeTrack, MAX_STEPS, normalizeProject } from '../js/project.js';

const OWN = { neon: 'neonHimno', grave: 'graveLargo', prisma: 'prismaTeclas', pliegue: 'pliegueNube', madera: 'maderaMarimba', guitar: 'guitarHigh', pluck: 'nylon', niebla: 'nieblaCuerdas', subtractive: 'bassSynthwave', operador: 'opSuitcase', horizonte: 'hzAurora' };
const song = (preset) => {
  const p = createEmptyProject();
  p.tracks = [makeTrack({ id: 'x', kind: 'keys', name: 'Teclas', synth: applyPreset(null, preset) })];
  return normalizeProject(p);
};

test('the big controls of every own synth can be automated, by their name', () => {
  for (const [engine, preset] of Object.entries(OWN)) {
    assert.ok(SYNTH_PRESETS[preset], preset);
    const p = song(preset);
    const labels = automationTargets(p).filter((t) => t.id.startsWith('x.')).map((t) => t.label.split(' · ')[1]);
    MACROS[engine].forEach(([name], i) => {
      const id = `x.${MACRO_PARAMS[i]}`;
      assert.ok(isValidTarget(id, p.tracks), `${engine} ${name}`);
      assert.ok(labels.some((x) => x === name || x === `${name} (mando grande)`), `${engine} ${name}`);
      assert.equal(baseValue(p, id), macroValue(p.tracks[0], MACROS[engine][i]));
      assert.match(heardWhen(p.tracks[0], MACRO_PARAMS[i]), /nota\.$/);
    });
    assert.equal(new Set(labels).size, labels.length, `${engine}: no two entries share a name`);
  }
  const p = song('hzAurora');
  assert.equal(autoName(p, 'x.m2'), 'Órbita');
  assert.equal(autoName(p, 'x.volume'), 'Volumen');
  assert.ok(movesInside(p.tracks[0], macroOf(p.tracks[0], 'm2')) && !movesInside(p.tracks[0], macroOf(p.tracks[0], 'm3')));
  assert.equal(heardWhen(p.tracks[0], 'volume'), '');
});

test('voices, plugins and drums keep their own lists', () => {
  const p = createEmptyProject();
  p.tracks = [makeTrack({ id: 'v', kind: 'voice' }), makeTrack({ id: 'd', kind: 'kick' })];
  assert.ok(!isValidTarget('v.m1', p.tracks) && !isValidTarget('d.m1', p.tracks) && !isValidTarget('master.m1', p.tracks));
});

test('lanes and curves of a big control are stored; songs without them do not change', () => {
  const p = song('opSuitcase');
  const before = JSON.stringify(p);
  assert.equal(JSON.stringify(normalizeProject(JSON.parse(before))), before);
  p.curves.push({ target: 'x.m1', points: [{ step: 0, value: 0.2, shape: 'line' }, { step: 32, value: 0.9, shape: 'line' }] });
  p.patterns.A.automation.push({ target: 'x.m3', values: new Array(MAX_STEPS).fill(0.4) });
  const q = normalizeProject(cloneProject(p));
  assert.deepEqual(q.curves, p.curves);
  assert.deepEqual(q.patterns.A.automation, p.patterns.A.automation);
});

test('where the control has not moved the sound keeps its own values', () => {
  const [t] = song('neonHimno').tracks;
  t.synth.width = 0.333; // off the line that the control draws
  const macro = macroOf(t, 'm2');
  assert.deepEqual(withMacros(t, { m2: macroValue(t, macro) }), t.synth);
  const moved = withMacros(t, { m2: 0.9 });
  assert.ok(Math.abs(moved.spread - 0.9) < 1e-9 && Math.abs(moved.width - 0.92) < 1e-9);
  assert.equal(t.synth.width, 0.333, 'the track itself is not touched');
  const amp = song('guitarHigh').tracks[0];
  assert.deepEqual(withMacros(amp, { m1: 1 }), amp.synth);
});

test('a gesture on a big control is recorded as that control, not as what it drags', () => {
  const p = song('neonHimno');
  const t = p.tracks[0];
  const before = readValues(p);
  turnMacro(t, macroOf(t, 'm1'), 0.2); // «Brillo» drags the cutoff, which has a target of its own
  const now = readValues(p);
  const hand = takeHand();
  assert.equal(hand, 'x.m1');
  assert.equal(takeHand(), null);
  assert.deepEqual(movedTargets(before, now, hand).map(([id]) => id), ['x.m1']);
  assert.deepEqual(movedTargets(before, now, null).map(([id]) => id), ['x.cutoff'], 'the small knob records itself');
});

test('after recording, every value behind the control goes back exactly to where it was', () => {
  const p = song('graveLargo');
  const t = p.tracks[0];
  const start = JSON.stringify(t);
  const original = originalOf(p, 'x.m3');
  const base = readValues(p).get('x.m3');
  setMacro(t, macroOf(t, 'm3'), 0.95);
  assert.notEqual(JSON.stringify(t), start);
  writePass(p, 'x.m3', [{ step: 4, value: base }, { step: 5, value: 0.95 }], 8, base);
  setBaseValue(p, 'x.m3', original);
  assert.equal(JSON.stringify(t), start);
  assert.equal(p.curves[0].target, 'x.m3');
  setBaseValue(p, 'x.m3', 0);
  assert.equal(baseValue(p, 'x.m3'), 0);
});
