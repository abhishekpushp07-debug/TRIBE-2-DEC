#!/usr/bin/env bash
# shmetrics.sh <file.sh>: code lines (not blank, not a comment) and complexity per function, where complexity is 1 plus
# the decision points: each `if`, `elif`, `for`, `while`, `&&`, `||` and `case` arm other than `*)`, counted outside
# quoted strings and comments. Lines outside any function count as "(top level)".
set -euo pipefail
echo "code lines: $(grep -c -v -E '^\s*$|^\s*#' "$1")"
awk '
  /^\s*#/ || /^\s*$/ { next }
  /^[a-z_]+\(\) \{/ { fn = $1; sub(/\(\)/, "", fn) }
  { line = $0
    gsub(/"[^"]*"/, "S", line); gsub(/'"'"'[^'"'"']*'"'"'/, "S", line); sub(/[[:space:]]#[[:space:]].*$/, "", line)
    n = gsub(/\|\||&&/, "&", line)
    n += gsub(/(^|[;[:space:]])(if|elif|for|while)[[:space:]]/, "&", line)
    if (line ~ /(^|[[:space:]])case[[:space:]]/) n += gsub(/[^*]\)[[:space:]]/, "&", line)
    key = fn == "" ? "(top level)" : fn; c[key] += n; seen[key] = 1
    if ($0 ~ /^\}/ || $0 ~ /^[a-z_]+\(\) \{.*\}[[:space:]]*$/) fn = "" }
  END { for (k in seen) printf "  %-12s complexity %d\n", k, c[k] + 1 }' "$1" | sort
