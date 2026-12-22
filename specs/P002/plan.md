# P002 · Foundation API plan

## A.A · Scope and inherited code

L3, plan 04, cap $10. Apply Rules 52 and 97 to C-063. Check the
recorded work order in the guide and the P003 report. Align the
decision register, conflicts and generated index. Keep the historical
checkout intact and require replacement in the owning isolated units.
Use the red and green evidence for each new implementation. Reconcile
the API and database branches before the independent integration review.

## A.E · Readiness

- Use lean-context, the builder checklist and D-233 lane 2. L1, cap $50 per plan 05.
- Sources are memory/product/try/P002/requirement.md, D-183, D-194 and D-229.
- Keep the existing thin Nest controller, pool and problem sender. No new provider.
- Use the built module over loopback with an isolated pool mock for malformed results.
- Keep the existing real database and unavailable-server checks as independent evidence.
- Run targeted tests, mutation checks, full harness and API, lint, scans and gate.
- P001-A must close before the unit merges. Track the remaining P002 work separately.

## A.Q · Ingress
Use the existing registry and Express trust proxy setting (L1, $28 cap). Reject
test identities before session resolution. Preserve the default and check each
boundary in the built API. Defer provider-specific hop counts to live evidence.

## A.Q · API database identity and transport
Check the API binding in the existing pool initializer before listening.
Keep CA_CERT in the configuration registry. Verify the built API against
a disposable local database and inspect remote pool options without connecting.
Use the existing readiness harness with an explicitly initialized test pool.

The installed pg 8.23.1 merges the parsed connection string over explicit
options (lib/connection-parameters.js, lines 57–60). pg-connection-string
2.14.1 creates its own ssl object for sslmode=require (index.js, lines 77–79
and 139–150). With explicit fields, pg keeps host and sets SNI for DNS names
(lib/connection.js, lines 97–126). Live certificate and login verification
belong to A.Y.

## A.Q · Standalone migration connection

Place the dependency-free parser inside the API source tree. A leaf package
declares ES modules for Node 24's direct TypeScript import, while the existing
API build emits CommonJS into dist. Use a test-only preload in separate CLI
processes to inspect pg.Client inputs without network access. Exercise the
existing C runner tests on disposable PostgreSQL databases for the real path.

The migration job must include the source parser and its leaf package manifest.
Use Node 24.22.3 for the direct import. Keep both files in any later image or
source filter, including the test that starts the CLI before compiling the API.

### A.Q · Preview file

Use the existing Node workspaces and the production tsconfig. Add a short
build command for the API and its dependencies. The job uses the existing
standalone CLI. Read the template as YAML in a local regression test and
check the component boundaries without credentials, network or deployment.

#### Before any live preview

References 1–8 in `evidence/P002-A.Q/preview-sources.txt` record what the
provider documents. The checked-in template is deliberately incomplete.
It does not provide access control for a public web service. No one should
put real user data here or publish this template as an invitation-only app.

1. OA-08 and OA-09 remain owner actions. Confirm pricing for the mixed app
   and Bangalore region. Only after authorization, prepare the managed
   PostgreSQL 18 cluster in BLR1 and its two restricted logins according
   to D-190. Keep trusted sources restricted. Work on a private copy and
   replace the VPC UUID, cluster and database placeholders there.
2. **Owner only.** Select the same database's private connection details
   for app_user. Put its full private URL in the API component's encrypted
   runtime DATABASE_URL. This is a manual extension to D-229's password
   fallback. The documented private URL for the single db binding contains
   owner_migrator's password, and the reference does not promise a private
   host-only binding or two users on one cluster. Only the job may use
   that binding. Recheck the host, role and database whenever rotating.
   Never put these details in the repo, shell history, evidence or chat.
3. For the future owner sheet, stage the app in the same VPC without
   attaching the database or starting the API or migration job. Verify
   this creation order with the provider before proceeding. From Networking,
   add the app's private egress IP to the database's trusted sources first.
   Then attach the database and verify the app is also trusted. If staging
   is unavailable, keep the app offline until this order is resolved.
4. OA-09 supplies SMS_API_KEY and AUTH_PEPPER. OA-10 supplies the review
   pair together later. Defer other supplier slots until their adapters
   name the keys. Confirm the encrypted settings and remove unused empty
   slots from the private submission. Validate the rendered spec and
   access restrictions before enabling any externally reachable service.
   This file does not implement P007 authentication.
