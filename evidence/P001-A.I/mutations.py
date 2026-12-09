# P001-A.I planted defects: plant one defect at a time in a throwaway checkout (never this working tree), run the
# installer's whole unit test file with node --test --test-reporter=spec, restore. A defect is caught when a test fails
# on an assertion (a crash or a timeout alone does not count).
#   git worktree add --detach <dir> <commit>; python3 evidence/P001-A.I/mutations.py <dir> <out.txt>
# Version 3d: the re-review of version 3c's survivors come first (three writes beside the SDK folder or in HOME, and
# the R11 cases), then version 3c's list (the third review's survivors and version 3c's checks, then version 3's: the
# second review's survivors, then one or more per requirement). Every defect is a plain string, found once and
# replaced. The pins' values are not planted: the tests run copies of the script whose pins point at fixtures, and a
# wrong pin fails closed on a real install (exit 3 or 4).
import re
import subprocess
import sys
from pathlib import Path

ROOT = Path(sys.argv[1]).resolve()
SCRIPT, TEST = "scripts/p001/android-sdk.sh", "scripts/test/p001-android-sdk.test.mjs"
USAGE = '[ "$#" = 0 ] || { echo "usage: bash scripts/p001/android-sdk.sh" >&2; exit 2; }'
SDK = 'SDK="${ANDROID_HOME:-${HOME:?set HOME or ANDROID_HOME}/android-sdk}"'
PACKAGES = 'PACKAGES=("platform-tools" "platforms;android-37.2" "build-tools;36.0.0")'
CURL = 'curl -q -fsL -o "$work/$4" "$1" || { say "download failed: $1 (curl exit $?)"; exit 4; }'
SUM = 'got="$("$2sum" < "$work/$4" | cut -d\' \' -f1)"'
COMPARE = '[ "$got" = "$3" ] || {'
MISMATCH = 'refused"; exit 3; }'
LOCK = 'exec 9< "$SDK"; flock 9'
LOCK_LINE = LOCK + "   # lock the SDK folder itself, which writes nothing: a second install waits, then finds it done"
NOOP = '[ -n "$todo" ] || { say "already installed ($SDK)"; exit 0; }'
WORK = 'work="$(mktemp -d "$SDK/.download.XXXXXX")"; trap \'rm -rf "$work"\' EXIT'
TOOLS_OK = 'grep -qsxF "Pkg.Revision=24.0" "$TOOLS/source.properties"'
CLI_OK = '[ "$(sha256sum 2>/dev/null < "$CLI_HOME/bin/android-cli" | cut -d\' \' -f1)" = "$CLI_SHA256" ]'
PKG_LOOP = '  for p in "${PACKAGES[@]}"; do grep -qsF "path=\\"$p\\"" "$SDK/${p//;//}/package.xml" || echo "$p"; done\n'
FOREIGN = ('{ [ ! -e "$TOOLS" ] && [ ! -L "$TOOLS" ] && [ ! -f "$SDK/cmdline-tools" ]; } ||\n'
           '    { say "$TOOLS is not command-line tools 24.0; move it away, then run again"; exit 6; }')
ZIP_GET = ('fetch "$ZIP_URL" sha1 "$ZIP_SHA1" "$ZIP_NAME"\n  unzip -q "$work/$ZIP_NAME" -d "$work"\n'
           '  mkdir -p "$SDK/cmdline-tools"; mv "$work/cmdline-tools" "$TOOLS"')
CLI_GET = ('fetch "$CLI_URL" sha256 "$CLI_SHA256" android-cli\n'
           '  install -D -m 755 "$work/android-cli" "$CLI_HOME/bin/android-cli"')
INSTALLING = 'say "installing: ${PACKAGES[*]}"'
TERMS = 'say "Android SDK terms of service and license agreement: https://developer.android.com/studio/terms"'
CALL = '"$TOOLS/bin/android" --no-metrics --sdk="$SDK" sdk install "${PACKAGES[@]}"'
OUTPUT = '>&2 2>/dev/null || { say "the Android CLI failed (exit $?)"; exit 5; }'
CLI_RUN = ('HOME="$CLI_HOME" ANDROID_USER_HOME="$CLI_HOME" XDG_CACHE_HOME="$CLI_HOME/.cache" '
           f'XDG_CONFIG_HOME="$CLI_HOME/.config" \\\n  XDG_DATA_HOME="$CLI_HOME/.local/share" {CALL} \\\n  {OUTPUT}')
