# Shape and contents of the MVP specification

Type: grilling
Status: resolved
Blocked by: 12, 13, 14, 15, 16, 17, 18, 20, 21, 22, 23, 24

## Question

What does the hand-off MVP specification look like: one document or several, its sections, which decisions from this map it states and at what level of detail, and where it lives? It is the destination of [Map: Quinoa MVP specification](../map.md).

## Answer

One self-contained, normative English document at `docs/specs/mvp.md`, written for agents that slice it into implementation work and implement it, with a human as reviewer. Decided in a grilling session:

- Reader: implementing agents. Every rule is unambiguous and testable on its own, without the discussion history of the map.
- Self-contained: the specification states every decision in force in full, already reconciled with later revisions (for example, [Stack choice: PWA or Kotlin Multiplatform](08-stack-choice.md) replaced the same-name SRT auto-load of [Player feature scope of the MVP](06-mvp-player-scope.md) with a multi-file pick). Tickets are consulted only for the reasoning behind a rule.
- One document, not several: the estimated 8,000-12,000 words fit one agent session, and one file keeps the rules consistent without cross-file references.
- Contents, in this order:
  1. Purpose and scope (MVP features, target browsers and platforms)
  2. Conventions (glossary terms, rule IDs, MUST/SHOULD wording, links to rationale)
  3. Architecture (`core` / `platform` / UI, seams, Workers, layer rules, allowed globals)
  4. Opening a video (multi-file pick, Video fingerprint, engine, open failures)
  5. Player (controls, speed, fullscreen, Cue navigation, keys and panel buttons)
  6. Subtitle tracks (SRT parsing, active Cue lookup, Subtitle encoding, Frame rate correction, Subtitle offset, font size, positions)
  7. Clickable Words and Translation pop-up
  8. Dictionaries (StarDict import, SQLite, `KeyNormalizer`, Hunspell forms, lookup order, enablement and Tab order)
  9. Persistence (App settings, Video state, write timing, `persist()`, several tabs)
  10. Errors and Notices
  11. UI (desktop and mobile UIs, message catalog)
  12. Build, hosting, offline, installation, updates
  13. Quality (testing strategy, tooling, CI gate)
  14. Constraints beyond the MVP (seams kept open)
  15. Out of scope
  - Appendix A: error code catalog
  - Appendix B: command catalog and key bindings

  Every closed ticket of the map lands in exactly one section.
- Rules are the acceptance criteria: each normative statement is a testable rule with a stable ID, and there is no separate Given/When/Then layer. Implementation tasks and tests refer to rules by ID.
- Rule IDs: a section prefix and a number (`ARCH-`, `OPEN-`, `PLAY-`, `SUB-`, `POP-`, `DICT-`, `STORE-`, `ERR-`, `UI-`, `BUILD-`, `QA-`, `SEAM-`). Numbers only grow and are never renumbered or reused; a removed rule stays as a "withdrawn" line. Sections 1, 2 and 15 hold no rules.
- Wording: RFC 2119 / RFC 8174 keywords (MUST, MUST NOT, SHOULD, MAY), normative only in capitals. SHOULD and MAY appear only where the map explicitly left a choice to the implementer (for example, the hosting provider).
- Rationale: rules carry no reasoning, except a one-line `Why:` on rules an implementer would otherwise be tempted to simplify (the SRT file is never rewritten, no COOP/COEP headers). Each section ends with a `Rationale:` line linking the tickets and ADRs where its decisions were made.
- Section 14: for every seam of [Architecture seams for requirements beyond the MVP](09-architecture-seams.md), the interface name, what the MVP implements, the future requirement it serves in one line, and `SEAM-` rules on what must not be broken (for example, MUST NOT hard-code a single Translation source). Future features themselves are not specified. The interfaces are specified in section 3; section 14 only lists what must not be broken. It also records the known constraints for later features: an own MDict parser (`js-mdict` is AGPL-3.0 from v7 and Node-only, `mdict-js` has no license) and a device check that `muted` works in iOS Safari for the mute button.
- Glossary: the specification uses the terms of `GLOSSARY.md` verbatim, does not redefine or copy them, and links the glossary in section 2. A new domain term needed while writing goes into `GLOSSARY.md` first, without implementation detail; interface names (`PlayerEngine`, `KeyNormalizer`) stay in the specification only.
- No implementation order: the specification describes what is built, not in which order. Slicing it into implementation tasks is a separate step after hand-off, beyond this map.
- After hand-off: the specification is the single source of truth for implementation. A gap or error found during implementation changes the specification first (a new rule ID or a withdrawn one, with the human's approval), then the code. The header states the status and the date of the last change; history lives in git. The map and its tickets stay in `.scratch/mvp/` as a frozen record of the reasoning (the `Rationale:` lines and ADR 0001 link them) and are not edited after the specification is written.
- Proof of completeness, recorded in the answer of [Write the MVP specification](26-write-mvp-spec.md), not in the specification: a traceability table from every Decisions-so-far entry of the map to the rule IDs that state it, a list of earlier decisions replaced by later tickets, and one review by a fresh agent for contradictions between the specification and the tickets; the human decides every mismatch.
- Map changes made by this resolution:
  - the fog "Converting subtitles into a format the app can use quickly and efficiently" graduated into [Subtitle parsing and active Cue lookup](25-subtitle-parsing-cue-lookup.md), because the Cue model is decided but finding the active Cues at a time, where parsing runs, caching of the parsed form and tolerance to broken SRT blocks are not;
  - writing the specification is carried into the map as the task [Write the MVP specification](26-write-mvp-spec.md), blocked by this ticket and by [Subtitle parsing and active Cue lookup](25-subtitle-parsing-cue-lookup.md), with a Note on the map;
  - the two "beyond the MVP, as constraints only" notes (MDict parser, iOS `muted`) moved from Not yet specified to Out of scope, since they lie past the destination.
