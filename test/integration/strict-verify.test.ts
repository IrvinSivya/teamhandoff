/**
 * The strict-mode GitHub check (templates/strict/verify.mjs) and its workflow:
 * the pure functions against recorded GitHub API JSON, the whole script against
 * real git repos and a local stand-in for the GitHub API, and the workflow's shape.
 */
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { afterEach, describe, expect, it } from 'vitest';
import { git } from '../../src/core/git.js';
import {
  ALEX,
  BLAIR,
  cleanupTempDirs,
  commitAll,
  initRepo,
  setIdentity,
  tempDir,
  writeFile,
} from '../helpers/repo.js';

afterEach(cleanupTempDirs);

const TEMPLATES = path.resolve(import.meta.dirname, '../../templates/strict');
const SCRIPT = path.join(TEMPLATES, 'verify.mjs');
const FIXTURES = path.resolve(import.meta.dirname, '../fixtures/github');

interface GithubCommit {
  sha: string;
  commit: { verification: { verified: boolean } };
  author: { login: string } | null;
  committer: { login: string } | null;
}
interface Targets {
  ranges: [string, string][];
  shas: string[];
}
interface GitProbe {
  isAncestor: (a: string, b: string) => boolean;
  exists: (rev: string) => boolean;
}
interface VerifyModule {
  footerLogin(text: string): string | null;
  isHandoffPath(file: string): boolean;
  inHandoffFolder(file: string): boolean;
  parseLog(out: string): { sha: string; parents: string[]; files: string[] }[];
  targetsFromEvent(name: string, event: unknown, git: GitProbe): Targets;
  check(
    commits: { sha: string; files: string[] }[],
    deps: {
      owner: (sha: string, file: string) => string | null;
      fetchCommit: (sha: string) => Promise<GithubCommit>;
    },
  ): Promise<string[]>;
}

// A computed specifier keeps TypeScript from looking for types of the plain .mjs file.
const verify = (await import(pathToFileURL(SCRIPT).href)) as VerifyModule;

function fixture(name: string): GithubCommit {
  return JSON.parse(fs.readFileSync(path.join(FIXTURES, `${name}.json`), 'utf8')) as GithubCommit;
}

const FOOTER = (login: string) =>
  `<!-- teamhandoff v1 | author: Alex Kim <alex@example.com> | github: ${login} | https://github.com/IrvinSivya/teamhandoff -->`;

describe('footerLogin', () => {
  it('reads the login from the last line', () => {
    expect(verify.footerLogin(`hi\n\n## Now\n\n${FOOTER('alex-dev')}\n`)).toBe('alex-dev');
    expect(verify.footerLogin(`hi\r\n${FOOTER('Alex9')}\r\n`)).toBe('Alex9');
  });
  it('works when github is the last field', () => {
    expect(verify.footerLogin('<!-- teamhandoff v1 | author: A <a@b.c> | github: alex -->')).toBe(
      'alex',
    );
  });
  it('is null without a footer or a login', () => {
    expect(verify.footerLogin('hi\n')).toBeNull();
    expect(verify.footerLogin('<!-- teamhandoff v1 | author: A <a@b.c> -->')).toBeNull();
    // A login line in the body doesn't count: only the footer.
    expect(verify.footerLogin(`${FOOTER('alex')}\nmore text\n`)).toBeNull();
  });
});

describe('handoff paths', () => {
  it('accepts lowercase handoff files only', () => {
    expect(verify.isHandoffPath('.teamhandoff/alex-kim.md')).toBe(true);
    expect(verify.isHandoffPath('.teamhandoff/Alex-Kim.md')).toBe(false);
    expect(verify.isHandoffPath('.TEAMHANDOFF/alex-kim.md')).toBe(false);
    expect(verify.isHandoffPath('.teamhandoff/CLAUDE.md')).toBe(false);
    expect(verify.isHandoffPath('.teamhandoff/agents.md')).toBe(false);
    expect(verify.isHandoffPath('.teamhandoff/sub/x.md')).toBe(false);
    expect(verify.isHandoffPath('docs/alex.md')).toBe(false);
  });
  it('sees the folder in any letter case', () => {
    expect(verify.inHandoffFolder('.TeamHandoff/alex-kim.md')).toBe(true);
    expect(verify.inHandoffFolder('docs/.teamhandoff/x.md')).toBe(false);
  });
  it('parses log output, keeping only paths in the folder, quoted ones too', () => {
    const out =
      '\u0001aaa\u0000p1\n\n.teamhandoff/alex-kim.md\nsrc/app.ts\n' +
      '\u0001bbb\u0000p1 p2\n\n".teamhandoff/a\\nb.md"\n.TEAMHANDOFF/x.md\n';
    expect(verify.parseLog(out)).toEqual([
      { sha: 'aaa', parents: ['p1'], files: ['.teamhandoff/alex-kim.md'] },
      {
        sha: 'bbb',
        parents: ['p1', 'p2'],
        files: ['".teamhandoff/a\\nb.md"', '.TEAMHANDOFF/x.md'],
      },
    ]);
  });
});

