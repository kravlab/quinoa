# 18: Retries when the Hunspell test files download

Found after the review of ticket 15. The gate downloads the Hunspell
tests with `scripts/hunspell-tests.ts`. In one CI run the server
answered `affixes.dic` with HTTP status 503, and the whole gate failed
before any test ran. The script gives up at the first bad answer.

**What to build:** The script tries a download again, a limited number
of times with a pause, when the server fails for a moment: a 5xx or 429
status, or a lost connection. Any other status and a wrong SHA-256 fail
at once, as now.

**Blocked by:** None

**Status:** ready-for-agent

- [ ] A 503 followed by a good answer gives the file, and the run passes.
- [ ] When every try fails, the run fails and names the file and the
      last status or error.
- [ ] A 404 and a wrong SHA-256 are not tried again.
- [ ] The rules are covered by tests without a network and without real
      pauses.
