#!/usr/bin/env bash
# D-246: takes the machine's branch and the factory's base into one seat, tests the seat's unit on
# that, and brings the whole into the machine's branch and to GitHub.
#   bash plan/factory/deliver.sh <unit>     in the seat's worktree, with its env.sh loaded; as often
#                                           as you like
# Exit 0: delivered. 2: a wrong call or uncommitted work. 3: two works meet in the same lines and
# the files are listed: solve them here by meaning, commit through the hook, run this again.
# 1: something is red, solve it here.
set -euo pipefail
unit=${1:?the unit\'s name}
main=$(dirname "$(git rev-parse --path-format=absolute --git-common-dir)")
branch=$(git -C "$main" symbolic-ref --short HEAD)
seat=/tmp/tribe-seat-$(git symbolic-ref --short HEAD)
claims=plan/depth/proofs/$unit.csv
client=packages/contracts/src/client.gen.ts
phone_client=mobile/src/api/client.gen.ts
generated=(packages/contracts/openapi.json packages/contracts/src "$phone_client")
app=apps/android/app/src/main
generated+=("$app/res/values/problems.xml" "$app/res/values-hi/problems.xml")
generated+=("$app/kotlin/dev/tribe/app/ui/ProblemText.kt")
packages=(packages/validators packages/policy packages/store packages/fixtures)
packages+=(apps/api apps/worker packages/contracts)
gradle=(./gradlew --offline --no-daemon --max-workers=2 -Dorg.gradle.jvmargs=-Xmx2g)
gradle+=(-Dkotlin.compiler.execution.strategy=in-process :app:assembleDebug :app:testDebugUnitTest)
stop() {
  echo "deliver: $2" >&2
  exit "$1"
}
commit() {
  git -c core.hooksPath=.githooks commit -q -m "$1" -m "$(cat "$seat/trailer.txt")"
}

[[ "$(git rev-parse --show-toplevel)" != "$main" ]] || stop 2 "run it in a seat, not in $main"
[[ "$branch" != tribe && "$branch" != main ]] || stop 2 "$main stands on $branch"
[[ -f "$claims" ]] || stop 2 "$claims is not there"
git checkout -q -- "${generated[@]}" # what a seat generated for its own tests is made again below
[[ -z "$(git status --porcelain --untracked-files=no)" ]] || stop 2 "commit your work first"

log=$(mktemp)
quiet() { "$@" >"$log" 2>&1 || {
  tail -c 3000 "$log"
  stop 1 "$* is red"
}; }
exec 9>"$main/.git/deliver.lock"
for ((turn = 0; ; turn++)); do # the head may be joining the base in $main
  flock -w 1500 9 || stop 1 "another seat has been delivering for 25 minutes"
  [[ -e "$main/.git/MERGE_HEAD" ]] || break
  [[ "$turn" -lt 60 ]] || stop 1 "a merge has been open in $main for 30 minutes"
  flock -u 9
  sleep 30
done
take() { # <commit> <its name>: both sides went through the hook, so a clean merge needs none
  local message=(-m "Merge $2 into $unit" -m "$(cat "$seat/trailer.txt")") left
  if git merge-base --is-ancestor "$1" HEAD; then return; fi
  if git merge -q --no-ff "${message[@]}" "$1" >"$log" 2>&1; then return; fi
  git rev-parse -q --verify MERGE_HEAD >/dev/null ||
    stop 1 "the merge of $2 did not begin: $(tail -c 1000 "$log")"
  left=$(python3 plan/factory/meet.py) || {
    echo "$left"
    stop 3 "these files of $2 meet; solve by meaning, build, commit, run this again"
  }
  git commit -q "${message[@]}"
}
take "$branch" "the machine's branch"
for wait in 2 4 8 16 0; do
  git fetch -q origin claude/drama-base && break
  [[ "$wait" -gt 0 ]] || stop 1 "GitHub gives no base; run this again later"
  sleep "$wait"
done
take "$(git rev-parse FETCH_HEAD)" "the base"

quiet npx tsc -b "${packages[@]}"
quiet npm run -s contract:gen
cp "$client" "$phone_client"
if ! git diff --quiet; then
  git add -- "${generated[@]}"
  commit "Contract: generated from the joined routes"
fi
quiet node db/lint.mjs db
quiet node db/testdb.mjs template
quiet python3 plan/tools/depth.py check
named() { # <ending ...>: the files of the unit's claims that end so
  python3 -c 'import csv, sys
with open(sys.argv[1]) as f:
    files = {r["file"] for r in csv.DictReader(f)}
print(*sorted(n for n in files if n.endswith(tuple(sys.argv[2:]))), sep="\n")' "$claims" "$@" |
    sed '/^$/d'
}
mapfile -t tests < <(named .mjs .ts)
classes='s#.*/src/test/(java|kotlin)/##; s#\.kt$##; s#/#.#g; s#^#--tests=#'
mapfile -t phone < <(named .kt | sed -E "$classes")
if [[ "${#phone[@]}" -gt 0 ]]; then
  (cd apps/android && quiet timeout 1500 "${gradle[@]}" "${phone[@]}")
fi
if [[ "${#tests[@]}" -gt 0 ]]; then
  timeout 1200 node --test --test-reporter=spec --test-concurrency=2 --test-timeout=120000 \
    "${tests[@]}" >"$log" 2>&1 || {
      grep -E '^ *(✖|ℹ (pass|fail))' "$log" | head -20
      stop 1 "tests of $unit are red after the join; the whole log is $log"
    }
fi
quiet bash scripts/secret-scan.sh
# The gate stops no delivery: a red log cannot be made up afterwards. Its lines go into the report.
node scripts/gate.mjs check >"$log" || python3 -c 'import json, sys
with open(sys.argv[1]) as f:
    print("lines of the gate for your report:", *json.load(f)["problems"], sep="\n  ")' "$log"
rm -f "$log"

git -C "$main" merge -q --ff-only "$(git rev-parse HEAD)"
for wait in 2 4 8 16 0; do
  git -C "$main" push -q origin "$branch" && break
  [[ "$wait" -gt 0 ]] || stop 1 "the push did not go through; the work stands in $branch"
  sleep "$wait"
done
green=$((${#tests[@]} + ${#phone[@]}))
echo "delivered $unit: $branch is at $(git rev-parse --short HEAD), $green test files green"
