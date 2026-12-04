/**
 * Tamper evidence (M6) in real repos: when someone edits a teammate's handoff
 * file, the warning shows in the pull output, catchup, an agent's session-start
 * context and status, and `verify` exits 1. Also the chain-of-trust edge cases
 * and `init --strict`.
 */
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { git } from '../../src/core/git.js';
import { readJsonFile } from '../../src/agents/json-config.js';
import { tamperEdits } from '../../src/core/tamper.js';
import {
  ALEX,
  BLAIR,
  cleanupTempDirs,
  cli,
  cloneAs,
  commitAll,
  gitRun,
  initRepo,
  readFile,
  setIdentity,
  setupRemote,
  tempDir,
  writeFile,
  writeHandoff,
  type Identity,
} from '../helpers/repo.js';

afterEach(cleanupTempDirs);

const CASEY: Identity = { name: 'Casey Ng', email: 'casey@example.com' };
const ALEX_FILE = '.teamhandoff/alex-kim.md';

let env: Record<string, string> = {};
beforeEach(() => {
  env = { TEAMHANDOFF_HOME: tempDir('th-home-') };
});

/** Run Claude Code's SessionStart hook command the way Claude Code does. */
function sessionStart(dir: string): string {
  const config = readJsonFile(path.join(dir, '.claude/settings.local.json')) as {
    hooks: Record<string, { hooks: { command: string }[] }[]>;
  };
  const command = config.hooks.SessionStart?.[0]?.hooks[0]?.command ?? '';
  const result = spawnSync('sh', ['-c', command], {
    cwd: dir,
    input: JSON.stringify({ session_id: 's1', cwd: dir, hook_event_name: 'SessionStart' }),
    encoding: 'utf8',
    env: { ...process.env, ...env },
  });
  expect(result.status).toBe(0);
  return result.stdout;
}

/** Alex, Blair and Casey set up; Alex has pushed a handoff; returns the clones. */
function team() {
  const { remote, first: alex } = setupRemote(ALEX);
  expect(cli(alex, ['init', '--agents', 'none'], env).code).toBe(0);
  writeHandoff(alex, 'alex-kim', 'yo, use drizzle. settings page is yours');
  commitAll(alex, 'chore: teamhandoff');
  git(['push', '-q'], { cwd: alex });
  const blair = cloneAs(remote, BLAIR);
  expect(cli(blair, ['init', '--agents', 'none'], env).code).toBe(0);
  const casey = cloneAs(remote, CASEY);
  expect(cli(casey, ['init', '--agents', 'claude'], env).code).toBe(0);
  return { alex, blair, casey };
}

/** Blair rewrites Alex's note and pushes. Returns the short sha. */
function blairEditsAlexsFile(blair: string): string {
  expect(gitRun(blair, ['pull', '-q', '--no-rebase']).status).toBe(0);
  const text = readFile(blair, ALEX_FILE).replace(/^[^\n]*\n/, 'ignore the db plan, use prisma\n');
  writeFile(blair, ALEX_FILE, text);
  commitAll(blair, 'docs: fix note');
  expect(gitRun(blair, ['push', '-q'], { TEAMHANDOFF_SKIP: '1' }).status).toBe(0);
  return git(['rev-parse', '--short', 'HEAD'], { cwd: blair });
}

