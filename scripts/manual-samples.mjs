// Invented sounds and an invented project for the pictures of the manual. Nothing here comes from a real song.
const RATE = 22050;

function wav(name, seconds, sound) {
  const n = Math.round(seconds * RATE);
  const buffer = Buffer.alloc(44 + n * 2);
  buffer.write('RIFF', 0); buffer.writeUInt32LE(36 + n * 2, 4); buffer.write('WAVEfmt ', 8);
  buffer.writeUInt32LE(16, 16); buffer.writeUInt16LE(1, 20); buffer.writeUInt16LE(1, 22); buffer.writeUInt32LE(RATE, 24);
  buffer.writeUInt32LE(RATE * 2, 28); buffer.writeUInt16LE(2, 32); buffer.writeUInt16LE(16, 34); buffer.write('data', 36); buffer.writeUInt32LE(n * 2, 40);
  for (let i = 0; i < n; i++) buffer.writeInt16LE(Math.round(Math.max(-1, Math.min(1, sound(i / RATE))) * 32000), 44 + i * 2);
  return { name, type: 'audio/wav', bytes: buffer };
}
let seed = 7;
const noise = () => { seed = (seed * 16807) % 2147483647; return (seed / 2147483647) * 2 - 1; };
const sine = (f, t) => Math.sin(2 * Math.PI * f * t);

/** A sung phrase: notes with breath between them, a little different in each take. */
const TUNE = [[0, 0.55, 60], [0.6, 0.5, 62], [1.15, 0.9, 64], [2.4, 0.5, 67], [2.95, 0.5, 64], [3.5, 1.2, 62], [5.1, 0.6, 60], [5.75, 0.45, 62], [6.3, 1.4, 57]];
function sung(take) {
  let phase = 0;
  return wav(`Voz de ejemplo ${take}.wav`, 8.6, (t) => {
    const late = (take - 1) * 0.05;
    const note = TUNE.find(([at, len]) => t >= at + late && t < at + late + len);
    if (!note) return noise() * 0.003;
    const [at, len, pitch] = note;
    const x = (t - at - late) / len;
    const hz = 440 * 2 ** ((pitch - 69 + 0.18 * sine(5.4, t) * Math.min(1, x * 2) + (take - 2) * 0.08) / 12);
    phase += (2 * Math.PI * hz) / RATE;
    const loud = Math.min(1, x * 9) * Math.min(1, (1 - x) * 5) * (0.34 + 0.08 * take * (0.6 + 0.4 * sine(0.35 * take, t)));
    return loud * (Math.sin(phase) + 0.45 * Math.sin(phase * 2) + 0.2 * Math.sin(phase * 3) + noise() * 0.03);
  });
}

const hit = (t, at, decay) => (t >= at ? Math.exp(-(t - at) * decay) : 0);
const kick = (t, at) => hit(t, at, 9) * sine(48 + 90 * hit(t, at, 30), t - at);
const snare = (t, at) => hit(t, at, 16) * (noise() * 0.7 + sine(185, t) * 0.4);
const hat = (t, at) => hit(t, at, 55) * noise() * 0.4;
const samples = () => [
  wav('Bucle de batería 100 bpm.wav', 2.4, (t) => 0.8 * ([0, 1.5].reduce((s, at) => s + kick(t, at), 0) + [0.6, 1.8].reduce((s, at) => s + snare(t, at), 0) + [0, 0.3, 0.6, 0.9, 1.2, 1.5, 1.8, 2.1].reduce((s, at) => s + hat(t, at), 0))),
  wav('Bombo de cartón.wav', 0.5, (t) => kick(t, 0)),
  wav('Palmada en el pasillo.wav', 0.6, (t) => snare(t, 0) + 0.4 * snare(t, 0.02)),
  wav('Copa de cristal.wav', 1.8, (t) => hit(t, 0, 2.4) * 0.5 * (sine(1046, t) + 0.5 * sine(2850, t) + 0.25 * sine(5400, t))),
  wav('Lluvia en la ventana.wav', 3, () => noise() * 0.22 * (0.6 + 0.4 * noise())),
];

/** A fuller shelf for the map: families of sounds that should end up close to each other. */
const shelf = () => {
  const drum = (names, make) => names.map((name, i) => make(`${name}.wav`, i));
  return [
    ...drum(['Bombo hondo', 'Bombo seco', 'Bombo largo', 'Bombo redondo'], (name, i) => wav(name, 0.4 + 0.1 * i, (t) => hit(t, 0, 6 + i * 2) * sine(42 + i * 7 + 80 * hit(t, 0, 30), t))),
    ...drum(['Caja de sala', 'Caja seca', 'Aro', 'Caja rota'], (name, i) => wav(name, 0.3 + 0.06 * i, (t) => hit(t, 0, 13 + i * 3) * (0.5 * sine(180 + i * 40, t) + noise() * 0.5))),
    ...drum(['Charles fino', 'Pandereta', 'Platillo', 'Chispa'], (name, i) => wav(name, 0.12 + 0.2 * i, (t) => hit(t, 0, 50 - i * 11) * (sine(6400 + i * 500, t) * 0.4 + noise() * 0.3))),
    ...drum(['Colchón frío', 'Coro lejano', 'Marea', 'Cuerda larga'], (name, i) => wav(name, 2 + 0.6 * i, (t) => 0.3 * Math.min(1, t * 2) * (sine(110 * (i + 1), t) + 0.4 * sine(221 * (i + 1), t)))),
    ...drum(['Bucle de calle 92 bpm', 'Bucle roto 140 bpm', 'Bucle lento 70 bpm'], (name, i) => wav(name, 2.4, (t) => hit(t % (0.2 + 0.08 * i), 0, 18 + i * 4) * (0.6 * sine(60 + i * 60, t) + noise() * 0.35))),
  ];
};

