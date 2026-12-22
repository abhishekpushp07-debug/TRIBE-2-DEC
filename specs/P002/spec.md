# P002 · Foundation API

## A.A · Foundation boundary (REQ-1102 to REQ-1118, D-179 and D-234)

A person can tell whether the API is ready, read a stable error and
retry a failed request. The client and the API share the declared
contract. The phone can transfer private objects directly to storage
after a feature has verified the current user, asset and quota.

**Owner restatement** — App ko server se ek hi tarah ka jawab milega.
Server taiyaar na ho to app ko dobara koshish ka samay milega. Private
file ke liye do minute ka link milega. Upload beech mein ruk jaaye to
sirf bache hue hisse bhejne honge. Abhi storage ki jaanch local hai.

The unit owns the readiness endpoint, committed contract and generated
clients, request validation, error and log policy, limits, shutdown,
configuration, preview template, storage adapter and recovery checks.
P002 adds no business tables or customer screens. P003 owns database
isolation. P004 owns command persistence. P007 verifies identity. P012
owns the phone transfer. The first remote effect brings its own outbox
under D-181. No second worker or live deployment is authorized here.

At integration, use the named checks below and D-234's source boundary.
Treat inherited command, role, policy and history code as pending
replacement even when a surrounding build passes. A.Q still needs the
real ingress and private database. A.L requires the replacement P004-A.B.
The current SDK fixtures establish local behavior only.

## A.E · Database readiness (REQ-1102, REQ-1103, D-229)

A load balancer can send traffic to this instance only when the database answers.
The route is a readiness check. Liveness stays with the host's TCP check.

- R1. Every GET /api/health makes one fresh, read-only PostgreSQL probe. Only one
  row containing the numeric sentinel 1 returns 200 and exactly {ok: true, db: true}.
- R2. Missing, wrong, mistyped or multiple results and query failures return the
  same 503 DB_UNAVAILABLE problem. Include Retry-After of 5 seconds and the request
  correlation ID. Never return driver details or a successful status on a bad result.
- R3. The next request can recover immediately. No cached success or failure.

A.E changes no tables, login checks, pool limits, client or OpenAPI shape.
The shared package move (D-184) and the other API stages remain separate work.

## Tests

P002-A.E · scripts/test/p002-health.test.mjs

- R1, R3: readiness checks PostgreSQL on every request and recovers after a query error
- R2: readiness refuses an empty result
- R2: readiness refuses a wrong value
- R2: readiness refuses a string value
- R2: readiness refuses extra rows

P002-A.E · apps/api/test/api.test.ts (existing process and database tests)

- R1: E health: 200 {ok, db:true} with a correlation id and no-store
- R2: E health: 503 DB_UNAVAILABLE when PostgreSQL is unreachable
- R3: X API: PostgreSQL dropping its connections does not crash it; health recovers

## A.Q · Request handling at the proxy (D-229, P001-A.V R2 and V3-12)

- R4. Refuse the test actor header, even if empty, unless the probe is explicitly enabled.
  Respond with a 400 validation problem without echoing the value. Keep test requests working.
- R5. Preserve loopback trust when TRUST_PROXY_HOPS is absent. Otherwise use the configured
  nonnegative integer hop count. Only the address at the trusted boundary sets the IP budget.
- R6. Refuse an invalid count at startup with the key name only.

### Tests for A.Q in apps/api/test/api.test.ts

- Q ingress refuses the test actor header outside test mode
- Q ingress keeps the test actor header available in probe mode
- Q ingress limits requests by the trusted boundary at zero, one and two hops
- Q ingress rejects invalid hop counts without logging their values

Live hop selection belongs to A.Y. This change does not deploy infrastructure.

## A.Q · API database identity and transport (D-229, P001-A.V R7)

- R7. Before listening, accept a PostgreSQL URL only for app_user. A missing,
  privileged or ambiguous login, malformed binding or unsupported query key
  stops the process. Report the key name without any configuration value.
- R8. The development cluster on literal IPv4 or IPv6 loopback needs no TLS.
  Elsewhere require a nonempty CA certificate, preserve server identity checks,
  and pass the provider's host, port, database and credentials to pg as fields.
  Drop the binding's sslmode. Never let it replace the verified TLS settings.
- R9. No pool can open from implicit PostgreSQL environment defaults. Validate
  configuration before creating the pool, without making database availability
  a condition for process liveness. Outages still return the R2 readiness error.

### Tests for A.Q in apps/api/test/api.test.ts

