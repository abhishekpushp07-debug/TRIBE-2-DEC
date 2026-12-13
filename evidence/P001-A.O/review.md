# P001-A.O · Review, typed and graded (Rule 72)

## T007: one Opus reviewer, both pairs of lenses (13 Dec 2026, on 45bc6e7, with the head's proposals): no blocker, 2 majors, 7 minors

The reviewer brought the tool back from 3406694 and re-ran it in a new worktree (13:18:43 UTC, 1-minute load 1.13 at the start,
0.71 at the end): "summary: 13 checks, all passed". It matches the committed run: leeway median, minimum and maximum 60.0 s (last
accepted join at 59.00 s in all 10 runs, first refused at 60.00 to 60.01 s); R8's refreshed `exp` 590 s after the first; the
build 79.9 s against 83.4 s; the binary's sha256 the same (a reproducible build); R2's sockets, R5's data counts (0, 0, 5) and
R3's grants the same [measured by the reviewer; output not committed]. Break it, on a harness copy that reused the re-run's binary
(no second Go build): with the loopback address's port 7880 held, the run stopped "R2: a port of 7880 to 7882 is taken"; with one
byte of a copy of the binary flipped after the hash, it stopped "R1: the binary's sha256 changed since the build"; with a
token-shaped line planted after the server started, it stopped "a JWT shape in an output line (R10)", the line unwritten. Each
exited 1, the server PID gone, 7880 to 7882 free, and no process of the reviewer's left.

The two majors are in the head's proposals (the fold's texts and D-228), not in the spec or the tool. The head checked O-C2's
source lines in v1.14.0's module from the Go module proxy before ruling.

| Finding | Severity | Type | Answer | Commit |
|---|---|---|---|---|
| O-C1: row O and the HANDOFF line said another room's token is "refused"; it was accepted into room B and never reached room A (probe.txt:191 to :198, :247 to :252), and R6 asks for "cannot reach room A"; row O's "data refused" overstates (sends completed, not delivered, :181 to :187) | major, normal work | wrong wording | Both texts say "another room's token cannot reach room A"; row O says "publish refused, data not delivered" | proposals (scratch) |
| O-C2: D-228 (b) left out read 3's revocation sentence (src:45); in v1.14.0's source, token revocation on removal is off unless enabled, and a joined participant holds refreshed tokens valid for at least 10 minutes, so a removed viewer could rejoin for about 10 minutes plus 60 s, and (b)'s test after TTL plus 60 s proves nothing (R7 refuses every token then) | major, normal work | incomplete decision | D-228 rewritten: removal with token revocation, never expiry; any server we run enables `token_revocation` with a TTL above the longest token plus 60 s; on Cloud the first live-rooms pocket checks removal revokes (src:45); the test rejoins right after removal with the old and the refreshed token. The source lines are cited [read in v1.14.0's source, not measured] | proposals (scratch) |
| O-C3: the finding said `rtc.node_ip` and a firewall bind 7881 and 7882; `--node-ip` only sets the advertised address, and the run passed it with 7881 still on every address (:62, :135, :140) | minor | wrong claim | The finding names the interface and address filters (`rtc.interfaces`, `rtc.ips`) or a firewall, [inferred, to be measured], and drops node_ip | proposals (scratch) |
| O-C4: the section said the refreshed token came "590 s later" (its `exp` is 590 s after the first) and "both modules checked by sum.golang.org" [measured] (only the server module was compared; the toolchain is checked by the go command, src:166) | minor | wrong wording, wrong label | Both corrected; the toolchain check labelled [documented] | proposals (scratch) |
| O-C5: the End check's pattern counts mostly routine debug lines and misses R6's 6 refusal lines; the 20 "error handling request" lines were not broken down | minor | measurement limit | The breakdown stays here, from the re-run's log (not committed): R7's 10 refusals, each logged for `GET /rtc/v1` and then `/rtc/v1/validate`, the pairs 5 s apart; R6's 2 refusals give 6 lines the pattern misses (4 for the missing room, 2 for the bad signature). The spec points here; the pattern is a known limit of the tool, deleted at T010 | 9b0844d, b1ff9ed |
| O-C6: the spec listed `<dev-secret>` as a mask seen; it appears only in the tool's own command lines | minor | wrong wording | The spec says so | 9b0844d |
| O-E1: rtc-node's logger writes to stdout past the masks and the JWT check; the uncommitted run at 7e502b6 has 636 such lines carrying the host name; the committed run and the re-run have 0 (logger at info) | minor | latent leak | A known limit of the tool, deleted at T010: the committed output has none (counted by the reviewer), and a later probe tool stops on any stdout byte that does not pass its masks | none |
| O-E2: the guard checks only the tool file for being clean; an uncommitted edit to `sources.txt` would change R3's and R7's verdict texts without a refusal | minor | guard gap | A known limit of the tool, deleted at T010; `sources.txt` is committed and unchanged since (`git log`) | none |
| O-E3: the port guard runs in R2, after the toolchain download and the build, so a taken port is found after about 80 s of CPU | minor | guard order | A known limit of the tool, deleted at T010 | none |

