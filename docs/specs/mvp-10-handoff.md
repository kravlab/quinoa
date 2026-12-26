# Handoff: ticket 10, word lookup and dictionary management

- Branch: `feat/mvp` (one branch for all tickets of the MVP specification)
- Fixed point: `db475d7`
- Specification: `docs/specs/mvp.md`, `mvp-part-2.md` and `mvp-part-3.md` (normative)
- Ticket: `.scratch/mvp-impl/issues/10-word-lookup-dictionary-management.md`
- Earlier handoffs: `docs/specs/mvp-01-handoff.md` to `mvp-09-handoff.md`

## Where things are

| Part | Files |
| --- | --- |
| Lookup steps (DICT-14 to DICT-19, SEAM-7) | `src/core/dictionaries/word-lookup.ts` |
| Reading a stored article (POP-14) | `src/core/dictionaries/stardict/article-contents.ts` |
| DictionaryStore: seam, contract, fake | `src/core/dictionaries/dictionary-store*.ts`, `src/core/testing/fake-dictionary-store.ts` |
| Restart after a crash (DICT-20) | `src/core/dictionaries/restarting-store.ts`, `src/platform/dictionary-worker-client.ts`, `src/platform/worker/is-crash.ts` |
| Dictionaries as Translation sources (DICT-13, DICT-25) | `src/core/dictionaries/dictionary-sources.ts` |
| Enable, move, remove (DICT-25, DICT-32, STORE-2) | `src/core/dictionaries/dictionary-commands.ts`, `dictionary-entries.ts`, `dictionary-list.ts` |
| Replacing (DICT-31) | `src/core/dictionaries/dictionary-replacements.ts`, `dictionary-imports.ts` |
| Pop-up and its Tabs (POP-8, POP-10, POP-13) | `src/core/translation/pop-up.ts`, `pop-up-tabs.ts` |
| Desktop pop-up | `src/ui/desktop/TranslationPopUp.svelte`, `TranslationTabs.svelte`, `TranslationTab.svelte` |
| Articles as a safe tree (POP-14) | `src/ui/shared/articles/` |
| Desktop dictionary settings | `src/ui/desktop/DictionaryRow.svelte`, `MoveButtons.svelte`, `RemoveButton.svelte`, `focus.ts` |
| End-to-end tests | `e2e/dictionary-lookup.spec.ts`, `dictionary-management.spec.ts`, `dictionaries.spec.ts`, `e2e/fixtures/dictionaries.ts` |

No new dependency, no version change, no migration. The SQLite schema, the file version, the `KeyNormalizer` version
and the IndexedDB records are as before.

## Problems found and what was decided

The user decided each of these.

- **Appendix A gave `dict.damaged` no action,** while DICT-31 asks for "Pick files again". It has it now, and
  Appendix A is corrected.
- **DICT-20 did not name a dictionary that is damaged already at the start.** It gets a row "Damaged, import again"
  with "Pick files again" and "Remove", and no Tab; "Unknown dictionary" stands for a name that cannot be read.
  DICT-20 says so now.
- **The Tabs of an open pop-up follow the settings.** A removed or disabled dictionary goes and its lookup is
  cancelled; an enabled one appears and is looked up. This changes "as at the click" of ticket 08 and its test.
- **POP-10 does not name the open Tab when none has a result:** it is the first one.
- **DICT-20 names only lookups.** A removal that a crash ends is also repeated once.
- **Dark article colours could not be read on the dark panel.** They are mixed with white until their contrast is
  4.5:1 (`readable-colour.ts`). Readable colours stay as they are; pure red, blue and gray are lightened too.
- **Before the stored dictionaries were read, the pop-up said "No dictionary is connected".** It now says
  "Looking up…" without a button until then (`DictionariesView.storedKnown`). The specification does not name this
  state.