describe('targetsFromEvent', () => {
  const probe = (ancestor: boolean, exists = true): GitProbe => ({
    isAncestor: () => ancestor,
    exists: () => exists,
  });
  const repository = { default_branch: 'main' };

  it('uses base..head for pull requests', () => {
    const event = { pull_request: { base: { sha: 'b1' }, head: { sha: 'h1' } } };
    expect(verify.targetsFromEvent('pull_request_target', event, probe(true))).toEqual({
      ranges: [['b1', 'h1']],
      shas: [],
    });
  });
  it('uses before..after for ordinary pushes', () => {
    const event = { before: 'a0', after: 'a1', commits: [], ref: 'refs/heads/main', repository };
    expect(verify.targetsFromEvent('push', event, probe(true))).toEqual({
      ranges: [['a0', 'a1']],
      shas: [],
    });
  });
  it('after a force push or a new branch, checks what the default branch lacks', () => {
    const forced = {
      before: 'old',
      after: 'a1',
      commits: [{ id: 'a1' }],
      ref: 'refs/heads/x',
      repository,
    };
    expect(verify.targetsFromEvent('push', forced, probe(false))).toEqual({
      ranges: [['refs/remotes/origin/main', 'a1']],
      shas: ['a1'],
    });
    const fresh = { ...forced, before: '0'.repeat(40) };
    expect(verify.targetsFromEvent('push', fresh, probe(true)).ranges).toEqual([
      ['refs/remotes/origin/main', 'a1'],
    ]);
  });
  it('a force push to the default branch checks the commits GitHub lists', () => {
    const event = {
      before: 'old',
      after: 'c2',
      commits: [{ id: 'c1' }, { id: 'c2' }],
      ref: 'refs/heads/main',
      repository,
    };
    expect(verify.targetsFromEvent('push', event, probe(false))).toEqual({
      ranges: [],
      shas: ['c1', 'c2'],
    });
    const huge = { ...event, commits: Array.from({ length: 2048 }, (_, i) => ({ id: String(i) })) };
    expect(() => verify.targetsFromEvent('push', huge, probe(false))).toThrow(/too many commits/);
  });
});

