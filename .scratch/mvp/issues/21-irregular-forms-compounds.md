# Irregular forms and compounds in the MVP

Type: grilling
Status: open

## Question

[Inflected forms and Hunspell data in the browser](13-inflected-forms-hunspell.md) showed that Hunspell affix expansion gives neither irregular forms (`ran` to `run`, `шёл` to `идти`), which are separate `.dic` entries with no link to their lemma, nor compounds (German, Dutch, Swedish), which are unbounded. Does the MVP find a translation for such clicked Words, and from which source: an optional import of Wiktextract/kaikki.org `form_of` pairs (CC BY-SA 4.0 and GFDL), a lookup-time fallback (splitting the Word against headwords, or Wasm Hunspell `stem()`), or neither, leaving them as "not found"?
