# P001-A.O · LiveKit: local server and room tokens

Phase P001-A (Build), pocket O: a doc pocket (D-167) and a throwaway prototype (D-195, register :722). Its one tool is committed
under `evidence/P001-A.O/`, then its output; the closing commit deletes the tool (D-170, register :250). No production code, no
tests. Guide source: `memory/product/TRIBE-BUILD-GUIDE/phases/P001.md:64`. Changes a screen: no. Version 1, 12 Dec 2026, amended
the same day by the head's rulings O1 to O3; the Measured section added 13 Dec 2026 (T005).

## Restatement

The guide asks: can `livekit-server` run in dev mode in the pod, and can the Node SDK mint a room-scoped, subscribe-only token?
If not, record that a LiveKit Cloud sandbox is needed, as a visit item (P001.md:64). D-195 keeps O and states its proof as "dev
server runs here; subscribe-only token; publish refused; expiry leeway" (`reports/P001-A.md:24`). The restatement for the owner
goes into the report, and work does not wait (CLAUDE-DETAIL.md:287, Rule 51). There is no pod (D-157): "here" is this Claude
Code cloud container (register :39). Live rooms use LiveKit, starting on LiveKit Cloud in the India region; the same code can
later run on our own server (CLAUDE-DETAIL.md:271-274). LiveKit Cloud needs the owner's account (CLAUDE.md section 8); O creates
none.

So O runs the open-source server on loopback with its documented dev key and mints tokens with the Node server SDK. A real
client then checks that the server enforces them: a subscribe-only token subscribes but cannot publish, a token for another room
cannot reach this one, and an expired token is refused at join. It also measures the leeway: how late after its expiry a token is
still accepted.

**A person can:** mint a viewer's token for one live room knowing exactly which grants make it subscribe-only and how long after
its expiry the server still accepts it (the owner of the live-rooms unit); know whether LiveKit tests can run here without the
owner's account (the head); re-run every check from the tool's commit (a reviewer).

## What the aim read (12 Dec 2026, 03:33 to 03:36 UTC; six reads, the build's full reads are T002's)

Four docs index pages (`llms.txt` and three section indexes) were opened only to find the pages' addresses.

1. **The release page and its checksum file: refused here [measured].** `https://github.com/livekit/livekit/releases/latest`
   answered HTTP 403 from the session's egress proxy, and the GitHub API answered that access to the repository is not enabled
   for this session. The proxy's rule is not to retry a policy denial, so O does not fetch from github.com again. The docs name
   three install routes: Homebrew, the `get.livekit.io` script and the GitHub release (local.md:14, :23, :31). The script and the
   release both download from github.com [inferred], and `lk`, the CLI, ships from the same host [inferred].
2. **The npm registry [measured, `npm view`].** `livekit-server-sdk` 2.20.2 (published 9 Dec 2026, Apache-2.0; depends on
   `jose` ^5.1.2 and `@livekit/protocol` 1.56.0; engines node >=19). `@livekit/rtc-node` 1.2.4 (9 Dec 2026, Apache-2.0): its
   native part is `@livekit/rtc-ffi-bindings` 0.18.0, whose optional dependencies include
   `@livekit/rtc-ffi-bindings-linux-x64-gnu` 0.18.0, so it installs from npm, not from github.com. `livekit-client` 2.26.3 is
   the browser SDK.
