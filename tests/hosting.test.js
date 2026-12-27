import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { hasLocalServer } from '../js/runtime.js';

test('only the local development server can receive disk backups', () => {
  for (const url of ['http://127.0.0.1:5180/', 'http://localhost:5180/index.html']) {
    assert.equal(hasLocalServer(new URL(url)), true);
  }
  for (const url of ['https://example.org/', 'https://example.org/NovaDAW-Studio/',
    'http://127.0.0.1:6000/other-app/', 'file:///example.html', 'http://localhost.example.org/']) {
    assert.equal(hasLocalServer(new URL(url)), false);
  }
});

test('installation, shortcuts and icons stay within the deployed application', async () => {
  const root = 'https://example.org/NovaDAW-Studio/';
  const m = JSON.parse(await readFile(new URL('../manifest.webmanifest', import.meta.url), 'utf8'));
  for (const ref of [m.id, m.scope, m.start_url, ...m.shortcuts.map(s => s.url), ...m.icons.map(i => i.src)]) {
    assert.ok(new URL(ref, root).href.startsWith(root), ref);
  }
});
