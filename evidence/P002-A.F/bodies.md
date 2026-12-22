# P002-A.F and A.H · D1 input schema choice

Use the Zod input schema as the source of each strict JSON account
request. The [previous contract](../redlogs/P002-A.F.r3.log) excluded
the optional shared-device flag from the callback and omitted the string
limits on all three requests. This also let a stale callback schema pass
the drift check while the response clients remained unchanged.

## Comparison

The [results](bodies.log) compare Zod 4.6.7 input export with an equivalent
YAML-first prototype using yaml 2.9.1. For each validator, export
`toJSONSchema({ io: "input" })`. Serialize with YAML.stringify, parse the
result, and use z.fromJSONSchema as the server validator. Compare each
safeParse outcome and either its data or its list of issue codes and paths.
Compare the input schema exported by the rebuilt validator as well.

| Input | Cases | Same decision | Same data or issues | Same schema after rebuild |
|---|---:|---:|---:|---|
| Start | 12 | 12 | 12 | yes |
| Callback | 13 | 13 | 13 | yes |
| Recovery | 12 | 12 | 10 | no |

Each set used a valid object, an extra key, null, an empty object, an
array and a number. Start varied the hint, method, client, route and
challenge length. Callback varied the flag, state, code and verifier.
Recovery varied address syntax and length, null and Hindi notes of 500
and 501 characters. YAML parsing alone preserved all three schemas.
Rebuilding the email rule combined its format and pattern into allOf.
Two invalid addresses then produced a different issue list.

Direct export preserves the current parser, error behavior and dependencies.
The compiled generator stays off the API boot path. OpenAPI 3.1 supplies
the JSON Schema dialect. There are no handwritten copies of these bodies.
A second generation left the same bytes. The generated Kotlin and TypeScript
clients did not change. The [body mutations](../P002-A.F.mut-bodies/mutations.json)
exercise each mapping, strictness, required bodies, note storage and drift detection.

## Scope

This covers request shapes. Response schemas and the future phone flow
are separate. The pinned Zod version counts Unicode code points at the bounds.
A note of 499 Hindi code points and one supplementary character fits the
500 point limit. The [note checks](../P002-A.H/notes.md) cover storage.
The draft fixture trims before checking length,
a transformation that JSON Schema cannot express. Its retirement and the
workspace move are still pending under D-184. Independent review is open.
