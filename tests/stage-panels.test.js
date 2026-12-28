import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import test from 'node:test';

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');

test('every material of the two drawers is in the repository', () => {
  const used = [...read('css/panels.css').matchAll(/url\("\.\.\/([^"]+)"\)/g)].map((m) => m[1]);
  assert.ok(new Set(used).size >= 9);
  for (const path of new Set(used)) assert.ok(existsSync(new URL(`../${path}`, import.meta.url)), path);
  assert.match(read('index.html'), /css\/panels\.css/);
});

test('the pedals of the hall and the small ones of the song flow keep apart', () => {
  // Both have a .pedal; a width of 25 pixels from the flow once squeezed the ones of the hall.
  for (const line of read('css/plugins-stage.css').split('\n')) assert.doesNotMatch(line, /^\s*(\.plugin )?\.pedal[\s.:{]/, line.slice(0, 60));
  assert.match(read('css/plugins-stage.css'), /\.pedals > \.pedal \{[^}]*width: auto/);
});

test('each microphone keeps both controls, its level and the side it looks at', () => {
  const source = read('js/ui/plugins/drum-panels.js');
  const pair = source.slice(source.indexOf('function micPair'), source.indexOf('async function own'));
  assert.match(pair, /:mic:\$\{m\}/);
  assert.match(pair, /:side:\$\{m\}/);
  assert.match(pair, /hacia qué lado mira/);
  assert.equal(pair.match(/after: face\.dirtyMics/g).length, 2);
});

test('the light of the drawers rests when movement is off', () => {
  assert.match(read('js/ui/plugins/drawer.js'), /still\(app\) \? 0\.12/);
  for (const face of ['drums', 'stage']) assert.match(read(`js/ui/plugins/${face}.js`), /box\.glow\(/);
});

test('a small browser moves an instrument window and keeps the size someone chose', () => {
  const source = read('js/ui/plugins/window.js');
  const handler = source.slice(source.indexOf("addEventListener('resize'"), source.indexOf('function header'));
  assert.match(handler, /w\.home \?\?=/);
  assert.doesNotMatch(handler, /style\.(width|height)/);
});
