/**
 * Runs before every test file. Isolates tests from the developer's machine:
 * git ignores global and system config, and HOME points at a temp folder so
 * nothing (agent configs, the hook launcher) is ever written to the real home.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const home = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'th-home-')));
fs.writeFileSync(path.join(home, '.gitconfig'), '[init]\n\tdefaultBranch = main\n');

process.env.HOME = home;
process.env.USERPROFILE = home;
process.env.XDG_CONFIG_HOME = path.join(home, '.config');
process.env.GIT_CONFIG_GLOBAL = path.join(home, '.gitconfig');
process.env.GIT_CONFIG_NOSYSTEM = '1';
for (const key of Object.keys(process.env)) {
  // Agent and teamhandoff variables from the developer's shell would change hook behavior.
  if (/^(TEAMHANDOFF_|CLAUDE|CODEX_|GEMINI_|COPILOT_|CURSOR_)/.test(key))
    Reflect.deleteProperty(process.env, key);
}
