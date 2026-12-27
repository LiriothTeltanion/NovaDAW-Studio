// The demonstration song: an original piece for recorded instruments, written bar by bar.
// It exists to show what the studio can do: real players, note by note expression, automation and a full arrangement.
import { createEmptyProject, editNotes, editSteps, emptyPattern, layoutSong, makeTrack, normalizeProject, STEPS_PER_BAR } from './project.js';
import { setTrackPreset } from './genres.js';
import { uid } from './util.js';

export const DEMO = {
  id: 'demo', name: 'Donde termina la noche', bpm: 136, color: '#ff9a5c',
  desc: 'Un piano solo, una tormenta de guitarras y orquesta, y un amanecer. Todo tocado por instrumentos grabados, para que la abras por dentro y la cantes tú.',
};

const kit = (piece, extra = {}) => ({ drumParams: { kit: 'bateria-salvaje', ...(piece ? { piece } : {}), humanTime: 3, humanVel: 0.08, ...extra } });
const war = (piece, extra = {}) => ({ drumParams: { kit: 'bateria-marcha', ...(piece ? { piece } : {}), sala: 1.3, humanTime: 4, humanVel: 0.08, ...extra } });
const seat = (pan, reverb = 0.32) => ({ mixer: { pan, reverb } });

/** [id, kind, level, options] */
const BAND = [
  ['kick', 'kick', 0.2, { name: 'Bombo', ...kit(null, { drive: 0.2 }) }], ['snare', 'snare', 0.6, { name: 'Caja', ...kit(), mixer: { reverb: 0.12 } }], ['hat', 'hat', 0.6, { name: 'Platillos', ...kit() }],
  ['ride', 'ride', 0.75, { name: 'Ride', ...kit(), mixer: { pan: 0.3 } }], ['crash', 'crash', 0.36, { name: 'Crash', ...kit(), mixer: { pan: -0.2 } }], ['tom', 'tom', 0.5, { name: 'Timbales de batería', ...kit('tom-suelo') }],
  ['war', 'tom', 0.4, { name: 'Tambor de guerra', ...war(null, { tune: -5 }), mixer: { reverb: 0.35 } }],
  ['bass', 'bass', 0.8, { name: 'Bajo de acero', preset: 'lib-bajo-metal', mixer: { duck: 0.15 } }],
  ['gtrL', 'guitar', 0.8, { name: 'Muro izquierdo', preset: 'lib-gtr-muro', synth: { double: 0 }, mixer: { pan: -0.95 } }], ['gtrR', 'guitar', 0.8, { name: 'Muro derecho', preset: 'lib-gtr-muro', synth: { double: 0, body: -2 }, mixer: { pan: 0.95 } }],
  ['trem', 'guitar', 0.42, { name: 'Trémolo infinito', preset: 'lib-gtr-solista', synth: { double: 0.8, legato: 0 }, mixer: { reverb: 0.42, delay: 0.25 } }], ['solo', 'guitar', 0.5, { name: 'Solista', preset: 'lib-gtr-solista', mixer: { reverb: 0.25, delay: 0.22, pan: 0.1 } }],
  ['clean', 'guitar', 0.4, { name: 'Arpegio de cristal', preset: 'lib-gtr-cristal', mixer: { reverb: 0.3, delay: 0.2, pan: -0.35 } }],
  ['piano', 'keys', 0.34, { name: 'Piano', preset: 'lib:piano', mixer: { reverb: 0.28 } }],
  ['violin', 'strings', 0.4, { name: 'Violín solo', preset: 'lib-violin-ligado', ...seat(-0.1, 0.38) }], ['vln', 'strings', 0.5, { name: 'Violines', preset: 'lib-cuerdas-epicas', ...seat(-0.4) }], ['fast', 'strings', 0.27, { name: 'Violines rápidos', preset: 'lib:violines', synth: { art: 'corto' }, ...seat(-0.25, 0.26) }],
  ['vla', 'strings', 0.36, { name: 'Violas', preset: 'lib:violas', ...seat(0.2) }], ['vc', 'strings', 0.4, { name: 'Chelos', preset: 'lib:chelos', synth: { double: 0.5 }, ...seat(0.4) }], ['cb', 'bass', 0.28, { name: 'Contrabajos', icon: 'strings', preset: 'lib:contrabajo', ...seat(0.5) }],
  ['hn', 'lead', 0.36, { name: 'Trompas', icon: 'lead', preset: 'lib-metales-anchos', ...seat(-0.2, 0.36) }], ['tpt', 'lead', 0.16, { name: 'Trompetas', preset: 'lib:trompeta', ...seat(0.25, 0.34) }], ['tbn', 'lead', 0.2, { name: 'Trombones', preset: 'lib:trombon', ...seat(0.35, 0.3) }],
  ['timp', 'lead', 0.32, { name: 'Timbales de orquesta', icon: 'tom', preset: 'lib:timbales', ...seat(0.05) }], ['harp', 'keys', 0.24, { name: 'Arpa', preset: 'lib:arpa', ...seat(-0.55, 0.38) }], ['bell', 'bells', 0.16, { name: 'Glockenspiel', preset: 'lib:glockenspiel', mixer: { reverb: 0.4, pan: 0.45 } }],
  ['choir', 'pad', 0.26, { name: 'Coro de niebla', preset: 'nieblaCoro', mixer: { reverb: 0.45 } }],
  ['vox', 'mic', null, { name: 'Tu voz', fx: { comp: 0.5 } }], ['vox2', 'mic', null, { name: 'Tus coros', fx: { comp: 0.6 } }],
];

