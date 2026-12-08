# P001-A.I planted defects: plant one defect at a time in a throwaway checkout (never this working tree), run the
# installer's whole unit test file with node --test --test-reporter=spec, restore. A defect is caught when a test fails.
#   git worktree add --detach <dir> <commit>; python3 evidence/P001-A.I/mutations.py <dir> <out.txt>
# Version 1 had no planted defects; the reviewers' survivors of 8 Dec 2026 come first, cut for the version 2 script.
import re
import subprocess
import sys
from pathlib import Path

ROOT = Path(sys.argv[1]).resolve()
SCRIPT, TEST = "scripts/p001/android-sdk.sh", "scripts/test/p001-android-sdk.test.mjs"
TOKEN = "gh" + "p_" + "Planted0123456789planted0123456789"  # assembled here, so no token-shaped text sits in this file
PACKAGES = 'PACKAGES=("platform-tools" "platforms;android-37.2" "build-tools;36.0.0")'
FILTER = "> >(grep -v -E '^(NOTE: )?Picked up ' >&2) 2>&1"
INSTALLING = 'say "installing: ${PACKAGES[*]}"'
NOOP = '[ -n "$todo" ] || { say "already installed ($SDK)"; exit 0; }'
USAGE = 'echo "usage: bash scripts/p001/android-sdk.sh [--check]" >&2; exit 2'
CHECK_MISSING = "say \"missing in $SDK: ${todo//$'\\n'/ }\"; exit 1"
AFTER = "[ -z \"$todo\" ] || { say \"install did not produce: ${todo//$'\\n'/ }\"; exit 5; }"
LOCK = 'exec 9< "$SDK"; flock 9'
FOREIGN = '[ ! -e "$TOOLS" ] || { say "$TOOLS is not command-line tools 24.0; move it away, then run again"; exit 6; }'
COMPARE = '[ "$got" = "$3" ] || {'
CLI_GET = ('fetch "$CLI_URL" sha256 "$CLI_SHA256" android-cli\n'
           '  install -D -m 755 "$work/android-cli" "$CLI_HOME/bin/android-cli"')
ZIP_GET = ('fetch "$ZIP_URL" sha1 "$ZIP_SHA1" "$ZIP_NAME"\n  unzip -q "$work/$ZIP_NAME" -d "$work"\n'
           '  mkdir -p "$SDK/cmdline-tools"; mv "$work/cmdline-tools" "$TOOLS"')