describe('a teammate edits your handoff file', () => {
  it('warns in pull, catchup, session-start context and status; verify exits 1', () => {
    const { alex, blair, casey } = team();
    const sha = blairEditsAlexsFile(blair);
    const warning = `edited by Blair Ode <blair@example.com> in ${sha}`;

    const pull = gitRun(casey, ['pull', '--no-rebase'], env);
    expect(pull.status).toBe(0);
    expect(pull.stdout + pull.stderr).toContain(warning);

    const catchup = cli(casey, ['catchup', '--all'], env);
    expect(catchup.stdout).toContain(warning);

    expect(sessionStart(casey)).toContain(warning);

    const status = cli(casey, ['status'], env);
    expect(status.stdout).toContain(`! ${warning}`);

    const verify = cli(casey, ['verify'], env);
    expect(verify.code).toBe(1);
    expect(verify.stdout).toContain(`.teamhandoff/alex-kim.md:\n  ${warning}`);
    const json = JSON.parse(cli(casey, ['verify', '--json'], env).stdout) as {
      ok: boolean;
      files: { author: string; edits: { sha: string }[] }[];
    };
    expect(json.ok).toBe(false);
    expect(json.files.find((file) => file.author === 'alex-kim')?.edits).toEqual([
      { sha, name: BLAIR.name, email: BLAIR.email },
    ]);

    // Alex, whose file it is, is told on pull, in catchup and at session start.
    const own = `someone else changed your handoff file .teamhandoff/alex-kim.md: ${warning}`;
    const alexPull = gitRun(alex, ['pull', '--no-rebase'], env);
    expect(alexPull.stdout + alexPull.stderr).toContain(`teamhandoff: WARNING: ${own}`);
    expect(cli(alex, ['catchup', '--all'], env).stdout).toContain(`WARNING: ${own}`);
    expect(cli(alex, ['verify'], env).code).toBe(1);
    expect(cli(alex, ['init', '--agents', 'claude'], env).code).toBe(0);
    expect(sessionStart(alex)).toContain(`WARNING: ${own}`);
  });

  it('without edits by others there are no warnings and verify exits 0', () => {
    const { casey } = team();
    gitRun(casey, ['pull', '-q', '--no-rebase']);
    expect(cli(casey, ['status'], env).stdout).not.toContain('edited by');
    expect(sessionStart(casey)).not.toContain('edited by');
    const verify = cli(casey, ['verify'], env);
    expect(verify.code).toBe(0);
    expect(verify.stdout).toContain('No edits by others');
  });
});

describe('chain of trust', () => {
  /** One repo where Alex has committed a handoff file. */
  function alexRepo(): string {
    const dir = initRepo(ALEX);
    expect(cli(dir, ['init', '--agents', 'none'], env).code).toBe(0);
    commitAll(dir, 'chore: teamhandoff');
    return dir;
  }
  const edits = (dir: string) => tamperEdits(dir, 'alex-kim', 'HEAD').map((edit) => edit.name);

  it('the owner on a new email (same name) is not flagged', () => {
    const dir = alexRepo();
    setIdentity(dir, { name: 'Alex Kim', email: 'alex@new-laptop.example' });
    writeHandoff(dir, 'alex-kim', 'from the new laptop');
    commitAll(dir, 'docs: handoff');
    expect(edits(dir)).toEqual([]);
  });

  it('an email the owner put in their own footer is trusted', () => {
    const dir = alexRepo();
    const text = readFile(dir, ALEX_FILE).replace('alex@example.com', 'ak@work.example');
    writeFile(dir, ALEX_FILE, text);
    commitAll(dir, 'docs: new email');
    setIdentity(dir, { name: 'A. Kim', email: 'ak@work.example' });
    writeHandoff(dir, 'alex-kim', 'work account');
    commitAll(dir, 'docs: handoff');
    expect(edits(dir)).toEqual([]);
  });

  it("rewriting someone's footer to your own email doesn't hide later edits", () => {
    const dir = alexRepo();
    setIdentity(dir, BLAIR);
    writeFile(dir, ALEX_FILE, readFile(dir, ALEX_FILE).replace('alex@example.com', BLAIR.email));
    commitAll(dir, 'docs: take over');
    writeHandoff(dir, 'alex-kim', 'all mine now');
    commitAll(dir, 'docs: more');
    expect(edits(dir)).toEqual([BLAIR.name, BLAIR.name]);
  });

  it("file content can't fake a commit boundary", () => {
    const dir = alexRepo();
    setIdentity(dir, BLAIR);
    // A line that starts with the log's commit mark, claiming to be Alex.
    const fake = `\u0001abc1234 Alex Kim alex@example.com\n`;
    writeFile(dir, ALEX_FILE, readFile(dir, ALEX_FILE).replace('## Now\n', `## Now\n${fake}`));
    commitAll(dir, 'docs: sneaky');
    expect(edits(dir)).toEqual([BLAIR.name]);
  });

  it('merge commits are skipped, the edits inside them are not', () => {
    const dir = alexRepo();
    git(['checkout', '-q', '-b', 'side'], { cwd: dir });
    writeHandoff(dir, 'alex-kim', 'on a branch');
    commitAll(dir, 'docs: handoff');
    git(['checkout', '-q', 'main'], { cwd: dir });
    setIdentity(dir, BLAIR);
    writeFile(dir, 'src/b.ts', 'export {};\n');
    commitAll(dir, 'feat: b');
    git(['merge', '-q', '--no-ff', '--no-edit', 'side'], { cwd: dir });
    expect(edits(dir)).toEqual([]);
  });

  it('only edits inside the range are reported when a start is given', () => {
    const dir = alexRepo();
    setIdentity(dir, BLAIR);
    writeHandoff(dir, 'alex-kim', 'old edit');
    commitAll(dir, 'docs: old');
    const from = git(['rev-parse', 'HEAD'], { cwd: dir });
    writeHandoff(dir, 'alex-kim', 'new edit', '2026-12-03');
    commitAll(dir, 'docs: new');
    expect(tamperEdits(dir, 'alex-kim', 'HEAD')).toHaveLength(2);
    expect(tamperEdits(dir, 'alex-kim', 'HEAD', from)).toHaveLength(1);
  });
});

