#!/usr/bin/env bash
# SKETCH (untested, for measuring the simplify proposal): GUIDE Part 4's platform facts, re-measured (P001 pocket A).
# Prints each command and its raw output; nothing is parsed or judged here. The labelled table with the guide's values is
# written by hand in evidence/P001-A.A/facts.md, each value citing its line in facts.txt. Writes nothing; never prints a
# secret: tool stderr is dropped (JVM "Picked up" banners), JVM tools are located, never started, and env vars say set or not.
#   bash scripts/p001/platform-facts.sh [--no-network] > evidence/P001-A.A/facts.txt
set -u
show() { printf '\n$ %s\n' "$*"; bash -c "$*" 2>/dev/null || echo "(exit $?)"; }
show 'date -u +%FT%TZ; uname -srm; nproc; grep -E "^(model name|cpu cores)" /proc/cpuinfo | sort -u; grep Cpus_allowed_list /proc/self/status'
show 'grep MemTotal /proc/meminfo; df -B1 --output=target,size,avail / /home/user /tmp; ls -l /dev/kvm; . /etc/os-release && echo "$PRETTY_NAME"'
show 'grep -E " - cgroup2? " /proc/self/mountinfo | cut -d" " -f5,9 | sort -u'   # mount points and types: v1, v2 or both
limits() {   # limits <v1 controller> <file>...: each file at the process's own cgroup (level 0) and every parent; the path
  local own p n f   # is never printed (it holds a sandbox identifier); a level with no such file prints nothing
  own=$(awk -F: -v c="$1" '$2 == c || ($2 == "" && c == "") {print $3}' /proc/self/cgroup); shift
  for f in "$@"; do p=$own; n=0
    while :; do [ -r "/sys/fs/cgroup/$c$p/$f" ] && echo "$f level $n: $(cat "/sys/fs/cgroup/$c$p/$f")"
      [ -z "$p" ] || [ "$p" = / ] && break; p=${p%/*}; n=$((n + 1)); done
  done
}
echo; echo '$ cgroup limits by level (0 = own cgroup)'
c=memory/ limits memory memory.limit_in_bytes; c=cpu/ limits cpu cpu.cfs_quota_us cpu.cfs_period_us; c= limits "" memory.max cpu.max
for t in node /opt/node24/bin/node npm yarn pnpm python3 curl git gh ffmpeg psql postgres docker; do
  show "command -v $t && $t --version | head -1"
done
for t in java javac gradle mvn kotlinc dockerd; do show "readlink -f \"\$(command -v $t)\""; done   # path only: never started
show 'echo "ANDROID_HOME=${ANDROID_HOME:-$HOME/android-sdk}"; grep -h Pkg.Revision "${ANDROID_HOME:-$HOME/android-sdk}"/{cmdline-tools/latest,platform-tools}/source.properties'
show 'ls -d "${PLAYWRIGHT_BROWSERS_PATH:-$HOME/.cache/ms-playwright}"/chromium-*; ls -l /var/run/docker.sock'
for v in ANDROID_HOME JAVA_HOME GRADLE_USER_HOME DATABASE_URL CI CLAUDE_CODE_REMOTE; do
  printf '%s: %s\n' "$v" "$([ -n "${!v:-}" ] && echo set || echo not set)"
done
[ "${1:-}" = --no-network ] && exit 0
probe() {   # 3 attempts: status, curl's exit code (curl --manual, EXIT CODES) and seconds each, then the median time
  for n in 1 2 3; do curl -q -s -o /dev/null --max-time 20 -w '%{http_code} %{exitcode} %{time_total}\n' "$1"; done |
    sort -k3 -n | awk -v u="$1" '{a = a " [" $1 " exit " $2 " " $3 "s]"; t[NR] = $3} END {print u a " median " t[2] "s"}'
}
export -f probe
echo; echo '$ network: every host the build downloads from (all probes stop at 120 s)'
timeout 120 bash -c 'for u in "$@"; do probe "$u"; done' - https://registry.npmjs.org/ https://repo.maven.apache.org/maven2/ \
  https://maven-central.storage-download.googleapis.com/maven2/ https://dl.google.com/dl/android/maven2/index.html \
  https://dl.google.com/android/repository/repository2-3.xml https://services.gradle.org/versions/current https://plugins.gradle.org/m2/ \
  https://github.com/ https://objects.githubusercontent.com/ https://api.github.com/ https://registry-1.docker.io/v2/ \
  https://auth.docker.io/token http://archive.ubuntu.com/ubuntu/ https://pypi.org/simple/ https://files.pythonhosted.org/ || echo "(deadline: $?)"
