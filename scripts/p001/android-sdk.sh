#!/usr/bin/env bash
# P001-A.I: install the Android SDK for native builds on a fresh x86-64 Linux machine (decision D-161). Idempotent; every
# download is checked against a pinned checksum before it is used; it writes only inside the SDK folder, except two
# things the CLI writes (spec R7): its JVM's empty /tmp/hsperfdata_<user> folder, made when it is missing, and its
# repository index, repo-index<digits>.tmp and .tmp.part in java.io.tmpdir (/tmp unless -Djava.io.tmpdir is set; TMPDIR
# does not move it), removed before it exits; that folder must be writable, or the install exits 5.
#   bash scripts/p001/android-sdk.sh   install what is missing into $ANDROID_HOME (default $HOME/android-sdk)
# Exits: 0 installed, 1 neither HOME nor ANDROID_HOME is set, 2 usage (it takes no arguments), 3 checksum mismatch,
# 4 download failed, 5 the CLI failed or did not install a package, 6 something this script did not install is in the way.
# Pins read on 2026-12-08 from https://dl.google.com/android/repository/repository2-3.xml
# and https://dl.google.com/android/cli/<version>/linux_x86_64/android-cli.sha256.
set -euo pipefail

[ "$#" = 0 ] || { echo "usage: bash scripts/p001/android-sdk.sh" >&2; exit 2; }
SDK="${ANDROID_HOME:-${HOME:?set HOME or ANDROID_HOME}/android-sdk}"
[[ "$SDK" == /* ]] || SDK="$PWD/$SDK"   # so that no command reads a first character - as an option
ZIP_NAME="commandlinetools-linux-17093898_latest.zip"   # command-line tools 24.0
ZIP_URL="https://dl.google.com/android/repository/$ZIP_NAME"
ZIP_SHA1="004febf4fc1c08a429c3a8bb9811ce5b48c69652"
CLI_VERSION="1.1.17123800"   # what their bin/android runs; left to itself it would fetch the newest, unchecked
CLI_URL="https://dl.google.com/android/cli/$CLI_VERSION/linux_x86_64/android-cli"
CLI_SHA256="1350e4f182015b833f5e9e80ca7cde8d14f9f6078d110d44fbef87b21556c93f"
# platform-tools: not pinned; the CLI installs the one Google's stable channel lists. build-tools 36.0.0: AGP 9.5.3's.
PACKAGES=("platform-tools" "platforms;android-37.2" "build-tools;36.0.0")
TOOLS="$SDK/cmdline-tools/latest"
CLI_HOME="$SDK/.android"   # the CLI's HOME, ANDROID_USER_HOME and XDG folders: its binary, runtime and the JVM's files

say() { echo "android-sdk: $*"; }
vacant() {   # vacant <path> <what it is not>: refuse anything at <path>, even a link to nowhere, and leave it as it is (R11)
  { [ ! -e "$1" ] && [ ! -L "$1" ]; } || { say "$1 $2; move it away, then run again"; exit 6; }
}
missing() {   # one line per pinned item that is not installed; a package counts when its package.xml names it
  grep -qsxF "Pkg.Revision=24.0" "$TOOLS/source.properties" || echo "cmdline-tools;latest"
  [ "$(sha256sum 2>/dev/null < "$CLI_HOME/bin/android-cli" | cut -d' ' -f1)" = "$CLI_SHA256" ] || echo "android-cli;$CLI_VERSION"
  for p in "${PACKAGES[@]}"; do grep -qsF "path=\"$p\"" "$SDK/${p//;//}/package.xml" || echo "$p"; done
}
preflight() {   # R11, before anything is made: each folder a folder (a link to one counts), the CLI a file but no link
  for p in "$SDK" "$SDK/cmdline-tools" "$CLI_HOME" "$CLI_HOME/bin"; do [ -d "$p" ] || vacant "$p" "is not a folder"; done
  { [ -f "$CLI_HOME/bin/android-cli" ] && [ ! -L "$CLI_HOME/bin/android-cli" ]; } || vacant "$CLI_HOME/bin/android-cli" "is not a regular file"
}
fetch() {   # fetch <url> <sha1|sha256> <sum> <name>: download into $work, refuse a mismatch before the file is used
  say "downloading $4"   # curl reads no config file (-q) and prints nothing (-s); the script names the URL itself
  curl -q -fsL -o "$work/$4" "$1" || { say "download failed: $1 (curl exit $?)"; exit 4; }
  local got; got="$("$2sum" < "$work/$4" | cut -d' ' -f1)"
  [ "$got" = "$3" ] || { say "checksum mismatch for $4 (expected $3, got $got); refused"; exit 3; }
}

preflight
mkdir -p "$SDK"
exec 9< "$SDK"; flock 9   # lock the SDK folder itself, which writes nothing: a second install waits, then finds it done
todo="$(missing)"
[ -n "$todo" ] || { say "already installed ($SDK)"; exit 0; }
work="$(mktemp -d "$SDK/.download.XXXXXX")"; trap 'rm -rf "$work"' EXIT
if [[ "$todo" == *"cmdline-tools;latest"* ]]; then
  vacant "$TOOLS" "is not command-line tools 24.0"
  fetch "$ZIP_URL" sha1 "$ZIP_SHA1" "$ZIP_NAME"
  unzip -q "$work/$ZIP_NAME" -d "$work"
  mkdir -p "$SDK/cmdline-tools"; mv "$work/cmdline-tools" "$TOOLS"
fi
if [[ "$todo" == *"android-cli;"* ]]; then
  fetch "$CLI_URL" sha256 "$CLI_SHA256" android-cli
  install -D -m 755 "$work/android-cli" "$CLI_HOME/bin/android-cli"
fi
# The CLI's stdout (its progress and errors) goes to stderr; its stderr, where its JVM echoes the option variables and
# the CLI shows the SDK terms, is dropped, so the terms' link is printed here (D-161). It exits 0 for a package that does
# not exist, so missing() decides what was installed.
say "installing: ${PACKAGES[*]}"
say "Android SDK terms of service and license agreement: https://developer.android.com/studio/terms"
HOME="$CLI_HOME" ANDROID_USER_HOME="$CLI_HOME" XDG_CACHE_HOME="$CLI_HOME/.cache" XDG_CONFIG_HOME="$CLI_HOME/.config" \
  XDG_DATA_HOME="$CLI_HOME/.local/share" "$TOOLS/bin/android" --no-metrics --sdk="$SDK" sdk install "${PACKAGES[@]}" \
  >&2 2>/dev/null || { say "the Android CLI failed (exit $?)"; exit 5; }
todo="$(missing)"
[ -z "$todo" ] || { say "install did not produce: ${todo//$'\n'/ }"; exit 5; }
say "installed ($SDK)"
