#!/usr/bin/env node
/** Executable entry point: run the CLI against the real process and exit with its code. */
import { main, processContext } from './cli.js';

main(process.argv.slice(2), processContext()).then(
  (code) => {
    process.exitCode = code;
  },
  (error: unknown) => {
    process.stderr.write(
      `teamhandoff: unexpected error: ${error instanceof Error ? (error.stack ?? error.message) : String(error)}\n`,
    );
    process.exitCode = 1;
  },
);