- Q database refuses any binding except an unambiguous app_user login
- Q database refuses missing, empty and invalid remote CA certificates
- Q database remote boot accepts a CA and the provider sslmode
- Q database supplies verified TLS and decoded fields without a connection string
- Q database requires explicit configuration and supports local PostgreSQL

Live DigitalOcean checks belong to A.Y.

## A.Q · Standalone migration connection (D-229, P001-A.V R4 and R7)

- R10. The migration CLI runs on Node 24 before any API build. It accepts
  owner_migrator exclusively and verifies current_user on the connected session
  before taking the advisory lock. A missing URL still exits 2. A different
  login or effective role exits 1 and says "only as owner_migrator".
- R11. Share the API's URL parser and TLS policy. A nonlocal endpoint requires
  the configured CA and server verification, regardless of the URL's sslmode.
  Reject extra URL options and malformed values before creating a client.
- R12. A failed connection, role lookup or disconnect exits 1 with a fixed diagnostic. Never echo the URL,
  credentials, CA, unexpected server role or raw connection exception.
  Keep migration file and ledger diagnostics intact.

### Tests for A.Q in db/test/binding.test.mjs

- Q migration retains the missing URL exit and refuses a different login
- Q migration rejects malformed bindings and overriding options
- Q migration requires a valid remote CA before creating a client
- Q migration forwards verified TLS and decoded fields without a URL
- Q migration verifies the session role before taking the lock
- Q migration conceals driver connection errors
- Q migration keeps failed role checks and disconnect details private

## A.Q · App Platform preview file (D-190, D-229, P001-A.V R2–R4, R7–R8)

- R13. The unfilled template describes one API, one pre-deploy job, one
  static site and a managed PostgreSQL 18 cluster in Bangalore's VPC. Build
  from tribe only, never automatically on push. Keep account identifiers
  unset. The VPC UUID is required and the template cannot be applied as is.
- R14. Preserve /api at ingress. Serve only a public placeholder from the
  static component. Build the production API without the probe, listen on
  the injected port and check /api/health with more than one second for
  readiness. Keep liveness on TCP and leave proxy trust at its default.
- R15. Only the migration job receives the private owner_migrator binding,
  only at runtime. Run up with no test migrations. The API has an empty
  encrypted DATABASE_URL slot for app_user's private connection details.
  Both processes use the cluster CA. No global or build secrets.

### Tests for A.Q in db/test/preview.test.mjs

- Q preview requires a private managed database and explicit deployment
- Q preview preserves the API path and limits static output to the landing page
- Q preview runs the production API with separate readiness and liveness
- Q preview keeps migration credentials exclusive to the pre-deploy job
- Q preview builds the API workspace with its production configuration

## A.I · First Kotlin operation (D-180, D-184, REQ-1102, 1103, 1108 and 1109)

- R16. Generate a suspend getHealth operation from the public GET operation
  in packages/contracts/openapi.json. Do not expose the legacy auth, probe or
  contract endpoints. Refuse incompatible schemas and private operations.
- R17. Accept readiness only on 200 with both booleans true. A declared error
  needs problem+json, the required Problem members and matching HTTP status.
  Return an invalid result for malformed data. Never include a response in logs.
- R18. Contract generation writes the Kotlin artifact beside the existing TS
  output. The current check names missing or edited Kotlin output and fails.
  Matching output prints an empty drift list. Check the generated diff too.

The F schema-source decision and G error inventory remain open. This slice
has no provider dependency. P006-A.1O supplies one OkHttp transport.

## A.F · Readiness contract (D-184, D-229 and REQ-1108 to REQ-1109)

- R19. GET /api/health describes readiness. Its 200 schema requires exactly
  ok and db, both literal true. The 503 problem documents the five-second
  Retry-After header for database failure and shutdown.
- R20. After the API build, contract check compares the declared operation
  with the compiled Nest controller path and method. It fails if those drift
  even when both committed clients still agree with the document.
- R21. Weakening either success property must fail Kotlin generation. Check
  edited response metadata against the server contract in a disposable copy.

This slice keeps the existing document pipeline. Choosing the schema source,
retiring the runtime document route and replacing legacy consumers still belong
to the wider D-184 migration.

## A.G · Framework exceptions (REQ-1105, REQ-1106, REQ-1110 and REQ-1111)

- R22. Return the same five RFC 9457 fields as the generated client expects.
  Translate framework HTTP 400, 401, 403 and 404 failures into the established
  VALIDATION_FAILED, NOT_AUTHENTICATED, FORBIDDEN and NOT_FOUND problems.
  The catalogue supplies code, title, type and status. The request middleware
  supplies the correlation ID. Never copy a framework message, response
  object, submitted value or status override into the problem.
