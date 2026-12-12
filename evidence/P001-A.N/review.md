# P001-A.N · Review (T005) and fix pass (T006)

The review: one Opus reviewer with both pairs of lenses (correctness with a fact check of every cited line; evasion in normal work),
Rule 70 as D-213 amends it, on the diff 6b51d2a..980ce34 and the fold's proposals. It re-ran the 178 commands of
`evidence/P001-A.N/sources.txt` twice (byte-identical), confirmed that the trial check's seven findings were fixed, re-did the
arithmetic ($5.05, $215.04, $93.87, $118.87, 125 buckets, $93,312, $8.91 against $15.24: all right) and measured the report line
(144 characters).

## Findings, as the reviewer gave them

| id | finding | type | grade | when |
|---|---|---|---|---|
| F1 | Public-read rests on two unread Spaces pages, "Set File Listing Permissions" and "Manage the CDN Cache" (default TTL one hour, "or choose another value"). D-225 cannot bound how long a deleted or made-private image is served, nor rule out key exposure by a public file listing. | breaks R5 and R8 | major | normal work |
| F2 | D-225 must say a public object is a server-made copy under a fresh key (legacy Tribe 17 P3 REQ-95 to REQ-98, Q-4 "0 metadata in served"); otherwise a presigned PUT to a public-read key publishes the original (location data, unchecked format). Open: key making (CSPRNG, bits, never from ids); `x-amz-acl` signed into the PUT; new key and purge on make-private; the account-deletion sweep (`docs/decisions/0006`:23, DPDP). The Hinglish line does not say that public links never expire. | new requirement | major | normal work |
| F3 | The move triggers have no measurer; 800 operations a second are shared with uploads, LIST and CDN misses; 400 a second is about 4,000 concurrent users at the yardstick. | breaks R8 | major | normal work |
| F4 | The R2 crossover ignores the Pro plan (about 4.9 TiB at $25, 4.1 TiB at $20); Spaces at the yardstick is not worked out (about $247,000 a month at 100 KiB a read). | record error (ruled, RN4; none given) | minor | normal work (ruled) |
| F5 | Table gaps: R2 encryption "not read"; Spaces' single DeleteObject and minimum storage duration; R2's bucket limit; the presigned-read-after-delete row must read R5's "not documented; measured by the first pocket that deletes a stored object". | record error (ruled, RN4; none given) | minor | normal work (ruled) |
| F6 | Cited lines that do not hold the words: :92 for the two ACLs; "apac the nearest" unlabelled; the WAF token lifetime is in the rule, so rotating the secret revokes all, which option B misses; :175's "no" from one page; :101, :103 and :105-106 do not say which operation. | record error (ruled, RN4; none given) | minor | normal work (ruled) |
| F7 | D-190 cited at :616 (it starts at :620); "10,000 parts" omits R2's line; R2 storage $4.79, not $4.78; Class A writes left out silently; `plan.md`:27 names a scratch path; the OA-05 bullet does not say the key is per bucket. | record error (ruled, RN4; none given) | nit | normal work (ruled) |

## The head's rulings

- RN1 (F1): fix. Read both pages, including the purge, by running T002 again. D-225 then bounds the CDN window (the TTL N sets
  for public objects, plus a purge on delete) and states that file listing stays private on every bucket.
