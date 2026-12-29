#!/usr/bin/env bash
# Gives cloud sessions the Node version that .node-version names and the WebKit
# of the project's Playwright, as in CI.
# The setup script of the cloud environment runs it as root, before the session
# starts, with the path of the checkout: claude_env_setup.sh <checkout>
# NVM_DIR names the nvm to use and PLAYWRIGHT_BROWSERS_PATH the directory of the
# browsers, by default those of the image.
# Node comes first: a session has it even when the rest fails or runs out of time.
set -euo pipefail

version=$(<"$1/.node-version")
export NVM_DIR=${NVM_DIR:-/opt/nvm}

. "$NVM_DIR/nvm.sh" --no-use
# -b: no build from source, which would outlast the time limit of the setup.
nvm install -b "$version"

# ~/.local/bin comes before the image's own Node on the PATH of a session.
mkdir -p ~/.local/bin
ln -sf "$NVM_BIN/node" ~/.local/bin/node

# The image has only Chromium, and `pnpm gate` also runs tests in WebKit.
cd "$1"
export PLAYWRIGHT_BROWSERS_PATH=${PLAYWRIGHT_BROWSERS_PATH:-/opt/pw-browsers}
pnpm install --frozen-lockfile
# Without the variable Playwright may remove the image's browsers as unused.
PLAYWRIGHT_SKIP_BROWSER_GC=1 pnpm exec playwright install --with-deps webkit
