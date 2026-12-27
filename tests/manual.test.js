// The manual: every link, place, picture and name has to exist, and the search has to forgive.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { ACTIONS } from '../js/actions.js';
import { CHAPTERS, PARTS_OF_MANUAL } from '../js/manual/chapters.js';
import { DIAGRAM_IDS, diagram, diagramInfo } from '../js/manual/diagrams.js';
import { ORDER, PAGES, TERM_GROUPS, TERMS, textsOf } from '../js/manual/index.js';
import { manualMarkdown } from '../js/manual/markdown.js';
import { MARKS } from '../js/manual/marks.js';
import { PICTURES } from '../js/manual/pictures.js';
import { MANUAL_PLACES } from '../js/manual/places.js';
import { RECIPES } from '../js/manual/recipes.js';
import { near, searchManual } from '../js/manual/search.js';
import { ALIASES } from '../js/manual/synonyms.js';
import { autoLink, parse } from '../js/manual/text.js';

const read = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8').replaceAll('\r\n', '\n').replaceAll('\r\n', '\n');
const files = (dir) => readdirSync(new URL(`../${dir}`, import.meta.url), { withFileTypes: true }).flatMap((f) => (f.isDirectory() ? files(`${dir}/${f.name}`) : f.name.endsWith('.js') ? [`${dir}/${f.name}`] : []));
const code = files('js').filter((f) => !f.startsWith('js/manual/') && f !== 'js/ui/manual.js').map(read).join('\n');
const sections = CHAPTERS.flatMap((c) => c.sections.map((s) => ({ ...s, chapter: c, check: s.check || c.check })));

test('the manual is as large as promised', () => {
  assert.ok(CHAPTERS.length >= 40 && RECIPES.length >= 25 && TERMS.length >= 160);
  assert.ok(TERMS.filter((t) => t.drawing).length >= 24);
  assert.equal(PAGES.size, CHAPTERS.length + RECIPES.length + TERMS.length + 2, 'no id is used twice');
  assert.equal(new Set(ORDER).size, PAGES.size + 1);
});

test('links lead to pages', () => {
  for (const p of PAGES.values()) for (const text of textsOf(p)) for (const x of parse(text)) if (x.t === 'a') assert.ok(PAGES.has(x.id), `${p.id}: ${x.id}`);
  for (const t of TERMS) {
    for (const id of t.links) assert.ok(PAGES.has(id), `${t.id}: ${id}`);
    assert.ok(TERM_GROUPS.some(([g]) => g === t.group), t.id);
    assert.ok(!t.drawing || DIAGRAM_IDS.includes(t.drawing), t.id);
  }
  for (const [words, id] of ALIASES) assert.ok(PAGES.has(id), `${words}: ${id}`);
  for (const c of CHAPTERS) assert.ok(PARTS_OF_MANUAL.some((p) => p.id === c.part), c.id);
});

test('«Llévame allí» leads to commands, panels and controls that exist', () => {
  const run = code.slice(code.indexOf('const run = {'));
  const tabs = [...read('js/ui/dock.js').matchAll(/id: '(\w+)'/g)].map((m) => m[1]);
  const pages = [...read('js/ui/options.js').matchAll(/\['(\w+)', '[^']+', '\w+'\]/g)].map((m) => m[1]);
  for (const [id, x] of Object.entries(MANUAL_PLACES)) {
    assert.ok(x.run || x.ui || x.open || x.light, id);
    if (x.later) continue;
    if (x.run) assert.match(run, new RegExp(`\\b${x.run[0]}: `), id);
    if (x.run?.[0] === 'settings' && x.run[1]) assert.ok(pages.includes(x.run[1]), id);
    if (x.ui?.dockTab) assert.ok(tabs.includes(x.ui.dockTab), `${id}: ${x.ui.dockTab}`);
    if (x.light && !x.light.includes(':')) assert.ok(code.includes(`'${x.light}'`), `${id}: ${x.light}`);
  }
  for (const s of [...sections, ...RECIPES]) if (s.go) assert.ok(MANUAL_PLACES[s.go], `${s.t ?? s.id}: ${s.go}`);
});

test('pictures exist, are small and have a name for each number', () => {
  let bytes = 0;
  for (const s of sections) if (s.pic && !s.check) assert.ok(PICTURES[s.pic] && MARKS[s.pic], `${s.chapter.id}: ${s.pic}`);
  for (const [id, [alt, names]] of Object.entries(PICTURES)) {
    assert.ok(alt.length > 15, id);
    assert.equal(MARKS[id].at.length, names.length, id);
    for (const [x, y] of MARKS[id].at) assert.ok(x >= 0 && x <= 100 && y >= 0 && y <= 100, id);
    bytes += statSync(new URL(`../art/manual/${id}.webp`, import.meta.url)).size;
  }
  assert.ok(Object.keys(PICTURES).length >= 40);
  assert.ok(bytes < 6 * 1048576, `${bytes} bytes`);
});

test('drawings are valid and described', () => {
  for (const id of DIAGRAM_IDS) {
    const svg = diagram(id);
    assert.match(svg, /^<svg[^>]+viewBox/);
    assert.doesNotMatch(svg, /NaN|undefined|Infinity/, id);
    assert.ok(diagramInfo(id).desc.length > 20, id);
  }
});

test('recipes draw bars of sixteen steps', () => {
  for (const r of RECIPES) for (const [name, bar] of r.grid ?? []) assert.match(bar, /^[xo.]{16}$/, `${r.id}: ${name}`);
});

test('keys that the manual teaches for a command are the real ones', () => {
  const combo = (id) => ACTIONS.find((a) => a.id === id)?.combo;
  assert.equal(combo('manual'), 'F2');
  assert.equal(new Set(ACTIONS.filter((a) => a.combo === 'F2').map((a) => a.id)).size, 1);
});

test('the search forgives accents, a wrong letter and names of other programs', () => {
  const first = (q) => searchManual(q)[0]?.page.id;
  assert.equal(first('channel rack'), 'canales');
  assert.equal(first('quantize'), 'cuantizar');
  assert.equal(first('ajustar'), 'cuantizar');
  assert.equal(first('armonia'), first('armonía'));
  assert.equal(first('tresilo'), 'tresillo');
  assert.equal(first('sintetizdor clásico'), 'clasico');
  for (const q of ['opciones', 'preferencias', 'settings', 'ajustes']) assert.equal(first(q), 'donde-opciones', q);
  assert.deepEqual(searchManual('xyzzyq'), []);
  assert.deepEqual(searchManual('  '), []);
  assert.ok(near('caja', 'cja') && near('ritmo', 'ritom') && !near('caja', 'copa'));
});

test('each word is linked once and never inside the name of a button', () => {
  const words = [['compás', 'compas']];
  const text = 'Un compás y otro compás. Pulsa «Un compás más».';
  assert.equal(autoLink(text, words, new Set()).filter((x) => x.t === 'a').length, 1);
  assert.equal(autoLink('Pulsa «Un compás más».', words, new Set()).filter((x) => x.t === 'a').length, 0);
});

test('docs/MANUAL.md is up to date (node scripts/build-manual.mjs)', () => {
  assert.equal(read('docs/MANUAL.md'), manualMarkdown());
  for (const id of DIAGRAM_IDS) assert.equal(read(`docs/manual/${id}.svg`), `${diagram(id, { fixed: true })}\n`, id);
});