- R23. Other failures, including ordinary errors with a status field, return
  INTERNAL. Log only the stable classification and request correlation ID.
  A thrown exception may contain arbitrary private input.

The validator's existing safe field issues still go through sendProblem
directly. This change does not reinterpret arbitrary framework messages as
field paths or change the handling of an explicit application refusal.

## A.H · Shared command header validator (D-184, D-187 and REQ-1107)

- R24. Use one API-owned rule for the existing Idempotency-Key header and
  publish the same constraints on all six current command operations. Accept
  only 8 to 128 ASCII letters, digits, hyphens or underscores. No coercion,
  whitespace stripping, case conversion or echoed values.
- R25. Generate a Kotlin validator from the declared command headers. Reject
  inconsistent declarations or unsupported patterns. An edited or missing
  validator must fail the existing contract check.
- R26. Exercise short, long, absent, punctuation, whitespace, non-ASCII and
  mixed-case keys in both languages. The existing login and retry behavior
  remains unchanged. The header is a request identifier, never an identity.

## A.J · Request logs (REQ-1110, REQ-1111 and sign-in design §7)

- R27. Only the registered route template reaches a request log. Use a neutral
  label when there is no match. Preserve a valid correlation ID across the
  response and request events. Replace an invalid ID before logging it.
- R28. Redact PIN, code and device fields including nested values, six-digit
  strings and international phone numbers. Bound traversal by dropping deeper
  branches. Preserve safe fields and avoid evaluating serialization hooks.
- R29. Include the request ID in account activity events. Allow startup
  diagnostics to name the three known invalid configuration keys. Replace
  other boot failures with a stable classification. Never pass exception
  messages or submitted values through to the startup event.

## A.K · Required configuration at boot (REQ-1112 and REQ-1113)

- R30. Both boot scopes refuse an absent, empty or whitespace-only required
  database URL with exit 78. Write the one config_missing event with the
  missing key name to stderr. Never print any supplied value.
- R31. Read only the environment's own keys. Inherited properties cannot
  supply required settings or override optional defaults. Preserve supplied
  nonblank values exactly and continue to omit keys outside the scope.

## A.M · Shutdown admission (REQ-1115 and REQ-1118)

- R32. During shutdown count only the requests admitted before draining.
  Late arrivals never reach the handler and cannot extend the grace wait.
  Closing an admitted response releases its count once.
- R33. Late arrivals receive the correlated SHUTTING_DOWN problem with 503,
  Retry-After of 5 seconds and Connection close. Retain no-store, nosniff
  and no-referrer even when normal request processing is skipped.

## A.O · JSON requests

- R34. Apply the same JSON parser, raw-byte capture and 65,536-byte limit
  to application/json and the accepted application subtypes ending in
  +json. Honor UTF-8 parameters. Preserve the original bytes of a valid
  request and the parsed object, including non-ASCII text.
- R35. Stop an oversized body with BODY_TOO_LARGE and limit_bytes 65536.
  Stop invalid JSON with BAD_JSON. Reject other nonempty media with
  UNSUPPORTED_MEDIA_TYPE. Keep the existing problem format and allow an
  empty request without a content type.

## A.S · Recovery rehearsal

- R36. Use one running API across three PostgreSQL loss and recovery cycles.
  Each cycle must see a healthy 200, a database-specific 503 with a five
  second retry and matching correlation ID, then a fresh healthy 200.
  A dead API, a shutdown response or an unchanged success fails the trial.
- R37. Use a new private PostgreSQL 18 cluster, a generated, unprivileged
  app_user and loopback only. Ignore ambient database settings. Restore on
  probe failure and close the API and temporary cluster on exit. Only emit
  the result, the statuses and timings. No shim or worker.

## A.F · Static contract only (D-184)

- R38. Do not serve GET /api/openapi.json. Return the ordinary 404 problem.
  No operation advertises that route in the committed contract or generated
  clients. Keep all other operations and unique IDs in exact agreement with
  the served route list. Keep the generated mobile copy identical until S4.

## A.V · Local API baseline

- R39. Record the local 95th percentile for GET /api/health and one other
  public application path. Make the second result explicitly a signed-out
  response on GET /api/v1/me. Record the expected status and body checks,
  process, sample count, order, timer, percentile rule and measurement limits.
  Do not substitute the retired schema route or a test-only endpoint.

## A.K and A.N · Separate test entry (D-183)