- RN2 (F2): fix, in D-225 as binding constraints, each with its owner: uploads always go to a private key with `x-amz-acl: private`
  signed into the PUT; a public object is a server-made copy (metadata stripped, format re-encoded and checked) under a fresh key
  from a CSPRNG of at least 128 bits, never derived from ids; make-private or delete removes the public copy and purges the CDN;
  the account-deletion sweep is P080's (G12). The owner of the adapter and its controls is the first pocket that stores an image:
  check P010 (A06's public profile photo); if none fits, P001-A.X records it. The Hinglish line says plainly that a public link
  works for anyone until the image is deleted, then for at most the CDN TTL. Also: two buckets, public and private [design].
- RN3 (F3): fix. The API mints every presigned read, so it counts mints per second per bucket; the storage owner pocket builds the
  counter and its alert. The bill is watched by DigitalOcean's billing alert if documented, else by the owner's monthly check as
  an OA-05 line. The 400 a second threshold is restated against the private bucket alone.
- RN4 (F4 to F7): record errors, fixed in the same pass (D-213), not deferred.
- RN5 (where the public copy is made): by the worker, never by the API. Replaced by RN6.
- RN6 (replaces RN5, after the fix check's note that D-190 chose no worker, register :633): N measures no need for a component, so
  D-225 adds no worker and keeps D-190. The constraint stays: a public object is a server-made copy whose bytes never pass through
  the API (`docs/CLAUDE-DETAIL.md:262`). Where the copy runs (an App Platform job or worker, DigitalOcean Functions, or an image
  supplier) is the storage owner's choice, made by a register entry that amends D-190 with the measured need if it adds a
  component; the re-encoding CPU at D-194's load is measured there.

## Answers (fix pass; each answer names its commits; the proposals are rewritten in the scratch folder, not committed)

- F1, fixed (c32e137, 3585392). T002 ran again with "Set File Listing Permissions", "Manage the CDN Cache" and two more (spend alerts, R2 data
  security): four added, 21 to 25 pages; two runs byte-identical. The edge TTL is one hour by default, set per bucket and per file in seconds (`sources.txt`:211-215); a path
  or wildcard is purged through the API (:219-223); how long a purge takes, and a shortest or longest TTL, are not documented
  (:217, :225). A file listing is private by default, and a public one shows every key (:154-156). D-225 keeps the public
  bucket's TTL at one hour, purges on make-private or delete, and keeps file listing private on both buckets.
- F2, fixed (3585392; the proposals; RN6 for where the copy runs). D-225's binding constraints carry each control with its owner, and the spec lists them. No P010 pocket stores the
  photo (A06's 26 pockets build field privacy; the photo is only in its acceptance check, P010.md:196), so P001-A.X records the
  storage owner, which must land before P010-A.2D [inferred]. The sweep is P080's. The Hinglish line now says a public link never
  expires until the image is deleted, then shows for at most one hour from the CDN.
- F3, fixed (c32e137 for the spend alerts page, 3585392). Two buckets: private reads share their 800 operations a second only with uploads [inferred, design]. The storage owner
  pocket counts presigned mints per second per bucket and alerts at 400 a second on the private bucket (about 4,000 users at once
  at the yardstick [inferred]). DigitalOcean's spend alert is documented (:232-240; Spaces is not named, :238), so OA-05 gains a
  $100 total-spend alert set by the owner.
- F4, fixed (3585392). The crossover is about 1 TiB out a month without Pro, 4.1 to 4.9 TiB with it; Spaces at the yardstick is about
  $247,000 a month of egress before any CDN, R2 $93,312 of Class B reads [inferred].
- F5, fixed (c32e137, 3585392). R2 encryption (:347-353), Spaces' DeleteObject (:107), no minimum storage duration on Spaces' pricing page (:77, the
  30 days of :45 being Cold Storage's), R2's bucket limit (:342); the presigned-after-delete row reads as R5 asks.
- F6, fixed (c32e137, 3585392; G8 below). The ACL names are quoted (:98-100); "apac the nearest" is labelled inferred; option B's revoke says the rule holds
  the lifetime and the secret shared by its paths, so rotating the secret revokes every token [inferred] (:407-409); the CDN token
  row cites both CDN pages (:204, :227); checksums, the ACL header and the lock header are read from PutObject's and UploadPart's
  own sections (:118-136, after G4).
- F7, fixed (3585392; c32e137 for `plan.md`). D-190 at :620-636; R2's 10,000 parts (:330); R2 storage $4.79 with :263's rounding up (the month $5.06; $20.17,
  $93.88 and $118.88 for the second); Class A stated ($0 under the free million, then $4.50 per million); `plan.md` names no scratch
  path; the OA-05 bullet gives each bucket its own per-bucket key.

## Fix check (one new Opus reviewer on 980ce34..931d943 and the proposals; Rule 70 as D-213 amends it)

It replayed 222 commands twice (byte-identical), found F1 to F7 fixed, the citations and arithmetic right, the report line 143
characters and the scans at 0: no blocker or major. Its eight record errors are fixed before the fold (ruling RG); the head checks
that fix diff once.

| id | finding | type | grade | answer |
|---|---|---|---|---|
| G1 | The proposals tie the $100 alert to about 10 TiB out, but the alert is on total spend (Spaces cannot be named, :238), so it fires earlier | record error | minor | the proposals: the alert is on total spend and fires at or before Spaces alone reaches $100 (about 10 TiB out [inferred]) |
| G2 | This file said "three more pages (25 in all)"; four were added (21 to 25) | record error | nit | fixed in this file |
| G3 | `plan.md` credited the four pages to RN1 and RN4; the spend alerts page answers RN3 | record error | nit | 2492b87 |
| G4 | The two section cuts of `sources.txt` had no anchor check, and the UploadPart heading fact was dropped | one not-found line per fact | minor | d354585: sect prints nothing unless both anchors are found, else a not-found line; the heading fact is back; byte-identical twice |
| G5 | "Email the owner or biller" and "Billing page, Spend alerts tab" are on no sources line | record error | nit | the proposals: each fact cites its line (:232, :240), and the tab path is gone |
| G6 | The spec's Hinglish line lacked the proposals' $100 sentence, which conflicted with OA-05's 80% and 100% emails | record error | nit | 2492b87 and the proposals: both say 80% and then 100% of a $100 budget |
| G7 | This file omitted RN5, named the answering commits once, left F4 to F7 and the trial's findings untyped | record error | nit | fixed in this file |
| G8 | The spec's CDN row claimed the rule holds the secret and the lifetime (:407-409) without a label; :409 only says one secret "can" protect several paths | record error | nit | 2492b87: the facts as quoted, the revocation labelled inferred |
| note | D-190 chose no worker component (register :633); RN5 would add one | note | - | RN6: D-225 adds no worker and keeps D-190 |

## Earlier: the trial check of T002 (Rule 33 job 1, Sonnet 5.5, 3b08c3f; ruling N3)

The trial reviewer re-ran 22 commands (byte-identical) and judged the job failed. Answered by the head's redo, 9da8484.

| id | finding | type | grade | answer |
|---|---|---|---|---|
| T1 | Spaces "not found" for ListParts, DeleteObjects, checksums, POST form upload and object lock; the Spaces API reference lists them (it would flip R3) | missed fact | blocker | fixed: the API reference is read, one fact per grep |
| T2 | The plans page block printed nothing and had no not-found line; the Pro price was lost | missed fact | major | fixed: $20 billed yearly, $25 monthly |
| T3 | R2's minimum part size reported not found; the upload-objects page gives 5 MiB | missed fact | major | fixed: the upload-objects page is read |
| T4 | R2's price change split from its grandfathering sentence (from the aim's own block); `plan.md`'s risk line misread it | misleading pattern | major | fixed: the sentence whole; the risk line rewritten |
| T5 | R2 limit footnotes dropped (4.995 TiB, 4.995 GiB; the 50 per second limit is not for objects) | misleading pattern | minor | fixed |
| T6 | R2 free tier and its Standard-only scope dropped; no minimum storage duration line | missed fact | minor | fixed |
| T7 | Markup fragments, lines over 200 characters, one not-found line for six facts | format | nit | fixed: entities decoded, each fact its own not-found line |
