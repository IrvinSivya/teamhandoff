/**
 * Common secret patterns (SPEC section 10, "Secrets").
 *
 * Used by `lint` to warn before a secret lands in a committed handoff file, and to
 * redact text before it is sent to a headless agent. This is a safety net, not a
 * scanner: it favors few false positives over completeness.
 */

interface SecretPattern {
  name: string;
  pattern: RegExp;
}

const SECRET_PATTERNS: readonly SecretPattern[] = [
  { name: 'private key', pattern: /-----BEGIN [A-Z ]*PRIVATE KEY-----/ },
  { name: 'AWS access key', pattern: /\b(?:AKIA|ASIA)[0-9A-Z]{16}\b/ },
  {
    name: 'GitHub token',
    pattern: /\b(?:gh[pousr]_[A-Za-z0-9]{36,}|github_pat_[A-Za-z0-9_]{40,})\b/,
  },
  { name: 'Anthropic key', pattern: /\bsk-ant-[A-Za-z0-9_-]{20,}/ },
  { name: 'OpenAI key', pattern: /\bsk-(?:proj-)?[A-Za-z0-9_-]{32,}/ },
  { name: 'Stripe key', pattern: /\b[rs]k_live_[A-Za-z0-9]{20,}/ },
  { name: 'Slack token', pattern: /\bxox[abposr]-[A-Za-z0-9-]{10,}/ },
  { name: 'Google API key', pattern: /\bAIza[0-9A-Za-z_-]{35}\b/ },
  {
    name: 'JSON web token',
    pattern: /\beyJ[A-Za-z0-9_-]{10,}\.eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/,
  },
  {
    name: 'credential assignment',
    pattern:
      /\b(?:api[_-]?key|secret|token|passwd|password)\b\s*[:=]\s*["']?[A-Za-z0-9/+_.-]{16,}/i,
  },
];

export interface SecretFinding {
  /** 1-based line number. */
  line: number;
  kind: string;
}

/** Find lines that look like they contain a secret. Never returns the secret itself. */
export function findSecrets(text: string): SecretFinding[] {
  const findings: SecretFinding[] = [];
  text.split(/\r?\n/).forEach((line, index) => {
    for (const { name, pattern } of SECRET_PATTERNS) {
      if (pattern.test(line)) {
        findings.push({ line: index + 1, kind: name });
        break;
      }
    }
  });
  return findings;
}

/** Replace anything that looks like a secret with [REDACTED]. */
export function redactSecrets(text: string): string {
  let result = text;
  for (const { pattern } of SECRET_PATTERNS) {
    result = result.replace(
      new RegExp(pattern.source, `${pattern.flags.replace('g', '')}g`),
      '[REDACTED]',
    );
  }
  return result;
}
