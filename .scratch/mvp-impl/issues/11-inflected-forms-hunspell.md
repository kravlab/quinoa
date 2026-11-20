# 11: Inflected forms from Hunspell

Source: the MVP specification (docs/specs/mvp.md); the rules cited below are normative, and the specification wins over this ticket.

**What to build:** When the user picks a Hunspell `.aff` and `.dic` pair together with dictionary files, the imported dictionaries also know inflected forms of their own Headwords, so a clicked inflected Word is found after Headwords and synonyms. If the Hunspell data is unusable, too large to expand sensibly or cannot be parsed, the dictionary is still imported, without forms, with a warning Notice and a note on its row.

**Blocked by:** 10: Word lookup and dictionary management

**Status:** ready-for-agent

- [ ] The form-generation step expands a Hunspell `.aff` and `.dic` pair into form and base pairs inside the dictionary Worker, with Quinoa's own TypeScript affix expander built from the rule engine of `hunspell-reader` without its Node imports; it supports `FLAG UTF-8`, `CIRCUMFIX`, `FULLSTRIP` and `COMPLEXPREFIXES` (DICT-21).
- [ ] A form row is written only when the base's primary key equals the primary key of a Headword of the same dictionary; it points to all of that Headword's articles and carries the secondary key too; the number of forms per entry is capped and expansion is skipped for dictionaries where it explodes (DICT-22).
- [ ] At most 500 forms are kept per `.dic` entry, extra ones dropped in generation order; expansion explodes when the generated pairs exceed 100 times the number of `.dic` entries processed, checked continuously after the first 1,000 entries; then expansion stops, the form rows already written are removed, and the dictionary is imported without generated forms with the warning "hunspell data unusable" (`dict.hunspell-unusable`, reason: too many forms); the numbers 500, 100 and 1,000 are `core` constants (DICT-29).
- [ ] The warning "hunspell data unusable" is a warning Notice naming the dictionary and the reason, plus the inline note "Imported without word forms" on the dictionary's row until the dictionary is imported again (DICT-24, DICT-29, ERR-20).
- [ ] Hunspell data that cannot be parsed does not stop the import: the dictionary is imported without generated forms, with the warning "hunspell data unusable" (DICT-24).
- [ ] No Hunspell data is bundled with the app; the user supplies the pair, and downloading it on demand from another origin does not exist (DICT-23).
- [ ] Hunspell data is supplied in the same pick as the dictionary files; `.aff` and `.dic` files pair by base name ignoring case, the one equal in case winning as for same-name SRT files, and exactly one complete pair applies to every dictionary of that pick; several pairs or an incomplete pair are not applied, are listed in the warning "picked files ignored" (`open.files-ignored`), and the dictionaries are imported without forms; forms can be added later by importing the dictionary again (DICT-30).
- [ ] The picking rules of 09 now accept the Hunspell files instead of ignoring them: other picked files are still ignored with "picked files ignored" (DICT-26, Hunspell files exception).
- [ ] Form rows do not depend on their source, so a form-list import adds rows without a schema change; generated forms are found in the lookup after Headwords and synonyms (SEAM-7, form rows independent of their source).
- [ ] The Hunspell `tests/` files are not committed; a script downloads them from a pinned commit, checks a checksum and keeps them in an ignored cache; the suite compares the affix expansion with the `.good` and `.wrong` files for a configured list of files covering DICT-21; small `.aff` and `.dic` files written for the project cover each feature (QA-26).
- [ ] Tests at the levels QA-1 requires cover this ticket's rules, every new `platform` implementation passes a contract suite that also checks its fake (QA-2), and test data follows QA-20 and QA-21 (QA-1, QA-2, QA-20, QA-21).
- [ ] The gate as it exists at this point passes (QA-8).
