// The title and the subject of a picture share the page: what is in the picture is found, the paper it came on is left
// out, and the letters go where they cover nothing. And the order for a new picture says everything the title names.
import test from 'node:test';
import assert from 'node:assert/strict';
import { paperEdge, subjectBox, subjectMap } from '../js/cover/subject.js';
import { clearLettering, measure, seatPicture } from '../js/cover/seat.js';
import { readTitle, SAID } from '../js/cover/scene-words.js';
import { imagePrompt, pictureOf } from '../js/cover/prompt.js';
import { normalizeCover, coverOf } from '../js/cover/recipe.js';
import { airOf, bridge, relay } from '../js/cover/alive.js';
import { songTraits } from '../js/cover/traits.js';
import { createDemo } from '../js/demo.js';

const N = 256;
const traits = songTraits(createDemo());
/** A sky that darkens upwards and towards its sides, with whatever `thing(x, y)` puts on it. */
function picture(thing = () => null) {
  const d = new Uint8ClampedArray(N * N * 4);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const side = Math.abs(x / N - 0.5);
    const [r, g, b] = thing(x / N, y / N) ?? [60 + 90 * (y / N) - 60 * side ** 2, 80 + 60 * (y / N) - 60 * side ** 2, 120 + 30 * (y / N) - 60 * side ** 2];
    d.set([r, g, b, 255], (y * N + x) * 4);
  }
  return d;
}
const disc = (cx, cy, r, colour = [240, 120, 20]) => (x, y) => (Math.hypot(x - cx, y - cy) < r ? colour : null);

test('the subject is found where it is, not in the falling light of the sky', () => {
  for (const [cx, cy] of [[0.5, 0.5], [0.3, 0.7], [0.68, 0.32]]) {
    const b = subjectBox(subjectMap(picture(disc(cx, cy, 0.13)), N, N));
    assert.ok(Math.abs(b.x + b.w / 2 - cx) < 0.04 && Math.abs(b.y + b.h / 2 - cy) < 0.04, JSON.stringify(b));
    assert.ok(b.w > 0.22 && b.w < 0.36, JSON.stringify(b));
  }
});

test('a photographed sheet with round corners loses its rim; a picture that fills the square stays whole', () => {
  const R = 0.045;
  const round = (x, y) => { const [u, v] = [Math.min(x, 1 - x), Math.min(y, 1 - y)]; return u < 0.012 || v < 0.012 || (u < R && v < R && Math.hypot(R - u, R - v) > R - 0.012) ? [246, 246, 244] : disc(0.5, 0.5, 0.15)(x, y) ?? [120, 60, 40]; };
  const crop = paperEdge(picture(round), N, N);
  assert.ok(crop && crop.x >= 0.025 && crop.x < 0.09 && crop.w < 0.95, JSON.stringify(crop));
  assert.equal(paperEdge(picture(), N, N), null);
  assert.equal(paperEdge(picture(disc(0.5, 0.5, 0.2)), N, N), null);
  assert.equal(paperEdge(picture(() => [20, 20, 20]), N, N), null);
});

test('the letters leave the subject alone, by moving or by moving the picture', () => {
  const rows = { arriba: 90, abajo: 700, centro: 400 };
  const boxesOf = ({ place, align, size }) => { const w = 700 * size; const x = align === 'centro' ? (1000 - w) / 2 : align === 'fin' ? 930 - w : 70; return [[x, rows[place], w, 150 * size], [x, rows[place] + 165 * size, w * 0.8, 40]]; };
  for (const [cx, cy, r] of [[0.5, 0.5, 0.2], [0.5, 0.72, 0.2], [0.4, 0.25, 0.16], [0.5, 0.5, 0.3]]) for (const place of ['arriba', 'abajo', 'centro']) {
    const s = measure(subjectMap(picture(disc(cx, cy, r)), N, N));
    const lettering = { place, align: 'centro', size: 1, face: 'x' };
    const { lettering: next, seat } = clearLettering(s, lettering, boxesOf, 1000, 1000, 1);
    assert.ok(seat.hidden < 0.02, `${cx} ${cy} ${r} ${place}: ${seat.hidden}`);
    assert.equal(next.face, 'x');
    assert.deepEqual(lettering, { place, align: 'centro', size: 1, face: 'x' });
  }
});