// ---------- harmony: [bass note, three upper voices], in D minor ----------
const CHORD = {
  Dm: [38, [62, 65, 69]], Bb: [34, [62, 65, 70]], F: [41, [60, 65, 69]], C: [36, [60, 64, 67]], Gm: [43, [62, 67, 70]], A: [45, [61, 64, 69]], As: [45, [62, 64, 69]],
};
const VERSE = ['Dm', 'Bb', 'F', 'C', 'Dm', 'Bb', 'Gm', 'A'];
const CHORUS = ['Bb', 'F', 'C', 'Dm', 'Bb', 'F', 'Gm', 'A'];

// ---------- the theme: [step, pitch, length], eight bars ----------
const THEME = [
  [0, 74, 12], [12, 72, 2], [14, 74, 2], [16, 77, 8], [24, 76, 4], [28, 72, 4], [32, 76, 12], [44, 74, 2], [46, 72, 2], [48, 74, 8], [56, 69, 8],
  [64, 74, 12], [76, 77, 4], [80, 81, 8], [88, 79, 4], [92, 77, 4], [96, 79, 8], [104, 81, 4], [108, 82, 4], [112, 81, 12], [124, 79, 2], [126, 76, 2],
];
const DESCANT = [[0, 77, 16], [16, 72, 8], [24, 74, 8], [32, 79, 16], [48, 77, 12], [60, 76, 4], [64, 77, 8], [72, 74, 8], [80, 72, 16], [96, 74, 8], [104, 77, 8], [112, 76, 16]];

const bars = (n, fn) => Array.from({ length: n }, (_, i) => fn(i)).flat();
const each = (chords, fn) => chords.flatMap((name, bar) => fn(bar * STEPS_PER_BAR, CHORD[name], bar).map((n) => n));
const note = (step, pitch, length, velocity = 0.8, x = null) => ({ step, pitch, length, velocity, ...(x ? { x } : {}) });
const line = (list, { up = 0, vel = 0.85, x = null } = {}) => list.map(([s, p, l]) => note(s, p + up, l, vel * (l >= 8 ? 1 : 0.92), typeof x === 'function' ? x(s, l) : x));

/** Rhythm of the storm riff; the letters pick how far above the low string each hit sounds. */
const RIFF = 'a..a..a.d.aa..e.a..a..a.g.f.d.c.';
const RIFF_AT = { a: 0, c: 2, d: 3, e: 5, f: 6, g: 7 };

