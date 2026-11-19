# Testing strategy for the MVP

Type: grilling
Status: resolved

## Question

How is the MVP tested: which levels of tests cover `core`, `platform`, and the desktop and mobile UIs of [Architecture seams for requirements beyond the MVP](09-architecture-seams.md), with which tools on the Vite stack, how behavior in Chromium on Linux and Android is checked (including the Worker, IndexedDB, OPFS, and SQLite parts), and which test data (SRT files, small StarDict dictionaries) the tests use and where it comes from?

Input from [Subtitle text encodings in the MVP](15-subtitle-text-encodings.md): a set of SRT fixtures in the main encodings, run in Chromium and WebKit, must check both the automatic choice and the decoding. The encodings are UTF-8 and UTF-16 with and without a BOM, windows-1250, windows-1251, windows-1252, KOI8-R, Shift_JIS, GBK, Big5 and EUC-KR. Two facts are still unverified: that Chromium decodes every WHATWG encoding, and how accurate `chardet` is on short SRT files.

Input from [Error messages in the MVP](17-mvp-error-messages.md): check what `canPlayType` answers and which `<video>` errors come for unsupported formats in Chromium and Safari; success of opening a video is detected by metadata, which the tests have to confirm.

Input from [Build, hosting and installation of the PWA](18-build-hosting-installation.md): decide which checks CI runs before it deploys `main` to production, and how the app is tried on an Android device during development (a branch preview on its own HTTPS origin, or another way). The first build must also confirm what that ticket could not verify: the CSP directive set that sqlite-wasm and the Workers need, Vite `worker.format: 'es'` and `optimizeDeps.exclude` for `@sqlite.org/sqlite-wasm`, and that lazy UI chunks, the Worker bundle and `sqlite3.wasm` land in the precache manifest; and test the update flow (Reload Notice, old tabs on `versionchange`, `blocked` and `vite:preloadError`).

## Answer

The MVP is tested on four levels, with Vitest for the first three and Playwright Test for end-to-end tests on the production build. Branded Chrome is the main browser, with a WebKit subset for the browser-dependent checks. An Android emulator smoke suite is part of the gate, and all fixtures are the project's own data. Decided in a grilling session. Facts came from subagents reading primary sources (Vitest and Playwright docs and releases, the WHATWG Encoding and HTML standards, WPT results, the npm and PyPI registries, the Node.js docs, the hunspell, pyglossary and android-emulator-runner repositories, the FSF GPL FAQ) and from local checks run by a subagent. The session itself did not re-check them.

- Browsers:
  - Every browser test runs in Chrome.
  - WebKit (Playwright WebKit on Linux) additionally runs only the browser-dependent checks:
    - SRT decoding and automatic encoding choice from [Subtitle text encodings in the MVP](15-subtitle-text-encodings.md);
    - `canPlayType` answers and `<video>` errors from [Error messages in the MVP](17-mvp-error-messages.md).
  - Playwright documents that WebKit on Linux is not branded Safari, so the WebKit runs are an early warning for the stack, not a check of iOS.
- Levels:
  1. `core`: unit tests in Node for every function. `core` has no DOM or Web API, so only seam interfaces need fakes. Timer-driven behavior (the 5 s save, the 6 s Notice hide, the 3 s `blocked` wait) is tested with controlled clocks.
     - Superseded by [Globals allowed in core](23-core-allowed-globals.md): the 6 s Notice hide is a UI timer, as in [Error messages in the MVP](17-mvp-error-messages.md), and is tested in the UI component tests; `core` tests the 5 s save and the 3 s `blocked` wait with a fake `Clock`.
  2. `platform`: integration tests in a real browser with no mocks of Web APIs. They use real Workers, IndexedDB, OPFS, sqlite-wasm, `TextDecoder` and `<video>`. Each implementation runs a contract suite for its `core` interface, and the same suite checks the fakes the unit tests use.
  3. Desktop and mobile UIs: Svelte component tests in a browser, with the real `core` and a fake `platform`.
  4. End to end: tests on the built production app with its service worker. They cover the main scenarios, CSP, precache, offline, the update flow and several tabs.
- Tools: everything is installed through pnpm.
  - Vitest 5 with one config of `projects`: `core` in Node; `platform` and `ui` in Browser Mode through `@vitest/browser-playwright`. WebKit is its own project and holds only the subset above. Components are rendered with `vitest-browser-svelte`.
  - Playwright Test for end-to-end tests in Chrome. Playwright's service worker API exists only for Chromium.
  - Unverified: Vitest Browser Mode running a Worker with OPFS and sqlite-wasm. The first setup confirms it. If it fails, the `platform` tests move to Playwright Test.