3. **Tokens and grants [documented]** (https://docs.livekit.io/frontends/reference/tokens-grants.md): `roomJoin` defaults to
   false, `canPublish` to true, `canSubscribe` to true, `canPublishData` to the value of `canPublish` (:84-92). "A subscribe-only
   token must set both `canPublish` and `canPublishData` to `false`. Setting `canSubscribe: true` alone doesn't deny publishing."
   (:104). Expiry: "the server rejects connections with that token. Expiration time only impacts the initial connection, and not
   subsequent reconnects." (:17). Token refresh: the server "proactively issues refreshed tokens to connected clients"; they
   "expire after 10 minutes or the remaining lifetime of the original token, whichever is longer" (:687). The page names no
   leeway and no clock skew.
4. **The CLI's join and publish flags [documented]** (https://docs.livekit.io/reference/developer-tools/livekit-cli/rooms.md):
   `lk room join [options] ROOM_NAME` with `--identity`, `--auto-subscribe`, `--publish FILES` (`.h264`, `.ivf` or `.ogg`),
   `--publish-demo`, `--publish-data` (:192-212). No option takes a ready token: the CLI mints its own from the API key and
   secret (:31), so it cannot test a token O minted.
5. **Running locally [documented]** (https://docs.livekit.io/transport/self-hosting/local.md): `livekit-server --dev` starts with
   a documented key and secret pair (:38-46; printed masked everywhere in O); by default the signal server binds to the IPv4
   loopback address on port 7880 (:54). The WebRTC ports are not on this page: 7881 for ICE over TCP and 7882 for UDP in dev
   mode [inferred, T002 reads the ports page].
6. **The Go module proxy [measured]** (`https://proxy.golang.org/github.com/livekit/livekit-server/@latest`): `v1.14.0`, time
   2026-12-10T08:39:45Z, origin `refs/tags/v1.14.0` at d9e5f94. Its `go.mod` needs `go 1.26.9` and has two `replace` lines
   (pion's webrtc and ice to LiveKit's forks), so `go install <path>@<version>` refuses it and a build runs inside the module's
   own folder [inferred from Go's rules, T002 reads them]. Here: `go1.24.7` in `/usr/local/go` (read only); Docker is installed
   but its daemon is not running (`docker info` exit 1).

**What follows.** The official release binary cannot be fetched here. The same tagged source can: from the Go module proxy, its
hash checked against Go's public checksum database (sum.golang.org) before anything is built, then built here into the scratch
area. That is route B, which ruling O1 accepts: the server O runs is **built from the tagged source, not the release binary**.
No environment change is proposed; github.com stays as it is. The client is LiveKit's Node client, `@livekit/rtc-node` 1.2.4:
`lk` takes no token (read 4) and ships from github.com (read 1), and the browser SDK needs a browser. The docs name no leeway
(read 3); the server's token verifier sets it in LiveKit's protocol module, which T002 reads through the module proxy.

## Requirements

Every section below is a section of `evidence/P001-A.O/probe.txt`, the tool's output. A run that fails a guard stops the tool
non-zero; it is re-run in full from a new tool commit, never edited.

- **R1. The server from a verified source, under the scratch area** (route B, ruling O1): `go mod download -json
  github.com/livekit/livekit-server@v1.14.0`, with the Go module proxy (https://proxy.golang.org) as the only source and Go's
  default checksum database. The toolchain the module needs, go1.26.9, comes through the same proxy as the module
  `golang.org/toolchain@v0.0.1-go1.26.9.linux-amd64`, checked by sum.golang.org (`GOTOOLCHAIN=go1.26.9`; its `go version` and
  its masked `GOROOT` printed). `GOPATH`, `GOMODCACHE`, `GOCACHE` and that toolchain all live under `<scratch>/o-work`, with
  `GOENV=off`. `GOFLAGS`, `GONOSUMDB`, `GONOPROXY`, `GOPRIVATE`, `GOINSECURE` and `GOSUMDB` are removed from the child's
  environment (only their names are printed). Success: the download's `Sum` and `GoModSum` are printed and equal the two `h1:`
  lines the tool reads from `https://sum.golang.org/lookup/github.com/livekit/livekit-server@v1.14.0`, compared before the
  build; `go mod verify` in the build folder prints "all modules verified"; `go build -trimpath` writes
  `<scratch>/o-work/bin/livekit-server`, whose `sha256sum` is printed and checked again just before it starts; `livekit-server
  --version` names 1.14.0. Nothing is written to `/usr/local`, `/root/go` or `/root/.cache/go-build`: the tool prints whether
  each exists, with its modification time, before and after, and any change stops it. A step that fails prints "unreachable" or
  "failed" and its exit code only, and the run stops. Then R1 fails honestly, the visit item and the OA text below go in, R2 to
  R8 read "moved to a LiveKit Cloud sandbox", and O closes (O1).
- **R2. The dev server on loopback** (section R2): before the start, TCP 7880 and 7881 refuse a connection and UDP 7882 can be
  bound and released (else stop: someone else's server). Start `livekit-server --dev` with `--bind` set to the IPv4 loopback
  address, and `--node-ip` too if the binary's `--help` lists it (the `--help` lines for `--dev`, `--bind` and `--node-ip` are
  printed). Its PID is printed. Success: `GET /` on port 7880 of the loopback address answers 200 within 10 s; `ss -Htulnp`
  shows the 7880 listener owned by that PID; every socket of the PID is listed with masked addresses, so whether the ICE ports
  listen on loopback or on every address is stated as measured. The transport R4's media used is named `udp` or `tcp`: from the
  server's own log line if it prints the selected candidate pair, else from the PID's sockets (`ss -Htunpi`: an established TCP
  connection on 7881 with its bytes, or none), and the label says which. UDP on loopback working, or only the TCP fallback, is
  said as found.
- **R3. Tokens** (section R3; `livekit-server-sdk` 2.20.2, installed with `npm install --save-exact` into `<scratch>/o-work/node`,
  its `npm ls` tree and the `integrity` of the SDK, `@livekit/rtc-node` and the linux-x64 binding printed): four tokens, each TTL
  60 s unless a section says otherwise. `sub-A`: `roomJoin`, room `o-room-a`, `canSubscribe: true`, `canPublish: false`,
  `canPublishData: false`. `sub-A-min`: the same with `canPublishData` left out (the brief's two grants; the docs say data is then
  denied too, read 3). `pub-A`: room `o-room-a`, `canPublish: true`. `sub-B`: as `sub-A` for room `o-room-b`. Success: each is
  printed decoded, its header (`alg`, `typ`) and its whole payload (the `video` grant, `sub`, `nbf`, `exp`, and `iat` if present),
  `iss` masked. The grants equal the ones asked for, field by field (any extra or missing field printed); `exp` minus the mint
  second (`iat` if the token carries one, else the tool's clock) equals the TTL within 1 s. The signed string is never printed.
- **R4. Subscribe works** (section R4): `pub-A` joins with `@livekit/rtc-node` 1.2.4 and publishes a synthetic audio track
  (48 kHz mono, 10 ms frames of a tone; no media file); `sub-A` joins the same room. Success: the subscriber's track-subscribed
  event names the publisher's track, and it receives at least 100 audio frames within 10 s (the count printed).
- **R5. Publish refused** (section R5): with both still joined, the `sub-A` participant publishes its own synthetic audio track.
  Success: the call rejects, or has not completed after 10 s (the error text printed, masked, and which of the two). The server's
  room service (`RoomServiceClient.listParticipants`, the dev key) lists the subscriber with 0 published tracks and the publisher
  with 1; the publisher's room shows no track from the subscriber; the subscriber is still connected and its frame count still
  rises after the refusal, so the refusal is the grant, not a broken connection. Data: `sub-A` and `sub-A-min` each send 5 data
  packets and the publisher receives 0 from each; as the control, 5 packets from the publisher reach `sub-A`.
- **R6. Another room's token** (section R6): `sub-B` joins. LiveKit takes the room from the token; the Node client's connect call
  takes only a URL and a token [inferred from the SDK's signature; T002 reads it], so a token cannot be pointed at another room.
  Success: `listParticipants` of `o-room-a`, read 2 s after the join and again at the end, never shows `sub-B`'s identity, and
  that of `o-room-b` does. Two refusals at join, each with its error text: a token with `roomJoin: true` and no room (if the
  server accepts it instead, where it landed is printed and the report says so), and a token signed with another secret. The
  report words it as measured: "another room's token cannot reach room A", with the outcome.
- **R7. Expiry and leeway** (section R7; at least 10 runs, CLAUDE.md:160): each run mints a `sub-A`-shaped token with TTL 2 s
  and its own identity, then tries to join every 1 s from `exp` minus 1 s until the first refusal or `exp` plus 180 s; an
  accepted join disconnects at once. Right after the first refusal, a control join with a fresh token must succeed, or the run
  is void and the tool stops (a refusal must be the expiry, not a stopped server). Runs start 5 s apart and may overlap.
  Success: per run, the last accepted and the first refused join in seconds after `exp`, with the join's own duration; the
  leeway per run, its median, minimum and maximum; the resolution stated (1 s plus a join's duration); the first refusal's error
  text once; the leeway T002 reads in the source beside the measured one, and any mismatch named. "No refusal within 180 s"
  fails the run.
- **R8. Expiry during a session** (section R8; one run, a yes or no, cheap): `sub-A` with TTL 10 s stays joined until `exp` plus
  the largest R7 leeway plus 30 s. Success: at the end it is still listed by `listParticipants` and its frame count rose in the
  last 5 s; any token-refresh event `@livekit/rtc-node` exposes is printed with the new token's decoded `exp` (never the token),
  or "not exposed by rtc-node 1.2.4"; set beside read 3 ("only impacts the initial connection"; refreshed tokens), with any
  difference named.
- **R9. The prototype's life** (D-195 :722, D-170): the tool `evidence/P001-A.O/probe.mjs` lands alone in the tool commit; the
  output's first line names that commit and `git show <commit>:evidence/P001-A.O/probe.mjs`; a fix that changes the tool is a new
  tool commit and a full re-run, never an edit of the output. The closing commit deletes only the tool. Success: after it,
  `git ls-files evidence/P001-A.O` lists only `probe.txt`, `sources.txt` and `review.md`, and the `git show` on the output's first
  line prints the tool. No `record` step: a doc pocket has no test run to record (as P001-A.F).
- **R10. Labels, hygiene and nothing left running:** every claim labelled measured, documented or inferred (D-195); every
  command a `$ ` line followed by its output. The tool masks scratch paths as `<scratch>`, the IPv4 loopback address as
  `<loopback>`, the any-address as `<any>`, any other IPv4 address as `<ipv4>`, UUIDs as `<uuid>`, room, participant and track
  ids as `<sid>`, and the dev key and secret as `<dev-key>` and `<dev-secret>`. It never prints its environment, and npm's and
  Go's output is cut to exit codes and the named JSON fields. Before it writes a line it checks it for a JWT shape (`eyJ` and 10
  more base64url characters) and stops if one appears. Every process it starts it records by PID and stops by that PID
  (SIGTERM, then SIGKILL after 5 s), never by pattern; on any failure it stops them before exiting non-zero. Success: the last
  section prints the server PID gone (`ps -p`), no child of the tool alive (`ps --ppid`), and 7880, 7881 and 7882 free again;
  the plan's hygiene block prints clean on the staged files.
- **R11. Records at the fold:** O's section in `reports/P001-A.md` of at most 5 lines, naming its evidence files and the
  simplify pass's numbers, with the Hinglish restatement below and ending "Next: P."; its report line of at most 160 characters
  (D-177); one line for `HANDOFF.md`. D-226 (or the next free id at the fold) only if a fact forces a decision: the server
  cannot run here (then where LiveKit checks run until the owner's sandbox), or the measured leeway or mid-session behaviour
  contradicts read 3 in a way that changes how the live-rooms unit mints tokens. Otherwise no entry; the report line carries the
  facts. The visit item and the OA text below go in only if a part cannot run here.

## Out of scope (what O must not do)

- No account and no key of a real supplier: only the server's documented dev pair, masked. No LiveKit Cloud.
- No production code: nothing in `scripts/`, no change to `apps/api`, `.do/` or CI; no `package.json` or lockfile change.
- No system-wide install: nothing under `/usr/local`, `/root/go`, `/root/.cache/go-build` or other system folders; no Docker
  daemon start (a system service); no firewall change. Never `/root/android-sdk`, `/root/.android` or `/root/.gradle`.
- No retry of github.com (read 1). Nothing left running after the tool exits; no kill by pattern.
- Not here: the Android SDK client (no emulator, D-157), network paths beyond loopback (TURN, real UDP across the internet), load.

## What cannot run here (said honestly)

- The official release binary and `lk`'s release (github.com refused, read 1). Route B builds the same tag's source instead.
- LiveKit Cloud: the owner's account. O shows that tokens from the Node SDK are enforced by the open-source server; that Cloud
  enforces the same grants the same way is [inferred] (one server code base, CLAUDE-DETAIL.md:274).
- The dev server itself, if R1 fails (the module proxy or sum.golang.org refused, the toolchain or the build fails); R1 says what
  follows.

## Tests

None: a doc pocket (CLAUDE.md section 4; D-167). The tool is checked by the review (re-run, guard by guard), not by tests.

## How success is measured

A reviewer brings the tool back with the `git show` on the output's first line, re-runs it in a new worktree of that commit, and
gets the same source hashes, binary hash, grants and pass or fail of every guard, with leeway values inside the stated spread;
`git diff --name-only tribe...` lists only `specs/P001-A.O/` and `evidence/P001-A.O/` before the fold.

## Measured

From `evidence/P001-A.O/probe.txt`, cited by line (:N), and `evidence/P001-A.O/sources.txt` (src:N). One run at the tool commit
3406694 (:1, :3), the tool clean and equal to the commit's (:5, :7), on 13 Dec 2026 at 12:39 UTC (:11). The machine: 4 CPUs by
`nproc` (:13), Node v24.22.3 (:17), the system's Go go1.24.7 (:19); the 1-minute load was 0.92 at the start (:15) and 0.27 at the
end (:279); the output names no CPU model. Every figure is from this container, not the instance live rooms will run on. The
run's verdict: 13 checks, all passed (:282). Two earlier runs were not committed: the one at 4a0f683 stopped in R2 on a missing
`/proc/net/tcp6`, and the one at 7e502b6 printed R8's exp as NaN under a measured label; the head's ruling sent each back to T003
(T004's done line).

- **R1, pass [measured, here, not the instance].** The module proxy (twice) and sum.golang.org answered HTTP 200 (:27 to :31);
  the six Go variables were removed, none set before (:35). The toolchain is go1.26.9 (:37), its `GOROOT` under
  `<scratch>/o-work` (:39). `Sum` and `GoModSum` (:43, :44) equal sum.golang.org's two lines (:47, :48), compared before the
  build (:49). The build took 83.4 s, exit 0 (:53); `go mod verify` printed "all modules verified" (:55); the binary's sha256
  (:57) is unchanged before the start (:134); `--version` names 1.14.0 (:59); `--help` lists `--bind`, `--node-ip` and `--dev`
  (:61 to :63). `/usr/local` kept its modification time and `/root/go` and `/root/.cache/go-build` stayed absent, at the start,
  after the build and at the end (:20 to :23, :64 to :67, :272 to :275, :280). The work folder ends at 1.8G (:277). Not as R1
  orders it: `go mod verify` ran after the build (:52 to :55), so it checked the modules the build had used [inferred]. R1
  passed, so R2 to R8 ran here and the visit item and the OA text do not go in.
- **R2, pass [measured, here, not the instance].** Before the start, 7880/tcp and 7881/tcp refused and 7882/udp bound and
  released (:132). The server, PID 7771, ran with `--dev --bind <loopback> --node-ip <loopback>` (:135, :136); `GET /` answered
  200 after 58 ms (:138), and the 7880 listener is that PID's (:143). Not as R2 says: `ss` is not installed, so the sockets come
  from `/proc`, and with no `/proc/net/tcp6` or `udp6` IPv6 sockets were not measured (:139). Before any join, TCP 7880 listened
  on the loopback address, TCP 7881 on every address and UDP 7882 on another IPv4 address (:140 to :142): `--bind` kept only the
  signal port on loopback [inferred], so the Restatement's "on loopback" holds for that port alone. Read 5's inferred ports are
  documented, 7881 for ICE over TCP and 7882 for the UDP mux, no dev-mode ports named (src:70, :72, :74) [documented]. R4's
  media went over UDP, by the server log's selected candidate pair (:170).
- **R3, pass [measured, here, not the instance].** npm installed the pinned versions, exit 0 in 2.3 s (:72); the tree holds
  `@livekit/protocol` 1.56.0 and `jose` 5.10.0, inside read 2's ^5.1.2 (:122, :124), and the linux-x64 binding 0.18.0 (:82). The
  three integrity values equal the registry's (:126 to :128; src:178, :184, :190), so the native part came from npm. Each of the
  four tokens decodes with the grants asked for, field by field, and `exp` 60.0 s after the mint second (:146 to :162). Not as R3
  says: the header holds `alg` (HS256) and no `typ` (:147), and no payload carries `iat`, so the mint second is the tool's clock
  (:148). No signed string is printed.
- **R4, pass [measured, here, not the instance].** One track-subscribed event, naming the publisher's track; 999 frames in 10 s
  against a floor of 100 (:167, :168), about the 1,000 that 10 ms frames make [inferred]. rtc-node logged at info (:165).
- **R5, pass [measured, here, not the instance].** `sub-A`'s publish was rejected, "NOT_ALLOWED" (:174, :179). The room service
  lists `pub-A` with 1 published track and `sub-A` with 0 (:176, :177); the publisher's room shows no track from `sub-A`, which
  stays connected, its frames rising from 1002 to 1203 in 2 s after the refusal (:178). The server logged "no permission to
  publish track" once (:270). Data: `sub-A-min` joined (:180); each subscriber's 5 sends completed without error, yet the
  publisher received 0 from each, while `pub-A`'s 5 reached `sub-A` (:181 to :188). So the sender of a denied data packet gets no
  error [inferred], and `canPublish: false` alone denies data, as read 3 says (src:39).
- **R6, pass [measured, here, not the instance].** `sub-B` joined in 151 ms (:191). `o-room-a`'s list, 2 s later and at the end,
  never shows it; `o-room-b`'s does (:192 to :198, :247 to :252): another room's token cannot reach room A. Refused at join: a
  token with no room, "400 Bad Request - no room name" (:200), and one signed with another key, "401 Unauthorized - invalid
  authorization token: token signature is invalid" (:202). The client's connect call is documented as `room.connect(url, token,
  { autoSubscribe: true, dynacast: true })` (src:78) [documented]: options as well as the URL and token R6 inferred, and no room.
- **R7, pass [measured, here, not the instance].** 10 runs, TTL 2 s, 5 s apart (:205). In each, the last accepted join came 59 s
  after `exp` and the first refused one 60 s after (:207 to :216). Leeway: median 60.0 s, minimum 60.0 s, maximum 60.0 s (:217).
  Resolution: 1 s plus a join; the longest refused join took 212 ms (:217), the last accepted ones 105 to 653 ms (:207 to :216).
  The refusal: "401 Unauthorized - invalid authorization token: token has invalid claims: token is expired" (:218). Each run's
  control join succeeded, since the tool stops on a failed one (line 377 of the tool at 3406694) and did not stop [inferred; the
  output prints no control line]. The documented leeway: `const tokenLeeway = time.Minute`, applied by `jwt.WithLeeway` in the
  protocol module's `auth/verifier.go` (src:147, :149) [documented], 60 s, so no mismatch within the resolution (:228). The stated
  spread a re-run must fall inside is therefore 60.0 to 60.0 s [inferred]. Read 3 says the server rejects an expired token and
  names no leeway (src:15, :47); here the server still accepts one 59 s after its `exp`. Whether that changes how the live-rooms
  unit mints tokens is R11's question, for T006.
- **R8, pass [measured, here, not the instance].** rtc-node 1.2.4 exposes a `tokenRefreshed` event (:232), which its README does
  not name (src:94). `sub-A-r8`, TTL 10 s, stayed joined until `exp` plus 60 s plus 30 s (:233); at the end it is listed and its
  frames rose from 9475 to 9976 in the last 5 s (:236 to :240), as read 3 says ("only impacts the initial connection", src:17).
  The refreshed token's `exp` is 590 s after the first `exp` (:234), read from `Room.token`, an internal getter, because the event
  carries no token (line 404 of the tool). The documented rule: 10 minutes or the original token's remaining lifetime, whichever
  is longer (src:43) [documented]. They agree if the refresh was issued at the join, about 10 s before the first `exp`: the longer
  of 600 s and at most 10 s is 600 s, which ends 590 s after the first `exp` [inferred; the output does not print when the
  refresh arrived].
- **R9, in part [measured, here, not the instance].** The output's first line names 3406694 and its `git show` (:1). By `git show
  --stat` (not in the output), the tool commit 3406694 changes only `probe.mjs` and the output commit 418e15b only `probe.txt`.
  The closing commit is T010's, so R9's `git ls-files` check is not measured yet.
- **R10, pass [measured, here, not the instance].** At the end the server PID is gone after SIGTERM, exit code 0 (:254 to :257),
  no child of the tool is alive (:259), and 7880 to 7882 are free again (:261). The masks seen are `<scratch>`, `<loopback>`,
  `<any>`, `<ipv4>` and `<dev-key>`; `<dev-secret>` appears only in the tool's own command lines (:146, :150, :154, :158), not
  as a masked value. No UUID or id appears. The JWT check never fired, so this run does not exercise it; the review planted a
  token and the run stopped (`evidence/P001-A.O/review.md`). The server log's matching lines, cut to their message (:262 to
  :271), include 20 "error handling request" lines: R7's 10 expiry refusals, each logged for `GET /rtc/v1` and then
  `/rtc/v1/validate`, 5 s apart [read in the review's re-run log, not in this output]. The pattern counts mostly routine debug
  lines and misses R6's 6 refusal lines (a known limit of the deleted tool, review O-C5).
- **R11:** not measured; the records at the fold are T006's.

**Not run or not measured here**, beyond What cannot run here (the release binary, `lk`, LiveKit Cloud) and Out of scope: IPv6
sockets (R2), R7's control joins, when R8's refresh arrived, R9's final check (T010) and the CPU model. The Assumptions held
(R1 to R3).

## Texts for the fold (T006 copies them, filled)

- **Restatement for the owner (Hinglish, Rule 51):** Live class aur members' live ke liye LiveKit ka test server isi cloud machine
  par chalega, sirf test ke liye; koi account ya asli key nahi. Hum check karenge: viewer ka ticket (token) sirf ek room ke liye ho
  aur sirf dekh-sun sake; wo khud video, awaaz ya message bhejne ki koshish kare to server mana kare; doosre room ka ticket is room
  mein na le jaye; expire hua ticket join par reject ho, aur expire ke baad kitni der tak chhoot milti hai, 10 baar naap kar. Live
  ke beech ticket expire ho to viewer nikala nahi jata; LiveKit khud naya ticket deta hai, yeh bhi dekhenge. Server yahan na chale
  to aapko LiveKit Cloud (India) ka sandbox account banana padega.
- **Report line (shape, at most 160 characters):** `P001-A.O <commit> (doc): LiveKit 1.14.0 dev server built here from the Go
  proxy; sub-only token subscribes, publish refused; leeway <median> s (10 runs)`, adjusted to what was measured.
- **HANDOFF line:** O done: LiveKit dev server here (route B), grants enforced, leeway measured; next P.
- **Visit item, only if R1 fails:** "LiveKit Cloud sandbox: owner account, India region, one project for tests; needed for O's
  checks R2 to R8 because the dev server cannot run here (`evidence/P001-A.O/probe.txt`)."
- **OA text, only if R1 fails (next free OA number):** "Create a LiveKit Cloud account, then a project named for tests in the India
  region. Create one API key for it, and give its URL, key and secret the way the owner's other supplier keys are given
  (OWNER-ACTIONS.md), never in chat. Needed by: P001-A.O's checks R2 to R8. Cost: the free tier [to be read at the fold]."

## The head's rulings (12 Dec 2026)

- **O1, accepted.** Route B as R1 and "What follows" state it: v1.14.0's tagged source and the go1.26.9 toolchain through the Go
  module proxy, both checked by sum.golang.org, every Go folder under `<scratch>/o-work`. Any failed step fails R1 honestly.
- **O2, accepted.** `sub-A` sets `canPublishData: false`, as the docs advise (read 3); `sub-A-min` keeps the brief's exact two
  grants, so both are measured.
- **O3, an honest machine (as F4).** The toolchain download, the build and the runs of R2 to R8 wait for a quiet machine; the
  head says when, after the CRUCIAL final runs. Allowed before that: T002 (the reads), T003 (the tool commit), a dry run of R3
  alone (tokens decoded, no server), and one reachability check each for proxy.golang.org (v1.14.0's `.info` and the toolchain
  module's `.info`) and sum.golang.org (one lookup), each printing only the HTTP code.

## Assumptions

Ports 7880 to 7882 are free when the tool runs. The module proxy, sum.golang.org and the npm registry answer from this session
(the first and the last answered at the aim). The run makes CPU load (a Go build), hence ruling O3. Versions as read on 12 Dec
2026; the run pins v1.14.0, 2.20.2 and 1.2.4.