Answers to the head's two questions. (1) The leeway reading holds: 20 joins accepted at 59 s and 20 refused at 60 s over two runs,
and the source sets `tokenLeeway = time.Minute`; Cloud is inferred. (b) pointed the right way and was incomplete (O-C2). (2) The 20
lines are the expected refusals, not a hidden failure (O-C5).

No finding: every figure and file:line of the spec's Measured section against probe.txt, every quote against sources.txt, the
labels and the tool line citations (377, 404); 3406694 changes only probe.mjs and 418e15b only probe.txt; the hygiene block clean
on the committed files; D-228 the next free id; P041 R3, P043 test 5 and OA-05 as cited; the simplify figures (3,320, 4,889 and
4,664 words); the report line's length.

## T009: the fix check, one new Opus reviewer, both pairs of lenses (13 Dec 2026, on cd9b40e; fix diff 45bc6e7..cd9b40e and the proposals, v1 against v2): no blocker, 2 majors, 5 minors

The reviewer read every source line D-228 cites in v1.14.0's module (from the Go module proxy) and found each right; O-C1, O-C3 and
O-C4 answered. The head checked O9-1's and O9-2's source lines before ruling. Both majors are in D-228's text; the third reader
runs (D-213).

| Finding | Severity | Type | Answer | Commit |
|---|---|---|---|---|
| O9-1: with revocation on, a removal without `revoke_token_ts` revokes only tokens whose `nbf` is over 60 s before it (`auth.go:139-155`, `roomservice.go:262`), sparing the join token D-228 prescribed and the refresh sent at the join and every 5 minutes; a viewer removed within a minute could rejoin for up to 10 minutes plus 60 s, and the test passed or failed by timing | major, normal work | incomplete decision | D-228's Choice: every removal passes `revoke_token_ts` one second after the removal's second; the test removes within 60 s of the join and of a refresh | proposals (scratch, v3) |
| O9-2: a revocation lasts 11m10s from the removal by default, said to match Cloud (`revoketokenclient.go:25-26`); D-228 capped no token, so a class-length token rejoins after the lapse, which a test right after removal cannot see | major, normal work | incomplete decision | D-228's Choice: every token we mint lasts at most 10 minutes, inside the revocation's 11m10s | proposals (scratch, v3) |
| O9-3: the 11m10s default was cited to a comment (`config.go:603`), not the code (`revoketokenclient.go:26`, :45-47), and the revocation on removal (`roomservice.go:272-274`) was not cited | minor | wrong citation | Cited as the reviewer gives | proposals (scratch, v3) |
| O9-4: the test did not check that our token endpoint refuses the removed viewer; revocation is keyed on identity and room | minor | test gap | D-228's Choice adds the endpoint rule and its check, under any identity | proposals (scratch, v3) |
| O9-5: "a refreshed one lasts 10 minutes" (heading, HANDOFF) where the source and docs say at least 10 minutes | minor | wrong wording | "at least 10 minutes"; the heading no longer states it | proposals (scratch, v3) |
| O9-6: "every token is refused" after TTL plus 60 s is wrong for a refreshed token | minor | wrong claim | The sentence is gone; the Reason names each gap a rule closes | proposals (scratch, v3) |
| O9-7: the spec's breakdown of the 20 lines rested on the uncommitted re-run log inside the Measured section, "5 s apart" was ambiguous, and R6's 6 lines unexplained | minor | unsupported figure | The spec says the output does not break them down and points here; O-C5's row holds the breakdown, clarified | b1ff9ed |

