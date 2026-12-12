# P001-A.N · Private object store for images and files

Phase P001-A (Build), pocket N, a doc pocket (D-167), re-aimed by D-195 (register :713). Guide source:
`memory/product/TRIBE-BUILD-GUIDE/phases/P001.md:63`. Version 1. Changes a screen: no

## Restatement

Images and files go to one object store with presigned direct uploads (D-188, register :596); Mux keeps video and its thumbnails.
D-188 cut tusd (set C Eng p170), so "resumable" must come from the store's own API, such as multipart upload with presigned parts.
Hosting is DigitalOcean App Platform in Bangalore with its managed PostgreSQL (docs/CLAUDE-DETAIL.md:238-245, D-190), and the
supplier rule is "use the world's best existing service instead of building our own" (:246).
N answers, from each supplier's own documents with link and read date: which store gives presigned upload, resume, signed reads,
deletion and a price that fits, and what it cannot do. It writes the choice as one register entry, and the owner's line if the
store needs one. N creates no account, uses no key, uploads nothing and changes no code.

**A person can:** see which store holds Tribe's images and files, what it costs and what it cannot do (the owner); write the storage
file against documented limits (the later pocket that first stores an image or a file); re-run every quote (a reviewer).

**Restatement for the owner (Hinglish, Rule 51; it goes into the next report, and work does not wait):** Photos aur files
DigitalOcean Spaces (Bangalore) mein jayenge, usi account mein jo hosting ke liye banega; koi naya sign-up nahi, kharcha $5 mahina
se shuru. Phone seedha store mein upload karega, aur upload toote to wahi se aage chalega. Paid aur members-only photos ke link kuch
minute mein expire honge. Public photo (avatar, public post) ka link kabhi expire nahi hota: jab tak photo delete na ho, link wala
koi bhi use dekh sakta hai, aur delete ke baad bhi zyada se zyada 1 ghante tak CDN se dikh sakta hai. Kharcha $100 mahina ke budget ka 80% aur phir
100% paar kare, to DigitalOcean aapko email karega.

## What a capability file is here

A capability file is code, not a document: D-186 (register :542-561) and docs/CLAUDE-DETAIL.md:249 define it as the one adapter
file per capability (video, live, payments, store billing, identity, storage) that exports supplier-neutral `kind` unions, with lint
letting features import only these files. D-188 :596 calls N's store "one more capability file"; storage is already one of D-186's
six (:552), so it is that file, not a seventh [inferred]. No document format for a capability exists. The nearest record is the
legacy table `docs/storage/emergent-object-storage.md`. So N adds no new kind of file: its record is the capability table below
(R1), which the pocket that writes the storage file reads. That file's path and `kind` union are that pocket's.

## Candidates

- **DigitalOcean Spaces** (the default: the account OA-08 creates, Standard Storage available in BLR1, `sources.txt`:50).
- **Cloudflare R2**, added for two documented facts: no egress charge (:245), and edge-checked tokens on a custom domain (WAF HMAC,
  Pro plan or above, :282, :405), the one documented way to serve a private object from a CDN.
- **Emergent Object Storage: not a candidate.** It fails all three of the guide's questions, as measured on 4 Dec 2026 from the
  legacy preview (`docs/storage/emergent-object-storage.md:6`): DELETE returns 405 and the object stays readable (:23), no signed
  or expiring URLs (:25), no multipart or resumable upload (:32). It is reached with the Emergent platform's key (:10), and that
  platform has left the plan: no shim (D-190, register :620-636), this container builds with no Emergent file and `.do/app.yaml`
  replaces the pod (D-157; register :1155), and S4 moves the legacy tree. [measured, legacy]
- No third candidate: both pass every must-have of R2 to R5 below.

## Capability table (every cell documented from `evidence/P001-A.N/sources.txt`, read 2026-12-12, unless labelled)

Page dates: Spaces 22 Jun to 4 Dec 2026 (:11, :48, :55, :80, :103, :139, :150, :159, :170, :181, :192, :207), spend alerts
19 Oct 2026 (:230); R2 21 Apr to 8 Dec 2026 (:243, :266, :285, :320, :345, :356, :365, :378, :387, :394), its WAF token page
5 May 2026 (:403); the plans page shows none (:414).

