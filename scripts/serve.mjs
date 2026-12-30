// Minimal static file server for local development (no dependencies).
// Binds to 127.0.0.1 only so the app is never exposed on the network.
import { createServer } from 'node:http';
import { mkdir, readFile, rename, stat, statfs, writeFile } from 'node:fs/promises';
import { extname, join, normalize, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { aiEngine } from './ai-engine.mjs';
import { coverEngine } from './cover-engine.mjs';
import { songShelf } from './song-shelf.mjs';
import { vstEngine } from './vst-engine.mjs';

const ROOT = resolve(fileURLToPath(new URL('..', import.meta.url)));
const PORT = Number(process.env.PORT ?? 5180);
const HOST = '127.0.0.1';

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.webmanifest': 'application/manifest+json',
  '.wav': 'audio/wav',
  '.ogg': 'audio/ogg',
  '.md': 'text/plain; charset=utf-8',
};

const EXPORTS = join(ROOT, 'exports');
const MAX_UPLOAD = 200 * 1024 * 1024;

/** POST /__export?name=file.wav saves a render into ./exports (local development only, never overwrites). */
async function saveExport(req, res, url) {
  const name = (url.searchParams.get('name') ?? '').replace(/[^a-zA-Z0-9._-]/g, '-').slice(0, 120);
  if (!/\.(wav|json)$/.test(name)) return res.writeHead(400).end('Only .wav or .json');
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > MAX_UPLOAD) return res.writeHead(413).end('Too large');
    chunks.push(chunk);
  }
  await mkdir(EXPORTS, { recursive: true });
  let target = join(EXPORTS, name);
  for (let i = 2; await stat(target).then(() => true, () => false); i++) target = join(EXPORTS, name.replace(/(\.\w+)$/, `-${i}$1`));
  await writeFile(target, Buffer.concat(chunks));
  res.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify({ saved: target, bytes: size }));
}

const BACKUPS = join(ROOT, 'data', 'copias');
const MAX_SONG = 20 * 1024 * 1024;
const MIN_FREE = 1024 ** 3;

/** POST /__backup?name=song&id=song-id keeps the latest copy of each song per day as a file (no audio takes). */
async function saveBackup(req, res, url) {
  const id = url.searchParams.get('id') ?? '';
  const name = (url.searchParams.get('name') ?? '').replace(/[^\p{L}\p{N}-]/gu, '-').slice(0, 60) || 'cancion';
  if (!/^[\w-]{1,64}$/.test(id)) return res.writeHead(400).end('Bad id');
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > MAX_SONG) return res.writeHead(413).end('Too large');
    chunks.push(chunk);
  }
  const body = Buffer.concat(chunks);
  if (!Array.isArray(JSON.parse(body.toString('utf8'))?.tracks)) return res.writeHead(400).end('Not a project');
  await mkdir(BACKUPS, { recursive: true });
  const disk = await statfs(BACKUPS);
  if (disk.bavail * disk.bsize < MIN_FREE) return res.writeHead(507).end('Disk almost full');
  const day = new Date().toLocaleDateString('sv'); // local YYYY-MM-DD
  const target = join(BACKUPS, `${day}_${name}_${id.slice(-8)}.json`);
  // Write aside and rename: a power cut never leaves half a file.
  await writeFile(`${target}.tmp`, body);
  await rename(`${target}.tmp`, target);
  res.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify({ saved: size }));
}

const ai = aiEngine(ROOT);
const vst = vstEngine(ROOT);
const covers = coverEngine(ROOT);
const shelf = songShelf(ROOT);
const isOwnHost = (req) => [`${HOST}:${PORT}`, `localhost:${PORT}`].includes(req.headers.host);
/** Only this app's own page may write: another website open in the browser must not. */
const isOwnPage = (req) => isOwnHost(req) && req.headers.origin === `http://${req.headers.host}`;

const server = createServer(async (req, res) => {
  try {
    const url = new URL(req.url ?? '/', `http://${HOST}`);
    if (!isOwnHost(req)) return res.writeHead(403).end('Forbidden');
    if (req.method === 'POST') {
      if (!isOwnPage(req)) return res.writeHead(403).end('Forbidden');
      if (url.pathname === '/__export') return await saveExport(req, res, url);
      if (url.pathname === '/__backup') return await saveBackup(req, res, url);
      if (url.pathname.startsWith('/__ai/')) return await ai.post(req, res, url);
      if (url.pathname.startsWith('/__cover/')) return await covers.post(req, res, url);
      if (url.pathname.startsWith('/__vst/')) return await vst.post(req, res, url);
      return res.writeHead(404).end('Not found');
    }
    if (url.pathname.startsWith('/__ai/')) return isOwnHost(req) ? await ai.get(req, res, url) : res.writeHead(403).end('Forbidden');
    if (url.pathname.startsWith('/__cover/')) return await covers.get(req, res, url);
    if (url.pathname.startsWith('/__vst/')) return await vst.get(req, res, url);
    if (url.pathname.startsWith('/__songs/')) return await shelf.get(req, res, url);
    let path = decodeURIComponent(url.pathname);
    if (path.endsWith('/')) path += 'index.html';
    const file = normalize(join(ROOT, path));
    if (!file.startsWith(ROOT + sep) || /[\\/](data|\.git|nova-engines\.json)([\\/]|$)/i.test(file.slice(ROOT.length))) {
      res.writeHead(403).end('Forbidden');
      return;
    }
    const info = await stat(file);
    if (!info.isFile()) throw new Error('not a file');
    const body = await readFile(file);
    res.writeHead(200, {
      'Content-Type': TYPES[extname(file)] ?? 'application/octet-stream',
      'Cache-Control': 'no-store',
    });
    res.end(body);
  } catch {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }).end('Not found');
  }
});

// Closing the studio gives the card back and leaves what was waiting on the list for the next time.
for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.once(signal, () => { ai.close().catch(() => {}).finally(() => process.exit(0)); });

server.listen(PORT, HOST, () => {
  console.log(`Nova DAW running at http://${HOST}:${PORT}/`);
});
