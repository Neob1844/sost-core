#!/bin/sh
# Installs the AEGIS pre-commit hook in this clone (hooks are shared by all its worktrees). Idempotent:
# a pre-existing non-AEGIS hook is kept once as pre-commit.before-aegis and still runs after the AEGIS scan.
set -e
top=$(git rev-parse --show-toplevel); hooks=$(git rev-parse --git-path hooks)
mkdir -p "$hooks"
if [ -e "$hooks/pre-commit" ] && ! grep -q "SOST AEGIS pre-commit hook" "$hooks/pre-commit"; then
  if [ -e "$hooks/pre-commit.before-aegis" ]; then
    echo "refusing: both a foreign pre-commit and pre-commit.before-aegis exist; merge them by hand" >&2; exit 1
  fi
  mv "$hooks/pre-commit" "$hooks/pre-commit.before-aegis"
  echo "existing pre-commit hook kept as $hooks/pre-commit.before-aegis (still runs after AEGIS)"
fi
cp "$top/tools/aegis/pre-commit" "$hooks/pre-commit"; chmod +x "$hooks/pre-commit"
echo "AEGIS pre-commit hook installed in $hooks"
