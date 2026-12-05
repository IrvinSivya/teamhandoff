# Security policy

## Reporting a problem

Please report security problems privately through GitHub: on this repo's **Security** tab, choose **Report a vulnerability**. Don't open a public issue.

Include what you did, what happened, and what you expected. You should get a reply within 7 days.

## What counts

teamhandoff runs hooks inside git and inside AI coding agents, and passes text written by other people's agents into your agent's context. Problems we especially want to hear about:

- A way to run a command through a handoff file, a branch name, a commit message or a file name.
- Hidden text in a handoff file that survives sanitizing and reaches the agent.
- A hook that blocks a push or an agent session because of a teamhandoff error, instead of failing open.
- A way to edit a teammate's handoff file without `edited by` showing up, or without strict mode catching it.
- Secrets leaking into the headless prompt or into a committed handoff file.

## Known limits

These are documented and expected, not vulnerabilities:

- Anyone with write access to a repo can change any file in it. teamhandoff is tamper-evident, not tamper-proof.
- Git author names and emails can be faked; the default tamper check relies on them. Strict mode checks GitHub commit signatures instead.
- A model can still follow instructions injected into a handoff file, even when it is labeled as data.

More: [docs/security.md](docs/security.md).

## Supported versions

Only the latest release gets fixes.
