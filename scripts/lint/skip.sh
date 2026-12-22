#!/usr/bin/env bash
# P001-A.LINT 1a (D-200 choices 7-9; spec R4): writes scripts/lint/skip.txt. Folder lines: the
# top-level folders with lintable files outside scripts, apps, packages, db and plan (the head's
# ruling on L8C-21). File lines: each own file, a package.json among them, that `make lint` names at
# the base (git merge-base HEAD tribe) or at a commit given, with the pocket its last commit there
# names. Usage: bash scripts/lint/skip.sh [COMMIT...]
set -euo pipefail
cd "$(git rev-parse --show-toplevel)"
here=$PWD
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
lintable='\.(ts|mts|cts|tsx|js|mjs|cjs|jsx|py|pyi|sh|bash)$|(^|/)package\.json$'
revs=("$(git merge-base HEAD tribe)" "$@")

folders() {
  git ls-tree -r --name-only "$1" | grep -E "$lintable" |
    grep -v -E '^(scripts|apps|packages|db|plan)/' | grep / | cut -d/ -f1 | sed 's|$|/|' || true
}

# The pocket the latest commit naming one names, else the phase the latest commit names.
pocket() {
  local log id
  log=$(git log --format=%s "$1" -- "$2")
  id=$(grep -o -E 'P0[0-9]{2}-[A-Z]\.[A-Z0-9]+' <<<"$log" | head -n 1 || true)
  [[ -n "$id" ]] || id=$(grep -o -E '^P0[0-9]{2}' <<<"$log" | head -n 1 || true)
  echo "${id:-none}"
}

# The files of commit $1 that log $2 names (never LINT's own files, which commit $1 lacks).
failing() {
  git ls-tree -r --name-only "$1" -- scripts apps packages db plan | grep -E "$lintable" |
    while read -r f; do
      re=${f//./\\.}
      if grep -q -E "(^|[[:space:]])$re([:( ]|\\.orig|$)" "$2"; then
        echo "$f"
      fi
    done
}

# The files that pull a listed file into tsc's program in tree $1 (tsc --explainFiles), so
# fail with it: tsc checks what a file imports.
importers() {
  (cd "$1" && "$here/node_modules/.bin/tsc" -p .lint/tsconfig.json --explainFiles || true) |
    awk -v q="'" 'FILENAME == ARGV[1] { listed[$1] = 1; next }
      /^[^ ]/ { file = $0; next }
      (file in listed) && index($0, " from file " q) {
        rest = substr($0, index($0, " from file " q) + 12)
        print substr(rest, 1, index(rest, q) - 1)
      }' "$2" -
}

# The list that makes `make lint` pass at commit $1: its scripts, apps, packages, db and plan in a
# new repository, LINT's files from here; each round adds the files the last run named and their
# importers.
named() {
  local tree="$work/$1" log="$work/$1.log" list="$work/$1/scripts/lint/skip.txt" top round
  mkdir -p "$tree/scripts/lint"
  mapfile -t top < <(git ls-tree --name-only "$1" -- scripts apps packages db plan)
  git archive "$1" -- "${top[@]}" | tar -x -C "$tree"
  cp lint.mk package.json package-lock.json "$tree/"
  mkdir -p "$tree/.lint"
  cp .lint/{npm,pip}.stamp "$tree/.lint/"
  cp -r scripts/lint/. "$tree/scripts/lint/"
  printf '' >"$list"
  ln -s "$here/node_modules" "$here/.venv-lint" "$tree/"
  git -C "$tree" init -q
  git -C "$tree" config core.hooksPath .githooks
  printf '/node_modules\n/.venv-lint\n/.lint\n' >"$tree/.git/info/exclude"
  git -C "$tree" add -A
  git -C "$tree" -c user.name=skip -c user.email=skip@example.invalid -c core.hooksPath=/dev/null \
    commit -q -m skip
  for round in 1 2 3 4 5; do
    if make -s -C "$tree" -f lint.mk lint BASE=HEAD >"$log" 2>&1; then
      cat "$list"
      return 0
    fi
    sed -i 's/\x1b\[[0-9;]*m//g' "$log"
    {
      cat "$list"
      failing "$1" "$log"
      importers "$tree" "$list"
    } | sort -u >"$work/next"
    if cmp -s "$work/next" "$list"; then break; fi
    cp "$work/next" "$list"
  done
  echo "skip.sh: $1 still fails after round $round:" >&2
  tail -n 20 "$log" >&2
  return 1
}

{
  for rev in "${revs[@]}"; do folders "$rev"; done | sort -u
  for rev in "${revs[@]}"; do
    named "$rev" | while read -r f; do echo "$f $(pocket "$rev" "$f")"; done
  done | sort -s -u -k1,1
} >"$work/skip.txt"
cp "$work/skip.txt" scripts/lint/skip.txt
