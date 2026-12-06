"""Profile text rules (REQ-86).

- NFC normalised, then trimmed.
- No control, format (zero-width, bidi), separator-line, private-use, surrogate or unassigned characters.
- No URLs or emails, checked on the NFKC case-folded text too, so fullwidth and lookalike forms count.
- Lengths in code points: display_name 1–40, headline 0–120, pronouns 0–20.
"""
from __future__ import annotations

import re
import unicodedata

LIMITS = {"display_name": (1, 40), "headline": (0, 120), "pronouns": (0, 20)}
BANNED = {"Cc", "Cf", "Zl", "Zp", "Co", "Cs", "Cn"}
URL = re.compile(r"(?:https?:|ftp:|www\.|://)|\b[a-z0-9-]{1,63}(?:\.[a-z0-9-]{1,63})*\."
                 r"(?:com|net|org|in|io|co|me|app|dev|edu|gov|info|biz|xyz|ly|gg|ai|tv|link|site|online|club|page)\b")
EMAIL = re.compile(r"[^\s@]+@[^\s@]+\.[^\s@]+")


class Invalid(ValueError):
    def __init__(self, field: str, rule: str):
        super().__init__(rule)
        self.field, self.rule = field, rule


def clean(field: str, value: str | None) -> str:
    lo, hi = LIMITS[field]
    v = unicodedata.normalize("NFC", value or "").strip()
    if any(unicodedata.category(ch) in BANNED for ch in v):
        raise Invalid(field, "forbidden_character")
    folded = unicodedata.normalize("NFKC", v).casefold()
    if URL.search(folded) or EMAIL.search(folded) or "@" in folded and "." in folded.split("@")[-1]:
        raise Invalid(field, "no_links_or_emails")
    if not lo <= len(v) <= hi:
        raise Invalid(field, "length")
    return v
