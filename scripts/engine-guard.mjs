// Runs one heavy tool for the engine and takes it down with everything it started when it is cancelled
// or when the app's server goes away, so a closed studio never leaves a model working on the card.
import { spawn, spawnSync } from 'node:child_process';
import { setPriority, constants } from 'node:os';

let child = null;
const end = () => {
  if (!child || child.exitCode !== null) return process.exit(0);
  // The whole tree: these tools start helpers of their own.
  if (process.platform === 'win32') spawnSync('taskkill', ['/PID', String(child.pid), '/T', '/F'], { windowsHide: true, stdio: 'ignore' });
  else try { process.kill(-child.pid, 'SIGKILL'); } catch { /* already gone */ }
  process.exit(0);
};
process.on('disconnect', end);
process.on('message', ({ command, args, cwd, env }) => {
  if (child) return;
  child = spawn(command, args, { cwd, env: { ...process.env, ...env }, windowsHide: true, detached: process.platform !== 'win32', stdio: ['ignore', 'pipe', 'pipe'] });
  // Below normal: whatever plays or records on this computer goes first.
  child.once('spawn', () => { try { setPriority(child.pid, constants.priority.PRIORITY_BELOW_NORMAL); } catch { /* it already finished */ } });
  child.stdout.pipe(process.stdout);
  child.stderr.pipe(process.stderr);
  child.on('error', (e) => process.connected && process.send({ error: e.message }, () => process.exit(1)));
  child.on('close', (code) => (process.connected ? process.send({ code }, () => process.exit(0)) : process.exit(0)));
});
