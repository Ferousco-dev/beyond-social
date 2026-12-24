#!/usr/bin/env bash
# Says whether the server needs its checks: "true" when anything the server is
# built, tested or deployed from differs from the base commit, "false" when
# only other files changed. When it cannot tell, it says "true", so the checks
# run. Run from the repository root:
#   server/scripts/server-changed.sh <base commit>
set -uo pipefail

base="${1:-}"
if [ -z "$base" ] || ! git cat-file -e "$base^{commit}" 2>/dev/null; then
  echo true
  exit 0
fi
git diff --quiet "$base" HEAD -- server .github render.yaml
case $? in
  0) echo false ;;
  *) echo true ;;
esac
