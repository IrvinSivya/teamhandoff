/**
 * Package contents and release config (PLAN M9): `npm pack` ships only the CLI,
 * the skill, hooks, templates, the Gemini manifest, README and LICENSE; and every
 * version that release-please bumps starts equal to package.json's.
 */
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const ROOT = path.resolve(import.meta.dirname, '../..');
const readJson = (rel: string) =>
  JSON.parse(fs.readFileSync(path.join(ROOT, rel), 'utf8')) as Record<string, unknown>;

interface PackResult {
  files: { path: string }[];
}

function packFiles(): string[] {
  const windows = process.platform === 'win32';
  // npm is npm.cmd on Windows, which Node runs only through a shell; the arguments are fixed.
  const result = spawnSync(
    windows ? 'npm.cmd' : 'npm',
    ['pack', '--dry-run', '--json', '--ignore-scripts'],
    { cwd: ROOT, encoding: 'utf8', shell: windows },
  );
  expect(result.status, result.stderr).toBe(0);
  const [pack] = JSON.parse(result.stdout) as PackResult[];
  return (pack?.files ?? []).map((file) => file.path);
}

describe('npm package', () => {
  it('contains only what users need', () => {
    const files = packFiles();
    const allowed =
      /^(dist|skills|hooks|templates)\/|^(gemini-extension\.json|README\.md|LICENSE|package\.json)$/;
    expect(files.filter((file) => !allowed.test(file))).toEqual([]);
    expect(files).toEqual(
      expect.arrayContaining([
        'dist/bin.js',
        'skills/teamhandoff/SKILL.md',
        'hooks/hooks.json',
        'templates/strict/verify.mjs',
        'gemini-extension.json',
        'README.md',
        'LICENSE',
      ]),
    );
    expect(files.some((file) => /\.test\.|^dist\/test\//.test(file))).toBe(false);
  }, 60_000);
});

describe('release-please config', () => {
  it('bumps every manifest version, all starting from package.json', () => {
    const version = readJson('package.json').version;
    expect(readJson('.release-please-manifest.json')['.']).toBe(version);
    const config = readJson('release-please-config.json') as {
      packages: Record<string, { 'extra-files': { path: string; jsonpath: string }[] }>;
    };
    const extra = config.packages['.']?.['extra-files'] ?? [];
    expect(extra.map((file) => file.path).sort()).toEqual([
      'gemini-extension.json',
      'plugins/claude/.claude-plugin/plugin.json',
      'src/version.ts',
    ]);
    for (const file of extra.filter((f) => f.path.endsWith('.json'))) {
      expect(file.jsonpath).toBe('$.version');
      expect(readJson(file.path).version, file.path).toBe(version);
    }
    // The generic updater rewrites the version on the line marked x-release-please-version.
    const source = fs.readFileSync(path.join(ROOT, 'src/version.ts'), 'utf8');
    expect(source).toContain(`VERSION = '${String(version)}'; // x-release-please-version`);
  });

  it('never really publishes from a private repo or a dry run, and only stages', () => {
    const workflow = fs.readFileSync(path.join(ROOT, '.github/workflows/release.yml'), 'utf8');
    expect(workflow).toContain('id-token: write');
    // Release automation runs on pushes to main only (spec change 28).
    expect(workflow).toMatch(/^on:\n {2}push:\n {4}branches: \[main\]\n/m);
    // Trusted publishing only allows staging; a version goes live after approval with 2FA.
    expect(workflow).not.toMatch(/run: npm publish(?! --dry-run)/);
    expect(workflow).toContain('npm install -g npm@^11.15.0');
    const lines = workflow.split('\n');
    const dryPublish = lines.findIndex((line) => line.includes('run: npm publish --dry-run'));
    expect(lines[dryPublish - 1]).toContain(
      'if: ${{ inputs.dry_run || github.event.repository.private }}',
    );
    expect(workflow).toContain(
      'if: ${{ !inputs.dry_run && !github.event.repository.private }}\n    runs-on',
    ); // release-please job
    const realPublish = workflow
      .split('\n')
      .findIndex((line) => line.includes('npm stage publish --provenance'));
    expect(workflow.split('\n')[realPublish - 1]).toContain(
      'if: ${{ !inputs.dry_run && !github.event.repository.private }}',
    );
  });
});
