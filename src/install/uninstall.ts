/**
 * `teamhandoff uninstall`: revert exactly what `init` recorded (SPEC section 9).
 *
 * Shared files: removes the AGENTS.md block and the CLAUDE.md import only if we
 * inserted them (a block a teammate committed earlier stays), and deletes either
 * file if we created it and nothing else was added. `--keep-files` leaves both
 * shared files alone. Local pieces (hooks, merge driver, config, runtime, state)
 * always go. `.teamhandoff/` stays unless `--purge`, which removes only your own
 * file: deleting teammates' files would violate "never edit a teammate's file".
 */
import fs from 'node:fs';
import path from 'node:path';
import { runGit } from '../core/git.js';
import { handoffAbsPath, HANDOFF_DIR, resolveRepo, type RepoPaths } from '../core/paths.js';
import { emptyInstallRecord, readState, type InstallRecord } from '../core/state.js';
import { resolveUser } from '../core/user.js';
import { removeAgentsBlock, removeClaudeImport } from './blocks.js';
import { uninstallGitHooks } from './githooks.js';
import { removeAppendedLine, uninstallMergeDriver } from './mergedriver.js';

export interface UninstallOptions {
  cwd: string;
  keepFiles?: boolean | undefined;
  purge?: boolean | undefined;
  /** Extra uninstallers (agent adapters plug in here). */
  extraSteps?: readonly ((ctx: { repo: RepoPaths; record: InstallRecord }) => string[])[];
}

export function runUninstall(options: UninstallOptions): string[] {
  const repo = resolveRepo(options.cwd);
  const record = readState(repo.stateDir).install ?? emptyInstallRecord();
  const notes: string[] = [];

  if (!options.keepFiles) {
    const edited = record.sharedFilesRoot;
    const root = edited && fs.existsSync(edited) ? edited : repo.root;
    notes.push(...revertSharedFiles(root, record));
  }
  for (const step of options.extraSteps ?? []) notes.push(...step({ repo, record }));

  const hookPaths = { root: repo.root, commonDir: repo.commonDir, stateDir: repo.stateDir };
  uninstallGitHooks(hookPaths, record);
  uninstallMergeDriver(hookPaths);
  for (const { file, line } of record.appendedLines) removeAppendedLine(file, line);
  for (const file of record.createdFiles) deleteIfEmpty(file);
  for (const key of record.gitConfigKeys) {
    runGit(['config', '--local', '--unset-all', key], { cwd: repo.root });
  }
  notes.push('removed git hooks, merge driver and local config');

  if (options.purge) notes.push(...purgeOwnFile(repo.root));
  fs.rmSync(repo.stateDir, { recursive: true, force: true });
  notes.push('removed .git/teamhandoff (runtime and state)');
  return notes;
}

function revertSharedFiles(root: string, record: InstallRecord): string[] {
  const notes: string[] = [];
  const agentsFile = path.join(root, 'AGENTS.md');
  if (fs.existsSync(agentsFile) && (record.agentsMd.inserted || record.agentsMd.created)) {
    const after = removeAgentsBlock(fs.readFileSync(agentsFile, 'utf8'), record.agentsMd.inserted);
    writeOrDelete(agentsFile, after, record.agentsMd.created);
    notes.push('removed the teamhandoff block from AGENTS.md');
  }
  const claudeFile = path.join(root, 'CLAUDE.md');
  if (fs.existsSync(claudeFile) && record.claudeMd.inserted) {
    const after = removeClaudeImport(fs.readFileSync(claudeFile, 'utf8'), record.claudeMd.inserted);
    writeOrDelete(claudeFile, after, record.claudeMd.created);
    notes.push('removed the @AGENTS.md line we added to CLAUDE.md');
  }
  return notes;
}

/** Write the reverted text, or delete the file if we created it and it is now empty. */
function writeOrDelete(file: string, text: string, weCreated: boolean): void {
  if (weCreated && text.trim() === '') fs.rmSync(file);
  else fs.writeFileSync(file, text);
}

/** Delete a file init created if it is now blank, or a folder init created if it is now empty. */
function deleteIfEmpty(file: string): void {
  if (!fs.existsSync(file)) return;
  if (fs.statSync(file).isDirectory()) {
    if (fs.readdirSync(file).length === 0) fs.rmdirSync(file);
  } else if (fs.readFileSync(file, 'utf8').trim() === '') {
    fs.rmSync(file);
  }
}

function purgeOwnFile(root: string): string[] {
  const file = handoffAbsPath(root, resolveUser(root).slug);
  if (!fs.existsSync(file)) return [];
  fs.rmSync(file);
  const dir = path.join(root, HANDOFF_DIR);
  if (fs.readdirSync(dir).length === 0) fs.rmdirSync(dir);
  return [`deleted ${path.relative(root, file)} (teammates' files were left alone)`];
}
