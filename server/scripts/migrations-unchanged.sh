#!/usr/bin/env bash
# A database change that may already be live is never edited, renamed or deleted:
# the API checks each applied file's checksum at start and refuses to run if one
# changed. A fix is always a new numbered file. Run from the repository root:
#   server/scripts/migrations-unchanged.sh <base commit>
set -euo pipefail

base="${1:?usage: migrations-unchanged.sh <base commit>}"
changed=$(git diff --name-status --no-renames "$base...HEAD" -- server/migrations | grep -v '^A' || true)
if [ -n "$changed" ]; then
  echo "These database changes already exist and must not be edited, renamed or deleted." >&2
  echo "Undo the edit and add a new numbered file instead:" >&2
  echo "$changed" >&2
  exit 1
fi
added=$(git diff --name-only --diff-filter=A "$base...HEAD" -- server/migrations | wc -l | tr -d ' ')
echo "Database changes: $added new, none edited."
