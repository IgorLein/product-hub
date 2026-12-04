#!/usr/bin/env bash

set -euo pipefail

echo "### Working tree status"
git status --short --untracked-files=all

echo
echo "### Staged changes summary"
git diff --cached --stat

echo
echo "### Unstaged changes summary"
git diff --stat

echo
echo "### Recent commits"
git log -5 --oneline