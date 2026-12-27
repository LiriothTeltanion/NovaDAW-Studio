import assert from 'node:assert/strict';
import test from 'node:test';
import { SYNTH_PRESETS } from '../js/genres.js';
import { hertz, LAYER_ENGINES, normalizeHz, orbitGains, orbitPoint, usesOperators } from '../js/horizonte.js';
import { createEmptyProject, normalizeLayerSound, normalizeProject, referencedTakes } from '../js/project.js';
import { applySound } from '../js/soundlab.js';

const clean = (raw) => normalizeHz(raw, normalizeLayerSound);

test('the orbit keeps its power and visits the four corners', () => {
  for (let x = -1; x <= 1; x += 0.25) for (let y = -1; y <= 1; y += 0.25) assert.ok(Math.abs(orbitGains(x, y).reduce((sum, g) => sum + g * g, 0) - 1) < 1e-9);
  assert.deepEqual(orbitGains(1, -1), [0, 1, 0, 0]);
  assert.deepEqual(orbitPoint({ orbitShape: 'circulo', orbitX: 0, orbitY: 0, orbitSize: 0.5 }, 0), [0.5, 0]);
  assert.deepEqual(orbitPoint({ orbitShape: 'azar', orbitX: 0.2, orbitY: 0, orbitSize: 1 }, 0.3), [0.2, 0]);
});

test('movements follow the tempo when they are asked to', () => {
  assert.equal(hertz(3, 'libre', 90), 3);
  assert.equal(hertz(3, '1/4', 120), 2);
  assert.equal(hertz(3, '1/1', 120), 0.5);
});

test('layers are complete clean sounds, and anything odd is repaired', () => {
  const odd = clean({ layers: [{ level: 7, octave: 1.4, sound: { engine: 'horizonte', cutoff: 'x' } }, { on: false, sound: { engine: 'grano', sample: 'take1', size: 9 } }], moves: [{ target: 'zzz', sync: 'zzz', depth: 3 }] });
  assert.deepEqual([odd.layers.length, odd.layers[0].level, odd.layers[0].octave, odd.layers[0].sound.engine, odd.layers[1].on, odd.layers[1].sound.size, odd.layers[2].on], [4, 1, 1, 'neon', false, 0.6, false]);
  assert.deepEqual([odd.moves.length, odd.moves[0].target, odd.moves[0].sync, odd.moves[0].depth], [2, 'filter', 'libre', 1]);
  assert.deepEqual(clean(odd), odd);
  assert.deepEqual(clean(undefined), clean({}));
});

test('factory stacks survive saving the song, and their samples are kept with it', () => {
  const list = Object.entries(SYNTH_PRESETS).filter(([, p]) => p.synth.engine === 'horizonte');
  assert.ok(list.length >= 25);
  const p = createEmptyProject();
  const t = p.tracks.find((x) => x.type === 'synth');
  for (const [id, preset] of list) {
    assert.deepEqual(preset.synth.hz, clean(preset.synth.hz), id);
    assert.ok(preset.synth.hz.layers.every((l) => LAYER_ENGINES.includes(l.sound.engine)), id);
    applySound(t, id, {});
    const again = normalizeProject(JSON.parse(JSON.stringify(p))).tracks.find((x) => x.id === t.id);
    assert.deepEqual(again.synth.hz, t.synth.hz, id);
    assert.ok(usesOperators(t.synth) === t.synth.hz.layers.some((l) => l.on && l.sound.engine === 'operador'));
  }
  t.synth.hz.layers[2].sound = normalizeLayerSound({ engine: 'grano', sample: 'take9' });
  assert.ok(referencedTakes(p).has('take9'));
  // Changing the track never touches the factory sound.
  assert.notEqual(SYNTH_PRESETS[list.at(-1)[0]].synth.hz, t.synth.hz);
});
