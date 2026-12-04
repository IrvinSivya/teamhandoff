/**
 * Install git hooks without taking over anyone's hook setup (SPEC 11 step 6, change 5).
 *
 * - git >= 2.54: hooks defined in local config (`hook.teamhandoff-<event>.*`). They
 *   run alongside husky, lefthook, pre-commit and plain `.git/hooks` files, and
 *   touch no files. This is the normal path.
 * - Older git, no hook manager, `core.hooksPath` unset: a shim in `.git/hooks/`
 *   that first runs the hook that was there before (moved aside), then ours.
 * - Older git with husky: one guarded line appended to `.husky/<event>`. This file
 *   is committed, so we say so. The guard makes it a no-op for teammates without
 *   teamhandoff.
 * - Older git with lefthook, pre-commit or a custom hooksPath: we print the exact
 *   lines to add rather than editing their config.
 * We never set `core.hooksPath`: it disables `.git/hooks` and makes `pre-commit
 * install` and `lefthook install` refuse to run.
 */
import fs from 'node:fs';
import path from 'node:path';
import { gitConfig, gitVersion, runGit, supportsConfigHooks, tryGit } from '../core/git.js';
import type { InstallRecord } from '../core/state.js';
import { dispatcherCommand, dispatcherPath, shQuote, toPosixPath } from './runtime.js';

export const GIT_EVENTS = ['pre-push', 'post-merge', 'post-rewrite'] as const;
export type GitEvent = (typeof GIT_EVENTS)[number];

/** Events whose hooks receive data on stdin. */
const STDIN_EVENTS: ReadonlySet<string> = new Set(['pre-push', 'post-rewrite']);
const SHIM_MARKER = '# teamhandoff hook shim';
const PREVIOUS_SUFFIX = '.pre-teamhandoff';
const HUSKY_MARKER = '# teamhandoff';

export type HookManager = 'husky' | 'lefthook' | 'pre-commit' | 'custom' | null;

export interface HookPaths {
  root: string;
  commonDir: string;
  stateDir: string;
}

export interface HookOptions {
  /** Pretend git is older than 2.54 (tests and `init --legacy-hooks`). */
  forceLegacy?: boolean;
}

/** Which hook manager (if any) the repo uses. */
export function detectHookManager(root: string): HookManager {
  const hooksPath = gitConfig('core.hooksPath', root);
  // Husky is only active when it has set core.hooksPath; a bare .husky/ folder in a
  // clone where husky never ran does nothing, so plain shims are the right choice.
  if (hooksPath?.includes('husky')) return 'husky';
  if (
    ['lefthook.yml', '.lefthook.yml', 'lefthook.yaml', '.lefthook.yaml'].some((f) =>
      fs.existsSync(path.join(root, f)),
    )
  ) {
    return 'lefthook';
  }
  if (fs.existsSync(path.join(root, '.pre-commit-config.yaml'))) return 'pre-commit';
  if (hooksPath) return 'custom';
  return null;
}

export function configHookName(event: GitEvent): string {
  return `hook.teamhandoff-${event}`;
}

/** Install hooks, recording every change in `record`. Returns human-readable notes. */
export function installGitHooks(
  paths: HookPaths,
  record: InstallRecord,
  options: HookOptions = {},
): string[] {
  const useConfig = !options.forceLegacy && supportsConfigHooks(gitVersion(paths.root));
  if (useConfig) return installConfigHooks(paths, record);
  const manager = detectHookManager(paths.root);
  if (manager === null) {
    const notes = installShims(paths, record);
    if (fs.existsSync(path.join(paths.root, '.husky'))) {
      notes.push(
        'git hooks: .husky/ exists but husky is not active in this clone; if you enable it later, run `teamhandoff init` again',
      );
    }
    return notes;
  }
  if (manager === 'husky') return installHuskyLines(paths, record);
  record.hookMode = 'manual';
  return manualInstructions(manager);
}

/** Remove everything installGitHooks recorded. */
export function uninstallGitHooks(paths: HookPaths, record: InstallRecord): void {
  for (const key of record.gitConfigKeys.filter((k) => k.startsWith('hook.teamhandoff-'))) {
    runGit(['config', '--local', '--unset-all', key], { cwd: paths.root });
  }
  for (const event of GIT_EVENTS) {
    runGit(['config', '--local', '--remove-section', configHookName(event)], { cwd: paths.root });
  }
  removeShims(record);
}

/**
 * Remove our shims and put the hooks they replaced back, without clobbering a hook
 * another tool wrote since. `pre-commit install` moves an existing hook to
 * `<hook>.legacy` and calls it from its own hook; if that moved file is our shim,
 * the previous hook goes back into the `.legacy` slot so the chain still works.
 */
function removeShims(record: InstallRecord): void {
  for (const shim of record.shims) {
    const legacy = `${shim.file}.legacy`;
    const slot = isShim(shim.file) ? shim.file : isShim(legacy) ? legacy : null;
    if (slot) fs.rmSync(slot);
    const restoreTo = slot ?? (fs.existsSync(shim.file) ? null : shim.file);
    if (shim.previous && fs.existsSync(shim.previous) && restoreTo) {
      fs.renameSync(shim.previous, restoreTo);
    }
  }
  record.shims = [];
}

function isShim(file: string): boolean {
  return fs.existsSync(file) && fs.readFileSync(file, 'utf8').includes(SHIM_MARKER);
}

function installConfigHooks(paths: HookPaths, record: InstallRecord): string[] {
  // After a git upgrade, shims from an earlier init would make every hook run twice.
  removeShims(record);
  for (const event of GIT_EVENTS) {
    const name = configHookName(event);
    setLocalConfig(paths.root, `${name}.command`, dispatcherCommand(paths.stateDir, event), record);
    setLocalConfig(paths.root, `${name}.event`, event, record);
  }
  record.hookMode = 'config';
  return [
    'git hooks: registered in .git/config (hook.teamhandoff-*), alongside any existing hooks',
  ];
}

