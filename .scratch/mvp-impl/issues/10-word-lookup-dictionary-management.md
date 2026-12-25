# 10: Word lookup and dictionary management

Source: the MVP specification (docs/specs/mvp.md); the rules cited below are normative, and the specification wins over this ticket.

**What to build:** Clicking a Word now shows its translation: the Translation pop-up has one Tab per enabled dictionary, in the user's Tab order, each showing the articles found for the Word (with the Headword when it differs, and every found part of a split Word) rendered by their StarDict type. The user enables, disables, reorders and removes dictionaries in the dictionary settings, with the removal confirmed inside the row, and can import a dictionary again to replace it. A failed or damaged dictionary is shown on its Tab or row without a Notice, with Retry where it helps.

**Blocked by:** 09: Import StarDict dictionaries

**Status:** ready-for-agent

- [ ] Before a dictionary is used, the `KeyNormalizer` version stored in its `meta` is compared with the app's, and a dictionary whose version differs is imported again before it is used; how it is shown is decided together with version 2 (DICT-13, version check, moved here from 09).
- [ ] Each enabled dictionary (each Tab) is searched with the lookup steps below in order, stopping at the first step that finds anything (DICT-14).
- [ ] Step 1, primary key: the results within the Tab are ordered with a Headword identical to the Word including case first, then other Headwords, then synonyms, then generated forms (DICT-15).
- [ ] Step 2, secondary key: when the primary key misses, the lookup tries the secondary key (DICT-16).
- [ ] Step 3, apostrophe split: when the Word has an apostrophe it is cut at apostrophes and every part of 2 or more letters is looked up as a Word in its own right through all steps; every part found is shown, last part first; Headwords that contain an apostrophe are found at step 1 and never split (DICT-17).
- [ ] Step 4, hyphen split: when the Word has a hyphen the key with hyphens removed is tried first and, when it finds anything, the Tab shows only that and the step stops; otherwise every part of 2 or more letters is looked up and every part found is shown in text order (DICT-18).
- [ ] No lookup step is added for irregular forms or closed compounds, case-variant lookup or per-language suffix stripping: such a Word is found only as a Headword or synonym, otherwise the Tab shows "not found" (DICT-19).
- [ ] The lookup order leaves room for a closed-compound step after the hyphen split (SEAM-7, room for a closed-compound step).
- [ ] When the Worker crashes during a lookup `core` restarts it once before reporting the error; a damaged dictionary file found during lookup is marked on its row in the dictionary settings with "Damaged, import again" (`dict.damaged`, no Notice); the owner-loss part comes in 14 (DICT-20, Worker restart and damaged marking).
- [ ] The pop-up shows one Tab per enabled dictionary, named after its `bookname`, in the Tab order of the App settings, with no language matching; all Tabs are shown and each loads on its own; a Tab without a result is dimmed; the pop-up opens on the first Tab with a result and shows "not found" on every Tab when none has one (POP-10).
- [ ] The pop-up header shows the clicked Word as written in the Cue; when an article was found under a Headword that differs from the Word, the Tab shows that Headword above the article; when the lookup found several parts, the Tab shows every part found, the apostrophe parts last part first and the hyphen parts in text order (POP-11).
- [ ] A Tab whose lookup failed is dimmed like a Tab without a result and shows "Dictionary could not be read" (`dict.not-readable`) with "Retry" (`pop.retry-lookup`), with no Notice; when the dictionary pool is unavailable the pop-up shows the inline error "dictionaries unavailable" (POP-13).
- [ ] Articles are rendered by their StarDict type: `m`, `l`, `t`, `y` as plain text with `t` styled as phonetics; `h`, `g`, `x` as formatted text in a limited subset (bold, italic, colour, paragraphs, lists) with no scripts and no external loads; `k`, `w`, `n` as text with markup removed; `W`, `P`, `r` not shown; links to other words inside an article are plain, non-clickable text (POP-14).
- [ ] When dictionaries are imported but none is enabled, Words stay clickable and the pop-up shows "No dictionary is enabled" and a "Dictionary settings" button that runs `dict.open-settings`, the same command as the "connect a dictionary" button (POP-21).
- [ ] A click on another Word cancels the running lookups through the `AbortSignal` and the cancellation is not reported as an error (POP-8, ARCH-23).
- [ ] The dictionary settings let the user enable or disable each dictionary (`dict.set-enabled`), set its Tab order (`dict.move`) and remove it; every enabled dictionary is searched and a disabled one is not (DICT-25).
- [ ] Enablement and Tab place are stored per dictionary in the App settings and drive the Tabs (STORE-2, enablement and Tab place).
- [ ] Each dictionary row has a "Remove" action with its confirmation inside the row: the button turns into "Confirm remove" (`dict.remove`), with no modal dialog; removing deletes the dictionary's SQLite file and its App settings entry, cancels its running lookups and makes its Tab disappear (DICT-32).
- [ ] Importing a dictionary that is already imported (the same `bookname`, `wordcount` and `idxfilesize`) imports into a new file and, only after success, replaces the old dictionary keeping its enablement and Tab place; on failure the old dictionary stays untouched; "Pick files again" of a damaged dictionary works the same way (DICT-31).
- [ ] Tests at the levels QA-1 requires cover this ticket's rules, every new `platform` implementation passes a contract suite that also checks its fake (QA-2), and test data follows QA-20 and QA-21 (QA-1, QA-2, QA-20, QA-21).
- [ ] The gate as it exists at this point passes (QA-8).
