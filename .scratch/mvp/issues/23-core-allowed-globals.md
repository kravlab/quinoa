# Globals allowed in core

Type: grilling
Status: open

## Question

[Code quality tooling for the MVP](22-code-quality-tooling.md) keeps DOM and Web API globals out of `core` with its own tsconfig (`lib: ["es2023"]`, `types: []`). Under it, `setTimeout`, `console`, `AbortSignal`, `TextDecoder`, `URL`, `structuredClone`, `queueMicrotask`, `performance` and `EventTarget` do not exist, although they are in both Node and browsers. Which of them may `core` use? For each, does `platform` inject it through an interface of [Architecture seams for requirements beyond the MVP](09-architecture-seams.md) (a clock and timers, cancellation, logging, text decoding), or does `core` get it from a small ambient declaration file of allowed globals? The answer fixes the `core` tsconfig and the seams `core` needs for the 5 s persistence writes, the 6 s Notice timeout, cancellable lookups and subtitle decoding.
