/**
 * `init --strict` (SPEC 10, strict mode): add the GitHub Action that checks every
 * change to `.teamhandoff/<name>.md` is a signed commit by <name>'s GitHub account.
 *
 * - Records the user's GitHub login (`git config teamhandoff.github`), which goes
 *   in the `github:` field of their handoff footer; the Action maps files to
 *   accounts with it.
 * - Writes `.github/workflows/teamhandoff-verify.yml` and the script it runs,
 *   `.github/teamhandoff/verify.mjs` (templates/strict/ in the package). These are
 *   team files: commit them. Uninstall leaves them, since other teammates rely on
 *   them; delete both to turn strict mode off.
 * It doesn't change the user's signing setup: signing needs a key only they can add.
 */
import fs from 'node:fs';
import path from 'node:path';
import { footerFor } from '../core/edit.js';
import { UserError } from '../core/errors.js';
import { parseHandoff, serializeHandoff, withFooter } from '../core/format.js';
import { gitConfig, runGit, tryGit } from '../core/git.js';
import { handoffAbsPath } from '../core/paths.js';
import { resolveUser } from '../core/user.js';
import { footerIdentity } from '../core/workspace.js';
import type { InitStepContext } from './init.js';
import { defaultRuntimeSource } from './runtime.js';

export const STRICT_FILES = [
  { template: 'teamhandoff-verify.yml', target: '.github/workflows/teamhandoff-verify.yml' },
  { template: 'verify.mjs', target: '.github/teamhandoff/verify.mjs' },
] as const;

/** GitHub's login rules: letters, digits and single dashes, up to 39 characters. */
const LOGIN_RE = /^[A-Za-z0-9](?:[A-Za-z0-9]|-(?=[A-Za-z0-9])){0,38}$/;

export interface StrictOptions {
  /** GitHub login from --github; otherwise git config teamhandoff.github is used. */
  github?: string | undefined;
  runtimeSource?: string | undefined;
}

function loginFor(root: string, options: StrictOptions): string {
  const login = options.github ?? gitConfig('teamhandoff.github', root);
  if (!login) {
    throw new UserError(
      'Strict mode needs your GitHub login, to tie your handoff file to your account: ' +
        'npx teamhandoff init --strict --github <your-login>',
    );
  }
  if (!LOGIN_RE.test(login)) throw new UserError(`"${login}" isn't a valid GitHub login.`);
  return login;
}

/** Runs before init changes anything. */
export function strictPreflight(options: StrictOptions) {
  return (repo: { root: string }): void => {
    loginFor(repo.root, options);
  };
}

export function strictInstallStep(options: StrictOptions) {
  return (ctx: InitStepContext): string[] => {
    const root = ctx.repo.root;
    const login = loginFor(root, options);
    // Uninstall unsets the key only if init was the one that set it.
    const before = tryGit(['config', '--local', '--get', 'teamhandoff.github'], { cwd: root });
    if (before === null && !ctx.record.gitConfigKeys.includes('teamhandoff.github')) {
      ctx.record.gitConfigKeys.push('teamhandoff.github');
    }
    runGit(['config', '--local', 'teamhandoff.github', login], { cwd: root });
    updateFooter(root);
    const notes = writeTemplates(root, options.runtimeSource);
    notes.push(
      `strict mode: your handoff footer now names GitHub account @${login}`,
      'strict mode: commit .github/workflows/teamhandoff-verify.yml and .github/teamhandoff/verify.mjs, then in branch protection require pull requests and the "teamhandoff verify" check',
      'strict mode: merge pull requests with a merge commit; rebase merges can drop signatures, and a squash merge credits one person for everyone\'s handoff edits',
      'strict mode: every teammate signs commits (a GPG or SSH key added to GitHub, and git config commit.gpgsign true) and runs: npx teamhandoff init --strict --github <their-login>',
    );
    return notes;
  };
}

function writeTemplates(root: string, runtimeSource = defaultRuntimeSource()): string[] {
  const templates = path.resolve(runtimeSource, '..', 'templates', 'strict');
  return STRICT_FILES.flatMap(({ template, target }) => {
    const content = fs.readFileSync(path.join(templates, template), 'utf8');
    const file = path.join(root, ...target.split('/'));
    if (fs.existsSync(file)) {
      if (fs.readFileSync(file, 'utf8') === content) return [];
      return [`strict mode: ${target} exists and differs from this version; left it as it is`];
    }
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, content);
    return [`strict mode: wrote ${target}`];
  });
}

/** Put the GitHub login in the user's own footer now, not at their next handoff. */
function updateFooter(root: string): void {
  const user = resolveUser(root);
  const file = handoffAbsPath(root, user.slug);
  if (!fs.existsSync(file)) return;
  const text = fs.readFileSync(file, 'utf8');
  const doc = parseHandoff(text);
  if (!doc.footer) return;
  const next = serializeHandoff(withFooter(doc, footerFor(footerIdentity(root, user))));
  if (next !== text) fs.writeFileSync(file, next);
}
