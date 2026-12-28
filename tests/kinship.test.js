// Nothing from one tradition is presented as if it belonged to another.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { INSTRUMENTS } from '../js/atlas/instruments.js';
import { loansOf, NO_RHYTHM, originNotes, tieOf, TIES } from '../js/atlas/kinship.js';
import { PLACES } from '../js/atlas/places.js';
import { RHYTHMS } from '../js/atlas/rhythms.js';
import { SCALES } from '../js/atlas/scales.js';
import { STYLES, styleById } from '../js/atlas/styles.js';
import { canVary, compareSongs, compose, propose, TRAITS, traitsOf, usableMethods, vary } from '../js/composer.js';
import { planOf } from '../js/composer/plan.js';

const used = (s) => [...s.rhythms.map((id) => ['rhythm', id]), ...s.scales.map((id) => ['scale', id]), ...[...s.lead, ...s.comp, ...s.bass].map((id) => ['instrument', id])];
const foreign = (note) => ['mezcla', 'aprox'].includes(note.tie);

test('every rhythm, scale and instrument of the hundred styles is local, common ground or a loan with its reason', () => {
  for (const s of STYLES) for (const [kind, id] of used(s)) {
    const t = tieOf(s, kind, id);
    assert.ok(t.declared, `${s.id}: ${kind} ${id} comes from elsewhere and nobody says why`);
    assert.ok(TIES[t.tie], t.tie);
    if (!['propio', 'comun'].includes(t.tie)) assert.match(t.text, /^[A-ZÁÉÍÓÚ].{25,190}\.$/, `${s.id} ${id}`);
  }
});

test('no loan is written for something its style does not use', () => {
  const table = readFileSync(new URL('../js/atlas/kinship.js', import.meta.url), 'utf8').split('const LOANS = {')[1].split('\n};')[0];
  let style = null;
  for (const line of table.split('\n')) {
    style = /^ {2}(\w+): \{/.exec(line)?.[1] ?? style;
    for (const [, id] of line.matchAll(/(\w+): \['(?:herencia|mezcla|aprox)'/g)) assert.ok(used(styleById(style)).some(([, x]) => x === id), `${style} does not use ${id}`);
  }
  for (const id of Object.keys(NO_RHYTHM)) assert.equal(styleById(id).rhythms.length, 0, id);
});

test('the pairs that were wrong stay away', () => {
  for (const [style, rhythm] of [['opera', 'matsuri'], ['mesopotamia', 'onedrop'], ['fado', 'milonga'], ['bolero', 'bossa'], ['andinam', 'tresillo'], ['barroco', 'reel'], ['vallenato', 'merengue'], ['cine', 'steppers']]) {
    const t = tieOf(styleById(style), 'rhythm', rhythm);
    assert.equal(t.tie, 'mezcla', `${style} ${rhythm}`);
    assert.equal(t.declared, false);
    assert.ok(!styleById(style).rhythms.includes(rhythm));
  }
});

test('a song keeps to the scales and rhythms of its style unless it was asked for others', () => {
  for (const s of STYLES) for (let seed = 1; seed <= 6; seed++) {
    const p = planOf({ style: s.id, seed: seed * 37 });
    assert.ok(s.scales.includes(p.scale.id), `${s.id} slipped into ${p.scale.id}`);
    assert.ok(p.rhythm ? s.rhythms.includes(p.rhythm.id) : !s.rhythms.length, s.id);
  }
});

test('whatever is asked for from elsewhere is declared in the song', () => {
  const odd = usableMethods().find((m) => m.hook === 'impar').id;
  const wishes = [{ style: 'gagaku', instruments: ['piano'] }, { style: 'tango', scale: 'rast' }, { style: 'fado', rhythm: 'trap' }, { style: 'opera', method: odd }, { style: 'joropove', instruments: ['sitar'] }];
  for (const want of wishes) {
    const song = compose(want);
    assert.ok(song.origins.some((n) => n.tie === 'mezcla' && /^Es una mezcla: /.test(n.text)), JSON.stringify(want));
  }
  // And what belongs is not flagged.
  for (const style of ['opera', 'sambario', 'indostani', 'persa', 'jazz']) assert.deepEqual(compose({ style }).origins, [], style);
});

test('changing only the rhythm never brings a foreign one in silence', () => {
  for (const s of STYLES.filter((x) => x.rhythms.length)) {
    const song = compose({ style: s.id, seed: 4 });
    for (let turn = 1; turn <= 4; turn++) {
      const next = vary(song, 'ritmo', turn);
      if (!canVary(song, 'ritmo')) { assert.equal(next.plan.rhythm.id, song.plan.rhythm.id); continue; }
      assert.notEqual(next.plan.rhythm.id, song.plan.rhythm.id, s.id);
      const t = tieOf(s, 'rhythm', next.plan.rhythm.id);
      if (foreign(t)) assert.ok(next.origins.some((n) => n.id === next.plan.rhythm.id || n.text === t.text), `${s.id} ${next.plan.rhythm.id}`);
    }
  }
});

test('the card of a style tells its loans and any pair of the atlas can be judged', () => {
  assert.ok(loansOf(styleById('andalusi')).length >= 4);
  assert.equal(loansOf(styleById('gagaku')).at(-1).text, NO_RHYTHM.gagaku);
  for (const s of STYLES.filter((_, i) => i % 9 === 0)) for (const [kind, list] of [['rhythm', RHYTHMS], ['scale', SCALES], ['instrument', INSTRUMENTS]]) for (const x of list) {
    const t = tieOf(s, kind, x.id);
    assert.ok(TIES[t.tie] && !/undefined/.test(t.text), `${s.id} ${x.id}`);
    assert.ok(PLACES[x.place], x.id);
  }
});

test('proposals are told apart in words, true ones, and nobody gets a mark', () => {
  for (const mood of ['calma', 'alegria', 'misterio', 'rabia']) {
    const songs = propose({ mood, seed: 9 }, { tries: 3 });
    const words = compareSongs(songs);
    assert.equal(new Set(words.flat()).size, words.flat().length, 'the same words for two songs');
    assert.ok(words.every((w) => w.length), mood);
    const values = songs.map((s) => traitsOf(s.score));
    words.forEach((l, i) => l.forEach((w) => {
      const t = TRAITS.find((x) => x.high === w || x.low === w);
      if (!t) return assert.equal(w, 'más equilibrada');
      const mine = values[i][t.id];
      for (const [k, v] of values.entries()) if (k !== i) assert.ok(t.high === w ? mine > v[t.id] : mine < v[t.id], `${w}: not true`);
    }));
  }
});

test('traits use their whole width', () => {
  const songs = STYLES.map((s, i) => traitsOf(compose({ style: s.id, seed: i + 1 }).score));
  for (const t of TRAITS) {
    const list = songs.map((s) => s[t.id]);
    assert.ok(list.filter((v) => v < 0.25).length > 8 && list.filter((v) => v > 0.75).length > 8, t.id);
  }
});
