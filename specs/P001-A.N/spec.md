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

## Candidates (the aim's six reads, `evidence/P001-A.N/sources.txt`, read 2026-12-12)

- **DigitalOcean Spaces** (default: same account and region family). Spaces Standard Storage is available in BLR1 (sources.txt:20);
  Cold Storage is not (:21). Facts that matter: presigned URLs with Signature Version 2 and 4 (:33); PUT up to 5 GB (:13);
  multipart parts 5 MiB to 5 GB, up to 10,000 parts and 5 TB (:14-15); incomplete multipart uploads deleted after 30 days (:9);
  presigned URLs are not cached by the Spaces CDN (:10); 800 operations per second per new bucket (:11), the CDN recommended above
  400 reads per second (:12); two ACLs only (:36); $5.00 a month with 250 GiB and 1,024 GiB of egress, then $0.02 per GiB stored
  and $0.01 per GiB out, CDN included (:24-30); 4 KiB minimum billable object (:17). [documented]
- **Cloudflare R2**, added for two documented facts: no egress charge for any storage class (:40), and edge-checked tokens on a
  custom domain (WAF HMAC validation, "requires Pro plan or above", :47), the one path in the aim's reads by which a private object
  could be served from a CDN. Against it: presigned URLs work only on the S3 API domain, not custom domains (:48); no POST form
  upload (:45); storage $0.0185 per GB-month for subscriptions from 1 January 2027 (:41-42); a new supplier account. [documented]
- **Emergent Object Storage: not a candidate.** It fails all three of the guide's questions, as measured on 4 Dec 2026 from the
  legacy preview (`docs/storage/emergent-object-storage.md:6`): DELETE returns 405 and the object stays readable (:23), no signed
  or expiring URLs (:25), no multipart or resumable upload (:32). It is reached with the Emergent platform's key (:10), and that
  platform is gone from the plan: no shim (D-190, register :616-625), this container builds with no Emergent file and `.do/app.yaml`
  replaces the pod (D-157; register :1155), and S4 moves the legacy tree. [measured, legacy]
- No third candidate was read. The build adds one only if both fail a must-have of R2 to R5, naming the documented fact.

## Requirements

- **R1. Candidates, region and the capability table.** One table in this spec: a row per question of R2 to R7, a column per
  candidate, every cell a value with its `sources.txt` line, or "not documented" with the pages searched. Cloudflare R2's data location: can a
  bucket be placed in or near India (location hints, jurisdictions)? Emergent's line keeps the three measured rows above.
  *Success:* no empty cell; every value has a line number that holds the quoted words.
- **R2. Direct upload.** Presigned single PUT and its largest object; multipart with presigned parts (part sizes, count, total);
  presigned POST form upload; any limit on uploads through a CDN endpoint (Spaces: 8100 KiB, sources.txt:16).
  *Success:* each item a documented value or "not documented"; the endpoint the phone must upload to is named.
- **R3. Resume.** How an interrupted upload resumes with the store's own API: listing the parts already stored (ListParts or its
  equal), how long an unfinished upload lives (Spaces: 30 days, :9), and the lifecycle rule that aborts it. No self-run upload
  server (D-188). *Success:* a resume sequence of at most 5 steps, each a documented operation; "resumable" is written only if a
  parts listing is documented as supported.
- **R4. Signed reads.** Presigned GET and its shortest and longest expiry; whether a CDN can serve signed or private objects, and
  at what extra cost; the read rate per bucket. *Success:* per candidate, one line answers "can a private image be served from a
  CDN edge, at what documented price", and one gives the origin's documented read rate.
- **R5. Deletion.** Single DELETE; bulk delete and its keys per call; lifecycle expiration (Spaces: time-based only, no tags, :34);
  what versioning does to a deleted object; whether a presigned GET signed before the delete still returns bytes after it.
  *Success:* each documented, or "not documented; measured by the first pocket that deletes a stored object".
- **R6. Price.** Storage, egress, operations, minimum charge, minimum object size and minimum storage duration, as of the read date,
  plus R4's CDN or token price. Two worked months [inferred, with the formula]: 250 GiB stored and 1 TiB out, and 1 TiB stored and
  20 TiB out. *Success:* each number has its line and read date; each worked figure shows its sum.
- **R7. What it cannot do.** Per-object ACL limits (Spaces: private and public-read only, :36), CORS for browser upload, checksums
  (Content-MD5 and the x-amz-checksum headers), conditional writes, object lock, encryption, bucket and key count limits (:8), and
  how an unsupported call fails (:35). *Success:* each item names the later pocket or guide line it would hit, or "none known".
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
