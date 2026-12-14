#!/usr/bin/env bash
# P001-A.LINT 1a (D-200 choices 3, 14, M7): the checks no linter has, on the own files lint.mk
# gives it. Each message names its fix. Each marker below has a bracket, so this file holds none.
set -uo pipefail
status=0
fail() {
  echo "$1"
  status=1
}
words='no[q]a|type:[[:space:]]*[i]gnore|m[y]py:|p[y]right:|r[u]ff:|[f]mt:[[:space:]]*(off|on|skip)'
words+='|[y]apf:[[:space:]]*(disable|enable)|prettier-[i]gnore|jscpd:[i]gnore|lizard [f]orgive'
words+='|shellcheck[[:space:]].*[d]isable|eslint-[d]isable|eslint-[e]nable'
words+='|@ts-([i]gnore|[e]xpect-error|[n]ocheck)'
# A directive anywhere after a comment sign, in any letter case, with keys before it or not.
marker="(#|//|/\\*|\\*).*($words)"
inline="an inline exception, whatever D-number it names (choice 14). Fix: change the code; an"
inline+=" exception is a per-file entry in scripts/lint/ naming its D-NNN, with its register line."
for f in "$@"; do
  while IFS=: read -r n _; do
    fail "$f:$n: $inline"
  done < <(grep -n -i -E "$marker" "$f")
  name=${f##*/}
  # A file with no dot in its name is shell here: lint.mk fails any other shebang on it.
  case "$name" in
  *.sh | *.bash | "${name%%.*}")
    wide=$(awk -v f="$f" 'length > 100 { print f ":" FNR ": " length " columns > 100" }' "$f")
    [[ -z "$wide" ]] || fail "$wide (choice 3). Fix: break the line; shfmt has no width."
    ;;
  *.py)
    cap=250 why="D-200"
    [[ "$f" != scripts/progress.py ]] || cap=420 why="D-166, as D-200 amends it"
    n=$(grep -c -v -E '^[[:space:]]*(#|$)' "$f")
    ((n <= cap)) || fail "$f: $n code lines > $cap ($why). Fix: cut features and branches (D16)."
    ;;
  *) ;;
  esac
done
exit "$status"
