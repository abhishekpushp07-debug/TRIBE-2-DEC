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

**Restatement for the owner (Hinglish, Rule 51; it goes into the next report, and work does not wait):** Photos aur files ek hi
object store mein jayenge; phone seedha store mein upload karega, server ke through nahi. N sirf supplier ke documents padhkar
likhta hai: upload beech mein toote to wahi se aage chale, padhne ke link kuch der baad expire hon, delete sach mein ho, aur
kharcha kitna. Default DigitalOcean Spaces (Bangalore) hai, kyunki account wahi hai jo hosting ke liye banega; koi naya sign-up nahi.

## What a capability file is here

A capability file is code, not a document: D-186 (register :542-561) and docs/CLAUDE-DETAIL.md:249 define it as the one adapter
file per capability (video, live, payments, store billing, identity, storage) that exports supplier-neutral `kind` unions, with lint
letting features import only these files. D-188 :596 calls N's store "one more capability file"; storage is already one of D-186's
six (:552), so it is that file, not a seventh [inferred]. No document format for a capability exists. The nearest record is the
legacy table `docs/storage/emergent-object-storage.md`. So N adds no new kind of file: its record is the capability table below
(R1), which the pocket that writes the storage file reads. That file's path and `kind` union are that pocket's.

## Candidates

- **DigitalOcean Spaces** (the default: the account OA-08 creates, Standard Storage available in BLR1, `sources.txt`:48).
- **Cloudflare R2**, added for two documented facts: no egress charge (:180), and edge-checked tokens on a custom domain (WAF HMAC,
  Pro plan or above, :217, :327), the one documented way to serve a private object from a CDN.
- **Emergent Object Storage: not a candidate.** It fails all three of the guide's questions, as measured on 4 Dec 2026 from the
  legacy preview (`docs/storage/emergent-object-storage.md:6`): DELETE returns 405 and the object stays readable (:23), no signed
  or expiring URLs (:25), no multipart or resumable upload (:32). It is reached with the Emergent platform's key (:10), and that
  platform has left the plan: no shim (D-190, register :616-625), this container builds with no Emergent file and `.do/app.yaml`
  replaces the pod (D-157; register :1155), and S4 moves the legacy tree. [measured, legacy]
- No third candidate: both pass every must-have of R2 to R5 below.

## Capability table (T003; every cell documented from `evidence/P001-A.N/sources.txt`, read 2026-12-12, unless labelled)

Page dates: Spaces 22 Jun to 4 Dec 2026 (:11, :46, :53, :76, :95, :119, :130, :141, :152, :163); R2 10 Nov to 8 Dec 2026
(:178, :201, :220, :255, :278, :287, :300, :309, :316), its WAF token page 5 May 2026 (:325); the plans page shows none (:334).

