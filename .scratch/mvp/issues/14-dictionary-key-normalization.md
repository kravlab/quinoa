# Dictionary key normalization

Type: grilling
Status: resolved
Blocked by: 13

## Question

Which normalization rules turn a dictionary headword and a clicked Word into the same lookup key? Decide case folding, diacritics, apostrophe and hyphen variants (`'` and `’`, `-` and `‐`), elision (French `l'homme`, since a Word keeps its apostrophe per [Clickable subtitle behavior in the MVP](05-clickable-subtitles-behavior.md)), whether the rules depend on the dictionary's language (a property of the dictionary, not of the Subtitle track), and how the inflected forms from [Inflected forms and Hunspell data in the browser](13-inflected-forms-hunspell.md) join the keys.

## Answer

One language-independent key function, shared by Headwords, `.syn` synonyms, generated forms and the clicked Word, gives a primary key and a diacritic-free secondary key. When the whole key misses, the Word is split at apostrophes and hyphens. Decided in a grilling session:

- Language: the rules do not depend on the dictionary's language in the MVP, in line with dictionaries carrying no language. Normalization sits behind a `KeyNormalizer` interface in `core`. Its version is stored in the dictionary's `meta`. A dictionary whose version differs from the app's must be imported again. The MVP has version 1 only, so language rules (Turkish dotted I, elision lists) can be added later without a schema change.
- Key function, in order:
  1. Map apostrophe variants `` ’ ‘ ʼ ´ ` ′ ＇ `` to `'` and hyphen variants `‐ ‑ ‒ – − ﹣ －` to `-`, and remove the soft hyphen U+00AD. This must run before NFKC, because NFKC turns `´` into a space plus a combining acute (checked in Node). The same character sets count as a Word's inner apostrophe and hyphen when a Cue is split into Words. The em dash is not a hyphen.
  2. NFKC. It folds ligatures, full-width forms and compatibility characters (`ﬁne` to `fine`, `ｈｅｌｌｏ` to `hello`, `ǆ` to `dž`); as a cost, `x²` matches `x2`.
  3. Full Unicode case folding (CaseFolding.txt statuses C and F, without the Turkish T mappings), then NFC again. As a result `ß` matches `ss`, so `Straße`, `STRASSE` and `Strasse` meet. `toLowerCase()` cannot do this.
  4. Remove periods, and punctuation at either edge (`Mr.` to `mr`, `run!` to `run`). Spaces and parentheses stay, so multi-word Headwords such as `ice cream` and `(to) run` are never matched by a click.
- The result is the primary key. The secondary key is the primary key with combining marks removed (NFD, remove `\p{M}`, NFC), so `еж` finds `ёж`, `cancion` finds `canción`, and `молоко` finds an accented `моло́ко`. It is used only after the primary key misses, which keeps `мой` from landing on `мои` (stripping the breve would make them equal) while `мой` exists. `ł` and `ø` do not decompose and stay as they are.
- Inflected forms: forms and their bases from [Inflected forms and Hunspell data in the browser](13-inflected-forms-hunspell.md) go through the same function. This also aligns the French `.aff` `OCONV` `’` with `'`. A form row is written only when the base's normalized key equals the primary key of a Headword, and it points to all of that Headword's articles. Form rows carry the secondary key too.
- Lookup order in each dictionary (each Tab). The lookup stops at the first step that finds anything:
  1. Primary key. Ordering within the Tab: a Headword identical to the Word including case (`Polish` above `polish`), then other Headwords, then `.syn` synonyms, then generated forms.
  2. Secondary key.
  3. Apostrophe split: when the Word has an apostrophe, cut it at apostrophes and look up every part of 2 or more letters as a Word in its own right, through all of these steps. The Tab shows every part that was found, the last part first: `l'homme` gives `homme`, `qu'il` gives `il`, `they're` gives `re` and then `they`. Whole Headwords such as `o'clock`, `aujourd'hui` and `don't` are found at step 1 and never split.
  4. Hyphen split: when the Word has a hyphen, try the key with hyphens removed (`e-mail` to `email`), then every part of 2 or more letters in text order. `d'arc-en-ciel` finds `arc-en-ciel` through step 3, and only then its parts. Closed compounds (German `Haustür`) remain with [Irregular forms and compounds in the MVP](21-irregular-forms-compounds.md).
- Steps dropped from the lookup order of [StarDict format, parsers, and a fast lookup representation](04-stardict-format.md): `sdcv`-style case variants (case folding covers them) and per-language suffix stripping (it depends on the language). That ticket's "case fold plus NFC" key is replaced by the function above.
