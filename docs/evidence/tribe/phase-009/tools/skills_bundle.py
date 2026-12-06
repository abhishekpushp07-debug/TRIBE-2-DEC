"""Regenerate the owner's skills export bundle (Tribe 9 housekeeping; same format as the 2026-12-03 bundle).

Writes, under /app/memory/product/:
- ALL-SKILLS-ONE-FILE.md and export/ALL-SKILLS-ONE-FILE.md (identical): the rules and skills, one file;
- MANIFEST.md: every file except itself and export/, with lines, bytes and SHA-256;
- export/tribe-skills-bundle.zip: every file except the zip itself, under memory/product/.
Run: python docs/evidence/tribe/phase-009/tools/skills_bundle.py [--check-format]
"""
import hashlib
import re
import sys
import zipfile
from datetime import date
from pathlib import Path

ROOT = Path("/app/memory/product")
HEAD = ["golden-rules.md", "lean-context/SKILL.md", "lean-context/team-rules.md", "lean-context/ctx.py", "skills/INDEX.md"]
TAIL = ["research/college-social-practices.md"]


def skill_order() -> list[str]:
    """Skills in the order skills/INDEX.md lists them."""
    names = re.findall(r"`([a-z-]+)/SKILL\.md`", (ROOT / "skills/INDEX.md").read_text())
    return [f"skills/{n}/SKILL.md" for n in dict.fromkeys(names) if (ROOT / "skills" / n / "SKILL.md").exists()]


def one_file(paths: list[str], day: str) -> str:
    out = ["# ALL SKILLS AND RULES IN ONE FILE", "",
           f"Generated {day} from `/app/memory/product/`. {len(paths)} files. Each file sits between "
           "`===== FILE: <path> =====` and `===== END FILE: <path> =====` lines.",
           "To restore the folders, split on those markers in code and write each part to `/app/memory/product/<path>` "
           "(for `.py` files, drop the surrounding ```python fence). Check the results against `MANIFEST.md`.", "",
           "## Contents", ""] + [f"{i}. `{p}`" for i, p in enumerate(paths, 1)] + [""]
    for p in paths:
        body = (ROOT / p).read_text()
        if p.endswith(".py"):
            body = "```python\n" + body + ("" if body.endswith("\n") else "\n") + "```\n"
        out += [f"===== FILE: {p} =====", body.rstrip("\n"), f"===== END FILE: {p} =====", ""]
    return "\n".join(out)


def manifest(day: str) -> str:
    files = sorted(p.relative_to(ROOT).as_posix() for p in ROOT.rglob("*")
                   if p.is_file() and p.name != "MANIFEST.md" and not p.relative_to(ROOT).as_posix().startswith("export/"))
    rows, total = [], 0
    for f in files:
        b = (ROOT / f).read_bytes()
        n = len(b.decode("utf-8", "replace").splitlines())
        total += n
        rows.append(f"| `{f}` | {n} | {len(b)} | `{hashlib.sha256(b).hexdigest()}` |")
    return "\n".join(["# MANIFEST: every file in the bundle", "",
                      f"Root: `/app/memory/product/` · Files: **{len(files)}** (excluding this manifest) · Generated {day}", "",
                      "Verify in code: compute the SHA-256 of each file and compare. A missing or different file means the "
                      "copy is incomplete.", "", "| Path | Lines | Bytes | SHA-256 |", "|---|---|---|---|"] + rows +
                     ["", f"**Total lines:** {total}", ""])


def main() -> int:
    day = date.today().isoformat()
    if "--check-format" in sys.argv:  # reproduce the existing files from their own inputs, byte for byte
        old = (ROOT / "ALL-SKILLS-ONE-FILE.md").read_text()
        paths = re.findall(r"^\d+\. `([^`]+)`$", old, re.M)
        day0 = re.search(r"^Generated (\S+) ", old, re.M).group(1)
        print("one-file format reproduced:", one_file(paths, day0) == old)
        print("manifest format reproduced:", manifest(day0) == (ROOT / "MANIFEST.md").read_text())
        return 0
    text = one_file(HEAD + skill_order() + TAIL, day)
    for p in (ROOT / "ALL-SKILLS-ONE-FILE.md", ROOT / "export" / "ALL-SKILLS-ONE-FILE.md"):
        p.write_text(text)
    (ROOT / "MANIFEST.md").write_text(manifest(day))
    z = ROOT / "export" / "tribe-skills-bundle.zip"
    tmp = z.with_suffix(".tmp")
    with zipfile.ZipFile(tmp, "w", zipfile.ZIP_DEFLATED) as zf:
        for p in sorted(ROOT.rglob("*")):
            if p.is_file() and p not in (z, tmp):
                zf.write(p, "memory/product/" + p.relative_to(ROOT).as_posix())
    tmp.replace(z)
    print("files in one-file:", len(HEAD + skill_order() + TAIL), "· manifest rows:", manifest(day).count("\n| `"))
    return 0


if __name__ == "__main__":
    sys.exit(main())
