# Handoff: tests of `core` that run out of time on a loaded machine

- Branch: `fix/core-test-timeout`
- Fixed point: `529a534`
- Specification and ticket: none. The failure was found in the CI run 53077403996 of `main`, in the first attempt, which kept
  the version from being deployed until the second one.
- Earlier handoffs: `docs/specs/mvp-17-handoff.md` ("Two timeouts"), `docs/specs/mvp-11-handoff.md` (the forms)

## The problem

"are found although the entries after them have few" in `src/core/dictionaries/import-dictionary-forms.test.ts` took 5158 ms,
over the default limit of 5000 ms.

1. The run was slower than others: 258 s for all tests, and 192 to 231 s in the six gate runs before it.
2. The same test took 2.0 to 3.2 s in those six.
3. The tests of too many forms make some 100,000 forms each, as DICT-29 sets the limits. That is about 1 s of computing on an
   idle machine, and up to 5 s in CI.
4. About a quarter of that second was waste: `FakeDictionaryFile.articlesOf` looked through the terms of all articles, the
   forms among them, once for every entry of the `.dic`.
5. The project `core` had the default limit, which leaves no room for this. `tooling` has 30 s for the same reason.

In the run that failed, 8 tests of `core` in 3 files took from 4.1 to 5.2 s. The others are in `fake-dictionary-store.test.ts`
and `case-folding.test.ts`.

## The fix

- `testTimeout: 30_000` for the project `core` in `vitest.config.ts`.
- `FakeDictionaryFile` keeps the articles by the key of their Headword, so that `articlesOf` looks nothing through.
- No code of the app has changed.

Measured with one script on the same import, three runs each: 984 to 1073 ms before, and 593 to 749 ms with an index, but for
one run of 955 ms.

Not chosen:

- Only the index: a run as slow as that of mvp-17 (7.5 s) would still come near 5 s.
- The longer limit only for the tests of DICT-29: `fake-dictionary-store.test.ts` runs tests of too many forms as well, so the
  limit would have to be repeated in each such file, and the next slow test would need it again.
- Lower limits of DICT-29 for the tests: a parameter in the code of the app for tests alone.

## What the reviewer should check

- A test of `core` that hangs is now reported after 30 s, not after 5 s. This does not hold for a test that sets its own limit,
  such as the 1 s of some tests in `fake-dictionary-store.test.ts`.
- `fake-dictionary-file.test.ts` covers the order of `articlesOf` and that it gives an article once. What it gives is also
  covered by "lead to every article of the Headword" and "are not made of an entry that only a synonym equals". No mutation was
  tried to show that those two fail without it.

## Checks

| Check | Input that changed | Result |
| --- | --- | --- |
| Vitest `core`, all files | `vitest.config.ts`, the fake | 182 files passed; the Hunspell suite after its files were downloaded |
| `vitest related` for `ui`, `platform`, `platform-pool` | the fake | 113 files, 1057 tests passed |
| `prettier --check`, `eslint` on the changed files | both | clean |
| `tsc` for `core` and `scripts`, `svelte-check` | the fake, `vitest.config.ts` | clean |
| `depcruise --config .dependency-cruiser.js src scripts benchmarks` | the fake | no violations |

The tests of too many forms took 0.65 to 0.92 s in the run of `core`, next to the browser tests.

Left out, as nothing they read has changed: the type checks of `worker` and `e2e`, `platform-webkit`, `tooling`, `vite build`,
Playwright and the smoke test on Android. Coverage was not measured here; the gate in CI does that.

## Suggested skills

`code-review` with `review-feedback`, `code-quality` and `investigation`; for fixes `tdd`, `debugging`, `dev-workflow`,
`git-workflow` and `vitest`.

## Review

- Branch: `fix/core-test-timeout`
- Fixed point: `529a534`
- Reviewed commit: `cc5dc87`
- Fix decision: Fix all confirmed findings
- Fix commits: `9175e5f`

All 5 findings (on standards, and on the intent stated here, as there is no specification) were confirmed and fixed; none
was rejected.

The checks of the table above passed again on the fixes, now with 183 files of `core`. `tooling` ran too, as its time limit
comes from the new constant: 30 files, 382 tests passed. The other checks were left out for the same reason as above.
