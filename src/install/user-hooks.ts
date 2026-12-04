/**
 * Hooks in user-level config files (`~/.codex/hooks.json`, `~/.gemini/settings.json`,
 * `~/.cursor/hooks.json`, `~/.copilot/hooks/teamhandoff.json`).
 *
 * One such file serves every repo on the machine, so a per-repo install record
 * can't own it. A small registry next to the launcher (`~/.teamhandoff/user-hooks.json`)
 * remembers, per file, whether teamhandoff created it and its text before our first
 * install, and, per agent, which repos (git common dirs) use the hooks. Uninstall
 * removes the hooks only when no other repo with teamhandoff still uses them, and
 * then restores the file as it was. Outside teamhandoff repos the hooks are inert
 * (the launcher no-ops), so leaving them for other repos costs nothing.
 */
import fs from 'node:fs';
import path from 'node:path';
import {
  installJsonHooks,
  uninstallJsonHooks,
  type JsonHookOptions,
  type JsonObject,
} from '../agents/json-config.js';
import type { AgentName } from '../agents/types.js';
import { withLock } from '../core/state.js';

const REGISTRY_FILE = 'user-hooks.json';

interface FileEntry {
  /** teamhandoff created the file. */
  created: boolean;
  /** Text before our first install ('' when unknown or unsafe to keep). */
  original: string;
  /** Folders teamhandoff created for the file, deepest first (removed when empty). */
  createdDirs?: string[];
}

interface Registry {
  version: 1;
  files: Record<string, FileEntry>;
  /** Agent name -> git common dirs of repos using that agent's user-level hooks. */
  repos: Partial<Record<AgentName, string[]>>;
}

export interface UserHookTarget {
  /** Folder holding the launcher and the registry (`~/.teamhandoff`). */
  home: string;
  agent: AgentName;
  commonDir: string;
  file: string;
}

/**
 * Every read-modify-write of the registry and the config file happens under one
 * lock, so two `init` or `uninstall` runs at once can't drop each other's repo.
 */
function locked<T>(home: string, fn: () => T): T {
  return withLock(home, fn, 'user-hooks.lock');
}

export function installUserHooks(
  target: UserHookTarget,
  additions: Record<string, unknown[]>,
  options: JsonHookOptions = {},
): void {
  locked(target.home, () => {
    const registry = readRegistry(target.home);
    const entry = registry.files[target.file];
    const record = {
      createdFiles: entry?.created ? [target.file] : [],
      jsonOriginals: entry && !entry.created ? [{ file: target.file, text: entry.original }] : [],
    };
    const newDirs = missingDirs(path.dirname(target.file));
    installJsonHooks(target.file, additions, record, options);
    if (!entry) {
      registry.files[target.file] = {
        created: record.createdFiles.includes(target.file),
        original: record.jsonOriginals[0]?.text ?? '',
        createdDirs: newDirs,
      };
    }
    const repos = new Set(registry.repos[target.agent] ?? []);
    repos.add(target.commonDir);
    registry.repos[target.agent] = [...repos].sort();
    writeRegistry(target.home, registry);
  });
}

/**
 * Forget this repo; remove the hooks if no other teamhandoff repo uses them.
 * Returns true if the hooks were removed.
 */
export function uninstallUserHooks(
  target: UserHookTarget,
  options: Pick<JsonHookOptions, 'defaults'> = {},
): boolean {
  return locked(target.home, () => {
    const registry = readRegistry(target.home);
    // Repos whose teamhandoff runtime is gone (uninstalled or deleted) no longer count.
    const others = (registry.repos[target.agent] ?? []).filter(
      (dir) => dir !== target.commonDir && fs.existsSync(path.join(dir, 'teamhandoff', 'runtime')),
    );
    registry.repos[target.agent] = others;
    if (others.length > 0) {
      writeRegistry(target.home, registry);
      return false;
    }
    registry.repos = withoutKey(registry.repos, target.agent);
    const entry = registry.files[target.file];
    uninstallJsonHooks(
      target.file,
      {
        createdFiles: entry?.created ? [target.file] : [],
        jsonOriginals: entry && !entry.created ? [{ file: target.file, text: entry.original }] : [],
      },
      options,
    );
    // Folders we made for the file go too, if nothing else ended up in them
    // (an empty ~/.codex would make the next init think Codex is installed).
    for (const dir of entry?.createdDirs ?? []) {
      try {
        fs.rmdirSync(dir);
      } catch {
        break; // not empty (or already gone): leave it and its parents
      }
    }
    registry.files = withoutKey(registry.files, target.file); // each file belongs to one agent
    writeRegistry(target.home, registry);
    return true;
  });
}

/** `dir` and its parents that don't exist yet, deepest first. */
function missingDirs(dir: string): string[] {
  const missing: string[] = [];
  let current = dir;
  while (!fs.existsSync(current)) {
    missing.push(current);
    const parent = path.dirname(current);
    if (parent === current) break;
    current = parent;
  }
  return missing;
}

function readRegistry(home: string): Registry {
  try {
    const text = fs.readFileSync(path.join(home, REGISTRY_FILE), 'utf8');
    const parsed: unknown = JSON.parse(text);
    if (typeof parsed !== 'object' || parsed === null) throw new Error('not an object');
    const { files, repos } = parsed as JsonObject;
    return {
      version: 1,
      files: (typeof files === 'object' && files !== null ? files : {}) as Registry['files'],
      repos: typeof repos === 'object' && repos !== null ? repos : {},
    };
  } catch {
    return { version: 1, files: {}, repos: {} };
  }
}

function writeRegistry(home: string, registry: Registry): void {
  fs.mkdirSync(home, { recursive: true });
  const file = path.join(home, REGISTRY_FILE);
  const temp = `${file}.${String(process.pid)}.tmp`;
  // Private: it may hold the text of the user's config files.
  fs.writeFileSync(temp, `${JSON.stringify(registry, null, 2)}\n`, { mode: 0o600 });
  fs.renameSync(temp, file);
}

function withoutKey<T extends object>(value: T, key: string): T {
  return Object.fromEntries(Object.entries(value).filter(([k]) => k !== key)) as T;
}
