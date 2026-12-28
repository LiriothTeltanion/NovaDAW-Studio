import test from 'node:test';
import assert from 'node:assert/strict';
import { MOODS, STYLES } from '../js/atlas/styles.js';
import { compose, measure, musicContext, propose, surprise, usableMethods, VARIATIONS, vary } from '../js/composer.js';
import { planOf } from '../js/composer/plan.js';
import { generateFromGenre, GENRES, SYNTH_PRESETS } from '../js/genres.js';
import { createEmptyProject, MAX_STEPS, MAX_TRACKS, normalizeProject, PATTERN_IDS } from '../js/project.js';

test('every style gives a whole song the studio can keep', () => {
  for (const style of STYLES) for (const seed of [1, 2]) {
    const { project: p, story } = compose({ style: style.id, seed });
    const at = `${style.id}/${seed}`;
    assert.ok(p.tracks.length >= 2 && p.tracks.length <= MAX_TRACKS, at);
    assert.ok(story.seconds > 40 && story.seconds < 260, `${at}: ${story.seconds}`);
    assert.ok(p.sections.length >= 3 && Object.keys(p.patterns).length <= PATTERN_IDS.length, at);
    for (const pattern of Object.values(p.patterns)) for (const notes of Object.values(pattern.notes)) for (const n of notes) {
      assert.ok(Number.isInteger(n.pitch) && n.pitch >= 12 && n.pitch <= 115 && n.step < MAX_STEPS && n.length > 0, `${at}: ${JSON.stringify(n)}`);
    }
    // Reopening the file keeps it exactly as it was.
    const again = normalizeProject(JSON.parse(JSON.stringify(p)));
    assert.deepEqual(again.clips.map((c) => [c.track, c.start, c.length, c.pattern]), p.clips.map((c) => [c.track, c.start, c.length, c.pattern]), at);
    assert.deepEqual(again.patterns, p.patterns, at);
    assert.deepEqual(again.atlas, p.atlas, at);
    assert.deepEqual(again.tracks.map((t) => t.tuning ?? null), p.tracks.map((t) => t.tuning ?? null), at);
  }
});

test('the same wish writes the same notes and every method runs', () => {
  const notes = (s) => JSON.stringify(Object.values(s.project.patterns).map((x) => Object.values(x.notes)));
  assert.equal(notes(compose({ mood: 'calma', seed: 5 })), notes(compose({ mood: 'calma', seed: 5 })));
  assert.notEqual(notes(compose({ mood: 'calma', seed: 5 })), notes(compose({ mood: 'calma', seed: 6 })));
  for (const m of usableMethods()) assert.ok(compose({ method: m.id, seed: 3 }).score.total > 40, m.id);
});

test('the wish is respected', () => {
  const song = compose({ mood: 'misterio', style: 'takht', key: 2, energy: 0.3, instruments: ['duduk'], seed: 4 });
  assert.equal(song.project.key, 2);
  assert.equal(song.plan.lead.id, 'duduk');
  assert.equal(song.plan.style.id, 'takht');
  for (const mood of Object.keys(MOODS)) for (const s of propose({ mood, seed: 2 }, { tries: 1 })) assert.ok(s.plan.style.moods.includes(mood), `${mood} → ${s.plan.style.id}`);
});

test('three proposals, different and explained in a few short sentences', () => {
  const list = propose({ mood: 'nostalgia', seed: 7 });
  assert.equal(list.length, 3);
  assert.equal(new Set(list.map((s) => s.plan.style.id)).size, 3);
  for (const s of list) {
    assert.ok(s.score.total > 60 && s.score.total <= 100);
    assert.match(s.why, /^[A-ZÁÉÍÓÚ].{90,420}\.$/);
    assert.doesNotMatch(s.why, /undefined|NaN|\(\)|choques|más aguda y más aguda/);
    for (const line of s.why.split('. ')) assert.ok(line.length < 200, line);
  }
  const same = propose({ style: 'fado', seed: 7 });
  assert.ok(new Set(same.map((s) => `${s.plan.lead.id}${s.plan.scale.id}${s.plan.chords.a}`)).size >= 2);
});

test('a variation changes what it says and keeps the rest', () => {
  const song = compose({ style: 'tango', seed: 9 });
  const tune = (s) => JSON.stringify(Object.values(s.project.patterns).map((x) => x.notes[s.story.roles.lead]));
  for (const what of Object.keys(VARIATIONS)) {
    const other = vary(song, what);
    assert.equal(other.plan.style.id, 'tango', what);
    assert.equal(other.project.key, song.project.key, what);
    if (what !== 'banda') assert.equal(other.plan.lead.id, song.plan.lead.id, what);
    if (what !== 'armonia') assert.deepEqual(other.plan.chords, song.plan.chords, what);
  }
  assert.notEqual(tune(vary(song, 'melodia')), tune(song));
  assert.notDeepEqual(vary(song, 'armonia').plan.chords, song.plan.chords);
  assert.ok(vary(song, 'menos').project.bpm < song.project.bpm);
});

test('a surprise is always playable and never brings an instrument of restricted use as a guest', () => {
  for (let i = 1; i <= 60; i++) {
    const want = surprise(i);
    const { plan, score } = compose(want);
    assert.ok(score.total > 40, JSON.stringify(want));
    if (want.instruments) assert.ok(!plan.lead.note.includes('⟦'), plan.lead.id);
  }
});

test('the ruler works on any project and catches what it should', () => {
  const old = GENRES.flatMap((g) => g.subgenres).slice(0, 12).map((s, i) => measure(generateFromGenre(createEmptyProject(), { subId: s.id, genreId: GENRES.find((g) => g.subgenres.includes(s)).id, seed: i + 1 })));
  for (const m of old) assert.ok(m.total > 30 && m.total <= 100);
  assert.equal(measure(createEmptyProject()).total, 0);
  const song = compose({ style: 'bolero', seed: 2 });
  const spoiled = structuredClone(song.project);
  for (const x of Object.values(spoiled.patterns)) for (const n of x.notes[song.story.roles.lead] ?? []) n.pitch += 1;
  assert.ok(measure(spoiled).clean < song.score.clean - 20);
});

test('the musical context is complete and carries nothing private', () => {
  const { project } = compose({ style: 'fado', seed: 3 });
  project.name = 'Nombre privado';
  const c = musicContext(project);
  assert.equal(c.style.id, 'fado');
  assert.ok(c.scale && c.instruments.length && c.bpm && c.text.length > 30);
  assert.ok(!JSON.stringify(c).includes('Nombre privado'));
  assert.ok(musicContext({ mood: 'alegria' }).style);
  const plain = musicContext(createEmptyProject());
  assert.equal(plain.style, null);
  assert.ok(plain.text.length > 5);
});

test('sounds asked by styles exist', () => {
  for (const style of STYLES) for (const seed of [1, 2, 3]) {
    const plan = planOf({ style: style.id, seed });
    for (const x of [plan.lead, plan.second, plan.comp, plan.bass]) if (x) assert.ok(SYNTH_PRESETS[x.sound] || x.sound.startsWith('d:'), x.id);
  }
});
