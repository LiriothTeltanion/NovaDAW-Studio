// Only an explicitly local studio can use the companion server. A static
// deployment must never send a song, idea, reference track or lyric to its host.
export function hasLocalServer(address) {
  if (!address || address.protocol !== 'http:') return false;
  return ['127.0.0.1', 'localhost'].includes(address.hostname)
    && ['/', '/index.html'].includes(address.pathname);
}

export const LOCAL_SERVER = hasLocalServer(globalThis.location);
