import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { ACTIONS, comboText, keyFor } from '../js/actions.js';
import { MENUS } from '../js/ui/menus.js';

const commands = MENUS.flatMap(([menu, items]) => (items ?? []).filter((x) => x !== '-').map(([, , command]) => [menu, command]));
/** Only with the server of this computer: the web leaves them out of the menu. */
const LOCAL_ONLY = ['vst'];

test('every option of the menu bar is a registered command', () => {
  assert.ok(commands.length > 60);
  const lost = commands.filter(([, id]) => !LOCAL_ONLY.includes(id) && !ACTIONS.some((a) => a.id === id));
  assert.deepEqual(lost, []);
});

test('every option of the menu bar has something to run', async () => {
  const main = await readFile(new URL('../js/main.js', import.meta.url), 'utf8');
  const lost = commands.filter(([, id]) => !/^dock\d+$/.test(id) && !new RegExp(`\\b${id}\\s*[:(,]`).test(main));
  assert.deepEqual(lost, []);
});

test('a command without a shortcut, or unknown, never stops a menu', () => {
  assert.equal(comboText(keyFor({ keys: {} }, 'convert')), '');
  assert.equal(comboText(keyFor({ keys: {} }, 'does-not-exist')), '');
});
