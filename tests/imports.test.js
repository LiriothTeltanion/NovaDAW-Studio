// A name used without importing it only fails when someone opens that screen. Catch it here instead.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const files = readdirSync('js', { recursive: true }).filter((f) => f.endsWith('.js')).map((f) => join('js', f));
const plain = (s) => s
  .replace(/\/\*[\s\S]*?\*\//g, '')
  .replace(/'(?:\\.|[^'\\\n])*'|"(?:\\.|[^"\\\n])*"/g, "''")
  .replace(/(^|[^:\\])\/\/.*$/gm, '$1');
const code = new Map(files.map((f) => [f, plain(readFileSync(f, 'utf8'))]));
const exported = new Set([...code.values()].flatMap((s) => [...s.matchAll(/export (?:async )?(?:function\*?|const|let|class) (\w+)/g)].map((m) => m[1])));

/** Names a file calls that another module exports, and that the file neither imports nor declares. */
function missing(source) {
  const called = new Set([...source.matchAll(/(?<![.\w$])(\w+)\(/g)].map((m) => m[1]));
  return [...called].filter((name) => exported.has(name)
    && !new RegExp(`import[^;]*\\b${name}\\b[^;]*from`).test(source)
    && !new RegExp(`(?:function\\*?|const|let|var|class)\\s+${name}\\b`).test(source)
    && !new RegExp(`^\\s*(?:async\\s+|get\\s+)?${name}\\([^()]*\\)\\s*\\{`, 'm').test(source)
    && !new RegExp(`(?:[{,(\\[]\\s*|\\bas\\s+)${name}\\s*(?:[,})\\]=:]|\\([^()]*\\)\\s*\\{)`).test(source));
}

test('every module imports the functions it calls', () => {
  assert.deepEqual([...code].flatMap(([f, s]) => missing(s).map((name) => `${f}: ${name}`)), []);
});

/** The same for shared tables and constants, written in capitals. */
function missingTables(source) {
  const bare = source.replace(/`(?:\\.|[^`\\$]|\$(?!\{))*`/g, '``');
  return [...new Set([...bare.matchAll(/(?<![.\w$'"#-])([A-Z][A-Z0-9]*_[A-Z0-9_]+)\b(?!\s*:)/g)].map((m) => m[1]))]
    .filter((name) => exported.has(name) && !new RegExp(`import[^;]*\\b${name}\\b[^;]*from`).test(source) && !new RegExp(`(?:const|let|var|class)\\s+${name}\\b`).test(source) && !new RegExp(`export\\s*\\{[^}]*\\b${name}\\b`).test(source));
}

test('every module imports the tables it reads', () => {
  assert.deepEqual([...code].flatMap(([f, s]) => missingTables(s).map((name) => `${f}: ${name}`)), []);
  assert.deepEqual(missingTables('use(SYNTH_PRESETS);'), ['SYNTH_PRESETS']);
});

test('the check notices a missing import', () => {
  assert.deepEqual(missing('lyricSheet(p);'), ['lyricSheet']);
  assert.deepEqual(missing("import { lyricSheet } from '';\nlyricSheet(p);"), []);
});
