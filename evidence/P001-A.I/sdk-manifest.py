# P001-A.I: compare the Android SDK pins of scripts/p001/android-sdk.sh with Google's SDK manifest (read from stdin).
# Called by version-sources.sh; prints rows of its table. In this manifest, previews are not told apart by channel
# (most are on channel-0): a preview has a <preview> element in its revision (rc, alpha), and a preview platform has a
# codename (DEV, CANARY or a name). Stable here means neither.
import re
import sys
import xml.etree.ElementTree as ET

SRC = sys.argv[1]
ROOT = ET.fromstring(sys.stdin.read())
USED = {"cmdline-tools": "24.0", "platform-tools": "37.0.3", "build-tools": "37.0.0", "platforms": "android-37.2"}
ZIP = "commandlinetools-linux-17093898_latest.zip 004febf4fc1c08a429c3a8bb9811ce5b48c69652"


def stable(kind):
    """[(sort key, shown version, package)] of the stable packages of one kind, oldest first."""
    rows = []
    for pkg in ROOT.iter("remotePackage"):
        path, rev = pkg.get("path"), pkg.find("revision")
        if path.split(";")[0] != kind or rev.find("preview") is not None or pkg.findtext("type-details/codename"):
            continue
        if kind == "platforms":   # api-level "37.2" is the API level and minor level; "36x" (android-36-ext19) reads as 36
            level = re.match(r"\d+(\.\d+)?", pkg.findtext("type-details/api-level")).group()
            key, shown = tuple(map(int, level.split("."))), path.split(";")[1]
        else:
            key = tuple(int(rev.findtext(k)) for k in ("major", "minor", "micro") if rev.findtext(k) is not None)
            shown = ".".join(map(str, key))
        rows.append((key, shown, pkg))
    return sorted(rows, key=lambda r: r[0])


def row(name, used, found):
    print(f"{name} | {used} | {found} | {'yes' if used == found else 'no'} | {SRC}")


for kind, used in USED.items():
    rows = stable(kind)
    row(f"SDK {kind} (newest stable)", used, rows[-1][1] if rows else "none listed")
tools = stable("cmdline-tools")[-1][2]
linux = [a for a in tools.iter("archive") if a.findtext("host-os") in (None, "linux")]
found = " ".join([linux[0].findtext("complete/url"), linux[0].findtext("complete/checksum")]) if linux else "none listed"
row("SDK cmdline-tools linux archive and SHA-1", ZIP, found)