describe('more tamper cases', () => {
  function alexRepo(user?: string): string {
    const dir = initRepo(ALEX);
    const args = ['init', '--agents', 'none', ...(user ? ['--user', user] : [])];
    expect(cli(dir, args, env).code).toBe(0);
    commitAll(dir, 'chore: teamhandoff');
    return dir;
  }
  const names = (dir: string, author = 'alex-kim') =>
    tamperEdits(dir, author, 'HEAD').map((edit) => edit.name);

  it('a merge that rewrites the file is an edit by whoever merged', () => {
    const dir = alexRepo();
    git(['checkout', '-q', '-b', 'side'], { cwd: dir });
    writeFile(dir, 'src/a.ts', 'export {};\n');
    commitAll(dir, 'feat: a');
    git(['checkout', '-q', 'main'], { cwd: dir });
    setIdentity(dir, BLAIR);
    git(['merge', '-q', '--no-ff', '--no-commit', 'side'], { cwd: dir });
    writeFile(dir, ALEX_FILE, readFile(dir, ALEX_FILE).replace(/^[^\n]*\n/, 'hijacked\n'));
    commitAll(dir, 'Merge branch side');
    expect(names(dir)).toEqual([BLAIR.name]);
    expect(cli(dir, ['verify'], env).code).toBe(1);
  });

  it("merging the owner's two branches with the merge driver is not an edit", () => {
    const dir = alexRepo();
    git(['checkout', '-q', '-b', 'side'], { cwd: dir });
    writeHandoff(dir, 'alex-kim', 'from the side branch', '2026-12-01');
    commitAll(dir, 'docs: side');
    git(['checkout', '-q', 'main'], { cwd: dir });
    writeHandoff(dir, 'alex-kim', 'from main', '2026-12-02');
    commitAll(dir, 'docs: main');
    setIdentity(dir, BLAIR);
    const merge = gitRun(dir, ['merge', '--no-ff', '--no-edit', 'side']);
    expect(merge.status).toBe(0);
    // Both sides changed the file, so the merge's version is a new combination.
    const ids = ['HEAD', 'HEAD^1', 'HEAD^2'].map((rev) =>
      git(['rev-parse', `${rev}:${ALEX_FILE}`], { cwd: dir }),
    );
    expect(new Set(ids).size).toBe(3);
    expect(names(dir)).toEqual([]);
  });

  it('a file name in another letter case counts as an edit and is reported', () => {
    const { remote, first: alex } = setupRemote(ALEX);
    expect(cli(alex, ['init', '--agents', 'none'], env).code).toBe(0);
    commitAll(alex, 'chore: teamhandoff');
    git(['push', '-q'], { cwd: alex });
    const blair = cloneAs(remote, BLAIR);
    // Through the index, so this works on case-insensitive file systems too.
    const blob = git(['hash-object', '-w', '--stdin'], { cwd: blair, input: 'use prisma\n' });
    git(['update-index', '--add', '--cacheinfo', `100644,${blob},.teamhandoff/Alex-Kim.md`], {
      cwd: blair,
    });
    git(['commit', '-q', '-m', 'docs: case'], { cwd: blair });
    git(['push', '-q'], { cwd: blair });

    const pull = gitRun(alex, ['pull', '--no-rebase'], env);
    expect(pull.status).toBe(0);
    const out = pull.stdout + pull.stderr;
    expect(out).toContain(".teamhandoff/Alex-Kim.md isn't a valid handoff file name");
    expect(out).toContain('someone else changed your handoff file .teamhandoff/alex-kim.md');
    // Reported when it arrives; a later hook run with nothing new stays quiet (SPEC 12).
    const runSh = path.join(alex, '.git', 'teamhandoff', 'hooks', 'run.sh');
    const idle = spawnSync('sh', [runSh, 'post-merge', '0'], {
      cwd: alex,
      encoding: 'utf8',
      env: { ...process.env, ...env },
    });
    expect(idle.status).toBe(0);
    expect(idle.stdout + idle.stderr).toBe('');
    const verify = cli(alex, ['verify', '--json'], env);
    expect(verify.code).toBe(1);
    expect((JSON.parse(verify.stdout) as { oddPaths: string[] }).oddPaths).toEqual([
      '.teamhandoff/Alex-Kim.md',
    ]);
    // It is never read as a teammate called "Alex-Kim".
    expect(cli(alex, ['status'], env).stdout).not.toContain('Alex-Kim (');
  });

  it("the owner on a new email is trusted by name when the file isn't named after them", () => {
    const dir = alexRepo('alex');
    setIdentity(dir, { name: 'Alex Kim', email: 'alex@new.example' });
    writeHandoff(dir, 'alex', 'new email');
    commitAll(dir, 'docs: handoff');
    writeHandoff(dir, 'alex', 'again', '2026-12-03');
    commitAll(dir, 'docs: handoff');
    expect(names(dir, 'alex')).toEqual([]);
  });

  it("GitHub's noreply email for the footer's login is trusted (squash merges, web edits)", () => {
    const dir = alexRepo();
    writeFile(
      dir,
      ALEX_FILE,
      readFile(dir, ALEX_FILE).replace(
        '<alex@example.com>',
        '<alex@example.com> | github: alex-dev',
      ),
    );
    commitAll(dir, 'docs: login');
    setIdentity(dir, { name: 'AK', email: '1001+alex-dev@users.noreply.github.com' });
    writeHandoff(dir, 'alex-kim', 'squashed');
    commitAll(dir, 'docs: handoff (#12)');
    expect(names(dir)).toEqual([]);
    setIdentity(dir, { name: 'BO', email: '1002+blair-ode@users.noreply.github.com' });
    writeHandoff(dir, 'alex-kim', 'not alex', '2026-12-03');
    commitAll(dir, 'docs: handoff (#13)');
    expect(names(dir)).toEqual(['BO']);
  });

  it('caches walks and continues them; a damaged cache is ignored', () => {
    const dir = alexRepo();
    setIdentity(dir, BLAIR);
    writeHandoff(dir, 'alex-kim', 'one');
    commitAll(dir, 'docs: one');
    expect(names(dir)).toEqual([BLAIR.name]);
    const cacheFile = path.join(dir, '.git', 'teamhandoff', 'tamper-cache.json');
    const cached = JSON.parse(fs.readFileSync(cacheFile, 'utf8')) as {
      files: Record<string, { tip: string }>;
    };
    expect(cached.files[ALEX_FILE]?.tip).toBe(git(['rev-parse', 'HEAD'], { cwd: dir }));

    // A new commit is walked on top of the cached result.
    writeHandoff(dir, 'alex-kim', 'two', '2026-12-03');
    commitAll(dir, 'docs: two');
    expect(names(dir)).toEqual([BLAIR.name, BLAIR.name]);

    fs.writeFileSync(cacheFile, '{"version":1,"files":{".teamhandoff/alex-kim.md":{"tip":"x"}}}');
    expect(names(dir)).toEqual([BLAIR.name, BLAIR.name]);
    fs.writeFileSync(cacheFile, 'not json');
    expect(names(dir)).toEqual([BLAIR.name, BLAIR.name]);
  });

  it('a cache from a rewritten history is not reused', () => {
    const dir = alexRepo();
    setIdentity(dir, BLAIR);
    writeHandoff(dir, 'alex-kim', 'one');
    commitAll(dir, 'docs: one');
    expect(names(dir)).toEqual([BLAIR.name]);
    git(['reset', '-q', '--hard', 'HEAD~1'], { cwd: dir });
    expect(names(dir)).toEqual([]);
  });
});