5. The live A.Y checks still include the verified private hostname, network
   and database roles, ingress priority, readiness, measured hop count,
   job ordering, failure and rollback. Never bypass certificate checks.
   Keep the existing shim and rollback scripts until A.Y passes.

Local check after installing the locked dependencies with Node 24.22.3:
`npm run build:preview --workspace @tribe/api`, then `node --test db/test/preview.test.mjs`.
This verifies the local contract. Provider validation and independent
review are pending.

### A.I · Kotlin readiness client

Read the committed operation irrespective of the later D1 schema-source choice.
Generate the selected public GET with its declared status codes and required
fields. Keep a transport boundary for the app's sole HTTP stack. Exercise
generation and drift in the contract tests, then run a Kotlin smoke program
on synthetic replies with the pinned compiler. No app source changes.

### A.F · Readiness contract

Inspect compiled Nest metadata without starting the service or loading real
configuration. Test route changes in a child process and schema changes in a
temporary contract copy. Keep the production database probe unchanged. The
existing A.E checks exercise the matching HTTP response bodies on loopback.

### A.G · Framework exception boundary

Use the current problem catalogue and central responder. Exercise the built
global filter on an ephemeral loopback Nest app with request correlation,
controlled exceptions and a missing route. Observe the log arguments before
redaction. No real user, database or external request is needed.

### A.H · Command header

Keep the input definition under the API in D-184's direction. Share it across
the existing command handlers and OpenAPI. Generate only a header validator for
Kotlin. The HTTP transport and future operations remain in their own pockets.

### A.J · Structured logging

Use synthetic child-process logs and request/response doubles without a
listener. Keep this pocket on the API producer side. The P005 scanner remains
a separate consumer. Explicitly pass the response correlation ID to account
events. Avoid per-request global registries.

### A.K · Required settings

Exercise the compiled registry in child processes with synthetic environments.
Check exit status and both output streams before any database client starts.
Validate presence at the shared boundary and leave URL parsing to its existing
consumer. D-183's reduction of the remaining knobs belongs with the migration
of their consumers, including D-181's worker removal.

### A.M · Admission and late responses

Exercise the real Express middleware on in-memory HTTP requests and hold
responses open across the switch to draining. Check the count at each close
and inspect the late response as sent. No listener, database or clock is
needed. D-181 moved A.L to the API and plan 04 defers its first work until
P004-A.B. Leave the legacy worker and the shutdown timers untouched.

## A.O · One JSON media policy

The middleware currently admits structured JSON but the default parser
only reads application/json. Share one list between Express media matching
and the JSON reader. Keep the 64 KiB cap, verification callback and problem
catalogue unchanged. Check the compiled middleware on a temporary loopback
listener with a local JSON fixture. Stop the listener after the scoped run.

## A.S · Database loss in one process

Run the built API with probes off. Use initdb as the current unprivileged
user in a fresh, private directory. Use the local PostgreSQL 18 tools from
PGBIN. Stop only this cluster via pg_ctl between requests. Bound waits and
fail on an incorrect response instead of retrying past it. The offline
suite exercises the cycle with fixture replies. Run the real command
separately so the ordinary test suite never starts or stops a database.

### A.F · Static contract only

Remove the schema controller from the API module and keep buildOpenApi
for the generator. Compare the committed file directly with the route
list from the existing test-only probe. The two rate and ingress cases
that used the retired endpoint will use the existing stats probe. Keep
legacy preview scripts on their original host and the two generated client
copies byte-identical. No provider or production route replaces the probe.

## A.V · Two local paths

Use the A.S temporary database and compiled API harness as an unprivileged
local user. Disable test probes. The second request has no account, so
measure only the normal NOT_AUTHENTICATED response and never infer the
cost of a signed-in read. Limit concurrency to one. Keep the measured
microseconds in request order so p95 can be recalculated without a server.

The following one-off Node 24 command runs at the repository root after
the API build. PostgreSQL 18 must be available as described in A.S.

