#!/usr/bin/env bash
# D-247: keeps the branch of this machine in line with the factory's base. The head of the machine
# runs it in the background, with the longest time there is. Every four minutes it looks whether the
# newest base meets the branch in the same lines, and only then it brings the base in (base.sh).
#   bash plan/factory/watch.sh
# It ends when it needs the head, with base.sh's exit: 3 names the files where two works meet, 1
# says what is red. Mend that, `git add` it and start this again.
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd)
cd "$here/../.."
branch=$(git symbolic-ref --short HEAD)
made='openapi\.json|client\.gen\.ts|problems\.xml|/src/kotlin/|ProblemText\.kt|\.csv|^plan/factory/'
meets() { # the files where the base and the branch meet, without those that a program makes
  git merge-tree --write-tree --name-only --no-messages "$branch" FETCH_HEAD |
    tail -n +2 | grep -Ev "$made" || true
}
while true; do
  if [[ -e .git/MERGE_HEAD ]]; then
    bash "$here/base.sh"
  elif git fetch -q origin claude/drama-base; then
    met=$(meets)
    if [[ -n "$met" ]]; then
      bash "$here/base.sh"
    fi
  fi
  sleep 240
done