- **Nothing opens the dictionary settings while a dictionary is enabled,** as the only way is a button of the empty
  pop-up. After the panel is closed or the page reloaded, the user cannot disable, move, remove, add or import again
  until ticket 13 brings the app menu. The user chose to wait for it.

## Decisions made on the way

Lookup:

- The secondary key is asked also when it equals the primary one: `cafe` finds `café` only there. An empty key is
  never asked.
- "Identical" of DICT-15 is a strict comparison of strings. U+02BC counts as a letter for the rule of 2 letters.
- Parts with the same key are looked up once. An article that two different parts lead to appears twice.
- A Word with both an apostrophe and a hyphen may ask some keys twice.

Crash and damage:

- A crash that a repeated search or removal makes good is logged as `app.unexpected-error` without a Notice
  (DICT-20 over ERR-14). An import that a crash ends is not repeated: it is an unexpected error with a Notice.
- When the store does not open again, that lookup fails, and the next one tries again.

Pop-up:

- The focus moves along with the open Tab while the user has not chosen one. The panel takes it when a part goes.
- A chosen Tab that goes and comes back is the chosen one again.
- "No dictionary is enabled" also stands for an enabled dictionary that is damaged at the start or has another
  `KeyNormalizer` version.

Dictionary settings:

- A row damaged at the start has no "Enabled", but has the move buttons, which the user's decision did not name.
- The focus stays with the button of a moved row. After a removal it goes to "Remove" of the next row, else of the one
  before, else to "Add dictionaries". The second click of a double click does not confirm a removal.
- A removal deletes the file first, then the entry. When the deletion fails, the row stays away for this visit, a
  Notice tells it, and the dictionary is back at the next one.

Articles:

- Headings are bold paragraphs, a table row is a paragraph, `pre` keeps its white space, the numbering attributes of
  lists are ignored, lists go 6 levels deep.
- XDXF: `k`, `dtrn`, `mrkd` are bold; `ex`, `abr`, `abbr`, `gr`, `pos` italic; `tr` phonetics; `rref` without `lctn`
  goes whole.
- Only opaque colours are taken over, and nothing else of an attribute.
- Markup with more than 100 open elements, or with open elements × tags above 500,000, shows only its lines of text.

## Differences from the specification

- **DICT-13:** a dictionary whose `KeyNormalizer` version differs is not searched, so it is never used before it is
  imported again. Nothing tells the user yet: the ticket leaves that to version 2.
- **ARCH-17** has one body per article. `Article.contents` is a list, as one StarDict article can have several fields.

## Risks and what to check

- **What counts as a crash:** only a `WebAssembly.RuntimeError` and an `error` event of a started Worker, not a
  `RangeError` of a stack overflow. A trap during an import with a full storage in the log could be told as "not
  enough space" (untested).
- **Replacing (DICT-31).** A page closed between the deletion of the older file and the write of the entry leaves the
  new one last and enabled. With several leftovers without an entry one survives, not provably the newest. Two stored
  ones with one identity that both have entries stay listed. An older file that is damaged at the next start cannot be
  recognized. "Pick files again" of a row damaged at the start replaces a healthy dictionary with the picked identity
  rather than that row (untested).
- **A leftover entry without a file** stays in the App settings.
- **STORE-17:** once a dictionary was stored in this visit, an import does not ask for persistence again, also after the
  last dictionary was removed.
- **`readable-colour.ts` holds the ground as a constant,** the `--panel` of the desktop UI. The mobile UI needs a test
  like the one in `translation-pop-up-looks.test.ts` for its own panel.
- **Limits of articles:** phonetic codes of PowerWord (`&X{…}`), tables and `<ref>` of MediaWiki are not handled;
  links of XDXF that stand together run into each other; the limit against tangled markup counts tags, so a crafted
  article could get past it. The rules of MediaWiki were not checked against its documentation.
