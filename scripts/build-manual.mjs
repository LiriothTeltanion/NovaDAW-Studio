// Writes docs/MANUAL.md and its drawings from js/manual/. Usage: node scripts/build-manual.mjs
import { mkdir, writeFile } from 'node:fs/promises';
import { DIAGRAM_IDS, diagram } from '../js/manual/diagrams.js';
import { manualMarkdown } from '../js/manual/markdown.js';

const docs = new URL('../docs/', import.meta.url);
await mkdir(new URL('manual/', docs), { recursive: true });
await writeFile(new URL('MANUAL.md', docs), manualMarkdown());
for (const id of DIAGRAM_IDS) await writeFile(new URL(`manual/${id}.svg`, docs), `${diagram(id, { fixed: true })}\n`);
console.log(`docs/MANUAL.md and ${DIAGRAM_IDS.length} drawings`);
