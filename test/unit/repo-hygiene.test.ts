/**
 * Repository hygiene checks that keep the code safe for strangers to read:
 * no invisible or bidi characters hidden in source (they can disguise code).
 */
/* eslint-disable no-control-regex -- this file looks for control characters on purpose */
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const ROOT = path.resolve(import.meta.dirname, '../..');
const INVISIBLE =
  /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F\u00AD\u061C\u200B-\u200F\u202A-\u202E\u2060-\u2064\u2066-\u2069\uFEFF]/;

function* walk(dir: string): Generator<string> {
  if (!fs.existsSync(dir)) return;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    // Skip installed packages and build output (the docs site's dist/ and cache/).
    if (
      ['node_modules', 'dist', 'cache', 'coverage', '.git'].includes(entry.name) ||
      entry.name.startsWith('.work')
    )
      continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) yield* walk(full);
    else if (/\.(ts|mts|js|mjs|md|json|yml|yaml|txt|svg)$/.test(entry.name)) yield full;
  }
}

describe('repo hygiene', () => {
  it('has no invisible or bidi control characters in source and docs', () => {
    const offenders: string[] = [];
    // The whole repo: source, tests, docs, scripts, .github, templates, plugins, root files.
    for (const file of walk(ROOT)) {
      if (INVISIBLE.test(fs.readFileSync(file, 'utf8'))) offenders.push(path.relative(ROOT, file));
    }
    expect(offenders).toEqual([]);
  });
});
