// Sounds that are alike: what the fingerprint hears and what it ignores.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { alike, fingerprint, likeness, placesOf } from '../js/likeness.js';

const RATE = 48000;
let seed = 1;
const noise = () => { seed = (seed * 16807) % 2147483647; return seed / 1073741824 - 1; };
const sound = (seconds, fn) => ({ sampleRate: RATE, channels: [Float32Array.from({ length: Math.round(seconds * RATE) }, (_, i) => fn(i / RATE))] });
const kick = (hz = 55, k = 9) => sound(0.5, (t) => Math.sin(2 * Math.PI * (hz * t + 6 * (1 - Math.exp(-t * 30)))) * Math.exp(-t * k));
const hat = (k = 60) => { let last = 0; return sound(0.15, (t) => { const x = noise(); const y = x - last; last = x; return y * 0.4 * Math.exp(-t * k); }); };
const pad = (hz = 220) => sound(3, (t) => 0.3 * Math.min(1, t * 2) * (Math.sin(2 * Math.PI * hz * t) + 0.5 * Math.sin(4 * Math.PI * hz * t)));

test('a kick is like another kick, not like a hat or a pad', () => {
  const k = fingerprint(kick());
  const near = likeness(k, fingerprint(kick(62, 8)));
  assert.ok(near > 0.6, `kick against kick: ${near}`);
  assert.ok(likeness(k, fingerprint(hat())) < 0.2);
  assert.ok(likeness(k, fingerprint(pad())) < 0.45);
  assert.equal(likeness(k, k), 1);
});

test('the level and the silence at the ends do not count', () => {
  const x = pad();
  const quiet = { ...x, channels: [x.channels[0].map((v) => v * 0.1)] };
  assert.ok(likeness(fingerprint(x), fingerprint(quiet)) > 0.97);
  const late = { ...x, channels: [Float32Array.from([...new Float32Array(9600), ...x.channels[0]])] };
  assert.ok(likeness(fingerprint(x), fingerprint(late)) > 0.9);
  assert.equal(fingerprint(sound(0.2, () => 0)), null);
});

test('the numbers tell dark from bright, and one hit from many', () => {
  const k = fingerprint(kick());
  const h = fingerprint(hat());
  assert.ok(k.bright < 0.4 && h.bright > 0.8);
  assert.ok(h.noise > k.noise);
  const loop = fingerprint(sound(2, (t) => Math.sin(2 * Math.PI * 80 * t) * Math.exp(-(t % 0.25) * 25)));
  assert.equal(k.busy, 0);
  assert.ok(loop.busy > 0.5);
});

test('the list comes sorted and the map leaves room between the dots', () => {
  const list = [kick(), kick(60), kick(65), hat(), hat(50), pad(), pad(330)].map((x, i) => ({ id: `s${i}`, print: fingerprint(x) }));
  const found = alike(list[0].print, [...list, { id: 'old' }], 's0');
  assert.equal(found.length, 6);
  assert.deepEqual(new Set(found.slice(0, 2).map((x) => x.sample.id)), new Set(['s1', 's2']));
  const dots = placesOf(list);
  for (const a of dots) for (const b of dots) if (a !== b) assert.ok(Math.hypot(a.x - b.x, a.y - b.y) > 0.03);
  assert.ok(dots.every((d) => d.x >= 0 && d.x <= 1 && d.y >= 0 && d.y <= 1));
  assert.deepEqual(placesOf([]), []);
});