function drums(p, id, text) {
  const steps = editSteps(p, id);
  const chars = text.replace(/[\s|]/g, '');
  for (let i = 0; i < p.bars * STEPS_PER_BAR; i++) steps[i] = { X: 1, x: 0.8, o: 0.5, '.': 0 }[chars[i % chars.length]] ?? 0;
}
const put = (p, id, notes) => editNotes(p, id).push(...notes);
/** Automation written as [bar, value] points in the unit of the parameter, 0–1. */
function ride(p, target, points) {
  const values = [];
  for (let i = 0; i < p.bars * STEPS_PER_BAR; i++) {
    const at = i / STEPS_PER_BAR;
    const k = Math.max(0, points.findLastIndex(([bar]) => bar <= at));
    const [a, b] = [points[k], points[k + 1] ?? points[k]];
    values.push(a[1] + (b[0] === a[0] ? 0 : (b[1] - a[1]) * ((at - a[0]) / (b[0] - a[0]))));
  }
  p.automation.push({ target, values });
}
const level = (id) => BAND.find(([x]) => x === id)[2] / 1.2;

// ---------- parts shared by several sections ----------
const longs = (p, chords, { id = 'vla', voices = [0, 1, 2], up = 0, vel = 0.7 } = {}) => put(p, id, each(chords, (s, [, v]) => voices.map((i) => note(s, v[i] + up, 16, vel))));
const roots = (p, id, chords, { up = 0, vel = 0.8, rhythm = [[0, 16]] } = {}) => put(p, id, each(chords, (s, [b]) => rhythm.map(([at, len], i) => note(s + at, b + up, len, vel * (i ? 0.86 : 1)))));
const wall = (p, chords, rhythm, vel = 0.95) => { for (const [id, late] of [['gtrL', 0], ['gtrR', 0.06]]) put(p, id, each(chords, (s, [b]) => { const r = b < 36 ? b + 12 : b; return rhythm.flatMap(([at, len]) => [0, 7, 12].map((k) => note(s + at + late, r + k, len, vel))); })); };
const piano = (p, chords, vel = 0.6) => put(p, 'piano', each(chords, (s, [b, v]) => [
  note(s, b, 16, vel), note(s, b + 12, 16, vel * 0.8),
  ...[v[0], v[1], v[2], v[1] + 12, v[2], v[1], v[2], v[0] + 12].map((pitch, i) => note(s + i * 2, pitch, i === 7 ? 2 : 4, vel * [1, 0.7, 0.8, 1, 0.72, 0.66, 0.8, 0.88][i]))]));
const tremolo = (p, id, theme, { up = 0, vel = 0.75 } = {}) => put(p, id, theme.flatMap(([s, pitch, len]) => Array.from({ length: len }, (_, i) => note(s + i, pitch + up, 1, vel * (i % 4 ? 0.82 : 1)))));

