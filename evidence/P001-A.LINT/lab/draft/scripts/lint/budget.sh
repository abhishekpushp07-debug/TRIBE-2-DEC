#!/usr/bin/env bash
# D15/D16 checks no linter has: file size budgets, silent default arms, suppressions without a register entry.
# Usage: bash scripts/lint/budget.sh FILE... (the caller passes the project's own .py and .sh files). Each message says the fix.
set -euo pipefail
status=0
fail() { echo "$*"; status=1; }
for f in "$@"; do
  case "$f" in
    *.py)
      n=$(grep -cvE '^[[:space:]]*(#|$)' "$f" || true)
      ((n <= 250)) || fail "$f: $n code lines > 250. Fix: cut branches and features (D16 simplify pass); do not split into more layers."
      while IFS=: read -r line _; do
        fail "$f:$line: a silent default arm hides new variants. Fix: list every variant and end with 'case _: assert_never(x)' (or raise, for text parsed at a boundary)."
      done < <({ grep -nE -A1 '^[[:space:]]*case _( as [a-z_]+)?:[[:space:]]*$' "$f" | grep -E '^[0-9]+-'
        grep -nE '^[[:space:]]*case _( as [a-z_]+)?:[[:space:]]*[^[:space:]#]' "$f"; } | grep -vE 'assert_never|raise ' | sed -E 's/^([0-9]+)-/\1:/' || true)
      ;;
    *.sh)
      n=$(wc -l < "$f")
      ((n <= 100)) || fail "$f: $n lines > 100. Fix: move the logic to a Node or Python script; keep shell for running commands (Google Shell Style Guide)."
      ;;
    *) fail "$f: not a .py or .sh file" ;;
  esac
  while IFS=: read -r line _; do
    fail "$f:$line: a suppression without a register entry. Fix: remove it, or end the comment with the reason and its D-<number>."
  done < <(grep -nE '#[[:space:]]*(noqa|type:[[:space:]]*ignore|mypy:|pyright:[[:space:]]*(ignore|basic|standard)|ruff:[[:space:]]*(noqa|ignore|disable|file-ignore)|shellcheck[[:space:]]+disable)' "$f" | grep -vE 'D-[0-9]+' || true)
done
exit "$status"
