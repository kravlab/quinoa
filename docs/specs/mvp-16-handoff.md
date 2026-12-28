# Handoff: ticket 16, the project's Node version in cloud sessions

- Branch: `feat/mvp` (one branch for all tickets of the MVP specification)
- Fixed point: `7175055`
- Specification: none of its rules covers this ticket; the ticket is the source
- Ticket: `.scratch/mvp-impl/issues/16-node-version-in-cloud-sessions.md`
- Earlier handoffs: `docs/specs/mvp-01-handoff.md` to `mvp-15-handoff.md`

## Where things are

| Part | File |
| --- | --- |
| The setup: installs the Node of `.node-version` | `scripts/claude_env_setup.sh` |
| Its tests, with a stand-in for nvm and no network | `tests/tooling/claude-env-setup.test.ts` |

## What the user decided

- **A script in the repository,** not a change of the environment's settings. The setup script of the environment already
  runs `scripts/claude_env_setup.sh` of a checkout and passes the path of the checkout. A call from the SessionStart
  hook as well was offered and not chosen.
- **nvm of the image installs Node,** also when the image holds the same version already. It takes the version from the
  file, checks the checksum, and gives the official build, as in CI. The Node 24 of the image differs from that build.
- **The ticket stays open** until a new cloud session has shown its points 1 and 3. Only point 2 is ticked.

## Decisions made on the way

- **The link `~/.local/bin/node`** makes the version the first `node` on the PATH of a session, before the image's own.
  Only `node` is linked: the project uses neither npm nor npx, and pnpm runs on the first `node` it finds.
- **Strict mode stays on around nvm.** The approved draft switched it off there. nvm turned out to work under
  `set -euo pipefail` in a new install, a repeated one and for an unknown version. With a broken download nvm stops at
  an unbound variable of its own: the script fails with status 1 and makes no link, as it should, but the last line of
  the log names that variable. The real cause, the missing archive, stands above it.
- **A failure** ends the script with a status other than 0 before the link is touched, so the session keeps the Node it
  had.

## Risks and what to check

- **Not shown yet: a new cloud session.** The script ran only by hand, in the scratchpad of a running session.
- **The setup runs on the branch that a session starts with.** `main` has neither the script nor `.node-version` until
  `feat/mvp` is merged. Until then only a session that starts with `feat/mvp` gets the Node, not one that switches later.
- **The result of the setup is cached** for about two days, says the documentation of cloud environments. It does not say
  whether repositories of one environment share the cache. If they do, a session can start from a cache made without
  this script, and keeps Node 22. A new version in `.node-version` also waits for the next run of the setup.
- **A login shell** (`bash -l`) still finds Node 22: the image's profile puts its own Node first.
- **The path of nvm,** `/opt/nvm`, belongs to the image and can change with it. The script then fails and Node 22 stays.

## Checks

The ticket demands the whole `pnpm gate`, so all of it ran once, on Node 24.24.0 that the script had installed, with the
final code. It ended with exit code 0:

| Check | Result |
| --- | --- |
| Prettier, ESLint, dependency-cruiser, all type checks | clean |
| Vitest, all projects but `platform-webkit`, with coverage | 4002 passed, the thresholds hold |
| Vitest, project `platform-webkit` | 297 passed |
| Production build | passes, 21 files in the precache |
| Playwright, all projects | 269 passed, 22 skipped |

Beside the gate:

- **The script for real,** with a copy of nvm and a home directory of its own: 4 seconds for a new install, below one
  second for a repeated one. The binary is identical to the one of nodejs.org.
- **"Unsupported engine"** appears on `pnpm install` with Node 22.24.0 and no longer with 24.24.0, in an empty project
  with the `engines` of this one.
- **The four tests** each failed first, for the reason they name.
- No linter for shell scripts is part of the project, so none ran.

This file and the ticket were written after the gate; no check reads them.

## Suggested skills for the next session

`code-review`, `review-feedback`, `code-quality`, `debugging`, `tdd`, `vitest`, `pnpm`.