AFTER = "[ -z \"$todo\" ] || { say \"install did not produce: ${todo//$'\\n'/ }\"; exit 5; }"
M: list[tuple[str, str, str]] = [
    # The re-review of version 3c's survivors (spec 0 and reproduce 0; break-it 1): each passed every test at f75ebc2.
    ("a lock file beside the SDK folder (spec 0)", LOCK, 'exec 9> "$SDK.lock"; flock 9'),
    ("a download folder in HOME, removed at exit (spec 0, reproduce 0)", WORK,
     WORK.replace('"$SDK/.download.XXXXXX"', '"$HOME/.android-sdk-download.XXXXXX"')),
    ("a download folder beside the SDK folder, removed at exit (spec 0, reproduce 0)", WORK,
     WORK.replace('"$SDK/.download.XXXXXX"', '"$SDK.download.XXXXXX"')),
    ("R11 a link to nowhere at cmdline-tools/latest passes the guard (break-it 1)", FOREIGN,
     FOREIGN.replace(' && [ ! -L "$TOOLS" ]', "")),
    ("R11 a file named cmdline-tools passes the guard (break-it 1)", FOREIGN,
     FOREIGN.replace(' && [ ! -f "$SDK/cmdline-tools" ]', "")),
    ("R11 the archive fetched, then refused (break-it 1)", 'say "$TOOLS is not',
     'curl -q -fsL -o /dev/null "$ZIP_URL" || true; say "$TOOLS is not'),
    # The third review's survivors (break-it 0, 2 and 5; spec 2, 3, 4 and 8; reproduce 0): each passed every test at
    # 4ff4671. Then version 3c's new checks: the SDK terms' link (R1) and a connection closed mid-download (R1).
    ("a token's tail on stderr on the install path (break-it 2, P1)", INSTALLING,
     INSTALLING + '; echo "android-sdk: using GitHub token ...${GITHUB_TOKEN: -5}" >&2'),
    ("part of a secret key on stderr on the install path (break-it 2, P2)", INSTALLING,
     INSTALLING + '; echo "aws: ${AWS_SECRET_ACCESS_KEY:7}" >&2'),
    ("a token's tail on stderr when the CLI fails (break-it 2, P4)", OUTPUT,
     OUTPUT.replace('{ say "the Android CLI failed (exit $?)"',
                    '{ rc=$?; echo "token ...${GH_TOKEN: -5}" >&2; say "the Android CLI failed (exit $rc)"')),
    ("the proxy password in capitals on stderr (break-it 2, P5)", INSTALLING,
     INSTALLING + '; p="${HTTPS_PROXY#*://*:}"; p="${p%@*}"; echo "proxy auth ${p^^}" >&2'),
    ("the archive unpacked before its checksum is compared (break-it 5, P6)", COMPARE,
     'unzip -qo "$work/$4" -d "$work/pre" >/dev/null 2>&1 || true; ' + COMPARE),
    ("part of a key on stderr on exit 3 (break-it 2, P7)", MISMATCH,
     'refused"; echo "key ${AWS_ACCESS_KEY_ID:7}" >&2; exit 3; }'),
    ("a token's tail in the exit-3 line (break-it 2, P8)", MISMATCH, 'refused ...${GH_TOKEN: -5}"; exit 3; }'),
    ("the JVM options on stderr when the CLI installs nothing (spec 2)", AFTER,
     AFTER.replace('"; exit 5; }', '"; echo "JAVA_TOOL_OPTIONS=${JAVA_TOOL_OPTIONS:-}" >&2; exit 5; }')),
    ("a token on stderr when the CLI installs nothing (reproduce 0)", AFTER,
     AFTER.replace('{ say "install', '{ echo "android-sdk: ${GH_TOKEN:-}" >&2; say "install')),
    ("the download folder in TMPDIR (spec 3)", WORK, WORK.replace(' "$SDK/.download.XXXXXX"', "")),
    ("the download folder made before the no-op check (spec 4)", f'todo="$(missing)"\n{NOOP}\n{WORK}\n',
     f'{WORK}\ntodo="$(missing)"\n{NOOP}\n'),
    ("the revision matched as a pattern, no -F (spec 8)", TOOLS_OK, TOOLS_OK.replace("-qsxF", "-qsx")),
    ("the CLI's sum read with its file name (break-it 0)", CLI_OK,
     '[ "$(sha256sum "$CLI_HOME/bin/android-cli" 2>/dev/null | cut -d\' \' -f1)" = "$CLI_SHA256" ]'),
    ("a download's sum read with its file name (break-it 0)", SUM, SUM.replace(" < ", " ")),
    ("R1 the terms' link not printed", TERMS + "\n", ""),
    ("R1 the terms' link printed on a no-op run too", NOOP, NOOP.replace("; exit 0; }", f"; {TERMS}; exit 0; }}")),
    ("R1 the terms' link on stderr", TERMS, TERMS + " >&2"),
    ("R1 the terms' link printed after the CLI ran", f"{TERMS}\n{CLI_RUN}", f"{CLI_RUN}\n{TERMS}"),
    ("R1 the terms' link changed", "/studio/terms", "/studio"),
    ("R1 a connection closed mid-download (curl exit 18) not a failed download", CURL,
     CURL.replace(" || {", " || [ $? = 18 ] || {")),
    # The second review's survivors (findings spec 1, 2, 3 and 7; break-it 1, 2, 5, 6, 10 and 12).
    ("exit 4 prints the proxy and JVM options (spec 1, break-it 6)", 'curl exit $?)"',
     'curl exit $?) via ${HTTPS_PROXY:-} ${JAVA_TOOL_OPTIONS:-}"'),
    ("exit 4 names the proxy, as the reviewer planted it (spec 1)", '(curl exit $?)"',
     '(proxy: ${HTTPS_PROXY:-none})"'),
    ("exit 3 prints two tokens (break-it 6)", MISMATCH, 'refused ${GH_TOKEN:-} ${AWS_SECRET_ACCESS_KEY:-}"; exit 3; }'),
    ("exit 6 prints a token (break-it 6)", 'then run again"', 'then run again ${GITHUB_TOKEN:-}"'),
    ("exit 5 prints the JVM options (break-it 6)", '(exit $?)"', '(exit $?) ${_JAVA_OPTIONS:-}"'),
    ("a CLI that exits non-zero passes when it installed everything (spec 2)", OUTPUT,
     '>&2 2>/dev/null || say "the Android CLI failed (exit $?)"'),
    ("HOME and ANDROID_HOME unset exit 4 (spec 3)", SDK,
     '[ -n "${ANDROID_HOME:-}${HOME:-}" ] || { echo "set HOME or ANDROID_HOME" >&2; exit 4; }\n'
     'SDK="${ANDROID_HOME:-${HOME:-}/android-sdk}"'),
    ("the HOME check before the usage check (spec 3)", f"{USAGE}\n{SDK}", f"{SDK}\n{USAGE}"),
    ("--no-metrics after the packages (spec 7)", CALL,
     '"$TOOLS/bin/android" --sdk="$SDK" sdk install "${PACKAGES[@]}" --no-metrics'),
    ("the CLI's stderr through version 2's banner filter (break-it 1)", OUTPUT,
     "> >(grep -v -E '^(NOTE: )?Picked up ' >&2) 2>&1 || { say \"the Android CLI failed (exit $?)\"; exit 5; }"),
    ("curl prints its own errors, -S (break-it 2)", "curl -q -fsL", "curl -q -fsSL"),
    ("curl reads the caller's .curlrc, no -q (break-it 2)", "curl -q -fsL", "curl -fsL"),
    ("a lock that does not wait (break-it 5)", LOCK,
     'exec 9< "$SDK"; flock -n 9 || { say "already installed ($SDK)"; exit 0; }'),
    ("the CLI called without --sdk (break-it 10)", CALL,
     '"$TOOLS/bin/android" --no-metrics sdk install "${PACKAGES[@]}"'),
    ("curl without -f (break-it 12)", "curl -q -fsL", "curl -q -sL"),
    ("any Pkg.Revision=2... counts as the tools (break-it 12)", TOOLS_OK,
     'grep -qs "Pkg.Revision=2" "$TOOLS/source.properties"'),
    # R1 install: checksums, placement, exits.
    ("R1 the archive's checksum not checked", COMPARE, '[ "$got" = "$3" ] || [ "$2" = sha1 ] || {'),
    ("R1 the CLI's checksum not checked", COMPARE, '[ "$got" = "$3" ] || [ "$2" = sha256 ] || {'),
    ("R1 the archive unpacked before its checksum is checked", ZIP_GET,
     'curl -q -fsL -o "$work/$ZIP_NAME" "$ZIP_URL"; unzip -q "$work/$ZIP_NAME" -d "$work"\n'
     '  mkdir -p "$SDK/cmdline-tools"; mv "$work/cmdline-tools" "$TOOLS"\n'
     '  fetch "$ZIP_URL" sha1 "$ZIP_SHA1" "$ZIP_NAME"'),
    ("R1 the CLI installed before its checksum is checked", CLI_GET,
     'curl -q -fsL -o "$work/android-cli" "$CLI_URL"\n'
     '  install -D -m 755 "$work/android-cli" "$CLI_HOME/bin/android-cli"\n'
     '  fetch "$CLI_URL" sha256 "$CLI_SHA256" android-cli'),
    ("R1 a refused download left behind (no trap)", "; trap 'rm -rf \"$work\"' EXIT", ""),
    ("R1 the CLI installed without the execute bit", "install -D -m 755", "install -D -m 644"),
    ("R1 the CLI placed where the launcher does not look", '"$work/android-cli" "$CLI_HOME/bin/android-cli"',
     '"$work/android-cli" "$SDK/bin/android-cli"'),
    ("R1 the tools unpacked into the wrong folder", 'mv "$work/cmdline-tools" "$TOOLS"',
     'mv "$work/cmdline-tools" "$SDK/cmdline-tools/24.0"'),
    ("R1 a checksum mismatch exits 1", MISMATCH, 'refused"; exit 1; }'),
    ("R1 a failed download exits 3", CURL, CURL.replace("exit 4", "exit 3")),
    ("R1 a failed download without curl's exit code", " (curl exit $?)", ""),
    ("R1 the default SDK folder moved", '/android-sdk}"', '/sdk-elsewhere}"'),
    ("R1 HOME unset with another message", "${HOME:?set HOME or ANDROID_HOME}", "${HOME:?HOME is not set}"),
    # R2 a no-op second run.
    ("R2 a second run installs again", NOOP, '[ -n "$todo" ] || say "already installed ($SDK)"'),
    ("R2 the lock is a file, written by every run", LOCK, 'exec 9> "$SDK/.install.lock"; flock 9'),
    ("R2 the no-op message changed", 'say "already installed ($SDK)"', 'say "nothing to do ($SDK)"'),
    # R3 only the pinned items count.
    ("R3 an empty package.xml counts", 'grep -qsF "path=\\"$p\\"" "$SDK/${p//;//}/package.xml"',
     '[ -f "$SDK/${p//;//}/package.xml" ]'),
    ("R3 any CLI file counts (no SHA-256 check)", CLI_OK, '[ -f "$CLI_HOME/bin/android-cli" ]'),
    ("R3 any executable bin/android counts as the tools", TOOLS_OK, '[ -x "$TOOLS/bin/android" ]'),
    ("R3 the revision matched as part of the line (no -x)", TOOLS_OK, TOOLS_OK.replace("-qsxF", "-qsF")),
    ("R3 the packages not checked", PKG_LOOP, ""),
    ("R3 build-tools pinned to 37.0.0 (version 1's pin)", PACKAGES, PACKAGES.replace("36.0.0", "37.0.0")),
    ("R3 platform-tools left out of the packages", PACKAGES, PACKAGES.replace('"platform-tools" ', "")),
    # R4 no secret, the CLI's own output on stderr.
    ("R4 the CLI's stderr passed through", OUTPUT, OUTPUT.replace(">&2 2>/dev/null", ">&2")),
    ("R4 the CLI's stdout dropped (version 1's behaviour)", OUTPUT,
     OUTPUT.replace(">&2 2>/dev/null", ">/dev/null 2>&1")),
    ("R4 the CLI's stdout on stdout", OUTPUT, OUTPUT.replace(">&2 2>/dev/null", "2>/dev/null")),
    ("R4 the script's own lines on stderr", 'say() { echo "android-sdk: $*"; }',
     'say() { echo "android-sdk: $*" >&2; }'),
    ("R4 exit 1 prints a token", SDK,
     '[ -n "${ANDROID_HOME:-}${HOME:-}" ] || echo "android-sdk: ${GH_TOKEN:-}" >&2\n' + SDK),
    ("R4 exit 2 prints a token", USAGE, USAGE.replace('android-sdk.sh"', 'android-sdk.sh ${GH_TOKEN:-}"')),
    ("R4 curl not silent, no -s", "curl -q -fsL", "curl -q -fL"),
    ("R4 JAVA_TOOL_OPTIONS printed on the install path", INSTALLING,
     'say "installing: ${PACKAGES[*]} ${JAVA_TOOL_OPTIONS:-}"'),
    # R7 metrics off, the CLI's files inside the SDK.
    ("R7 --no-metrics removed", CALL, CALL.replace(" --no-metrics", "")),
    ("R7 the CLI runs with the caller's HOME", 'HOME="$CLI_HOME" ANDROID_USER_HOME', "ANDROID_USER_HOME"),
    ("R7 the CLI runs without ANDROID_USER_HOME", ' ANDROID_USER_HOME="$CLI_HOME"', ""),
    ("R7 XDG_CACHE_HOME left to the caller", ' XDG_CACHE_HOME="$CLI_HOME/.cache"', ""),
    ("R7 XDG_CONFIG_HOME left to the caller", ' XDG_CONFIG_HOME="$CLI_HOME/.config"', ""),
    ("R7 XDG_DATA_HOME left to the caller", 'XDG_DATA_HOME="$CLI_HOME/.local/share" ', ""),
    ("R7 the CLI's home outside the SDK", 'CLI_HOME="$SDK/.android"', 'CLI_HOME="$HOME/.android"'),
    ("R7 a file written into the caller's HOME", 'say "installed ($SDK)"',
     'say "installed ($SDK)"; touch "$HOME/.android-sdk-done"'),
    # R8 the install checked.
    ("R8 the check after the install removed", AFTER, ""),
    ("R8 the check after the install exits 1", AFTER, AFTER.replace("exit 5", "exit 1")),
    ("R8 the check after the install names only the first item", AFTER,
     AFTER.replace("${todo//$'\\n'/ }", "${todo%%$'\\n'*}")),
    ("R8 a failing CLI exits 1", OUTPUT, OUTPUT.replace("exit 5", "exit 1")),
    ("R8 a failing CLI without its exit code", ' (exit $?)"', '"'),
    # R9 usage.
    ("R9 any argument starts an install", f"{USAGE}\n", ""),
    ("R9 --check accepted", '[ "$#" = 0 ] ||', '[ "$#" = 0 ] || [ "$1" = --check ] ||'),
    ("R9 usage printed on stdout", USAGE, USAGE.replace(" >&2", "")),
    ("R9 usage exits 1", USAGE, USAGE.replace("exit 2", "exit 1")),
    # R10 races.
    ("R10 no lock", LOCK, 'exec 9< "$SDK"'),
    ("R10 the missing list worked out before the lock", f'mkdir -p "$SDK"\n{LOCK_LINE}\ntodo="$(missing)"\n',
     f'todo="$(missing)"\nmkdir -p "$SDK"\n{LOCK_LINE}\n'),
    # R11 foreign folders.
    ("R11 a foreign folder deleted and replaced", FOREIGN, 'rm -rf "$TOOLS"'),
    ("R11 a foreign folder moved aside without a word", FOREIGN, '[ ! -e "$TOOLS" ] || mv "$TOOLS" "$TOOLS.old"'),
    ("R11 the refusal exits 0", FOREIGN, FOREIGN.replace("exit 6", "exit 0")),
]


