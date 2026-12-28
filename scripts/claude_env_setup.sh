#!/usr/bin/env bash
# Gives cloud sessions the Node version that .node-version names, as in CI.
# The setup script of the cloud environment runs it as root, before the session
# starts, with the path of the checkout: claude_env_setup.sh <checkout>
# NVM_DIR names the nvm to use, by default the one of the image.
set -euo pipefail

version=$(<"$1/.node-version")
export NVM_DIR=${NVM_DIR:-/opt/nvm}

. "$NVM_DIR/nvm.sh" --no-use
# -b: no build from source, which would outlast the time limit of the setup.
nvm install -b "$version"

# ~/.local/bin comes before the image's own Node on the PATH of a session.
mkdir -p ~/.local/bin
ln -sf "$NVM_BIN/node" ~/.local/bin/node
