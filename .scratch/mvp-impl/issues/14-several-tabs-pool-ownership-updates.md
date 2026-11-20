# 14: Several tabs: dictionary pool ownership and version updates

Source: the MVP specification (docs/specs/mvp.md); the rules cited below are normative, and the specification wins over this ticket.

**What to build:** The user can keep several Quinoa tabs open: dictionaries work in all of them, with one tab's Worker owning the storage pool and the others using it, and another tab taking over when the owner closes. When a new version is released, an old tab shows a Reload Notice that saves the state and reloads, and old tabs reload by themselves when the new version takes over or the database is upgraded. If another window blocks the database upgrade, the user is asked to close other Quinoa windows after 3 s.

**Blocked by:** 13: App menu, Settings, About, offline and installation

**Status:** ready-for-agent

- [ ] With several tabs of the app exactly one tab's Worker owns the pool, chosen through a Web Lock, and the other tabs proxy their dictionary calls to the owner's Worker; when the owner tab closes a new owner is chosen through the same lock (DICT-2).
- [ ] When the pool owner is lost `core` chooses a new owner before reporting the lookup error of POP-13 (DICT-20, owner loss part).
- [ ] Each Playback session writes the whole Video state record and the last writer wins across tabs; an open session does not pick up another tab's changes; App settings work the same way (STORE-12, multi-tab).
- [ ] The service worker registers with `registerType: 'prompt'` (BUILD-10).
- [ ] The app checks for a new version only at launch, through the browser's own check on navigation, with no periodic `registration.update()` (BUILD-11).
- [ ] When a new version is installed and waiting, the app shows the Notice "new version available" (`build.new-version`) with a Reload action and no auto-hide; when a video is open the Notice says that the video will have to be picked again (BUILD-12, ERR-20).
- [ ] Reload saves the tab's Video state and activates the waiting service worker; every tab saves its state and reloads on `controllerchange` (BUILD-13).
- [ ] An old tab that gets `versionchange` from IndexedDB saves its Video state, closes its connection and reloads at once (BUILD-14).
- [ ] `VersionError` in an old tab and `vite:preloadError` each reload the tab (BUILD-15).
- [ ] When the new version's IndexedDB `open()` gets `blocked`, the storage implementation in `platform` reports `blocked`, and `core` waits 3 s through `Clock` and then queues the Notice "close other windows" (`build.close-other-windows`, text "Close other Quinoa windows"), unless `opened` was reported first; the Notice has no auto-hide and hides itself once `opened` is reported (BUILD-16, ERR-20).
- [ ] The 3 s `blocked` wait is tested with a fake `Clock` that advances `now()` and timers together (QA-3, 3 s blocked wait part).
- [ ] The update flow is tested end to end with two builds A and B, B with a different build version and a higher IndexedDB schema version: the server serves A while one or two tabs open, then B; the test checks the Reload Notice, an old tab on `versionchange`, `blocked` showing "Close other Quinoa windows" after 3 s, and `VersionError`; `vite:preloadError` is caused by removing A's chunks before a lazy UI load (QA-12).
- [ ] Multi-tab behaviour is tested end to end with two pages of one context: pool owner election, proxying to the owner, re-election when the owner tab closes, and last writer wins (QA-18).
- [ ] Tests at the levels QA-1 requires cover this ticket's rules, every new `platform` implementation passes a contract suite that also checks its fake (QA-2), and test data follows QA-20 and QA-21 (QA-1, QA-2, QA-20, QA-21).
- [ ] The gate as it exists at this point passes (QA-8).
