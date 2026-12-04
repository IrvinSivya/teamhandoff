import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  createHandoff,
  formatFooter,
  getItems,
  getMessage,
  parseFooter,
  parseHandoff,
  serializeHandoff,
  withFooter,
  withItems,
  withMessage,
} from '../../src/core/format.js';

const SPEC_EXAMPLE = readFileSync(new URL('../fixtures/spec-example.md', import.meta.url), 'utf8');

const roundTripCases: Record<string, string> = {
  'spec example': SPEC_EXAMPLE,
  'empty file': '',
  'only a message': 'hi there\n',
  'no trailing newline': 'msg\n\n## Now\n- a\n\n<!-- teamhandoff v1 | author: a -->',
  'CRLF line endings': 'msg\r\n\r\n## Now\r\n- a\r\n\r\n<!-- teamhandoff v1 | author: a -->\r\n',
  'trailing blank lines': 'msg\n\n## History\n\n<!-- teamhandoff v1 | author: a -->\n\n\n',
  'heading inside code fence': 'msg\n```\n## Now\n```\n## Now\n- real\n',
  'unknown heading': 'msg\n## Now\n- a\n## Random\n- b\n',
  'unicode and emoji': 'héllo 🚀 naïve\n\n## Now\n- 日本語\n',
  'sections out of order': 'm\n## History\n- x\n## Now\n- y\n',
  'duplicate sections': 'm\n## Now\n- 1\n## Now\n- 2\n',
  'case-insensitive heading': 'm\n## next FOR you\n- [ ] a\n',
  'footer not last': '<!-- teamhandoff v1 | author: a -->\nmore\n',
  'whitespace-only lines': 'm\n  \n## Now\n\t\n- a\n',
  'heading with trailing spaces': 'm\n## Now   \n- a\n',
  'h3 lookalike': 'm\n### Now\n- a\n',
  'tilde fence': 'm\n~~~\n## History\n~~~\n',
  'comment in body': 'm <!-- hidden -->\n## Now\n- a\n',
  'empty message': '## Now\n- a\n<!-- teamhandoff v1 | author: x <x@y.z> -->\n',
  'mixed endings': 'a\r\nb\nc\r\n',
  'only footer': '<!-- teamhandoff v1 | author: a -->\n',
};

describe('parseHandoff / serializeHandoff', () => {
  for (const [name, text] of Object.entries(roundTripCases)) {
    it(`round-trips byte-identical: ${name}`, () => {
      expect(serializeHandoff(parseHandoff(text))).toBe(text);
    });
  }

  it('reads the SPEC example', () => {
    const doc = parseHandoff(SPEC_EXAMPLE);
    expect(getMessage(doc)).toHaveLength(4);
    expect(getItems(doc, 'now')).toHaveLength(3);
    expect(getItems(doc, 'next')[0]).toBe('- [ ] Wire SettingsForm to PATCH /api/settings');
    expect(getItems(doc, 'decisions')).toHaveLength(2);
    expect(getItems(doc, 'history')).toHaveLength(5);
    expect(doc.footer).toEqual({
      version: 1,
      authorName: 'irvin',
      authorEmail: 'irvin@example.com',
      github: null,
      link: 'https://github.com/OWNER/teamhandoff',
    });
  });

  it('ignores headings inside code fences', () => {
    const doc = parseHandoff('m\n```\n## Now\n```\n## Now\n- real\n');
    expect(doc.sections).toHaveLength(1);
    expect(getItems(doc, 'now')).toEqual(['- real']);
  });

  it('treats a non-footer last line as content', () => {
    const doc = parseHandoff('m\n## Now\n- a\n');
    expect(doc.footer).toBeNull();
    expect(getItems(doc, 'now')).toEqual(['- a']);
  });
});

describe('editing helpers', () => {
  it('replaces one section and leaves the rest byte-identical', () => {
    const doc = parseHandoff(SPEC_EXAMPLE);
    const edited = serializeHandoff(withItems(doc, 'now', ['- Only this']));
    expect(edited).toContain('## Now\n- Only this\n\n## Next for you');
    expect(edited.split('## Next for you')[1]).toBe(SPEC_EXAMPLE.split('## Next for you')[1]);
  });

  it('inserts a missing section in canonical order', () => {
    const doc = parseHandoff('m\n\n## Now\n- a\n\n## History\n- 2026-01-01 | x\n');
    const edited = withItems(doc, 'decisions', ['- 2026-01-01 | a | b | abcdef1']);
    expect(edited.sections.map((s) => s.key)).toEqual(['now', 'decisions', 'history']);
  });

  it('appends a missing section at the end', () => {
    const doc = withItems(parseHandoff('m\n'), 'history', ['- x']);
    expect(serializeHandoff(doc)).toBe('m\n## History\n- x\n\n');
  });

  it('replaces the message', () => {
    const doc = withMessage(parseHandoff(SPEC_EXAMPLE), ['', 'new msg', '']);
    expect(getMessage(doc)).toEqual(['new msg']);
    expect(serializeHandoff(doc).startsWith('new msg\n\n## Now')).toBe(true);
  });

  it('builds a canonical file that parses back to the same content', () => {
    const footer = {
      version: 1,
      authorName: 'alex',
      authorEmail: 'alex@example.com',
      github: 'alexgh',
      link: null,
    };
    const text = serializeHandoff(
      createHandoff({
        message: ['hey'],
        now: ['- a'],
        next: [],
        decisions: [],
        history: ['- 2026-12-01 abcdef1 | did a'],
        footer,
      }),
    );
    expect(text).toBe(
      'hey\n\n## Now\n- a\n\n## Next for you\n\n## Decisions in force\n\n## History\n- 2026-12-01 abcdef1 | did a\n\n' +
        '<!-- teamhandoff v1 | author: alex <alex@example.com> | github: alexgh -->\n',
    );
    expect(parseHandoff(text).footer).toEqual(footer);
  });

  it('withFooter replaces the tail', () => {
    const doc = withFooter(parseHandoff('m\n'), {
      version: 1,
      authorName: 'b',
      authorEmail: null,
      github: null,
      link: null,
    });
    expect(serializeHandoff(doc)).toBe('m\n<!-- teamhandoff v1 | author: b -->\n');
  });
});

describe('footer', () => {
  it('rejects lines that are not our footer', () => {
    expect(parseFooter('<!-- something else -->')).toBeNull();
    expect(parseFooter('<!-- teamhandoff v1 | nothing -->')).toBeNull();
    expect(parseFooter('text')).toBeNull();
  });

  it('strips characters that would break the comment', () => {
    const line = formatFooter({
      version: 1,
      authorName: 'evil --> | name',
      authorEmail: 'a<b>@c',
      github: null,
      link: null,
    });
    expect(line).not.toMatch(/-->.*-->/);
    expect(parseFooter(line)?.authorName).toBe('evil     name');
  });
});