test('a seat fills the page in every shape, keeps the order of the picture and does not squash the subject', () => {
  const s = measure(subjectMap(picture(disc(0.5, 0.62, 0.2)), N, N));
  for (const [W, H] of [[1000, 1000], [1778, 1000], [1000, 1778]]) {
    const { X, Y } = seatPicture(s, [[70, H - 330, 800, 260]], W, H, 1);
    for (const [a, long] of [[X, W], [Y, H]]) {
      let last = -1;
      for (let i = 0; i <= 40; i++) { const u = a.from((i / 40) * long); assert.ok(u > last && u >= -1e-3 && u <= 1.001, `${W}×${H} ${i} ${u}`); last = u; assert.ok(Math.abs(a.to(u) - (i / 40) * long) < 0.5); }
    }
    const [wide, tall] = [(X.p1 - X.p0) / s.box.w, (Y.p1 - Y.p0) / s.box.h];
    assert.ok(Math.abs(wide / tall - 1) < 1e-6);
  }
});

test('the order for a picture says everything the title names, in three languages', () => {
  const say = (title) => imagePrompt(traits, [], pictureOf(traits, title));
  for (const [title, ...parts] of [
    ['Invierno en el puerto', /harbour/, /winter/], ['חורף בנמל', /harbour/, /winter/], ['Winter in the harbour', /harbour/, /winter/],
    ['Barrio de arena', /apartment|houses/, /neighbourhood/, /sand/], ['Hierro y ceniza', /iron/, /ash/], ['Dientes de león', /dandelion/],
    ['Bicicleta azul', /blue bicycle/], ['Dos faros', /two lighthouses/i], ['El gato de la vecina', /cat/, /next door/], ['Noche de tormenta', /storm/, /night/],
    ['La casa vacía', /empty/, /house/], ['Snow on the river', /snow/, /river/], ['Paper Boats', /paper boats/i],
  ]) for (const part of parts) assert.match(say(title), part, `${title}: ${say(title).slice(0, 160)}`);
  assert.doesNotMatch(say('Dientes de león'), /tooth|teeth|\blion/);
});

test('no phrase of a scene asks for people or for letters, and an unknown title is no scene', () => {
  for (const [id, [kind, phrase]] of Object.entries(SAID)) {
    assert.ok(['idiom', 'thing', 'place', 'season', 'hour', 'weather', 'tone', 'many'].includes(kind), id);
    assert.doesNotMatch(phrase, /\btext\b|\bletters?\b|logo|\b(man|woman|person|people|face|singer|crowd)\b/i, id);
  }
  assert.deepEqual(readTitle('').list, []);
  assert.deepEqual(readTitle('Zxqv').list, []);
});

test('only a picture that asks for it makes room, so older covers look the same', () => {
  const base = { ...coverOf(traits, { family: 'photo' }), family: 'photo' };
  const id = 'img-abc123-xy9';
  const with_ = (photo) => normalizeCover({ ...base, photo }).photo;
  const known = with_({ id, look: 'natural' });
  assert.ok(known); {assert.equal('clear' in known, false); assert.equal(with_({ id, look: 'natural', clear: true }).clear, true); assert.equal('clear' in with_({ id, look: 'natural', clear: 'yes' }), false); }
});

test('the air of a scene comes from its own words, and a loop of relays never jumps', () => {
  const air = (title) => airOf({ traits, title });
  assert.ok(air('Lluvia sobre la casa').has('rain') && !air('Lluvia sobre la casa').has('snow'));
  assert.ok(air('Invierno en el puerto').has('snow') && air('Invierno en el puerto').has('water'));
  assert.ok(air('Hierro y ceniza').has('embers'));
  assert.ok(!air('El gato de la vecina').has('rain') && !air('El gato de la vecina').has('embers'));
  for (let i = 0; i < 40; i++) {
    const [a, b] = relay(i / 40);
    assert.ok(Math.abs(a.alpha + b.alpha - 1) < 1e-9);
    const next = relay((i + 1) / 40);
    [a, b].forEach((x, k) => { if (Math.abs(next[k].at - x.at) > 0.5) assert.ok(next[k].alpha < 1e-9 || x.alpha < 0.01); });
  }
});

test('behind a subject the scene goes on: no dark spots, a straight horizon, and the edges of the page too', () => {
  const [w, h] = [40, 30];
  const d = new Uint8ClampedArray(w * h * 4);
  const tone = (y) => (y < 14 ? 200 : 90);
  const hole = (i) => { const [x, y] = [i % w, (i / w) | 0]; return y > 5 && y < 26 && (Math.abs(x - 20) < 6 || x > 35); };
  for (let i = 0; i < w * h; i++) d.set(hole(i) ? [0, 0, 0, 255] : [tone((i / w) | 0), tone((i / w) | 0), 100, 255], i * 4);
  bridge(d, hole, w, h);
  for (let i = 0; i < w * h; i++) { const y = (i / w) | 0; if (y !== 13 && y !== 14) assert.ok(Math.abs(d[i * 4] - tone(y)) < 2, `${i % w},${y}: ${d[i * 4]}`); }
});
