# 15: Production deploy, Android smoke suite, release checklist, benchmarks

Source: the MVP specification (docs/specs/mvp.md); the rules cited below are normative, and the specification wins over this ticket.

**What to build:** The public app goes live automatically: when a push to `main` passes the full gate, including an Android emulator smoke suite, CI deploys exactly the tested artifact to the project's own origin, and every branch gets a preview on its own origin. A release checklist covers what automation cannot, and a benchmark suite reports import, lookup and subtitle parsing speed against budgets without blocking the deploy.

**Blocked by:** 11: Inflected forms from Hunspell, 14: Several tabs: dictionary pool ownership and version updates

**Status:** ready-for-agent

- [ ] The app is public, with no access control and no backend; all user data stays on the device (BUILD-1).
- [ ] The app is served from an origin on a domain the project owns (a subdomain of that domain), never from a hosting provider's subdomain, and that origin does not change for the app's whole life; the concrete domain name is not part of the specification (BUILD-2).
- [x] Any static host may be used that serves HTTPS and custom response headers and meets the header requirements of the content security policy and the cache rules (BUILD-3).
- [ ] CI deploys production automatically from `main` after the gate passes, with the exact artifact that passed it; each branch gets a preview on a separate origin where the host supports it, and a preview's data is apart from production (BUILD-22).
- [x] CI runs the full gate on every push and before every production deploy of `main`: format check, linter, dependency-cruiser, the type checks, all four test levels, the production build, end-to-end tests on that build, and the Android emulator smoke suite; any failure blocks the deploy (QA-8, full gate and deploy).
- [x] In CI an Android emulator runs an end-to-end smoke suite in Chrome on the same build through Playwright's Android support, covering: the mobile UI choice, opening a video and an SRT through `<input>`, a dictionary import in the Worker into OPFS and SQLite, a Word click and the bottom sheet, and offline after the first launch (QA-15).
- [x] A release checklist in the repository covers what automation does not: installing and running as an installed app, fullscreen, gestures, and the import speed of a large dictionary on a real device; it states that manual testing on a device during development uses the branch preview over HTTPS with Chrome remote debugging (QA-16).
- [x] The release checklist also covers what emulation could not show in ticket 12, on a real Android phone: the system Back action on the lists and menus of the control panel, the bottom sheet and the dictionary settings, also in fullscreen; selecting text of an article by a long press, after which the finger must not drag the sheet; the feel of the swipes on a Notice and on the sheet; turning the phone with the rotation lock on and off (UI-12, POP-19, ERR-8, PLAY-6).
- [x] A browser benchmark suite measures dictionary import including form expansion, lookup on a Word click, and parsing of a long SRT, on a large synthetic dictionary generated before the run with its size as a parameter and not committed; it runs in CI on Linux and in the Android emulator, publishes a report, does not block the deploy, and its budgets live in configuration and raise a warning when exceeded, with the numbers set from the first measurements (QA-19).
- [x] Tests at the levels QA-1 requires cover this ticket's rules, every new `platform` implementation passes a contract suite that also checks its fake (QA-2), and test data follows QA-20 and QA-21 (QA-1, QA-2, QA-20, QA-21).
- [x] The full gate, including the Android emulator smoke suite, passes (QA-8).
