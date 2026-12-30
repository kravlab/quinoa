# Handoff: ticket 11, inflected forms from Hunspell

- Branch: `feat/mvp` (one branch for all tickets of the MVP specification)
- Fixed point: `3cff36a`
- Specification: `docs/specs/mvp.md`, `mvp-part-2.md` and `mvp-part-3.md` (normative)
- Ticket: `.scratch/mvp-impl/issues/11-inflected-forms-hunspell.md`
- Earlier handoffs: `docs/specs/mvp-01-handoff.md` to `mvp-10-handoff.md`

## Where things are

| Part | Files |
| --- | --- |
| Affix expander (DICT-21) | `src/core/dictionaries/hunspell/`, entry `affixes.ts` |
| Reading `.aff` and `.dic` | `affix-file.ts`, `affix-lines.ts`, `flags.ts`, `encoding.ts`, `word-list.ts`, `damage.ts` there |
| Forms of the Headwords, the limits (DICT-22, DICT-29) | `hunspell-forms.ts` there |
| Form source seam (SEAM-7) and its failure | `src/core/dictionaries/form-source.ts`, `forms-failure.ts` |
| Form step of the import (DICT-24) | `src/core/dictionaries/import-dictionary.ts`, `dictionary-file.ts` |
| Pair in a pick (DICT-26, DICT-30), space (DICT-28) | `hunspell/hunspell-pair.ts`, `recognize-dictionaries.ts`, `import-space.ts` |
| Store, Worker and SQLite | `src/platform/dictionary-store.ts`, `src/platform/worker/` |
| `dict.hunspell-unusable` (ERR-20) | `src/core/codes.ts`, `dictionaries.ts`, `dictionary-list.ts`, `src/ui/desktop/DictionaryRow.svelte` |
| Hunspell's own tests (QA-26) | `scripts/hunspell-tests.ts`, `scripts/hunspell/tests-list.ts`, `hunspell/hunspell.suite.test.ts` |
| End-to-end tests | `e2e/dictionary-lookup.spec.ts`, `e2e/dictionaries.spec.ts` |

No new dependency, no version change, no migration. The tables and the file version are as before. `meta` can hold one
more optional row, `without-forms`, with the reason why a dictionary has no forms.

## Problems found and what was decided

The user decided each of these. Where a rule is named, the specification says so now.

- **An entry of the `.dic` that is no Headword** is skipped and counts neither as processed nor with its forms
  (DICT-22, DICT-29).
- **The row note must outlast a reload,** so the reason is kept in `meta` (DICT-6).
- **A Hunspell file that can no longer be read** does not stop the import either (DICT-24).
- **Space** counts only the pair that applies, once per pick, not the ignored files (DICT-28).
- **Files beside one complete pair** are ignored while the pair applies; several pairs, and Hunspell files without a
  dictionary, are all ignored (DICT-30).
- **The Hunspell tests are downloaded by a gate step,** `gate:hunspell-tests`, before `gate:test` (QA-26).
- **Shared code:** `hasExtension` moved to `src/core/file-names.ts`, test data to
  `src/core/testing/hunspell-picks.ts`.

## Decisions made on the way

Expander:

- The rules are derived from `hunspell-reader` 10.7.0. Its MIT notice stands in `affixes.ts` and survives the build.
- Damaged is whatever Hunspell itself refuses, plus an unknown encoding. Without `SET` the encoding is ISO 8859-1.
  After "Failure loading aff file" Hunspell goes on; here that is damage too. Taken from Hunspell's source: a broken
  `AF` or `OCONV` table, a condition above 255 characters, a word count above 8192 and above 10 times the entries read.
- Stricter than Hunspell: an unknown `FLAG` value is damage; two `NEEDAFFIX` suffixes alone are no word;
  `ONLYINCOMPOUND` and `CIRCUMFIX` are checked on every affix; every affix must be `Y` for both sides; a morphological
  field needs two letters before its colon.
- Forms that are no word alone (`NEEDAFFIX`, `FORBIDDENWORD`, `ONLYINCOMPOUND`) are not written. `OCONV` and `AF`
  aliases are supported.
- With `FLAG UTF-8` and another `SET`, the flags are decoded separately.

Import:

- An entry stops at 500 different forms, its base not counted. Only generated forms count for the explosion.
- The `.dic` is read in pieces of 16 KiB, as searches and a cancellation get their turn only between two reads.
- The progress counts the Hunspell files too.

Notice and row:

- The Notice closes when its dictionary is removed or replaced. A later visit shows the note on the row only.
- The row note is shorter than the Notice and does not name the reason.

## Risks and what to check

- **A hostile `.aff` can keep the Worker busy** inside one entry, without a turn for searches or a cancellation.
- **Speed:** 200,000 entries that are all Headwords, with 877,200 forms, took 17 seconds to expand in a one-off
  measurement. The benchmark of QA-19 does not exist yet.
- **Removed form rows leave free pages** in the file: `removeForms` deletes without `VACUUM`.
- **Not applied:** `IGNORE`; a form that another entry marks `FORBIDDENWORD` is still given; of an option defined twice
  the first counts; `long` flags are two characters, not two bytes; ISCII-DEVANAGARI counts as unknown.
- **A `.dic` without a line feed** is held in memory whole.
- **A pick of an incomplete dictionary with a valid pair** does not list the pair as ignored, and the space counts it.
- **The suite against `.good` and `.wrong`:** 35 words of `.good` in 5 files (`base`, `base_utf`, `encoding`, `gh106`,
  `utf8_bom`) are compared as known exceptions: they differ in case or end in a full stop, which the lookup handles.
  So are two of `zeroaffix`, forms equal to their base. `.wrong` has no exception. For `oconv` the suite only proves
  that the table is read.
- **The download** has no retry and no time limit, and a refused connection does not name the file. CI needs
  `raw.githubusercontent.com` on every run, as it keeps no cache of these files.
- **`codes.ts` has 292 lines,** near the soft limit of 300.
- **After a reload, only the pop-up without an enabled dictionary leads to the dictionary settings,** as in ticket 10,
  so the row note is hard to reach until ticket 13.

**Tests not seen failing first.** Most were seen failing, before the code or with a temporary mutation. These were not:

- That a synonym keeps its kind beside an equal form in SQLite; that forms are found although the entries after them
  have few; the contract tests for an unreadable file.
- The contract test of a cancellation in the form step passes also without the abort, so it does not prove that the
  Worker stops early. The test in `core` covers that the reading stops.
- That the suite fails without the downloaded files.

That `formsFailure` is kept out of the dictionaries that the controller holds is not tested at all.

## Checks

The task changed `src/`, `scripts/`, `tests/tooling/`, `e2e/`, `package.json`, the specification and the ticket. The
steps of `pnpm gate` were run one by one:

| Check | Changed input | Result |
| --- | --- | --- |
| Prettier | all changed files that it formats | clean |
| ESLint | all changed `.ts` and `.svelte` files | clean |
| dependency-cruiser | `src/`, `scripts/` | clean, 601 modules |
| Type checks: core, worker, app, scripts, e2e | `src/`, `scripts/`, `e2e/` | clean |
| Hunspell tests, as `gate:hunspell-tests` | `scripts/` | 114 files valid in the cache |
| Vitest with coverage, as `gate:test` | `src/`, `tests/tooling/` | 3176 of 3176, thresholds met |
| Vitest in WebKit, as `gate:test-webkit` | `src/core/codes.ts` | 297 of 297 |
| Production build | `src/` | passes, no warnings |
| Playwright, desktop and mobile | the build, `e2e/` | 142 passed, 74 skipped |

The first run with coverage failed the threshold for functions: two stubs of a test helper were never called. The
helper `import-with-forms.ts` now takes the real format, and the second run passes. WebKit, the build and Playwright
ran before that change, which only unit tests read. This file and the ticket were changed after all runs.

The skipped tests are those of the player in the mobile project, which has none yet. Left out:
`pnpm fixtures:stardict:check`, a developer script whose fixtures did not change.

## Suggested skills for the next session

`code-review`, `review-feedback`, `code-quality`, `debugging`, `tdd`, `svelte-core-bestpractices`,
`playwright-best-practices`, `vitest`.

## Review
- Branch: `feat/mvp`
- Fixed point: `3cff36a`
- Reviewed commit: `55fcfe9`
- Fix decision: Fix all confirmed findings
- Fix commits: `2725c23`
