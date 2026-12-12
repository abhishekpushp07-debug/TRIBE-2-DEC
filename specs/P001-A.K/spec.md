# P001-A.K · Media edge spike: retired

The guide's pocket K, "Media edge spike" (memory/product/TRIBE-BUILD-GUIDE/phases/P001.md:53-55): our own resumable (tus-style, offset-based) upload server, outside the API, with private storage; a 60-second clip uploaded in parts, interrupted, and resumed from the server's offset.
Retired by D-195 (plan/02-decision-register.md:700, :709, :713): the bytes go from the phone straight to Mux with direct, resumable uploads, never through the API (CLAUDE.md:250, :262); no upload server of our own (tusd: D-188, register :578, :584; C-011 at plan/conflicts.md:25).
Lines are cited at 479408d; "register" is plan/02-decision-register.md, and PNNN.md is memory/product/TRIBE-BUILD-GUIDE/phases/PNNN.md.

## Requirements

- **R1.** Resume from the server's offset: P013-A.B records the decision (P013.md:76) and P013-A.L runs the guide's test 5 (P013.md:108; its words at :48; rule R2 at :31). An interruption includes the app closing: uploads survive it as background work (CLAUDE.md:326; founder check 3, P013.md:65), and an upload action carries an idempotency key, so a retry never completes twice (CLAUDE.md:314).
- **R2.** Resume over a real network is measured by the confirmation test in P013-A.B, the first video pocket (CLAUDE.md:260; D-195, register :716); its budget-phone runs wait for OA-02.
- **R3.** Media never through the API: the request-body limit is P002-A.O's (P002.md:36). In the first build the limit was 64 KB and the upload flow's largest body 100 bytes (memory/product/try/P001/findings.md:70, :139).
- **R4.** Private storage: video stays with Mux, played through short-lived signed links (CLAUDE.md:263); images and files go to the object store P001-A.N chooses (D-188, register :587).
- **R5.** No test beyond the guide's own, and no documented fact, is handed on.
