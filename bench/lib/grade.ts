/**
 * Grading and statistics (SPEC 13): split an agent's reply into numbered
 * answers, match each against its keyword key, and summarize runs.
 */
import type { Question, Stats } from './types.ts';

/**
 * Split a reply into answers by number markers at the start of a line:
 * `A1:`, `**A1.**`, `- A1)`, `1. A1:`, `**A1** -`, `Q1:` or a plain `1.`.
 * Returns 1-based number -> answer text.
 */
export function parseAnswers(reply: string): Map<number, string> {
  const answers = new Map<number, string>();
  const marker =
    /^[ \t>*_#-]*(?:\d{1,2}\.[ \t]+)?\**[AQ]?(\d{1,2})\**[ \t]*(?:[:.)]|-[ \t])\**[ \t]*/gim;
  const hits = [...reply.matchAll(marker)];
  hits.forEach((hit, i) => {
    const number = Number(hit[1]);
    const start = hit.index + hit[0].length;
    const end = hits[i + 1]?.index ?? reply.length;
    // The first answer for a number wins: models sometimes repeat a summary at the end.
    if (!answers.has(number)) answers.set(number, reply.slice(start, end).trim());
  });
  return answers;
}

/**
 * Lowercase, straight quotes, no markdown emphasis, hyphens as spaces and single
 * spaces, so keys match however the answer is formatted. Keys get the same.
 */
export function normalize(text: string): string {
  return text
    .toLowerCase()
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[`*_]/g, '')
    .replace(/-/g, ' ')
    .replace(/\s+/g, ' ');
}

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * True if the phrase appears starting at a word boundary: "end" doesn't match
 * inside "depends", but "no match" does match "no matches".
 */
export function hasPhrase(text: string, phrase: string): boolean {
  const key = normalize(phrase).trim();
  return new RegExp(`(?<![a-z0-9])${escapeRegExp(key)}`).test(normalize(text));
}

/** True if the answer contains a phrase from every group of the key. */
export function isCorrect(answer: string, keys: readonly string[][]): boolean {
  return keys.every((group) => group.some((phrase) => hasPhrase(answer, phrase)));
}

/** Ids of the questions answered right. Question i is answer A(i+1). */
export function gradeReply(reply: string, questions: readonly Question[]): string[] {
  const answers = parseAnswers(reply);
  return questions
    .filter((question, i) => isCorrect(answers.get(i + 1) ?? '', question.keys))
    .map((question) => question.id);
}

export function stats(scores: readonly number[]): Stats {
  if (scores.length === 0) return { scores: [], mean: 0, min: 0, max: 0, n: 0 };
  const mean = scores.reduce((sum, score) => sum + score, 0) / scores.length;
  return {
    scores: [...scores],
    mean: round(mean),
    min: Math.min(...scores),
    max: Math.max(...scores),
    n: scores.length,
  };
}

export function round(value: number, places = 1): number {
  const factor = 10 ** places;
  return Math.round(value * factor) / factor;
}
