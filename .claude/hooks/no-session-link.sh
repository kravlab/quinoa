#!/bin/sh
# Refuses input on stdin that carries a Claude Code session link or project
# thread link, so none reaches the repository or GitHub. As a PreToolUse hook
# it reads a tool call (a commit message, a PR or issue body, a file): exit 2
# blocks the call and shows the message to Claude. The commit-msg job of
# lefthook.yml feeds it the commit message: any failure stops the commit.
set -eu

if grep -qE 'claude\.ai/code/(session_|project/chan_)[A-Za-z0-9]'; then
  echo "Blocked: found a Claude Code session link or project thread link (claude.ai/code/session_…, claude.ai/code/project/chan_…). Remove it and retry." >&2
  exit 2
fi
