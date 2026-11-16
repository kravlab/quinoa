#!/bin/bash
# Installs the pre-commit hook (lefthook.yml) in Claude Code cloud
# sessions, whose containers have go but neither mise nor lefthook.
# Locally the copier task installs it once, so this does nothing there.
set -euo pipefail

if [ "${CLAUDE_CODE_REMOTE:-}" != "true" ]; then
  exit 0
fi

cd "$CLAUDE_PROJECT_DIR"
bin="$(go env GOPATH)/bin"
echo "export PATH=\"$bin:\$PATH\"" >> "$CLAUDE_ENV_FILE"

# A later session keeps a lefthook that runs, however old it is, and
# replaces only a missing or broken one. `go install` does not apply
# minimum_release_age of mise.toml, and it may pick a different version
# from the one mise installs locally.
if [ ! -x "$bin/lefthook" ] || ! "$bin/lefthook" version >/dev/null 2>&1; then
  go install "github.com/evilmartians/lefthook/v2@latest"
fi
"$bin/lefthook" install
