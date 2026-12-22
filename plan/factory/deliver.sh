#!/usr/bin/env bash
# D-246: brings the committed work of one seat into the machine's branch and pushes that branch.
#   bash plan/factory/deliver.sh <unit>     in the seat's worktree, with its env file loaded; as often as you like
# Exit 0: delivered. 2: a wrong call or uncommitted work. 3: two works meet in the same lines, the files are
# listed: solve them here by meaning, commit through the hook, run this again. 1: something is red, solve it here.
set -euo pipefail
unit=${1:?the unit\'s name}
main=$(dirname "$(git rev-parse --path-format=absolute --git-common-dir)")
branch=$(git -C "$main" symbolic-ref --short HEAD)
generated=(packages/contracts/openapi.json packages/contracts/src mobile/src/api/client.gen.ts)
seat=/tmp/tribe-seat-$(git symbolic-ref --short HEAD)
commit() { git -c core.hooksPath=.githooks commit -q -m "$1" -m "$(cat "$seat/trailer.txt")"; }
stop() {
  echo "deliver: $2" >&2
  exit "$1"
}

[[ "$(git rev-parse --show-toplevel)" != "$main" ]] || stop 2 "run it in a seat, not in the machine's own checkout"
[[ "$branch" != tribe && "$branch" != main ]] || stop 2 "the machine's checkout stands on $branch, not on a branch of its own"
[[ -f "plan/depth/proofs/$unit.csv" ]] || stop 2 "plan/depth/proofs/$unit.csv is not there"
git checkout -q -- "${generated[@]}" # what a seat generated for its own tests is made again below
[[ -z "$(git status --porcelain --untracked-files=no)" ]] || stop 2 "commit your work first"

log=$(mktemp)
quiet() { "$@" >"$log" 2>&1 || {
  tail -c 3000 "$log"
  stop 1 "$* is red"
}; }
exec 9>"$main/.git/deliver.lock"
flock -w 1500 9 || stop 1 "another seat has been delivering for 25 minutes"
if ! git merge-base --is-ancestor "$branch" HEAD; then
  git merge -q --no-ff --no-commit "$branch" || {
    git diff --name-only --diff-filter=U
    stop 3 "these files meet; solve, commit, run this again"
  }
  commit "Merge the machine's branch into $unit"
fi

quiet npx tsc -b packages/validators packages/policy packages/store packages/fixtures apps/api apps/worker packages/contracts
quiet npm run -s contract:gen
cp packages/contracts/src/client.gen.ts mobile/src/api/client.gen.ts
if ! git diff --quiet; then
  git add -- "${generated[@]}"
  commit "Contract: generated from the joined routes"
fi
quiet node db/lint.mjs db
quiet node db/testdb.mjs template
quiet python3 plan/tools/depth.py check
named() { # the files of the unit's claims that end so
  python3 -c 'import csv, sys
print(*sorted({r["file"] for r in csv.DictReader(open(sys.argv[1])) if r["file"].endswith(tuple(sys.argv[2:]))}), sep="\n")' \
    "plan/depth/proofs/$unit.csv" "$@" | sed '/^$/d'
}
mapfile -t tests < <(named .mjs .ts)
mapfile -t phone < <(named .kt | sed -E 's#.*/src/test/(java|kotlin)/##; s#\.kt$##; s#/#.#g; s#^#--tests=#')
if [[ "${#phone[@]}" -gt 0 ]]; then
  (
    cd apps/android
    quiet timeout 1500 ./gradlew --offline --no-daemon --max-workers=2 -Dorg.gradle.jvmargs=-Xmx2g \
      -Dkotlin.compiler.execution.strategy=in-process :app:assembleDebug :app:testDebugUnitTest "${phone[@]}"
  )
fi
if [[ "${#tests[@]}" -gt 0 ]]; then
  timeout 1200 node --test --test-reporter=spec --test-concurrency=2 --test-timeout=120000 "${tests[@]}" >"$log" 2>&1 || {
    grep -E '^ *(✖|ℹ (pass|fail))' "$log" | head -20
    stop 1 "tests of $unit are red after the join; the whole log is $log"
  }
fi
quiet bash scripts/secret-scan.sh
# The gate does not stop a delivery: a red log cannot be made up afterwards. Its lines go into the report.
node scripts/gate.mjs check >"$log" || python3 -c 'import json, sys
print("name these lines of the gate in your report:", *json.load(open(sys.argv[1]))["problems"], sep="\n  ")' "$log"
rm -f "$log"

git -C "$main" merge -q --ff-only "$(git rev-parse HEAD)"
for wait in 2 4 8 16 0; do
  git -C "$main" push -q origin "$branch" && break
  [[ "$wait" -gt 0 ]] || stop 1 "the push did not go through; the work stands in the machine's branch"
  sleep "$wait"
done
echo "delivered $unit: $branch is at $(git rev-parse --short HEAD), $((${#tests[@]} + ${#phone[@]})) test files green"