- R40. The deployable process always runs the fixed application module.
  Even a legacy environment setting cannot add test controllers. Keep
  R4's validation refusal for the reserved actor header. The existing
  harness can still select a separate, unpublished test entry.
- R41. Account budgets require a resolved session. Anonymous requests
  consume only IP capacity, including when a fixture header is present
  inside a test. One validated account shares its budget across requests.

## A.K · Keep the P004 webhook fixture outside the API (D-183)

- R42. The shared config must omit both mock merchant settings. Neither
  build of the public command library may export the two mock helpers.
  The test harness still supplies both helpers to the fixture entry,
  command tests and P004 measurement script. Preserve existing behavior.

## A.K and A.N · Fixed request budgets (D-143, D-183)

- R43. Ignore retired rate settings in both scopes and at startup. Each
  listener owns fresh rolling minute limits of 300 per resolved account
  and 1,200 per IP, with at most 10,000 keys per limiter. A blocked
  request consumes neither budget. Readiness stays exempt.
- R44. The separate test entry can use smaller windows of requests and
  inspect its own key count. Production keeps no list of past limiters.
  Retain the trusted proxy boundary and existing IP derivation.

## A.K · Fixed lifetimes (D-183, REQ-1112 and REQ-1301)

- R45. Neither config scope accepts the old lifetime settings. Preserve
  the ten-second drain budget, ten-minute sign-in transaction, personal
  session of 30 days and shared session of 12 hours. Check both session
  types on a disposable database with the existing local issuer.
- R46. An actor command reserves a key for 24 hours by database time.
  A retry cannot extend it. Reuse after expiry resets the time and
  previous response, permits a different body and commits a single
  fresh outcome. Only the caller's scoped key can be renewed. The
  transaction clock and retention cannot come from a route argument.

## A.F and A.H · One request schema source (D-184, REQ-1106 to REQ-1109)

- R47. Generate the committed OpenAPI 3.1 JSON request bodies of start,
  callback and recovery from the exact strict input validators in use.
  Keep the request required. Include the optional shared boolean and
  login hint. Preserve required fields, string limits, character sets,
  S256, email format and the rejection of unknown members.
- R48. A changed schema must be detected even when response clients do
  not change. Generation must remain offline and reproducible, with no
  API boot, new dependencies or production call to the generator.
  Compare schema sources on the same requests. Leave the transforming
  draft fixture out of this decision pending D-184 retirement.

### A.H · Recovery note safety (REQ-1106)

- R49. A recovery note is optional, at most 500 Unicode code points, and
  must survive a PostgreSQL UTF-8 text round trip without substitution.
  Refuse U+0000 and isolated high or low surrogates with a 400 validation
  problem containing only the field path and issue code in its issue.
  A corrected submission using the same key can still open the request.
  Preserve spaces, newlines, Hindi, supplementary characters and U+FFFD.

## A.O · Browser origins (REQ-1118)

- R50. Only exact serialized HTTP or HTTPS origins in CORS_ALLOWLIST can
  receive a credentialed browser grant. Trim separators, preserve distinct
  ports, and ignore wildcard, opaque, path-bearing and malformed entries.
  A regular request with no grant can still reach the route. A refused
  preflight uses the existing 403 problem and carries no grant.
- R51. When grants vary by origin, append Origin to Vary for all outcomes.
  Keep existing values and no-store. Preserve the positive preflight
  contract and existing server-to-server and native clients.

## A.I · Readiness retry interval

- R52. A 503 problem requires the delay declared by the readiness contract.
  Accept one unsigned decimal delay in seconds with optional surrounding
  HTTP spaces or tabs. Leading zeroes preserve its integer value. Missing,
  combined, signed, non-decimal or mismatched delays are invalid.
- R53. Return the checked seconds on a valid 503 problem. Other declared
  errors do not claim a fixed delay. Never start a retry or alter the
  success path. Reject missing, optional or unsupported 503 header schemas
  at generation time. Keep generated values within positive Kotlin Int range.

## A.STORE · First private read boundary (D-186, D-225)

- R54. Give uploads and server-made public copies fresh, opaque 128-bit
  object keys. A private read takes only an already authorized private
  key. Request a 120-second GET from the designated private BLR1 bucket.
  Return a usable URL only on its exact HTTPS origin for this key. Never
  redirect a private read to a CDN. A malformed result is unavailable.
  Signing errors cannot appear in the public outcome or alert.
