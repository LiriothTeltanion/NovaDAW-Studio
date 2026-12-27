// Stands in for the native helper: same orders and answers, no plugin and no window.
// Its instrument plays one sine per note; its effect halves the sound. The saved sound is a gain in text.
import { appendFileSync, createReadStream, readFileSync, writeFileSync, writeSync } from 'node:fs';
import { createInterface } from 'node:readline';

const say = (x) => process.stdout.write(`${JSON.stringify(x)}\n`);
const ID = { synth: 'A'.repeat(32), effect: 'B'.repeat(32), empty: 'C'.repeat(32) };
const [mode, file = '', id] = process.argv.slice(2);

function wav(path, data) {
  const head = Buffer.alloc(58);
  head.write('RIFF', 0);
  head.writeUInt32LE(50 + data.length * 4, 4);
  head.write('WAVEfmt ', 8);
  head.writeUInt32LE(18, 16);
  head.writeUInt16LE(3, 20);
  head.writeUInt16LE(2, 22);
  head.writeUInt32LE(48000, 24);
  head.writeUInt32LE(384000, 28);
  head.writeUInt16LE(8, 32);
  head.writeUInt16LE(32, 34);
  head.write('fact', 38);
  head.writeUInt32LE(4, 42);
  head.writeUInt32LE(data.length / 2, 46);
  head.write('data', 50);
  head.writeUInt32LE(data.length * 4, 54);
  writeFileSync(path, Buffer.concat([head, Buffer.from(data.buffer)]));
}

if (mode === 'scan') {
  const kind = /broken/.test(file) ? null : /effect/.test(file) ? 'effect' : /empty/.test(file) ? 'empty' : 'synth';
  if (!kind) process.exit(70);
  if (!id) say({ type: 'class', id: ID[kind], name: `Fake ${kind}`, vendor: 'Test', version: '1.0', kind: kind === 'effect' ? 'effect' : 'instrument', categories: [] }), say({ type: 'done' });
  else say({ type: 'probe', peak: kind === 'empty' ? 0 : 0.5, load: 0.1, settle: 0, latency: 0, state: 4, windows: [] });
} else if (mode === 'folder') say({ type: 'folder', path: process.env.FAKE_FOLDER ?? null });
else {
  const job = { note: [], cents: [] };
  const lines = createInterface({ input: process.stdin });
  let live = false;
  lines.on('line', (line) => {
    if (live) return order(line);
    if (line === 'go') { live = mode === 'live'; return start(); }
    const [word] = line.split(' ', 1);
    const rest = line.slice(word.length + 1);
    if (word === 'note' || word === 'cents') job[word].push(rest.split(' ').map(Number));
    else job[word] = rest;
  });
  if (mode === 'live') lines.on('close', () => process.exit(0));

  const start = () => {
    if (/crash/.test(job.module)) process.exit(70);
    if (mode === 'bend') { appendFileSync(`${job.module}.log`, 'bend\n'); say({ type: 'bend', up: 300, down: 200 }); return process.stdin.destroy(); }
    if (mode === 'picture') {
      const aside = file === 'aside';
      if (/empty/.test(job.module) && !aside) return say({ type: 'picture', ok: false, windows: [] });
      writeFileSync(job.output, 'png');
      return say({ type: 'picture', ok: true, windows: /effect/.test(job.module) ? ['Activate your licence'] : [] });
    }
    if (live) {
      if (job.window === '1' && /empty/.test(job.module)) process.exit(70);
      say({ type: 'open', block: 256, latency: 0, chain: Object.keys(job).filter((k) => /^fx\dmodule$/.test(k)).length });
      if (job.window === '1') say({ type: 'window', open: true });
      if (job.stream) createReadStream('', { fd: 4 }).on('data', (d) => writeSync(3, Buffer.from(new Float32Array(new Uint8Array(d).buffer).map((v) => v * 0.5).buffer))).on('error', () => {});
      return undefined;
    }
    const gain = job.state ? Number(readFileSync(job.state, 'utf8')) : 1;
    const input = job.input ? new Float32Array(new Uint8Array(readFileSync(job.input)).buffer) : null;
    const frames = Number(job.frames);
    const out = new Float32Array((frames + 4800) * 2);
    if (input) for (let i = 0; i < Math.min(input.length, out.length); i++) out[i] = input[i] * 0.5 * gain;
    for (const [from, to, pitch, velocity] of job.note) for (let i = from; i < to && i < out.length / 2; i++) {
      const v = Math.sin((2 * Math.PI * 440 * 2 ** ((pitch - 69) / 12) * (i - from)) / 48000) * velocity * gain * 0.5;
      out[i * 2] += v;
      out[i * 2 + 1] += v;
    }
    wav(job.output, out);
    if (job.up) appendFileSync(`${job.module}.log`, `range ${job.up} ${job.down} points ${job.cents.length}\n`);
    say({ type: 'done', frames: out.length / 2, latency: 0, peak: 0.5, load: 0, settle: 0, work: 0, windows: [] });
    process.stdin.destroy();
    return undefined;
  };
  const knobs = [[7, 'Cutoff', 'Hz', 'Filter', 0, 0.5, 0.5], [9, 'Mode', '', 'Filter', 2, 0, 0]];
  const words = ([id, , , , , , v]) => [id, v, id === 9 ? ['Low', 'Band', 'High'][Math.round(v * 2)] : String(Math.round(v * 1000))];
  const order = (line) => {
    const [word, value, next] = line.split(' ');
    if (word === 'params') say({ type: 'params', from: 0, total: 2, list: knobs.map((k) => [...k, words(k)[2]]) });
    if (word === 'read') say({ type: 'values', list: knobs.map(words) });
    if (word === 'names') say({ type: 'names', id: Number(value), list: ['Low', 'Band', 'High'] });
    if (word === 'set') { const k = knobs.find((x) => x[0] === Number(value)); k[6] = Number(next); say({ type: 'values', list: [words(k)] }); }
    if (word === 'on') writeSync(3, Buffer.from(new Float32Array(512).fill(0.25).buffer));
    if (word === 'save') { writeFileSync(job.save, '0.5'); say({ type: 'state', ok: true, tag: value }); }
    if (word === 'show') say({ type: 'window', open: true });
    if (word === 'quit') { say({ type: 'closed' }); setTimeout(() => process.exit(0), 20); }
  };
}
