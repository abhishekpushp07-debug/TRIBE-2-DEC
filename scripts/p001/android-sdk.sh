#!/usr/bin/env bash
# P001-A.I: install the Android SDK for native builds on a fresh Linux machine (idempotent, checksum-verified).
#   bash scripts/p001/android-sdk.sh          install whatever is missing into $ANDROID_HOME (default ~/android-sdk)
#   bash scripts/p001/android-sdk.sh --check  exit 0 only if every pinned package is installed; installs nothing
# Pins come from Google's manifest https://dl.google.com/android/repository/repository2-3.xml, read on 2026-12-08.
set -euo pipefail

SDK="${ANDROID_HOME:-$HOME/android-sdk}"
ZIP_NAME="commandlinetools-linux-17093898_latest.zip"   # cmdline-tools 24.0
ZIP_SHA1="004febf4fc1c08a429c3a8bb9811ce5b48c69652"     # from the manifest; a mismatch is refused
ZIP_URL="${ANDROID_SDK_ZIP_URL:-https://dl.google.com/android/repository/$ZIP_NAME}"  # override only in tests
PACKAGES=("platform-tools" "platforms;android-37.2" "build-tools;37.0.0")  # Compose 1.13 needs compileSdk 37.1+
# cmdline-tools 24 replaced sdkmanager with the Android CLI ("android sdk install"); sdkmanager now only warns.
ANDROID_CLI="$SDK/cmdline-tools/latest/bin/android"

say() { echo "android-sdk: $*"; }
pkg_dir() { echo "$SDK/${1//;//}"; }   # "platforms;android-37.0" -> $SDK/platforms/android-37.0
# The JVM announces JAVA_TOOL_OPTIONS (the proxy settings) and _JAVA_OPTIONS on stderr; keep them out of every log.
quiet_jvm() { "$@" 2> >(grep -v '^Picked up ' >&2); }

missing=()
[ -x "$ANDROID_CLI" ] || missing+=("cmdline-tools;latest")
for p in "${PACKAGES[@]}"; do [ -f "$(pkg_dir "$p")/package.xml" ] || missing+=("$p"); done

if [ "${1:-}" = "--check" ]; then
  if [ ${#missing[@]} -eq 0 ]; then say "complete ($SDK)"; exit 0; fi
  say "missing: ${missing[*]}"
  exit 1
fi

if [ ${#missing[@]} -eq 0 ]; then say "already installed ($SDK)"; exit 0; fi

if [ ! -x "$ANDROID_CLI" ]; then
  tmp="$(mktemp -d)"
  trap 'rm -rf "$tmp"' EXIT
  say "downloading $ZIP_NAME"
  curl -fsSL --retry 3 -o "$tmp/$ZIP_NAME" "$ZIP_URL"
  got="$(sha1sum "$tmp/$ZIP_NAME" | cut -d' ' -f1)"
  if [ "$got" != "$ZIP_SHA1" ]; then
    say "checksum mismatch for $ZIP_NAME (expected $ZIP_SHA1, got $got); nothing installed"
    exit 3
  fi
  unzip -q "$tmp/$ZIP_NAME" -d "$tmp/unzipped"
  mkdir -p "$SDK/cmdline-tools"
  rm -rf "$SDK/cmdline-tools/latest"
  mv "$tmp/unzipped/cmdline-tools" "$SDK/cmdline-tools/latest"
fi

# The Android CLI shows Google's SDK terms on first use and needs no separate licence step; usage metrics are off
# (--no-metrics). Decision register D-161.
say "installing: ${PACKAGES[*]}"
quiet_jvm "$ANDROID_CLI" --no-metrics --sdk="$SDK" sdk install "${PACKAGES[@]}" > /dev/null
for p in "${PACKAGES[@]}"; do [ -f "$(pkg_dir "$p")/package.xml" ] || { say "install did not produce $p"; exit 5; }; done
say "installed ($SDK)"
