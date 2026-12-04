/**
 * Build a fixture repo as the person answering ("you") sees it after pulling.
 *
 * Every condition gets the same commits and files from the teammate. Commit
 * messages are full ("detailed") or subject lines only ("terse"). "with" adds what
 * teamhandoff adds: the teammate's handoff file (committed by them) and
 * `teamhandoff init` run by you, which adds the AGENTS.md block, the CLAUDE.md
 * import and the agent hooks. "without" is the same repo with no teamhandoff.
 *
 * Git runs with a throwaway global config, so the user's own git settings
 * (signing, hooks, templates) can't change the repo.
 */
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { CommitStyle, Condition, Fixture } from './types.ts';

export function usesTeamhandoff(condition: Condition): boolean {
  return condition.startsWith('with-');
}

export function commitStyle(condition: Condition): CommitStyle {
  return condition.endsWith('-terse') ? 'terse' : 'detailed';
}

export interface BuildOptions {
  /** The built CLI (dist/bin.js). */
  bin: string;
  /** Where init puts the hook launcher (TEAMHANDOFF_HOME). */
  teamhandoffHome: string;
  /** Agents for `init --agents` in the "with" condition. */
  initAgents: string;
}

export interface BuiltRepo {
  dir: string;
  /** Short shas of the fixture's commits, in order. */
  shas: string[];
}

/**
 * The caller's environment without any GIT_* variable (GIT_AUTHOR_EMAIL, GIT_DIR,
 * GIT_INDEX_FILE...), which would change the commits or point git elsewhere.
 */
export function withoutGitVars(env: NodeJS.ProcessEnv): NodeJS.ProcessEnv {
  return Object.fromEntries(Object.entries(env).filter(([key]) => !/^GIT_/i.test(key)));
}

let emptyConfig: string | null = null;

/**
 * An empty file to use as git's global config, so the user's settings (signing,
 * hooks, templates) can't change the fixture repos. A real file, made once per
 * process: Git for Windows can't read os.devNull as a config file.
 */
function emptyGitConfig(): string {
  if (emptyConfig && fs.existsSync(emptyConfig)) return emptyConfig;
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'th-gitconfig-'));
  const file = path.join(folder, 'config');
  fs.writeFileSync(file, '');
  process.once('exit', () => {
    fs.rmSync(folder, { recursive: true, force: true });
  });
  emptyConfig = file;
  return file;
}

function gitEnv(date?: string): NodeJS.ProcessEnv {
  return {
    ...withoutGitVars(process.env),
    GIT_CONFIG_NOSYSTEM: '1',
    GIT_CONFIG_GLOBAL: emptyGitConfig(),
    GIT_TERMINAL_PROMPT: '0',
    ...(date ? { GIT_AUTHOR_DATE: date, GIT_COMMITTER_DATE: date } : {}),
  };
}

function git(dir: string, args: string[], date?: string): string {
  const result = spawnSync('git', args, { cwd: dir, encoding: 'utf8', env: gitEnv(date) });
  if (result.status !== 0) {
    throw new Error(`git ${args.join(' ')} failed: ${result.stderr.trim()}`);
  }
  return result.stdout.trim();
}

function writeFiles(dir: string, files: Record<string, string | null>): void {
  for (const [rel, content] of Object.entries(files)) {
    const file = path.join(dir, ...rel.split('/'));
    if (content === null) {
      fs.rmSync(file, { force: true });
    } else {
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(file, content);
    }
  }
}

/** Replace `{{sha:N}}` with the short sha of commit N. */
export function fillShas(text: string, shas: readonly string[]): string {
  return text.replace(/\{\{sha:(\d+)\}\}/g, (_, index: string) => {
    const sha = shas[Number(index)];
    if (!sha) throw new Error(`no commit ${index} for {{sha:${index}}}`);
    return sha;
  });
}

export function buildRepo(
  fixture: Fixture,
  condition: Condition,
  dir: string,
  options: BuildOptions,
): BuiltRepo {
  fs.mkdirSync(dir, { recursive: true });
  git(dir, ['init', '-q', '-b', 'main', '.']);
  const as = (person: { name: string; email: string }) => {
    git(dir, ['config', 'user.name', person.name]);
    git(dir, ['config', 'user.email', person.email]);
  };
  git(dir, ['config', 'commit.gpgsign', 'false']);
  as(fixture.teammate);

  const shas: string[] = [];
  for (const commit of fixture.commits) {
    writeFiles(dir, commit.files);
    git(dir, ['add', '-A']);
    // Terse: the subject line only, as many teams write them.
    const message =
      commitStyle(condition) === 'terse' ? (commit.message.split('\n')[0] ?? '') : commit.message;
    git(dir, ['commit', '-q', '--allow-empty', '-m', message], commit.date);
    shas.push(git(dir, ['rev-parse', '--short', 'HEAD']));
  }

  if (usesTeamhandoff(condition)) {
    const last = fixture.commits[fixture.commits.length - 1]?.date;
    writeFiles(dir, {
      [`.teamhandoff/${fixture.teammate.slug}.md`]: fillShas(fixture.handoff, shas),
    });
    git(dir, ['add', '-A']);
    git(dir, ['commit', '-q', '-m', `handoff: update ${fixture.teammate.slug}`], last);
  }

  as(fixture.you);
  if (usesTeamhandoff(condition)) {
    const init = spawnSync(
      process.execPath,
      [options.bin, 'init', '--user', fixture.you.slug, '--agents', options.initAgents],
      {
        cwd: dir,
        encoding: 'utf8',
        env: { ...gitEnv(), TEAMHANDOFF_HOME: options.teamhandoffHome },
      },
    );
    if (init.status !== 0) throw new Error(`teamhandoff init failed: ${init.stderr.trim()}`);
  }
  return { dir, shas };
}
