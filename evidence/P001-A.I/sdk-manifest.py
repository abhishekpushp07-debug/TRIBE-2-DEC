# P001-A.I, anti-hallucination check 6, part 2 (called by version-sources.sh): the SDK and Android CLI pins, read from
# scripts/p001/android-sdk.sh (no copies here), against Google's SDK manifest (on stdin), the CLI's published METADATA
# and .sha256, and the build-tools that the Android Gradle Plugin version of the spike's catalogue uses by default, read
# from AGP's own jar. Stable means: on the channel the manifest names "stable" (channel-0), with no <preview> element in
# the revision and no codename. All three count: channel-0 also lists previews (build-tools;38.0.0-rc1, and
# platforms;android-38.0-beta1 with a codename), and on 8 Dec 2026 the dev channel listed platform-tools 37.0.4 with no
# <preview> element.
# Prints "kind | item | used | at source | same? | source" rows.
#   curl -fsSL <manifest url> | python3 evidence/P001-A.I/sdk-manifest.py <manifest url> <android-sdk.sh> <catalogue>
import os
import re
import subprocess
import sys
import tempfile
import tomllib
import xml.etree.ElementTree as ET
from pathlib import Path

CLI = "https://dl.google.com/android/cli"
BUILDER = "https://dl.google.com/dl/android/maven2/com/android/tools/build/builder"
JVM_BANNERS = ("JAVA_TOOL_OPTIONS", "_JAVA_OPTIONS", "JDK_JAVA_OPTIONS")  # unset for javap, which needs no network
Stable = list[tuple[tuple[int, ...], str, ET.Element]]


def pin(script: str, pattern: str) -> str:
    """The first group of a pattern in android-sdk.sh: the script is the only copy of each pin."""
    m = re.search(pattern, script, re.M)
    if not m:
        sys.exit(f"not found in android-sdk.sh: {pattern}")
    return m.group(1)


def get(url: str) -> str:
    return subprocess.run(["curl", "-fsSL", "--max-time", "120", url], capture_output=True, text=True,
                          check=True).stdout


def is_stable(pkg: ET.Element, kind: str, channel: str) -> bool:
    ref = pkg.find("channelRef")
    return (pkg.get("path", "").split(";")[0] == kind and ref is not None and ref.get("ref") == channel
            and pkg.find("revision") is not None and pkg.find("revision/preview") is None
            and not pkg.findtext("type-details/codename"))


def stable(manifest: ET.Element, kind: str) -> Stable:
    """(sort key, shown version, package) of the stable packages of one kind, oldest first."""
    channel = next((c.get("id", "") for c in manifest.iter("channel") if c.text == "stable"), None)
    if channel is None:
        sys.exit("the manifest names no stable channel")
    rows: Stable = []
    for pkg in (p for p in manifest.iter("remotePackage") if is_stable(p, kind, channel)):
        if kind == "platforms":  # api-level "37.2" is API level 37, minor level 2; "36x" (android-36-ext19) reads as 36
            level = re.match(r"\d+(\.\d+)?", pkg.findtext("type-details/api-level", ""))
            key = tuple(map(int, level.group().split("."))) if level else (0,)
            rows.append((key, pkg.get("path", "").split(";")[1], pkg))
        else:
            rev = pkg.find("revision")
            key = tuple(int(rev.findtext(k, "0")) for k in ("major", "minor", "micro") if rev.find(k) is not None)
            rows.append((key, ".".join(map(str, key)), pkg))
    return sorted(rows, key=lambda r: r[0])


