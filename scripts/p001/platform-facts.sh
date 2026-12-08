#!/usr/bin/env bash
# P001-A.A version 4 (D-169): this machine's platform facts as raw command output (specs/P001-A.A/spec.md, R1 to R10).
#   bash scripts/p001/platform-facts.sh [--no-network]
# Nothing is parsed or judged: evidence/P001-A.A/facts.md sets the output beside GUIDE Part 4 by hand.
# shellcheck disable=SC2016  # the single-quoted commands are printed as written, then run by bash -c
case "$#:${1-}" in 0: | 1:--no-network) ;; *) echo "usage: bash scripts/p001/platform-facts.sh [--no-network]" >&2; exit 2 ;; esac
exec 2>/dev/null
show() { printf '\n$ %s\n' "$1"; timeout -s KILL "${2:-20}" bash -c "$1" || echo "(exit $?)"; }   # KILL reaches the whole process group
echo "## machine"
for c in 'date -u +%FT%TZ' 'uname -srm' nproc 'nproc --all' 'grep Cpus_allowed_list /proc/self/status' 'grep -m1 "model name" /proc/cpuinfo' \
  'grep MemTotal /proc/meminfo' 'df -B1 --output=target,size,avail / /home/user /tmp' 'grep PRETTY_NAME /etc/os-release' 'ls -l /dev/kvm'; do show "$c"; done
echo; echo "## cgroup: mount points and types (cgroup is v1, cgroup2 is v2); each limit from this process's own cgroup up to its mount, own first"
show "awk '/ - cgroup2? / {print \$5, \$(NF-2)}' /proc/self/mountinfo"
show 'while IFS=: read -r _ c p; do for f in memory.limit_in_bytes cpu.cfs_quota_us cpu.cfs_period_us memory.max cpu.max; do
  m=/sys/fs/cgroup/$c; d=$m${p%/}; [ -r "$d/$f" ] || d=$m; [ -r "$d/$f" ] || continue
  printf "%s:" "$c/$f"; while printf " %s" "$(cat "$d/$f" || echo -)"; [ "$d" != "$m" ]; do d=${d%/*}; done; echo
done; done < /proc/self/cgroup'
echo; echo "## tools: JVM tools and dockerd are located, never started; npm, yarn and pnpm are read from their package.json, never run"
for t in node /opt/node24/bin/node python3 git gh psql docker /usr/lib/postgresql/*/bin/postgres; do show "command -v $t && $t --version"; done
show 'command -v curl && curl -q --version'
show 'command -v ffmpeg && ffmpeg -version'
for t in npm yarn pnpm; do
  show "p=\$(readlink -f \"\$(command -v $t)\") && echo \"\$p\" && node -p 'const j = require(process.argv[1]); j.name === \"$t\" ? j.version : \"package.json of \" + j.name' \"\${p%/*/*}/package.json\""
done
for t in java javac gradle mvn kotlinc dockerd; do show "readlink -f \"\$(command -v $t)\""; done
show 'p=$(readlink -f "$(command -v java)") && grep JAVA_VERSION= "${p%/*/*}/release"'
show 'grep -H Pkg.Revision "${ANDROID_HOME:-$HOME/android-sdk}"/{cmdline-tools/latest,platform-tools}/source.properties'
show 'ls -d "${PLAYWRIGHT_BROWSERS_PATH:-$HOME/.cache/ms-playwright}"/chromium-*/chrome-*/'
show 'ls -l /var/run/docker.sock'
echo; echo "## environment: set or not set, never a value (a variable set to an empty value is set)"
for v in ANDROID_HOME JAVA_HOME GRADLE_USER_HOME DATABASE_URL CI CLAUDE_CODE_REMOTE; do s=${!v+set}; echo "$v: ${s:-not set}"; done
echo; echo "## network: every host the build downloads from; 3 attempts per URL, first byte only: URL, HTTP status, curl's exit code, seconds; the section is killed at 120 s"
net='probe() { for u; do for _ in 1 2 3; do curl -q -o /dev/null -L -r 0-0 --max-time 10 -w "%{url} %{http_code} %{exitcode} %{time_total}\n" "$u"; done; done; }
probe https://registry.npmjs.org/-/ping https://repo.maven.apache.org/maven2/org/jetbrains/kotlin/kotlin-stdlib/maven-metadata.xml \
  https://maven-central.storage-download.googleapis.com/maven2/org/jetbrains/kotlin/kotlin-stdlib/maven-metadata.xml \
  https://maven.google.com/androidx/core/core/maven-metadata.xml https://dl.google.com/android/repository/repository2-3.xml \
  https://services.gradle.org/distributions/gradle-9.9.3-bin.zip \
  https://plugins.gradle.org/m2/org/jetbrains/kotlin/multiplatform/org.jetbrains.kotlin.multiplatform.gradle.plugin/maven-metadata.xml \
  https://github.com/ https://github.com/JetBrains/kotlin/releases/download/v2.1.0/kotlin-compiler-2.1.0.zip https://api.github.com/ \
  https://registry-1.docker.io/v2/ "https://auth.docker.io/token?service=registry.docker.io&scope=repository:library/alpine:pull" \
  https://archive.ubuntu.com/ubuntu/dists/noble/Release https://pypi.org/simple/ \
  https://files.pythonhosted.org/packages/source/r/requests/requests-2.32.3.tar.gz'
if [ $# = 0 ]; then show "$net" 120; else printf '\n$ %s\n(not run: --no-network)\n' "$net"; fi
