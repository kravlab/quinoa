# 16: The project's Node version in cloud sessions

Cloud sessions run Node 22.24.0. `package.json` asks for >=24.12,
and CI uses the version of `.node-version` (24.24.0). pnpm warns
"Unsupported engine", and local checks run on another version than CI.

**What to build:** The setup script of the cloud environment installs
the Node version that `.node-version` names. No version in the
repository changes. The user approves the script before it is saved.

**Blocked by:** None

**Status:** ready-for-agent

- [ ] In a new cloud session `node --version` gives the version of
      `.node-version`.
- [x] pnpm no longer prints "Unsupported engine".
- [ ] `pnpm gate` passes in that session.