M = [
    # The reviewers' survivors of version 1 (findings: spec 4-6 and 13, break-it 1, 7-9 and 14, reproduce 4 and 11).
    ("the JVM banner filter removed (break-it M1)", FILTER, "> >(cat >&2) 2>&1"),
    ("--no-metrics removed (break-it M2)", '"$TOOLS/bin/android" --no-metrics --sdk', '"$TOOLS/bin/android" --sdk'),
    ("--check ignores the packages (break-it M3, spec 4)",
     re.compile(r'^  for p in "\$\{PACKAGES\[@\]\}"; do .*\n', re.M), ""),
    ("the check after the install removed (break-it M4)", AFTER, ""),
    ("JAVA_TOOL_OPTIONS printed on the install path (break-it M5)", INSTALLING,
     'say "installing: ${PACKAGES[*]} with ${JAVA_TOOL_OPTIONS:-}"'),
    ("a second run installs again (break-it M9, spec 6)", NOOP, '[ -n "$todo" ] || say "already installed ($SDK)"'),
    ("the platform pinned to android-37.0 (spec 4)", PACKAGES, PACKAGES.replace("android-37.2", "android-37.0")),
    ("the default SDK folder moved (spec 13)", "/android-sdk}\"", "/sdk-elsewhere}\""),
    ("a token printed on the install path (reproduce 4)", INSTALLING, f'say "installing: ${{PACKAGES[*]}} {TOKEN}"'),
    ("an empty package.xml counts as installed (break-it 9)", 'grep -qsF "path=\\"$p\\"" "$SDK/${p//;//}/package.xml"',
     '[ -f "$SDK/${p//;//}/package.xml" ]'),
    ("any executable bin/android counts as the tools (break-it 9)",
     'grep -qsx "Pkg.Revision=24.0" "$TOOLS/source.properties"', '[ -x "$TOOLS/bin/android" ]'),
    ("a foreign cmdline-tools/latest deleted and replaced (break-it 8)", FOREIGN, 'rm -rf "$TOOLS"'),
    ("no lock (break-it 4)", LOCK, 'exec 9< "$SDK"'),
    ("any argument starts an install (spec 14, break-it 7, reproduce 11)", f"0:|1:--check) ;; *) {USAGE} ;;", "*) ;;"),
    ("HOME unset gives bash's own message (break-it 14)", "${HOME:?set HOME or ANDROID_HOME}", "${HOME}"),
    ("curl's own exit code leaks (break-it 14)", '"$1" || { say "download failed: $1"; exit 4; }', '"$1"'),
    # R1 install: pins, checksums, placement.
    ("R1 the archive's checksum not checked", COMPARE, '[ "$got" = "$3" ] || [ "$2" = sha1 ] || {'),
    ("R1 the CLI's checksum not checked", COMPARE, '[ "$got" = "$3" ] || [ "$2" = sha256 ] || {'),
    ("R1 the archive's SHA-1 pin changed", 'ZIP_SHA1="004febf4fc1c08a429c3a8bb9811ce5b48c69652"',
     'ZIP_SHA1="004febf4fc1c08a429c3a8bb9811ce5b48c69653"'),
    ("R1 the CLI's SHA-256 pin changed",
     'CLI_SHA256="1350e4f182015b833f5e9e80ca7cde8d14f9f6078d110d44fbef87b21556c93f"',
     'CLI_SHA256="1350e4f182015b833f5e9e80ca7cde8d14f9f6078d110d44fbef87b21556c93e"'),
    ("R1 the CLI fetched from the unpinned latest URL", "/android/cli/$CLI_VERSION/", "/android/cli/latest/"),
    ("R1 the CLI version pin changed", 'CLI_VERSION="1.1.17123800"', 'CLI_VERSION="1.0.15498356"'),
    ("R1 the archive unpacked before its checksum is checked", ZIP_GET,
     'curl -fsSL -o "$work/$ZIP_NAME" "$ZIP_URL"; unzip -q "$work/$ZIP_NAME" -d "$work"\n'
     '  mkdir -p "$SDK/cmdline-tools"; mv "$work/cmdline-tools" "$TOOLS"\n'
     '  fetch "$ZIP_URL" sha1 "$ZIP_SHA1" "$ZIP_NAME"'),
    ("R1 the CLI installed before its checksum is checked", CLI_GET,
     'curl -fsSL -o "$work/android-cli" "$CLI_URL"; install -D -m 755 "$work/android-cli" "$CLI_HOME/bin/android-cli"\n'
     '  fetch "$CLI_URL" sha256 "$CLI_SHA256" android-cli'),
    ("R1 a refused download left behind (no trap)", "; trap 'rm -rf \"$work\"' EXIT", ""),
    ("R1 the CLI installed without the execute bit", "install -D -m 755", "install -D -m 644"),
    ("R1 the CLI placed where the launcher does not look", '"$work/android-cli" "$CLI_HOME/bin/android-cli"',
     '"$work/android-cli" "$SDK/bin/android-cli"'),
    ("R1 the tools unpacked into the wrong folder", 'mv "$work/cmdline-tools" "$TOOLS"',
     'mv "$work/cmdline-tools" "$SDK/cmdline-tools/24.0"'),
    ("R1 the mismatch exits 1, like a missing item", "exit 3; }", "exit 1; }"),
    # R2 idempotent.
    ("R2 the lock is a file, written by every run", LOCK, 'exec 9> "$SDK/.install.lock"; flock 9'),
    ("R2 the no-op message changed", 'say "already installed ($SDK)"', 'say "nothing to do ($SDK)"'),
    # R3 check.
    ("R3 --check names only the first missing item", CHECK_MISSING,
     "say \"missing in $SDK: ${todo%%$'\\n'*}\"; exit 1"),
    ("R3 --check exits 0 when something is missing", CHECK_MISSING, CHECK_MISSING.replace("exit 1", "exit 0")),
    ("R3 --check creates the SDK folder", 'if [ "${1:-}" = --check ]; then',
     'mkdir -p "$SDK"\nif [ "${1:-}" = --check ]; then'),
    ("R3 any CLI file counts (no SHA-256 check)",
     '[ "$(sha256sum "$CLI_HOME/bin/android-cli" 2>/dev/null | cut -d\' \' -f1)" = "$CLI_SHA256" ]',
     '[ -f "$CLI_HOME/bin/android-cli" ]'),
    ("R3 build-tools pinned to 37.0.0 (version 1's pin)", PACKAGES, PACKAGES.replace("36.0.0", "37.0.0")),
    ("R3 platform-tools left out of the pins", PACKAGES, PACKAGES.replace('"platform-tools" ', "")),
    # R4 no secret, the CLI's own output shown.
    ("R4 the NOTE: banner kept", "'^(NOTE: )?Picked up '", "'^Picked up '"),
    ("R4 all the CLI's output dropped", FILTER, "> /dev/null 2> /dev/null"),
    ("R4 the CLI's stdout dropped (version 1's behaviour)", FILTER,
     "> /dev/null 2> >(grep -v -E '^(NOTE: )?Picked up ' >&2)"),
    ("R4 the CLI's output sent to stdout", FILTER, "> >(grep -v -E '^(NOTE: )?Picked up ') 2>&1"),
    ("R4 the script's own lines sent to stderr", 'say() { echo "android-sdk: $*"; }',
     'say() { echo "android-sdk: $*" >&2; }'),
    # R7 metrics off, files contained.
    ("R7 the CLI runs with the caller's HOME", 'HOME="$CLI_HOME" ANDROID_USER_HOME="$CLI_HOME"',
     'ANDROID_USER_HOME="$CLI_HOME"'),
    ("R7 the CLI runs without ANDROID_USER_HOME", 'HOME="$CLI_HOME" ANDROID_USER_HOME="$CLI_HOME"', 'HOME="$CLI_HOME"'),
    ("R7 the CLI's home outside the SDK", 'CLI_HOME="$SDK/.android"', 'CLI_HOME="$HOME/.android"'),
    # R8 install checked.
    ("R8 a failing CLI not reported", '|| say "the Android CLI failed (exit $?)"', "|| true"),
    ("R8 a failing CLI stops the script before the check", ' || say "the Android CLI failed (exit $?)"', ""),
    ("R8 the check after the install exits 1", AFTER, AFTER.replace("exit 5", "exit 1")),
    ("R8 the check after the install names only the first item", AFTER,
     "[ -z \"$todo\" ] || { say \"install did not produce: ${todo%%$'\\n'*}\"; exit 5; }"),
    # R9 usage.
    ("R9 usage printed on stdout", USAGE, 'echo "usage: bash scripts/p001/android-sdk.sh [--check]"; exit 2'),
    ("R9 a second argument accepted", "0:|1:--check)", "0:|[0-9]:--check)"),
    ("R9 usage exits 1", USAGE, USAGE.replace("exit 2", "exit 1")),
    # R10 races.
    ("R10 the missing list worked out before the lock",
     re.compile(r'^mkdir -p "\$SDK"\n(exec 9< .*)\ntodo="\$\(missing\)"\n', re.M),
     'todo="$(missing)"\nmkdir -p "$SDK"\n\\1\n'),
    # R11 foreign folders.
    ("R11 a foreign folder moved aside without a word", FOREIGN, '[ ! -e "$TOOLS" ] || mv "$TOOLS" "$TOOLS.old"'),
    ("R11 the refusal exits 0", FOREIGN, FOREIGN.replace("exit 6", "exit 0")),
]


