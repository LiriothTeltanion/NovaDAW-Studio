// Address of a picture. In the single-file edition the pictures travel inside the page (see scripts/pack.mjs).
const made = new Map();

export function asset(path) {
  const packed = globalThis.NOVA_ASSETS?.[path];
  if (!packed) return new URL(path, document.baseURI).href;
  if (!made.has(path)) made.set(path, URL.createObjectURL(new Blob([Uint8Array.from(atob(packed), (c) => c.charCodeAt(0))], { type: path.endsWith('.woff2') ? 'font/woff2' : 'image/webp' })));
  return made.get(path);
}
export const SINGLE_FILE = Boolean(globalThis.NOVA_ASSETS);
