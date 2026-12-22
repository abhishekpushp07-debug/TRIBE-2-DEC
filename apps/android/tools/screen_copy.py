"""P006-A.1E. Check the words of the Android app in both languages without starting Gradle."""

import json
import re
import sys
from pathlib import Path
from xml.etree import ElementTree as xml

MAIN = Path(__file__).resolve().parents[1] / "app/src/main"
# Names of the whole app, and the sentences that the contract tool writes.
FREE = ("strings", "problems")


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


def named(path: Path) -> list[tuple[str, xml.Element]]:
    """Every text of one file with its name."""
    items = [item for item in parse(path) if item.tag in ("string", "plurals")]
    names = [item.get("name") or "" for item in items]
    if "" in names:
        raise ValueError(f"unnamed string in {path.parent.name}/{path.name}")
    return list(zip(names, items, strict=True))


def strings(lang: str, folder: str) -> dict[str, str]:
    """Every text by its name. A folder of the app has one file, and its names begin with the folder's."""
    seen: set[str] = set()
    words: dict[str, str] = {}
    for path in sorted((MAIN / "res" / folder).glob("*.xml")):
        for key, item in named(path):
            if key in seen:
                raise ValueError(f"duplicate {lang}:{key}")
            if path.stem not in FREE and not key.startswith(f"{path.stem}_"):
                raise ValueError(f"{lang}:{key} does not begin with {path.stem}_")
            seen.add(key)
            if item.get("translatable") != "false":
                words[key] = "".join(item.itertext()).strip()
    return words


def demo() -> set[str]:
    """Names of the debug build. One that the app has too would win there without a word."""
    files = (MAIN.parent / "debug/res/values").glob("*.xml")
    return {item.get("name", "") for path in files for item in parse(path)}


def label(value: str) -> str:
    # A placeholder, resource reference or escaped newline is not a state description.
    if value.startswith(("@", "?")):
        return ""
    return re.sub(r"%(?:\d+\$)?[a-zA-Z]|\\(?:[nrt]|u[0-9a-fA-F]{4})", "", value)


def check() -> int:
    en, hi = strings("en", "values"), strings("hi", "values-hi")
    problems = [f"en:{key}" for key in sorted(en) if not re.search("[a-zA-Z]", label(en[key]))]
    problems += [
        f"hi:{key}" for key in sorted(en) if not re.search("[ऄ-हक़-ॡ]", label(hi.get(key, "")))
    ]
    problems += [f"hi only:{key}" for key in sorted(hi.keys() - en.keys())]
    problems += [f"the demo has this name too:{key}" for key in sorted(en.keys() & demo())]
    print(json.dumps({"texts": len(en), "problems": problems}))
    return int(bool(problems))


if __name__ == "__main__":
    try:
        sys.exit(check())
    except xml.ParseError:
        sys.exit("invalid XML in Android string resources")
    except ValueError as error:
        sys.exit(str(error))