def agp_default_build_tools(agp: str) -> tuple[str, str]:
    """AGP's DEFAULT_BUILD_TOOLS_REVISION, read with javap from builder-<agp>.jar after checking its published SHA-1."""
    jar_url = f"{BUILDER}/{agp}/builder-{agp}.jar"
    with tempfile.TemporaryDirectory() as tmp:
        jar = Path(tmp, "builder.jar")
        subprocess.run(["curl", "-fsSL", "--max-time", "300", "-o", str(jar), jar_url], check=True)
        got = subprocess.run(["sha1sum", str(jar)], capture_output=True, text=True, check=True).stdout.split()[0]
        if got != get(f"{jar_url}.sha1").strip():
            sys.exit(f"SHA-1 mismatch for {jar_url}")
        env = {k: v for k, v in os.environ.items() if k not in JVM_BANNERS}
        javap = ["javap", "-c", "-p", "-classpath", str(jar), "com.android.builder.core.ToolsRevisionUtils"]
        out = subprocess.run(javap, capture_output=True, text=True, check=True, env=env).stdout
    m = re.search(r"// String ([\d.]+)\n.*parseRevision.*\n.*putstatic.*MIN_BUILD_TOOLS_REV:.*\n"
                  r".*getstatic.*MIN_BUILD_TOOLS_REV:.*\n.*putstatic.*DEFAULT_BUILD_TOOLS_REVISION:", out)
    return (m.group(1) if m else "not found"), f"{jar_url} (SHA-1 checked; javap ToolsRevisionUtils)"


def row(kind: str, item: str, used: str, found: tuple[str, str], same: str = "") -> None:
    print(f"{kind} | {item} | {used} | {found[0]} | {same or ('yes' if used == found[0] else 'no')} | {found[1]}")


def tools_rows(manifest: ET.Element, src: str, script: str) -> None:
    tools = stable(manifest, "cmdline-tools")
    newest = tools[-1] if tools else ((0,), "none listed", ET.Element("none"))
    row("sdk", "cmdline-tools (newest stable)", pin(script, r"Pkg\.Revision=([\d.]+)"), (newest[1], src))
    linux = [a for a in newest[2].iter("archive") if a.findtext("host-os") in (None, "linux")]
    archive = " ".join(linux[0].findtext(k, "") for k in ("complete/url", "complete/checksum")) if linux else "none"
    zip_name, zip_sha1 = pin(script, r'^ZIP_NAME="([^"]+)"'), pin(script, r'^ZIP_SHA1="([^"]+)"')
    row("sdk", "cmdline-tools linux archive and SHA-1", f"{zip_name} {zip_sha1}", (archive, src))


def package_row(manifest: ET.Element, src: str, package: str, agp: str) -> None:
    kind, _, version = package.partition(";")
    listed = [shown for _, shown, _ in stable(manifest, kind)] or ["none listed"]
    match kind:
        case "platform-tools":
            row("sdk", "platform-tools (not pinned: the CLI installs the newest stable)",
                "newest stable at install time", (listed[-1], src), same="n/a")
        case "platforms":
            row("sdk", f"{package} (newest stable platform)", version, (listed[-1], src))
        case "build-tools":
            row("sdk", f"{package} (listed as stable; the newest is {listed[-1]})", version,
                (version if version in listed else "not listed", src))
            row("agp", f"build-tools AGP {agp} uses by default", version, agp_default_build_tools(agp))
        case _:
            sys.exit(f"no rule for package {package}")


def cli_rows(script: str) -> None:
    version, latest = pin(script, r'^CLI_VERSION="([^"]+)"'), f"{CLI}/latest/linux_x86_64/METADATA"
    newest = re.search(r"^version=(.+)$", get(latest), re.M)
    row("cli", "Android CLI version (the newest)", version, (newest.group(1) if newest else "not found", latest))
    sums = f"{CLI}/{version}/linux_x86_64/android-cli.sha256"
    row("cli", "android-cli SHA-256 (Google's published .sha256)", pin(script, r'^CLI_SHA256="([^"]+)"'),
        (get(sums).split()[0], sums))


def main(src: str, script: str, catalog: dict) -> None:
    manifest = ET.fromstring(sys.stdin.read())
    tools_rows(manifest, src, script)
    for package in re.findall(r'"([^"]+)"', pin(script, r"^PACKAGES=\((.*)\)$")):
        package_row(manifest, src, package, catalog["versions"]["agp"])
    cli_rows(script)


if __name__ == "__main__":
    main(sys.argv[1], Path(sys.argv[2]).read_text(encoding="utf-8"),
         tomllib.loads(Path(sys.argv[3]).read_text(encoding="utf-8")))
