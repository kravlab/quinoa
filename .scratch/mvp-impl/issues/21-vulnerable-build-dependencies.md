# 21: Vulnerable versions of `minimatch` and `glob`

Found after the merge of `feat/mvp` into `main`: GitHub reported four
moderate vulnerabilities on the default branch. `pnpm audit` lists four
too. All of them are in packages that tools from `devDependencies` bring.

| Package | Comes through | Advisory | Fixed in |
| --- | --- | --- | --- |
| `minimatch` 10.2.6 | `vite-plugin-pwa` > `workbox-build` > `glob` | GHSA-g3hv-75wg-m249 | 11.0.1 |
| `minimatch` 10.2.6 | `vite-plugin-pwa` > `workbox-build` > `glob` | GHSA-c859-jr93-m5j4 | 11.0.8 |
| `glob` 11.1.0 | `vite-plugin-pwa` > `workbox-build` | GHSA-3g3m-2fjr-6pw4 | 14.0.0 |
| `minimatch` 11.0.21 | `eslint`, `@eslint/config-array` | GHSA-p9q2-3w37-w9wr | 11.0.25 |

The versions in the last column are those that `pnpm audit` names. For
the first three they are a new major version of the package.

**What to build:** The lock file holds no version with a known
vulnerability, or the ticket says for each one that is left why it stays.
Every change of a version needs the approval of the user first.

**Blocked by:** None

**Status:** moved to GitHub issue #2

- [ ] `pnpm audit` reports none of the four advisories, or the ticket
      names the reason for each one that stays.
- [ ] The full gate passes with the changed versions.
