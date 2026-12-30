# Handoff: ticket 09, import of StarDict dictionaries

- Branch: `feat/mvp` (one branch for all tickets of the MVP specification)
- Fixed point: `ab1f0a6`
- Specification: `docs/specs/mvp.md`, `mvp-part-2.md` and `mvp-part-3.md` (normative)
- Ticket: `.scratch/mvp-impl/issues/09-import-stardict-dictionaries.md`
- Earlier handoffs: `docs/specs/mvp-01-handoff.md` to `mvp-08-handoff.md`

## Where things are

| Part | Files |
| --- | --- |
| Keys (DICT-10 to DICT-12) | `src/core/dictionaries/key-normalizer.ts`, `case-folding.ts`, `src/core/word-marks.ts` |
| StarDict importer (DICT-5, DICT-26, DICT-27) | `src/core/dictionaries/dictionary-importer.ts` (seam), `stardict/` |
| Shared writer (DICT-4) | `src/core/dictionaries/import-dictionary.ts`, `dictionary-file.ts` |
| DictionaryStore: seam, contract, fake | `src/core/dictionaries/dictionary-store*.ts`, `src/core/testing/fake-dictionary-store.ts` |
| Dictionary Worker, pool, SQLite files | `src/platform/worker/`; page side: `src/platform/dictionary-store.ts`, `dictionary-worker-client.ts` |
| StorageQuota: seam, contract, fake, browser | `src/core/storage-quota*.ts`, `src/core/testing/fake-storage-quota.ts`, `src/platform/browser-storage-quota.ts` |
| List and commands | `src/core/dictionaries/dictionaries.ts`, `src/core/app.ts`, `commands.ts` |
| Import queue, recognizing a pick | `src/core/dictionaries/import-queue.ts`, `recognize-dictionaries.ts` |
| Free space, persistence (DICT-9, DICT-28, STORE-17) | `src/core/dictionaries/import-space.ts`, `src/core/storage-persistence.ts` |
| Desktop settings and pop-up | `src/ui/desktop/DictionarySettings.svelte`, `DictionaryRow.svelte`, `InlineReport.svelte`, `TranslationPopUp.svelte` |
| Fixtures and their generator (QA-25) | `scripts/stardict-fixtures.ts`, `scripts/stardict/`, `tests/fixtures/stardict/` |
| Cross-check with other tools, by hand only | `scripts/stardict-cross-check.ts`, `.py` |
| Composition, end-to-end tests | `src/app/main.ts`, `e2e/dictionaries.spec.ts` |

New dependencies, approved by the user: `@sqlite.org/sqlite-wasm`, pinned to an exact version, and
`@unicode/unicode-17.0.0` for the test of the case folding only.

## Problems found and what was decided

The user approved each of these.

- **Appendix B had no commands for an import.** `dict.import` and `dict.cancel-import` `{dictionary}` are new.
- **The Headword as written had no place in the schema.** DICT-6 has it in `article` now.
- **A file that can no longer be read had no failure reason.** DICT-8 names it now.
- **The mark of a complete file could be written before its content.** At a COMMIT, SQLite writes page 1, which
  holds the mark, first. The mark is now set in a transaction of its own right after the import (DICT-7).
- **App settings got entries of dictionaries without a migration.** They stay at schema version 1, as nothing was
  released. The database of an earlier development build does not work with this one.
- **Three tests of `e2e/guard.spec.ts` failed** once the build had more Workers. The helpers in `e2e/fixtures/`
  (`build.ts`, `pages.ts`) now look for the script and the Worker of the probe by name.
- **`ReportContent` changed,** so `track-marks.test.ts` has a new test: a mark names the next file with the same problem.

## Decisions made on the way

- The pool is opened at every start, not at the first import.
- A repeated import adds a second row; ticket 10 deals with it (DICT-31).
- The pop-up says "No dictionary is connected" until ticket 10 brings the lookup, also with dictionaries imported.
- A second tab shows "dictionaries unavailable" until ticket 14, so its text says to close other Quinoa windows.
- "Pick files again" removes the failed row only once the new pick is accepted.
- A failed dictionary is named by its bookname once that was read, and by the base name of its files before (ERR-16;
  changed in the review).
- `persist()` is asked at every start, and before an import while no dictionary is imported. A refusal at start is
  logged without a Notice (`Reporter.logOnly`), and a later grant closes the Notice. A `persist()` that rejects
  leaves the last known answer on the screen.
- An `estimate()` that rejects fails the command as an unexpected error, and nothing is imported.
- MB are 1,000,000 bytes; the needed space is rounded up and the free space down.
- The settings show the persistence warning above "unavailable" when both hold.
- When a focused button of a row goes, the focus moves to "Add dictionaries".
- StarDict, where the specification is silent: `synwordcount` without a picked `.syn` imports without synonyms and
  does not tell the user; a `synwordcount` that is no number is damage; an article with fewer fields than
  `sametypesequence` keeps the types it has; a field type that is no letter fails the dictionary; an empty
  `sametypesequence` counts as absent; an extra final `\0` of a last text field stays in the body.