```sh
node --input-type=module <<'JS'
import assert from "node:assert/strict";
import {freePort, startApi} from "./apps/api/dist/test/harness.js";
import {temporaryDatabase} from "./scripts/p002/cluster.ts";
const db=temporaryDatabase(await freePort());
const sample={health:[],signedOut:[]};
async function measure(url,path,series,keep) {
  const start=performance.now();
  const response=await fetch(url+path,{redirect:"error",signal:AbortSignal.timeout(3000)});
  const body=await response.json();
  const microseconds=Math.round((performance.now()-start)*1000);
  if (path==="/api/health") {
    assert.equal(response.status,200);
    assert.deepEqual(body,{ok:true,db:true});
  } else {
    assert.equal(response.status,401);
    assert.equal(body.code,"NOT_AUTHENTICATED");
    assert.equal(body.status,401);
    assert.ok(body.correlationId);
    assert.equal(body.correlationId,response.headers.get("x-correlation-id"));
  }
  if (keep) series.push(microseconds);
}
try {
  const clean=Object.fromEntries(Object.keys(process.env).map(k=>[k,undefined]));
  delete clean.PORT;
  delete clean.HOST;
  const api=await startApi({...clean,DATABASE_URL:db.url,API_ENABLE_TEST_PROBE:"0"});
  try {
    for(let i=0;i<110;i++) {
      await measure(api.url,"/api/health",sample.health,i>=10);
      await measure(api.url,"/api/v1/me",sample.signedOut,i>=10);
    }
  } finally {
    await api.stop();
    assert.equal(await api.exited,0);
  }
} finally {
  db.close();
}
console.log(JSON.stringify(sample));
JS
```

## A.K and A.N · Separate test entry

Make the public module static. Use the same listener, ordinary routing,
request guards and shutdown sequence for both entries. The test entry
imports the public routes and adds fixtures in a separate module. Keep
the old switch only in the harness for its callers. Remove it from the
environment passed to the child and from the config registry. The public
entry rejects the reserved header as specified in R4. Never derive a
budget key from this header, even in a fixture. Keep remaining suppliers,
the ingress address decision and P004 hooks separate.

## A.K · Webhook fixture scope

Move the existing P004 helpers unchanged into the compiled test harness.
It already serves command tests and loads no application or database on
import. The excluded test entry reads the two mock settings itself. Keep
the old defaults. Check export membership in both builds and keep the
actual inbox writer in the ordinary command module.

## A.K and A.N · Fixed request budgets

Construct two sliding limiters together per listener. Pass their middleware
to the shared bootstrap. The fixture supplies its own pair and reports only
their combined size. Check the production thresholds and expiry on a fixed
clock, then exercise the existing IP and hop cases against the fixture.

## A.K · Remove API lifetime tuning

Move the built-in lifetimes to the consuming API files. Keep the earlier
A.M wait sequence and worker grace unchanged. For the command library,
the existing creation default and the sweeper already use PostgreSQL
time. Use a conditional upsert on the existing actor, operation and key.
The new row supplies both instants, even on renewal. Exercise this path
with the local command fixture, moving its row into the past through
the actor's own transaction. Keep the real provider and the separate
D-182 revoke path outside this pocket.

### A.F and A.H · D1 request schema comparison

Use the three strict account request validators. Compare direct JSON Schema
2020-12 generation to a YAML round trip with the existing toolchain. Check
representative accepted and refused inputs, generation stability, dependency
impact and whether the parser, errors or transformed values would change.
Keep the existing server paths. Ensure a stale committed callback schema is
detected even when the generated response clients are identical. This does
not implement the replacement P007 phone flow or move the old workspace.

### A.H · Recovery note boundaries

Test the real recovery route on a disposable database with the local issuer
and a synthetic account. Send the invalid notes first, reuse the key for the
corrected 500-code-point note and read the resulting text as the same actor.
Use the strict validator as the source of the generated note rule. Limit this
change to the persisted note and its wire schema. No normalization or trimming.

### A.O · Browser origin grants

Parse the configured origins once per listener. The request path should
only do a set lookup. Use the compiled middleware, a loopback Express
listener, an existing Vary header and synthetic settings. Check the
ordinary and preflight response headers separately. No cookies, database,
third-party site or provider are needed. Do not change session handling.

### A.I · Readiness retry interval

The transport supplies the raw Retry-After value (null if absent, joined
with a comma for duplicates). Keep HTTP parsing in the transport. Project
the fixed integer from the 503 schema without adding a timer or HTTP
dependency. Compile the generated Kotlin and exercise the decoder on
synthetic responses and a single loopback reply from the built API.

### A.STORE · Opaque targets, private reads and origin load

D-225 assigns the private read lifetime to this pocket. Use two minutes
to allow an image request and retry. A new copy always gets a fresh random
key. Use one counter per private bucket on the sole D-190 API instance.
Expire whole millisecond slots lazily and keep counts only. Test a
second boundary, 399 and 400, a long pause, signer failure, and mixed
concurrent completions. Use the existing Clock port and a paid-provider
test signer. The provider owns signing and object transfer.

