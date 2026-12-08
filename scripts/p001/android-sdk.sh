#!/usr/bin/env bash
# P001-A.I: install the Android SDK for native builds on a fresh Linux machine (decision D-161). Idempotent; every
# download is checked against a pinned checksum before it is used; everything it writes stays inside the SDK folder.
#   bash scripts/p001/android-sdk.sh          install what is missing into $ANDROID_HOME (default $HOME/android-sdk)
#   bash scripts/p001/android-sdk.sh --check  exit 0 if everything is installed, else 1 naming what is missing
# Other exits: 2 usage, 3 checksum mismatch, 4 download failed, 5 the CLI did not install a package, 6 a folder this
# script did not install is in the way. Pins read on 2026-12-08 from https://dl.google.com/android/repository/repository2-3.xml
# and https://dl.google.com/android/cli/<version>/linux_x86_64/android-cli.sha256.
set -euo pipefail

SDK="${ANDROID_HOME:-${HOME:?set HOME or ANDROID_HOME}/android-sdk}"
ZIP_NAME="commandlinetools-linux-17093898_latest.zip"   # command-line tools 24.0
ZIP_URL="https://dl.google.com/android/repository/$ZIP_NAME"
ZIP_SHA1="004febf4fc1c08a429c3a8bb9811ce5b48c69652"
CLI_VERSION="1.1.17123800"   # what their bin/android runs; left to itself it would fetch the newest, unchecked
CLI_URL="https://dl.google.com/android/cli/$CLI_VERSION/linux_x86_64/android-cli"
CLI_SHA256="1350e4f182015b833f5e9e80ca7cde8d14f9f6078d110d44fbef87b21556c93f"
# platform-tools: not pinned; the CLI installs the one Google's stable channel lists. build-tools 36.0.0: AGP 9.5.3's.
PACKAGES=("platform-tools" "platforms;android-37.2" "build-tools;36.0.0")
TOOLS="$SDK/cmdline-tools/latest"
CLI_HOME="$SDK/.android"   # HOME and ANDROID_USER_HOME of the CLI: its binary, runtime and the JVM's files stay here

say() { echo "android-sdk: $*"; }
missing() {   # one line per item that is not installed; a package counts when its package.xml names it
  # (platforms;android-37.2 in platforms/android-37.2/package.xml)
  grep -qsx "Pkg.Revision=24.0" "$TOOLS/source.properties" || echo "cmdline-tools;latest"
  [ "$(sha256sum "$CLI_HOME/bin/android-cli" 2>/dev/null | cut -d' ' -f1)" = "$CLI_SHA256" ] || echo "android-cli;$CLI_VERSION"
  for p in "${PACKAGES[@]}"; do grep -qsF "path=\"$p\"" "$SDK/${p//;//}/package.xml" || echo "$p"; done
}
fetch() {   # fetch <url> <sha1|sha256> <sum> <name>: download into $work, refuse a mismatch before the file is used
  say "downloading $4"
  curl -fsSL --retry 3 -o "$work/$4" "$1" || { say "download failed: $1"; exit 4; }
  local got; got="$("$2sum" "$work/$4" | cut -d' ' -f1)"
  [ "$got" = "$3" ] || { say "checksum mismatch for $4 (expected $3, got $got); refused"; exit 3; }
}

case "$#:${1:-}" in 0:|1:--check) ;; *) echo "usage: bash scripts/p001/android-sdk.sh [--check]" >&2; exit 2 ;; esac
if [ "${1:-}" = --check ]; then
  todo="$(missing)"
  [ -n "$todo" ] || { say "complete ($SDK)"; exit 0; }
  say "missing in $SDK: ${todo//$'\n'/ }"; exit 1
fi

mkdir -p "$SDK"
exec 9< "$SDK"; flock 9   # lock the SDK folder itself, which writes nothing: a second install waits, then finds it done
todo="$(missing)"
[ -n "$todo" ] || { say "already installed ($SDK)"; exit 0; }
work="$(mktemp -d "$SDK/.download.XXXXXX")"; trap 'rm -rf "$work"' EXIT
if [[ "$todo" == *"cmdline-tools;latest"* ]]; then
  [ ! -e "$TOOLS" ] || { say "$TOOLS is not command-line tools 24.0; move it away, then run again"; exit 6; }
  fetch "$ZIP_URL" sha1 "$ZIP_SHA1" "$ZIP_NAME"
  unzip -q "$work/$ZIP_NAME" -d "$work"
  mkdir -p "$SDK/cmdline-tools"; mv "$work/cmdline-tools" "$TOOLS"
fi
if [[ "$todo" == *"android-cli;"* ]]; then
  fetch "$CLI_URL" sha256 "$CLI_SHA256" android-cli
  install -D -m 755 "$work/android-cli" "$CLI_HOME/bin/android-cli"
fi
# All the CLI prints goes to stderr, except the lines where its JVM announces JAVA_TOOL_OPTIONS (proxy settings),
# _JAVA_OPTIONS and JDK_JAVA_OPTIONS. Its exit code proves little (0 for an unknown package): missing() decides.
say "installing: ${PACKAGES[*]}"
HOME="$CLI_HOME" ANDROID_USER_HOME="$CLI_HOME" "$TOOLS/bin/android" --no-metrics --sdk="$SDK" sdk install "${PACKAGES[@]}" \
  > >(grep -v -E '^(NOTE: )?Picked up ' >&2) 2>&1 || say "the Android CLI failed (exit $?)"
todo="$(missing)"
[ -z "$todo" ] || { say "install did not produce: ${todo//$'\n'/ }"; exit 5; }
say "installed ($SDK)"