// ---------- an FL Studio project written byte by byte ----------
const le = (n, v) => Array.from({ length: n }, (_, i) => Math.floor(v / 2 ** (8 * i)) & 255);
const utf16 = (t) => [...t].flatMap((c) => le(2, c.charCodeAt(0))).concat(0, 0);
const num = (id, v) => [id, ...le(id < 64 ? 1 : id < 128 ? 2 : 4, v)];
const data = (id, bytes) => { const size = []; let n = bytes.length; do { size.push((n & 127) | (n > 127 ? 128 : 0)); n >>= 7; } while (n); return [id, ...size, ...bytes]; };
const text = (id, t) => data(id, utf16(t));
const note = (o) => [...le(4, o.at * 24), ...le(2, 0x4000), ...le(2, o.channel ?? 0), ...le(4, (o.length ?? 1) * 24), ...le(2, o.pitch ?? 60), ...le(2, 0), 120, 0, 64, 0, 64, o.velocity ?? 100, 128, 128];
const channel = (id, name, o = {}) => [num(64, id), num(21, o.type ?? 0), num(0, 1), text(201, o.plugin ?? ''), text(192, name), ...(o.sample ? [text(196, o.sample)] : []), num(128, o.color ?? 0), data(219, [...le(4, 6400), ...le(4, 10000)])].flat();
const pattern = (id, name, notes) => [num(65, id), text(193, name), data(224, notes.flatMap(note))].flat();
const clip = (o) => { const b = [...le(4, o.at * 24), ...le(2, 20480), ...le(2, 20480 + o.pattern), ...le(4, o.length * 24), ...le(2, 499 - o.lane), ...le(2, 0), ...le(2, 0x78), ...le(2, 0x40), ...le(4, 0), ...le(4, 0xffffffff), ...le(4, 0xffffffff)]; return [...b, ...new Array(60 - b.length).fill(0)]; };
const steps = (list, o = {}) => list.map((at) => ({ at, length: 0, ...o }));

function flp() {
  const channels = [['Bombo', { sample: 'Bombo 1.wav', color: 0x3050e0 }], ['Caja', { sample: 'Caja 2.wav', color: 0x40a0f0 }], ['Charles', { sample: 'Charles.wav', color: 0x60d0d0 }],
    ['Bajo', { plugin: 'BooBass', type: 2, color: 0xd07030 }], ['Acordes', { plugin: 'FL Keys', type: 2, color: 0xc050a0 }], ['Melodía', { plugin: 'Sytrus', type: 2, color: 0x80c050 }]];
  const chords = [[57, 60, 64], [53, 57, 60], [48, 52, 55], [55, 59, 62]];
  const body = [
    data(199, [...'21.0.3.3517'].map((c) => c.charCodeAt(0)).concat(0)), num(28, 1), num(17, 4), num(18, 4), num(11, 0), num(156, 104000), text(194, 'Luces de invierno'),
    ...channels.map(([name, o], i) => channel(i, name, o)),
    pattern(1, 'Ritmo', [...steps([0, 6, 8, 14]), ...steps([4, 12], { channel: 1 }), ...steps([0, 2, 4, 6, 8, 10, 12, 14], { channel: 2 })]),
    pattern(2, 'Acordes', chords.flatMap((c, i) => c.map((pitch) => ({ at: i * 16, length: 16, channel: 4, pitch })))),
    pattern(3, 'Bajo', chords.flatMap((c, i) => [0, 6, 8, 14].map((x) => ({ at: i * 16 + x, length: 2, channel: 3, pitch: c[0] - 24 })))),
    pattern(4, 'Melodía', [[0, 6, 76], [8, 4, 74], [12, 4, 72], [16, 12, 69], [32, 6, 67], [40, 8, 72], [48, 14, 71]].map(([at, length, pitch]) => ({ at, length, channel: 5, pitch }))),
    num(99, 0), data(233, [[1, 0, 256, 0], [2, 0, 256, 1], [3, 64, 192, 2], [4, 128, 128, 3]].flatMap(([pat, at, length, lane]) => clip({ pattern: pat, at, length, lane }))),
  ].flat();
  const word = (t) => [...t].map((c) => c.charCodeAt(0));
  return { name: 'Luces de invierno.flp', type: 'application/octet-stream', bytes: Buffer.from([...word('FLhd'), ...le(4, 6), ...le(2, 0), ...le(2, channels.length), ...le(2, 96), ...word('FLdt'), ...le(4, body.length), ...body]) };
}
export const invented = { sung, samples, shelf, flp };
