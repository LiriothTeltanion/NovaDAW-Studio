import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, readdir, rmdir, unlink, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { withDeviceLock } from '../scripts/gpu-lock.mjs';
import { bounceSong, placeBounce, thaw } from '../js/bounce.js';
import { addGroup, audible } from '../js/groups.js';
import { createEmptyProject, normalizeProject, trackOf } from '../js/project.js';
import { Transport } from '../js/audio/sequencer.js';
import { packSong, unpackSong } from '../js/songfile.js';

test('a frozen member reaches the group only once and tracks stay editable after reopening', () => {
  const p = createEmptyProject();
  const group = addGroup(p, { tracks: ['kick', 'hat'] });
  group.fx.compMode = 'full';
  group.mixer.solo = true;
  p.curves = [{ target: 'kick.volume', points: [{ step: 0, value: 0.5 }] }];
  const dry = bounceSong(p, 'kick', { effects: false });
  assert.equal(dry.groups.length, 0);
  assert.equal(trackOf(dry, 'kick').group, null);
  assert.equal(dry.curves.length, 0);
  assert.equal(p.curves.length, 1);
  const { track } = placeBounce(p, 'kick', { id: 'click', name: 'Click', seconds: 1 });
  const again = normalizeProject(p);
  const rendered = trackOf(again, track.id);
  assert.equal(rendered.group, group.id);
  assert.equal(audible(again, rendered), true);
  assert.equal(again.groups[0].fx.compMode, 'full');
  thaw(again, 'kick');
  assert.equal(trackOf(again, 'kick').group, group.id);
  assert.equal(again.clips.find((c) => c.track === track.id).mute, true);
});

test('stopping lets go of the long takes, not only of their sound', () => {
  const none = () => {};
  const p = createEmptyProject();
  const t = new Transport({ ctx: { currentTime: 7 }, graph: { cut: none, release: none, apply: none }, getProject: () => p, getBuffers: () => new Map(), onStep: none, onEnd: none });
  const killed = [];
  const kept = globalThis.cancelAnimationFrame;
  globalThis.cancelAnimationFrame = none;
  t.playing = true;
  t.regions = [{ kill: (at) => killed.push(at) }, null, { kill: (at) => killed.push(at) }];
  t.stop();
  globalThis.cancelAnimationFrame = kept;
  assert.deepEqual(killed, [7, 7]);
  assert.equal(t.regions.length, 0);
});

test('a looping recording looks ahead into its next lap, independently of the playback loop switch', () => {
  const p = createEmptyProject();
  p.loop.on = false;
  const t = new Transport({});
  Object.assign(t, { mode: 'song', step: 31, recording: 'mic', cycle: { start: 16, end: 32 } });
  assert.equal(t.following(p), 16);
  t.cycle = null;
  assert.equal(t.following(p), 32);
});

test('references stay private when the song package moves to another browser', async () => {
  const p = createEmptyProject();
  p.reference = { take: 'local-only', name: 'Practice', seconds: 4, lufs: -14, start: 0 };
  const { blob, takes, missing } = await packSong(p);
  assert.equal(takes, 0);
  assert.deepEqual(missing, []);
  assert.equal((await unpackSong(blob)).project.reference, null);
  assert.equal(p.reference.take, 'local-only');
});

test('GPU jobs refuse a busy device and release only their own lock, even on failure', async () => {
  const dir = await mkdtemp(join(process.cwd(), '.mix-test-'));
  const gpuLock = join(dir, 'NOVA_GPU.lock');
  const opts = { device: 'cuda', gpuLock };
  try {
    await withDeviceLock(opts, async () => {
      await assert.rejects(withDeviceLock(opts, () => assert.fail('device busy')), /owns the local media GPU/);
    });
    assert.deepEqual(await readdir(dir), []);
    await assert.rejects(withDeviceLock(opts, async () => { throw new Error('fixture'); }), /fixture/);
    assert.deepEqual(await readdir(dir), []);
    await withDeviceLock(opts, () => writeFile(gpuLock, 'replacement'));
    assert.equal(await readFile(gpuLock, 'utf8'), 'replacement');
  } finally {
    await unlink(gpuLock).catch(() => {});
    await rmdir(dir);
  }
});