function chorus(p, { blast = false, last = false } = {}) {
  drums(p, 'crash', `X...............${'.'.repeat(48)}X...............${last ? 'X...............'.repeat(3) : '.'.repeat(48)}`);
  drums(p, 'kick', blast ? 'XxXxXxXxXxXxXxXx' : 'X.x.X..xX.x.X.xx');
  drums(p, 'snare', blast ? `${'.X.X.X.X.X.X.X.X'.repeat(7)}X.X.X.X.XXXXXXXX` : `${'....X.......X...'.repeat(3)}....X.......X.xx${'....X.......X...'.repeat(3)}....X...X.X.XXXX`);
  drums(p, 'ride', blast ? 'X.x.X.x.X.x.X.x.' : 'X...x...X...x...');
  drums(p, 'tom', `${'.'.repeat(112)}${blast ? '........X.X.X.X.' : '........X.X.....'}`);
  drums(p, 'war', 'X...............');
  wall(p, CHORUS, blast ? [[0, 16]] : [[0, 6], [6, 6], [12, 4]]);
  roots(p, 'bass', CHORUS, { up: -12 + 0, rhythm: [[0, 2], [2, 2], [4, 2], [6, 2], [8, 2], [10, 2], [12, 2], [14, 2]], vel: 0.9 });
  put(p, 'vln', line(THEME, { vel: 0.95, x: (s, l) => (l >= 8 ? { vib: 14 } : null) }));
  put(p, 'vln', line(THEME, { up: -12, vel: 0.8 }));
  put(p, 'hn', line(THEME, { up: -12, vel: 0.9 }));
  roots(p, 'tbn', CHORUS, { up: 12, vel: 0.85, rhythm: [[0, 12], [12, 4]] });
  roots(p, 'cb', CHORUS, { vel: 0.9 });
  put(p, 'fast', each(CHORUS, (s, [, v]) => Array.from({ length: 16 }, (_, i) => note(s + i, [v[0], v[1], v[2], v[1]][i % 4] + 12, 1, i % 4 ? 0.62 : 0.95))));
  longs(p, CHORUS, { id: 'choir', up: 0, vel: 0.8 });
  put(p, 'timp', each(CHORUS, (s, [b], bar) => [note(s, b < 41 ? b + 12 : b, 8, 1), ...(bar % 4 === 3 ? [8, 10, 12, 13, 14, 15].map((at) => note(s + at, b < 41 ? b + 12 : b, 1, 0.7 + (at - 8) * 0.03)) : [])]));
}

