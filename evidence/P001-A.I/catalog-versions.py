# P001-A.I, anti-hallucination check 6, part 1 (called by version-sources.sh): the spike's libraries, plugins and
# Gradle, read from the spike's gradle/libs.versions.toml and gradle/wrapper/gradle-wrapper.properties (no copies here),
# each against what its own source lists today. Prints "kind | item | used | at source | same? | source" rows.
#   python3 evidence/P001-A.I/catalog-versions.py evidence/P001-A.I/spike-project
import json
import re
import subprocess
import sys
import tomllib
from pathlib import Path

GOOGLE = "https://dl.google.com/dl/android/maven2"
# Maven Central, read through Google's mirror (D-158)
CENTRAL = "https://maven-central.storage-download.googleapis.com/maven2"
GRADLE_CURRENT = "https://services.gradle.org/versions/current"


def get(url: str) -> str | None:
    """The body of a URL, or None when the server answers 4xx (not there); any other failure stops the run."""
    r = subprocess.run(["curl", "-fsSL", "--max-time", "60", url], capture_output=True, text=True, check=False)
    if r.returncode == 22:
        return None
    if r.returncode:
        sys.exit(f"curl exit {r.returncode} for {url}")
    return r.stdout


def newest_stable(group: str, name: str) -> tuple[str, str]:
    """The newest version of digits and dots only that Google Maven, or else the Central mirror, lists; and its URL."""
    for repo in (GOOGLE, CENTRAL):
        url = f"{repo}/{group.replace('.', '/')}/{name}/maven-metadata.xml"
        body = get(url)
        if body is not None:
            stable = [v for v in re.findall(r"<version>([^<]+)</version>", body) if re.fullmatch(r"\d+(\.\d+)*", v)]
            return max(stable, key=lambda v: tuple(map(int, v.split("."))), default="none listed"), url
    return "not found", f"{GOOGLE} or {CENTRAL}"


def row(kind: str, item: str, used: str, found: tuple[str, str]) -> None:
    print(f"{kind} | {item} | {used} | {found[0]} | {'yes' if used == found[0] else 'no'} | {found[1]}")


def used(entry: dict, versions: dict[str, str]) -> str:
    """The version a catalogue entry asks for: version.ref = "<name>" or version = "<x>"."""
    version = entry["version"]
    return versions[version["ref"]] if isinstance(version, dict) else version


def catalog_rows(catalog: dict) -> None:
    versions: dict[str, str] = catalog["versions"]
    for lib in catalog["libraries"].values():
        coordinates = f"{lib['group']}:{lib['name']}"
        if "version" not in lib:
            print(f"# {coordinates}: no version in the catalogue (set by the BOM it is used with)")
            continue
        row("library", coordinates, used(lib, versions), newest_stable(lib["group"], lib["name"]))
    for plugin in catalog["plugins"].values():  # a plugin is published as the marker artifact <id>:<id>.gradle.plugin
        marker = newest_stable(plugin["id"], f"{plugin['id']}.gradle.plugin")
        row("plugin", plugin["id"], used(plugin, versions), marker)


def gradle_rows(properties: str) -> None:
    props = dict(line.split("=", 1) for line in properties.splitlines() if "=" in line and not line.startswith("#"))
    dist = props["distributionUrl"].replace("\\:", ":")
    version = re.fullmatch(r".*/gradle-([\d.]+)-bin\.zip", dist)
    current = json.loads(get(GRADLE_CURRENT) or "{}").get("version", "not found")
    row("gradle", "distribution version", version.group(1) if version else dist, (current, GRADLE_CURRENT))
    published = (get(f"{dist}.sha256") or "not found").strip()
    row("gradle", "distribution SHA-256", props["distributionSha256Sum"], (published, f"{dist}.sha256"))


def main(spike: Path) -> None:
    catalog_rows(tomllib.loads((spike / "gradle/libs.versions.toml").read_text(encoding="utf-8")))
    gradle_rows((spike / "gradle/wrapper/gradle-wrapper.properties").read_text(encoding="utf-8"))


if __name__ == "__main__":
    main(Path(sys.argv[1]))
