#!/usr/bin/env bash
# P001-A.LINT 1a (D-200 choices 7-9; spec R4): writes scripts/lint/skip.txt. Folder lines: the
# top-level folders with lintable files outside scripts, apps, packages and db. File lines: each own
# file that `make lint` names at the base (git merge-base HEAD tribe) or at a commit given, with the
# pocket its last commit there names. Usage: bash scripts/lint/skip.sh [COMMIT...]
set -euo pipefail
cd "$(git rev-parse --show-toplevel)"
here=$PWD
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
lintable='\.(ts|mts|cts|js|mjs|cjs|py|sh)$'
revs=("$(git merge-base HEAD tribe)" "$@")

folders() {
  git ls-tree -r --name-only "$1" | grep -E "$lintable" |
    grep -v -E '^(scripts|apps|packages|db)/' | grep / | cut -d/ -f1 | sed 's|$|/|' || true
}

pocket() {
  local id
  id=$(git log --format=%s "$1" -- "$2" | grep -o -E 'P0[0-9]{2}-[A-Z]\.[A-Z0-9]+' |
    head -n 1 || true)
  echo "${id:-none}"
}

# The own files `make lint` names at commit $1: its four folders in a new repository, with
# LINT's files from here.
named() {
  local tree="$work/$1" log="$work/$1.log" top f re
  mkdir -p "$tree/scripts/lint"
  mapfile -t top < <(git ls-tree --name-only "$1" -- scripts apps packages db)
  git archive "$1" -- "${top[@]}" | tar -x -C "$tree"
  cp lint.mk package.json "$tree/"
  cp -r scripts/lint/. "$tree/scripts/lint/"
  printf '' >"$tree/scripts/lint/skip.txt"
  ln -s "$here/node_modules" "$here/.venv-lint" "$tree/"
  git -C "$tree" init -q
  printf '/node_modules\n/.venv-lint\n/.lint\n' >"$tree/.git/info/exclude"
  git -C "$tree" add -A
  git -C "$tree" -c user.name=skip -c user.email=skip@example.invalid -c core.hooksPath=/dev/null \
    commit -q -m skip
  { make -s -C "$tree" -f lint.mk lint BASE=HEAD 2>&1 || true; } | sed 's/\x1b\[[0-9;]*m//g' >"$log"
  git -C "$tree" ls-files | grep -E "$lintable" | while read -r f; do
    re=${f//./\\.}
    if grep -q -E "(^|[[:space:]])$re([:( ]|\\.orig|$)" "$log"; then
      echo "$f"
    fi
  done
}

{
  for rev in "${revs[@]}"; do folders "$rev"; done | sort -u
  for rev in "${revs[@]}"; do
    named "$rev" | while read -r f; do echo "$f $(pocket "$rev" "$f")"; done
  done | sort -s -u -k1,1
} >"$work/skip.txt"
cp "$work/skip.txt" scripts/lint/skip.txt