| Question | Spaces (BLR1) | Cloudflare R2 |
|---|---|---|
| Region | BLR1 for Standard Storage (:48); Cold Storage not in BLR1 (:50) | no India location: hints are best effort and set only at creation, `apac` the nearest (:289-293); jurisdictions eu, fedramp, us (:295); India not named (:297) |
| Single presigned PUT | up to 5 GB (:29); presigned SigV2 and SigV4 (:80) | up to 5 GiB less 5 MiB (:261-263); PUT is a presigned operation (:205) |
| Multipart | parts 5 MiB to 5 GB, last part smaller; 10,000 parts; 5 TB (:31-33) | parts 5 MiB to 5 GiB, last part smaller (:282-284); 10,000 parts (:265); object 5 TiB less 5 GiB (:257-259) |
| POST form upload | PostObject (:116); CORS allows POST and PUT, one wildcard per origin (:132-136) | not supported (:211, :250); CORS needed for browser uploads (:311) |
| Upload endpoint | the origin: the CDN endpoint takes at most 8100 KiB per presigned upload (:35) [inferred] | the S3 API domain only (:215) |
| Resume | ListParts (:97), UploadPart (:99); unfinished uploads deleted after 30 days (:15), or sooner by a rule (:86, :147) | ListParts and the multipart calls (:222-230); unfinished uploads expire 7 days after start by default (:306) |
| Presigned read expiry | carried in the URL (:123); the control panel offers 1 hour to 7 days (:125); the longest for an SDK URL is not documented (:127) | 1 second to 7 days (:209); valid for anyone holding it until it expires (:213); expired: 403 (:313) |
| CDN for private objects | no: presigned reads are not cached and go to the origin (:17, :169-171), at up to double the bandwidth charge (:19); no CDN token or signed cookie (:175) | presigned URLs not on custom domains (:215); a custom domain gives Cloudflare Cache (:320) and WAF token checks on Pro or above (:217, :327), with the token's lifetime in the URL (:329) |
| Read rate | 800 operations per second per new bucket (:21); the CDN above 400 reads per second (:25); 503 Slow Down, retry with backoff (:27) | per-bucket read rate not documented (:275); the 50 per second limit is for bucket management, not objects (:267-269); 1 write per second per key (:271) |
| Delete | DeleteObjects (:112); keys per call not documented (:114) | DeleteObject, DeleteObjects (:232-234); keys per call not documented (:252) |
| Lifecycle | time-based expiry and unfinished-upload removal, no tag rules (:86, :143-147); how soon an expired object goes: not documented (:149) | delete after N days (:302); removed typically within 24 hours of expiry (:304) |
| Versioning | off by default, API only (:154-156); delete leaves a delete marker (:158); deleting a version is permanent (:160) | not supported (:240) |
| Checksums | Content-MD5 and x-amz-checksum CRC32, CRC32C, SHA1, SHA256 on PutObject and UploadPart (:101-103) | Content-MD5 on UploadPart (:246); CRC64NVME full object, CRC32, CRC32C, SHA1, SHA256 composite (:248) |
| Conditional write | If-None-Match and If-Match not among PutObject's headers (:110) | If-Match, If-Modified-Since, If-None-Match on PutObject (:244) |
| Object lock | lock headers on PutObject (:105-106); no PutObjectLockConfiguration (:108) | not supported (:242) |
| ACLs and access | two ACLs, private and public-read (:92); files private by default (:121); per-bucket keys exclude bucket policies (:41) | public access only through a custom domain or r2.dev, which has no caching (:318-322) |
| Encryption | SSE-C only; no bucket-level setting (:88) | not read |
| Limits | 100 buckets and 200 keys per account (:13); 100 million objects per bucket (:39); one CDN vendor per bucket (:43); unsupported calls: NotImplemented (:90) | 100 Gbps up and down per account (:273) |
| Price | $5.00 a month from the first bucket (:55-57) with 250 GiB and 1,024 GiB out (:59, :63); then $0.02 per GiB stored (:61) and $0.01 per GiB out (:65); CDN included, sharing the allowance (:71-73); inbound free (:69); minimum billable object 4 KiB (:37) | Standard storage $0.0185 per GB-month for an account started from 1 Jan 2027; one started before keeps $0.015 until 15 Mar 2027 (:184-188); Class A $4.50, Class B $0.36 per million (:190); egress free (:180); free tier 10 GB-month, 1 million Class A and 10 million Class B a month, Standard only (:192-194); no minimum duration for Standard (:196); usage rounded up to the next GB-month (:198); Pro plan $20 a month billed yearly or $25 monthly (:332) |

**Resume (R3), on either store:** (1) the API starts a multipart upload; (2) it presigns one PUT per part and the phone sends the
parts straight to the store; (3) after a break, the API lists the stored parts (ListParts, :97 or :222) and presigns only the
missing ones; (4) the API completes the upload; (5) an unfinished upload goes after 30 days on Spaces (:15) or 7 days on R2
(:306), or sooner by a lifecycle rule. A part is at least 5 MiB except the last (:31, :284), so an image under 5 MiB is one PUT
and restarts from zero after a break [inferred]. "Resumable" holds: both document ListParts.

