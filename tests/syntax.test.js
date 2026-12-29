// Most screens only load in the browser, so a slip in one of them would pass every other test and stop the app from opening.
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { copyFile, mkdtemp, readdir, rm } from 'node:fs/promises';
import { availableParallelism, tmpdir } from 'node:os';
import { join } from 'node:path';

const check = (file) => new Promise((done) => {
  execFile(process.execPath, ['--check', file], { windowsHide: true }, (error, _, text) => done(error ? String(text).split('\n').find((l) => /SyntaxError/.test(l)) ?? 'does not parse' : null));
});

test('every script of the page parses', { timeout: 120000 }, async () => {
  const dir = await mkdtemp(join(tmpdir(), 'nova-syntax-'));
  const files = (await readdir('js', { recursive: true })).filter((f) => f.endsWith('.js'));
  const bad = [];
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(8, availableParallelism()) }, async () => {
    while (next < files.length) {
      const i = next++;
      const copy = join(dir, `${i}.mjs`); // a page module uses import and export: read it as one
      await copyFile(join('js', files[i]), copy);
      const said = await check(copy);
      if (said) bad.push(`${files[i]}: ${said}`);
    }
  }));
  await rm(dir, { recursive: true, force: true });
  assert.ok(files.length > 100);
  assert.deepEqual(bad, []);
});
