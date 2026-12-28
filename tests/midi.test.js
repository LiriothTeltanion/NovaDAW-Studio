// The MIDI keyboard: meaning of each message, soft takeover, learning and devices that come and go.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createControl } from '../js/control.js';
import { SYNTH_PRESETS, setTrackPreset } from '../js/genres.js';
import { assign, fromUnit, isDawPort, LEARNABLE, parse, resolve, sameDevice, takeover, toUnit, translate } from '../js/midimap.js';
import { drumTracks, trackOf } from '../js/project.js';
import { createFromTemplate } from '../js/templates.js';

const KEYS = 'KeyLab mkII 61 MIDI';
const DAW = 'KeyLab mkII 61 DAW';
const read = (bytes, port = KEYS, map = {}) => translate(parse(bytes), port, map);
const target = (bytes, port) => read(bytes, port)?.target;
const near = (a, b, e = 0.02) => assert.ok(Math.abs(a - b) < e, `${a} ≈ ${b}`);

/** An app with the same contract as main.js and a fake Web MIDI access. */
function desk() {
  const calls = [];
  const access = { inputs: new Map(), onstatechange: null };
  Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { requestMIDIAccess: async () => access } });
  const app = {
    project: createFromTemplate('synthwave'), ui: { midi: { on: true, map: {}, input: '' } }, sel: { track: 'lead' }, playing: false, playhead: 0,
    run: Object.fromEntries(['play', 'toStart', 'record', 'loop', 'metronome', 'undo', 'save', 'recall', 'muteTrack', 'soloTrack'].map((k) => [k, () => calls.push(k)])),
    noteOn: (...a) => calls.push(['on', ...a]), noteOff: (...a) => calls.push(['off', ...a]), bendHeld: (c) => calls.push(['bend', c]), sustain: (on) => calls.push(['sustain', on]),
    selectTrack: (id) => { app.sel.track = id; }, live: (fn) => fn(app.project), gesture: (l) => calls.push(['gesture', l]), refresh() {}, saveUi() {}, status: (t) => { app.said = t; }, setUi: (x) => calls.push(['ui', x]), setPlayheadStart: (s) => { app.playhead = s; },
  };
  const plug = (id, name) => { const port = { id, name, state: 'connected', onmidimessage: null, send: (...d) => port.onmidimessage?.({ data: d }) }; access.inputs.set(id, port); access.onstatechange?.(); return port; };
  const unplug = (port) => { port.state = 'disconnected'; access.inputs.delete(port.id); access.onstatechange?.(); };
  return { app, calls, plug, unplug, control: createControl(app), said: () => app.said };
}

test('the DAW port is recognised by its macOS and Windows names', () => {
  for (const name of [DAW, 'MIDIIN2 (KeyLab mkII 61)']) assert.ok(isDawPort(name), name);
  for (const name of [KEYS, 'KeyLab mkII 61', 'MIDIIN2 (Other keyboard)', 'DAW Controller', undefined]) assert.ok(!isDawPort(name), String(name));
  assert.ok(sameDevice(KEYS, DAW) && sameDevice('KeyLab mkII 61', 'MIDIIN2 (KeyLab mkII 61)'));
  assert.ok(!sameDevice(KEYS, 'Focusrite USB MIDI'));
});

test('KeyLab knobs, faders, buttons and transport have their place', () => {
  assert.deepEqual([74, 71, 76, 77, 93, 18, 19, 16, 17].map((cc) => target([0xb0, cc, 64])), Array.from({ length: 9 }, (_, i) => `slot:${i + 1}`));
  assert.deepEqual([73, 75, 79, 72, 80, 81, 82, 83, 85].map((cc) => target([0xb0, cc, 64])), [...Array.from({ length: 8 }, (_, i) => `strip:${i + 1}`), 'master']);
  assert.deepEqual([1, 3, 15].map((v) => target([0xb0, 30, v])), ['select:1', 'select:2', 'select:8']);
  assert.deepEqual([22, 23, 28, 29, 116, 117].map((cc) => target([0xb0, cc, 127])), ['nav:bankUp', 'nav:bankDown', 'nav:prevTrack', 'nav:nextTrack', 'nav:prevSound', 'nav:nextSound']);
  assert.deepEqual([94, 93, 95, 86, 89, 81, 80].map((n) => target([0x90, n, 127], DAW)), ['play', 'stop', 'record', 'loop', 'metronome', 'undo', 'save'].map((x) => `action:${x}`));
  assert.equal(read([0x90, 94, 127]).kind, 'key', 'the same note on the other port is just a key');
  assert.deepEqual([read([0x99, 36, 100]).index, read([0x99, 51, 100]).index, read([0x99, 60, 100]).index], [0, 15, null]);
});