## Differences from the specification

- **DICT-13 is half done, by decision of the user.** The version of the normalizer is stored, and
  `DictionaryStore.open` gives it, but nothing compares it yet. The comparison is now an item of ticket 10, where a
  dictionary is first used.

## Risks and what to check

- **The time and memory of a large import were not measured,** nor whether the factor 4 of DICT-28 is enough. The
  benchmarks are ticket 15 (QA-19).
- **The space check does not count imports still queued** from an earlier pick.
- **A `persist()` that never answers** holds up the import queue.
- **The completion mark is read with `PRAGMA writable_schema = ON`,** as SQLite otherwise refuses a file shorter than
  its first page says. The test Worker `stuck-commit.ts` relies on SQLite writing page 1 first.
- **Telling a blank file from a damaged one** reads the whole file.
- **When the storage ends between making a pool file and its first write,** the library counts a slot it cannot use
  until the next visit. Since the review, `DictionaryPool.reserve` leaves such slots out and adds others.
- **A `.dict.dz` that unpacks to nothing,** with only empty articles, is reported as damaged.
- **A Headword of punctuation alone** has the key `""` and is stored so: ticket 10 must never look up an empty key.
- **Keys keep spaces at their edges:** `Bonjour !` gives `bonjour ` ("spaces stay").
- **NFKC can bring back marks that the first step of DICT-10 maps** (U+0149, U+2033). This follows its order.
- **`DictionaryStore.find` promises no order.** The order of DICT-15 is ticket 10.
- **The focus is lost** when the store turns out to be unavailable while the focus is in the list or on its button.
- **In a narrow window the Notices cover the buttons of the rows** until they are closed.
- **"Pick files again" in a Notice closes it even if the user then cancels the dialog.** The row stays. From reading
  the code; there is no test.
- **The e2e tests reach the settings through "Connect a dictionary" in the pop-up.** Ticket 10 needs another way.
- **The packed fixtures are compared byte by byte** with the output of Node's zlib; another zlib could differ.
- **The build copies `sqlite3-opfs-async-proxy.js`** for a VFS that the app does not use.
- **The texts of the new codes** in `src/ui/shared/messages.ts` were written in this ticket: read them.

**Tests not seen failing first.** Most tests were seen failing, before the code or with a temporary mutation. These
were not:

- Contract of `DictionaryStore`: several ids of the same files, a search during an import, an unknown format.
- Worker: an unreadable file in the pick, the two failures at start, the empty article (seen failing in the fake only).
- App: "goes behind the others", "can fail to be saved", "does not stop the others of the pick", cancelling a
  dictionary that is not being imported.
- Desktop: Cancel was seen failing only for the missing button.
- End to end: the failed row, its Notice and Dismiss; the message in the pop-up of the second page.

## Checks

The task changed `src/`, `e2e/`, `scripts/`, `tests/`, the settings of Vite, Vitest and Prettier, `package.json`, the
lock file, the specification and two tickets. The steps of `pnpm gate` were run one by one:

| Check | Changed input | Result |
| --- | --- | --- |
| Prettier | all changed files that it formats | clean |
| ESLint | all changed `.ts` and `.svelte` files | clean |
| dependency-cruiser | `src/`, `scripts/` | clean, 487 modules |
| Type checks: core, worker, app, scripts, e2e | `src/`, `scripts/`, `e2e/` | clean |
| Vitest with coverage, as `gate:test` | `src/`, `scripts/`, `tests/`, the settings | 2585 of 2585; `src/core`: 100 % functions, 98.97 % branches, thresholds met |
| Production build | `src/`, `vite.config.ts` | passes |
| Playwright, desktop and mobile | the build, `e2e/` | 133 passed, 65 skipped |

The skipped tests are those of the player in the mobile project, which has none yet. The coverage report shows 0 % for
`src/platform/worker/dictionaries.ts`, although the pool tests run it: it is code of a Worker. No threshold covers it.
In the build the dictionary Worker has 233 kB and the SQLite wasm 909 kB (420 kB with gzip).

This file was written after these runs. Left out:

- `gate:test-webkit`: no WebKit where the session ran. CI runs it after a push: check its result;
- the Svelte autofixer: not run; svelte-check is clean;
- `pnpm fixtures:stardict:check`: a developer script outside the gate. It agreed when the fixtures were made.

## Suggested skills for the next session

`code-review`, `review-feedback`, `code-quality`, `svelte-core-bestpractices`, `playwright-best-practices`, `vitest`,
`debugging`.

## Review
- Branch: `feat/mvp`
- Fixed point: `ab1f0a6`
- Reviewed commit: `25f6c75`
- Fix decision: Fix all confirmed findings
- Fix commits: `d1f1b21`
