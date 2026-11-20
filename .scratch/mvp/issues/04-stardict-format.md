# StarDict format, parsers, and a fast lookup representation

Type: research
Status: resolved

## Question

What is the StarDict dictionary format (`.ifo`, `.idx`, `.dict`/`.dict.dz`, `.syn`, and their variants and article types), which maintained parsers exist for Kotlin/JVM and for JavaScript/TypeScript, and what representation should a dictionary be converted into for fast word lookup on Linux desktop and Android (including lookup of inflected forms)? Cite the format specification and the parsers' sources.

## Research

Findings: branch `research/stardict-format` (commit `872b6f8`), file `.scratch/mvp/research/stardict-format.md`. Throwaway branch, never merged.

## Answer

StarDict is small enough to parse with our own code, and no existing parser fits both candidate stacks; dictionaries should be converted at import time into one SQLite database each, with inflected forms stored as extra lookup keys. Detail, format tables, and primary sources: the findings file linked under Research.

- Format: a directory of `.ifo` (UTF-8 `key=value` metadata, required `version`, `bookname`, `wordcount`, `idxfilesize`), `.idx` or `.idx.gz` (sorted records: `\0`-terminated UTF-8 word, uint32 BE offset, or uint64 BE with `version=3.0.0` and `idxoffsetbits=64`, uint32 BE size), `.dict` or dictzip `.dict.dz` (articles as typed fields, or a fixed `sametypesequence`), and optional `.syn` (synonym, index into `.idx`). Optional resource storage (`res/` or `res.rifo`/`.ridx`/`.rdic`) holds images and sounds; `.oft`/`.clt` are reader caches; `.tdx.gz` tree dictionaries are a separate kind. `.syn.dz` and dictzipped `.idx` occur in the wild, so a reader should accept gzip or dictzip on `.idx` and `.syn`.
- Article types: `m` plain text, `l` locale text, `g` Pango markup, `t` phonetics, `x` XDXF, `y` YinBiao/KANA, `k` PowerWord XML, `w` MediaWiki, `h` HTML, `n` WordNet, `r` resource list, `W` WAV, `P` picture, `X` reserved. Lowercase types are `\0`-terminated, uppercase types are size-prefixed.
- Lookup in the format: binary search over `.idx` sorted by `stardict_strcmp` (ASCII-only case folding, then byte order); the format has no notion of inflection and no Unicode-aware key.
- Parsers: no Kotlin Multiplatform library exists. On JVM the only maintained one is `stardict4j` 1.1.0 (GPL-3.0, whole index in memory, no Android statement). In JS/TS: `foliate-js` `dict.js` (MIT, maintained, but no plain `.dict`, no `.idx.gz`, 32-bit offsets only, no multi-type articles, non-StarDict comparison), `stardict.js` (MIT, last push 2023-02-12), `hyperdict` (Apache-2.0, new, single author, not evaluated in depth). A one-pass streaming importer is a few hundred lines in our own code (`foliate-js` reader: 241 lines with dictzip).
- Representation: one SQLite file per dictionary with `meta` (the `.ifo`), `article` (decompressed body plus original type, so the UI can render `m`, `h`, `x`, `g` differently) and `term` (normalized key, article id, kind: headword, `.syn` synonym, generated form) as a `WITHOUT ROWID` table keyed by `(key, article_id)`. The key is Unicode case fold plus NFC. SQLite runs on every target: `android.database.sqlite`, `androidx.sqlite` for KMP (Android, JVM desktop, JS/WasmJS from 2.7.0), and the official SQLite Wasm build with the `opfs-sahpool` VFS (Worker, single connection) for a PWA. Not benchmarked.
- Inflected forms, lookup order: (1) exact normalized key (headwords, synonyms, generated forms), (2) case variants of the clicked word, as `sdcv` does, (3) form-to-lemma rows generated at import from a Hunspell dictionary with Lucene's pure-Java `WordFormGenerator`/`Stemmer` (Apache-2.0), so runtime needs no morphology code, (4) per-language suffix-stripping rules as a fallback, as `sdcv` does for English.

Open uncertainties (listed in the findings): where the import and form generation run in a PWA (Lucene is JVM-only; JS Hunspell ports expose no stemming); licenses of Hunspell dictionaries per language; schema and license of kaikki.org/Wiktextract data; key normalization rules per language (diacritics, apostrophes, ligatures); `hyperdict` and `@opendict-rs` checked only from README and registry metadata; no performance measurements.
