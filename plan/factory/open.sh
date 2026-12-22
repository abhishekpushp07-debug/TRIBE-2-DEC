#!/usr/bin/env bash
# D-246: opens the seats of one machine: the machine itself, then for each seat a worktree, a
# database cluster and a folder /tmp/tribe-seat-<seat> with env.sh, trailer.txt and tmp/. It may run
# again at any time.
#   bash plan/factory/open.sh M1 <link of this session for the commit trailer>
#   bash plan/factory/open.sh P2 <link> p2a     only this seat, as a guest on another machine
set -euo pipefail
machine=${1:?machine} session=${2:?session link}
shift 2
cd "$(dirname "$0")/../.."
mapfile -t seats < <(python3 plan/factory/units.py seats "$machine")
[[ "${#seats[@]}" -gt 0 ]] || {
  echo "open: units.csv has no machine $machine" >&2
  exit 2
}
args=args.json
if [[ $# -gt 0 ]]; then seats=("$@") args=args-$1.json; fi
bash scripts/new-machine.sh
if [[ "$machine" = P* ]]; then bash scripts/new-machine.sh --android; fi
run=node_modules/.factory # git ignores it, and the tool that runs lane.js wants it in the checkout
mkdir -p "$run"
python3 plan/factory/units.py args "$machine" "$@" >"$run/$args"
port=5461
for seat in "${seats[@]}"; do
  place=/tmp/tribe-seat-$seat
  mkdir -p "$place/tmp"
  if [[ $# -gt 0 ]]; then # a guest's port comes from its row, so that no two guests meet
    port=$((5400 + $(grep -n "^$machine,${seat: -1}," plan/factory/units.csv | cut -d: -f1)))
  fi
  out=$(bash scripts/new-machine.sh lane "$seat" "$port")
  {
    grep '^export ' <<<"$out"
    echo "unset NODE_OPTIONS"
    echo "export GIT_AUTHOR_NAME=Claude GIT_AUTHOR_EMAIL=noreply@anthropic.com"
    echo "export GIT_COMMITTER_NAME=Claude GIT_COMMITTER_EMAIL=noreply@anthropic.com"
    [[ ! -d "$HOME/android-sdk" ]] || echo "export ANDROID_HOME=$HOME/android-sdk"
    sed -n 's/^cd /cd /p' <<<"$out"
  } >"$place/env.sh"
  printf '%s\n' "Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>" \
    "Claude-Session: $session" >"$place/trailer.txt"
  echo "seat $seat: $(sed -n 's/^cd //p' <<<"$out"), port $port, $place"
  port=$((port + 1))
done
# Last, because the seats' node_modules are hard links of this one, and the tool that runs lane.js
# takes no file with two names.
cp --remove-destination plan/factory/lane.txt "$run/lane.js"
