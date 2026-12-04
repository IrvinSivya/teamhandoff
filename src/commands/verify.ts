/**
 * `teamhandoff verify`: tamper check over the whole history of every handoff file
 * (SPEC 10). Exits 1 if any file was changed by someone other than its owner.
 */
import { tryGit } from '../core/git.js';
import { tamperEdits } from '../core/tamper.js';
import { sanitizeForDisplay } from '../core/sanitize.js';
import { oddHandoffPathWarning } from '../core/paths.js';
import { oddHandoffPaths, teammatesInWorkTree } from '../core/teammates.js';
import { openWorkspace } from '../core/workspace.js';
import { parse } from './args.js';
import { printJson, type Command } from './types.js';

export const verifyCommand: Command = {
  name: 'verify',
  summary: "Check every handoff file's history for edits by someone other than its owner",
  help: `Usage: teamhandoff verify [--json]

Lists commits that changed .teamhandoff/<name>.md but weren't made by <name>
(judged by commit author email and name; a merge counts only if it changed the
file beyond combining both sides), and file names in .teamhandoff/ that could
overwrite a teammate's file. Exits 1 if there are any. This is tamper-evident, not tamper-proof: git author fields
can be faked. For signature checks on GitHub, see: teamhandoff init --strict

Examples:
  teamhandoff verify
  teamhandoff verify --json
`,
  run(args, ctx) {
    const { values } = parse(args, { json: { type: 'boolean' } });
    const workspace = openWorkspace(ctx.cwd);
    const root = workspace.repo.root;
    const head = tryGit(['rev-parse', '--verify', '-q', 'HEAD'], { cwd: root });
    const files = head
      ? teammatesInWorkTree(root, null).map((author) => ({
          author,
          edits: tamperEdits(root, author, head),
        }))
      : [];
    const flagged = files.filter((file) => file.edits.length > 0);
    const oddPaths = oddHandoffPaths(root);
    const ok = flagged.length === 0 && oddPaths.length === 0;
    if (values.json) {
      printJson(ctx, { ok, files, oddPaths });
      return Promise.resolve(ok ? 0 : 1);
    }
    for (const rel of oddPaths) ctx.stdout(`${sanitizeForDisplay(oddHandoffPathWarning(rel))}\n`);
    if (flagged.length === 0) {
      ctx.stdout(`No edits by others in ${String(files.length)} handoff file(s).\n`);
    } else {
      for (const file of flagged) {
        ctx.stdout(`.teamhandoff/${file.author}.md:\n`);
        for (const edit of file.edits) {
          ctx.stdout(
            `  ${sanitizeForDisplay(`edited by ${edit.name} <${edit.email}> in ${edit.sha}`)}\n`,
          );
        }
      }
      ctx.stdout(
        'These commits changed a handoff file they don\'t own. Check them with "git show <sha>".\n',
      );
    }
    return Promise.resolve(ok ? 0 : 1);
  },
};
