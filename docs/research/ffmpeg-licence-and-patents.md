# FFmpeg as WASM: licence duties and codec patents

Research for [ADR 0005](../adr/0005-old-formats-converted-while-playing.md), read on 2027-01-01. **This is research, not legal advice.** A lawyer should check it before a release that relies on it.

It goes beyond the question of the ticket in two places: LGPL 3, as FFmpeg may be used under it too, and the other codecs of the build, as the user decides which of them are included.

How each source was read (marked in [Sources](#sources)):

- **[F]** the file itself was fetched and read. Quotes marked this way are checked.
- **[S]** only the web search tool's summary of the page was read, because the page could not be opened. Wording may be paraphrased by the tool. Verify before relying on it.

## Short answers

**Question 1, LGPL.** Quinoa may ship FFmpeg as WASM. It must say that FFmpeg is used and is under the LGPL, ship the licence text, offer the complete corresponding source (with build scripts and changes) from the same place as the binary, and not restrict the user from modifying the library and reverse engineering to debug the change. As written, [LICENSE.md](../../LICENSE.md) grants modification only for noncommercial purposes and excludes some organisations. That needs an explicit exception for the LGPL parts and for relinking.

**Question 2, patents.** No source found says that the whole set is free of patents. AC-3 is the best supported as expired. E-AC-3 may be largely expired in the US (inference from dates that are not all checked), but Dolby's filing still says some Dolby Digital and Dolby Digital Plus patents apply. One US patent that DTS lists for DTS-HD appears to run until 2027-02-06. VC-1 is the least free: its pool still lists patents in the US and Brazil as not expired and sells licences. MPEG-2 is still patented in Malaysia only.

## Question 1: what the LGPL asks

FFmpeg is "LGPL v2.1 or later"; its GPL parts are off unless `--enable-gpl` is passed [FF-LIC].

### Which part is what

| Part served to the browser | Reading | Text or interpretation |
|---|---|---|
| `.wasm` with FFmpeg, libav.js glue and C runtime | Object form of a work based on the Library (s. 2 and 4); since it links other code with the Library, also "an executable that is a derivative of the Library" (s. 5, 6) | s. 0 counts translation as modification. Treating WASM as "object code or executable form" is interpretation |
| libav.js JavaScript loader and factory | Designed to work with the Library; libav.js releases its own wrapper code under 0BSD [LJS-README] | Interpretation |
| Quinoa's own JavaScript and Workers | Probably a "work that uses the Library": "no derivative of any portion of the Library, but is designed to work with the Library by being compiled or linked with it" (s. 5) | Interpretation. The text does not define "linked" or say anything about a module loaded at run time, and no source on WASM was found |

Section 5 says that such a work "in isolation, is not a derivative work of the Library", and that the linked result is covered and "Section 6 states terms for distribution". The cautious course is to meet section 4 for the `.wasm` and section 6 for the app as a whole. Serving code to a browser distributes it: the FSF's GPLv3 rationale treats code sent to a browser that way [FSF-R], and that is about GPLv3, not 2.1.

### What the text requires (LGPL 2.1 [LGPL21])

| Duty | Section and words | Note |
|---|---|---|
| Prominent notice with each copy | s. 6: "You must give prominent notice with each copy of the work that the Library is used in it and that the Library and its use are covered by this License" | Requirement |
| Copy of the licence | s. 6: "You must supply a copy of this License" (also s. 1) | Requirement |
| Notices on screen | s. 6: if the work displays copyright notices, include the Library's and "a reference directing the user to the copy of this License" | Conditional. An About screen with copyright lines triggers it |
| Keep notices and warranty disclaimer | s. 1 | Requirement |
| Source of the library, with changes | s. 4: "complete corresponding machine-readable source code"; s. 6a: "including whatever changes were used in the work" | Requirement |
| Build scripts | s. 0: all modules, interface definition files, "plus the scripts used to control compilation and installation of the library" | Requirement. Quinoa's build script and configure options are such scripts |
| Data and tools to rebuild | s. 6: the "work that uses the Library" must include "any data and utility programs needed for reproducing the executable from it" | Requirement. Pinning the Emscripten version satisfies it: interpretation |
| Change notices | s. 2b: modified files carry "prominent notices stating that you changed the files and the date of any change" | Requirement. See [libav.js](#what-libavjs-says-and-does): its patches carry no dates |
| Modified library is free | s. 2c: licensed "at no charge to all third parties under the terms of this License" | Requirement |
| Modification and reverse engineering | s. 6: terms of your choice, "provided that the terms permit modification of the work for the customer's own use and reverse engineering for debugging such modifications" | Requirement. There must be no ban on either |
| No further restrictions | s. 10: "You may not impose any further restrictions on the recipients' exercise of the rights granted herein" | Requirement |
| Patent conflict | s. 11: if a patent licence would not permit royalty-free redistribution by all recipients, the only way is "to refrain entirely from distribution of the Library" | Requirement. Matters before taking any per-copy patent licence |
| Breach | s. 8: rights terminate automatically; 2.1 has no cure period | Requirement |

Section 6 also requires **one** of these:

| Option | Content | Fit for a web app (interpretation) |
|---|---|---|
| 6a | Accompany with library source and changes, and the app as object or source code so the user can relink | Possible, but "accompany" is awkward for a page load |
| 6b | Shared library mechanism that "uses at run time a copy of the library already present on the user's computer system" | Do not rely on it. The `.wasm` is supplied by Quinoa, not already present |
| 6c | Written offer, "valid for at least three years", to give the 6a materials at no more than the cost of distribution | Possible, but makes a promise that has to be kept |
| 6d | "If distribution of the work is made by offering access to copy from a designated place, offer equivalent access to copy the above specified materials from the same place" | **Best fit.** Section 4 says the same for object code |
| 6e | Verify the user already has the materials | Does not fit |

### Relinking: how a user replaces the WASM file

The text asks that the user can "modify the Library and then relink to produce a modified executable" (s. 6a). It does not ask that the official site load the user's file; LGPL 2.1 has no "installation information" clause. The following is interpretation.

- The user builds a new `.wasm` with the published script, puts it in a copy of the app's files, rebuilds the precache list and serves it from their own origin. This needs the right to do so (see below) and the app's files or source.
- Browser developer tools can override a served file for one user. This is a weaker answer and browser dependent.
- Replacing only the file on a self-hosted copy is not enough if the service worker keeps the old one; the instructions should say to regenerate the service worker.
- Quinoa's JavaScript needs no change if the new module keeps the same interface.

### For how long

- 6c: at least three years (text).
- 6d and s. 4: no period is stated (text). Reasonable reading: as long as that binary is offered (interpretation).
- A PWA keeps old binaries on devices, so keeping the source of every released version online is the cautious choice (recommendation, not a requirement).

### Quinoa's own licence

[LICENSE.md](../../LICENSE.md), Quinoa Noncommercial License 1.0.0, grants use and changes only for a "permitted purpose", which excludes commercial use and the listed "Excluded Organizations". It has no reverse engineering ban, but "These terms do not imply any other licenses."

- Applied to FFmpeg or libav.js, these limits would be further restrictions (s. 10). The licence must say it does not cover them. (Reading of the text.)
- Applied to the combined work, they do not let every recipient modify it for their own use, which s. 6 requires. This conflicts **if** the app counts as part of that work (interpretation, see above).
- A fix that covers both readings: add a third-party section naming the LGPL parts, and an additional permission for any recipient to modify the app for their own use, to relink it with a modified library, and to reverse engineer to debug those modifications. This is an inference about what satisfies s. 6, not tested wording.
- s. 6 does not require the app to be open source or to allow redistribution of Quinoa's own code.

### "Or later": the LGPL 3 option

s. 13 lets the recipient of "2.1 or later" code follow "that version or of any later version". Quinoa may therefore choose LGPL 3 [LGPL3] instead.

| Point | LGPL 2.1 | LGPL 3 (with GPL 3 [GPL3]) |
|---|---|---|
| Terms of the app | Must permit modification of "the work" for own use | s. 4: must not restrict modification "of the portions of the Library" and reverse engineering for debugging them |
| Relinking | 6a to 6e | 4d0 (library source plus app code, under terms that permit recombining) or 4d1 (shared library already on the user's system) |
| Where the source is | Same place (6d) | 4d0 refers to GPL 3 s. 6, whose 6d allows a different server with "clear directions next to the object code", kept available "for as long as needed" |
| Documents to ship | LGPL 2.1 | LGPL 3 **and** GPL 3 (s. 4b) |
| Extra | none | GPL 3 patent clauses; Installation Information only for "User Products" |

4d0 still needs terms that let any user recombine, so the exception above is needed either way (interpretation). `--enable-version3` is how FFmpeg's build declares version 3 [FF-LIC]; whether to set it when choosing LGPL 3 is not settled by the licence text.

### What FFmpeg itself asks

Its legal page [FF-LEGAL] calls its checklist "not the only way to comply" and "not legal advice". These are FFmpeg's advice, not extra licence terms (interpretation). The items that apply:

1. Compile without `--enable-gpl` and `--enable-nonfree`; use no GPL library.
2. Use dynamic linking.
3. Distribute the source "no matter if you modified it or not", corresponding exactly to the binaries, with a `changes.diff` and the configure line, as a tarball or zip, on the same web server as the binary.
4. Where the app is offered for download: "This software uses code of FFmpeg (link) licensed under the LGPLv2.1 (link) and its source can be downloaded here (link)".
5. In the about box: "This software uses libraries from the FFmpeg project under the LGPLv2.1".
6. In the EULA: say so, do not claim ownership of FFmpeg, and remove any ban on reverse engineering.
7. Spell it "FFmpeg"; do not obfuscate library names; repeat the checks for every LGPL library compiled in.

`LICENSE.md` [FF-LIC] adds: `jfdctfst.c`, `jfdctint_template.c` and `jrevdct.c` come from libjpeg, and "you must credit the IJG in the documentation" if you distribute only executables; changes to them must be stated. The IDCT build object includes `jrevdct.o` [FF-MK], so expect the credit to be due. Some other files are MIT/X11/BSD and keep their own notices.

### What libav.js says and does

- "FFmpeg is released under the LGPL. Therefore, if you distribute this library, you must provide sources." Also: "you are contractually obligated to release the source code of libav.js and all of its dependencies if you provide the compiled version" [LJS-README]. The second sentence is the project's claim; its wrapper licence (0BSD) imposes no such duty by itself.
- `LICENSE.md` says "LGPL", that builds include licence headers ("Do not remove them"), and that builds with changes beyond configuration oblige you to share them [LJS-LIC]. `package.json` says `LGPL-2.1`.
- Its release target puts the FFmpeg tarball, the emfiberthreads tarball and an archive of libav.js itself into `sources/` [LJS-MK].
- At the version read (libav.js 6.11.9.0.2, FFmpeg 9.0.2) it applies 10 patches to FFmpeg [LJS-PATCH]. Some mark blocks with `/* libav.js */`; none adds a change date. So s. 2b is not met by the patches alone (reading of the text); the build should add dated notices.
- Its header on built files holds the FFmpeg copyright line, the whole LGPL 2.1 text and the Emscripten and musl MIT notice [LJS-HEAD]. Minification or bundling must keep it.
- Its base FFmpeg configuration passes no `--enable-gpl` or `--enable-nonfree` [LJS-MK].

### Runtime parts linked in

| Part | Licence | Duty |
|---|---|---|
| emfiberthreads | 0BSD, "No attribution is required" [EMFT] | None; its source is still part of what libav.js ships in `sources/` |
| Emscripten runtime and JS glue | MIT or University of Illinois/NCSA [EMS] | Keep copyright and permission notice |
| musl (C library) | MIT [MUSL] | Keep notice |
| dlmalloc (if used) | Public domain, CC0 (file header) | None |
| compiler-rt (if linked) | Apache 2.0 with LLVM exceptions [CRT]; compiled portions may be redistributed without s. 4(a), 4(b), 4(d) | FFmpeg says Apache 2.0 is incompatible with LGPL 2.1 [FF-LIC]. The exception text names only GPL 2 conflicts. Whether this matters for a compiler runtime is open |

Which of these end up in the binary depends on the build; check the link map of Quinoa's own build.

### Checklist: what Quinoa would ship

In the app, precached so that it is there offline:

1. A licences screen with FFmpeg's about-box sentence (above), libav.js, the copyright notices, the IJG credit, and the Emscripten, musl and other notices.
2. The full LGPL 2.1 text (and GPL 3 plus LGPL 3 if version 3 is chosen).
3. A link to the source of exactly this build, and short instructions to rebuild and replace the `.wasm`.
4. The libav.js licence headers, unchanged.

At the same origin, per release:

5. The exact FFmpeg tarball, libav.js at the exact commit with its patches, emfiberthreads, and any other LGPL library.
6. Quinoa's build script, configuration fragments, configure line, `changes.diff`, Emscripten version and build instructions.
7. Dated change notices in every modified FFmpeg file.

In the repository and the build:

8. The exception and third-party section in `LICENSE.md`.
9. No `--enable-gpl`, no `--enable-nonfree`.
10. A decision on source archives and BUILD-9: [BUILD-9](../specs/mvp-part-3.md) fails the build when an output file is not precached, and names only two exceptions. A source archive in the build output is either precached for every user or needs BUILD-9 changed.

## Question 2: patents

### Summary

| Format | Standard, date | Holder or pool | Known expiry | Licensing today |
|---|---|---|---|---|
| AC-3 | ATSC A/52, approved 1994-11-10 [ATSC]; ETSI TS 102 366 | Dolby | Dolby in 2011: Dolby Digital patents "generally expire between now and 2017" [DLB11] | Dolby still licenses DD [DLB26] |
| E-AC-3 | A/52B Annex E, 2005-06-14 [ATSC]; ETSI TS 102 366 | Dolby | Dolby in 2010 and 2011: "expire between 2018 and 2026" [DLB10][DLB11] | Dolby still licenses DD+ [DLB26] |
| DTS core | ETSI TS 102 114 V1.1.1, 2002-08 [ETSI114] | DTS (Xperi) | US 5,956,674 and 5,974,380: 2016-05-02 [GP]; 5,978,762 and 6,487,535 were not checked | DTS licenses technology and marks [XPER] |
| DTS-HD | ETSI TS 102 114, later versions up to V1.6.1, 2019-08 [ETSI114] | DTS (Xperi) | Latest found: US 7,548,853, 2027-02-06 [GP] | Same |
| VC-1 (WMV 3) | SMPTE 421M-2006 [RFC4425] | Via LA pool (former MPEG LA) | Per patent. On 2026-11-01 only US and Brazilian patents were not listed as expired [VIA-VC1L] | Programme offered [VIA-VC1] |

### AC-3 and E-AC-3

- Dolby's 10-K for the year to 2026-09-25 says of the DD and DD+ codecs that "some of our relevant patents have expired and will expire in the coming years, but others will continue to apply" [DLB26]. It names no patent and no country. This is the licensor's own statement and it weighs against "all expired".
- Dolby's 10-K filings of 2010 and 2011 both give "2018 and 2026" for DD+ [DLB10][DLB11]. Later patents may be outside that range.
- US 7,516,064 (Dolby) has an adjusted expiry of 2026-01-30 on Google Patents [GP]. A Fedora forum post calls it the last E-AC-3 patent [FED-EAC3]; that is a user's claim, and no Fedora Legal decision was found.
- Fedora Legal cleared AC-3 in 2017 after the last standards-essential patent expired [FED-AC3]. That covers AC-3, not E-AC-3.
- Chromium builds AC-3 and E-AC-3 handling only with proprietary codecs on Cast devices and tvOS [CR]. The file gives no reason.

### DTS and DTS-HD

- DTS's own pages list for the DTS Digital Surround marks US 5,956,674, 5,974,380, 5,978,762 and 6,487,535 [DTS-P].
- For DTS-HD they list 6,226,616, 6,487,535, 7,003,467, 7,212,872, 7,272,567, 7,333,929, 7,392,195, 7,548,853, 7,668,723 and 7,930,184, and say other US and international patents are also issued or pending [DTS-P].
- Google Patents dates [GP], which it says are not legal conclusions:

| US patent | Status shown |
|---|---|
| 7,333,929 | Expired (2021-09-13) |
| 7,392,195 | Anticipated expiry 2025-03-21 |
| 7,272,567 | Expired (2025-09-17) |
| 7,668,723 | Expired, no date read |
| 7,930,184 | Marked expired, no date read; filed 2008, so confirm at the patent office |
| 7,548,853 | Active, adjusted expiry 2027-02-06 |
| 5,978,762, 6,487,535, 6,226,616, 7,003,467, 7,212,872 | Not checked one by one |

- US 7,548,853 concerns a scalable bitstream with a hierarchical filterbank [GP]. Whether FFmpeg's DTS decoder practises it was not established.
- No separate DTS codec expiry was found in Xperi's 10-K; it gives a company-wide last expiry of 2044 [XPER].
- Chromium sets `enable_platform_dts_audio = false` [CR].

### VC-1

- Via LA still offers a licence. For decoders and encoders sold to end users it asks no royalty for the first 100,000 units a year, then USD 0.20, then USD 0.10 above 5,000,000, with a cap of USD 5.5 million a year for 2013 to 2027 [VIA-VC1]. The free tier is a term of the licence, so it does not say that no licence is needed.
- The pool's list of 2026-11-01 [VIA-VC1L] puts 38 US patents (36 of Microsoft, 2 of Dolby) and 2 Brazilian ones (Dolby, Panasonic) outside its "Expired Patents" section. Every patent it lists for another country is in that section.
- Of these 40 the list dates five: one US patent ended on 2026-11-24, two on 2027-01-01, one ends on 2027-01-27, and the Panasonic one in Brazil on 2027-01-17. The other 35 carry no date.
- One more US patent, 8,428,141 of LG Electronics, which left the pool in 2024, is not marked as expired either.
- Via LA gives "no assurance" that the licence includes every essential patent [VIA-VC1].

### The other codecs in the build

**MPEG-2 video:** Via LA says "Currently, patents are only active in Malaysia" and asks USD 0.35 per unit [VIA-MP2V]. Its list of 2026-01-01 names two, MY 163465-A and MY 177139-A of General Video, LLC, without an expiry date; every other patent is in its expired section [VIA-MP2L]. **MPEG-4 Part 2:** Via LA's list of 2026-07-01 shows a Brazilian Siemens patent expiring 2026-07-19 [VIA-M4V], and MDN says all patents in that pool expired by that date [MDN-V]; patents outside the pool are not covered by either statement. **MP3:** Fraunhofer says the Technicolor and Fraunhofer mp3 programme was terminated on 2017-04-23 [FHG] and warns that implementation patents may remain. **MP2:** Sisvel says its MPEG Audio programme is no longer active [SIS]; no expiry date was read. **TrueHD:** it is based on Meridian's MLP; nothing reliable on its patents' expiry was found, and Dolby's statements above do not name it.

### What distributions and browsers state

| Who | Statement |
|---|---|
| Fedora | AC-3 "is now legally permissible" (2017) [FED-AC3]. Its `ffmpeg-free` package is a limited-codec build [FED-EAC3] |
| Debian | Patent position 1.0 (2012): "Debian will not knowingly distribute software encumbered by patents" [DEB] |
| Chromium | AC-3 and E-AC-3 only on some targets, DTS off [CR] |
| Mozilla (MDN) | MP3 support since Firefox 71; MPEG-2 "patents have expired worldwide with the exception of in Malaysia (as of October 1, 2024)" [MDN-A][MDN-V] |
| FFmpeg | "We do not know" whether it uses patented algorithms; patent law differs by country [FF-LEGAL] |

## Not answered by a reliable source

1. Whether a WASM module loaded at run time is "linked" in the sense of LGPL sections 5 and 6, or whether it can be a shared library. No FSF, SFC or court statement on WASM was found.
2. Which Dolby Digital and Dolby Digital Plus patents Dolby means by "others will continue to apply", and whether any covers decoding, in any country.
3. Expiry of non-US patents for AC-3, E-AC-3 and DTS.
4. The status of four of the DTS-HD patents above and of 5,978,762, which is listed only for DTS core, whether any listed patent reads on FFmpeg's decoder, and DTS patents pending or unlisted.
5. When the 35 VC-1 patents without a date end, and whether FFmpeg's decoder uses any of them.
6. When the two Malaysian MPEG-2 patents end.
7. Patents on TrueHD.
8. The publication date of ETSI TS 102 366 V1.1.1 (V1.2.1 is 2008-08) and the exact day of SMPTE 421M-2006.
9. Whether free, noncommercial distribution changes the patent exposure. No source on this was read.

## Hosts that could not be reached

| Host | What it would add |
|---|---|
| `next.copyleft.org` (`copyleft.org` redirects to it) | The FSF and Conservancy compliance guide on LGPL s. 5 and 6 |
| `www.gnu.org` | FSF FAQ on LGPL and linking |
| `ffmpeg.org` | The live legal page; also the source tarball that the libav.js Makefile downloads |
| `patents.google.com` | Patent pages behind the dates marked [GP] |

Not tried: `www.sec.gov`, `dts.com`, `www.atsc.org`, `www.etsi.org`, `pub.smpte.org`, the Fedora and Debian sites, `patentcenter.uspto.gov`.

## Sources

All read on 2027-01-01.

| Key | Source | Read |
|---|---|---|
| LGPL21, LGPL3, GPL3 | `https://raw.githubusercontent.com/FFmpeg/FFmpeg/master/COPYING.LGPLv2.1`, `.../master/COPYING.LGPLv3`, `.../n9.0.2/COPYING.GPLv3` | F |
| FF-LIC, FF-MK | `https://raw.githubusercontent.com/FFmpeg/FFmpeg/master/LICENSE.md`, `.../n9.0.2/libavcodec/Makefile` | F |
| FF-LEGAL | `https://raw.githubusercontent.com/FFmpeg/web/master/src/legal` | F |
| LJS-README, LJS-LIC, LJS-MK | `https://raw.githubusercontent.com/Yahweasel/libav.js/master/` + `README.md`, `LICENSE.md`, `Makefile`, `mk/ffmpeg.mk`, `package.json` | F |
| LJS-PATCH, LJS-HEAD | same base + `patches/ffmpeg/series9` and its patches, `configs/fragments/default/license-head.js` | F |
| EMFT | `https://raw.githubusercontent.com/Yahweasel/emfiberthreads/master/README.md` | F |
| EMS, MUSL, CRT | `https://raw.githubusercontent.com/emscripten-core/emscripten/main/` + `LICENSE`, `system/lib/libc/musl/COPYRIGHT`, `system/lib/compiler-rt/LICENSE.TXT`, `system/lib/dlmalloc.c` | F |
| CR | `https://raw.githubusercontent.com/chromium/chromium/main/media/media_options.gni` (lines 70 to 84) | F |
| MDN-A, MDN-V | `https://raw.githubusercontent.com/mdn/content/main/files/en-us/web/media/guides/formats/audio_codecs/index.md`, `.../video_codecs/index.md` | F |
| FSF-R | `https://gplv3.fsf.org/gpl3-dd3-rationale.pdf/` | S |
| DLB10, DLB11 | `https://www.sec.gov/Archives/edgar/data/1308547/000119312510266157/d10k.htm`, `.../000119312511320293/d206326d10k.htm` | S |
| DLB26 | `https://www.sec.gov/Archives/edgar/data/1308547/000130854726000017/dlb-20260925.htm` | S |
| XPER | `https://www.sec.gov/Archives/edgar/data/1788999/000119312526076849/xper-20251231.htm` | S |
| DTS-P | `https://dts.com/patents-bd-dvd-players/`, `https://dts.com/patents-legacy/` | S |
| GP | `https://patents.google.com/patent/` + `US7516064`, `US5956674A`, `US5974380A`, `US7333929B1`, `US7272567B2`, `US7668723`, `US7548853`, `US8374858B2` (7,392,195), `WO2009097076A1` (7,930,184) | S |
| ATSC | `https://www.atsc.org/wp-content/uploads/2015/03/A52-2018.pdf` | S |
| ETSI114 | `https://www.etsi.org/deliver/etsi_ts/102100_102199/102114/01.01.01_60/ts_102114v010101p.pdf` and later versions | S |
| RFC4425 | `https://www.rfc-editor.org/rfc/rfc4425.txt` | S |
| VIA-VC1, VIA-VC1L | `https://www.via-la.com/licensing-programs/vc-1/`, `https://www.via-la.com/wp-content/uploads/2026/11/Final-November-1-2026-VC-1-Attachment-1.pdf` | F |
| VIA-MP2V, VIA-MP2L | `https://www.via-la.com/licensing-programs/mpeg-2/`, `https://www.via-la.com/wp-content/uploads/2026/01/Final-January-1-2026-MPEG-2-Attachment-1.pdf` | F |
| VIA-M4V | `https://www.via-la.com/wp-content/uploads/2026/07/Final-July-1-2026-MPEG-4-Visual-Attachment-1.pdf` | S |
| FHG | `https://www.iis.fraunhofer.de/en/ff/amm/consumer-electronics/mp3.html` | S |
| SIS | `https://www.sisvel.com/licensing-programmes/legacy-programs/mpeg-audio` | S |
| FED-AC3 | `https://lists.fedoraproject.org/archives/list/legal@lists.fedoraproject.org/thread/PBHKI2U5MKMWMWELKKH5NQ5FMFP4LCSM/` | S |
| FED-EAC3 | `https://discussion.fedoraproject.org/t/dolby-digital-plus-e-ac3-patents-have-now-expired-time-to-add-it-to-fedora/180329`, `https://packages.fedoraproject.org/pkgs/ffmpeg/ffmpeg-free/` | S |
| DEB | `https://www.debian.org/legal/patent` | S |
