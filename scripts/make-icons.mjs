// Draw the Nova DAW app icon (neon wave on a dark rounded square) as PNG and ICO, no dependencies.
// Usage: node scripts/make-icons.mjs
import { writeFileSync, mkdirSync } from 'node:fs';
import { deflateSync } from 'node:zlib';
import { fileURLToPath } from 'node:url';

const OUT = fileURLToPath(new URL('../icons/', import.meta.url));
mkdirSync(OUT, { recursive: true });

const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
function crc32(buf) {
  let c = 0xffffffff;
  for (const b of buf) c = CRC_TABLE[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
}
function png(size, rgba) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  const raw = Buffer.alloc((size * 4 + 1) * size);
  for (let y = 0; y < size; y++) rgba.copy(raw, y * (size * 4 + 1) + 1, y * size * 4, (y + 1) * size * 4);
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
}

const mix = (a, b, t) => a + (b - a) * t;
function distToSegment(px, py, [ax, ay], [bx, by]) {
  const dx = bx - ax;
  const dy = by - ay;
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy)));
  return Math.hypot(px - ax - t * dx, py - ay - t * dy);
}

/** Render at 4× and average down for smooth edges. `maskable` leaves the safe-zone padding. */
function draw(size, { maskable = false } = {}) {
  const ss = 4;
  const S = size * ss;
  const out = Buffer.alloc(size * size * 4);
  const pad = maskable ? 0 : 0.06;
  const radius = maskable ? 0 : 0.22;
  const inset = maskable ? 0.2 : 0.17;
  // A neon «N»-like wave: low-high-low-high, the Nova DAW mark.
  const pts = [[0, 0.78], [0.25, 0.22], [0.5, 0.78], [0.75, 0.22], [1, 0.78]].map(([x, y]) => [inset + x * (1 - 2 * inset), inset + y * (1 - 2 * inset)]);
  const stroke = 0.075;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let r = 0, g = 0, b = 0, a = 0;
      for (let sy = 0; sy < ss; sy++) {
        for (let sx = 0; sx < ss; sx++) {
          const u = (x * ss + sx + 0.5) / S;
          const v = (y * ss + sy + 0.5) / S;
          // Rounded square mask.
          const qx = Math.max(Math.abs(u - 0.5) - (0.5 - pad - radius), 0);
          const qy = Math.max(Math.abs(v - 0.5) - (0.5 - pad - radius), 0);
          if (Math.hypot(qx, qy) > radius + 1e-9 && !maskable) continue;
          // Background: deep violet to near-black, with a magenta glow at the top.
          let cr = mix(22, 7, v), cg = mix(12, 6, v), cb = mix(52, 15, v);
          const glow = Math.max(0, 1 - Math.hypot(u - 0.5, v - 0.15) / 0.6) * 0.35;
          cr += 255 * glow * 0.6; cb += 200 * glow * 0.6;
          let d = Infinity;
          for (let i = 0; i < pts.length - 1; i++) d = Math.min(d, distToSegment(u, v, pts[i], pts[i + 1]));
          const line = Math.max(0, Math.min(1, (stroke / 2 - d) / 0.012 + 0.5));
          const halo = Math.max(0, 1 - d / 0.16) ** 2 * 0.55;
          // Stroke colour: cyan on the left to magenta on the right.
          const lr = mix(62, 255, u), lg = mix(240, 62, u), lb = mix(255, 200, u);
          cr = mix(cr + lr * halo, lr, line); cg = mix(cg + lg * halo, lg, line); cb = mix(cb + lb * halo, lb, line);
          r += Math.min(255, cr); g += Math.min(255, cg); b += Math.min(255, cb); a += 255;
        }
      }
      const n = ss * ss;
      const o = (y * size + x) * 4;
      const cov = a / n / 255;
      out[o] = cov ? r / (a / 255) : 0;
      out[o + 1] = cov ? g / (a / 255) : 0;
      out[o + 2] = cov ? b / (a / 255) : 0;
      out[o + 3] = a / n;
    }
  }
  return png(size, out);
}

const files = {};
for (const size of [16, 32, 48, 180, 192, 256, 512]) files[size] = draw(size);
writeFileSync(`${OUT}icon-192.png`, files[192]);
writeFileSync(`${OUT}icon-512.png`, files[512]);
writeFileSync(`${OUT}apple-touch-icon.png`, files[180]);
writeFileSync(`${OUT}icon-maskable-512.png`, draw(512, { maskable: true }));

// ICO with PNG-compressed entries (Windows Vista and later read these natively).
const sizes = [16, 32, 48, 256];
const header = Buffer.alloc(6 + 16 * sizes.length);
header.writeUInt16LE(0, 0);
header.writeUInt16LE(1, 2);
header.writeUInt16LE(sizes.length, 4);
let offset = header.length;
sizes.forEach((size, i) => {
  const e = 6 + i * 16;
  header[e] = size >= 256 ? 0 : size;
  header[e + 1] = size >= 256 ? 0 : size;
  header.writeUInt16LE(1, e + 4);
  header.writeUInt16LE(32, e + 6);
  header.writeUInt32LE(files[size].length, e + 8);
  header.writeUInt32LE(offset, e + 12);
  offset += files[size].length;
});
writeFileSync(`${OUT}nova-daw.ico`, Buffer.concat([header, ...sizes.map((s) => files[s])]));
console.log('Icons written to', OUT);
