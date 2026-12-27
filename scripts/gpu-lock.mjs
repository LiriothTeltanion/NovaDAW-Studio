// A cooperating GPU runner owns the lock until its child process exits.
// Never assume a lock is stale or remove a replacement created by another job.
import { randomUUID } from 'node:crypto';
import { readFile, unlink, writeFile } from 'node:fs/promises';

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
