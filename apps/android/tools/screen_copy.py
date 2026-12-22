"""P006-A.1E. Check production Android screen words without starting Gradle."""

import json
import re
import sys
from pathlib import Path
from xml.etree import ElementTree as xml

MAIN = Path(__file__).resolve().parents[1] / "app/src/main"
STATES = ("loading", "empty", "ready", "failed", "access_changed")


def parse(path: Path) -> xml.Element:
    # Android resources here are UTF-8 without DTDs. Reject declarations before parsing.
    source = path.read_text(encoding="utf-8-sig")
    if "\0" in source or "<!DOCTYPE" in source or "<!ENTITY" in source:
        raise ValueError("unexpected XML declaration")
    parser: xml.XMLPullParser[xml.Element] = xml.XMLPullParser()
    parser.feed(source)
    parser.close()
    # The last end event is the root. Drain to surface any late syntax errors.
    root = None
    for event in parser.read_events():
        if len(event) == 2 and isinstance(event[1], xml.Element):
            root = event[1]
    if root is None or root.tag != "resources":
        raise ValueError("expected Android resources")
    return root


def strings(lang: str, folder: str) -> dict[str, str]:
    seen: set[str] = set()
    words: dict[str, str] = {}
    for path in sorted((MAIN / "res" / folder).glob("*.xml")):
        for item in parse(path).findall("string"):
            key = item.get("name")
            if not key:
                raise ValueError(f"unnamed string in {folder}/{path.name}")
            if key in seen:
                raise ValueError(f"duplicate {lang}:{key}")
            seen.add(key)
            if item.get("translatable") != "false":
                words[key] = "".join(item.itertext()).strip()
    return words


def screen_keys() -> list[set[str]]:
    groups = [set(STATES)]
    for path in sorted((MAIN / "kotlin").rglob("*Screen.kt")):
        name = path.stem.removesuffix("Screen")
        prefix = re.sub(r"(?<=[a-z0-9])(?=[A-Z])", "_", name).lower()
        groups.append({f"{prefix}_{state}" for state in STATES})
    return groups


def label(value: str) -> str:
    # A placeholder, resource reference or escaped newline is not a state description.
    if value.startswith(("@", "?")):
        return ""
    return re.sub(r"%(?:\d+\$)?[a-zA-Z]|\\(?:[nrt]|u[0-9a-fA-F]{4})", "", value)


def check() -> int:
    groups = screen_keys()
    en, hi = strings("en", "values"), strings("hi", "values-hi")
    required = {name for group in groups for name in group}
    missing_en = {key for key in en if not en[key]}
    missing_hi = {key for key in en if not hi.get(key)}
    for key in required:
        if not re.search("[a-zA-Z]", label(en.get(key, ""))):
            missing_en.add(key)
        if not re.search("[ऄ-हक़-ॡ]", label(hi.get(key, ""))):
            missing_hi.add(key)
    affected = sum(bool(keys & (missing_en | missing_hi)) for keys in groups)
    problems = [f"en:{k}" for k in sorted(missing_en)] + [f"hi:{k}" for k in sorted(missing_hi)]
    print(
        json.dumps(
            {
                "screens": len(groups),
                "missing_copy": affected,
                "missing_hi": len(missing_hi),
                "problems": problems,
            }
        )
    )
    return int(bool(problems))


if __name__ == "__main__":
    try:
        sys.exit(check())
    except xml.ParseError:
        sys.exit("invalid XML in Android string resources")
    except ValueError as error:
        sys.exit(str(error))