| Question | Spaces (BLR1) | Cloudflare R2 |
|---|---|---|
| Region | BLR1 for Standard Storage (:50); Cold Storage not in BLR1 (:52) | no India location: hints are best effort and set only at creation (:367, :371), `apac` the nearest [inferred] (:369); jurisdictions eu, fedramp, us (:373); India not named (:375) |
| Single presigned PUT | up to 5 GB (:29); presigned SigV2 and SigV4 (:84) | up to 5 GiB less 5 MiB (:326-328); PUT is a presigned operation (:270) |
| Multipart | parts 5 MiB to 5 GB, last part smaller; 10,000 parts; 5 TB (:31-33) | parts 5 MiB to 5 GiB, last part smaller (:360-362); 10,000 parts (:330); object 5 TiB less 5 GiB (:322-324) |
| POST form upload | PostObject (:113); CORS allows POST and PUT, one wildcard per origin (:161-165) | not supported (:276, :315); CORS needed for browser uploads (:389) |
| Upload endpoint | the origin: the CDN endpoint takes at most 8100 KiB per presigned upload (:35) [inferred] | the S3 API domain only (:280) |
| Resume | ListParts (:105); unfinished uploads deleted after 30 days (:15), or sooner by a rule (:90, :176) | ListParts and the multipart calls (:287-295); unfinished uploads expire 7 days after start by default (:384) |
| Presigned read expiry | carried in the URL (:143); the control panel offers 1 hour to 7 days (:145); the longest for an SDK URL: not documented (:147) | 1 second to 7 days (:274); valid for anyone holding it until it expires (:278); expired: 403 (:391) |
| CDN for private objects | no: presigned reads are not cached and go to the origin (:17, :198-200), at up to double the bandwidth charge (:19); a CDN token or signed cookie: not documented on either CDN page (:204, :227) | presigned URLs not on custom domains (:280); a custom domain gives Cloudflare Cache (:398) and WAF token checks on Pro or above (:282, :405); the token lifetime is a setting of the rule (:407), and one secret can protect several paths (:409); so rotating a rule's secret revokes every token made with it [inferred] |
| CDN cache of public objects | edge TTL one hour by default (:211), set per bucket and per file (:213), in seconds (:215); shortest or longest TTL: not documented (:217); purge by path or wildcard through the API or doctl (:219-223); how long a purge takes: not documented (:225) | Cloudflare Cache on a custom domain (:398); r2.dev has none (:400); TTL and purge not read |
| File listing | an XML list of the bucket (:152); public would show every key even of private files (:154); private by default (:156) | not read |
| Read rate | 800 operations per second per new bucket (:21), LIST further limited under load (:23); the CDN above 400 reads per second (:25); 503 Slow Down, retry with backoff (:27) | per-bucket read rate: not documented (:340); the 50 per second limit is for bucket management, not objects (:332-334); 1 write per second per key (:336) |
| Delete | DeleteObject (:107), DeleteObjects (:109); keys per call: not documented (:111) | DeleteObject, DeleteObjects (:297-299); keys per call: not documented (:317) |
| Presigned read after delete | not documented; measured by the first pocket that deletes a stored object | the same |
| Lifecycle | time-based expiry and unfinished-upload removal, no tag rules (:90, :172-176); how soon an expired object goes: not documented (:178) | delete after N days (:380); removed typically within 24 hours of expiry (:382) |
| Versioning | off by default, API only (:183-185); delete leaves a delete marker (:187); deleting a version is permanent (:189) | not supported (:305) |
| Checksums | PutObject: Content-MD5, CRC32C, SHA-256 (:118-122); UploadPart: Content-MD5, SHA-256 (:132-136) | Content-MD5 on UploadPart (:311); CRC64NVME full object, CRC32, CRC32C, SHA1, SHA256 composite (:313) |
| Conditional write | neither If-None-Match nor If-Match among PutObject's headers (:128-130) | If-Match, If-Modified-Since, If-None-Match on PutObject (:309) |
| Object lock | PutObject takes the lock mode header (:126); no PutObjectLockConfiguration call (:115) | not supported (:307) |
| ACLs and keys | private and public-read only (:96-100); PutObject takes x-amz-acl (:124); files private by default (:141); per-bucket keys exclude bucket policies (:41) | public access only through a custom domain or r2.dev (:396-400) |
| Encryption | SSE-C only; no bucket-level setting (:92) | all objects and metadata at rest, AES-256, keys managed by Cloudflare (:347-351); TLS in transit (:353) |
| Limits | 100 buckets and 200 keys per account (:13); 100 million objects per bucket (:39); one CDN vendor per bucket (:43); unsupported calls: NotImplemented (:94) | buckets per account unlimited, 100,000 by default (:342); 100 Gbps up and down per account (:338) |
| Price | $5.00 a month from the first bucket (:57-59) with 250 GiB and 1,024 GiB out (:61, :65); then $0.02 per GiB stored (:63) and $0.01 per GiB out (:67); CDN included, sharing the allowance (:73-75); inbound free (:71); minimum billable object 4 KiB (:37); no minimum storage duration on the pricing page (:77) (the 30 days of :45 are Cold Storage's) | Standard storage $0.0185 per GB-month for an account started from 1 Jan 2027; one started before keeps $0.015 until 15 Mar 2027 (:247-253); Class A $4.50, Class B $0.36 per million (:255); egress free (:245); free tier 10 GB-month, 1 million Class A and 10 million Class B a month, Standard only (:257-259); no minimum duration for Standard (:261); usage rounded up to the next GB-month (:263); Pro plan $20 a month billed yearly or $25 monthly (:412) |
| Billing alert | spend alerts email at a percentage of a monthly budget, for total spend or a product (:232-236); Spaces is not named on the page (:238); set by the owner or biller role (:240) | not read |

**Resume (R3), on either store:** (1) the API starts a multipart upload; (2) it presigns one PUT per part and the phone sends the
parts straight to the store; (3) after a break, the API lists the stored parts (ListParts, :105 or :287) and presigns only the
missing ones; (4) the API completes the upload; (5) an unfinished upload goes after 30 days on Spaces (:15) or 7 days on R2
(:384), or sooner by a lifecycle rule. A part is at least 5 MiB except the last (:31, :362), so an image under 5 MiB is one PUT
and restarts from zero after a break [inferred]. "Resumable" holds: both document ListParts.

**Worked months (R6) [inferred, from the prices above; 1 GiB = 1.0737 GB, R2 storage rounded up to the next GB-month (:263);
100 KiB per image read for R2's Class B count; uploads (Class A, :255) left out: under the free 1 million a month (:257) they
cost $0, then $4.50 per million]:**
- 250 GiB stored, 1 TiB out: Spaces $5.00 (all inside the allowance). R2 (269 - 10) x 0.0185 = $4.79 storage, plus
  (10.74 - 10) million reads x 0.36 = $0.27: $5.06.
- 1 TiB stored, 20 TiB out: Spaces 5 + 774 x 0.02 + 19,456 x 0.01 = $215.04. R2 (1,100 - 10) x 0.0185 = $20.17, plus
  (214.7 - 10) million reads x 0.36 = $73.71: $93.88, or $118.88 with the Pro plan.
- Crossover at 250 GiB stored: R2 is cheaper past about 1 TiB out a month; with the Pro plan, past about 4.9 TiB ($25 a month)
  or 4.1 TiB ($20).
- At D-194's yardstick below, 100 KiB per read for 30 days is about 24.7 million GiB out: Spaces about $247,000 a month on
  egress; R2 $93,312 in Class B reads, both before any CDN.

## Private images at D-194's load (ruling N2; fix pass RN2 and RN3)

Yardstick [inferred]: 1 million concurrent users, each loading one image every 10 seconds, is 100,000 image reads a second. At
that rate 400 private reads a second is about 4,000 users viewing private images at once [inferred].

| Option | Price | Rate per bucket | Cache | Revoke |
|---|---|---|---|---|
| A. Origin presigned reads | Spaces: $0.01 per GiB out past the allowance (:67), no request price on its pricing lines [inferred]. R2: $0.36 per million reads (:255), egress free (:245); 100,000 a second for 30 days is $93,312 [inferred] | Spaces: 800 a second (:21), shared with uploads and LIST on the same bucket, so 100,000 a second needs 125 buckets, above the 100 per account (:13) [inferred]. R2: not documented (:340) | none on either: not cached (:17, :198), not on custom domains (:280) | a URL works until it expires (:143, :278); the expiry we set is the bound; whether deleting the object stops it: not documented (R5) |
| B. Edge tokens | Spaces: none documented (:204, :227). R2: Pro plan $20 to $25 a month (:412) on top of A's R2 prices for cache misses [inferred] | edge hits do not reach the bucket [inferred]; misses as in A | R2: Cloudflare Cache on the custom domain (:398) | a token lives for the lifetime the rule sets (:407); rotating the rule's secret revokes every token made with it, on every path it guards (:409) [inferred]; an edge copy lives until its TTL ends or a purge (not read for R2) |
| C. Public objects under keys no one can guess, only for what the product shows publicly | Spaces: CDN included, same transfer prices (:73, :194). R2: as B, without Pro | the CDN takes the reads; Spaces advises it above 400 a second (:25); a CDN miss is one origin operation [inferred] | Spaces: edge TTL, one hour by default (:211), purge by path (:223); R2: Cloudflare Cache (:398) | the link works for anyone until the object is deleted, then from the edge for at most the TTL, or until a purge (:211, :219-223); a public file listing would expose every key, and it stays private (:154-156) |

C suits avatars and public posts, never members-only or paid images. A is the only private option on Spaces; on a private bucket
of its own its 800 operations a second are shared only with uploads, not with public traffic [inferred, design]. B is the only
documented way to serve private images from an edge, and it needs R2 and the Pro plan. R8's entry chooses, and binds the
controls below.

**Binding constraints for D-225 (fix pass, RN2 and RN3), each with its owner:**
- Two buckets in BLR1: a public one behind the Spaces CDN and a private one without it; file listing private on both (:156).
  Owner: the storage owner pocket.
- Every upload goes to the private bucket under a private key, with `x-amz-acl: private` signed into the presigned PUT (:124,
  :98). Owner: the storage owner pocket.
- A public object is a server-made copy: metadata stripped, the format re-encoded and checked (legacy REQ-95 to REQ-98, Q-4 "0
  metadata in served"), under a fresh key from a CSPRNG of at least 128 bits, never derived from an id. Owner: the storage owner
  pocket.
- Make-private or delete removes the public copy and purges its CDN path (:219-223); the edge TTL of the public bucket stays at
  one hour (:211), the longest a removed image can still be served if a purge fails. Owner: the storage owner pocket.
- The API mints every presigned read, so it counts mints per second per bucket and alerts at 400 a second on the private bucket
  (:25). Owner: the storage owner pocket, which builds the counter and its alert.
- The bill: a DigitalOcean spend alert on total spend at a $100 monthly budget (:232-240), set by the owner (OA-05 line).
- The account-deletion sweep of both buckets: P080 (G12; `docs/decisions/0006`:23).
- The storage owner pocket: no P010 pocket fits. A06's 26 pockets build field privacy (P010-A.2A to 2Z); its profile photo
  appears only in the acceptance check (`memory/product/TRIBE-BUILD-GUIDE/phases/P010.md:196`), and the upload rule of 2D (:217)
  is the guide's boilerplate. So P001-A.X records the owner, and the storage file and these controls must exist before
  P010-A.2D, A06's contracts [inferred].

## Requirements

- **R1. Candidates, region and the capability table.** One table in this spec: a row per question of R2 to R7, a column per
  candidate, every cell a value with its `sources.txt` line, or "not documented" with the pages searched. Cloudflare R2's data location: can a
  bucket be placed in or near India (location hints, jurisdictions)? Emergent's line keeps the three measured rows above.
  *Success:* no empty cell; every value has a line number that holds the quoted words.
- **R2. Direct upload.** Presigned single PUT and its largest object; multipart with presigned parts (part sizes, count, total);
  presigned POST form upload; any limit on uploads through a CDN endpoint (Spaces: 8100 KiB, :35).
  *Success:* each item a documented value or "not documented"; the endpoint the phone must upload to is named.
- **R3. Resume.** How an interrupted upload resumes with the store's own API: listing the parts already stored (ListParts or its
  equal), how long an unfinished upload lives (Spaces: 30 days, :15), and the lifecycle rule that aborts it. No self-run upload
  server (D-188). *Success:* a resume sequence of at most 5 steps, each a documented operation; "resumable" is written only if a
  parts listing is documented as supported.
- **R4. Signed reads.** Presigned GET and its shortest and longest expiry; whether a CDN can serve signed or private objects, and
  at what extra cost; the read rate per bucket. *Success:* per candidate, one line answers "can a private image be served from a
  CDN edge, at what documented price", and one gives the origin's documented read rate.
- **R5. Deletion.** Single DELETE; bulk delete and its keys per call; lifecycle expiration (Spaces: time-based only, no tags, :90);
  what versioning does to a deleted object; whether a presigned GET signed before the delete still returns bytes after it; how
  long a CDN keeps a deleted public object. *Success:* each documented, or "not documented; measured by the first pocket that
  deletes a stored object".
- **R6. Price.** Storage, egress, operations, minimum charge, minimum object size and minimum storage duration, as of the read date,
  plus R4's CDN or token price. Two worked months [inferred, with the formula]: 250 GiB stored and 1 TiB out, and 1 TiB stored and
  20 TiB out. *Success:* each number has its line and read date; each worked figure shows its sum.
- **R7. What it cannot do.** Per-object ACL limits (Spaces: private and public-read only, :96-100), CORS for browser upload, checksums
  (Content-MD5 and the x-amz-checksum headers), conditional writes, object lock, encryption, bucket and key count limits (:13), and
  how an unsupported call fails (:94). *Success:* each item names the later pocket or guide line it would hit, or "none known".
- **R8. The choice.** One register entry, D-224 or the next free id at the fold, choosing the store and how private images are
  served at D-194's load (origin presigned reads, edge tokens, or public objects under keys no one can guess for what is not paid
  content). It weighs the supplier rule (:246); new sign-ups in `OWNER-ACTIONS.md` (Spaces sits under OA-08's account; Cloudflare R2 adds
  one); egress price; region; R4's CDN facts. If the store needs an account or a monthly cost, the exact text for `OWNER-ACTIONS.md`
  (under OA-05 or a new sheet), with where it goes. It binds the controls listed under "Binding constraints" above, each with its owner. *Success:* Options, Choice, Reason and
  Undo (swap the one storage file, D-186);
  every documented fact links its page with the read date (D-195 labels).
