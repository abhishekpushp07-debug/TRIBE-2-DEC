#!/usr/bin/env bash
# D-247: brings the factory's newest base into the branch of this machine and pushes it. The head of
# the machine runs it in the checkout; the seats go on working and meet the base at their next
# delivery.
#   bash plan/factory/base.sh
# Exit 0: done. 3: two works meet and the files are listed: solve them here by meaning, so that both
# works stay, `git add` them, run this again. 1: something is red: mend it here, run this again.
set -euo pipefail
cd "$(dirname "$0")/../.."
export PATH=${NODE24:-/opt/node24/bin}:$PATH
unset NODE_OPTIONS
client=packages/contracts/src/client.gen.ts
app=apps/android/app/src/main
made=(packages/contracts/openapi.json packages/contracts/src mobile/src/api/client.gen.ts)
made+=("$app/res/values/problems.xml" "$app/res/values-hi/problems.xml")
made+=("$app/kotlin/dev/tribe/app/ui/ProblemText.kt")
packages=(packages/validators packages/policy packages/store packages/fixtures)
packages+=(apps/api apps/worker packages/contracts)
stop() {
  echo "base: $2" >&2
  exit "$1"
}
log=$(mktemp)
quiet() { "$@" >"$log" 2>&1 || {
  tail -c 3000 "$log"
  stop 1 "$* is red"
}; }
# This file is there while a merge is not committed.
open=.git/MERGE_HEAD
patient() { # GitHub may be away for a moment
  for wait in 2 4 8 16 0; do
    "$@" && return
    [[ "$wait" -gt 0 ]] || stop 1 "GitHub does not answer: $*"
    sleep "$wait"
  done
}

branch=$(git symbolic-ref --short HEAD)
[[ "$branch" != tribe && "$branch" != main ]] || stop 1 "the checkout stands on $branch"
exec 9>.git/deliver.lock
flock -w 1500 9 || stop 1 "a seat has been delivering for 25 minutes"
if [[ ! -e "$open" ]]; then
  [[ -z "$(git status --porcelain --untracked-files=no)" ]] || stop 1 "commit your work first"
  patient git fetch -q origin claude/drama-base
  git merge -q --no-ff --no-commit FETCH_HEAD >"$log" 2>&1 || [[ -e "$open" ]] ||
    stop 1 "the merge did not begin: $(tail -c 1000 "$log")"
fi
if [[ -e "$open" ]]; then
  left=$(python3 plan/factory/meet.py) || {
    echo "$left"
    stop 3 "these files meet; both works stay; git add them and run this again"
  }
  quiet npx tsc -b "${packages[@]}"
  quiet npm run -s contract:gen
  cp "$client" mobile/src/api/client.gen.ts
  git add -- "${made[@]}"
  quiet python3 plan/tools/depth.py check
  # No head here: with several seats it closes the pipe on cat, and pipefail ends the script.
  trailer=$(awk 'NR <= 2' /tmp/tribe-seat-*/trailer.txt)
  quiet git -c core.hooksPath=.githooks commit -m "Merge the factory's base" -m "$trailer"
fi
quiet bash scripts/secret-scan.sh
patient git push -q origin "$branch"
rm -f "$log"
echo "base: $branch is at $(git rev-parse --short HEAD)"
