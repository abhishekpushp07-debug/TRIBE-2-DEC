#!/usr/bin/env bash
# P001 (REQ-1022, JRN-1014), VD-103: scan text files for secrets. It prints file names and
# counts, never a matched value.
#   bash scripts/secret-scan.sh             every file a commit can hold: tracked, or not ignored
#   bash scripts/secret-scan.sh --staged    the staged content of what the next commit changes
#   bash scripts/secret-scan.sh --history <commit>   all that came after this commit, also what a
#                                           later one took out again: files and messages (VD-919.01)
#   bash scripts/secret-scan.sh <path>...   these files and folders, from the repository's root
#   bash scripts/secret-scan.sh --selftest  prove that planted secrets are found
# Exit 0: no hit. Exit 1: a hit. Exit 2: a wrong call, something that could not be read, or
# nothing to read; only a commit that changes no text may be empty (VD-103.03).
set -uo pipefail
stop() {
  echo "secret-scan: $1" >&2
  exit 2
}
cd "$(dirname "$0")/.." || exit 2 # the repository this script lives in
tmp=$(mktemp -d) || exit 2
trap 'rm -rf "$tmp"' EXIT

if [[ "${1:-}" = --selftest ]]; then # P005 U
  printf -- '-----BEGIN %s-----\nMIIplanted\n' "RSA PRIVATE KEY" >"$tmp/k.pem"
  printf 'key=AKIA%s\n' ABCDEFGHIJKLMNOP >"$tmp/aws.txt"
  printf 'url=postgresql://u:%s@h/db\n' plantedpw99 >"$tmp/db.txt"
  n=$(bash "$0" "$tmp" 2>/dev/null | sed -nE 's/^total hits: ([0-9]+)/\1/p')
  echo "selftest: planted 3, found $n"
  [[ "$n" = 3 ]]
  exit
fi

# Every role password, from the env file scripts/pg-bootstrap.sh writes beside the main
# checkout's data dir (P001-A.E).
common=$(git rev-parse --path-format=absolute --git-common-dir 2>/dev/null)
PGDATA=${PGDATA:-$(dirname "$common")/.pgdata}
ENVF=${PGAPP_ENV:-$(dirname "$PGDATA")/.pgdata-app.env}

# Of the paths given, each ended by a NUL byte, the files that are there; a link is not read.
files() {
  while IFS= read -r -d '' f; do
    if [[ -f "$f" && ! -L "$f" ]]; then printf '%s\0' "$f"; fi
  done
}
# Every file that came after commit $1, as <blob>/<path>, through an index of its own.
after() {
  git rev-parse --verify --quiet "$1^{commit}" >/dev/null || stop "no such commit: $1"
  [[ "$(git rev-list --count "$1..HEAD")" -gt 0 ]] || stop "no commit after $1"
  export GIT_INDEX_FILE="$tmp/index"
  if ! { git rev-list --objects "$1..HEAD" |
    git cat-file --batch-check='%(objecttype) %(objectname) %(rest)' |
    sed -nE 's#^blob ([0-9a-f]+) (.*)$#100644 \1 0\t\1/\2#p' | tr '\n' '\0' |
    git update-index -z --index-info &&
    git checkout-index -a --prefix="$tmp/history/" &&
    git log --format=%B "$1..HEAD" >"$tmp/history/commit messages"; }; then
    stop "git could not read the history"
  fi
}
case ${1:-} in
"")
  git ls-files -z --cached --others --exclude-standard | files >"$tmp/list" ||
    stop "git could not list the files"
  ;;
--staged)
  [[ $# -eq 1 ]] || stop "--staged takes no path"
  git diff --cached --name-only -z --no-renames --diff-filter=ACMT |
    git checkout-index -z --stdin --prefix="$tmp/staged/" ||
    stop "git could not read the staged files"
  mkdir -p "$tmp/staged" && cd "$tmp/staged" || exit 2
  find . -type f -printf '%P\0' >"$tmp/list"
  ;;
--history)
  [[ $# -eq 2 ]] || stop "--history takes one commit"
  mkdir "$tmp/history" && after "$2" && cd "$tmp/history" || exit 2
  find . -type f -printf '%P\0' >"$tmp/list"
  ;;
-*) stop "unknown option $1" ;;
*)
  for p in "$@"; do [[ -e "$p" ]] || stop "no such path: $p"; done
  find "$@" \( -name node_modules -o -name .git \) -prune -o -type f -print0 >"$tmp/list" ||
    stop "find failed"
  ;;
esac
files=$(tr -cd '\0' <"$tmp/list" | wc -c)
echo "files read: $files"
[[ "$files" -gt 0 || "${1:-}" = --staged ]] || stop "no file to read"

hits=0
scan() { # label, then grep's options and pattern. LC_ALL=C: text that is not UTF-8 is still text.
  local found n=0
  found=$(LC_ALL=C xargs -0 -r grep -lI "${@:2}" -- <"$tmp/list" 2>>"$tmp/errors")
  [[ -z "$found" ]] || n=$(wc -l <<<"$found")
  [[ -z "$found" ]] || echo "  in: ${found//$'\n'/$'\n'  in: }" >&2
  echo "$1: $n file(s)"
  hits=$((hits + n))
}
literal() { # label, a value this machine holds
  if [[ ${#2} -ge 12 ]]; then scan "$1" -F -e "$2"; else echo "$1: (not set)"; fi
}
if [[ -f "$ENVF" ]]; then
  checked=0
  for k in PG_MIGRATOR_URL PG_APP_USER_URL PG_APP_WORKER_URL PG_TEST_PROVISIONER_URL; do
    v=$(sed -nE "s#^$k=[a-z]+://[^:]+:([^@]+)@.*#\\1#p" "$ENVF")
    [[ ${#v} -ge 12 ]] && checked=$((checked + 1))
    literal "the $k password" "$v"
  done
  echo "role passwords: $checked of 4 checked"
else
  echo "role passwords: no env file at $ENVF; not checked"
fi
literal "EMERGENT_LLM_KEY value" "${EMERGENT_LLM_KEY:-}"
literal "EMERGENT_EMAIL_KEY value" "${EMERGENT_EMAIL_KEY:-}"
scan "private key block" -E -e 'BEGIN (RSA |EC |OPENSSH )?PRIVATE KEY'
scan "JWT-shaped token" -E -e 'eyJ[A-Za-z0-9_-]{10,}\.eyJ[A-Za-z0-9_-]{10,}\.'
scan "postgres URL with a password" -E -e 'postgres(ql)?://[^:/ ]+:[^@/ ]{6,}@'
scan "AWS-style access key" -E -e 'AKIA[0-9A-Z]{16}'
token='gh[pousr]_[A-Za-z0-9]{30,}|xox[abposr]-[A-Za-z0-9-]{10,}'
token+='|sk[-_](live_|test_)?[A-Za-z0-9]{20,}'
scan "provider token" -E -e "$token"
echo "total hits: $hits"
[[ ! -s "$tmp/errors" ]] || stop "$(head -n 1 "$tmp/errors")"
[[ "$hits" -eq 0 ]]
