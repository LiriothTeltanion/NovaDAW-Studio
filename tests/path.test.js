import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { growChorus } from '../js/grow.js';
import { nextStep, songPath } from '../js/path.js';
import { normalizeProject } from '../js/project.js';

const song = async (id) => normalizeProject(JSON.parse(await readFile(new URL(`../songs/${id}/proyecto.json`, import.meta.url), 'utf8')));
const step = (p, id) => songPath(p).find((s) => s.id === id);

test('a song made of recorded tracks already has its rhythm and harmony', async () => {
  for (const { id } of JSON.parse(await readFile(new URL('../songs/index.json', import.meta.url), 'utf8'))) assert.equal(step(await song(id), 'base').done, true, id);
  const p = await song('glass-teeth');
  p.tracks.find((t) => t.name === 'Batería').mixer.mute = true;
  assert.equal(step(p, 'base').done, false, 'muted drums do not count');
});

test('a voice alone is neither rhythm nor harmony', async () => {
  const p = await song('glass-teeth');
  const voice = p.tracks.find((t) => t.name === 'Voz').id;
  p.clips = p.clips.filter((c) => c.track === voice);
  assert.equal(step(p, 'base').done, false);
});

test('music that steps back in the verses counts as contrast, and the step offers to do it', async () => {
  const p = await song('glass-teeth');
  assert.equal(step(p, 'contrast').done, false);
  assert.equal(nextStep(songPath(p)).id, 'contrast');
  const called = [];
  step(p, 'contrast').go({ run: { grow: () => called.push('grow'), zoomFit: () => called.push('fit') } });
  growChorus(p, 0.7);
  assert.equal(step(p, 'contrast').done, true);
  p.sections = [];
  step(p, 'contrast').go({ run: { grow: () => called.push('grow'), zoomFit: () => called.push('fit') } });
  assert.deepEqual(called, ['grow', 'fit']);
});