- Chrome build:
  - CI runs Playwright's `chrome` channel (branded Google Chrome stable), so the codecs match what users have. The channel is configurable, and the bundled Chromium is allowed locally.
  - Playwright documents that the bundled Chromium lacks proprietary codecs. A subagent's local check contradicted that for one build, so a test pins the expected `canPlayType` answers and the playback of every video fixture.
- CI gate on every push and before every production deploy of `main`, as asked by [Build, hosting and installation of the PWA](18-build-hosting-installation.md). Any failure blocks the deploy.
  - The gate runs these checks:
    - format check;
    - linter with the layer boundary rule;
    - TypeScript and Svelte type checks;
    - all four levels;
    - the production build;
    - end-to-end tests on that build;
    - the Android emulator smoke suite.
  - Production receives the exact artifact that passed the end-to-end tests, with no rebuild.
  - The tools for formatting, linting and boundaries are chosen in [Code quality tooling for the MVP](22-code-quality-tooling.md).
- Coverage:
  - `core` coverage gates the deploy, at 100% of functions and 90% of branches.
  - `platform` coverage is reported only, because browser coverage of Workers and WASM may be incomplete.
  - UI and end-to-end tests are not measured.
  - The thresholds live in configuration.
- Checks left to the first build by [Build, hosting and installation of the PWA](18-build-hosting-installation.md) become permanent automated checks:
  - End-to-end tests run against a test server that sends the production headers from the same header file in the repository: CSP on pages and Workers, `Cache-Control`, `application/wasm`. A test fails on any `securitypolicyviolation` event and on any console error.
  - The build fails when an output file is missing from the precache.
  - An end-to-end test checks that after the first launch both UIs, the Worker and a dictionary work offline.
  - The Vite settings (`worker.format: 'es'`, `optimizeDeps.exclude` for `@sqlite.org/sqlite-wasm`) count as confirmed when these checks pass.
- Update flow: CI builds two versions, A and B.
  - B has a different build version and a higher IndexedDB schema version.
  - The test server serves A while a test opens one or two tabs, then switches to B. The test checks:
    - the Reload Notice;
    - an old tab on `versionchange` saving, closing and reloading;
    - `blocked` showing "Close other Quinoa windows" after 3 s;
    - `VersionError`.
  - `vite:preloadError` is caused by removing A's chunks from the server before a lazy UI load.
- Mobile UI: end-to-end tests in Chrome on Linux run in two projects.
  - Desktop covers mouse, keyboard, fullscreen, and the Cue and Z/X keys.
  - Mobile emulates touch and a mobile viewport: the bottom sheet, the Cue panel buttons, `<input>` for files.
  - Scenarios are shared where behavior is shared and separate where the UIs differ.
  - A separate test checks the automatic UI choice and the Auto/Desktop/Mobile setting.
  - Unverified: that Playwright emulates `pointer: coarse`. If it does not, the mobile project picks the UI through the setting.
- Android:
  - Automated: in CI, an Android emulator (android-emulator-runner) runs an end-to-end smoke suite in Chrome on the same build, driven by Playwright's experimental `_android`. The suite covers:
    - the mobile UI choice;
    - opening a video and an SRT through `<input>`;
    - a dictionary import in the Worker into OPFS and SQLite;
    - a Word click and the bottom sheet;
    - offline after the first launch.
  - The smoke suite is part of the gate. The first setup confirms how the emulator reaches the build in a secure context. If the experimental mode proves unusable, the question returns to the map.
  - Manual, on a real device during development: the branch preview on its own HTTPS origin, debugged through Chrome DevTools remote debugging.
  - Before a release, a checklist in the repository covers what automation does not:
    - installing and running as an installed app;
    - fullscreen;
    - gestures;
    - import speed of a large dictionary on the device.
- Isolation:
  - In Vitest Browser Mode, storage is shared between test files. Each `platform` test therefore uses its own IndexedDB database name, OPFS directory and sahpool pool name, and removes them afterwards. These names are parameters of the implementations, with the app's values as defaults, not test-only code.
  - Test files that hold the pool run one after another, since `opfs-sahpool` allows one owner per origin.
  - Each end-to-end test gets a fresh browser context. OPFS in WebKit needs a persistent context.
  - Multi-tab behavior is tested end to end with two pages of one context: pool owner election through a Web Lock, proxying to the owner, re-election when the owner tab closes, and last writer wins.
