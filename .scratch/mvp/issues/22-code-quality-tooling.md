# Code quality tooling for the MVP

Type: research
Status: open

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
