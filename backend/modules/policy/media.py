"""Who may be granted a read of a stored media asset, per storage purpose (T17 P3, REQ-98; D-57).

The T16 storage purpose hook moved here: platform_storage asks `allowed(actor, asset)` at every grant and every
use, and the rule for a purpose is registered by the module that owns its meaning. `avatar` is registered by
`profile`: the asset must be the owner's current avatar and `policy.decide` must allow the profile's `avatar`
field for this viewer. A purpose with no rule is denied (nothing is served by default).
"""
from __future__ import annotations

from collections.abc import Awaitable, Callable

Rule = Callable[[object, str, dict], Awaitable[bool]]
RULES: dict[str, Rule] = {}


def register(purpose: str, rule: Rule) -> None:
    RULES[purpose] = rule


async def allowed(d, actor: str, asset: dict) -> bool:
    rule = RULES.get(asset.get("purpose"))
    return bool(rule) and bool(await rule(d, actor, asset))
