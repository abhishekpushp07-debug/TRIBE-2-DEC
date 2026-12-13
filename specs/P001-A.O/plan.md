# P001-A.O · Plan

A doc pocket (D-167) and a throwaway prototype (D-195, register :722): one tool, one output, one transcript of reads, one review
file, and texts the head folds. No production code, no tests, no red log, no defect list.

| file | change |
|---|---|
| `specs/P001-A.O/spec.md`, `plan.md`, `tasks.md` | new (T001); the spec's Measured section added by T005 |
| `evidence/P001-A.O/sources.txt` | new: the documented reads, N's transcript format, its first line naming the commit it was made at (T002) |
| `evidence/P001-A.O/probe.mjs` | new in the tool commit (T003); deleted in the closing commit (T010); back with `git show` |
| `evidence/P001-A.O/probe.txt` | new: R1 to R8 and R10's end check, the tool's output unchanged, its first line naming the tool's commit and path (T004) |
| `evidence/P001-A.O/review.md` | new: the review's typed findings and their answers (T007 to T009) |
| `<scratch>/proposals.md` (not committed) | an entry only if R11's condition holds; O's section, report line and row O for `reports/P001-A.md`; the `HANDOFF.md` line; the visit item and OA text only if R1 fails (T006) |

No suite run: before the fold the pocket changes only `specs/P001-A.O/` and `evidence/P001-A.O/`. Nothing imports the tool, and no
test, lint rule or gate check reads `evidence/` except `node scripts/gate.mjs check`'s own scans; the reviewer checks the claim
with `git diff --name-only`. Skills (rule 17, D-198): spec-kit (spec, plan and tasks first), lean-context (one tool, its output in
one file).

## The reads (T002; `[head-band]`, D-224)

`evidence/P001-A.O/sources.txt` in N's format (`evidence/P001-A.N/sources.txt`): line 1 "made at <commit>"; one bash shell runs
every `$ ` line in order; `page` puts a page in P as text, `q` prints one fact of P or "not found: <fact>"; one grep per fact, each
with its own not-found line; the run is made twice and the two outputs are byte-identical before the commit. Pages, each with its
read date:

1. https://docs.livekit.io/frontends/reference/tokens-grants.md: every grant field and its default; the subscribe-only block;
   expiry; token refresh; revocation; any leeway or clock-skew sentence (or its not-found line).
2. https://docs.livekit.io/transport/self-hosting/local.md and `ports-firewall.md`: install routes, `--dev`, the bind address,
   every port with its protocol, the UDP range and the TCP fallback. The dev key and secret are matched but printed masked.
3. `@livekit/rtc-node` 1.2.4's README from the npm registry (`npm view <package>@<version> readme`; the docs' Markdown copy of
   the reference answers 404): `Room.connect`, `publishTrack`, `AudioSource`, the cleanup calls.
4. `livekit-server-sdk` 2.20.2's README, the same way: `AccessToken`'s TTL unit and default, `addGrant`, `toJwt`, the room
   service.
5. https://docs.livekit.io/reference/developer-tools/livekit-cli/rooms.md: `lk room join`'s options (no token option), as the
   reason for the client choice.