describe('check against recorded GitHub API JSON', () => {
  const run = (
    name: string,
    owner: string | null = 'alex-dev',
    files = ['.teamhandoff/alex-kim.md'],
  ) =>
    verify.check([{ sha: '6dcb09b5b57875f334f61aebed695e2e4193db5e', files }], {
      owner: () => owner,
      fetchCommit: () => Promise.resolve(fixture(name)),
    });

  it('passes a signed commit by the owner', async () => {
    expect(await run('commit-verified')).toEqual([]);
  });
  it('matches logins without regard to case', async () => {
    expect(await run('commit-verified', 'Alex-Dev')).toEqual([]);
  });
  it("passes GitHub's own signed commit (web editor, squash merge) for its author", async () => {
    expect(await run('commit-web-flow')).toEqual([]);
  });
  it('fails an unsigned commit', async () => {
    expect(await run('commit-unsigned')).toEqual([
      expect.stringContaining("doesn't mark it as verified"),
    ]);
  });
  it('fails a GitHub commit made for someone else', async () => {
    expect(await run('commit-other-author')).toEqual([
      expect.stringContaining('(owner @alex-dev) but was signed for @blair-ode'),
    ]);
  });
  it("fails a commit signed by someone else under the owner's author name", async () => {
    // GitHub verifies the committer's signature; the author fields are free text.
    expect(await run('commit-spoofed-author')).toEqual([
      expect.stringContaining('(owner @alex-dev) but was signed for @blair-ode'),
    ]);
  });
  it('fails a commit GitHub links to no account', async () => {
    expect(await run('commit-no-login')).toEqual([expect.stringContaining('signed for @unknown')]);
  });
  it('fails when the file names no owner', async () => {
    expect(await run('commit-verified', null)).toEqual([
      expect.stringContaining('no "github: <login>" field'),
    ]);
  });
  it('fails odd file names without asking the API', async () => {
    let calls = 0;
    const problems = await verify.check(
      [{ sha: 'abc1234', files: ['.teamhandoff/Alex-Kim.md', '.TEAMHANDOFF/alex-kim.md'] }],
      {
        owner: () => 'x',
        fetchCommit: () => {
          calls++;
          return Promise.resolve(fixture('commit-verified'));
        },
      },
    );
    expect(problems).toEqual([
      'abc1234 changes ".teamhandoff/Alex-Kim.md", which isn\'t a valid handoff file name',
      'abc1234 changes ".TEAMHANDOFF/alex-kim.md", which isn\'t a valid handoff file name',
    ]);
    expect(calls).toBe(0);
  });
});

