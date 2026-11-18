# Inflected forms and Hunspell data in the browser

Type: research
Status: open

## Question

[StarDict format, parsers, and a fast lookup representation](04-stardict-format.md) chose to store Hunspell-generated inflected forms as extra keys, but Lucene is JVM-only. How can the dictionary import in the browser expand a Hunspell `.dic`/`.aff` pair into inflected forms mapped to their base word: which maintained JS or WASM Hunspell ports (or an own expansion of affix rules) support full form generation, how completely they handle the affix features common dictionaries use (compounding, two-level suffixes), and how fast and large the result is for a big dictionary? Where can Hunspell data per language come from, under which licenses, and may the app ship it or must the user supply it?