- R55. Count successful mints per private bucket on the API instance
  over the preceding 1,000 ms. Include mints either side of a second
  boundary. At 400, emit a high-rate alert with aggregate data only.
  Coalesce repeats for one second during sustained traffic. An alert is
  advisory and must not block a read. No timers or per-actor records.

## A.STORE · Private single-file upload (D-225)

- R56. For an authorized small upload allocate a fresh opaque target
  in the configured private BLR1 bucket. A request specifies its size
  and a canonical base64 SHA-256 digest. Only a whole number of bytes
  from 1 through 5 MiB minus one may use this path. Larger files need
  the resumable path. Never accept a target or an ACL from a phone.
- R57. Ask for one five-minute PUT. Require content length, host,
  private ACL and SHA-256 in the signed header list. Give the caller
  only the URL for that origin and key and the exact upload headers.
  No file bytes or provider errors pass through this API. A malformed
  or failed grant is unavailable. A rejected input never calls storage.

## A.STORE · Multipart resume (D-225, P001-A.N R3)

- R58. Split the original byte count deterministically into at most
  10,000 parts. Use 5 MiB parts when possible. Grow them just enough
  to keep that count through 5 TB. The last part alone can be smaller.
  Reject a fractional size or a file outside the multipart range.
- R59. After a break, compare all pages of the provider's ListParts
  with the plan. Return missing numbers only, in increasing order.
  Reject truncated, duplicate, out-of-range or wrong-size listings.
  Never mutate a provider list or treat a partial list as complete.
  A complete list means no new transfers. Verification of content
  and the provider completion call remain separate.

## A.STORE · Grants for missing parts (P001-A.N R3, D-225)

- R60. Open a signing session from one authorized server record for a
  private multipart upload. Bind the object key and upload ID once.
  Accept only a complete provider listing for this record. Only a missing
  part with a canonical SHA-256 checksum may reach the signer. A retry
  can reuse the same part until the next reconciliation.
- R61. Request a five-minute UploadPart with its exact size, checksum,
  upload ID and one-based part number. Return only its private origin URL
  and headers. Deny a different, duplicate or absent operation field,
  unbound required headers, bad expiration or missing signature.
  Single-file grants cannot carry multipart coordinates. The provider
  sets private ACL at initiation. No part can override it.

## A.STORE · Verify the returned private read (D-225)

- R62. Before counting or returning a read, require exactly one
  120-second expiry, the host header alone and a non-empty signature
  field in the provider's URL. Reject multipart coordinates on reads.
  Keep ordinary SDK query fields intact and return the original URL.
  Failed validation must not count toward the rate alert.

## A.STORE · Read every page before resuming (D-225, P001-A.N R3)

- R63. Starting at marker zero, read the ordered pages for exactly one
  authorized bucket, key and upload ID. Snapshot the record before I/O.
  A partial page must advance to its final part number. Require an
  explicit final page. No page can contain more parts than remain.
- R64. Expose missing part numbers and the corresponding grant operation
  only after successful reconciliation. Stop on a wrong identity,
  invalid length, duplicate, out-of-order number, broken marker or lost
  page. Return a neutral failure without provider data. Reject a bad
  upload record before I/O. Never sign during the listing itself.

### A.STORE · Named checks

- R54 — P002-A.STORE issues fresh opaque targets and a two minute private read
- R54 — P002-A.STORE releases only an exact private origin and object
- R55 — P002-A.STORE alerts on the 400th successful mint across a second boundary
- R55 — P002-A.STORE counts completed reads while the alert sink is busy
- R55 — P002-A.STORE failed grants and other buckets cannot trigger an alert
- R55 — P002-A.STORE logs only aggregate rate data
- R55 — P002-A.STORE reports a failed log on the next alert without losing reads
- R56 — P002-A.STORE single PUT binds private ACL, length and checksum to a fresh target
- R56 — P002-A.STORE single PUT refuses invalid lengths and digests before signing
- R57 — P002-A.STORE single PUT rejects unsigned fields and foreign targets
- R58 — P002-A.STORE multipart plan covers the bytes through 5 TB within 10000 parts
- R59 — P002-A.STORE multipart resume keeps only gaps in a complete listing
- R59 — P002-A.STORE multipart resume refuses a partial or inconsistent listing
- R60 — P002-A.STORE missing part grants never sign present, invalid or unlisted requests
- R61 — P002-A.STORE missing part grants require exactly the signed multipart operation
- R61 — P002-A.STORE missing part grants use the original key and exact byte counts
- R61 — P002-A.STORE single uploads refuse part coordinates
- R62 — P002-A.STORE reads check the returned expiry and host binding before counting
- R63 — P002-A.STORE paged resume bounds work before the first and last read
- R63 — P002-A.STORE paged resume snapshots identity and grants only gaps
- R64 — P002-A.STORE paged resume discards partial work on a bad second page
- R64 — P002-A.STORE paged resume rejects broken and mixed responses immediately

