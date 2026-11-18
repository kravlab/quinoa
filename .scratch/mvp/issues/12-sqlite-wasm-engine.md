# SQLite engine for dictionaries in the browser

Type: research
Status: open

## Question

Which SQLite build for the browser should hold the imported dictionaries of [StarDict format, parsers, and a fast lookup representation](04-stardict-format.md), opened only from a Worker as decided in [Architecture seams for requirements beyond the MVP](09-architecture-seams.md), in Chromium and in Safari on iOS? Compare the official SQLite WASM build with its `opfs` VFS (needs COOP/COEP headers) and its `opfs-sahpool` VFS (one connection), wa-sqlite, and any other maintained option: support in the target browsers, required response headers, concurrent connections and tabs, OPFS storage limits and eviction, bundle size, license, lookup latency, and bulk import write speed. The answer feeds the hosting decision (headers) and the dictionary import.
