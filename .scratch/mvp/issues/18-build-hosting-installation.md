# Build, hosting and installation of the PWA

Type: grilling
Status: resolved
Blocked by: 12

## Question

How is the MVP built, hosted and installed on Linux and Android: the origin and the hosting, the response headers (COOP/COEP if the engine from [SQLite engine for dictionaries in the browser](12-sqlite-wasm-engine.md) needs them), the service worker and what works offline, how a new version reaches installed apps, the manifest and the install prompt?

## Answer

The MVP is a static build served publicly from a stable origin on a domain of its own, cached whole by a generated service worker so it runs offline, updated only when the user presses Reload, and installed through an in-app Install button. Decided in a grilling session; facts came from subagents reading primary sources (WHATWG Storage and HTML, W3C Service Workers, MDN and browser-compat-data, web.dev and Chrome docs, provider docs, npm and the package sources) and are not re-checked by the session itself.

- Audience: public, with no access control. The app is static with no backend, and all data (videos, SRT, dictionaries) stays on the user's device.
- Origin: a domain the project owns (a subdomain such as `app.example.com`), never a hosting provider's subdomain. IndexedDB, OPFS, Cache Storage, the service worker and the `persist()` grant are bound to the origin and cannot be moved to another one, and Chrome's PWA origin migration moves only the installation and only within one eTLD+1; so changing the origin would lose every user's imported dictionaries and Video states. The provider can change without changing the origin. The concrete domain name is not part of the specification.
- Hosting provider: not fixed. Any static host that meets these requirements:
  - HTTPS (service workers, OPFS and `navigator.storage` need a secure context; `localhost` counts during development);
  - custom response headers, because a `<meta>` CSP protects only the document, while dedicated Workers and the service worker take their CSP from their own response headers;
  - a `Content-Security-Policy` header on HTML, Worker scripts and the service worker script: `default-src 'self'`, `script-src 'self' 'wasm-unsafe-eval'` (WebAssembly is blocked under a CSP without it), `worker-src 'self'`, `connect-src 'self'`; the exact directive set is checked on the first build, since no source states what sqlite-wasm needs;
  - `Cache-Control: no-cache` for HTML, the service worker script and the manifest;
  - `Content-Type: application/wasm` for `.wasm` (`WebAssembly.instantiateStreaming` rejects any other type; sqlite-wasm then falls back to ArrayBuffer instantiation with console errors);
  - no COOP/COEP, since `opfs-sahpool` needs none ([SQLite engine for dictionaries in the browser](12-sqlite-wasm-engine.md)).
- Requests: only to the app's own origin. No analytics, no error reporting service, no CDN; fonts, icons and libraries are bundled. The CSP above enforces this.
- Offline: after the first visit the whole app works with no network: both UIs, all Workers, `sqlite3.wasm`, fonts, icons and the manifest. A network feature added later fails with a typed error code without breaking the rest.
- Service worker: `vite-plugin-pwa` (MIT, on Workbox 7) with the `generateSW` strategy and no runtime caches. `globPatterns` is set explicitly (js, css, html, wasm, fonts, icons, manifest), and the build fails when an output file is left out of the precache (the default is only a warning, and files over `maximumFileSizeToCacheInBytes`, 2 MiB by default, are skipped; `sqlite3.wasm` is about 859 KiB).
- Updates: `registerType: 'prompt'`.
  - When a new version is installed and waiting, the app shows a Notice "New version available" with a Reload button, with no auto-hide. When a video is open, the Notice says the video will have to be picked again: the MVP stores no file handles on any platform ([MVP persistence model](16-mvp-persistence-model.md)), so after a reload the user opens the file again and its Video state is restored by the Video fingerprint.
  - Reload: the tab saves its Video state and activates the waiting service worker; every tab saves its state and reloads on `controllerchange`.
  - The app checks for a new version only at launch, through the browser's own check on navigation; there is no periodic `registration.update()`.
- Old tabs after an update:
  - On `versionchange` from IndexedDB an old tab saves its Video state, closes its connection and reloads at once.
  - A new version whose `open()` gets `blocked` waits, and after 3 s shows a Notice "Close other Quinoa windows".
  - `VersionError` in an old tab and `vite:preloadError` (a lazy chunk of the old version no longer exists) both reload the tab.
- Manifest, fixed from the first release and never changed afterwards:
  - the app at the root of the origin, `id`, `start_url` and `scope` all `/`; Chrome tells installed apps apart by `id`;
  - one manifest file at a constant path with no hash in its name, since renaming or moving it can stop manifest updates on Android;
  - `name` and `short_name` "Quinoa"; icons 192, 512 and a maskable 512;
  - `display: standalone`; no `orientation`; the player's fullscreen stays the Fullscreen API button of [Player feature scope of the MVP](06-mvp-player-scope.md);
  - `theme_color` and `background_color` follow the UI theme and are decided with the visual design.
- Installation:
  - The browser's own install prompt is suppressed (`beforeinstallprompt` with `preventDefault()`); an Install button in the app menu and in the "storage not persisted" warning of the dictionary settings ([Error messages in the MVP](17-mvp-error-messages.md)) calls `prompt()` on the stored event.
  - The button is shown only after `beforeinstallprompt` has fired, so it is hidden in an installed app and in browsers without the event (Safari, Firefox). No install invitation appears on its own.
  - After `appinstalled` the app requests `persist()` again; installation is one of Chrome's heuristics for granting it, not a guarantee.
  - Chrome Android with Google Mobile Services installs a WebAPK; Linux installs through Chrome desktop.
  - Manifest `file_handlers` is not in the MVP (desktop Chromium only, not Android, and every change resets the user's permission); see Out of scope on the map.
- Build and deploy:
  - `vite build` produces a fully static directory: the app, the service worker, the manifest and the header configuration of the chosen host.
  - Production deploys automatically from `main` through CI after the checks decided by [MVP testing strategy](20-mvp-testing-strategy.md); each branch gets a preview on a separate origin where the host supports it, with its own data apart from production.
  - The build version (commit hash) is shown in About and logged to the console.
- To check on the first build (inferred by the subagents, not stated by any source): Vite `worker.format: 'es'` for the dictionary Worker (sqlite-wasm finds its wasm through `new URL('sqlite3.wasm', import.meta.url)`), whether `optimizeDeps.exclude` for `@sqlite.org/sqlite-wasm` is needed, and that lazy UI chunks and the Worker bundle land in the precache manifest.
- Testing the app on an Android device during development belongs to [MVP testing strategy](20-mvp-testing-strategy.md).
