import { FAMILIES } from '../js/library/presets.js';
import assert from 'node:assert/strict';
import test from 'node:test';
import { ENGINE_ENUMS, ENGINE_SPEC, SYNTHS } from '../js/engines.js';
import { SYNTH_PRESETS } from '../js/genres.js';
import { normalizeHz } from '../js/horizonte.js';
import { normalizeFm } from '../js/operador.js';
import { DRUM_MODELS, FX_SPEC, makeTrack, normalizeLayerSound, normalizeProject, createEmptyProject, SYNTH_SPEC, VOICE_SPEC } from '../js/project.js';
import { applySound, ENUM_NAMES, inventFrom, KIT_NAMES, macroValue, MACROS, ownPreset, saveOwn, setMacro, soundName, soundOptions, soundsOf, specOf, USES } from '../js/soundlab.js';
import { CATS } from '../js/sounds.js';

test('every instrument opens with a sound that exists and has four macros its engine understands', () => {
  for (const [id, s] of Object.entries(SYNTHS)) {
    if (s.first) assert.equal(SYNTH_PRESETS[s.first]?.synth.engine ?? 'subtractive', s.engine, id);
    assert.equal(MACROS[s.engine]?.length, 4, id);
    for (const [label, ...params] of MACROS[s.engine]) for (const [key, from, to, curve] of params) {
      const spec = specOf(s.engine, key);
      assert.ok(spec, `${id}: ${label} uses ${key}`);
      assert.ok(key.startsWith('fx.') ? key.slice(3) in FX_SPEC : USES[s.engine].has(key) || key in (ENGINE_SPEC[s.engine] ?? {}) || (s.engine === 'vocal' && key in VOICE_SPEC), `${key} does nothing on ${id}`);
      assert.ok(Math.min(from, to) >= spec[0] && Math.max(from, to) <= spec[1], `${id}: ${key} range`);
      if (curve === 'log') assert.ok(from > 0, `${key} log`);
    }
  }
  for (const [engine, used] of Object.entries(USES)) for (const key of used) assert.ok(key in SYNTH_SPEC, `${engine}: ${key}`);
});

test('macros read back the position they were given', () => {
  for (const s of Object.values(SYNTHS)) {
    const t = makeTrack({ kind: s.engine === 'vocal' ? 'voice' : 'keys' });
    if (s.first) applySound(t, s.first, {});
    t.synth.engine = s.engine;
    for (const m of MACROS[s.engine]) for (const x of [0, 0.35, 1]) { setMacro(t, m, x); assert.ok(Math.abs(macroValue(t, m) - x) < 1e-6, `${s.name} ${m[0]} ${x}`); }
  }
});

test('invented sounds stay inside the limits of their engine', () => {
  for (const cat of Object.keys(CATS)) for (let seed = 1; seed <= 300; seed++) {
    const { name, synth } = inventFrom(cat, seed);
    assert.ok(name.length > 3 && name.length <= 40);
    const own = { ...SYNTH_SPEC, ...ENGINE_SPEC[synth.engine] };
    for (const [key, value] of Object.entries(synth)) {
      if (own[key]) assert.ok(value >= own[key][0] && value <= own[key][1], `${cat} ${seed} ${key} = ${value}`);
      else if (ENGINE_ENUMS[synth.engine]?.[key]) assert.ok(ENGINE_ENUMS[synth.engine][key].includes(value));
      else if (key === 'fm' && synth.engine === 'operador') assert.deepEqual(value, normalizeFm(value));
      else if (key === 'hz' && synth.engine === 'horizonte') assert.deepEqual(value, normalizeHz(value, normalizeLayerSound));
      else assert.ok(typeof value === 'string', `${key} does not belong to ${synth.engine}`);
    }
  }
});

test('every factory sound has a family and appears once in the lists', () => {
  for (const [id, p] of Object.entries(SYNTH_PRESETS)) assert.ok(CATS[p.cat] ?? FAMILIES[p.cat], `${id}: ${p.cat}`);
  const listed = soundOptions({}, 'x').flatMap((o) => (Array.isArray(o) ? [] : o.options.map(([id]) => id)));
  assert.deepEqual([...listed].sort(), Object.keys(SYNTH_PRESETS).sort());
  assert.equal(Object.keys(SYNTHS).filter((id) => id !== 'garganta').flatMap((id) => soundsOf(id).flatMap(([, x]) => x)).length, listed.length);
  for (const m of DRUM_MODELS) assert.ok(KIT_NAMES[m], m);
  for (const e of Object.values(ENGINE_ENUMS)) for (const [k, values] of Object.entries(e)) for (const v of values) assert.ok(ENUM_NAMES[k][v], v);
});

test('own sounds can be saved, loaded and survive reopening the song', () => {
  const ui = {};
  const t = makeTrack({ kind: 'lead' });
  applySound(t, 'guitarLead', ui);
  t.synth.cutoff = 4321;
  const mine = saveOwn(ui, t, '  Mi solo  ', 'guitar');
  const p = createEmptyProject();
  const other = p.tracks.find((x) => x.type === 'synth');
  applySound(other, ownPreset(mine), ui);
  t.synth.cutoff = 100;
  assert.deepEqual([other.synth.cutoff, other.synth.engine, other.fx.amp, soundName(ui, other.preset)], [4321, 'guitar', 0.6, 'Mi solo']);
  const again = normalizeProject(JSON.parse(JSON.stringify(p))).tracks.find((x) => x.id === other.id);
  assert.deepEqual([again.preset, again.synth.cutoff], [ownPreset(mine), 4321]);
  assert.equal(soundName({}, other.preset), null);
  assert.equal(soundOptions(ui, 'x')[1].group, 'Mis sonidos');
});
