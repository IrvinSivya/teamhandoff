/**
 * Register the local merge driver for handoff files (SPEC change 3).
 *
 * Both pieces are local to this clone and never committed: a line in
 * `.git/info/attributes` mapping `.teamhandoff/*.md` to the `teamhandoff` driver,
 * and `merge.teamhandoff.*` in `.git/config`. Merges on GitHub don't use it.
 */
import fs from 'node:fs';
import path from 'node:path';
import { runGit } from '../core/git.js';
import type { InstallRecord } from '../core/state.js';
import { setLocalConfig, type HookPaths } from './githooks.js';
import { mergeDriverCommand } from './runtime.js';

export const ATTRIBUTES_LINE = '.teamhandoff/*.md merge=teamhandoff';

export function installMergeDriver(paths: HookPaths, record: InstallRecord): string[] {
  setLocalConfig(paths.root, 'merge.teamhandoff.name', 'teamhandoff handoff file merge', record);
  setLocalConfig(
    paths.root,
    'merge.teamhandoff.driver',
    mergeDriverCommand(paths.stateDir),
    record,
  );
  appendLineOnce(path.join(paths.commonDir, 'info', 'attributes'), ATTRIBUTES_LINE, record);
  return [
    'merge driver: .teamhandoff/*.md merges locally without conflicts (.git/info/attributes)',
  ];
}

export function uninstallMergeDriver(paths: HookPaths): void {
  runGit(['config', '--local', '--remove-section', 'merge.teamhandoff'], { cwd: paths.root });
}

/**
 * Append a line to a local file unless already present; record it for uninstall.
 * Used for `.git/info/attributes` and `.git/info/exclude`.
 */
export function appendLineOnce(file: string, line: string, record: InstallRecord): void {
  const existing = fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : null;
  if (existing?.split(/\r?\n/).includes(line)) return;
  fs.mkdirSync(path.dirname(file), { recursive: true });
  if (existing === null) {
    fs.writeFileSync(file, `${line}\n`);
    record.createdFiles.push(file);
  } else {
    const prefix = existing === '' || existing.endsWith('\n') ? '' : '\n';
    fs.appendFileSync(file, `${prefix}${line}\n`);
  }
  if (!record.appendedLines.some((a) => a.file === file && a.line === line)) {
    record.appendedLines.push({ file, line });
  }
}

/**
 * Remove a line we appended (and nothing else). Lines are compared without their
 * line ending, since the file may use CRLF while we appended LF.
 */
export function removeAppendedLine(file: string, line: string): void {
  if (!fs.existsSync(file)) return;
  // Each piece keeps its own line ending, so the rest of the file is untouched.
  const pieces = fs.readFileSync(file, 'utf8').match(/[^\n]*\n|[^\n]+$/g) ?? [];
  const index = pieces.findLastIndex((piece) => piece.replace(/\r?\n$/, '') === line);
  if (index === -1) return;
  pieces.splice(index, 1);
  fs.writeFileSync(file, pieces.join(''));
}
