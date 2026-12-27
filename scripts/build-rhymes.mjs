// Turns the CMU Pronouncing Dictionary (BSD licence, see js/engine/data/LICENSE-cmudict.txt) into the small table the
// lyric tools read: words grouped by how they end and where they are stressed.
// Usage: node scripts/build-rhymes.mjs <cmudict.dict> <LICENSE>
import { copyFile, readFile, writeFile } from 'node:fs/promises';

const [source, licence] = process.argv.slice(2);
if (!source || !licence) {
  console.error('Usage: node scripts/build-rhymes.mjs <cmudict.dict> <LICENSE>');
  process.exit(1);
}
const out = new URL('../js/engine/data/', import.meta.url);
const groups = new Map();
let kept = 0;
for (const line of (await readFile(source, 'utf8')).split('\n')) {
  const [word, ...sounds] = line.replace(/#.*/, '').trim().split(/\s+/);
  if (!word || !/^[a-z][a-z']{0,14}$/.test(word) || !sounds.length) continue; // no second readings, no symbols
  const stress = sounds.filter((s) => /\d/.test(s)).map((s) => s.at(-1));
  if (!stress.length) continue;
  // The rhyme starts at the last main stress; a word with none is sung on its last vowel.
  let from = sounds.findLastIndex((s) => s.endsWith('1'));
  if (from < 0) from = sounds.findLastIndex((s) => /\d/.test(s));
  const tail = sounds.slice(from).map((s) => s.replace(/\d/, '')).join('-');
  const key = `${tail}|${stress.map((x) => (x === '0' ? 0 : 1)).join('')}`;
  groups.set(key, [...(groups.get(key) ?? []), word]);
  kept++;
}
const text = [...groups].sort(([a], [b]) => (a < b ? -1 : 1)).map(([key, words]) => `${key}|${words.join(' ')}`).join('\n');
await writeFile(new URL('english-sounds.txt', out), text);
await copyFile(licence, new URL('LICENSE-cmudict.txt', out));
console.log(`${kept} words, ${groups.size} groups, ${(text.length / 1024).toFixed(0)} KB`);
