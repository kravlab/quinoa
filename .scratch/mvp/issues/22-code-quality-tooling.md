# Code quality tooling for the MVP

Type: research
Status: resolved

## Question

Which formatter, linter and type checkers does the MVP use for TypeScript and Svelte 5? Which tool enforces the layer boundaries of [Architecture seams for requirements beyond the MVP](09-architecture-seams.md)? Those boundaries are:

- dependencies point towards `core`;
- `core` uses no Svelte, DOM or Web API;
- the UI never imports `platform`.

These tools run in the CI gate decided in [Testing strategy for the MVP](20-mvp-testing-strategy.md). That gate also requires `erasableSyntaxOnly` for the fixture generator scripts run by Node type stripping.

Compare the maintained options on each of these points:

- license;
- Svelte 5 support;
- how they express import-boundary rules;
- how they forbid DOM and Web API globals in one directory;
- speed;
- integration with Vite, Vitest, pnpm and CI.

## Research

Findings: branch `research/code-quality-tooling` (commit `7b993db`), file `.scratch/mvp/research/code-quality-tooling.md`. Throwaway branch, never merged.

## Answer

Prettier with `prettier-plugin-svelte`, ESLint with `eslint-plugin-svelte`, `svelte-check` plus `tsc` per TypeScript project on TypeScript 6.0.x, a DOM-free `core` tsconfig, and dependency-cruiser for the layer rules.

- Formatter: Prettier 3 with `prettier-plugin-svelte` 4 (both MIT; plugin v4 supports Svelte 5 only). Oxfmt formats `.svelte` through a bundled Prettier and is still 0.x; Biome's Svelte support is experimental.
- Linter: ESLint 10 flat config with typescript-eslint as the parser and `eslint-plugin-svelte` (all MIT), syntactic rules only, no typed linting. Oxlint lints only the `<script>` of `.svelte` files and cannot load the Svelte parser; Biome's Svelte support is experimental.
- Type checkers: `svelte-check` on the app project (`platform`, UI, composition root); plain `tsc --noEmit` on separate `core` and scripts projects. `typescript` stays on 6.0.x: typescript-eslint (`<6.1.0`), svelte-check (without `--tsgo`) and dependency-cruiser (`<7.0.0` or `>=7.1.0`) reject 7.0; TypeScript 7 can join later under an alias.
- No DOM or Web API in `core`: its own tsconfig with `lib: ["es2023"]` and `types: []`, an allowlist that also catches type positions (checked with TypeScript 6.0.3 and 7.0.2). ESLint `no-restricted-globals` is a denylist and skips type annotations.
- Layer boundaries: dependency-cruiser (MIT) `forbidden` path rules: `core` imports no other layer and no `svelte`; the UI never imports `platform`; `platform` imports no UI; scripts import no application code. It covers dynamic `import()`, type-only imports and Svelte 5 files, independent of the linter. The composition root lives outside the UI directory. Fallback inside ESLint: `eslint-plugin-boundaries`.
- `erasableSyntaxOnly`: a compiler option, enforced by whichever checker type-checks the project. Required in the scripts project (with `verbatimModuleSyntax` and `module: nodenext`); may sit in the shared base, since Svelte `lang="ts"` accepts only type-only syntax. Node ignores `tsconfig.json`, so CI must type-check the scripts project.
- Integration: all are CLIs beside Vite and Vitest, no Vite plugin; the gate runs `prettier --check`, `eslint`, `depcruise` and the three type checks; one Node version (>= 24.12) satisfies every tool.

Open uncertainties (in the findings): which globals `core` may use (`setTimeout`, `console`, `AbortSignal`, `TextDecoder`, `URL` and others fail under `lib: ["es2023"]`); when TypeScript 7.1 and tool support for it land; dependency-cruiser on `.svelte` files importing `.svelte.ts` rune modules and with pnpm symlinks is untested; Worker files need a WebWorker-lib project, unchecked; speed figures are vendor claims only.