describe('verify.mjs end to end', () => {
  /** A local stand-in for api.github.com that answers from a sha -> JSON map. */
  async function fakeApi(answers: Map<string, GithubCommit>) {
    const seen: string[] = [];
    const server = http.createServer((req, res) => {
      seen.push(`${req.headers.authorization ?? ''} ${req.url ?? ''}`);
      const sha = /\/repos\/o\/r\/commits\/([0-9a-f]+)$/.exec(req.url ?? '')?.[1] ?? '';
      const answer = answers.get(sha);
      res.writeHead(answer ? 200 : 404, { 'content-type': 'application/json' });
      res.end(JSON.stringify(answer ?? { message: 'Not Found' }));
    });
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    const address = server.address();
    const port = typeof address === 'object' && address ? address.port : 0;
    return { url: `http://127.0.0.1:${String(port)}`, seen, close: () => server.close() };
  }

  /** Run the script as the workflow does: async, so the fake API can answer. */
  async function runScript(cwd: string, eventName: string, event: unknown, apiUrl: string) {
    const eventFile = path.join(tempDir('th-event-'), 'event.json');
    fs.writeFileSync(eventFile, JSON.stringify(event));
    const env = {
      GITHUB_EVENT_PATH: eventFile,
      GITHUB_EVENT_NAME: eventName,
      GITHUB_REPOSITORY: 'o/r',
      GITHUB_API_URL: apiUrl,
      GITHUB_TOKEN: 'test-token',
    };
    return new Promise<{ code: number | null; stdout: string }>((resolve) => {
      const child = spawn(process.execPath, [SCRIPT], { cwd, env: { ...process.env, ...env } });
      let stdout = '';
      child.stdout.on('data', (chunk: Buffer) => (stdout += chunk.toString()));
      child.on('close', (code) => {
        resolve({ code, stdout });
      });
    });
  }

  function handoff(login: string, note: string): string {
    return `${note}\n\n## Now\n\n## Next for you\n\n## Decisions in force\n\n## History\n\n${FOOTER(login)}\n`;
  }

  /** A repo where Alex committed a handoff; every commit is answered as signed by Alex. */
  async function setup() {
    const dir = initRepo(ALEX);
    const root = git(['rev-parse', 'HEAD'], { cwd: dir });
    writeFile(dir, '.teamhandoff/alex-kim.md', handoff('alex-dev', 'first'));
    const first = commitAll(dir, 'docs: handoff');
    const answers = new Map<string, GithubCommit>([[first, fixture('commit-verified')]]);
    const api = await fakeApi(answers);
    return { dir, root, first, answers, api };
  }
  const push = (before: string, after: string) => ({
    before,
    after,
    ref: 'refs/heads/main',
    repository: { default_branch: 'main' },
    commits: [{ id: after }],
  });

  it('checks each pushed commit that changed a handoff file', async () => {
    const { dir, root, first, answers, api } = await setup();
    try {
      writeFile(dir, 'src/app.ts', 'export {};\n');
      commitAll(dir, 'feat: unrelated');
      setIdentity(dir, BLAIR);
      writeFile(dir, '.teamhandoff/alex-kim.md', handoff('blair-ode', 'mine now'));
      const takeover = commitAll(dir, 'docs: take over');
      answers.set(takeover, fixture('commit-other-author'));

      const result = await runScript(dir, 'push', push(root, takeover), api.url);
      expect(result.code).toBe(1);
      // The owner is the footer login before the takeover commit, not the one it wrote.
      expect(result.stdout).toContain(
        `::error::teamhandoff: ${takeover.slice(0, 7)} changed .teamhandoff/alex-kim.md (owner @alex-dev) but was signed for @blair-ode`,
      );
      expect(result.stdout).not.toContain(first.slice(0, 7));
      // Two API calls, both authenticated; the unrelated commit isn't looked up.
      expect(api.seen).toHaveLength(2);
      expect(api.seen.every((line) => line.startsWith('Bearer test-token '))).toBe(true);

      const ok = await runScript(dir, 'push', push(root, `${takeover}~1`), api.url);
      expect(ok.code).toBe(0);
      expect(ok.stdout).toContain('1 commit(s) checked');
    } finally {
      api.close();
    }
  });

  it('a merge that rewrites a handoff file is checked; a plain merge is not', async () => {
    const { dir, root, answers, api } = await setup();
    try {
      git(['checkout', '-q', '-b', 'side'], { cwd: dir });
      writeFile(dir, 'src/side.ts', 'export {};\n');
      commitAll(dir, 'feat: side');
      git(['checkout', '-q', 'main'], { cwd: dir });
      setIdentity(dir, BLAIR);
      git(['merge', '-q', '--no-ff', '--no-edit', 'side'], { cwd: dir });
      const plain = git(['rev-parse', 'HEAD'], { cwd: dir });
      expect((await runScript(dir, 'push', push(root, plain), api.url)).code).toBe(0);

      git(['checkout', '-q', 'side'], { cwd: dir });
      writeFile(dir, 'src/side2.ts', 'export {};\n');
      commitAll(dir, 'feat: side 2');
      git(['checkout', '-q', 'main'], { cwd: dir });
      git(['merge', '-q', '--no-ff', '--no-commit', 'side'], { cwd: dir });
      writeFile(dir, '.teamhandoff/alex-kim.md', handoff('alex-dev', 'sneaky'));
      const sneaky = commitAll(dir, 'Merge branch side');
      answers.set(sneaky, fixture('commit-other-author'));
      const result = await runScript(dir, 'push', push(root, sneaky), api.url);
      expect(result.code).toBe(1);
      expect(result.stdout).toContain(`${sneaky.slice(0, 7)} changed .teamhandoff/alex-kim.md`);
    } finally {
      api.close();
    }
  });

  it('fails a file name in another letter case', async () => {
    const { dir, root, api } = await setup();
    try {
      setIdentity(dir, BLAIR);
      // Added through the index, so it works on case-insensitive file systems too.
      const blob = git(['hash-object', '-w', '--stdin'], { cwd: dir, input: 'gotcha\n' });
      git(['update-index', '--add', '--cacheinfo', `100644,${blob},.teamhandoff/Alex-Kim.md`], {
        cwd: dir,
      });
      git(['commit', '-q', '-m', 'docs: case'], { cwd: dir });
      const sha = git(['rev-parse', 'HEAD'], { cwd: dir });
      const result = await runScript(dir, 'push', push(root, sha), api.url);
      expect(result.code).toBe(1);
      expect(result.stdout).toContain(
        `".teamhandoff/Alex-Kim.md", which isn't a valid handoff file name`,
      );
    } finally {
      api.close();
    }
  });

  it('after a force push, checks what the default branch lacks', async () => {
    const { dir, first, answers, api } = await setup();
    try {
      git(['update-ref', 'refs/remotes/origin/main', first], { cwd: dir });
      git(['checkout', '-q', '-b', 'feature'], { cwd: dir });
      setIdentity(dir, BLAIR);
      writeFile(dir, '.teamhandoff/alex-kim.md', handoff('alex-dev', 'rebased edit'));
      const edit = commitAll(dir, 'docs: edit');
      answers.set(edit, fixture('commit-unsigned'));
      const event = {
        before: 'f'.repeat(40), // the old tip, gone after the force push
        after: edit,
        ref: 'refs/heads/feature',
        repository: { default_branch: 'main' },
        commits: [],
      };
      const result = await runScript(dir, 'push', event, api.url);
      expect(result.code).toBe(1);
      expect(result.stdout).toContain(
        `${edit.slice(0, 7)} changed .teamhandoff/alex-kim.md but GitHub doesn't mark it as verified`,
      );
    } finally {
      api.close();
    }
  });

  it('checks the commits of a pull request', async () => {
    const { dir, first, answers, api } = await setup();
    try {
      git(['checkout', '-q', '-b', 'pr'], { cwd: dir });
      writeFile(dir, '.teamhandoff/alex-kim.md', handoff('alex-dev', 'from a fork'));
      const edit = commitAll(dir, 'docs: edit');
      answers.set(edit, fixture('commit-spoofed-author'));
      const event = { pull_request: { base: { sha: first }, head: { sha: edit } } };
      const result = await runScript(dir, 'pull_request_target', event, api.url);
      expect(result.code).toBe(1);
      expect(result.stdout).toContain('but was signed for @blair-ode');
    } finally {
      api.close();
    }
  });

  it('fails closed when the API errors', async () => {
    const { dir, root, first, answers, api } = await setup();
    answers.delete(first);
    try {
      const result = await runScript(dir, 'push', push(root, first), api.url);
      expect(result.code).toBe(1);
      expect(result.stdout).toContain('::error::teamhandoff verify failed: GitHub API 404');
    } finally {
      api.close();
    }
  });
});

