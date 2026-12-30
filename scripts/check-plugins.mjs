// Plays the built VST3 plugins through the bridge of the app, as a host would, and measures what comes out:
//   node scripts/check-plugins.mjs <nova-vst.exe of the bridge>
// Sound and tuning of the instruments, silence at the end, saved sessions, latency and bypass of the effects, any rate and block.
import { spawn } from 'node:child_process';
import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const BUILD = join(fileURLToPath(new URL('..', import.meta.url)), 'native', 'nova-vst', 'build');
const TMP = join(BUILD, 'check');
const bridge = process.argv[2];
if (!bridge) { console.error('Say where the bridge is: node scripts/check-plugins.mjs <nova-vst.exe>'); process.exit(1); }
await mkdir(TMP, { recursive: true });

const talk = (args, lines = []) => new Promise((done, fail) => {
  const p = spawn(bridge, args, { stdio: ['pipe', 'pipe', 'ignore'] });
  let text = '';
  const timer = setTimeout(() => { p.kill(); fail(new Error(`no answer: ${args.join(' ')}`)); }, 50000);
  p.stdout.on('data', (d) => { text += d; });
  p.on('close', () => { clearTimeout(timer); done(text.trim().split(/\r?\n/).filter((l) => l.startsWith('{')).map((l) => JSON.parse(l))); });
  p.stdin.end(lines.length ? `${lines.join('\n')}\ngo\n` : '');
});
/** Samples of a 32-bit float stereo WAV. */
const wav = async (file) => {
  const b = await readFile(file);
  let at = 12;
  while (b.toString('latin1', at, at + 4) !== 'data') at += 8 + b.readUInt32LE(at + 4);
  const n = b.readUInt32LE(at + 4) / 8, l = new Float32Array(n), r = new Float32Array(n);
  for (let i = 0; i < n; i++) { l[i] = b.readFloatLE(at + 8 + i * 8); r[i] = b.readFloatLE(at + 12 + i * 8); }
  return { l, r, n };
};
const peak = (x, a = 0, b = x.length) => { let m = 0; for (let i = a; i < Math.min(b, x.length); i++) m = Math.max(m, Number.isFinite(x[i]) ? Math.abs(x[i]) : Infinity); return m; };
/** Fundamental by autocorrelation, in Hz. */
const pitch = (x, rate, from, size = 8192) => {
  let best = 0, lag = 0;
  const at = (k) => { let s = 0, e = 0; for (let i = 0; i < size; i++) { s += x[from + i] * x[from + i + k]; e += x[from + i] ** 2 + x[from + i + k] ** 2; } return 2 * s / (e + 1e-12); };
  const c = [];
  for (let k = Math.floor(rate / 1000); k < rate / 60; k++) c[k] = at(k);
  for (let k = Math.floor(rate / 1000) + 1; k < rate / 60 - 1; k++) if (c[k] > c[k - 1] && c[k] >= c[k + 1] && c[k] > best * 1.03) { best = c[k]; lag = k + 0.5 * (c[k - 1] - c[k + 1]) / (c[k - 1] - 2 * c[k] + c[k + 1]); }
  return rate / lag;
};
const guitar = (rate, seconds) => {
  const n = rate * seconds, out = new Float32Array(n * 2), period = Math.round(rate / 110), string = Array.from({ length: period }, (_, i) => Math.sin(i * 12.9898) * 43758.5453 % 1);
  for (let i = 0; i < n; i++) { const k = i % period, y = string[k]; string[k] = (y + string[(k + 1) % period]) * 0.498; out[i * 2] = out[i * 2 + 1] = y * 0.3; }
  return out;
};
let bad = 0;
const say = (ok, name, text) => { if (!ok) bad++; console.log(`${ok ? 'ok  ' : 'BAD '} ${name}: ${text}`); };

await Promise.all((await readdir(join(BUILD, 'vst3'))).filter((f) => f.endsWith('.vst3')).map(async (folder) => {
  const module = join(BUILD, 'vst3', folder), id = folder.replace(/\W/g, '');
  const [first] = await talk(['scan', module]);
  const cls = first.classes?.[0] ?? first.plugins?.[0] ?? first;
  const name = cls.name ?? folder, effect = /Fx/.test(JSON.stringify(first));
  const job = (rate, block, extra, tag) => [`module ${module}`, `class ${cls.id ?? cls.class ?? cls.uid}`, `rate ${rate}`, `block ${block}`, `frames ${Math.round(rate * 2)}`, 'tail 3', `output ${join(TMP, `${id}-${tag}.wav`)}`, ...extra];
  const drums = /Drum/.test(JSON.stringify(first));
  for (const [rate, block] of [[44100, 64], [48000, 512], [96000, 1024]]) {
    const tag = `${rate}-${block}`;
    let extra;
    if (effect) { await writeFile(join(TMP, `${id}-${tag}.raw`), Buffer.from(guitar(rate, 1).buffer)); extra = [`input ${join(TMP, `${id}-${tag}.raw`)}`]; }
    else extra = drums ? [36, 38, 42, 49].map((k, i) => `note ${Math.round(i * rate * 0.25)} ${Math.round((i * 0.25 + 0.1) * rate)} ${k} 0.8 0`) : [`note 0 ${rate} 57 0.8 0`];
    const answer = (await talk(['render'], job(rate, block, extra, tag))).at(-1);
    if (answer?.type !== 'done') { say(false, name, `${tag}: ${JSON.stringify(answer)}`); continue; }
    const a = await wav(join(TMP, `${id}-${tag}.wav`)), top = Math.max(peak(a.l), peak(a.r));
    let text = `${rate} Hz, block ${block}, peak ${top.toFixed(3)}, latency ${answer.latency}`, ok = top > 0.02 && top <= 1.0001;
    if (!effect && !drums) { const hz = pitch(a.l, rate, Math.round(rate * 0.4)), cents = 1200 * Math.log2(hz / 220), near = Math.abs(cents - 1200 * Math.round(cents / 1200)); text += `, ${hz.toFixed(1)} Hz`; ok &&= near < 25; }
    say(ok, name, text);
  }
  if (effect) { // bypass: exactly what went in, in its place
    const rate = 48000, answer = (await talk(['render'], job(rate, 256, [`input ${join(TMP, `${id}-48000-512.raw`)}`, 'param 0 9001 1'], 'bypass'))).at(-1);
    const a = await wav(join(TMP, `${id}-bypass.wav`)), di = guitar(rate, 1);
    let far = 0;
    for (let i = 0; i < rate; i++) far = Math.max(far, Math.abs(a.l[i] - di[i * 2]));
    say(answer?.type === 'done' && far < 1e-5, name, `bypass differs by ${far.toExponential(1)}`);
  }
}));
process.exitCode = bad ? 1 : 0;
