#!/usr/bin/env bash
# D-246: makes a machine ready for builders, the way .github/workflows/check.yml readies its own.
# It asks nothing, prints the seconds of each step, stops at the first one that fails, and may run
# again at any time: what is there already is left alone.
#   bash scripts/new-machine.sh                      packages, tools, PostgreSQL 18 and the build
#   bash scripts/new-machine.sh lane <name> <port>   one builder's worktree and database cluster
#   bash scripts/new-machine.sh --android            SDK, Gradle and a debug build; the next builds
#                                                    need no network
# Run it as root, for apt-get and the database scripts. Exit 0: ready. Exit 1: the step that is
# named failed. Exit 2: a wrong call. NODE24 exists only so that the tests can use stubs.
set -uo pipefail
cd "$(dirname "$0")/.." || exit 1
ROOT=$PWD
NODE24=${NODE24:-/opt/node24/bin}
export PATH=$NODE24:$PATH
installed=node_modules/.installed-lock.json

usage() {
  echo "usage: bash scripts/new-machine.sh [lane <name> <port> | --android]" \
    "(name: a-z, 0-9 and -, at most 20; port: 1024 to 65535)" >&2
  exit 2
}
stop() {
  echo "new-machine: $1" >&2
  exit 1
}
step() { # <what> <command...>: quiet; its seconds, or one line that says what stopped it
  local what=$1 since=$SECONDS code log why
  shift
  log=$(mktemp -t new-machine.XXXXXX) || exit 1
  (
    set -e
    "$@"
  ) >"$log" 2>&1
  code=$?
  if ((code != 0)); then # an address in the output keeps its password to itself
    why=$(sed -E '/^[[:space:]]*$/d; s#://[^@ ]*@#://***@#g' "$log" | tail -n 1)
    stop "$what failed after $((SECONDS - since)) s (exit $code): $why [all of it: $log]"
  fi
  rm -f "$log"
  printf '%4d s  %s\n' $((SECONDS - since)) "$what"
}

full_history() { # a red log and the gate read the phase's base, which a shallow clone cuts off
  if [[ "$(git rev-parse --is-shallow-repository)" = true ]]; then
    git fetch --quiet --unshallow origin tribe
  fi
}
packages() { # npm ci deletes node_modules first, so a copy of the lock marks a whole install
  cmp -s package-lock.json "$installed" && return
  npm ci --no-audit --no-fund --loglevel=error
  cp package-lock.json "$installed"
}
apt_install() {
  [[ $# -gt 0 ]] || return 0
  apt-get update -qq
  DEBIAN_FRONTEND=noninteractive apt-get install -y -qq --no-install-recommends "$@"
}
media() { # the worker converts with ffmpeg; the plan's tests read a workbook
  local missing=()
  command -v ffmpeg || missing+=(ffmpeg)
  python3 -c "import openpyxl" || missing+=(python3-openpyxl)
  apt_install "${missing[@]}"
  python3 -c "import openpyxl"
}
cluster() { # the server, its roles and the template that test databases are cloned from
  bash scripts/pg-bootstrap.sh
  bash scripts/test-db.sh
}
postgres() {
  bash scripts/pg-install.sh
  cluster
}
build() { # the packages of check.yml's own build
  local part parts=(packages/validators packages/policy packages/fixtures packages/contracts)
  parts+=(apps/api apps/worker)
  for part in packages/store apps/issuer; do
    if [[ -d "$part" ]]; then parts+=("$part"); fi
  done
  npx tsc -b "${parts[@]}"
}
worktree() { # <folder> <branch>
  [[ -e "$1/.git" ]] || git worktree add --quiet -b "$2" "$1" HEAD
}
links() { # hard links: @tribe/* then leads to the lane's own packages, and npm ci stays apart
  if [[ ! -e node_modules ]]; then
    rm -rf node_modules.part
    cp -al "$ROOT/node_modules" node_modules.part
    mv node_modules.part node_modules
  fi
  [[ -e .venv-lint ]] || ln -s "$(readlink -f "$ROOT/.venv-lint")" .venv-lint
}
java_tools() {
  local missing=()
  [[ "$(javac -version 2>&1)" = *"javac 21."* ]] || missing+=(openjdk-21-jdk-headless)
  command -v unzip || missing+=(unzip)
  apt_install "${missing[@]}"
}

case ${1:-} in
"" | --android) [[ $# -le 1 ]] || usage ;;
lane)
  [[ $# -eq 3 && "$2" =~ ^[a-z0-9][a-z0-9-]{0,19}$ && "$3" =~ ^[1-9][0-9]{3,4}$ ]] || usage
  [[ "$3" -ge 1024 && "$3" -le 65535 ]] || usage
  ;;
*) usage ;;
esac
[[ "$(node --version 2>/dev/null)" = v24.* ]] || stop "Node 24 is not in $NODE24"

case ${1:-} in
lane)
  name=$2 dir=$(dirname "$ROOT")/tribe-$2
  export PGDATA=/tmp/tribe-pg-$name PGPORT=$3 PGAPP_ENV=/tmp/tribe-pg-$name.env
  export TESTDB_TEMPLATE=tribe_template_${name//-/}
  cmp -s package-lock.json "$installed" || stop "run bash scripts/new-machine.sh first"
  had=$(sed -n 's/^port = //p' "$PGDATA/postgresql.conf" 2>/dev/null)
  [[ "${had:-$PGPORT}" = "$PGPORT" ]] || stop "the cluster of $name is on port $had"
  if [[ -z "$had" ]] && (: <"/dev/tcp/127.0.0.1/$PGPORT") 2>/dev/null; then
    stop "port $PGPORT is taken by another server"
  fi
  step "worktree $dir on branch $name" worktree "$dir" "$name"
  cd "$dir" || exit 1
  step "node_modules and .venv-lint" links
  step "PostgreSQL 18 on port $PGPORT" cluster
  step "build" build
  echo "cd $dir"
  echo "export PATH=$NODE24:\$PATH"
  echo "export PGDATA=$PGDATA PGPORT=$PGPORT PGAPP_ENV=$PGAPP_ENV"
  echo "export TESTDB_TEMPLATE=$TESTDB_TEMPLATE"
  ;;
--android)
  flags=(--no-daemon --max-workers=2 -Dorg.gradle.jvmargs=-Xmx2g)
  flags+=(:app:assembleDebug :app:testDebugUnitTest)
  step "JDK 21 and unzip" java_tools
  export ANDROID_HOME=${ANDROID_HOME:-$HOME/android-sdk}
  step "Android SDK" bash scripts/p001/android-sdk.sh
  cd apps/android || exit 1
  step "Gradle" ./gradlew --version
  step "debug build and unit tests" ./gradlew "${flags[@]}"
  echo "export ANDROID_HOME=$ANDROID_HOME"
  echo "cd apps/android && ./gradlew --offline ${flags[*]}"
  ;;
*)
  step "git history" full_history
  step "npm packages" packages
  step "lint tools" make -s lint-tools
  step "ffmpeg and openpyxl" media
  step "PostgreSQL 18" postgres
  step "build" build
  echo "export PATH=$NODE24:\$PATH"
  ;;
esac
