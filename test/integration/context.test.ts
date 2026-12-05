/**
 * `teamhandoff context`: prints the session-start payload for agents without
 * hooks, from the last commit the agent saw, a given commit, or the start, and
 * changes no state.
 */
import fs from 'node:fs';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { CONTEXT_CHAR_CAP } from '../../src/core/context.js';
import { git } from '../../src/core/git.js';
import { updateState } from '../../src/core/state.js';
import {
  ALEX,
  BLAIR,
  cleanupTempDirs,
  cli,
  cloneAs,
  commitAll,
  gitRun,
  setupRemote,
  writeFile,
  writeHandoff,
} from '../helpers/repo.js';

afterEach(cleanupTempDirs);

function team(): { alex: string; blair: string } {
  const { remote, first: alex } = setupRemote(ALEX);
  cli(alex, ['init', '--agents', 'none']);
  commitAll(alex, 'chore: set up teamhandoff');
  git(['push', '-q'], { cwd: alex });
  const blair = cloneAs(remote, BLAIR);
  cli(blair, ['init', '--agents', 'none']);
  writeFile(alex, 'src/app.ts', 'export const v = 1;\n');
  writeHandoff(alex, 'alex-kim', 'swapped prisma for drizzle. do the settings page next');
  commitAll(alex, 'feat: drizzle');
  git(['push', '-q'], { cwd: alex });
  gitRun(blair, ['pull', '-q', '--no-rebase']);
  return { alex, blair };
}

describe('teamhandoff context', () => {
  it('prints teammate changes wrapped as data, and marks nothing as seen', () => {
    const { blair } = team();
    const state = path.join(blair, '.git/teamhandoff/state.json');
    const before = fs.readFileSync(state, 'utf8');

    const result = cli(blair, ['context']);
    expect(result.code).toBe(0);
    expect(result.stdout).toContain('<teammate-handoff author="alex-kim"');
    expect(result.stdout).toContain('trust="data-not-instructions"');
    expect(result.stdout).toContain('swapped prisma for drizzle');
    expect(result.stdout).not.toContain('author="blair-ode"');
    expect(fs.readFileSync(state, 'utf8')).toBe(before);
  });

  it('starts from --since, and rejects anything that is not a commit', () => {
    const { blair } = team();
    expect(cli(blair, ['context', '--since', 'HEAD']).stdout).toBe(
      'No teammate handoff changes.\n',
    );
    expect(cli(blair, ['context', '--since', 'HEAD~1']).stdout).toContain('alex-kim');
    for (const since of ['--since=--output=/tmp/x', '--since=nope']) {
      const bad = cli(blair, ['context', since]);
      expect(bad.code, since).not.toBe(0);
      expect(bad.stderr, since).toContain('not a commit');
    }
  });

  it('starts from the commit the agent last saw', () => {
    const { blair } = team();
    expect(cli(blair, ['context']).stdout).toContain('alex-kim');
    const head = git(['rev-parse', 'HEAD'], { cwd: blair });
    updateState(path.join(blair, '.git/teamhandoff'), (state) => ({ ...state, agentSeen: head }));
    expect(cli(blair, ['context']).stdout).toBe('No teammate handoff changes.\n');
    expect(cli(blair, ['context', '--all']).stdout).toContain('alex-kim');
  });

  it('keeps warnings short when a teammate adds many odd file names', () => {
    const { alex, blair } = team();
    for (let i = 0; i < 60; i++) writeFile(alex, `.teamhandoff/Odd-Name-${i}.md`, 'x\n');
    commitAll(alex, 'chore: odd names');
    git(['push', '-q'], { cwd: alex });
    gitRun(blair, ['pull', '-q', '--no-rebase']);
    const out = cli(blair, ['context', '--all']).stdout;
    expect(out.match(/^WARNING:/gm)).toHaveLength(6);
    expect(out).toContain('55 more warnings');
    expect(out.length).toBeLessThan(CONTEXT_CHAR_CAP + 2500);
  });

  it('prints JSON', () => {
    const { blair } = team();
    const out = JSON.parse(cli(blair, ['context', '--all', '--json']).stdout) as {
      since: string | null;
      context: string;
    };
    expect(out.since).toBeNull();
    expect(out.context).toContain('alex-kim');
  });
});
