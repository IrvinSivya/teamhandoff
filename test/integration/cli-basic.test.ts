import fs from 'node:fs';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { git } from '../../src/core/git.js';
import { templateHandoff } from '../../src/core/edit.js';
import { ALEX, cleanupTempDirs, initRepo, readFile, runCli, writeFile } from '../helpers/repo.js';

afterEach(cleanupTempDirs);

function seedHandoff(dir: string): void {
  writeFile(
    dir,
    '.teamhandoff/alex-kim.md',
    templateHandoff(
      { name: ALEX.name, email: ALEX.email, includeLink: true },
      '2026-12-03',
      'abc1234',
    ),
  );
}

describe('CLI basics', () => {
  it('prints help and version', async () => {
    const help = await runCli(['--help'], process.cwd());
    expect(help.code).toBe(0);
    expect(help.stdout).toContain('Pull. Know what your teammate did.');
    expect((await runCli(['decide', '--help'], process.cwd())).stdout).toContain('Examples:');
    expect((await runCli(['--version'], process.cwd())).stdout).toMatch(/^\d+\.\d+\.\d+\n$/);
  });

  it('rejects unknown commands and flags with exit 2', async () => {
    expect((await runCli(['nope'], process.cwd())).code).toBe(2);
    const dir = initRepo(ALEX);
    const result = await runCli(['whoami', '--bogus'], dir);
    expect(result.code).toBe(2);
    expect(result.stderr).toContain('teamhandoff whoami:');
  });

  it('whoami uses the override, then user.name', async () => {
    const dir = initRepo(ALEX);
    expect((await runCli(['whoami'], dir)).stdout).toBe('alex-kim\n');
    git(['config', 'teamhandoff.user', 'ak'], { cwd: dir });
    expect(JSON.parse((await runCli(['whoami', '--json'], dir)).stdout)).toEqual({
      user: 'ak',
      source: 'teamhandoff.user',
      file: '.teamhandoff/ak.md',
    });
  });

  it('reports a non-repo directory cleanly', async () => {
    const result = await runCli(['whoami'], path.parse(process.cwd()).root);
    expect(result.code).toBe(2);
    expect(result.stderr).toContain('Not inside a git work tree');
  });

  it('lint passes on the template and fails on a broken file', async () => {
    const dir = initRepo(ALEX);
    seedHandoff(dir);
    expect(await runCli(['lint'], dir)).toMatchObject({ code: 0, stdout: 'ok\n' });
    writeFile(dir, '.teamhandoff/alex-kim.md', 'no footer\n');
    const result = await runCli(['lint', '--json'], dir);
    expect(result.code).toBe(1);
    const parsed = JSON.parse(result.stdout) as { issues: { code: string }[] };
    expect(parsed.issues.map((i) => i.code)).toContain('FOOTER_MISSING');
  });

  it('lint --fix rolls up history in place', async () => {
    const dir = initRepo(ALEX);
    seedHandoff(dir);
    const file = path.join(dir, '.teamhandoff/alex-kim.md');
    const lines = Array.from(
      { length: 13 },
      (_, i) => `- 2026-11-${String(29 - i)} abc${1000 + i} | w${i}`,
    );
    fs.writeFileSync(
      file,
      fs
        .readFileSync(file, 'utf8')
        .replace(/## History\n[^\n]*\n/, `## History\n${lines.join('\n')}\n`),
    );
    expect((await runCli(['lint'], dir)).stdout).toContain(
      'ROLLUP_NEEDED: history has 13 per-handoff lines (max 10)',
    );
    const fixed = await runCli(['lint', '--fix'], dir);
    expect(fixed.code).toBe(0);
    expect(readFile(dir, '.teamhandoff/alex-kim.md')).toContain('handoffs:');
  });

  it('decide appends a dated line with HEAD sha', async () => {
    const dir = initRepo(ALEX);
    seedHandoff(dir);
    const result = await runCli(
      ['decide', 'Drizzle instead of Prisma', '--why', 'edge runtime'],
      dir,
    );
    expect(result.code).toBe(0);
    const sha = git(['rev-parse', '--short', 'HEAD'], { cwd: dir });
    expect(readFile(dir, '.teamhandoff/alex-kim.md')).toContain(
      `- 2026-12-03 | Drizzle instead of Prisma | edge runtime | ${sha}`,
    );
    expect((await runCli(['lint'], dir)).code).toBe(0);
  });

  it('decide needs text, a reason and an existing file', async () => {
    const dir = initRepo(ALEX);
    expect((await runCli(['decide', 'x'], dir)).code).toBe(2);
    expect((await runCli(['decide', '--why', 'y'], dir)).code).toBe(2);
    const missing = await runCli(['decide', 'x', '--why', 'y'], dir);
    expect(missing.stderr).toContain('teamhandoff init');
  });
});
