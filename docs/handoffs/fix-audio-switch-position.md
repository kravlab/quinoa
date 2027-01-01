# Handoff: the test of an Audio track switch that failed by chance

- Branch: `fix/audio-switch-position`
- Fixed point: `5e0d1d7`
- Specification and ticket: none. The failure was found in the CI run 53058212647 of `main`, in the first attempt.
- Earlier handoff: `.scratch/audio-tracks/spec-handoff.md`, of the work that brought the test

## The problem

The contract test "reports no other state until the Audio track is in place" failed once:
`expected 510.163 to be greater than or equal to 510.16399999999993`.

1. The position after the switch was 1 µs before the one held.
2. `HeldPlayback.restore` seeks to the held position, and Chrome cuts the time it is given to whole microseconds.
3. A time in seconds such as 0.510164 is a little less than that as a floating-point number, so the cut takes a whole
   microsecond off.
4. The test allowed nothing before the held position. PLAY-7 makes up for the same round trip through seconds by seeking
   1 ms past the start of a Cue, but sets no tolerance for a switch.

Measured in Chrome 159 by seeking back to positions that it had reported while playing: 15 of 679 came back earlier, by 1 µs.
In another run of 380 positions, 6 came back earlier, by up to 2 µs. That Chrome cuts the time is concluded from these
numbers, not read in its source.

## The fix

- `ROUNDING_MS` (1 ms) in `src/core/player-engine-harness.contract.ts` says how far before the position an engine may be.
  The contract test that failed uses it.
- A new test in `src/platform/video-element-engine.switch.test.ts` switches at 510.164 ms. With the old comparison it failed in
  every run, with the message of CI.
- No code of the app has changed.

Not chosen: to seek 1.5 µs later. None of the 679 positions came back earlier then, but it depends on how this version of Chrome
rounds. Half a microsecond is not enough: 11 of 679 still came back earlier.

## What the reviewer should check

- The new test is in `platform` and not in the contract, as the rounding is a matter of the browser.
- `seekTo` is rounded in the same way: 1001 ms is reported as 1000.999 ms. A search of the tests in `src` for
  `toBeGreaterThanOrEqual` and `toBeLessThanOrEqual` on times found no other one that this can break; other kinds of
  assertions were not searched.

## Checks

| Check | Result |
| --- | --- |
| The tests of the switch, 100 runs in four parallel streams | 100 of 100 passed, 38 tests in each |
| `vitest related` with the changed files, without `platform-webkit` | 3 files, 134 tests passed |
| `prettier --check` and `eslint` on the changed files | clean |
| `svelte-check` | no errors, no warnings |
| `depcruise --config .dependency-cruiser.js src scripts benchmarks` | no violations |

Left out, as nothing they read has changed: the type checks of `core` (it leaves contract files out), `worker`, `scripts` and
`e2e`; the project `platform-webkit`; `vite build`; Playwright; `gate:hunspell-tests`; and the smoke test on Android.

## Suggested skills

`code-review` with `review-feedback`, `code-quality` and `investigation`; for fixes `tdd`, `debugging`, `dev-workflow`,
`git-workflow` and `vitest`.

## Review

- Branch: `fix/audio-switch-position`
- Fixed point: `5e0d1d7`
- Reviewed commit: `4aad62f`
- Fix decision: Fix all confirmed findings but the split of a contract file
- Fix commits: `e51de15`

All 6 findings (4 on standards, 2 on the intent stated here, as there is no specification) were confirmed; none was
rejected. Five are fixed.

Not fixed, by decision of the user: `src/core/player-engine-audio-tracks.contract.ts` has 294 lines, near the soft limit of
300. Split it before it grows further.

The new test now also requires that the browser rounds the position. It fails when Chrome no longer does, and then
`ROUNDING_MS` may no longer be needed.
