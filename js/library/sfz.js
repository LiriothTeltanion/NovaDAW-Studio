// Reader of SFZ instruments, the open text format of most free sample libraries.
// It turns a .sfz (with its includes) into plain zones: which file sounds for which key and strength.

const LIMITS = { files: 6000, regions: 40000, text: 24 * 1024 * 1024 };
const NOTE = { c: 0, d: 2, e: 4, f: 5, g: 7, a: 9, b: 11 };

/** «c#4», «Bb3» or «60» → MIDI number (c4 = 60), or null. */
export function sfzKey(text) {
  const t = String(text).trim().toLowerCase();
  if (/^-?\d+$/.test(t)) return Number(t);
  const m = t.match(/^([a-g])([#b♯♭]?)(-?\d+)$/);
  if (!m) return null;
  return NOTE[m[1]] + (m[2] === '#' || m[2] === '♯' ? 1 : m[2] ? -1 : 0) + (Number(m[3]) + 1) * 12;
}

/** Join and tidy a path; «..» never climbs above the library folder. */
export function joinPath(...parts) {
  const out = [];
  for (const piece of parts.join('/').replaceAll('\\', '/').split('/')) {
    if (!piece || piece === '.') continue;
    if (piece === '..') out.pop();
    else out.push(piece);
  }
  return out.join('/');
}
const folderOf = (path) => path.slice(0, path.lastIndexOf('/') + 1);

/** Replace every #include with its text. Included paths start at the folder of the main file. */
async function expand(path, read, given = {}) {
  const root = folderOf(path);
  const defines = new Map(Object.entries(given));
  const texts = new Map();
  let files = 0;
  let size = 0;
  const load = async (file, depth) => {
    if (++files > LIMITS.files || depth > 12) throw new Error('El instrumento SFZ incluye demasiados archivos.');
    if (!texts.has(file)) texts.set(file, (await read(file)).replace(/^\uFEFF/, '').replace(/\/\*[\s\S]*?\*\//g, ' '));
    const text = texts.get(file);
    size += text.length;
    if (size > LIMITS.text) throw new Error('El instrumento SFZ es demasiado grande.');
    const out = [];
    for (const raw of text.split(/\r\n|\r|\n/)) {
      let line = raw.replace(/\/\/.*$/, '');
      for (const [, name, value] of line.matchAll(/#define\s+(\$\w+)\s+(\S+)/g)) defines.set(name, value);
      line = line.replace(/#define\s+\$\w+\s+\S+/g, ' ');
      // Longer names first, so that $KEYSWITCH is not read as $KEY.
      if (line.includes('$')) for (const name of [...defines.keys()].sort((a, b) => b.length - a.length)) line = line.replaceAll(name, defines.get(name));
      let rest = line;
      for (let m; (m = rest.match(/#include\s+"([^"]+)"/)); rest = rest.slice(m.index + m[0].length)) {
        out.push(rest.slice(0, m.index), await load(joinPath(root, m[1]), depth + 1));
      }
      out.push(rest);
    }
    return out.join('\n');
  };
  return load(path, 0);
}

/** Opcodes of one line. Sample names may contain spaces, so a value runs up to the next «name=». */
function opcodes(text, into) {
  const marks = [...text.matchAll(/(?:^|\s)([a-z_][\w#]*)=/gi)];
  marks.forEach((m, i) => {
    const from = m.index + m[0].length;
    const value = text.slice(from, marks[i + 1]?.index ?? text.length).trim();
    into[m[1].toLowerCase()] = value;
  });
}

/** Headers of a flattened file in order: { kind, ops }. */
export function sfzBlocks(text) {
  const blocks = [];
  const parts = text.split(/<(\w+)>/);
  for (let i = 1; i < parts.length; i += 2) {
    const ops = {};
    for (const line of parts[i + 1].split('\n')) if (line.includes('=')) opcodes(line, ops);
    blocks.push({ kind: parts[i].toLowerCase(), ops });
  }
  return blocks;
}

const ALIASES = { pitch: 'tune', loopstart: 'loop_start', loopend: 'loop_end', loopmode: 'loop_mode', gain: 'volume', bendup: 'bend_up' };
const number = (value, fallback) => (Number.isFinite(Number.parseFloat(value)) ? Number.parseFloat(value) : fallback);

/**
 * Read a .sfz as { zones, arts, controls }.
 * @param {string} path main file, relative to the library
 * @param {(path: string) => Promise<string>} read gives the text of a file of the library
 * @param {{ cc?: object, defines?: object }} [options] positions of its controls (0…1) and values for its $variables
 */
export async function readSfz(path, read, { cc: fixed = {}, defines } = {}) {
  const blocks = sfzBlocks(await expand(path, read, defines));
  const levels = { global: {}, master: {}, group: {} };
  const control = {};
  const cc = {};
  const labels = {};
  const raw = [];
  for (const { kind, ops } of blocks) {
    if (kind === 'control') {
      Object.assign(control, ops);
      for (const [key, value] of Object.entries(ops)) {
        const set = key.match(/^set_(hd)?cc(\d+)$/);
        if (set) cc[set[2]] = number(value, 0) / (set[1] ? 1 : 127);
        const label = key.match(/^label_cc(\d+)$/);
        if (label) labels[label[1]] = value;
      }
    } else if (kind === 'global') Object.assign(levels, { global: ops, master: {}, group: {} });
    else if (kind === 'master') Object.assign(levels, { master: ops, group: {} });
    else if (kind === 'group') levels.group = ops;
    else if (kind === 'region') {
      if (raw.length >= LIMITS.regions) throw new Error('El instrumento SFZ tiene demasiadas zonas.');
      raw.push({ ...levels.global, ...levels.master, ...levels.group, ...ops, base: control.default_path ?? '' });
    }
  }
  Object.assign(cc, fixed);
  const root = folderOf(path);
  const zones = [];
  for (const source of raw) {
    const zone = toZone(source, cc, root);
    if (zone) zones.push(zone);
  }
  return { zones, arts: articulations(zones), controls: Object.entries(labels).map(([id, name]) => ({ id, name, value: cc[id] ?? 0 })) };
}

/** One region as a zone, or null when it makes no sound of its own at the resting position of its controls. */
function toZone(source, cc, root) {
  const o = {};
  for (const [key, value] of Object.entries(source)) o[ALIASES[key] ?? key] = value;
  if (!o.sample || o.sample.startsWith('*')) return null;
  if (o.trigger && !['attack', 'first'].includes(o.trigger)) return null;
  for (const [key, value] of Object.entries(o)) {
    const limit = key.match(/^(lo|hi)(hd)?cc(\d+)$/);
    if (!limit || Number(limit[3]) >= 128) continue;
    const at = cc[limit[3]] ?? 0;
    const edge = number(value, 0) / (limit[2] ? 1 : 127);
    if (limit[1] === 'lo' ? at < edge - 0.001 : at > edge + 0.004) return null;
  }
  const key = o.key === undefined ? null : sfzKey(o.key);
  const lo = sfzKey(o.lokey ?? key ?? 0);
  const hi = sfzKey(o.hikey ?? key ?? 127);
  if (lo === null || hi === null || lo < 0 || hi < lo) return null;
  let volume = number(o.volume, 0);
  let amplitude = number(o.amplitude, 100) / 100;
  let tune = number(o.tune, 0) + 100 * number(o.transpose, 0);
  for (const [name, value] of Object.entries(o)) {
    const m = name.match(/^(volume|amplitude|tune|pitch)_(?:on)?cc(\d+)$/);
    if (!m || Number(m[2]) >= 128) continue;
    const at = cc[m[2]] ?? 0;
    if (m[1] === 'volume') volume += number(value, 0) * at;
    else if (m[1] === 'amplitude') amplitude *= (number(value, 0) / 100) * at;
    // A tuning control that rests in the middle is bipolar: its rest adds nothing.
    else if (Math.abs(at - 0.5) > 0.01) tune += number(value, 0) * at;
  }
  if (amplitude <= 0.0001) return null;
  const loops = /^loop_(continuous|sustain)$/.test(o.loop_mode ?? '');
  const zone = {
    file: joinPath(root, o.base + o.sample),
    lo, hi,
    root: sfzKey(o.pitch_keycenter ?? key ?? 60) ?? 60,
    vlo: number(o.lovel, 0) / 127,
    vhi: number(o.hivel, 127) / 127,
    gain: volume + 20 * Math.log10(amplitude),
    tune,
  };
  if (number(o.pitch_keytrack, 100) === 0) zone.fixed = true;
  if (o.seq_length) Object.assign(zone, { rr: number(o.seq_position, 1), rrs: number(o.seq_length, 1) });
  if (o.lorand || o.hirand) Object.assign(zone, { rlo: number(o.lorand, 0), rhi: number(o.hirand, 1) });
  if (o.pan) zone.pan = Math.max(-1, Math.min(1, number(o.pan, 0) / 100));
  if (o.offset) zone.offset = number(o.offset, 0);
  if (loops) Object.assign(zone, { loop: true, ...(o.loop_start ? { ls: number(o.loop_start, 0) } : {}), ...(o.loop_end ? { le: number(o.loop_end, 0) } : {}) });
  if (o.loop_mode === 'one_shot') zone.once = true;
  if (o.sw_last !== undefined) zone.sw = sfzKey(o.sw_last);
  if (o.sw_label) zone.label = o.sw_label;
  if (o.sw_default !== undefined) zone.first = sfzKey(o.sw_default);
  return zone;
}

/** Keyswitches become named articulations, the one the file starts with first. */
function articulations(zones) {
  const found = new Map();
  let first = null;
  for (const z of zones) {
    if (z.sw === undefined) continue;
    first ??= z.first;
    if (!found.has(z.sw)) found.set(z.sw, { id: `k${z.sw}`, name: z.label ?? `Articulación ${found.size + 1}` });
    else if (z.label) found.get(z.sw).name = z.label;
  }
  for (const z of zones) {
    if (z.sw !== undefined) z.art = `k${z.sw}`;
    delete z.sw;
    delete z.label;
    delete z.first;
  }
  return [...found].sort(([a], [b]) => (b === first) - (a === first) || a - b).map(([, art]) => art);
}