- **R9. Labels, hygiene and the report.** Labels as D-195 sets them, with the page's own last-verified date where it shows one;
  `sources.txt` in the format of `evidence/P001-A.M/sources.txt` (its first line names the commit; each command a `$ ` line with
  its output); no account, key or upload; no scratch path, UUID, secret or network detail committed. N's section in
  `reports/P001-A.md` (at most 5 lines), a report line of at most 160 characters (D-177), the Hinglish restatement and the
  `HANDOFF.md` line, all as exact text for the fold. *Success:* `bash scripts/secret-scan.sh specs/P001-A.N` and
  `node scripts/scan-logs.mjs` are clean; the report line's length is 160 or less.

## Out of scope and must not

No code, no SDK added, no account, no key used, nothing uploaded. No change to `.do/app.yaml` (it does not exist yet) or to
`OWNER-ACTIONS.md`: any owner action or cost line is a proposal for the fold. The storage file, its `kind` union and its tests
belong to the first pocket that stores an image or a file; measured upload, resume and deletion tests belong there too.

## Tests

None: a doc pocket (CLAUDE.md section 4; D-167).

## How success is measured

A reviewer re-runs each command in `evidence/P001-A.N/sources.txt` and gets the same quotes, except where a page has changed since
the read date; the table has no empty cell; the entry's choice follows from cited facts, with its undo.

## Assumptions

Documents are as read on 12 Dec 2026. "GB" and "GiB" are copied as each page writes them, never converted without saying so.