The input comes from a server-side access decision on a ready private
object. No HTTP handler, client-supplied path or credential is introduced.
A real signer, alert delivery, private upload and checksum handling, the
public processing job and purge still require separate work before use.

### A.STORE · Upload under 5 MiB

Use the single PUT for the small images in P001-A.N R3. Give the phone
five minutes for transfer and retry. Reject an absent or malformed digest
before allocating the object key. A positive 32-bit length below the
first multipart boundary binds this grant to the stated file size.
The signing port must include the required headers in the signature.
Use a checked URL on the same private origin as reads. Keep its query
intact. The provider checks signatures, checksums and expiry. A separate
feature decision must limit the asset type, quota and audience before
granting an upload and verify the stored object before publication.

### A.STORE · Reconcile a complete provider listing

Use the smallest integer part length satisfying both the 5 MiB minimum
and the 10,000-part limit. Count the 5 TB upper bound in decimal bytes.
Even its full parts stay below the documented 5 GB maximum. Allocate
one bounded presence map, scan the listing once and emit only gaps.
Read the total from the authorized upload record and the listing from
the private origin for that object and upload ID. Do not accept a
phone's claim of which parts exist. Check ETags and checksums later
before completing an upload. See P001-A.N source lines 31, 33 and 105.

### A.STORE · Issue grants after reconciliation

Use the existing part plan once per loaded listing and snapshot the
trusted key and upload ID. Index gaps for constant-time lookup when
issuing several grants. Do not allocate all URLs. Accept only a number
and digest from the phone. Derive the expected length on the server.
The signed URL must use the grant's exact operation and contain one of
each required query field. Compare the decoded upload ID once, preserving
the original URL for transport. Keep ACL at initiation and SHA-256 on
each part. See P001-A.N sources 31–33, 105, 131–136 and D-225.

### A.STORE · Returned grant constraints

The SDK owns signing and the provider verifies the signature. The storage
file checks the original path and the operation fields once. Check the
issued lifetime as well as the requested lifetime. Only a host-bound GET
can be opened without additional headers by the image loader. Apply the
same duplicate-field rule across the three grant types.

### A.STORE · Bounded pagination

Keep the supplier operations and identity checks in the storage file.
Move the existing pure byte plan into a private helper beside it and reuse its
size bounds while collecting the normalized inventory. It contains no
supplier API or bucket settings. Validate each page before continuing.
The marker is the last part number received. It can advance at most
10,000 times. Consume each number and length before awaiting another page.
One complete listing feeds the same signing session as R60 and R61.

The API compiles to CommonJS. Use the explicit TypeScript extension for
the new source import and have the pinned compiler rewrite it to .js
for both normal and preview builds. Previous imports remain unchanged.

## A.B · Workspace layout

L3, plan 04, cap $10. Record D-180, D-183, D-184 and D-229 in
[the layout ADR](layout-adr.md). Distinguish current development
dependencies from deployable components. Check the preview template,
local evidence paths and the Android modules on their owning branch.

### A.I · Header coverage for each response

Use the documented public GET and the existing Kotlin transport boundary.
The 503 response already has a dedicated projection. Check the remaining
responses for header requirements the transport cannot carry. Apply the
rule to additional declared error statuses as well. Change only projection
validation and its contract cases. Confirm the generated client stays
byte-identical. No network, database or mobile build is needed.

### A.STORE · Completion input to the private SDK

Use the R63 page reader and R58 size plan. Consume each part once and
copy just the number and ETag into an ordered manifest for a later SDK
call. Keep the checksum list on the server with the signed operation.
An ETag is an opaque identifier. Never treat it as proof of content.
Use a normalized verified checksum from the trusted supplier boundary.
The offline check assumes that evidence is available. Refuse to proceed
when it is absent. Provider verification, durable command ownership,
rechecking access and idempotent completion remain separate.

### A.STORE · Resumed grants and the completion record

P001-A.N R3 signs missing parts only. R66 already requires a canonical
server digest per part. At 4e566c2 a same-size conflict could appear
complete on resume and then fail completion. The signer also accepted
another part's digest for a gap. Use the same validated snapshot for
resume and completion. Require verified digests at both internal signing
entry points. Only their offline fixtures call them today. Keep the
size-only resume planner and the upload grant response unchanged.
No provider access, SDK, durable state or new dependency.

### A.STORE · Current access on each grant

