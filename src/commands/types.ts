/**
 * Shared shape of CLI commands. Commands get their I/O through a context object so
 * tests can run them in-process and capture output without spawning a process.
 */
export interface CommandContext {
  cwd: string;
  env: NodeJS.ProcessEnv;
  now: Date;
  stdout: (text: string) => void;
  stderr: (text: string) => void;
  /** Reads all of stdin (hooks receive JSON there). */
  readStdin: () => Promise<string>;
}

export interface Command {
  name: string;
  /** One line for the command list. */
  summary: string;
  /** Full --help text, including examples. */
  help: string;
  /** Returns the process exit code. */
  run: (args: string[], ctx: CommandContext) => Promise<number>;
}

/** Thrown for bad user input; the CLI prints the message and exits 2 without a stack trace. */
export class UsageError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'UsageError';
  }
}

/** Print a value as pretty JSON. */
export function printJson(ctx: CommandContext, value: unknown): void {
  ctx.stdout(`${JSON.stringify(value, null, 2)}\n`);
}
