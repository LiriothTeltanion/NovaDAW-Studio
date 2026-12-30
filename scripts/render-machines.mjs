// Records the synthesized drum machines of the app, hit by hit, so that the VST3 «Nova Batería» can play them too.
//   node scripts/render-machines.mjs --playwright <project folder that has playwright>
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { extname, join, normalize, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { MACHINES } from './plugin-drums.mjs';

const ROOT = resolve(fileURLToPath(new URL('..', import.meta.url)));
const OUT = join(ROOT, 'native', 'nova-vst', 'build', 'machines');
const at = process.argv.indexOf('--playwright');
if (at < 0) { console.error('Usage: node scripts/render-machines.mjs --playwright <project folder that has playwright>'); process.exit(1); }
const { chromium } = createRequire(join(resolve(process.argv[at + 1]), 'package.json'))('playwright');

const PIECES = [
  ['kick', 'kick', 0, 2], ['snare', 'snare', 0, 1.4], ['clap', 'clap', 0, 1], ['rim', 'rim', 0, 0.4], ['hat', 'hat', 0, 0.4], ['openhat', 'openhat', 0, 1], ['ride', 'ride', 0, 2], ['crash', 'crash', 0, 3.2],
  ['tom', 'tom', 5, 1.4], ['tom-medio', 'tom', 0, 1.4], ['tom-suelo', 'tom', -5, 1.6], ['tom-hondo', 'tom', -8, 1.8], ['perc', 'perc', 0, 0.4], ['cowbell', 'cowbell', 0, 0.8], ['china', 'crash', 4, 2.6], ['splash', 'crash', 7, 1.2],
];

const TYPES = { '.js': 'text/javascript', '.html': 'text/html', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.webp': 'image/webp' };
const server = createServer(async (q, a) => {
  try {
    const path = normalize(decodeURIComponent(new URL(q.url, 'http://x').pathname)).replace(/^[\\/]+/, '') || 'index.html';
    const body = await readFile(join(ROOT, path));
    a.writeHead(200, { 'content-type': TYPES[extname(path)] ?? 'application/octet-stream' });
    a.end(body);
  } catch { a.writeHead(404); a.end(); }
});
await new Promise((r) => { server.listen(0, '127.0.0.1', r); });
const browser = await chromium.launch({ args: ['--mute-audio'] });
const page = await browser.newPage();
await page.goto(`http://127.0.0.1:${server.address().port}/`);

function wav(floats, rate) {
  const b = Buffer.alloc(44 + floats.length * 3);
  b.write('RIFF'); b.writeUInt32LE(36 + floats.length * 3, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22);
  b.writeUInt32LE(rate, 24); b.writeUInt32LE(rate * 3, 28); b.writeUInt16LE(3, 32); b.writeUInt16LE(24, 34); b.write('data', 36); b.writeUInt32LE(floats.length * 3, 40);
  floats.forEach((x, i) => b.writeIntLE(Math.round(Math.max(-1, Math.min(1, x)) * 8388607), 44 + i * 3, 3));
  return b;
}
for (const [id, name, desc, all, more] of MACHINES) {
  const folder = join(OUT, id);
  await mkdir(folder, { recursive: true });
  const zones = [];
  for (const [piece, kind, tune, seconds] of PIECES) {
    const steady = ['kick', 'cowbell', 'rim'].includes(kind);
    const jobs = [[0.55, 0, 0.72], [1, 0.72, 1]].flatMap(([v, v0, v1]) => Array.from({ length: steady ? 1 : 3 }, (_, r) => ({ v, v0, v1, r })));
    for (const job of jobs) {
      const { data, peak } = await page.evaluate(async ([k, v, length, dp]) => {
        const { playDrum } = await import('./js/audio/instruments.js');
        const ctx = new OfflineAudioContext(1, Math.ceil(length * 48000), 48000);
        playDrum(ctx, k, 0, v, ctx.destination, dp);
        const x = (await ctx.startRendering()).getChannelData(0);
        let top = 0;
        for (const y of x) top = Math.max(top, Math.abs(y));
        let end = x.length;
        while (end > 480 && Math.abs(x[end - 1]) < top * 0.0004) end--;
        return { data: Array.from(x.subarray(0, end), (y) => y / (top || 1) * 0.97), peak: top / 0.97 };
      }, [kind, job.v, seconds, { tune, ...all, ...more[kind] }]);
      const f = `${piece}-${Math.round(job.v * 100)}-${job.r}.wav`;
      await writeFile(join(folder, f), wav(data, 48000));
      // The instrument plays 0.9 · strength^1.6: what is stored undoes that at the strength it was recorded with.
      zones.push({ f, p: piece, kind, lo: 0, hi: 127, k: 60, v0: job.v0, v1: job.v1, r: job.r, g: 20 * Math.log10(peak / (0.9 * job.v ** 1.6)) });
    }
  }
  await writeFile(join(folder, 'machine.json'), JSON.stringify({ id, name, desc, zones }));
  console.log(`${name}: ${zones.length} hits`);
}
await browser.close();
server.close();