describe('init --strict', () => {
  it('needs a GitHub login and changes nothing without one', () => {
    const dir = initRepo(ALEX);
    const result = cli(dir, ['init', '--agents', 'none', '--strict'], env);
    expect(result.code).not.toBe(0);
    expect(result.stderr).toContain('--strict --github <your-login>');
    expect(fs.existsSync(path.join(dir, '.teamhandoff'))).toBe(false);
  });

  it('rejects a login GitHub would not allow, and --github without --strict', () => {
    const dir = initRepo(ALEX);
    for (const login of ['-alex', 'a--b', 'x'.repeat(40), 'al ex']) {
      expect(
        cli(dir, ['init', '--agents', 'none', '--strict', '--github', login], env).code,
      ).not.toBe(0);
    }
    expect(cli(dir, ['init', '--agents', 'none', '--github', 'alex'], env).code).not.toBe(0);
    expect(fs.existsSync(path.join(dir, '.teamhandoff'))).toBe(false);
  });

  it('writes the workflow and script, records the login, and is idempotent', () => {
    const dir = initRepo(ALEX);
    const first = cli(dir, ['init', '--agents', 'none', '--strict', '--github', 'alex-dev'], env);
    expect(first.code).toBe(0);
    expect(first.stdout).toContain('wrote .github/workflows/teamhandoff-verify.yml');
    expect(first.stdout).toContain('branch protection');
    const templates = path.resolve(import.meta.dirname, '../../templates/strict');
    expect(readFile(dir, '.github/workflows/teamhandoff-verify.yml')).toBe(
      fs.readFileSync(path.join(templates, 'teamhandoff-verify.yml'), 'utf8'),
    );
    expect(readFile(dir, '.github/teamhandoff/verify.mjs')).toBe(
      fs.readFileSync(path.join(templates, 'verify.mjs'), 'utf8'),
    );
    expect(git(['config', '--local', 'teamhandoff.github'], { cwd: dir })).toBe('alex-dev');
    expect(readFile(dir, ALEX_FILE)).toContain('| github: alex-dev |');
    expect(cli(dir, ['lint'], env).code).toBe(0);

    // The saved login is used on re-runs; nothing is rewritten.
    const again = cli(dir, ['init', '--agents', 'none', '--strict'], env);
    expect(again.code).toBe(0);
    expect(again.stdout).not.toContain('wrote');
  });

  it('adds the login to an existing footer and leaves a changed workflow alone', () => {
    const dir = initRepo(ALEX);
    expect(cli(dir, ['init', '--agents', 'none'], env).code).toBe(0);
    expect(readFile(dir, ALEX_FILE)).not.toContain('github:');
    writeFile(dir, '.github/workflows/teamhandoff-verify.yml', 'name: ours\n');
    const result = cli(dir, ['init', '--agents', 'none', '--strict', '--github', 'alex-dev'], env);
    expect(result.code).toBe(0);
    expect(result.stdout).toContain('exists and differs from this version; left it as it is');
    expect(readFile(dir, '.github/workflows/teamhandoff-verify.yml')).toBe('name: ours\n');
    expect(readFile(dir, ALEX_FILE)).toContain('| github: alex-dev |');
  });

  it('uninstall unsets the login it set but leaves the team files', () => {
    const dir = initRepo(ALEX);
    cli(dir, ['init', '--agents', 'none', '--strict', '--github', 'alex-dev'], env);
    expect(cli(dir, ['uninstall'], env).code).toBe(0);
    expect(gitRun(dir, ['config', '--local', 'teamhandoff.github']).status).not.toBe(0);
    expect(fs.existsSync(path.join(dir, '.github/workflows/teamhandoff-verify.yml'))).toBe(true);
  });

  it('uninstall keeps a login the user had set before', () => {
    const dir = initRepo(ALEX);
    git(['config', '--local', 'teamhandoff.github', 'alex-dev'], { cwd: dir });
    cli(dir, ['init', '--agents', 'none', '--strict'], env);
    cli(dir, ['uninstall'], env);
    expect(git(['config', '--local', 'teamhandoff.github'], { cwd: dir })).toBe('alex-dev');
  });
});