- Performance:
  - A benchmark suite in the browser measures:
    - dictionary import, including Hunspell form expansion;
    - lookup on a Word click;
    - parsing of a long SRT.
  - It runs on a large synthetic dictionary built by the fixture generator before the run. The size is a parameter, and the dictionary is not committed.
  - It runs in CI on Linux and in the Android emulator. It publishes a report and does not block the deploy.
  - Budgets live in configuration, and exceeding one raises a warning. The numbers are set from the first measurements.
  - Measurement on a real device is a checklist item.
- Test data: only the project's own data. Nothing third-party is committed, since Quinoa has no license yet and film subtitles are usually copyrighted.
  - Fixture generator scripts:
    - are written in TypeScript and run directly by Node with built-in type stripping, which is stable since Node 24.12. That allows erasable syntax only, so the type check uses `erasableSyntaxOnly`;
    - are started through `pnpm run`, with the minimum Node version set in `package.json` `engines`;
    - never import application code.
  - SRT:
    - Sources are UTF-8 texts written for the project in the languages of each encoding: Czech and Polish, Russian, French and German, Japanese, Simplified and Traditional Chinese, Korean. Each text comes in two lengths, short (1-3 Cues) and ordinary (hundreds of Cues).
    - The generator encodes them with the dev dependency `iconv-lite` (MIT) into every encoding listed in the Question, with and without a BOM where one applies, and the bytes are committed.
    - `iconv-lite` differs from WHATWG in the user-defined areas of Shift_JIS, EUC-KR and GBK and in the Big5 extension rows. The texts therefore use ordinary characters of the standard rows, and the generator decodes each written file with `TextDecoder(label, {fatal: true})`, failing on any difference from the source.
    - Fixtures for broken files, Word rules, and Frame rate correction and Subtitle offset edges are written by hand.
  - Encoding tests:
    - Decoding with an explicit encoding and the policy steps (BOM, strict UTF-8, the `windows-1252` fallback, NFC, the U+FFFD warning) are strict pass/fail tests in Chrome and WebKit.
    - Automatic choice through `chardet` is strict on ordinary-length files.
    - On short files, an expected-results table in the repository records the known misdetections. The test fails on any difference from the table, including an improvement.
    - A test checks that the Encoding menu re-decodes a misdetected track into the right text.
    - This answers the open question on `chardet` accuracy. WPT shows `textdecoder-labels` passing fully on Chrome and Safari, and the fixtures confirm every listed encoding in both engines.
  - Video:
    - Tiny synthetic files are generated with ffmpeg from a test source. The script and its output are committed, so CI does not depend on the runner's ffmpeg build.
    - The set: H.264/AAC mp4, VP9/Opus webm, an unsupported codec (HEVC), a truncated file, and a non-video file named `.mp4`. Together they test `canPlayType`, `MediaError`, and success detected by metadata.
    - A clip of a few seconds with a visible timecode serves subtitle timing.
  - StarDict:
    - The source is a headword list with definitions and synonyms written for the project. It includes the examples of [Dictionary key normalization](14-dictionary-key-normalization.md) and [Clickable subtitle behavior in the MVP](05-clickable-subtitles-behavior.md).
    - An own generator, independent of the importer, writes `.ifo`, `.idx`, `.dict`, `.syn` and `.dict.dz`, with 64-bit offsets and several `sametypesequence` values. Its output is committed.
    - Broken dictionaries are made by editing bytes: a missing file, a truncated `.idx`, a wrong `wordcount`.
    - Cross-check with pyglossary (GPL-3.0), a developer tool run through `uv tool run` by one script when the fixture sources change. It is not a project dependency and does not run in CI. It works in both directions:
      - it writes one committed fixture from the project's source, which the importer must read;
      - it reads the generator's files back into text, which must equal the source.
    - The FSF GPL FAQ says the output of a GPL program generally takes the status of its input.
    - `python-idzip` (MIT) cross-checks `.dict.dz`. Whether pyglossary needs an external `dictzip` (GPL) is found out on first use.
  - Hunspell:
    - The `tests/` files of the hunspell repository (tri-licensed MPL 1.1/GPL 2.0/LGPL 2.1) are not committed.
    - A script downloads them from a pinned commit, checks a checksum, and stores them in an ignored cache (the runner cache in CI).
    - The suite compares the project's affix expansion with `.good` and `.wrong` for the configured list of files covering the supported features, including `FLAG UTF-8`, `CIRCUMFIX`, `FULLSTRIP` and `COMPLEXPREFIXES` from [Inflected forms and Hunspell data in the browser](13-inflected-forms-hunspell.md).
    - Small `.aff` and `.dic` files written for the project cover each feature in the repository.
  - Any test data that [Irregular forms and compounds](21-irregular-forms-compounds.md) adds follows the same rules.