P002 A.A gives the caller the current user, asset and quota decision.
P012 requires cleanup on sign-out or account switch. Approval can lapse
while listing pages or awaiting the signer. Bind the trusted callbacks
once and check inside each validated grant on both sides of signing.
Keep actor data in the feature's closure. Fixtures change a local
account, revision or quota without an SDK, credentials or requests.
Use the signed request's frozen primitive values and headers, the
existing neutral failure, and separate access and storage defect lists.

### A.STORE · Outbox completion attempt

Apply P001-A.N R3 step 4, D-181, D-186 and P004 C to G, K and P.
The feature binds the actor, operation and revision to its claim and
access callbacks. The claim finishes before storage I/O. Read the
existing validated inventory and expose the verified manifest only to
the check and the normalized completion call. Return a neutral outcome.
Keep work behind the storage capability file. Local fixtures model a
pending duplicate, a previously completed upload and lost confirmation.
The durable command and outbox remain separate under D-234.

### A.STORE · Private multipart initiation

P001-A.N R3 step 1 precedes part grants. Use D-225's private ACL,
fresh key and original per-part digests. The feature compares the
actor, operation and request body before persisting a proposed target.
Never include that random proposal in the request fingerprint. Commit
the claim before sending. Re-read current access after the wait.
The operation can replay an existing server record without sending
again. An uncertain first attempt requires reconciliation. Exercise
the port with local callbacks. D-181 keeps durable outbox work with
the first real supplier. Do not infer any live SDK response format.

## A.L · Periodic loop inside the API

L1, cap $35. D-181 and D-235 require one API pool. Retain guide V-43's
startup and hourly cadence and 500-row cap. D-183 keeps timing in the
server. P004 owns the no-argument SECURITY DEFINER routine and per-batch
audit. The local P004 branch supplies 0011 through 0015. Reconcile
migrations before enabling this build on a shared database.

Use one unreferenced timeout after work settles. Yield 25 milliseconds
between full batches. Retry a failed sweep after one minute. Take one
registered recovery callback every five seconds in round-robin order.
A callback closes over the trusted P004 endpoint and its recovery
transaction. No live supplier is registered yet. No second login,
environment setting, new dependency or public test route. Stop before
the ten-second HTTP drain begins. Do not let a slow query extend that
wait. Keep the production hooks out of the fixture entry.

Use Node mock timers for the isolated loop. Exercise startup and shutdown
on the compiled Nest entry with a process-local pool and listener. Test
the built loop with a private PostgreSQL 18 fixture and P004's recovery
callback. Refresh the bound A.K entry proof when changing main.ts.

## A.STORE · Retire one public key

P001-A.N records single-object delete and path purge. D-225 assigns
both operations to this capability. Each copy has a fresh key even if
the same photo becomes public again. The feature retires the old key
in the visibility transaction. A server-owned claim compares the
actor, command and copy before authorizing one dispatch. It persists
the verified origin result before granting the purge step. The caller
records the final outcome and reconciles abandoned attempts under P004.

Use one frozen record and separate minimal requests for the two
operations. The canonical internal path has one leading slash. The
provider binding owns conversion to its API format. Accept only its
normalized receipts. Do not infer absence from an arbitrary HTTP error.
Use a local supplier fixture. No external call, CDN configuration or
permanent deletion is part of this check.

### A.I · Public GET inputs

Check the direct Path Item and its GET before emitting Kotlin. Apply
OpenAPI security inheritance only when the operation omits the field.
Reject unresolved references at either level. Compare accepted variants
with the existing HealthClient.kt and check the current contract for
drift. No transport, server or Android change is required.

### A.STORE · Public image publication

Keep the processor in its own supplier module. Reuse the existing
storage key generator and SHA-256 parser. A job comes from the
authorized feature outbox. The claim compares actor, operation and
original body while ignoring the new candidate on replay. Its owner
must commit the proposed target and exclude concurrent dispatch.
Keep the target private until the receipt is verified. Reserve release
with the output digest and check current access again. Expose only
that immutable derivative. A final conditional commit either attaches
it to the same revision or leaves it for cleanup by publicCopyRemoval.
Recovery checks status before sending anything again.

This local boundary uses normalized supplier receipts. A real processor
must calculate both digests, enforce write-once output, strip metadata
and validate the re-encoded image. D-225 requires a measured hosting
decision before adding a component. No dependency, worker or real
supplier is introduced. P004 claims and asset transactions stay separate.
