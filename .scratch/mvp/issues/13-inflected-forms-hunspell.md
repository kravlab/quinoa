# Inflected forms and Hunspell data in the browser

Type: research
Status: resolved

## Question

[StarDict format, parsers, and a fast lookup representation](04-stardict-format.md) chose to store Hunspell-generated inflected forms as extra keys, but Lucene is JVM-only. How can the dictionary import in the browser expand a Hunspell `.dic`/`.aff` pair into inflected forms mapped to their base word: which maintained JS or WASM Hunspell ports (or an own expansion of affix rules) support full form generation, how completely they handle the affix features common dictionaries use (compounding, two-level suffixes), and how fast and large the result is for a big dictionary? Where can Hunspell data per language come from, under which licenses, and may the app ship it or must the user supply it?

## Research

Findings: branch `research/inflected-forms-hunspell` (commit `d17fb10`), file `.scratch/mvp/research/inflected-forms-hunspell.md`. Throwaway branch, never merged.

## Answer

Expand Hunspell affixes at import in a Worker with our own TypeScript, built from the rule engine of MIT-licensed `hunspell-reader` (cspell monorepo) without its Node imports; the user supplies the `.aff`/`.dic` pair or the app downloads it on demand, never bundled.

- No port lists all forms: the Hunspell C++ API has only `spell`, `suggest`, `stem`, `analyze` and `generate(word, example)`; `unmunch` is deprecated and handles only one-character flags, `wordforms` works one word at a time, and `typo-js`, `nspell`, `espells` and the Wasm ports do not generate forms.
- Completeness: `hunspell-reader` matched Lucene within about 1% of form/base pairs on en_US, ru_RU, de, fr, uk_UA and tr_TR, and native Hunspell accepted almost all its forms. It fails on `FLAG UTF-8` (25 of 99 LibreOffice `.aff` files, including es and pt_BR); `FLAG UTF-8`, `CIRCUMFIX`, `FULLSTRIP` and `COMPLEXPREFIXES` must be added and tested against Hunspell's own test files. Hungarian explodes (about 1,060 forms per entry, many wrong).
- Storage rule: store a form-to-article row only when the base is a headword of the imported dictionary; cap the forms per entry and skip expansion for dictionaries where it explodes.
- Cost (Node, one core, all results in memory): en_US 129k pairs in 1.3 s, 2.8 MB; ru 1.45M pairs in 9 s, 69 MB, 544 MB peak memory; fr 3.1M pairs in 21 s, 88 MB, 1 GB peak; tr 6.2M pairs in 85 s, 163 MB, 2.3 GB peak.
- Gaps: irregular forms (`ran`, `mice`, `шёл`) are separate `.dic` entries with no link to their lemma, and compounds (de, nl, sv, hu) are unbounded, so neither comes from expansion. Irregular forms can come from an optional import of Wiktextract/kaikki.org `form_of` pairs (CC BY-SA 4.0 and GFDL); compounds need a lookup-time fallback (splitting against headwords, or Wasm Hunspell `stem()`).
- Licenses differ per language in the LibreOffice `dictionaries` repository: en permissive (SCOWL), ru BSD-style, fr and tr MPL-2.0, uk MPL-1.1, de and it GPL, es GPL/LGPL/MPL, pt_BR LGPL and MPL. GPL-only data is a reason not to bundle any until Quinoa has a license.

Open uncertainties (in the findings): memory and speed in a browser Worker on Android and iOS are not measured; table size after keeping only headword rows with integer article ids; whether 3-6M-row dictionaries fit browser quotas in practice; the four missing flag features are untested; whether agglutinative languages can be expanded correctly at all; size and per-language quality of Wiktextract data.
