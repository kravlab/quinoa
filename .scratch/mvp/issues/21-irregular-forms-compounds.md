# Irregular forms and compounds in the MVP

Type: grilling
Status: resolved

## Question

[Inflected forms and Hunspell data in the browser](13-inflected-forms-hunspell.md) showed that Hunspell affix expansion gives neither irregular forms (`ran` to `run`, `шёл` to `идти`), which are separate `.dic` entries with no link to their lemma, nor compounds (German, Dutch, Swedish), which are unbounded. Does the MVP find a translation for such clicked Words, and from which source: an optional import of Wiktextract/kaikki.org `form_of` pairs (CC BY-SA 4.0 and GFDL), a lookup-time fallback (splitting the Word against headwords, or Wasm Hunspell `stem()`), or neither, leaving them as "not found"?

## Answer

Neither: the MVP finds no translation for an irregular form or a closed compound that the dictionary does not contain itself, and both stay beyond the MVP as architecture constraints. Decided in a grilling session:

- Irregular forms: found only when the dictionary has the form as a Headword or a `.syn` synonym, at step 1 of the lookup order in [Dictionary key normalization](14-dictionary-key-normalization.md). An import of form-to-lemma pairs (Wiktextract/kaikki.org `form_of`) is beyond the MVP: it adds a second importer and a data source whose size and quality per language are not measured, under a share-alike license. Wasm Hunspell `stem()` is rejected for irregular forms, because it returns them unchanged (`ran` to `ran`, `шёл` to `шёл`, per [Inflected forms and Hunspell data in the browser](13-inflected-forms-hunspell.md)).
- Closed compounds (`Haustür`): found only as whole Headwords. Hyphenated Words are split at step 4 of the lookup order. A lookup fallback for closed compounds is beyond the MVP: reliable splitting needs language rules (German linking elements such as `-s-` and `-en-`), dictionaries carry no language in the MVP and `KeyNormalizer` is language-independent, splitting without such rules gives false matches on names (`Johnson` to `john` and `son`), and Wasm Hunspell `stem()` adds about 1 MB of Wasm, a dictionary load per session and kept Hunspell data, yet returned nothing for `Schiffahrtsgesellschaften`.
- When nothing is found, the Tab shows the empty state of [Clickable subtitle behavior in the MVP](05-clickable-subtitles-behavior.md).
- Constraints beyond the MVP:
  - form rows do not depend on their source, so a form-list import adds rows without a schema change;
  - the lookup order leaves room for a compound fallback step after the hyphen split; that step needs a language on the dictionary and a new `KeyNormalizer` version.
- No test data is added, so the fixture rules of [Testing strategy for the MVP](20-mvp-testing-strategy.md) gain nothing from this ticket.