describe('teamhandoff-verify.yml', () => {
  const yml = fs.readFileSync(path.join(TEMPLATES, 'teamhandoff-verify.yml'), 'utf8');

  it('is plain YAML we can read without a parser', () => {
    expect(yml).not.toContain('\t');
    expect(yml.endsWith('\n')).toBe(true);
    for (const line of yml.split('\n')) {
      // Two-space indentation throughout.
      expect((/^ */.exec(line)?.[0].length ?? 0) % 2).toBe(0);
    }
  });
  it('runs on every push and pull request with read-only permissions', () => {
    // No paths filter: a required check that never runs blocks merging.
    expect(yml).toMatch(/^on:\n {2}push:\n {2}pull_request_target:\n\n/m);
    expect(yml).not.toContain('paths:');
    expect(yml).toMatch(/^permissions:\n {2}contents: read\n\njobs:/m);
  });
  it("takes the script from the base branch and never runs the pull request's code", () => {
    expect(yml).toMatch(
      /ref: \$\{\{ github\.event\.pull_request\.base\.sha \|\| github\.sha \}\}\n {10}path: tool\n/,
    );
    expect(yml).toMatch(
      /ref: \$\{\{ github\.event\.pull_request\.head\.sha \|\| github\.sha \}\}\n {10}path: repo\n {10}fetch-depth: 0\n/,
    );
    expect(yml.match(/persist-credentials: false/g)).toHaveLength(2);
    expect(yml).toContain('node ../tool/.github/teamhandoff/verify.mjs');
    expect(yml.split('steps:')[1]).not.toMatch(/npm|npx|\.\/repo|repo\/\.github/);
    // Untrusted event fields are never put into the shell script.
    expect(yml.split('run: |')[1]).not.toContain('${{');
    expect(yml).toContain('GITHUB_TOKEN: ${{ github.token }}');
    expect(yml).toMatch(/timeout-minutes: \d+/);
  });
  it('the job name is the check name the notes tell people to require', () => {
    expect(yml).toMatch(/^ {4}name: teamhandoff verify$/m);
  });

  const actionlint = spawnSync('actionlint', ['-version'], { encoding: 'utf8' });
  it.runIf(actionlint.status === 0)('passes actionlint (when installed)', () => {
    const dir = tempDir('th-actionlint-');
    writeFile(dir, '.github/workflows/teamhandoff-verify.yml', yml);
    const result = spawnSync('actionlint', [], { cwd: dir, encoding: 'utf8' });
    expect(result.stdout + result.stderr).toBe('');
    expect(result.status).toBe(0);
  });
});
