# 20: A third tab that stays on its first load after an update

Found while the review of ticket 17 was fixed. Under heavy load one test
of `e2e/update-recovery.spec.ts` fails now and then: "reloads an old
version once for newer data, and goes on without saving unless the new
version can take over", at line 171. The third tab has to load twice,
once in the old version and once in the new one. It stayed at one load
for 15 s: `expect.poll(thirdLoads, TAKEOVER).toBe(2)` got `1`. Then
`Tearing down "guard" exceeded the test timeout of 30000ms`, so one of
the pages no longer answered.

How often (8 workers are more than the machine had cores):

- 8 workers: 1 failure in 5 runs of this test beside the other tests of
  the update, 0 in 12 runs beside those of its file, 0 in 10 runs beside
  all of the update, and 1 in 150 runs of this test alone.
- 1 and 2 workers: no failure, neither in repeated runs of the tests of
  the update nor in the whole run of Playwright.

The cause is not known. What is known:

- It is not the loop of ticket 17, in which the tabs reload without end:
  here the tab loads too seldom.
- The details are those of the second failure. The files of the first one
  are gone; its header was the same.
- The page snapshot shows the start screen of the app.
- Not known: whether the failure is older than the fix of the review,
  since which the server of these tests sends scripts with the reporter of
  the guard at their end (`e2e/fixtures/update-server.ts`). A run without
  the reporter was not made. If it fails too, the failure is older; if it
  passes, that shows nothing, as the failure is so rare.

If the app is the cause, a user can be left with a tab that hangs while a
new version takes over (BUILD-13). A failure in CI stops the
gate, and with it the deploy of `main` (QA-8).

**What to build:** The cause is found, and the app or the test is fixed at
the cause: no retry, no longer timeout, and no weaker assertion.

**Blocked by:** None

**Status:** needs-triage

- [ ] The cause is named and shown by a run that fails because of it.
- [ ] The test passes in repeated runs under load.
