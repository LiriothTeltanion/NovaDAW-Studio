// Pictures that belong to covers: photos brought by the person, images from the local model and small previews.
// A database of its own: the ones for songs and takes keep the same version, so older editions still open them.
let promise = null;
function open() {
  promise ??= new Promise((resolve, reject) => {
    const req = indexedDB.open('nova-daw-covers', 1);
    req.onupgradeneeded = () => req.result.createObjectStore('images');
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => { promise = null; reject(req.error); };
  });
  return promise;
}
async function run(mode, fn) {
  const db = await open();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('images', mode);
    const req = fn(tx.objectStore('images'));
    tx.oncomplete = () => resolve(req?.result);
    tx.onerror = tx.onabort = () => reject(tx.error);
  });
}
export const putCoverImage = (id, blob) => run('readwrite', (s) => s.put(blob, id));
export const getCoverImage = (id) => run('readonly', (s) => s.get(id));
export const newImageId = () => `img-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
/** Names the preview of a recipe: another recipe, another preview. */
export function coverKey(cover) {
  let h = 5381;
  for (const c of JSON.stringify(cover)) h = (Math.imul(h, 33) ^ c.codePointAt(0)) >>> 0;
  return `thumb-${h.toString(36)}`;
}