function installShims(paths: HookPaths, record: InstallRecord): string[] {
  const hooksDir = path.join(paths.commonDir, 'hooks');
  fs.mkdirSync(hooksDir, { recursive: true });
  const notes: string[] = [];
  for (const event of GIT_EVENTS) {
    const file = path.join(hooksDir, event);
    let previous: string | null = null;
    const existing = fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : null;
    if (existing !== null && !existing.includes(SHIM_MARKER)) {
      previous = file + PREVIOUS_SUFFIX;
      if (fs.existsSync(previous)) {
        // Another tool replaced our shim after an earlier init. Moving its hook aside
        // would overwrite the hook we saved then, so leave both for the user.
        notes.push(
          `git hooks: ${toPosixPath(file)} changed since teamhandoff was installed and ${path.basename(previous)} still holds your earlier hook; teamhandoff left both alone. Combine them, delete ${path.basename(previous)}, and run init again.`,
        );
        continue;
      }
      fs.renameSync(file, previous);
    } else if (existing !== null) {
      previous = record.shims.find((s) => s.file === file)?.previous ?? null;
    }
    fs.writeFileSync(file, shimScript(event, dispatcherPath(paths.stateDir)), { mode: 0o755 });
    fs.chmodSync(file, 0o755);
    record.shims = [...record.shims.filter((s) => s.file !== file), { file, previous }];
  }
  record.hookMode = 'shim';
  return [
    `git hooks: shims in ${toPosixPath(hooksDir)} (existing hooks still run first)`,
    ...notes,
  ];
}

/**
 * A hook shim: run the previous hook (if any) with the same args and stdin, then
 * ours if run.sh still exists. Stdin is read once and replayed byte for byte (the
 * trailing `x` keeps `$(...)` from dropping final newlines).
 */
export function shimScript(event: string, dispatcher: string): string {
  const readsStdin = STDIN_EVENTS.has(event);
  const feed = readsStdin ? `printf '%s' "$input" | ` : '';
  return `#!/bin/sh
${SHIM_MARKER} for ${event}. Generated by \`teamhandoff init\`; removed by \`teamhandoff uninstall\`.
${readsStdin ? 'input=$(cat; printf x)\ninput=${input%x}\n' : ''}previous="$(dirname "$0")/${event}${PREVIOUS_SUFFIX}"
if [ -x "$previous" ]; then
  ${feed}"$previous" "$@" || exit $?
fi
dispatcher=${shQuote(toPosixPath(dispatcher))}
[ -f "$dispatcher" ] || exit 0
${feed}sh "$dispatcher" ${event} "$@"
`;
}

function installHuskyLines(paths: HookPaths, record: InstallRecord): string[] {
  const notes: string[] = [];
  for (const event of GIT_EVENTS) {
    const file = path.join(paths.root, '.husky', event);
    const line = huskyLine(event);
    const existing = fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : null;
    if (existing?.includes(line)) continue;
    if (existing === null) {
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(file, `${line}\n`, { mode: 0o755 });
      record.createdFiles.push(file);
      record.appendedLines.push({ file, line });
    } else {
      const prefix = existing.endsWith('\n') || existing === '' ? '' : '\n';
      fs.appendFileSync(file, `${prefix}${line}\n`);
      record.appendedLines.push({ file, line });
    }
    notes.push(`.husky/${event}: added one teamhandoff line (this file is committed)`);
  }
  record.hookMode = 'husky';
  return notes;
}

/**
 * A husky hook line. Guarded so it is a no-op for teammates without teamhandoff
 * (husky runs these files with `sh -e`, so an unguarded failure would block them).
 */
export function huskyLine(event: string): string {
  return `th="$(git rev-parse --git-common-dir)/teamhandoff/hooks/run.sh"; if [ -f "$th" ]; then sh "$th" ${event} "$@"; fi ${HUSKY_MARKER}`;
}

function manualInstructions(manager: Exclude<HookManager, null | 'husky'>): string[] {
  const call = (event: string, args: string): string =>
    `sh "$(git rev-parse --git-common-dir)/teamhandoff/hooks/run.sh" ${event} ${args}`;
  const lines = [
    `git hooks: your git is older than 2.54 and ${manager} manages hooks, so teamhandoff didn't edit them.`,
    'Add these, or upgrade git to 2.54+ and re-run `teamhandoff init`:',
  ];
  if (manager === 'lefthook') {
    lines.push(
      'In lefthook-local.yml:',
      `  pre-push:\n    commands:\n      teamhandoff:\n        run: ${call('pre-push', '{1} {2}')}\n        use_stdin: true`,
      `  post-merge:\n    commands:\n      teamhandoff:\n        run: ${call('post-merge', '{1}')}`,
      `  post-rewrite:\n    commands:\n      teamhandoff:\n        run: ${call('post-rewrite', '{1}')}\n        use_stdin: true`,
      'then run: lefthook install',
    );
  } else {
    for (const event of GIT_EVENTS) lines.push(`  ${event}: ${call(event, '"$@"')}`);
  }
  return lines;
}

function setLocalConfig(root: string, key: string, value: string, record: InstallRecord): void {
  if (tryGit(['config', '--local', '--get-all', key], { cwd: root }) !== value) {
    runGit(['config', '--local', '--replace-all', key, value], { cwd: root });
  }
  if (!record.gitConfigKeys.includes(key)) record.gitConfigKeys.push(key);
}

/** Exposed for the merge driver installer, which shares the config bookkeeping. */
export { setLocalConfig };
