/**
 * The launch-time OWNER replacement (scripts/replace-owner.ts): what it replaces,
 * which files it touches, and that no placeholder is left behind afterwards.
 */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { isLogin, replaceOwner, targetFiles } from '../../scripts/replace-owner.ts';

const ROOT = path.resolve(import.meta.dirname, '../..');

describe('replace-owner', () => {
  it('accepts GitHub logins only', () => {
    expect(isLogin('IrvinSivya')).toBe(true);
    expect(isLogin('a-b-c')).toBe(true);
    for (const bad of ['', '-a', 'a-', 'a--b', 'a/b', 'a b', 'x'.repeat(40), '$(id)'])
      expect(isLogin(bad), bad).toBe(false);
  });

  it('replaces links and lowercases GitHub Pages hosts', () => {
    const text =
      'https://github.com/OWNER/teamhandoff and https://OWNER.github.io/teamhandoff/ and npx skills add OWNER/teamhandoff';
    expect(replaceOwner(text, 'Jo-Dev')).toBe(
      'https://github.com/Jo-Dev/teamhandoff and https://jo-dev.github.io/teamhandoff/ and npx skills add Jo-Dev/teamhandoff',
    );
    expect(replaceOwner('OWNERS and NOWNER', 'x')).toBe('OWNERS and NOWNER');
  });

  it('skips planning notes and leaves no placeholder in the files it changes', () => {
    const tracked = execFileSync('git', ['ls-files', '-z'], { cwd: ROOT, encoding: 'utf8' })
      .split('\0')
      .filter(Boolean);
    const targets = targetFiles(tracked);
    expect(targets).not.toContain('SPEC.md');
    expect(targets.some((file) => file.startsWith('docs/research/'))).toBe(false);
    expect(targets).toEqual(expect.arrayContaining(['src/core/format.ts', 'package.json']));
    // Every tracked file that holds the placeholder is either replaced or kept on purpose.
    const kept = ['SPEC.md', 'PLAN.md', 'docs/research/', 'docs/launch/', 'scripts/', 'test/unit/'];
    const missed = tracked.filter(
      (file) =>
        !targets.includes(file) &&
        !kept.some((k) => file.startsWith(k)) &&
        /\bOWNER\b/.test(fs.readFileSync(path.join(ROOT, file), 'utf8')),
    );
    expect(missed).toEqual([]);
    // Comments in replaced files don't use the word as prose ("OWNER is a placeholder").
    for (const file of targets) {
      const text = fs.readFileSync(path.join(ROOT, file), 'utf8');
      expect(text, file).not.toMatch(/\bOWNER (is|placeholder)\b/);
    }
  });
});