const SECTIONS = {
  Umbral(p) {
    piano(p, VERSE, 0.52);
    put(p, 'vc', line([[64, 50, 32], [96, 55, 16], [112, 52, 16]], { vel: 0.5, x: { vib: 10 } }));
    put(p, 'bell', line([[60, 86, 4], [124, 88, 4]], { vel: 0.4 }));
    ride(p, 'piano.reverb', [[0, 0.6], [6, 0.3], [8, 0.28]]);
  },
  Ceniza(p) {
    piano(p, VERSE, 0.5);
    put(p, 'clean', each(VERSE, (s, [, v]) => [0, 3, 6, 8, 11, 14].map((at, i) => note(s + at, [v[0], v[2], v[1] + 12, v[2], v[1], v[0] + 12][i], 5, 0.62 + (i % 2) * 0.08))));
    drums(p, 'kick', 'X.........x.....');
    drums(p, 'snare', `${'........x.......'.repeat(7)}........x.....oo`);
    drums(p, 'hat', 'x.o.x.o.x.o.x.oo');
    roots(p, 'bass', VERSE, { up: 0 - 12, rhythm: [[0, 8], [10, 5]], vel: 0.72 });
    // The cello sings the theme before anybody else does.
    put(p, 'vc', line([[0, 62, 12], [12, 60, 4], [16, 62, 8], [24, 65, 8], [32, 60, 16], [48, 64, 12], [60, 62, 4], [64, 65, 12], [76, 64, 4], [80, 62, 16], [96, 58, 8], [104, 62, 8], [112, 61, 16]], { vel: 0.78, x: (s, l) => ({ vib: l >= 8 ? 22 : 8, ...(s % 64 === 0 ? { bend: -90 } : {}) }) }));
  },
  Brasa(p) {
    SECTIONS.Ceniza(p);
    drums(p, 'kick', 'X.....x...x...x.');
    drums(p, 'war', 'X.......x.......');
    longs(p, VERSE, { vel: 0.55 });
    put(p, 'hn', line([[32, 57, 16], [48, 55, 16], [96, 58, 16], [112, 57, 16]], { vel: 0.6 }));
    put(p, 'violin', line([[8, 81, 8], [24, 77, 8], [40, 84, 8], [56, 79, 8], [72, 81, 8], [88, 77, 8], [104, 82, 8], [120, 81, 8]], { vel: 0.55, x: { vib: 24, bend: -60 } }));
    ride(p, 'vla.volume', [[0, level('vla') * 0.3], [8, level('vla')]]);
  },
  Subida(p) {
    const up = ['Gm', 'Gm', 'As', 'A'];
    drums(p, 'war', 'X...X...X...X...X...X...X...X...X.X.X.X.X.X.X.X.XXXXXXXXXXXXXXXX');
    drums(p, 'snare', `${'.'.repeat(32)}x...x...x...x...x.x.x.x.xxxxXXXX`);
    put(p, 'vln', each(up, (s, [, v]) => v.map((q) => note(s, q + (s >= 32 ? 12 : 0), 16, 0.8, { art: 'tremolo' }))));
    put(p, 'vc', each(up, (s, [b]) => Array.from({ length: 8 }, (_, i) => note(s + i * 2, b, 2, 0.6 + s / 200 + (i % 4 ? 0 : 0.12), { art: 'corto' }))));
    roots(p, 'cb', up, { vel: 0.8 });
    put(p, 'hn', line([[0, 55, 16], [16, 58, 16], [32, 62, 16], [48, 61, 16]], { vel: 0.8 }));
    put(p, 'timp', Array.from({ length: 32 }, (_, i) => note(32 + i, 45, 1, 0.35 + i * 0.02)));
    roots(p, 'bass', up, { up: -12, vel: 0.8 });
    ride(p, 'vln.volume', [[0, level('vln') * 0.35], [4, level('vln') * 1.25]]);
    ride(p, 'timp.volume', [[0, level('timp') * 0.4], [2, level('timp') * 0.4], [4, level('timp')]]);
  },
  Tormenta(p) { chorus(p); },
  Hierro(p) {
    const roll = [...RIFF];
    for (const [id, late] of [['gtrL', 0], ['gtrR', 0.06]]) put(p, id, bars(4, (k) => roll.flatMap((c, i) => (c === '.' ? [] : [0, 7].map((q) => note(k * 32 + i + late, 38 + RIFF_AT[c] + q, c === 'a' ? 1 : 2, c === 'a' ? 0.95 : 0.85))))));
    put(p, 'bass', bars(4, (k) => roll.flatMap((c, i) => (c === '.' ? [] : [note(k * 32 + i, 26 + RIFF_AT[c], c === 'a' ? 1 : 2, 0.95)]))));
    drums(p, 'kick', RIFF.replace(/a/g, 'X').replace(/[c-g]/g, 'x'));
    drums(p, 'snare', `${'........X.......'.repeat(7)}........X.X.XXXX`);
    drums(p, 'hat', 'X...X...X...X...');
    drums(p, 'crash', `X${'.'.repeat(63)}`);
    put(p, 'fast', bars(8, (b) => [62, 65, 69, 65, 68, 65, 62, 65].flatMap((q, i) => [note(b * 16 + i * 2, q + (b >= 4 ? 12 : 0), 1, 0.85), note(b * 16 + i * 2 + 1, q - (b >= 4 ? 0 : 0), 1, 0.55)])));
    put(p, 'vc', bars(8, (b) => [0, 3, 6, 8, 11, 14].map((at, i) => note(b * 16 + at, [38, 38, 41, 38, 38, 44][i], 2, 0.9, { art: 'corto' }))));
    put(p, 'tbn', line([[64, 50, 14], [80, 53, 14], [96, 56, 14], [112, 55, 12]], { vel: 0.95, x: { fall: -120 } }));
    put(p, 'hn', line([[64, 62, 14], [80, 65, 14], [96, 68, 14], [112, 67, 12]], { vel: 0.95 }));
    drums(p, 'war', 'X.......x.......');
  },
  Fulgor(p) {
    chorus(p);
    put(p, 'solo', line([[0, 86, 6], [6, 84, 2], [8, 81, 8], [16, 84, 4], [20, 81, 4], [24, 77, 8], [32, 79, 4], [36, 81, 4], [40, 84, 8], [48, 86, 16], [64, 81, 2], [66, 82, 2], [68, 84, 2], [70, 86, 2], [72, 86, 8], [80, 84, 8], [88, 81, 8], [96, 82, 6], [102, 81, 2], [104, 79, 8], [112, 81, 16]].map(([s, q, l]) => [s, q, l]), { vel: 0.95, x: (s, l) => (l >= 8 ? { bend: -200, vib: 28 } : null) }));
  },
  'Vacío'(p) {
    const c = ['Dm', 'Bb', 'F', 'C', 'Gm', 'Dm', 'As', 'A'];
    piano(p, c, 0.42);
    put(p, 'violin', line([[8, 74, 8], [16, 77, 12], [28, 76, 4], [32, 72, 16], [48, 79, 12], [60, 77, 4], [64, 82, 16], [80, 81, 12], [92, 77, 4], [96, 76, 16], [112, 73, 16]], { vel: 0.72, x: (s, l) => ({ vib: l >= 12 ? 30 : 16, ...(l >= 12 ? { bend: -70 } : {}) }) }));
    put(p, 'harp', each(c, (s, [b, v]) => [b + 12, v[0], v[1], v[2], v[0] + 12, v[1] + 12, v[2] + 12].map((q, i) => note(s + i, q, 12, 0.45 + i * 0.03))));
    longs(p, c.slice(4).reduce((all, x) => [...all, x], ['Dm', 'Bb', 'F', 'C']), { id: 'choir', vel: 0.45 });
  },
  Aliento(p) {
    SECTIONS['Vacío'](p);
    const c = ['Dm', 'Bb', 'F', 'C', 'Gm', 'Dm', 'As', 'A'];
    longs(p, c, { vel: 0.62 });
    longs(p, c, { id: 'vln', up: 12, voices: [0, 1], vel: 0.6 });
    roots(p, 'cb', c, { vel: 0.7 });
    drums(p, 'war', `${'.'.repeat(64)}X...............X.......X.......X...X...X...X...X.X.X.X.XXXXXXXX`);
    drums(p, 'snare', `${'.'.repeat(96)}o.o.o.o.x.x.x.x.xxxxxxxxXXXXXXXX`);
    put(p, 'timp', Array.from({ length: 32 }, (_, i) => note(96 + i, 45, 1, 0.3 + i * 0.021)));
    ride(p, 'vln.volume', [[0, level('vln') * 0.25], [6, level('vln') * 0.7], [8, level('vln') * 1.2]]);
    ride(p, 'vla.volume', [[0, level('vla') * 0.3], [8, level('vla') * 1.2]]);
  },
  Amanecer(p) {
    chorus(p);
    put(p, 'tpt', line(DESCANT, { vel: 0.9 }));
    put(p, 'bell', line(THEME.filter(([, , l]) => l >= 4), { up: 12, vel: 0.7 }));
    lift(p);
  },
  Luz(p) {
    chorus(p, { blast: true, last: true });
    tremolo(p, 'trem', THEME, { vel: 0.85 });
    put(p, 'tpt', line(DESCANT, { vel: 1 }));
    put(p, 'harp', each(CHORUS, (s, [, v]) => Array.from({ length: 8 }, (_, i) => note(s + i * 2, v[i % 3] + (i > 2 ? 12 : 0), 4, 0.7))));
    lift(p);
  },
  'Después'(p) {
    for (const id of ['kick', 'crash', 'war']) drums(p, id, `X${'.'.repeat(63)}`);
    for (const [id, late] of [['gtrL', 0], ['gtrR', 0.06]]) put(p, id, [40, 47, 52].map((q) => note(late, q, 30, 0.9)));
    put(p, 'bass', [note(0, 28, 30, 0.9)]);
    put(p, 'vln', [note(0, 64, 60, 0.7), note(0, 71, 60, 0.65), note(0, 80, 60, 0.6)]);
    put(p, 'vc', [note(0, 40, 62, 0.7), note(0, 52, 62, 0.6)]);
    put(p, 'piano', [[8, 76], [12, 74], [16, 79], [24, 78], [28, 74], [32, 80], [33, 76], [34, 71], [36, 40], [36, 52]].map(([s, q]) => note(s, q, s > 30 ? 28 : 8, 0.45)));
    put(p, 'bell', [note(40, 88, 16, 0.35)]);
    ride(p, 'gtrL.volume', [[0, level('gtrL')], [1.9, level('gtrL') * 0.1], [4, 0]]);
    ride(p, 'gtrR.volume', [[0, level('gtrR')], [1.9, level('gtrR') * 0.1], [4, 0]]);
    ride(p, 'vln.volume', [[0, level('vln')], [1, level('vln') * 0.6], [4, level('vln') * 0.12]]);
  },
};
/** The last choruses rise one tone. */
const lift = (p) => { for (const [id, list] of Object.entries(p.notes)) for (const n of list) n.pitch += id === 'timp' ? (n.pitch >= 54 ? -10 : 2) : 2; };

