/**
 * "Only once" claims shared between concurrent hook processes.
 *
 * Agents may run the same hook twice in parallel (for example the Claude Code
 * plugin and local settings both installed). Creating a file with the `wx` flag is
 * atomic, so exactly one process wins each claim. Claims older than a day are
 * removed opportunistically.
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const MAX_AGE_MS = 24 * 60 * 60 * 1000;

/** Returns true for the first caller with this key, false for every later one. */
export function claimOnce(stateDir: string, key: string, now = Date.now()): boolean {
  const dir = path.join(stateDir, 'once');
  fs.mkdirSync(dir, { recursive: true });
  pruneOld(dir, now);
  const name = crypto.createHash('sha256').update(key).digest('hex').slice(0, 32);
  try {
    fs.closeSync(fs.openSync(path.join(dir, name), 'wx'));
    return true;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'EEXIST') return false;
    throw error;
  }
}

function pruneOld(dir: string, now: number): void {
  for (const name of fs.readdirSync(dir)) {
    const file = path.join(dir, name);
    try {
      if (now - fs.statSync(file).mtimeMs > MAX_AGE_MS) fs.rmSync(file, { force: true });
    } catch {
      // another process removed it first
    }
  }
}
