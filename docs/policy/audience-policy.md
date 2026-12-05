# The audience policy (Tribe 17 P1, CS-019; REQ-85; D-07, D-59; DR S01)

One module, `backend/modules/policy/`, owns every audience decision. Every later read uses it.

## The lattice (source digest A5, exactly as written)
Narrowest to widest: **Owner < Recipients < Campus < Tribe < Verified invited campuses < Public**.

| Kind (typed scope) | Reference | Reaches |
|---|---|---|
| `OwnerScope` | none | the owner |
| `RecipientsScope(list_id)` | one of the owner's recipient lists | + viewers on that list |
| `CampusScope(campus_id=None)` | None = the owner's campus | + active members of that campus |
| `TribeScope(tribe_id=None)` | None = the owner's Tribe | + members of that Tribe |
| `InvitedCampusesScope(campus_ids)` | the invited campuses | + verified members of an invited campus |
| `PublicScope` | none | anyone, if the owner is publicly eligible **and** gave assent on that change |

- A wider level includes every narrower one. For example, a Tribe audience also reaches the owner's campus.
- `narrowest(...)` gives the most restrictive audience. A derived item uses it, so it may be stricter than its
  source, never broader.
- Stored audiences are typed documents (`to_doc` / `from_doc`). An unknown kind raises, and the profile reads it
  as Owner, so it is denied.

## `decide(viewer, subject, field) -> Decision(allow, reason)`
`decide` is pure. It does no I/O, reads no clock and keeps no cache, so it is fast (Q-7) and a caller can never
store permission in it. It checks these in order:
1. An unknown field is denied (`unknown_field`).
2. A closed subject is denied (`unavailable`).
3. The owner is allowed (`owner`).
4. A blocked or muted viewer is denied (`blocked` / `muted`).
5. Age and market requirements apply, for subjects that declare them. A profile declares none.
6. Public: `public_ineligible`, `public_no_assent`, else `public`.
7. Each level in turn: `recipient`, `campus_member`, `tribe_member`, `invited_campus_member`, else
   `not_in_audience`.

`may_set(scope, assent, owner_eligible, selectable)` is the write side. Its reasons are `audience_unavailable`,
`public_ineligible`, `public_no_assent` and `allowed`.

A denial is final. The caller returns zero bytes for that field.

## Providers (`policy.providers`)
| Interface | Methods | Real provider today |
|---|---|---|
| membership | `campus(account) -> CampusMembership(campus_id, active, verified) \| None`, `tribe(account)` | none (Tribe 23 campuses, Tribe 25 Tribes) |
| relationship | `relation(owner, viewer) -> none \| contact \| blocked \| muted`, `recipient_lists(owner, viewer)` | none (Tribe 18 block and mute, Connections) |
| eligibility | `public_eligible(account)`, `age(account)`, `market(account)`, `expired(account)` | false, unknown, ok, false (Tribe 23; interpreted) |

- Today a Campus audience reaches only the owner, and Public is never eligible.
- Tests and the harness install fixture providers with `providers.use(...)`.
- `providers.viewer(...)` and `providers.owner_facts(...)` resolve the facts once per read. Then `decide` runs per
  field.

## The gate (`python -m modules.policy.gate`)
The gate is a static AST scan of `backend/modules` that excludes `policy` and tests. It reports three kinds of
finding:
- `audience_compare`: a comparison with an audience-named operand. Presence checks (`is None`, `"audience" in d`)
  do not count.
- `audience_branch`: a condition that indexes or calls something audience-named.
- `lattice_internals`: importing `Level`, `level` or `LEVEL`.

Pre-existing uses that are not content audiences are allowlisted with an exact count and a reason in
`docs/contracts/policy_allowlist.json`. These are the flag rollout audience, the T15 projection data class and the
T16 purpose hook, which P3 moves into the policy. A count above an allowance is a finding, and so is a stale
allowance.
