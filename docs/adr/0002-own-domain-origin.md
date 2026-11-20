# Quinoa is served from an origin on its own domain, and that origin never changes

Everything Quinoa keeps (IndexedDB records, the imported dictionaries in OPFS, the precache and the `persist()` grant) is bound to the origin, and browsers cannot move it to another origin: Chrome's PWA origin migration moves only the installation, and only within one eTLD+1. So the app is served from a domain the project owns, never from a hosting provider's subdomain, and its origin stays the same for the app's whole life; the hosting provider is not fixed and can change behind that domain. The reasoning is in `.scratch/mvp/issues/18-build-hosting-installation.md`.

## Considered Options

- A free provider subdomain (such as one under `github.io` or `pages.dev`): no domain to buy, but leaving the provider would change the origin and lose every user's dictionaries and Video states. Not chosen.
