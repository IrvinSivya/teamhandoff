/**
 * Refuse to touch a `.teamhandoff/` folder that holds anything we didn't write
 * (SPEC 11 step 2, change 2). Detection is positive: a file is ours only if it is
 * `<slug>.md` and its last non-empty line is our footer. Anything else, including
 * subfolders and symlinks, is foreign.
 */
import fs from 'node:fs';
import path from 'node:path';
import { parseHandoff } from '../core/format.js';
import { HANDOFF_DIR, isAgentInstructionFile } from '../core/paths.js';
import { validateSlug } from '../core/user.js';

export interface ForeignEntry {
  name: string;
  reason: string;
}

/** List entries in `.teamhandoff/` that aren't teamhandoff files. Empty when safe. */
export function findForeignContent(root: string): ForeignEntry[] {
  const dir = path.join(root, HANDOFF_DIR);
  let stat: fs.Stats;
  try {
    stat = fs.lstatSync(dir);
  } catch {
    return []; // missing folder is fine
  }
  if (!stat.isDirectory()) return [{ name: HANDOFF_DIR, reason: 'is not a folder' }];

  const foreign: ForeignEntry[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === '.gitkeep') continue;
    if (!entry.isFile()) {
      foreign.push({
        name: entry.name,
        reason: entry.isDirectory() ? 'is a folder' : 'is not a regular file',
      });
      continue;
    }
    if (isAgentInstructionFile(entry.name)) {
      foreign.push({
        name: entry.name,
        reason: 'is named like an agent instruction file, which agents would load as instructions',
      });
      continue;
    }
    const slug = entry.name.endsWith('.md') ? entry.name.slice(0, -3) : null;
    if (!slug || validateSlug(slug) !== null) {
      foreign.push({ name: entry.name, reason: 'is not named <name>.md' });
      continue;
    }
    const text = fs.readFileSync(path.join(dir, entry.name), 'utf8');
    if (!parseHandoff(text).footer) {
      foreign.push({ name: entry.name, reason: 'has no teamhandoff footer on its last line' });
    }
  }
  return foreign;
}