test('endless knobs count steps and the 14-bit fader uses its whole range', () => {
  assert.deepEqual([read([0xb0, 112, 0x41]).delta, read([0xb0, 112, 0x3f]).delta], [1, -1]);
  assert.deepEqual([1, 3, 65, 67].map((v) => read([0xb0, 16, v], DAW).delta), [1, 3, -1, -3]);
  const top = read([0xe0, 0x7f, 0x7f], DAW);
  assert.deepEqual([top.target, top.x], ['strip:1', 1]);
  near(read([0xe8, 0x01, 0x40], DAW).x, 8193 / 16383, 1e-9);
  assert.equal(target([0xe8, 0, 0], DAW), 'master');
  assert.deepEqual([read([0xe0, 0, 0x40]).value, read([0xe0, 0x7f, 0x7f]).value], [0, 1]);
});

test('any other keyboard follows the standard control numbers', () => {
  const name = 'Generic Keys 49';
  assert.deepEqual([74, 71, 73, 72, 7, 10].map((cc) => target([0xb0, cc, 5], name)), ['cutoff', 'resonance', 'attack', 'release', 'volume', 'pan'].map((k) => `track:${k}`));
  assert.deepEqual(read([0xb0, 64, 127], name), { kind: 'sustain', on: true });
  assert.equal(target([0xb0, 20, 5], name), null);
  assert.equal(read([0xfe]), null);
});

test('every target of the panel resolves on a track that has it, inside its limits', () => {
  const project = createFromTemplate('synthwave');
  for (const [, list] of LEARNABLE) for (const [id] of list) {
    const found = project.tracks.map((t) => resolve(id, { project, trackId: t.id })).filter(Boolean);
    assert.ok(found.length, id);
    for (const r of found) if (!r.button) for (const x of [0, 0.5, 1]) { r.set(project, x); near(resolve(id, { project, trackId: r.trackId }).x, x, 1e-6); }
  }
  near(fromUnit(0.5, 80, 14000, true), Math.sqrt(80 * 14000), 1e-6);
  near(toUnit(Math.sqrt(80 * 14000), 80, 14000, true), 0.5, 1e-9);
});

test('a fader waits until it reaches the value of the song', () => {
  let s = takeover(undefined, 'a', 0.1, 0.6);
  assert.equal(s.caught, false);
  s = takeover(s, 'a', 0.4, 0.6);
  assert.equal(s.caught, false);
  s = takeover(s, 'a', 0.75, 0.6);
  assert.equal(s.caught, true, 'crossed it between two messages');
  assert.equal(takeover(s, 'a', 0.9, 0.75).caught, true);
  assert.equal(takeover(s, 'a', 0.9, 0.2).caught, false, 'somebody moved it on screen');
  assert.equal(takeover(s, 'b', 0.9, 0.2).caught, false, 'another track');
});

test('faders move the volume without jumps, as one gesture', async () => {
  const { app, calls, plug, control, said } = desk();
  const port = plug('k', KEYS);
  await control.enable();
  const t = app.project.tracks[0];
  t.mixer.volume = 0.6; // half of the range
  port.send(0xb0, 73, 10);
  assert.equal(t.mixer.volume, 0.6);
  assert.match(said(), /súbelo/);
  port.send(0xb0, 73, 80);
  near(t.mixer.volume, (1.2 * 80) / 127);
  port.send(0xb0, 73, 90);
  near(t.mixer.volume, (1.2 * 90) / 127);
  assert.ok(calls.every((c) => c[0] === 'gesture'));
  control.setBank(1);
  port.send(0xb0, 73, 90);
  near(t.mixer.volume, (1.2 * 90) / 127);
  assert.equal(control.state().faders[0].trackId, app.project.tracks[8].id);
});