const ORDER = ['Umbral', 'Ceniza', 'Brasa', 'Subida', 'Tormenta', 'Hierro', 'Fulgor', 'Vacío', 'Aliento', 'Amanecer', 'Luz', 'Después'];
const SHORT = { Subida: 4, 'Después': 4 };

const WORDS = {
  Ceniza: 'Guardé la última luz en el bolsillo\npor si la calle se quedaba a oscuras.\nAprendí tu nombre en voz bajita,\ncomo quien aprende a caminar.',
  Brasa: 'Y si me tiembla la mano, que tiemble:\nesta vez no la voy a esconder.',
  Tormenta: 'Donde termina la noche\nte vuelvo a encontrar.\nDonde se rompe la noche\nempieza a sonar.',
  'Vacío': 'Silencio. Solo tú y el violín. Casi hablado.',
  Amanecer: 'Donde termina la noche\nya no hay que esperar.\nMira qué grande es el día\ncuando sabes cantar.',
};
const TOUR = {
  Umbral: 'Piano grabado. Mira el piano roll: cada nota tiene su propia fuerza, por eso respira.',
  Ceniza: 'El chelo canta el tema antes que nadie. Selecciona una nota larga: tiene vibrato y entra deslizándose.',
  Brasa: 'La automatización sube las violas poco a poco. Ábrela en Automatización para ver la curva.',
  Tormenta: 'El tema está a la vez en violines y trompas. Dos guitarras distintas, una a cada lado, hacen el muro.',
  Hierro: 'Bombo, bajo y guitarras tocan exactamente el mismo ritmo. Cambia una nota en los tres y tienes tu propio riff.',
  'Vacío': 'Después de la tormenta, casi nada. El contraste es lo que hace grande el final.',
  Amanecer: 'Todo sube un tono. Aquí entra tu voz: arma la pista «Tu voz» y graba.',
  Luz: 'Batería a toda velocidad y una guitarra que tiembla en cada nota: así suena un amanecer enorme.',
};

