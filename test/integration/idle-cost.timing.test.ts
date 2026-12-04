/**
 * The idle hook's time budget (SPEC 12): a post-merge with nothing new must
 * finish fast and print nothing. This file runs on its own, after every other
 * test file (see vitest.config.ts), so the timing isn't measured on a CPU busy
 * with other tests.
 */
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { ALEX, cleanupTempDirs, cli, initRepo } from '../helpers/repo.js';

afterEach(cleanupTempDirs);

describe('idle hook cost', () => {
  it('a post-merge with nothing new finishes fast and prints nothing', () => {
    const dir = initRepo(ALEX);
    cli(dir, ['init']);
    const runSh = path.join(dir, '.git', 'teamhandoff', 'hooks', 'run.sh');
    const times: number[] = [];
    for (let i = 0; i < 5; i++) {
      const start = performance.now();
      const result = spawnSync('sh', [runSh, 'post-merge', '0'], { cwd: dir, encoding: 'utf8' });
      times.push(performance.now() - start);
      expect(result.stdout).toBe('');
    }
    const median = times.sort((a, b) => a - b)[2] ?? Infinity;
    expect(median).toBeLessThan(process.platform === 'win32' ? 600 : 200);
  });
});