test('playing: keys, pads, wheels and pedal', async (t) => {
  const { app, calls, plug, control } = desk();
  const port = plug('k', KEYS);
  await control.enable();
  port.send(0x90, 60, 127); port.send(0x90, 60, 0);
  assert.deepEqual(calls.splice(0), [['on', 60, 1, {}], ['off', 60, {}]]);
  port.send(0x99, 37, 127); port.send(0x89, 37, 0);
  assert.deepEqual(calls.splice(0), [['on', 37, 1, { track: drumTracks(app.project)[1].id, key: 'pad37' }], ['off', 37, { key: 'pad37' }]]);
  port.send(0xe0, 0x7f, 0x7f); port.send(0xe0, 0, 0x40); port.send(0xb0, 64, 127);
  assert.deepEqual(calls.splice(0), [['bend', 200], ['bend', 0], ['sustain', true]]);
  // The vibrato follows the clock: with a real one, a busy computer gave it too few steps to measure. This one always gives them all.
  let now = 1000;
  t.mock.method(performance, 'now', () => now);
  t.mock.timers.enable({ apis: ['setInterval'] });
  port.send(0xb0, 1, 127);
  for (let i = 0; i < 12; i++) { now += 16; t.mock.timers.tick(16); }
  port.send(0xb0, 1, 0);
  t.mock.timers.tick(160);
  const depth = calls.filter((c) => c[0] === 'bend').map((c) => c[1]);
  assert.ok(depth.length > 4 && Math.max(...depth) > 15 && Math.max(...depth.map(Math.abs)) <= 45, String(depth));
  assert.equal(depth.at(-1), 0);
  assert.equal(depth.length, 14, 'one at the start, one every 16 ms, one at the end and none after it');
  assert.ok(Math.min(...depth) < -40 && Math.max(...depth) > 40, 'the whole depth, up and down');
});

test('buttons: transport once per press, tracks, sounds and the central knob', async () => {
  const { app, calls, plug, control } = desk();
  const [port, daw] = [plug('k', 'KeyLab mkII 61'), plug('d', 'MIDIIN2 (KeyLab mkII 61)')];
  await control.enable();
  daw.send(0x90, 94, 127); daw.send(0x90, 94, 0); daw.send(0x90, 94, 127);
  assert.deepEqual(calls.splice(0), ['play', 'play']);
  daw.send(0x90, 92, 127);
  assert.equal(app.playhead, 16);
  port.send(0xb0, 30, 3);
  assert.equal(app.sel.track, app.project.tracks[1].id);
  port.send(0xb0, 112, 0x41);
  assert.equal(app.sel.track, app.project.tracks[2].id);
  app.sel.track = 'lead';
  const lead = trackOf(app.project, 'lead');
  const before = lead.preset;
  port.send(0xb0, 117, 127); port.send(0xb0, 117, 0);
  assert.notEqual(lead.preset, before);
  assert.equal(SYNTH_PRESETS[lead.preset].cat, SYNTH_PRESETS[before].cat);
  port.send(0xb0, 116, 127);
  assert.equal(lead.preset, before);
  const x = control.state().knobs[0].x;
  daw.send(0xb0, 16, 5);
  near(control.state().knobs[0].x, x + 0.05, 1e-6);
});

test('learning: wins over the profile, replaces conflicts and can be undone', async () => {
  const { app, calls, plug, control, said } = desk();
  const own = () => Object.values(app.ui.midi.maps)[0];
  const port = plug('k', KEYS);
  await control.enable();
  control.learn('track:chorus');
  port.send(0x90, 60, 100);
  assert.equal(control.state().learning, 'track:chorus', 'a key plays, it is not learned');
  port.send(0x99, 36, 100);
  assert.match(said(), /es un botón/);
  port.send(0xb0, 74, 0);
  assert.deepEqual(own(), { cc74: 'track:chorus' });
  port.send(0xb0, 74, 0); port.send(0xb0, 74, 64);
  near(trackOf(app.project, 'lead').fx.chorus, 64 / 127);
  control.learn('master');
  port.send(0xb0, 74, 10);
  assert.deepEqual(own(), { cc74: 'master' });
  assert.match(said(), /Antes movía «Chorus»/);
  calls.length = 0;
  control.learn('action:record');
  port.send(0x99, 51, 100); port.send(0x89, 51, 0);
  assert.deepEqual(calls, [], 'the learning press does nothing else');
  port.send(0x99, 51, 100);
  assert.deepEqual(calls, ['record']);
  control.forget('cc74');
  assert.deepEqual(own(), { pad51: 'action:record' });
  control.reset();
  assert.deepEqual(own(), {});
  assert.deepEqual(assign({ cc1: 'master' }, 'cc2', 'master'), { map: { cc2: 'master' }, replaced: null, moved: 'cc1' });
});

