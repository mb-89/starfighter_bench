#!/usr/bin/env bash
# Deletes the claude/* branches on GitHub (and their local copies) that are fully merged into main.
# A branch with commits that are not on main is kept and listed. Run from a clone of the repository:
#   scripts/delete-merged-claude-branches.sh            delete
#   scripts/delete-merged-claude-branches.sh --dry-run  only show what it would do
set -euo pipefail
dry=0; [ "${1:-}" = "--dry-run" ] && dry=1
git fetch --prune origin
for ref in $(git for-each-ref --format='%(refname:strip=3)' 'refs/remotes/origin/claude/*'); do
  ahead=$(git rev-list --count "origin/main..origin/$ref")
  if [ "$ahead" -eq 0 ]; then
    echo "delete $ref (merged into main)"
    [ $dry -eq 1 ] || git push origin --delete "$ref"
  else
    echo "keep   $ref ($ahead commits not on main)"
  fi
done
for b in $(git for-each-ref --format='%(refname:strip=2)' 'refs/heads/claude/*'); do
  if [ "$(git rev-list --count "origin/main..$b")" -eq 0 ]; then
    echo "delete local $b"
    [ $dry -eq 1 ] || git branch -D "$b" 2>/dev/null || echo "  (checked out here; switch to main first)"
  fi
done
