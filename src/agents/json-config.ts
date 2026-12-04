/**
 * Shared helpers for agents whose hook config is JSON shaped like
 * `{ "hooks": { "<Event>": [ { "matcher": "...", "hooks": [ { "type": "command", ... } ] } ] } }`
 * (Claude Code, Gemini CLI, Codex) or `{ "hooks": { "<event>": [ { "command": ... } ] } }`
 * (Cursor, Copilot).
 *
 * Our entries are recognized by the shape of their command (see isOurCommand), so
 * install is idempotent (remove ours, add ours) and uninstall removes only ours.
 */
import fs from 'node:fs';
import path from 'node:path';
import { UserError } from '../core/errors.js';
import { findSecrets } from '../core/secrets.js';
import type { InstallRecord } from '../core/state.js';
import { toPosixPath } from '../install/runtime.js';

export type JsonObject = Record<string, unknown>;

/**
 * True for a command launcherCommand built, wherever the launcher lives
 * (TEAMHANDOFF_HOME may point anywhere): `node "<...>/hook.mjs" <event> --agent <name>`.
 */
export function isOurCommand(command: string): boolean {
  return /^node "[^"]*\/hook\.mjs" (?:session-start|pre-tool|stop) --agent [a-z]+$/.test(command);
}

/** Shell-form command that runs the launcher. Works in sh, bash and PowerShell. */
export function launcherCommand(launcher: string, event: string, agent: string): string {
  const posix = toPosixPath(launcher);
  // Inside double quotes, sh and bash act on " $ ` \ and !, PowerShell on " $ and `,
  // and cmd on %. Everything else (spaces, accents, other letters) is taken literally.
  if (/["$`\\!%]/.test(posix) || hasControlCharacter(posix)) {
    throw new UserError(
      `The hook launcher path has characters that are unsafe in a shell command: ${posix}. ` +
        'Set TEAMHANDOFF_HOME to a simple path and run init again.',
    );
  }
  return `node "${posix}" ${event} --agent ${agent}`;
}

/** Read a JSON config file. Missing file -> null. Invalid JSON -> UserError (we never overwrite it). */
export function readJsonFile(file: string): JsonObject | null {
  if (!fs.existsSync(file)) return null;
  const text = fs.readFileSync(file, 'utf8');
  if (text.trim() === '') return {};
  try {
    const parsed: unknown = JSON.parse(text);
    if (typeof parsed === 'object' && parsed !== null && !Array.isArray(parsed)) {
      return parsed as JsonObject;
    }
  } catch {
    // fall through
  }
  throw new UserError(
    `${file} isn't valid JSON (comments aren't supported), so teamhandoff won't edit it. ` +
      'Fix the file and run init again, or leave this agent out with --agents.',
  );
}

/**
 * Write JSON atomically (temp file, then rename), so a crash can't leave the user's
 * settings half written. A symlinked config (dotfile managers) is written through
 * the link, and an existing file keeps its permissions.
 */
export function writeJsonFile(file: string, data: JsonObject): void {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const target = fs.existsSync(file) ? fs.realpathSync(file) : file;
  const mode = fs.existsSync(target) ? fs.statSync(target).mode & 0o777 : 0o644;
  const temp = `${target}.teamhandoff-${String(process.pid)}.tmp`;
  try {
    fs.writeFileSync(temp, `${JSON.stringify(data, null, 2)}\n`, { mode });
    fs.renameSync(temp, target);
  } finally {
    fs.rmSync(temp, { force: true });
  }
}

/**
 * True if a config file's text may hold credentials, in which case we don't keep a
 * copy of it. Wider than findSecrets on purpose: JSON keys such as "SVC_API_KEY",
 * "apiKey" or "Authorization" are enough. A false alarm only costs formatting on
 * uninstall (the JSON is rewritten instead of restored byte for byte).
 */
export function mayHoldSecrets(text: string): boolean {
  return (
    findSecrets(text).length > 0 ||
    /"[^"\n]*(?:key|token|secret|passw|auth|credential|cookie|bearer)[^"\n]*"\s*:/i.test(text) ||
    /\bbearer\s/i.test(text)
  );
}

/** True if a hook handler (any agent's shape) runs one of our commands. */
export function isOurHandler(handler: unknown): boolean {
  if (typeof handler !== 'object' || handler === null) return false;
  return Object.values(handler).some((value) => typeof value === 'string' && isOurCommand(value));
}

/**
 * Remove our handlers from a `{ hooks: { Event: Group[] } }` config, where each
 * group is either a handler itself or `{ matcher, hooks: Handler[] }`. Empty
 * groups, events and the `hooks` key itself are removed.
 */
export function removeOurHooks(config: JsonObject): JsonObject {
  const hooks = config.hooks;
  if (typeof hooks !== 'object' || hooks === null || Array.isArray(hooks)) return config;
  const cleaned: JsonObject = {};
  for (const [event, groups] of Object.entries(hooks as JsonObject)) {
    if (!Array.isArray(groups)) {
      cleaned[event] = groups;
      continue;
    }
    const kept = groups.flatMap((group: unknown) => {
      if (isRecordWithHooks(group)) {
        const handlers = group.hooks.filter((handler) => !isOurHandler(handler));
        return handlers.length ? [{ ...group, hooks: handlers }] : [];
      }
      return isOurHandler(group) ? [] : [group];
    });
    if (kept.length) cleaned[event] = kept;
  }
  const result: JsonObject = { ...config };
  if (Object.keys(cleaned).length) result.hooks = cleaned;
  else delete result.hooks;
  return result;
}

/** Append groups to `config.hooks[event]`, creating containers as needed. */
export function addHooks(config: JsonObject, additions: Record<string, unknown[]>): JsonObject {
  const existing = config.hooks;
  const hooks: JsonObject =
    typeof existing === 'object' && existing !== null && !Array.isArray(existing)
      ? { ...(existing as JsonObject) }
      : {};
  for (const [event, groups] of Object.entries(additions)) {
    const current = Array.isArray(hooks[event]) ? (hooks[event] as unknown[]) : [];
    hooks[event] = [...current, ...groups];
  }
  return { ...config, hooks };
}

export interface JsonHookOptions {
  /**
   * Only add groups whose commands aren't there yet; never remove or move ours.
   * Codex ties hook trust to each group's position, so reordering means review again.
   */
  appendOnly?: boolean;
  /** Keys a new file starts with (e.g. `"version": 1`); a file left with only these counts as empty. */
  defaults?: JsonObject;
}

/**
 * Install hook groups into a JSON config file idempotently. Records whether we
 * created the file, or else its original text, so uninstall can undo exactly this.
 */
export function installJsonHooks(
  file: string,
  additions: Record<string, unknown[]>,
  record: Pick<InstallRecord, 'createdFiles' | 'jsonOriginals'>,
  options: JsonHookOptions = {},
): void {
  const existing = readJsonFile(file);
  const known =
    record.createdFiles.includes(file) || record.jsonOriginals.some((o) => o.file === file);
  if (!known) {
    if (existing === null) record.createdFiles.push(file);
    else {
      // Keep the original text to restore its formatting on uninstall, unless it may
      // hold secrets (agent settings can carry API keys under "env"): state.json
      // shouldn't become a second copy of them. Without it uninstall rewrites the JSON.
      // A file that already has our hooks (an earlier install) isn't "the original".
      const text = fs.readFileSync(file, 'utf8');
      const safe = !('env' in existing) && !mayHoldSecrets(text) && !hasOurHooks(existing);
      record.jsonOriginals.push({ file, text: safe ? text : '' });
    }
  }
  const base = existing ?? { ...options.defaults };
  const next = options.appendOnly
    ? addHooks(base, missingGroups(base, additions))
    : addHooks(removeOurHooks(base), additions);
  if (JSON.stringify(next) !== JSON.stringify(existing)) writeJsonFile(file, next);
}

/** The groups in `additions` whose commands aren't already in `config` for that event. */
function missingGroups(
  config: JsonObject,
  additions: Record<string, unknown[]>,
): Record<string, unknown[]> {
  const hooks = typeof config.hooks === 'object' && config.hooks !== null ? config.hooks : {};
  const result: Record<string, unknown[]> = {};
  for (const [event, groups] of Object.entries(additions)) {
    const present = new Set(commandsIn((hooks as JsonObject)[event]));
    const missing = groups.filter((group) => commandsIn([group]).some((c) => !present.has(c)));
    if (missing.length) result[event] = missing;
  }
  return result;
}

/** True if any event in the config has one of our handlers. */
function hasOurHooks(config: JsonObject): boolean {
  const hooks = config.hooks;
  if (typeof hooks !== 'object' || hooks === null) return false;
  return Object.values(hooks).some((groups) => commandsIn(groups).length > 0);
}

/** Every string value of every handler in a list of groups (nested or flat). */
function commandsIn(groups: unknown): string[] {
  if (!Array.isArray(groups)) return [];
  return groups.flatMap((group: unknown) => {
    const handlers = isRecordWithHooks(group) ? group.hooks : [group];
    return handlers.flatMap((handler) =>
      typeof handler === 'object' && handler !== null
        ? Object.values(handler).filter(
            (v): v is string => typeof v === 'string' && isOurCommand(v),
          )
        : [],
    );
  });
}

/**
 * Remove our hooks from a JSON config file. If what's left equals the file as it
 * was before init, write back the original text (keeping its formatting); if we
 * created the file and nothing else is in it, delete it.
 */
export function uninstallJsonHooks(
  file: string,
  record: Pick<InstallRecord, 'createdFiles' | 'jsonOriginals'>,
  options: Pick<JsonHookOptions, 'defaults'> = {},
): void {
  let existing: JsonObject | null;
  try {
    existing = readJsonFile(file);
  } catch {
    return; // unreadable: leave it alone
  }
  if (existing === null) return;
  const next = removeOurHooks(existing);
  const original = record.jsonOriginals.find((o) => o.file === file)?.text;
  const empty = isEmptyConfig(next, options.defaults);
  if (record.createdFiles.includes(file) && empty) {
    fs.rmSync(file);
  } else if (original !== undefined && original !== '' && sameJson(original, next)) {
    fs.writeFileSync(file, original);
  } else if (original === '' && Object.keys(next).length === 0) {
    fs.writeFileSync(file, ''); // it was empty before init
  } else if (JSON.stringify(next) !== JSON.stringify(existing)) {
    writeJsonFile(file, next);
  }
}

/** True when `config` holds nothing but the default keys a new file starts with. */
function isEmptyConfig(config: JsonObject, defaults: JsonObject = {}): boolean {
  return Object.entries(config).every(
    ([key, value]) => key in defaults && JSON.stringify(defaults[key]) === JSON.stringify(value),
  );
}

/**
 * True when the original text and `value` hold the same config. Both go through
 * removeOurHooks, which also drops empty `hooks` containers, so `"hooks": {}` in
 * the original still matches.
 */
function sameJson(text: string, value: JsonObject): boolean {
  if (text.trim() === '') return Object.keys(value).length === 0;
  try {
    const parsed: unknown = JSON.parse(text);
    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) return false;
    return (
      JSON.stringify(removeOurHooks(parsed as JsonObject)) === JSON.stringify(removeOurHooks(value))
    );
  } catch {
    return false;
  }
}

function isRecordWithHooks(value: unknown): value is JsonObject & { hooks: unknown[] } {
  return typeof value === 'object' && value !== null && Array.isArray((value as JsonObject).hooks);
}

function hasControlCharacter(text: string): boolean {
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i);
    if (code < 0x20 || code === 0x7f) return true;
  }
  return false;
}