def plant(text: str, old: str, new: str) -> str:
    assert text.count(old) == 1, f"not found once: {old[:80]}"
    return text.replace(old, new)


def run() -> tuple[int, int, bool, list[str]]:
    r = subprocess.run(["node", "--test", "--test-reporter=spec", TEST], cwd=ROOT, capture_output=True, text=True,
                       timeout=600, check=False)
    counts = [re.search(rf"^ℹ {k} (\d+)$", r.stdout, re.M) for k in ("pass", "fail")]
    passed, failed = (int(c.group(1)) if c else -1 for c in counts)
    failing = sorted({line[2:].rsplit(" (", 1)[0][:44] for line in r.stdout.splitlines() if line.startswith("✖ R")})
    return passed, failed, "ERR_ASSERTION" in r.stdout, failing


lines = []
target = ROOT / SCRIPT
orig = target.read_text(encoding="utf-8")
for name, old, new in M:
    try:
        target.write_text(plant(orig, old, new), encoding="utf-8")
        passed, failed, asserted, failing = run()
    finally:
        target.write_text(orig, encoding="utf-8")
    verdict = "CAUGHT  " if failed > 0 and asserted else "SURVIVED"
    lines.append(f"{verdict} pass {passed} fail {failed}  {name}  <- {'; '.join(failing)}")
    print(lines[-1], flush=True)
passed, failed = run()[:2]
lines.append(f"restored: {TEST} pass {passed} fail {failed}")
caught = sum(line.startswith("CAUGHT") for line in lines)
header = (f"# P001-A.I planted defects: {caught} of {len(M)} caught. Each line: one defect planted in {SCRIPT} in a "
          f"throwaway checkout, {TEST} run whole with node --test --test-reporter=spec, then restored.")
Path(sys.argv[2]).write_text("\n".join([header, *lines]) + "\n", encoding="utf-8")
print(lines[-1])
