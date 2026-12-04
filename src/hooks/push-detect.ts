/**
 * Find the `git push` commands in a shell command an agent is about to run, and the
 * directory each one runs in.
 *
 * A small, linear tokenizer, not a full shell parser. It knows quotes ('...' and
 * "..."), comments, and command separators (; & | && || newlines and parentheses),
 * so text that only mentions a push (`grep 'git push' .`, `git commit -m "wip;
 * git push later"`) is not a push. `git` counts only as the command of a segment,
 * after env assignments and wrappers such as `sudo` or `env`. `cd dir` earlier in
 * the chain and `git -C dir` are followed; a directory that can't be known ahead
 * of time (`cd $DIR`, `cd -`) means "the starting directory".
 */

export interface GitPush {
  /** Directory relative to where the command starts ('' = there), or absolute. */
  dir: string;
  /** True when the user asked teamhandoff to stand aside for this push. */
  skipped: boolean;
}

/** git options that take a separate value argument. */
const OPTIONS_WITH_VALUE = new Set([
  '-C',
  '-c',
  '--git-dir',
  '--work-tree',
  '--namespace',
  '--exec-path',
  '--config-env',
]);

/** Commands that change directory (sh, bash and PowerShell spellings). */
const CD_COMMANDS = new Set(['cd', 'pushd', 'chdir', 'set-location', 'sl']);

/** Words that run the command after them. */
const WRAPPERS = new Set([
  'sudo',
  'nohup',
  'command',
  'exec',
  'time',
  'env',
  '{',
  '!',
  'then',
  'do',
  'else',
]);

const SKIP_ASSIGNMENT = 'TEAMHANDOFF_SKIP=1';

/** True if the command runs `git push` anywhere in it. */
export function isGitPush(command: string): boolean {
  return findGitPushes(command).length > 0;
}

export function findGitPushes(command: string): GitPush[] {
  const pushes: GitPush[] = [];
  let dir = '';
  let skipAll = false;
  for (const words of segments(command)) {
    let i = 0;
    let skipped = skipAll;
    // Leading assignments and wrappers (`FOO=1 sudo -E env BAR=2 git push`).
    for (;;) {
      const word = words[i] ?? '';
      if (/^[A-Za-z_][A-Za-z0-9_]*=/.test(word)) {
        if (word === SKIP_ASSIGNMENT) skipped = true;
        i++;
      } else if (WRAPPERS.has(word)) {
        i++;
        while ((words[i] ?? '').startsWith('-')) i++; // wrapper flags such as sudo -E
      } else {
        break;
      }
    }
    const name = words[i] ?? '';
    if (name === 'export' && words.slice(i + 1).includes(SKIP_ASSIGNMENT)) skipAll = true;
    if (CD_COMMANDS.has(name.toLowerCase())) {
      dir = changeDir(
        dir,
        words.slice(i + 1).find((word) => !word.startsWith('-')),
      );
      continue;
    }
    if (!isGitExecutable(name)) continue;
    let target = dir;
    let j = i + 1;
    while ((words[j] ?? '').startsWith('-')) {
      const option = words[j] ?? '';
      if (option === '-C') target = changeDir(target, words[j + 1]);
      j += OPTIONS_WITH_VALUE.has(option) ? 2 : 1;
    }
    if (words[j] === 'push') pushes.push({ dir: target, skipped });
  }
  return pushes;
}

function isGitExecutable(word: string): boolean {
  const base = word.split(/[\\/]/).pop()?.toLowerCase() ?? '';
  return base === 'git' || base === 'git.exe';
}

/** Apply `cd target` to a relative directory; unknowable targets reset to the start. */
function changeDir(dir: string, target: string | undefined): string {
  // `~` expands only at the start of a word; inside a path it's a plain character
  // (Windows short names like C:\Users\RUNNER~1).
  if (!target || target === '-' || target.startsWith('~') || /[$%`*?]/.test(target)) return '';
  if (/^([A-Za-z]:)?[\\/]/.test(target)) return target; // absolute
  return dir ? `${dir}/${target}` : target;
}

/**
 * Split a command into segments of unquoted words. Separators and comments count
 * only outside quotes. A backslash outside quotes escapes the next character only
 * when that character is special (so Windows paths like C:\work stay intact).
 */
function segments(command: string): string[][] {
  const result: string[][] = [];
  let words: string[] = [];
  let word = '';
  let inWord = false;
  let quote: '"' | "'" | null = null;
  const endWord = (): void => {
    if (inWord) words.push(word);
    word = '';
    inWord = false;
  };
  const endSegment = (): void => {
    endWord();
    if (words.length) result.push(words);
    words = [];
  };
  for (let i = 0; i < command.length; i++) {
    const ch = command[i] ?? '';
    if (quote) {
      if (ch === quote) quote = null;
      else if (quote === '"' && ch === '\\' && /["\\$`]/.test(command[i + 1] ?? ''))
        word += command[++i] ?? '';
      else word += ch;
    } else if (ch === '"' || ch === "'") {
      quote = ch;
      inWord = true;
    } else if (ch === '\\' && /[\s"'\\;&|()]/.test(command[i + 1] ?? '')) {
      word += command[++i] ?? '';
      inWord = true;
    } else if (ch === '#' && !inWord) {
      while (i + 1 < command.length && command[i + 1] !== '\n') i++; // comment
    } else if (/[;&|()\n]/.test(ch)) {
      endSegment();
    } else if (/\s/.test(ch)) {
      endWord();
    } else {
      word += ch;
      inWord = true;
    }
  }
  endSegment();
  return result;
}