## A.I · Unsupported readiness response headers (D-184, R16–18)

- R65. For 200 and every declared error other than 503, refuse to
  generate a client that would silently discard a required response
  header. Reject an unresolved header reference or ambiguous required
  flag before emitting Kotlin. Direct optional headers may carry
  descriptions and examples without changing the generated operation.
  Keep the 503 Retry-After contract under R52 and R53.

### Tests in packages/contracts/test/retry.test.mjs

- R65 — P002-A.I refuse an unrepresented header requirement on success or error
- R65 — P002-A.I refuse an ambiguous response header before Kotlin generation
- R65 — P002-A.I optional response metadata preserves the generated public operation

## A.STORE · Server-side multipart completion plan (D-225, P001-A.N R3)

- R66. Before completing a private upload, use the authorized key, upload
  ID, total size and one stored canonical SHA-256 value per part. Validate
  the record before I/O and capture its values before the first await.
  Fetch fresh, ordered, complete pages for the exact upload. For each part,
  verify the byte count and compare the normalized checksum with its own
  expected value. Accept a nonblank, control-free opaque ETag. Preserve
  quotes. Reject absent or inconsistent evidence without issuing a plan.
- R67. Only after the final page and with zero gaps, return the exact
  bucket, key, upload ID and ordered part numbers with ETags. The manifest
  remains internal. No partial output, provider exception or checksum is
  released. This operation never uploads, completes or publishes an asset.

### Tests in apps/api/test/storage-finish.test.mjs

- R66 — P002-A.STORE completion snapshots the upload and its expected checksums
- R66 — P002-A.STORE completion refuses incomplete server records before I/O
- R66 — P002-A.STORE completion requires each checksum and opaque receipt
- R67 — P002-A.STORE completion returns no manifest for a broken or incomplete listing
- R67 — P002-A.STORE completion permits a single full part

## A.STORE · Bind resumed grants to the completion record (R60, R63, R66)

- R68. Before listing or signing, snapshot one canonical SHA-256 per part
  from the authorized server record used at completion. Refuse missing,
  malformed or miscounted records before I/O. Reject any present part
  whose normalized checksum is missing or disagrees with its own slot,
  even when the length matches. Return unavailable without exposing gaps
  or a signer. Never overwrite a present part. This applies to both a
  complete inventory and ordered pages.
- R69. A missing part can be signed repeatedly for its original digest.
  A different canonical digest, including that of another part, must
  never reach the signer. Later record edits cannot alter the check.
  The size-only planner remains independent of grants. Authorization,
  conflict recovery, live provider checks and completion stay separate.

### Tests in apps/api/test/storage-parts.test.mjs

- R68 — P002-A.STORE complete inventory rejects conflicting receipts before signing
- R69 — P002-A.STORE complete inventory pins the digest for each retry

### Tests in apps/api/test/storage-pages.test.mjs

- R68 — P002-A.STORE paged grants validate every expected digest before any listing
- R68 — P002-A.STORE paged grants stop at the first conflicting checksum
- R69 — P002-A.STORE paged grants retain each digest across reads and retries

## A.STORE · Current access for private part grants (R60, R64, R69)

- R70. Both a complete inventory and the paged path require a
  feature-owned current access check. Capture the sign and check
  functions before the first page. After reconciling the full
  inventory, check every valid grant and retry immediately before
  signing. Give the check and signer the same frozen target, part
  number, expiry and headers. Invalid parts and mismatched checksums
  reach neither function. A newer actor, a changed asset or a lost
  quota must be able to prevent signing.
- R71. Check again after signing and before releasing a URL. Require
  explicit true each time. A missing, failing or ambiguous decision
  returns only unavailable. Never expose the URL, headers or reason
  for a denied request. The feature still owns identity verification,
  live revision and quota lookup. This check cannot cancel a URL
  already delivered or authorize a later completion.

### Tests in apps/api/test/storage-access.test.mjs

- R70 — P002-A.STORE the same immutable request reaches both checks and the signer
- R70 — P002-A.STORE an account switch during listing blocks signing after the last page
- R70 — P002-A.STORE invalid requests skip access and retries check fresh quota
- R71 — P002-A.STORE revocation during signing withholds the part link
- R71 — P002-A.STORE unclear access before or after signing releases no grant

