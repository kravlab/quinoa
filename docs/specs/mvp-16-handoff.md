# Handoff: ticket 16, the project's Node version in cloud sessions

- Branch: `feat/mvp` (one branch for all tickets of the MVP specification)
- Fixed point: `7175055`
- Specification: none of its rules covers this ticket; the ticket is the source
- Ticket: `.scratch/mvp-impl/issues/16-node-version-in-cloud-sessions.md`
- Earlier handoffs: `docs/specs/mvp-01-handoff.md` to `mvp-15-handoff.md`

## Where things are

| Part | File |
| --- | --- |
| The setup: the Node of `.node-version` and WebKit | `scripts/claude_env_setup.sh` |
| Its tests, with stand-ins for nvm and pnpm | `tests/tooling/claude-env-setup.test.ts` |

## What the user decided

- **A script in the repository,** not a change of the environment's settings. The setup script of the environment already
  runs `scripts/claude_env_setup.sh` of a checkout and passes the path of the checkout. A call from the SessionStart
  hook as well was offered and not chosen.
- **nvm of the image installs Node,** also when the image holds the same version already. It takes the version from the
  file, checks the checksum, and gives the official build, as in CI. The Node 24 of the image differs from that build.
- **The script also installs WebKit,** which the ticket does not name. Its point 3 cannot hold without it: the image has
  only Chromium, and `gate:test-webkit` fails there. A ticket of its own and an install by hand were offered and not
  chosen.
- **The ticket is resolved:** all three points have been shown in a new cloud session.
- **The test that failed once** in such a session became ticket 19 and is not fixed here.
- **The download host of Playwright is allowed** in the settings of the environment. Playwright no longer tries addresses
  that the network refuses, and the change made the environment take a new snapshot.

## Decisions made on the way

- **The link `~/.local/bin/node`** makes the version the first `node` on the PATH of a session, before the image's own.
  Only `node` is linked: the project uses neither npm nor npx, and pnpm runs on the first `node` it finds.
- **Strict mode stays on around nvm.** The approved draft switched it off there. nvm turned out to work under
  `set -euo pipefail` in a new install, a repeated one and for an unknown version. With a broken download nvm stops at
  an unbound variable of its own: the script fails with status 1 and makes no link, as it should, but the last line of
  the log names that variable. The real cause, the missing archive, stands above it.
- **A failure** of the Node install ends the script with a status other than 0 before the link is touched, so the
  session keeps the Node it had.
- **WebKit comes as in CI:** the dependencies of the project from the lock file, then `playwright install --with-deps
  webkit` of its own Playwright. It comes after Node, so a session has its Node even when this part fails.
- **`PLAYWRIGHT_SKIP_BROWSER_GC`** is set, because an install of Playwright removes every browser that no Playwright it
  knows of asks for. The Chromium of the image must not depend on that.

## Risks and what to check

- **The time limit of the setup is 240 seconds** for the whole script. The system packages of WebKit come from the Ubuntu
  mirror, which was once very slow in CI (see `mvp-02-handoff.md`). A session then has Node but no WebKit.
- **The setup runs on the branch that a session starts with.** `main` has neither the script nor `.node-version` until
  `feat/mvp` is merged. Until then only a session that starts with `feat/mvp` gets the Node, not one that switches later.
- **A commit does not renew the setup.** Its result is a snapshot of the disk, and later sessions start from it without
  running the script. The first session after `7dbd687` still came up without WebKit. The snapshot is made anew when the
  setup script or the allowed hosts of the environment change, or after about two days, says the documentation. A new
  version in `.node-version`, in the script or of Playwright waits for that.
- **Not known: whether repositories of one environment share the snapshot.** If they do, a session can start from one made
  without this script, and keeps Node 22.
- **A login shell** (`bash -l`) still finds Node 22: the image's profile puts its own Node first.
- **The path of nvm,** `/opt/nvm`, belongs to the image and can change with it. The script then fails and Node 22 stays.

## Checks

The ticket demands the whole `pnpm gate`. It ran on the code of commit `84a29fa`, before the script installed WebKit, on
Node 24.24.0 that the script had installed. In the session of the implementation it ended with exit code 0, but WebKit
had been installed there by hand days before:

| Check | Result |
| --- | --- |
| Prettier, ESLint, dependency-cruiser, all type checks | clean |
| Vitest, all projects but `platform-webkit`, with coverage | 4002 passed, the thresholds hold |
| Vitest, project `platform-webkit` | 297 passed |
| Production build | passes, 21 files in the precache |
| Playwright, all projects | 269 passed, 22 skipped |

In a new cloud session that started from `84a29fa`:

- **Node:** `node --version` gives 24.24.0, and `pnpm install` prints no "Unsupported engine".
- **`pnpm gate` failed twice.** The first run failed at one test of 4002, now ticket 19. In the second run all 4002
  passed, and `gate:test-webkit` failed because WebKit was missing. The build and Playwright did not run.

After WebKit joined the script:

- **The script for real,** with a copy of nvm, and a home directory, a checkout and a directory for browsers of its own:
  24 seconds, with the system packages of WebKit already there. An earlier install with these packages took 57 seconds.
- **The changed test file:** Prettier, ESLint, the type check of `tsconfig.scripts.json` and its 7 tests pass. The whole
  gate did not run again here, but in the cloud session below.

In a new cloud session that started from `7dbd687` with a new snapshot:

- **The setup** took about 23 seconds, found `pnpm` and installed Node 24.24.0 and WebKit 27.2. The Chromium of the image
  stayed.
- **`pnpm gate` passed with exit code 0:** Vitest 4005 and 297 (`platform-webkit`), Playwright 269 passed and 22 skipped.

**CI of `7dbd687` failed** before any test ran: `scripts/hunspell-tests.ts` got HTTP status 503 for one file from GitHub.
The script does not try again. Check the CI of the last commit.

Beside that:

- **The Node binary** is identical to the one of nodejs.org.
- **"Unsupported engine"** appears on `pnpm install` with Node 22.24.0 and no longer with 24.24.0, in an empty project
  with the `engines` of this one.
- **The seven tests** each failed first, for the reason they name.
- No linter for shell scripts is part of the project, so none ran.

No check reads this file or the tickets.

## Suggested skills for the next session

`code-review`, `review-feedback`, `code-quality`, `debugging`, `tdd`, `vitest`, `pnpm`.

## Review
- Branch: `feat/mvp`
- Fixed point: `7175055`
- Reviewed commit: `e1930ba`
- Fix decision: Fix all confirmed findings
- Fix commits: `ca6f48e`
