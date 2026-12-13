# Brief: aim P001-A.O "LiveKit: local server and room tokens" (Opus, head work: spec, plan and tasks only; up to 6 documented reads; no download, no run, no code)

## Where O comes from
- The guide, `memory/product/TRIBE-BUILD-GUIDE/phases/P001.md` line 64: "LiveKit feasibility. Can `livekit-server` (dev mode) run in the pod, and can the Node SDK mint a room-scoped, subscribe-only token? Otherwise record that a LiveKit Cloud sandbox is needed (a visit item)."
- D-195 keeps O (`plan/02-decision-register.md`, D-195 at :703). Row O in `reports/P001-A.md`, line 24, reads: "LiveKit: local server and room tokens | dev server runs here; subscribe-only token; publish refused; expiry leeway | restatement | -".
  - There is no pod (D-157); "here" is this Claude Code cloud container (D-157 at :39).
  - D-195's restatement line is read with `docs/CLAUDE-DETAIL.md:287` (Rule 51): the restatement goes into the report, and work does not wait.
- D-195 at :722 makes F, O and S throwaway prototypes:
  - the tool is committed under `evidence/P001-A.O/`;
  - then the outputs, each naming the tool's commit and path;
  - then the tool is deleted in the closing commit (D-170 at :250);
  - `scripts/` keeps only production code.
  - P001-A.F (`specs/P001-A.F/`, branch f-v1, worktree <scratch>/wt-F) is the nearest precedent: tool commit, output with commit on line 1, masked paths, guards that stop a dishonest run. Read its spec and plan; copy its shape, not its content.
- `docs/CLAUDE-DETAIL.md:271-274`:
  - LiveKit for live rooms (Apache 2.0);
  - start on LiveKit Cloud in the India region, and the same code can later run on our own server;
  - the Android SDK with Kotlin.
  LiveKit Cloud needs an account, which is the owner's (CLAUDE.md section 8); O creates none.
- D-224 (register, end): documented reads are Opus work ([head-band]), never Sonnet, until a new trial passes. Use N's `evidence/P001-A.N/sources.txt` transcript format (on tribe): one shell, `page` and `q` helpers, one grep per fact with its own not-found line.

## Your job
1. Decide O's requirements. At least:
   - Dev server: can the official `livekit-server` binary run here in `--dev` mode? Cover:
     - its version, and the source and checksum of the download (a release asset with a published checksum, verified before it runs);
     - where it is put: a folder under the scratch area or `evidence/` tooling, never `/usr/local` or other system folders;
     - the ports it needs, on loopback; whether UDP works here, or the TCP fallback only, said honestly.
   - Token: the Node server SDK (`livekit-server-sdk`, version pinned) mints a token for one room with `canSubscribe: true` and `canPublish: false`, and a token for another room. Decode both, and show the grants.
   - Publish refused: a client joining with the subscribe-only token tries to publish, and the server refuses it. The client is the lightest real one: the official `lk` CLI, or LiveKit's Node client. Say which, and why. A token for another room is refused at join.
   - Expiry and leeway: a token that has expired is refused at join. Measure the leeway, if any, with a short TTL (seconds) over at least 10 runs, if the number varies (CLAUDE.md:160). Also what a joined participant sees when its token expires mid-session: documented, and measured if cheap.
   - If any part cannot run here, the spec says so honestly, and the fold records a visit item and the OA text for a LiveKit Cloud sandbox (owner account, India region), as the guide says.
   - What O must not do:
     - no account and no key of a real supplier;
     - no production code;
     - no change to `apps/api`, `.do/` or CI;
     - no system-wide install;
     - nothing left running after the tool exits (PIDs recorded, killed by PID only).
2. Write `specs/P001-A.O/spec.md`, `plan.md` and `tasks.md`, version 1. Include:
   - the restatement, and R<n> with measurable success lines;
   - the tool path `evidence/P001-A.O/<tool>`, and the output `evidence/P001-A.O/<output>.txt` naming the tool commit on line 1;
   - the documented reads into `evidence/P001-A.O/sources.txt` (N's format);
   - the review per Rule 70 and D-213: one reviewer with both pairs of lenses, then one fix check only after a fix pass;
   - the closing commit that deletes the tool;
   - the fold: an entry only if a fact forces a decision (next free id D-226); O's section with a report line of at most 160 characters; the Hinglish restatement; the HANDOFF line; and OA or visit text only if needed.
   - A doc pocket has no `record` step (F's precedent).
3. Task lines follow D-208:
   - one tag right after the id;
   - every path in backticks, and no word holding a `/` outside backticks;
   - a `[head]` line names only listed paths or paths under `evidence/` and `specs/`; `[hands]`/`[head-band]` name no listed path.

   The list is `git -C <repo> show gp-crucial2:plan/crucial-paths.txt`; the rules are in `plan/crucial-test.md`. Check every path.

   The tool is a tool script, so it is `[head-band]` (D-210); the reads are `[head-band]` (D-224). Mark `[hands]` only for kinds that have passed a trial: today, none.
4. A cost estimate (D-213) per task group, with a stop at 2×.

Work on a new branch from tribe: `git -C <repo> worktree add <scratch>/wt-O -b o-v1 tribe`. Commit there; no merge, no push. Up to 6 documented reads in the aim (release page and checksum file, token grants, the CLI's join and publish flags, the token-expiry docs); the full reads are the build's.

Before committing, with `PATH=/opt/node24/bin:$PATH`, check that:
- `node scripts/gate.mjs check >/dev/null 2>&1; echo $?` prints 0;
- `node scripts/summaries.mjs stale` and `node scripts/summaries.mjs check` print 0;
- `bash scripts/secret-scan.sh specs/P001-A.O evidence/P001-A.O` is clean.

## Rules
- Never read mobile/.env.
- Never print tokens, keys, emails, network addresses or env values. A minted test token is printed only decoded (its header and grants), never the signed string; the dev server's built-in dev key and secret are documented test values, but print them masked anyway.
- Mask scratch paths as `<scratch>` in committed files.
- No agent or model ids and no UUIDs in committed files.
- Never kill processes by pattern.
- Never write /root/android-sdk, /root/.android or /root/.gradle.

Commit trailers exactly:
Co-Authored-By: (the trailer line the session attribution rule gives)
Claude-Session: https://claude.ai/code/session_01FchHRndQt1dic8YQF8tA3L

## Cost and reply
Cost: about $8 of Opus. At 45 tool calls, stop, commit and report.

Do everything in the foreground and finish before you reply. Final reply, at most 16 lines:
- the commit;
- the requirements, one line each;
- the client chosen to try publishing, and why;
- what may not run here;
- the task count per tag;
- the estimate;
- decisions needed.