## A.STORE · Dispatch a private completion from the outbox (R66, Rule 84)

- R72. A committed upload command has a valid idempotency key and a
  server record. Before I/O capture its immutable key, bucket, object,
  upload ID, total size and expected digests. The trusted actor-scoped
  claim checks that record and reserves at most one dispatch. Replay
  complete, pending, conflict and reconcile decisions without listing or
  completing again. Missing or invalid decisions grant no permission.
- R73. Only the reserved dispatch may list the exact upload. Verify all
  parts under R66. Immediately before the remote effect require fresh
  authorization on the same deeply frozen manifest. An invalid listing,
  lost permission or failed check cannot send a completion.
- R74. Make at most one completion attempt. Accept only normalized
  confirmation for the same bucket and key. On a lost, malformed or
  mismatched reply return reconcile, never a guessed success or automatic
  retry. Expose only the outcome, without supplier data.
- The caller owns atomic actor and operation scoping, request comparison,
  persistence, crash recovery and reconciliation before retry under P004.
  The fixture supplies those decisions. No public endpoint, live service,
  publication, P004 implementation or transaction is added here.

### Tests in apps/api/test/storage-delivery.test.mjs

- R72 — P002-A.STORE invalid completion commands never claim or list
- R72 — P002-A.STORE a duplicate waits and replays without listing a consumed upload
- R72 — P002-A.STORE ambiguous and rejected claims cannot dispatch
- R73 — P002-A.STORE authorization and completion share one immutable verified manifest
- R73 — P002-A.STORE changed access or incomplete inventory prevents completion
- R74 — P002-A.STORE uncertain completion is reconciled before another attempt

## A.STORE · Start a private multipart upload (P001-A.N R3 step 1)

- R75. Require a valid command key and the R68 size and digest checks
  before reserving a multipart upload. Ignore caller-supplied keys,
  ACLs and upload IDs. Propose a fresh opaque object key in the configured
  private bucket and freeze the exact record, including the digest list.
- R76. Only an explicit dispatch from the actor-scoped claim and a fresh
  positive decision on that record can start the upload. A duplicate,
  conflict or uncertain earlier start cannot call storage. The caller
  owns the committed reservation, recovery and replay of a stored record.
- R77. Send only the reserved private target and private ACL. A normalized
  creation result must match the bucket and key and supply a usable upload
  ID. Return only the server record needed for resume. Reconcile a lost,
  unknown or malformed result without retrying. Never release storage
  responses, credentials or uploads to the phone through this boundary.

### Tests in apps/api/test/storage-start.test.mjs

- R75 — P002-A.STORE a fresh private start feeds the same verified record into resume
- R75 — P002-A.STORE invalid starts never reserve a target
- R76 — P002-A.STORE duplicate and uncertain starts cannot send another request
- R76 — P002-A.STORE only a current actor can use a committed start
- R77 — P002-A.STORE uncertain starts require reconciliation without a second attempt

## A.L · Maintain the shared API database

- R78. Start one local loop after a successful public listen. Use the
  same pool. The separate test entry starts no loop. Never delay the
  ready signal to wait for maintenance. Give production no test knobs.
- R79. Sweep on startup and hourly after a completed pass, using only
  the no-argument database routine. Yield between batches of 500.
  Keep the cutoff, access rules and atomic audit inside PostgreSQL.
  Report only bounded counts and fixed error categories. A failed
  pass must not stop the API or prevent a later pass.
- R80. Accept server-registered P004 recovery callbacks. With no
  supplier, sleep until the sweep. With multiple suppliers, rotate
  through them. Failed or deferred events cannot prevent another
  supplier or cleanup from running. Never overlap calls or accumulate
  timers while the database is busy.
- R81. On shutdown cancel future work immediately. Finish an active
  batch inside the existing grace wait before closing the database.
  Keep HTTP counts separate and retain the late-arrival window.

In apps/api/test/maintenance.test.mjs

- R79: L sweep at startup and hourly on the shared pool
- R79: L yield between full batches and report only nonempty counts
- R79: L errors and invalid results never leak or terminate scheduling
- R80: L rotate trusted recoveries independently of failed sweeps
- R80: L a slow operation prevents overlapping work
- R81: L stopping while a batch is active skips the next batch and recovery

In apps/api/test/maintenance-entry.test.mjs

- R78: L public listen starts cleanup after readiness on the existing pool
- R78: L the separate fixture entry starts no maintenance
- R81: L shutdown waits for its active batch then closes the shared pool

