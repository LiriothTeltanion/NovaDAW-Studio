// The shelf: finished songs kept as .novadaw files in data/canciones, so any browser on this computer finds them.
// The folder is private and ignored by Git. The server only reads it: nothing here writes, moves or deletes a song.
import { createReadStream } from 'node:fs';
import { open, readdir, stat } from 'node:fs/promises';
import { join } from 'node:path';

const NAME = /^[^\\/:*?"<>|\x00-\x1f]{1,120}\.novadaw$/i;
const MAX_PROJECT = 20 * 1024 * 1024;

/** Read only the project of a package. It is always the first entry, stored without compression. */
export async function readProject(file) {
  const handle = await open(file, 'r');
  try {
    const head = Buffer.alloc(30);
    await handle.read(head, 0, 30, 0);
    if (head.readUInt32LE(0) !== 0x04034b50 || head.readUInt16LE(8) !== 0) throw new Error('Not a song package');
    const size = head.readUInt32LE(18);
    const nameLength = head.readUInt16LE(26);
    const name = Buffer.alloc(nameLength);
    await handle.read(name, 0, nameLength, 30);
    if (name.toString('utf8') !== 'proyecto.json' || size > MAX_PROJECT) throw new Error('Not a song package');
    const body = Buffer.alloc(size);
    await handle.read(body, 0, size, 30 + nameLength + head.readUInt16LE(28));
    return JSON.parse(body.toString('utf8'));
  } finally {
    await handle.close();
  }
}

export function songShelf(root) {
  const dir = join(root, 'data', 'canciones');
  const known = new Map(); // file → { stamp, row }: a package is read again only when it changes

  async function row(file) {
    const path = join(dir, file);
    const info = await stat(path);
    const stamp = `${info.size}:${info.mtimeMs}`;
    if (known.get(file)?.stamp === stamp) return known.get(file).row;
    const p = await readProject(path);
    const made = {
      file, id: String(p.id), name: String(p.name), bpm: p.bpm, tracks: p.tracks.length, bytes: info.size,
      voice: p.tracks.some((t) => ['voice', 'mic'].includes(t.kind) && p.clips.some((c) => c.track === t.id)),
      ...(p.cover && { cover: p.cover }),
    };
    known.set(file, { stamp, row: made });
    return made;
  }

  return {
    async get(req, res, url) {
      if (url.pathname === '/__songs/') {
        const files = (await readdir(dir).catch(() => [])).filter((f) => NAME.test(f)).sort((a, b) => a.localeCompare(b, 'es', { numeric: true }));
        // One damaged file must not hide the rest.
        const rows = (await Promise.all(files.map((f) => row(f).catch(() => null)))).filter(Boolean);
        return res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }).end(JSON.stringify(rows));
      }
      const file = decodeURIComponent(url.pathname.slice('/__songs/'.length));
      const info = NAME.test(file) ? await stat(join(dir, file)).catch(() => null) : null;
      if (!info?.isFile()) return res.writeHead(404).end('Not found');
      res.writeHead(200, { 'Content-Type': 'application/zip', 'Content-Length': info.size, 'Cache-Control': 'no-store' });
      createReadStream(join(dir, file)).on('error', () => res.destroy()).pipe(res);
    },
  };
}
