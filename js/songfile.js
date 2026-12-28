// Song package (.novadaw): one file with the project and every recorded take, to move or keep a song.
import { decodeWavFloat, encodeWavFloat } from './audio/wav.js';
import { normalizeProject, referencedTakes } from './project.js';
import { getTake, putTake } from './store.js';
import { getCoverImage, putCoverImage } from './cover/store.js';
import { packPlugins, restoreSounds, unpackPlugins } from './vst/songparts.js';
import { makeZip, readZip } from './zip.js';

export async function packSong(p) {
  const files = [{ name: 'proyecto.json', data: JSON.stringify({ ...p, reference: null }, null, 1) }];
  const missing = [];
  for (const id of new Set([...referencedTakes(p), ...p.pool.map((x) => x.id)])) {
    const take = await getTake(id);
    if (take) files.push({ name: `audio/${id}.wav`, data: encodeWavFloat(take.channels, take.sampleRate) });
    else if (referencedTakes(p).has(id)) missing.push(id);
  }
  const takes = files.length - 1;
  const photo = p.cover?.photo && await getCoverImage(p.cover.photo.id).catch(() => null);
  if (photo) files.push({ name: `portada/${p.cover.photo.id}.${{ 'image/png': 'png', 'image/webp': 'webp' }[photo.type] ?? 'jpg'}`, data: new Uint8Array(await photo.arrayBuffer()) });
  files.push(...await packPlugins(p));
  return { blob: makeZip(files), takes, missing };
}

/** Open a .novadaw package or a .json project. Takes already in this browser are left as they are. */
export async function unpackSong(file) {
  const bytes = await file.arrayBuffer();
  if (new Uint8Array(bytes, 0, 1)[0] !== 0x50) {
    const raw = JSON.parse(new TextDecoder().decode(bytes));
    const project = normalizeProject(raw);
    await restoreSounds(raw);
    return { project, takes: 0 };
  }
  const files = readZip(bytes);
  const json = files.get('proyecto.json');
  if (!json) throw new Error('El paquete no contiene una canción de Nova DAW.');
  const project = normalizeProject(JSON.parse(new TextDecoder().decode(json)));
  for (const [name, data] of files) {
    const [, id, type] = name.match(/^portada\/([\w-]{1,64})\.(jpg|png|webp)$/) ?? [];
    if (id && !(await getCoverImage(id))) await putCoverImage(id, new Blob([data], { type: `image/${type === 'jpg' ? 'jpeg' : type}` }));
  }
  let takes = 0;
  for (const [name, data] of files) {
    const id = name.match(/^audio\/([\w-]{1,64})\.wav$/)?.[1];
    if (!id) continue;
    if (!(await getTake(id))) await putTake(id, { ...decodeWavFloat(data), name: project.pool.find((x) => x.id === id)?.name ?? 'Toma', createdAt: new Date().toISOString() });
    takes++;
  }
  await unpackPlugins(files);
  return { project, takes };
}
