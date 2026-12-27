import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

const read = (path) => readFile(new URL(`../${path}`, import.meta.url), 'utf8');

test('every button of the news opens a command that exists', async () => {
  const [news, main, actions] = await Promise.all(['js/ui/news.js', 'js/main.js', 'js/actions.js'].map(read));
  const names = new Set([...news.matchAll(/, '(\w+)'\],$/gm)].map((m) => m[1]));
  for (const name of names) assert.ok(new RegExp(`\\b${name}\\b[:,(]|\\['${name}'`).test(main + actions) || /^dock\d$/.test(name), `«${name}» does nothing`);
});

test('the version is the same everywhere', async () => {
  const [news, sw, log, readme] = await Promise.all(['js/ui/news.js', 'sw.js', 'CHANGELOG.md', 'README.md'].map(read));
  const version = news.match(/VERSION = '([^']+)'/)[1];
  assert.ok(sw.includes(`'${version}-web`));
  assert.ok(log.match(/^## (\S+)/m)[1] === version);
  assert.ok(readme.includes(`Studio ${version}</h1>`));
});

test('two commands never share a key', async () => {
  const { ACTIONS } = await import('../js/actions.js');
  const combos = ACTIONS.map((a) => a.combo).filter(Boolean);
  assert.deepEqual(combos.filter((c, i) => combos.indexOf(c) !== i), []);
});

test('the number of recorded instruments is the real one', async () => {
  const { CATALOG } = await import('../js/library/catalog.js');
  const sets = CATALOG.filter((x) => x.family === 'baterias').length;
  const [news, log, readme] = await Promise.all(['js/ui/news.js', 'CHANGELOG.md', 'README.md'].map(read));
  assert.equal(sets, 6);
  assert.ok(news.includes(`${CATALOG.length - sets} instrumentos grabados`));
  for (const text of [log, readme]) assert.ok(text.includes(`${CATALOG.length - sets} recorded instruments`));
});