- **A dimmed Tab says nothing more to a screen reader** before it is opened. "Confirm remove" has no warning colour.
- **Safari's lack of focus on a clicked button** was only imitated in Chrome.
- **The crash of the end-to-end test** is a real uncaught WebAssembly trap in the production Worker, but not one
  inside SQLite.
- **Statements of older handoffs that no longer hold:** ticket 08, the empty registry of sources and "adds no Tab";
  ticket 09, "adds a second row", "until ticket 10 brings the lookup", and that nothing compares the version.

**Not tested:** `openTab` naming a Tab that has gone; "Remove" and the move buttons pressed on a row damaged at the
start; the focus in another row while a replacement reorders the list; Escape with a pending confirmation; an import
that ends before the stored dictionaries are known, as the pop-up shows it.

**Tests not seen failing first.** Most tests were seen failing, before the code or with a temporary mutation. These
were not:

- App: a dictionary enabled again gets its Tab back in its place; a stored disabled row; `dict.move` before the
  settings are read and past the end; a damaged row has no Tab and gets an entry at the end; the repeated removal and
  its second crash; another `bookname`; no await before the file dialog; that `storedKnown` comes last.
- Articles: some texts of links and unknown elements of `h` and `x`; `<template>`; other properties of `style`; `<li>`
  without a list; looks that go on over paragraphs; no space between runs; several contents one below another;
  `rgb(255, 128, 0)` and `rgb(132, 132, 132)` staying unchanged; navy and dark green on the real panel. No test was
  seen failing for a change of `--panel` itself.
- Desktop: the focus on "Move up"; "does nothing" at the ends; the contrast of the new texts; the focus that stays in
  the pop-up when "Looking up…" goes.
- End to end: the second Tab, its article and "Not found"; the text of the HTML article; the article after the crash,
  the end of the old Worker and the missing alert; `aria-pressed`, `aria-disabled` and the last article of the reorder
  scenario; the steps after "Dictionary settings"; the row count, the new text and the reload of the repeated import;
  the Tabs after a reload in the two changed scenarios.

## Checks

The task changed `src/`, `e2e/`, the specification and the ticket. The steps of `pnpm gate` were run one by one on the
finished code:

| Check | Changed input | Result |
| --- | --- | --- |
| Prettier | all changed files that it formats | clean |
| ESLint | all changed `.ts` and `.svelte` files | clean |
| dependency-cruiser | `src/` | clean, 567 modules |
| Type checks: core, worker, app, scripts, e2e | `src/`, `e2e/` | clean |
| Vitest with coverage, as `gate:test` | `src/` | 2975 of 2975, thresholds met |
| Vitest in WebKit, as `gate:test-webkit` | `src/core/observable.ts`, `codes.ts`, `commands.ts` | 297 of 297 |
| Production build | `src/` | passes |
| Playwright, desktop and mobile | the build, `e2e/` | 140 passed, 72 skipped |

The first Playwright run failed in the scenario of the second page in `e2e/dictionaries.spec.ts`: it opened the
settings through "Connect a dictionary" while the store was held back, a button that "Looking up…" has replaced. The
scenario now waits in the pop-up, and the whole suite passes. The message in the settings of that page, and that "Add
dictionaries" goes, are covered by `src/ui/desktop/dictionaries-unavailable.test.ts` only.

The skipped tests are those of the player in the mobile project, which has none yet. The coverage report shows 0 % for
the code of the Worker, although the pool tests run it. This file and the ticket were changed after these runs.

Left out: the Svelte autofixer, which would have been fetched from the network (svelte-check is clean), and
`pnpm fixtures:stardict:check`, a developer script whose fixtures did not change.

## Suggested skills for the next session

`code-review`, `review-feedback`, `code-quality`, `debugging`, `tdd`, `svelte-core-bestpractices`,
`playwright-best-practices`, `vitest`.

## Review
- Branch: `feat/mvp`
- Fixed point: `db475d7`
- Reviewed commit: `ed09e52`
- Fix decision: Fix all confirmed findings
- Fix commits: `0308407`