/** The demonstration song as a normal project: everything in it can be opened, muted and changed. */
export function createDemo() {
  const p = createEmptyProject();
  Object.assign(p, { name: DEMO.name, bpm: DEMO.bpm, key: 2, mode: 'aeolian', swing: 0, genre: 'sinfometal', subgenre: '', playMode: 'song', patterns: {} });
  p.master = { ...p.master, push: 1 };
  p.tracks = BAND.map(([id, kind, volume, { preset, synth, fx, icon = null, ...rest }]) => {
    const t = makeTrack({ id, kind, ...rest });
    if (preset) setTrackPreset(t, preset);
    Object.assign(t.synth ?? {}, synth);
    Object.assign(t.fx, fx);
    t.icon = icon;
    if (volume !== null) t.mixer.volume = volume;
    return t;
  });
  const ids = {};
  ORDER.forEach((label, i) => {
    const pattern = emptyPattern(SHORT[label] ?? 8, label);
    SECTIONS[label](pattern);
    ids[label] = String.fromCharCode(65 + i);
    p.patterns[ids[label]] = pattern;
  });
  layoutSong(p, ORDER.map((label) => ids[label]));
  p.currentPattern = ids.Tormenta;
  p.lyricBook = Object.entries(WORDS).map(([label, text]) => ({ id: uid('l'), label, lang: 'es', text, note: '' }));
  p.notes = p.sections.filter((s) => TOUR[s.label]).map((s) => ({ id: uid('n'), step: s.start, text: TOUR[s.label], done: false }));
  return normalizeProject(p);
}
