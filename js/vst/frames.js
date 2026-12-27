// Splits the live stream of the local server into its pieces: type (uint32), length (uint32), content.
export const AUDIO = 1;
export const TEXT = 2;
export const STATE = 3;

export function frameReader(onFrame) {
  let rest = new Uint8Array(0);
  return (chunk) => {
    const data = new Uint8Array(rest.length + chunk.length);
    data.set(rest);
    data.set(chunk, rest.length);
    const view = new DataView(data.buffer);
    let at = 0;
    while (data.length - at >= 8) {
      const size = view.getUint32(at + 4, true);
      if (data.length - at - 8 < size) break;
      onFrame(view.getUint32(at, true), data.slice(at + 8, at + 8 + size));
      at += 8 + size;
    }
    rest = data.slice(at);
  };
}
