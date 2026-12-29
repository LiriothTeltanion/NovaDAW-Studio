// What the computer can take right now: the card, the memory and whether a music program is open.
import { execFile } from 'node:child_process';
import { freemem, totalmem } from 'node:os';
import { lockOwner } from './gpu-lock.mjs';

const ask = (file, args, timeout = 8000) => new Promise((done) => {
  execFile(file, args, { windowsHide: true, timeout, maxBuffer: 4e6 }, (error, out) => done(error ? null : String(out)));
});

/** { name, total, free, use } in MB and percent, or null without an NVIDIA card. */
export async function readCard() {
  const out = await ask('nvidia-smi', ['--query-gpu=name,memory.total,memory.free,utilization.gpu', '--format=csv,noheader,nounits']);
  const cells = out?.split('\n')[0].split(',').map((x) => x.trim());
  return cells?.length === 4 ? { name: cells[0], total: Number(cells[1]), free: Number(cells[2]), use: Number(cells[3]) } : null;
}

/** Free memory in GB. On Windows the limit that matters is what can still be promised to programs, not only the empty chips. */
export async function readMemory() {
  const out = { free: freemem() / 1024 ** 3, total: totalmem() / 1024 ** 3, promise: freemem() / 1024 ** 3 };
  if (process.platform === 'win32') {
    const kb = Number(await ask('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', '(Get-CimInstance Win32_OperatingSystem).FreeVirtualMemory']));
    if (kb > 0) out.promise = kb / 1024 / 1024;
  }
  return out;
}

const STUDIOS = { 'fl64.exe': 'FL Studio', 'cubase15.exe': 'Cubase', 'cubase14.exe': 'Cubase', 'ableton live 12 suite.exe': 'Ableton Live', 'reaper.exe': 'REAPER', 'studio one.exe': 'Studio One' };
/** Name of an open music program whose sound a heavy job could disturb, or null. */
export async function openStudio() {
  if (process.platform !== 'win32') return null;
  const out = (await ask('tasklist', ['/FO', 'CSV', '/NH'])) ?? '';
  for (const line of out.split('\n')) {
    const name = STUDIOS[line.split('","')[0].replace(/^"/, '').toLowerCase()];
    if (name) return name;
  }
  return null;
}

/**
 * Can a job use the card now? Returns null when it can, or { code, text } with the reason to show.
 * @param {{ lock?: string, vram?: number, memory?: number }} need MB on the card, GB promised
 */
export function deviceProbe({ card = readCard, memory = readMemory, studio = openStudio, owner = lockOwner } = {}) {
  return async function busyWith({ lock, vram = 0, memory: ram = 0, card: needsCard = true } = {}) {
    const program = await studio();
    if (program) return { code: 'studio', text: `Espero a que cierres ${program}, para no estropearle el sonido.` };
    if (needsCard) {
      const holder = lock ? await owner(lock) : null;
      if (holder?.orphan) return { code: 'orphan', text: `La tarjeta gráfica quedó reservada por «${holder.label}» antes del último reinicio del PC. Ese trabajo ya no existe.` };
      if (holder) return { code: 'card', text: `La tarjeta gráfica la tiene otro trabajo (${holder.label}).` };
      const c = await card();
      if (!c) return { code: 'none', text: 'Este PC no tiene una tarjeta gráfica compatible.' };
      if (c.free < vram) return { code: 'card', text: `Faltan ${((vram - c.free) / 1024).toFixed(1).replace('.', ',')} GB libres en la tarjeta gráfica.` };
    }
    if (ram) {
      const m = await memory();
      if (Math.min(m.promise, m.free) < ram) return { code: 'memory', text: `Hay ${Math.min(m.promise, m.free).toFixed(1).replace('.', ',')} GB de memoria libres y hacen falta ${ram}.` };
    }
    return null;
  };
}
