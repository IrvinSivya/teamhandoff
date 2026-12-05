/**
 * Replaces the OWNER placeholder with the real GitHub login at launch (SPEC 17).
 * Usage: npm run launch:owner -- <login> [--dry-run]
 * Only tracked text files are changed. Planning notes keep their placeholder text,
 * since there OWNER describes the placeholder itself.
 */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

/** Files and folders that mention OWNER as a concept, not as a link. */
const KEEP = [
  'SPEC.md',
  'PLAN.md',
  'docs/research/',
  'docs/launch/GO-PUBLIC.md',
  'docs/launch/CHECKLIST.md',
  'scripts/replace-owner.ts',
  'test/unit/replace-owner.test.ts',
];
const TEXT = /\.(ts|mts|js|mjs|json|md|txt|yml|yaml|svg|html)$/;

/** GitHub logins: letters, digits and single hyphens, at most 39 characters. */
export function isLogin(login: string): boolean {
  return /^[A-Za-z0-9](?:[A-Za-z0-9]|-(?=[A-Za-z0-9])){0,38}$/.test(login);
}

/** Replace every OWNER placeholder; GitHub Pages hosts are lowercase. */
export function replaceOwner(text: string, login: string): string {
  return text
    .replace(/\bOWNER\.github\.io\b/g, `${login.toLowerCase()}.github.io`)
    .replace(/\bOWNER\b/g, login);
}

/** Tracked files (forward-slash paths) that the placeholder should be replaced in. */
export function targetFiles(files: readonly string[]): string[] {
  return files.filter(
    (file) => TEXT.test(file) && !KEEP.some((keep) => file === keep || file.startsWith(keep)),
  );
}

/** Apply the replacement in `root`; returns the files that changed. */
export function run(root: string, login: string, dryRun: boolean): string[] {
  if (!isLogin(login)) throw new Error(`not a GitHub login: ${login}`);
  const tracked = execFileSync('git', ['ls-files', '-z'], { cwd: root, encoding: 'utf8' })
    .split('\0')
    .filter(Boolean);
  const changed: string[] = [];
  for (const file of targetFiles(tracked)) {
    const full = path.join(root, file);
    const before = fs.readFileSync(full, 'utf8');
    const after = replaceOwner(before, login);
    if (after === before) continue;
    changed.push(file);
    if (!dryRun) fs.writeFileSync(full, after);
  }
  return changed;
}

// Run only when started directly; compare real paths so symlinked folders still match.
if (process.argv[1] && fs.realpathSync(process.argv[1]) === fs.realpathSync(import.meta.filename)) {
  const args = process.argv.slice(2);
  const login = args.find((arg) => !arg.startsWith('--'));
  if (!login) {
    console.error('usage: npm run launch:owner -- <github-login> [--dry-run]');
    process.exit(2);
  }
  const dryRun = args.includes('--dry-run');
  const changed = run(path.resolve(import.meta.dirname, '..'), login, dryRun);
  for (const file of changed) console.log(`${dryRun ? 'would change' : 'changed'} ${file}`);
  console.log(`${changed.length} files. Then: npm run docs:llms, run all checks, commit.`);
}
