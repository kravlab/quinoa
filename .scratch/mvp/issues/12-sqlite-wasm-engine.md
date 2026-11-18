# SQLite engine for dictionaries in the browser

Type: research
Status: resolved

## Question

Which SQLite build for the browser should hold the imported dictionaries of [StarDict format, parsers, and a fast lookup representation](04-stardict-format.md), opened only from a Worker as decided in [Architecture seams for requirements beyond the MVP](09-architecture-seams.md), in Chromium and in Safari on iOS? Compare the official SQLite WASM build with its `opfs` VFS (needs COOP/COEP headers) and its `opfs-sahpool` VFS (one connection), wa-sqlite, and any other maintained option: support in the target browsers, required response headers, concurrent connections and tabs, OPFS storage limits and eviction, bundle size, license, lookup latency, and bulk import write speed. The answer feeds the hosting decision (headers) and the dictionary import.

## Research

Findings: branch `research/sqlite-wasm-engine` (commit `0114f47`), file `.scratch/mvp/research/sqlite-wasm-engine.md`. Throwaway branch, never merged.

## Answer

Use the official `@sqlite.org/sqlite-wasm` build with the `opfs-sahpool` VFS, as a library inside the one dictionary Worker; hosting needs no COOP/COEP headers.

- Headers: `opfs-sahpool` needs none; the `opfs` and `opfs-wl` VFSes need COOP `same-origin` and COEP `require-corp` (Safari has no COEP `credentialless`).
- Support: `opfs-sahpool` works in Chromium 108+ and Safari 16.4+; the `opfs` VFS fails in Safari below 17.
- API: use the library directly in the Worker, not the Worker1/Promiser API, which is deprecated. One pool holds every dictionary, one connection per dictionary file.
- Concurrency: one `opfs-sahpool` instance per origin; a second tab fails to initialize. With several tabs, one tab's Worker owns the pool (chosen through a Web Lock) and other tabs proxy to it. SharedWorker has no OPFS sync handles.
- Storage: up to 60% of the disk per origin in Chromium and in WebKit (iOS 17+), and a Home Screen app gets Safari's quota. Eviction deletes all of an origin's data at once; request `persist()` and check `estimate()` before a large import.
- Import: `preserveOnInitFailure: true`, since otherwise a failed init wipes the pool; size the pool with `reserveMinimumCapacity`; write in one transaction with the journal off and `synchronous=OFF`, building indexes after the inserts.
- Size and license: about 406 KB wasm plus 179 KB JS gzipped, loaded only in the Worker and precacheable. The engine is public domain and the wrapper Apache-2.0.
- Fallback: wa-sqlite `OPFSCoopSyncVFS` (MIT, multiple connections) if multi-tab access without a single owner is ever needed. sql.js is in-memory only, absurd-sql is unmaintained, and SQLocal needs COOP/COEP.

Open uncertainties (in the findings): lookup latency and import speed are not measured on a large dictionary on Android or an iPhone; whether OPFS sync handles survive backgrounding of an iOS Home Screen app; whether iOS grants `persist()` to a Home Screen app; iOS memory limits when building a database in memory; the JS size after Vite minification.
