/**
 * Command registry and dispatcher. `main` is pure apart from the injected context,
 * so tests run the whole CLI in-process. The executable entry point is bin.ts.
 */
import { catchupCommand } from './commands/catchup.js';
import { contextCommand } from './commands/context.js';
import { checkCommand } from './commands/check.js';
import { decideCommand } from './commands/decide.js';
import { writeCommand } from './commands/write.js';
import { doctorCommand } from './commands/doctor.js';
import { hookCommand } from './commands/hook.js';
import { initCommand } from './commands/init.js';
import { lintCommand } from './commands/lint.js';
import { type Command, type CommandContext } from './commands/types.js';
import { statusCommand } from './commands/status.js';
import { uninstallCommand } from './commands/uninstall.js';
import { verifyCommand } from './commands/verify.js';
import { whoamiCommand } from './commands/whoami.js';
import { UserError } from './core/errors.js';
import { VERSION } from './version.js';

export const COMMANDS: readonly Command[] = [
  initCommand,
  uninstallCommand,
  statusCommand,
  catchupCommand,
  contextCommand,
  decideCommand,
  writeCommand,
  lintCommand,
  checkCommand,
  verifyCommand,
  whoamiCommand,
  doctorCommand,
  hookCommand,
];

function overview(): string {
  const width = Math.max(...COMMANDS.map((c) => c.name.length));
  const lines = COMMANDS.map((c) => `  ${c.name.padEnd(width)}  ${c.summary}`);
  return `teamhandoff ${VERSION}: Pull. Know what your teammate did.

Usage: teamhandoff <command> [options]

Commands:
${lines.join('\n')}

Run "teamhandoff <command> --help" for details and examples.
`;
}

/** Run the CLI. Returns the exit code instead of exiting, so callers decide. */
export async function main(argv: readonly string[], ctx: CommandContext): Promise<number> {
  const [name, ...rest] = argv;
  if (!name || name === '--help' || name === '-h' || name === 'help') {
    ctx.stdout(overview());
    return 0;
  }
  if (name === '--version' || name === '-v') {
    ctx.stdout(`${VERSION}\n`);
    return 0;
  }
  const command = COMMANDS.find((c) => c.name === name);
  if (!command) {
    ctx.stderr(`Unknown command "${name}".\n\n${overview()}`);
    return 2;
  }
  if (rest.includes('--help') || rest.includes('-h')) {
    ctx.stdout(command.help);
    return 0;
  }
  try {
    return await command.run(rest, ctx);
  } catch (error) {
    if (error instanceof UserError) {
      ctx.stderr(`teamhandoff ${name}: ${error.message}\n`);
      return 2;
    }
    throw error;
  }
}

/** Default context bound to the real process. */
export function processContext(): CommandContext {
  return {
    cwd: process.cwd(),
    env: process.env,
    now: new Date(),
    stdout: (text) => process.stdout.write(text),
    stderr: (text) => process.stderr.write(text),
    readStdin: async () => {
      const chunks: Buffer[] = [];
      for await (const chunk of process.stdin) chunks.push(chunk as Buffer);
      return Buffer.concat(chunks).toString('utf8');
    },
  };
}
