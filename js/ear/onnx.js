// The numbers inside an ONNX file, by name. Only what the pitch model needs: no graph, no runtime.

function fields(bytes) {
  const out = [];
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let at = 0;
  const varint = () => {
    let value = 0;
    let scale = 1;
    for (;;) { const b = bytes[at++]; value += (b & 127) * scale; if (b < 128) return value; scale *= 128; }
  };
  while (at < bytes.length) {
    const tag = varint();
    const kind = tag & 7;
    let value;
    if (kind === 0) value = varint();
    else if (kind === 2) { const n = varint(); value = bytes.subarray(at, at + n); at += n; }
    else if (kind === 5) { value = view.getFloat32(at, true); at += 4; }
    else if (kind === 1) { value = view.getFloat64(at, true); at += 8; }
    else throw new Error('This is not a model file');
    out.push([tag >>> 3, value]);
  }
  return out;
}
const text = new TextDecoder();
const ARRAYS = { 1: Float32Array, 6: Int32Array, 7: BigInt64Array, 11: Float64Array };

function tensor(bytes) {
  const t = { name: '', dims: [], type: 0, data: null };
  for (const [id, value] of fields(bytes)) {
    if (id === 1) {
      if (typeof value === 'number') t.dims.push(value);
      else for (let i = 0; i < value.length;) { let v = 0; let s = 1; for (;;) { const b = value[i++]; v += (b & 127) * s; if (b < 128) break; s *= 128; } t.dims.push(v); }
    } else if (id === 2) t.type = value;
    else if (id === 8) t.name = text.decode(value);
    else if (id === 9) t.data = value;
  }
  const Kind = ARRAYS[t.type];
  if (Kind && t.data) t.data = new Kind(t.data.slice().buffer);
  return t;
}

/** @returns {Map<string, { dims: number[], data: Float32Array | Float64Array | Int32Array }>} */
export function weightsOf(buffer) {
  const graph = fields(new Uint8Array(buffer)).find(([id]) => id === 7)?.[1];
  if (!graph) throw new Error('This is not a model file');
  return new Map(fields(graph).filter(([id]) => id === 5).map(([, v]) => tensor(v)).map((t) => [t.name, t]));
}
