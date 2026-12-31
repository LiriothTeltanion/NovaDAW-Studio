// Measures finished audio away from the server, so that playback and plugins never wait for it.
// Usage: node engine-listen.mjs <order.json>: { kind: 'takes', files, asked } or { kind: 'stems', files, song } or { kind: 'character', files, spans }
import { readFile } from 'node:fs/promises';
import { basename } from 'node:path';
import { measureTake } from '../js/engine/take-measure.js';
import { measureCharacter } from '../js/engine/take-character.js';
import { SwiftF0 } from '../js/ear/swift-f0.js';
import { drumHits, lineNotes, voiceNotes } from '../js/engine/stem-notes.js';
import { readWav } from './read-wav.mjs';

const order = JSON.parse(await readFile(process.argv[2], 'utf8'));
const say = (x) => console.log(`@@ ${JSON.stringify(x)}`);
const out = [];
for (const [i, file] of order.files.entries()) {
  say({ step: 'Midiendo', fraction: i / order.files.length });
  const { channels, sampleRate } = await readWav(file);
  if (order.kind === 'takes') { out.push(measureTake(channels, sampleRate, order.asked)); continue; }
  if (order.kind === 'character') { out.push(measureCharacter(channels, sampleRate, order.spans[i])); continue; }
  const name = basename(file, '.wav');
  let top = 0;
  for (const c of channels) for (let k = 0; k < c.length; k += 7) top = Math.max(top, Math.abs(c[k]));
  const row = { name, empty: top < 0.01, seconds: channels[0].length / sampleRate };
  if (!row.empty && name === 'vocals') {
    const model = await readFile(new URL('../models/swift-f0/model.onnx', import.meta.url));
    Object.assign(row, voiceNotes(new SwiftF0(new Uint8Array(model).buffer), channels, sampleRate, order.song));
  }
  if (!row.empty && name === 'bass') Object.assign(row, lineNotes(channels, sampleRate, { ...order.song, low: true }));
  if (!row.empty && name === 'drums') Object.assign(row, drumHits(channels, sampleRate, order.song));
  out.push(row);
}
say({ result: out });