6. The Go module proxy: `v1.14.0.info` and `.mod` of `github.com/livekit/livekit-server` (the `go` line, the `replace` lines,
   the required `github.com/livekit/protocol` and JWT library versions); then, from the protocol module's zip (read in memory),
   the token verifier's leeway and the validate options, each one grep with its file and line. Go's module reference
   (https://go.dev/ref/mod: the checksum database, `go install` and `replace` lines) and its toolchain page
   (https://go.dev/doc/toolchain: the `golang.org/toolchain` module, checked by the checksum database).
7. The npm registry: `npm view` of `livekit-server-sdk@2.20.2`, `@livekit/rtc-node@1.2.4` and
   `@livekit/rtc-ffi-bindings-linux-x64-gnu@0.18.0` (version, license, `dist.integrity`, publish date).

github.com is not read (spec, read 1: a policy denial is not retried). A page that does not answer prints "unreachable" and its
HTTP code only.

## The tool (T003 writes it; R1 to R8, R10)

`evidence/P001-A.O/probe.mjs`, Node 24, one file, no dependencies of its own (it installs the two pinned packages into its work
folder and imports them from there). It takes one argument, a work folder that must not exist yet (`<scratch>/o-work`), refuses
to run with an uncommitted tool or when its own file differs from `git show HEAD:evidence/P001-A.O/probe.mjs`, and writes
everything to stdout through one masking function (R10's masks and JWT check). `--dry` makes only what ruling O3 allows now: the
header, the three reachability checks, the SDK's install and R3; no Go, no server, no `@livekit/rtc-node`. It allows an
uncommitted tool, and its output is never committed. Without `--dry` the tool makes the full run, only on the head's word (O3). Steps, in order, each printing `$ `
and the command before the output:

1. Header: the commit (`git rev-parse --short HEAD`) and `git show <commit>:evidence/P001-A.O/probe.mjs`, UTC time, `nproc`,
   `/proc/loadavg`, `node --version`, `/usr/local/go/bin/go version`; whether `/usr/local`, `/root/go` and
   `/root/.cache/go-build` exist and their modification times (R1). The reachability checks (O3), each printing only the HTTP
   code or "unreachable" with curl's exit code: v1.14.0's `.info` and `golang.org/toolchain@v0.0.1-go1.26.9.linux-amd64`'s
   `.info` on proxy.golang.org, and sum.golang.org's lookup of v1.14.0.
2. R1: the Go child's environment as R1 says (names removed printed, values never; `GOTOOLCHAIN=go1.26.9`); `go version` and the
   masked `go env GOROOT` with that toolchain; `go mod download -json` of the pinned
   module (fields `Path`, `Version`, `Sum`, `GoModSum`, `Dir` masked); the sum.golang.org lookup's two `h1:` lines; the
   comparison; a writable copy of `Dir`; `go build -trimpath -o <work>/bin/livekit-server ./cmd/server`; `go mod verify`;
   `sha256sum`; `--version`; the `--help` lines for `--dev`, `--bind`, `--node-ip`. Any failure: stop (R1).
3. R3's install: `npm install --save-exact --no-audit --no-fund --loglevel=error livekit-server-sdk@2.20.2
   @livekit/rtc-node@1.2.4` in `<work>/node` (the dry run installs the SDK alone; exit code and seconds); `npm ls --all` cut to
   name and version; the `integrity` values from its lockfile.
4. R2: the port guards; the binary's hash again; spawn with the flags R2 names, stdout and stderr to `<work>/server.log`; the
   PID; poll `GET /` every 50 ms for up to 10 s; `ss -Htulnp` filtered to the PID, masked.
5. R3: mint and decode the four tokens; the field-by-field comparison.
6. R4, R5, R6: as the spec says, with the room service on the dev key. R2's transport line is taken here, while media flows.
7. R7: the 10 runs, one tab-separated row each, then median, minimum and maximum.
8. R8: the long session.
9. End (R10): disconnect and dispose every room; SIGTERM to the server PID, SIGKILL after 5 s; `ps -p`, `ps --ppid`, the port
   checks again; the server log's lines that name a permission or a refusal, counted and cut to their message field; the R1
   folders' existence and times again; `du -sh` of the work folder; load average.

On any failure it disconnects every room and stops the server by its PID before exiting non-zero.

## The run (T004, once, at the tool commit)

From the main checkout: make a new detached worktree of the tool commit in the scratch folder, then `PATH=/opt/node24/bin:$PATH
node <scratch>/o-run/evidence/P001-A.O/probe.mjs <scratch>/o-work > <scratch>/probe.txt`, copy the file unchanged to
`evidence/P001-A.O/probe.txt`, remove the worktree with `git worktree remove --force` and the work folder with `rm -rf`. It runs
only on the head's word, after the CRUCIAL final runs, when no other heavy job runs here and no other session uses ports 7880 to
7882 (ruling O3); the toolchain download and the build happen only in this run. A run that fails a guard
is fixed in the tool (a new tool commit) and run again in full; the output is never edited (R9).

## Hygiene block (R10; before each evidence commit, on the staged files)

```bash
O='specs/P001-A.O evidence/P001-A.O/probe.txt evidence/P001-A.O/sources.txt evidence/P001-A.O/review.md'
git diff --cached --name-only -- $O | xargs node scripts/scan-logs.mjs
git diff --cached -U0 -- $O | grep -nE '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}|/[t]mp/|/[h]ome/|[Pp][Rr][Oo][Xx][Yy]=|eyJ[A-Za-z0-9_-]{10}|[d]evkey|API[_ ]?[Ss]ecret: [a-z]|([0-9]{1,3}\.){3}[0-9]{1,3}' || echo clean
bash scripts/secret-scan.sh specs/P001-A.O evidence/P001-A.O
```

The tool's source holds the dev pair only as the strings it masks and its folders only as code; the closing commit deletes it, so
the grep reads the outputs and the spec, not the tool.

## Review (Rule 70 as D-213 amends it; F's precedent)

One Opus reviewer with both pairs of lenses, since there is no production diff: correctness, with a spec and fact check (every
figure against `probe.txt`, every quote against `sources.txt`, every label and cited line); and evasion in normal work, with break
it and reproduce (bring the tool back, re-run it in a new worktree, hold port 7880 first and see the run stop, change one byte of
the built binary and see the hash check stop it, plant a token string in a line and see the JWT check stop it, look for a leak the
masks or the hygiene block miss, and check that no process is left after a failed run). Findings typed and graded (Rule 72) in
`evidence/P001-A.O/review.md`; the head rules. One fix pass answers each blocker and major (a tool change is a new tool commit and
a full re-run). Then one new reviewer reads the fix diff (the fix check), only if the fix pass ran; a third only for a new blocker
or major. Minors go to a follow-up pocket.

## The fold (T011, T012)

- Register: D-226 (or the next free id then) only if R11's condition holds; otherwise none.
- `reports/P001-A.md`: O's section of at most 5 lines with the Hinglish restatement, and row O's report line of at most 160
  characters (D-177), labelled as D-195 says; `HANDOFF.md`: one line; the visit item and OA text only if R1 failed. The head
  checks T011's paste against T006's exact text.
- The closing commit (T010) comes before the fold, so the merge brings no tool to tribe's tree. Then the gate and both checks of
  `scripts/summaries.mjs`; merge with `--no-ff`; check again. After the merge, `python3 scripts/progress.py mark P001-A.O done`;
  no `record` run (R9).

## Cost estimate per task group (D-213; list prices; all Opus, since no kind used here has passed a Sonnet trial)

| Group | Tasks | Estimate |
|---|---|---|
| Aim | T001 (this version) | about $8 (the head's estimate) |
| Reads | T002 sources, two identical runs | $4 |
| Build | T003 tool and dry run $8; T004 run, hygiene, commit $2; T005 Measured section and simplify pass $2 | $12 |
| Records | T006 proposals | $2 |
| Review | T007 review with re-run $6; T008 fix pass $3 ($0 if no blocker or major); T009 fix check $2.50 ($0 if no fix pass) | $11.50 |
| Close | T010 closing commit $0.50; T011 paste $0.50; T012 fold and merge $2; T013 mark $0.50 | $3.50 |
| | **Remaining (T002 to T013)** | **about $33** |

The stop is twice the estimate (D-213): a group that reaches twice its line, or the pocket at $66 for T002 to T013, stops; the
head finds out why and re-plans before spending more. With no blocker or major, T008 and T009 cost nothing and the rest is about
$27.50.

## Risks

- The Go build needs the module proxy, sum.golang.org and the toolchain download; if one is refused, R1 fails honestly, R2 to R8
  move to a LiveKit Cloud sandbox with the visit item and OA text, and O closes (O1). The build makes CPU load and takes minutes; it runs on the head's word only.
- `@livekit/rtc-node`'s native binding may not load here (glibc, missing libraries); the tool prints the error, and the review
  decides between a fix and the sandbox.
- One process may not hold several rooms; if so, each participant runs as a child of the tool, recorded and stopped by PID.
- The leeway may be near 60 s [inferred], so R7 takes minutes; overlapping runs keep it near 3 minutes.
- Ports 7880 to 7882 may be taken; the guard stops the run instead of testing someone else's server.
