// A cooperating GPU runner owns the lock until its child process exits.
// Never assume a lock is stale or remove a replacement created by another job.
// One case is certain: no job outlives a restart, so a lock older than the last one has no owner.
import { randomUUID } from 'node:crypto';
import { readFile, rename, stat, unlink, writeFile } from 'node:fs/promises';
import { uptime } from 'node:os';

export async function withDeviceLock({ device = 'cpu', gpuLock }, work) {
  if (device === 'cpu' && !gpuLock) return work();
  const lock = gpuLock || process.env.NOVA_GPU_LOCK;
  if (!lock) throw new Error('GPU lock path required');
  const token = 'demucs pid=' + process.pid + ' started=' + new Date().toISOString() + ' job=' + randomUUID();
  try {
    await writeFile(lock, token, { flag: 'wx' });
  } catch (error) {
    if (error.code === 'EEXIST') throw new Error('Another job owns the local media GPU');
    throw error;
  }
  try {
    return await work();
  } finally {
    if (await readFile(lock, 'utf8').catch(() => null) === token) await unlink(lock);
  }
}

/** Try to take the card now. Returns the token that proves ownership, or null when somebody else has it. */
export async function takeLock(lock, label = 'nova-daw') {
  // The owner's process number goes first: other tools on the same machine read it from there.
  const token = `${process.pid} ${label} ${new Date().toISOString()} ${randomUUID()}`;
  try {
    await writeFile(lock, token, { flag: 'wx' });
    return token;
  } catch (error) {
    if (error.code === 'EEXIST') return null;
    throw error;
  }
}

/** Give the card back. A lock that no longer carries our token belongs to another job and stays. */
export async function releaseLock(lock, token) {
  if (!token || await readFile(lock, 'utf8').catch(() => null) !== token) return false;
  await unlink(lock);
  return true;
}

const MARGIN = 120000; // the clock may be corrected a little while the computer starts
/** True when the lock was written before the computer last started. */
export async function isOrphan(lock, { now = Date.now(), up = uptime() } = {}) {
  const s = await stat(lock).catch(() => null);
  return Boolean(s) && s.mtimeMs < now - up * 1000 - MARGIN;
}

/** Put an ownerless lock aside, only when a person asks. The file is kept next to it. */
export async function setAsideOrphan(lock, clock) {
  if (!await isOrphan(lock, clock)) return false;
  await rename(lock, `${lock}.sin-dueno-${Date.now()}`);
  return true;
}

/** Who holds the card: a short label to show, or null when it is free. */
export async function lockOwner(lock) {
  const text = await readFile(lock, 'utf8').catch((e) => (e.code === 'ENOENT' ? null : ''));
  if (text === null) return null;
  const word = text.trim().split(/\s+/).find((w) => /^[a-z][\w.-]{2,40}$/i.test(w));
  return { label: word ?? 'otro programa', text, orphan: await isOrphan(lock) };
}
