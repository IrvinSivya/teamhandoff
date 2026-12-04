import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { diffHandoffs, isEmptyChange } from '../../src/core/changes.js';
import {
  appendDecision,
  cleanField,
  formatDecision,
  localDate,
  templateHandoff,
} from '../../src/core/edit.js';
import { parseHandoff } from '../../src/core/format.js';
import { lintHandoff } from '../../src/core/lint.js';
import { defaultState, pruneSessions, readState, writeState } from '../../src/core/state.js';
import { slugify, validateSlug } from '../../src/core/user.js';

describe('user slugs', () => {
  it.each([
    ['Irvin Sivya', 'irvin-sivya'],
    ['José Álvarez', 'jose-alvarez'],
    ['  --Weird__Name!!  ', 'weird-name'],
    ['ALLCAPS', 'allcaps'],
    ['名前', ''],
    ['a'.repeat(60), 'a'.repeat(40)],
  ])('slugify(%j) = %j', (input, slug) => {
    expect(slugify(input)).toBe(slug);
  });

  it('validates slugs', () => {
    expect(validateSlug('alex')).toBeNull();
    expect(validateSlug('a-b-1')).toBeNull();
    expect(validateSlug('')).not.toBeNull();
    expect(validateSlug('-a')).not.toBeNull();
    expect(validateSlug('A')).not.toBeNull();
    expect(validateSlug('../x')).not.toBeNull();
    expect(validateSlug('con')).not.toBeNull();
    expect(validateSlug('readme')).not.toBeNull();
  });
});

describe('edit', () => {
  const identity = { name: 'Alex', email: 'alex@example.com', includeLink: true };

  it('template passes lint', () => {
    const text = templateHandoff(identity, '2026-12-03', 'abc1234');
    expect(lintHandoff(text, { today: '2026-12-03' })).toEqual([]);
    expect(text).toContain(
      'author: Alex <alex@example.com> | https://github.com/OWNER/teamhandoff',
    );
  });

  it('template without link or sha', () => {
    const text = templateHandoff({ ...identity, includeLink: false }, '2026-12-03', null);
    expect(text).not.toContain('https://');
    expect(text).toContain('- 2026-12-03 | set up teamhandoff');
  });

  it('appends decisions and stays valid', () => {
    const start = templateHandoff(identity, '2026-12-03', 'abc1234');
    const text = appendDecision(start, {
      date: '2026-12-03',
      decision: 'Drizzle | not Prisma',
      reason: 'edge\nruntime',
      sha: 'abc1234',
    });
    expect(text).toContain('- 2026-12-03 | Drizzle / not Prisma | edge runtime | abc1234');
    expect(lintHandoff(text, { today: '2026-12-03' })).toEqual([]);
  });

  it('rejects empty decisions', () => {
    expect(() =>
      formatDecision({ date: '2026-12-03', decision: ' ', reason: 'x', sha: null }),
    ).toThrow();
    expect(cleanField('  a   b ')).toBe('a b');
  });

  it('formats local dates', () => {
    expect(localDate(new Date(2026, 0, 5))).toBe('2026-01-05');
  });
});

describe('changes', () => {
  const v1 = parseHandoff(
    'old msg\n\n## Now\n- a\n\n## Next for you\n- [ ] x\n\n## Decisions in force\n- 2026-01-01 | A | r | abcdef1\n\n## History\n- 2026-01-01 | one\n',
  );
  const v2 = parseHandoff(
    'new msg\n\n## Now\n- a\n- b\n\n## Next for you\n- [x] x\n- [ ] y\n\n## Decisions in force\n- 2026-01-02 | B | r | abcdef2\n\n## History\n- 2026-01-02 | REVERSED: A -> B\n- 2026-01-02 | two\n- 2026-01-01 | one\n',
  );

  it('summarizes section-level changes', () => {
    expect(diffHandoffs(v1, v2)).toEqual({
      isNew: false,
      messageChanged: true,
      message: ['new msg'],
      nowAdded: ['- b'],
      nextAdded: ['- [ ] y'],
      decisionsAdded: ['- 2026-01-02 | B | r | abcdef2'],
      decisionsRemoved: ['- 2026-01-01 | A | r | abcdef1'],
      reversals: ['- 2026-01-02 | REVERSED: A -> B'],
      historyAdded: ['- 2026-01-02 | two'],
    });
  });

  it('treats a new file as all added', () => {
    const changes = diffHandoffs(null, v1);
    expect(changes.isNew).toBe(true);
    expect(changes.nowAdded).toEqual(['- a']);
  });

  it('detects no-op changes', () => {
    expect(isEmptyChange(diffHandoffs(v1, v1))).toBe(true);
    expect(isEmptyChange(diffHandoffs(v1, v2))).toBe(false);
  });
});

describe('state', () => {
  let dir = '';
  afterEach(() => {
    if (dir) fs.rmSync(dir, { recursive: true, force: true });
  });

  it('round-trips and falls back to defaults', () => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'th-state-'));
    expect(readState(dir)).toEqual(defaultState());
    const now = new Date('2026-12-03T12:00:00Z');
    const state = {
      ...defaultState(),
      agentSeen: 'abc1234',
      pending: ['alex'],
      sessions: { s1: { startHead: 'def5678', startedAt: now.toISOString(), nudged: true } },
    };
    writeState(dir, state, now);
    expect(readState(dir)).toEqual(state);
    fs.writeFileSync(path.join(dir, 'state.json'), '{not json');
    expect(readState(dir)).toEqual(defaultState());
    fs.writeFileSync(
      path.join(dir, 'state.json'),
      JSON.stringify({ pending: [1, 'x'], sessions: { a: 5 } }),
    );
    expect(readState(dir)).toMatchObject({ pending: ['x'], sessions: {} });
  });

  it('prunes old sessions', () => {
    const now = new Date('2026-12-03T00:00:00Z');
    const sessions = {
      old: { startHead: null, startedAt: '2026-11-01T00:00:00Z', nudged: false },
      fresh: { startHead: null, startedAt: '2026-12-02T00:00:00Z', nudged: false },
    };
    expect(Object.keys(pruneSessions(sessions, now))).toEqual(['fresh']);
  });
});
