# Sentences are translated on the device, with Language packs fetched from Mozilla

Dictionaries translate only Words, and Quinoa has no server and may cost the user nothing. So Sentences are translated on the device by two translators: the Translator API of the browser where it knows the Language pair, and otherwise Bergamot, the WASM translator behind Firefox. Bergamot is needed for Chrome on Android before version 161, which has no Translator API, and for the pairs that the browser does not have. Auto tries them in that order. Bergamot's Language packs are downloaded by a button in Quinoa straight from the storage where Mozilla publishes them. That storage becomes the one address outside its own origin that the app requests, a deliberate change to BUILD-6 and to `connect-src` in BUILD-4. The text being translated is never sent there.

Two engines run the same Bergamot packs: `@browsermt/bergamot-translator` 0.4.9, which is fast, and `fxtranslate` 0.5.1, which needs little memory. The user chooses one. By default Quinoa takes `fxtranslate` on phones and on computers with 4 GB of memory or less, and the fast engine elsewhere.

Tried in headless Chromium 159 on a computer, with the English to Russian pack (about 24 MB). With `@browsermt/bergamot-translator` a Sentence took about 35 to 55 ms, the first translation about 300 ms, and the WASM memory grew to about 514 MB. With `fxtranslate` a Sentence took about 195 to 325 ms, and the memory was 69 MB. Neither was tried on phones, in Safari or Firefox, or for a Language pair that goes through English.

## Considered Options

- The Translator API alone: nothing to ship, but Chrome on Android does not have it before version 161, and it does not have every Language pair. Not chosen.
- `@browsermt/bergamot-translator` alone: one engine to build and test, but 514 MB of memory also on a phone or a weak computer, and no release since 2022. Not chosen.
- `fxtranslate` alone: little memory and still maintained, but several times slower on the desktop. Not chosen.
- Language packs served from Quinoa's own origin: BUILD-6 would stay as it is, but the project would have to store and update every pack. Not chosen.
- Language packs downloaded through links and picked as files: no outside address either, but three files for every pack. Not chosen.
- Transformers.js with Opus-MT or NLLB models: postponed, see issue #9.
- An AI service with the user's own key: postponed, see issue #10.
- Unofficial endpoints of translator sites: no permission to use them was found. Not chosen; a translator site opens in a new browser tab instead. ADR 0001 dropped the API of DeepL, and that stays so; a link to the DeepL site is allowed.

## Consequences

- All of Mozilla's packs translate from or into English, so any other Language pair goes through English and needs two packs.
- No promise of Mozilla about the address or the format of the packs was found: when they change, new downloads fail, and packs already downloaded keep working.
- Bergamot runs without its lexical shortlist: with it, some short Sentences came out as nonsense, and without it ten Sentences took 438 ms instead of 325 ms.
- The browser keeps the packs of the Translator API itself: Quinoa cannot list them, tell their size or delete them.
- Dictionaries stay a download and a file pick: the WikDict and FreeDict sites do not let another site's page read their archives.