**Worked months (R6) [inferred, from the prices above; 1 GiB = 1.0737 GB; 100 KiB per image read for R2's Class B count]:**
- 250 GiB stored, 1 TiB out: Spaces $5.00 (all inside the allowance). R2 (268.4 - 10) x 0.0185 = $4.78 storage, plus
  (10.74 - 10) million reads x 0.36 = $0.27: $5.05.
- 1 TiB stored, 20 TiB out: Spaces 5 + 774 x 0.02 + 19,456 x 0.01 = $215.04. R2 (1,099.5 - 10) x 0.0185 = $20.16, plus
  (214.7 - 10) million reads x 0.36 = $73.71: $93.87, or $118.87 with the Pro plan.

## Private images at D-194's load (ruling N2)

Yardstick [inferred]: 1 million concurrent users, each loading one image every 10 seconds, is 100,000 image reads a second.

| Option | Price | Rate per bucket | Cache | Revoke |
|---|---|---|---|---|
| A. Origin presigned reads | Spaces: $0.01 per GiB out past the allowance (:65), no request price on its pricing lines [inferred]. R2: $0.36 per million reads (:190), egress free (:180); 100,000 a second for 30 days is $93,312 [inferred] | Spaces: 800 a second (:21), so 100,000 a second needs 125 buckets, above the 100 per account (:13) [inferred]. R2: not documented (:275) | none on either: not cached (:17, :169), not on custom domains (:215) | a URL works until it expires (:123, :213); the expiry we set is the bound; deleting the object stops it [inferred] |
| B. Edge tokens | Spaces: none documented (:175). R2: Pro plan $20 to $25 a month (:332) on top of A's R2 prices for cache misses [inferred] | edge hits do not reach the bucket [inferred]; misses as in A | R2: Cloudflare Cache on the custom domain (:320) | the token's lifetime (:329); an edge copy lives until its TTL ends or a purge (not read) [inferred] |
| C. Public objects under keys no one can guess, only for what the product shows publicly | Spaces: CDN included, same transfer prices (:71, :165). R2: as B, without Pro | the CDN takes the reads; Spaces advises it above 400 a second (:25) | Spaces: Edge Cache TTL (:173); R2: Cloudflare Cache (:320); r2.dev has none (:322) | none by expiry: the link works for anyone until the object is deleted and the edge copy ages out [inferred] |

C suits avatars and public posts, never members-only or paid images. A is the only private option on Spaces, and at the yardstick
it is bounded by the bucket rate. B is the only documented way to serve private images from an edge, and it needs R2 and the Pro
plan. Which to use, and when to move, is R8's entry.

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
- **R5. Deletion.** Single DELETE; bulk delete and its keys per call; lifecycle expiration (Spaces: time-based only, no tags, :86);
  what versioning does to a deleted object; whether a presigned GET signed before the delete still returns bytes after it.
  *Success:* each documented, or "not documented; measured by the first pocket that deletes a stored object".
- **R6. Price.** Storage, egress, operations, minimum charge, minimum object size and minimum storage duration, as of the read date,
  plus R4's CDN or token price. Two worked months [inferred, with the formula]: 250 GiB stored and 1 TiB out, and 1 TiB stored and
  20 TiB out. *Success:* each number has its line and read date; each worked figure shows its sum.
- **R7. What it cannot do.** Per-object ACL limits (Spaces: private and public-read only, :92), CORS for browser upload, checksums
  (Content-MD5 and the x-amz-checksum headers), conditional writes, object lock, encryption, bucket and key count limits (:13), and
  how an unsupported call fails (:90). *Success:* each item names the later pocket or guide line it would hit, or "none known".
- **R8. The choice.** One register entry, D-224 or the next free id at the fold, choosing the store and how private images are
  served at D-194's load (origin presigned reads, edge tokens, or public objects under keys no one can guess for what is not paid
  content). It weighs the supplier rule (:246); new sign-ups in `OWNER-ACTIONS.md` (Spaces sits under OA-08's account; Cloudflare R2 adds
  one); egress price; region; R4's CDN facts. If the store needs an account or a monthly cost, the exact text for `OWNER-ACTIONS.md`
  (under OA-05 or a new sheet), with where it goes. *Success:* Options, Choice, Reason and Undo (swap the one storage file, D-186);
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