## A.STORE · Retire a public copy (D-225, P001-A.N R5)

- R82. Make-private and delete remove only a retired public copy, never
  its private source. The server supplies distinct public and private
  bucket names and binds one committed operation to one immutable copy.
  A fresh opaque key identifies each revision. Reject malformed command
  and object keys before claiming. Derive the exact CDN path from that
  key. No caller-chosen URL, wildcard, prefix or alternative bucket.
- R83. A trusted claim reserves one step. Replay completed, pending,
  conflicting and uncertain decisions without dispatch. A live copy,
  a failed check or any decision short of explicit permission cannot
  dispatch. Retiring a revision must not remove a replacement.
- R84. Remove from the public origin first. Advance durably only after
  exact confirmation of deletion or verified absence. A missing or
  ambiguous acknowledgment, including loss of the stage commit, leaves
  the origin step for reconciliation. Resume from a committed deletion
  at the purge step without deleting again. Recheck retirement first.
- R85. Request one path purge. Require acknowledgment of that exact
  path and bucket. A lost or mismatched reply requires reconciliation
  of the purge. Never retry an uncertain effect here or expose its
  response. Acceptance does not prove eviction. The one-hour edge TTL,
  versioning off and unique keys are deployment prerequisites.

### Tests in apps/api/test/storage-removal.test.mjs

- R82 — P002-A.STORE public removal requires separate buckets and canonical keys
- R82 — P002-A.STORE retirement pins the old target through replacement
- R83 — P002-A.STORE replay and rejected claims make no provider calls
- R83 — P002-A.STORE each dispatch requires fresh retirement
- R84 — P002-A.STORE uncertain origin or stage commit cannot purge
- R84 — P002-A.STORE confirmed absence advances before purge and a retry skips deletion
- R85 — P002-A.STORE an unconfirmed purge stays distinct from origin failure

## A.I · Public GET request inputs (D-184, R16 to R18)

- R86. The Kotlin transport takes a path alone. The health GET may
  inherit absent or empty security. An explicit empty operation array
  can clear a document requirement. Refuse null or malformed security
  arrays and any effective security requirement. Allow only omitted or
  empty parameter arrays on the path and GET. Neither may declare a
  request body or hide inputs in a reference. Security belongs at the
  document or operation level. Keep public annotations and unchanged
  generated Kotlin.

### Tests in packages/contracts/test/health-inputs.test.mjs

- R86 — P002-A.I public GET checks inherited security and its empty override
- R86 — P002-A.I public GET refuses ambiguous operation security
- R86 — P002-A.I public GET accepts only empty or omitted parameter arrays
- R86 — P002-A.I public GET rejects a request body on the path or operation
- R86 — P002-A.I public GET rejects unresolved inputs but preserves annotations

## A.STORE · Publish one public image revision (D-225, Rule 84)

- R87. Accept only a server-selected public image with a canonical
  private key, a SHA-256 digest, a positive safe revision and an
  operation key. Require separate configured buckets. Reserve a fresh
  opaque public key with the command before contacting a processor.
  Never accept a target, permission, file name or bytes from the job.
- R88. Only a committed first claim may start. A duplicate, rejected
  or uncertain claim cannot dispatch. Check the current actor's public
  permission against the exact source, digest and revision, including
  at the transition to public access. A paid or members image never
  qualifies. The source stays private.
- R89. Have a server processor prepare a private, write-once object in
  the destination bucket. Check the receipt against both objects,
  the original digest and revision. Require metadata removal, format
  re-encoding and verification plus a canonical output digest. Bind
  that digest to the second committed step. No API image bytes.
- R90. Only the exact staged object may gain public-read. Return the
  new key only after the supplier confirms that object and its digest
  and a final conditional commit succeeds. An uncertain result after
  dispatch requires reconciliation. Do not expose raw replies or retry.
  The claim owner retains the candidate for cleanup even on a lost reply.

### Tests in apps/api/test/storage-publication.test.mjs

- R87 — P002-A.STORE publication rejects invalid sources and shared buckets
- R87 — P002-A.STORE publication reserves a fresh private derivative before exposure
- R88 — P002-A.STORE only one committed claim can start an image transformation
- R88 — P002-A.STORE a private or replaced revision cannot start or become public
- R89 — P002-A.STORE incomplete or misdirected transformation cannot advance
- R89 — P002-A.STORE a failed reservation for exposure leaves the derivative private
- R90 — P002-A.STORE uncertain public acknowledgement cannot release a link
- R90 — P002-A.STORE a stale final commit withholds the public key