def plant(text: str, old: "str | re.Pattern[str]", new: str) -> str:
    if isinstance(old, re.Pattern):
        assert len(old.findall(text)) == 1, f"pattern not found once: {old.pattern}"
        return old.sub(new, text)
    assert text.count(old) == 1, f"not found once: {old[:80]}"
    return text.replace(old, new)


def run() -> tuple[int, int, list[str]]:
    r = subprocess.run(["node", "--test", "--test-reporter=spec", TEST], cwd=ROOT, capture_output=True, text=True,
                       timeout=600, check=False)
    counts = [re.search(rf"^ℹ {k} (\d+)$", r.stdout, re.M) for k in ("pass", "fail")]
    passed, failed = (int(c.group(1)) if c else -1 for c in counts)
    failing = sorted({line[2:].rsplit(" (", 1)[0][:44] for line in r.stdout.splitlines() if line.startswith("✖ R")})
    return passed, failed, failing


lines = []
target = ROOT / SCRIPT
orig = target.read_text(encoding="utf-8")
for name, old, new in M:
    try:
        target.write_text(plant(orig, old, new), encoding="utf-8")
        passed, failed, failing = run()
    finally:
        target.write_text(orig, encoding="utf-8")
    verdict = "CAUGHT  " if failed > 0 else "SURVIVED"
    lines.append(f"{verdict} pass {passed} fail {failed}  {name}  <- {'; '.join(failing)}")
    print(lines[-1], flush=True)
passed, failed, _ = run()
lines.append(f"restored: {TEST} pass {passed} fail {failed}")
caught = sum(line.startswith("CAUGHT") for line in lines)
header = (f"# P001-A.I planted defects: {caught} of {len(M)} caught. Each line: one defect planted in {SCRIPT} in a "
          f"throwaway checkout, {TEST} run whole with node --test --test-reporter=spec, then restored.")
Path(sys.argv[2]).write_text("\n".join([header, *lines]) + "\n", encoding="utf-8")
print(lines[-1])