test('each device keeps its own assignments, and older ones serve until it has them', async () => {
  const { app, plug, control } = desk();
  app.ui.midi.map = { cc74: 'master' };
  const one = plug('a', 'Launchkey 49');
  const two = plug('b', 'MPK mini 3');
  await control.enable();
  const doing = () => Object.fromEntries(control.state().custom.map((x) => [x.source, x.target]));
  assert.deepEqual(doing(), { cc74: 'master' });
  control.startTour();
  one.send(0xb0, 20, 10); one.send(0xb0, 20, 40); one.send(0xb0, 21, 5);
  assert.equal(control.state().tour.target, 'slot:3');
  control.skipTour(); control.skipTour(); control.skipTour();
  assert.equal(control.state().tour, null);
  assert.deepEqual(app.ui.midi.maps['launchkey 49'], { cc74: 'master', cc20: 'slot:1', cc21: 'slot:2' });
  control.learn('track:chorus');
  two.send(0xb0, 20, 10);
  assert.equal(app.ui.midi.maps['mpk mini 3'].cc20, 'track:chorus');
  assert.equal(app.ui.midi.maps['launchkey 49'].cc20, 'slot:1');
  assert.deepEqual(app.ui.midi.map, { cc74: 'master' });
  assert.equal(control.device, 'Launchkey 49');
});

test('hot-plug: new keyboards join, a lost one lets go of its notes, a chosen one comes back', async () => {
  const { app, calls, plug, unplug, control } = desk();
  await control.enable();
  assert.equal(control.input, null);
  assert.equal(control.state().waiting, true);
  let keylab = plug('k', KEYS);
  const other = plug('o', 'Generic Keys 49');
  const daw = plug('d', DAW);
  assert.equal(control.inputs().length, 3);
  other.send(0x90, 50, 100);
  assert.equal(calls.splice(0).length, 1);
  control.select('k');
  other.send(0x90, 52, 100);
  assert.deepEqual(calls.splice(0), [['off', 50, {}], ['sustain', false], ['bend', 0]], 'the note of the keyboard left out is released');
  daw.send(0x90, 94, 127);
  assert.deepEqual(calls.splice(0), ['play'], 'its transport port stays');
  keylab.send(0x90, 60, 100);
  unplug(keylab);
  assert.deepEqual(calls.splice(0).map((c) => c[0]), ['on', 'off', 'sustain', 'bend']);
  keylab = plug('k', KEYS);
  keylab.send(0x90, 61, 100);
  assert.equal(calls.length, 1);
  assert.equal(app.ui.midi.input, 'k');
  control.select('all');
  assert.equal(control.state().ports.filter((p) => p.active).length, 3);
});

test('wheel and pressure move what a sound of the second engine says; other sounds keep the old vibrato', async () => {
  const { app, calls, plug, control } = desk();
  await control.enable();
  const keys = plug('k', KEYS);
  const t = app.project.tracks.find((x) => x.type === 'synth' && x.kind !== 'voice');
  app.sel.track = t.id;
  const now = () => trackOf(app.project, t.id).synth.craft;
  setTrackPreset(t, 'neAutopista');
  keys.send(0xb0, 1, 127);
  assert.equal(now().wheel, 1);
  keys.send(0xd0, 64);
  assert.ok(Math.abs(now().press - 64 / 127) < 0.01);
  keys.send(0xd0, 0);
  assert.equal(now().press ?? 0, 0);
  setTrackPreset(t, 'squareLead');
  calls.length = 0;
  keys.send(0xb0, 1, 127);
  assert.equal(now(), undefined);
  assert.ok(calls.some(([name]) => name === 'bend'), 'the usual vibrato');
  keys.send(0xb0, 1, 0);
});
