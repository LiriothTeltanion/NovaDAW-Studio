import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { fingering, fretAt, TUNINGS } from '../js/fretboard.js';
import { libraryEntries } from '../js/library/bank.js';
import { depthOf, walk } from '../js/seat.js';
import { FIGURE_IDS, figureOf } from '../js/ui/plugins/figures.js';
import { inside, KIT_PICTURES, seat } from '../js/ui/plugins/kit-pictures.js';
import { fit } from '../js/ui/plugins/scene.js';
import { KIT_STYLES } from '../js/drumkit.js';
import { KINDS } from '../js/tracks.js';
import { makeTrack } from '../js/project.js';

test('walking away adds room and takes level and highs; coming back restores the sound', () => {
  const start = { pan: 0, reverb: 0.18, volume: 0.8, high: 1 };
  const far = walk(start, { pan: -0.4, depth: 0.9 });
  assert.equal(far.pan, -0.4);
  assert.ok(far.reverb > start.reverb && far.volume < start.volume && far.high < start.high);
  assert.deepEqual(walk(start, { pan: 0, depth: depthOf(start) }), start);
  assert.deepEqual(walk(start, { pan: 0.3 }), { ...start, pan: 0.3 });
  const over = walk({ pan: 0, reverb: 0.9, volume: 1.1, high: 11 }, { pan: 3, depth: 0 });
  assert.ok(over.pan === 1 && over.volume <= 1.2 && over.high <= 12);
});

test('the hand finds one string for each note, near where it was', () => {
  const g = TUNINGS.guitar;
  const chord = fingering([40, 47, 52, 56, 59, 64], g, 1); // open E major
  assert.equal(chord.length, 6);
  assert.equal(new Set(chord.map((s) => s.string)).size, 6);
  for (const s of chord) assert.equal(g.open[s.string] + s.fret, s.pitch);
  assert.ok(Math.max(...chord.map((s) => s.fret)) <= 2);
  assert.ok(fingering([65], g, 12)[0].fret > fingering([65], g, 1)[0].fret);
  assert.deepEqual(fingering([20, 120], g), []);
  assert.equal(fingering([40, 41, 42], TUNINGS.bass).length, 3);
  assert.ok(fretAt(12, 19) > 0.7 && fretAt(0, 19) === 0 && fretAt(19, 19) === 1);
});

test('every recorded instrument has a photograph of its own kind', () => {
  for (const e of libraryEntries().filter((x) => x.kind !== 'drum')) assert.ok(FIGURE_IDS.includes(figureOf(e)), e.id);
  assert.equal(figureOf({ id: 'violas', family: 'cuerdas' }), 'violas');
  const used = libraryEntries().filter((x) => x.kind !== 'drum').map(figureOf);
  assert.equal(new Set(used).size, used.length, 'two instruments share a photograph');
  assert.equal(figureOf({ id: 'own-x', family: 'metales' }), 'trompeta');
  assert.equal(figureOf(null), 'piano');
});

test('the drum photographs exist and their pieces stay inside them', () => {
  for (const [id, pic] of Object.entries(KIT_PICTURES)) {
    assert.ok(existsSync(new URL(`../art/plugins/${id}.webp`, import.meta.url)), id);
    assert.equal(new Set(pic.spots.map((s) => s.id)).size, pic.spots.length);
    for (const s of pic.spots) {
      assert.ok(KINDS[s.kind], `${id}/${s.id}`);
      const [cx, cy, rx, ry] = s.shape;
      assert.ok(cx - rx > -0.01 && cx + rx < 1.01 && cy - ry > -0.01 && cy + ry < 1.01, `${id}/${s.id}`);
      if (!s.shares) assert.ok(inside(s.shape, cx, cy) >= 0, `${id}/${s.id}`);
      assert.equal(inside(s.shape, cx + rx * 1.6, cy + ry * 1.6), -1);
    }
  }
  for (const style of KIT_STYLES) assert.ok(KIT_PICTURES[style.art], style.id);
});

test('each track sits on its own piece and nobody is left out', () => {
  const drum = (kind, piece) => { const t = makeTrack({ kind }); if (piece) Object.assign(t.drumParams, { kit: 'bateria-oxido', piece }); return t; };
  const [kick, high, floor, clap] = [drum('kick'), drum('tom', 'tom'), drum('tom', 'tom-suelo'), drum('clap')];
  for (const pic of Object.values(KIT_PICTURES)) {
    const tracks = [clap, floor, high, kick];
    const { owner, rest } = seat(pic.spots, tracks);
    for (const t of tracks) assert.ok([...owner.values()].includes(t) || rest.includes(t));
    assert.ok(rest.includes(clap));
  }
  const metal = seat(KIT_PICTURES['kit-metal'].spots, [kick, floor, high]).owner;
  assert.equal(metal.get('floor'), floor);
  assert.equal(metal.get('tom1'), high);
  assert.equal(metal.get('kick2'), kick); // two drums on the photograph, one track
  assert.equal(metal.has('snare'), false);
});

test('a photograph fills its window without cutting what matters', () => {
  for (const [w, h] of [[788, 525], [700, 700], [1200, 400], [320, 640]]) {
    const safe = [0.1, 0.1, 0.9, 0.95];
    const b = fit(w, h, 1.5, safe);
    assert.ok(Math.abs(b.w / b.h - 1.5) < 1e-6);
    assert.ok(b.x + b.w * safe[0] >= -0.5 && b.x + b.w * safe[2] <= w + 0.5, `${w}x${h}`);
    assert.ok(b.y + b.h * safe[1] >= -0.5 && b.y + b.h * safe[3] <= h + 0.5, `${w}x${h}`);
  }
});