## The third reader (D-213; 13 Dec 2026, on 06e50e7, D-228 version 3 and the texts, v2 against v3): no blocker, 2 majors (both deliberate-only), 8 minors

The reader worked out, from v1.14.0's source, whether a removed viewer can still join if P041 and P043 follow D-228's rules: on a
server we run, only through two races and a restart; on LiveKit Cloud it is unknown, since nothing was measured there. Every source
line D-228 cited checked out. The head's ruling is final (D-213): D-228 keeps the direction and names every gap, and P041 and P043
specify the exact protocol as crucial code and plant each gap as a defect.

| Finding | Severity | Type | Answer | Commit |
|---|---|---|---|---|
| O3-1: a join already past the token check when the revocation is stored stays, since revocation is checked only at authorisation (`auth.go:114`); removing a participant not yet registered still stores the revocation and, with `revoke_token_ts`, reports success (`roomservice.go:273-281`, :288-294) | major, deliberate-only (or a reconnect by chance) | race | Rule 2: 15 s after the removal, check the viewer is absent and remove again until it is; rule 4 plants a join in flight at the removal | proposals (scratch, v4) |
| O3-2: `revoke_token_ts` one second after the removal's second leaves open a token minted after it (our endpoint before its refusal, a refresh mid-removal, a LiveKit clock ahead of ours), since the comparison is strict | major, deliberate-only | race | Rule 2's order: the endpoint refuses first; `revoke_token_ts` is our clock plus 30 s, inside the server's 60 s window; rule 4 plants a token minted after the revocation time | proposals (scratch, v4) |
| O3-3: a single server keeps revocations in memory; a restart within 11m10s drops them | minor | design gap | Rule 3: Redis, or no restart within 11m10s of a removal; rule 4 plants the restart | proposals (scratch, v4) |
| O3-4: no doc read names `revoke_token_ts`, yet rule 2 required it on Cloud | minor | unsupported rule | Evidence says no doc names it; on Cloud, rules 2 and 4 count only after the sandbox test shows Cloud honours it | proposals (scratch, v4) |
| O3-5: "within 60 s of a refresh" met by the refresh at the join, leaving the 5-minute refresh untested | minor | test gap | Rule 4: a rejoin with the 5-minute refresh, 5 to 6 minutes after the join | proposals (scratch, v4) |
| O3-6: the citations stopped before `roomservice.go:269` and left out the stores' expiry code | minor | incomplete citation | `roomservice.go:262-270`, `localstore.go:324-353`, `redisstore.go:964-983` cited | proposals (scratch, v4) |
| O3-7: "stayed past `exp` plus 90 s" cited the tool's comment line :233, not the outcome | minor | wrong citation | Cited :233 to :240 | proposals (scratch, v4) |
| O3-8: the section's trailing [measured] covered the source's `tokenLeeway`, which is documented | minor | wrong label | The source has its own [documented] clause | proposals (scratch, v4) |
| O3-9: the HANDOFF line read as if Cloud had been tested, and the report line kept v2's wording | minor | wrong wording | HANDOFF: "will be tested by the first live-rooms pocket"; report line: "D-228: revocation time, 10-min tokens" (155 characters with a 7-character commit) | proposals (scratch, v4) |
| O3-10: Reason (a) dropped the longer token's window | minor | understated risk | "or, with a longer token, until its `exp` plus 60 s" restored | proposals (scratch, v4) |
