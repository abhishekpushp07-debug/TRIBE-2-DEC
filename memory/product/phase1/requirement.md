# Tribe 1 — Baseline and inventory

- **Phase version:** phase-1
- **Overall goal:** Get a true, evidence-backed picture of the workspace before anything is built. Change no application behaviour. Details: `plan/tribe/10-roadmap-build-001-070.md#tribe-1`. Method: `plan/04-pocket-method.md`. Product context: `overview.md`.
- **Source:** Playbook Phase A (PB p.7, 9), EP-PROMPTS-01 (PB p.517), verification harness A/C/Z (PB p.21–22).

## Functional requirements
- REQ-1 [always] The system shall leave every application source file under `/app/mobile`, `/app/frontend` and `/app/backend` byte-identical to the baseline commit at the end of this phase.
- REQ-2 [event] When the inventory runs, the system shall write `docs/evidence/tribe/phase-001/baseline.md` containing the exact commit hash, branch and `git status` output.
- REQ-3 [unwanted] If uncommitted user changes exist, then the system shall record them in `baseline.md` under "Preserved local changes" without modifying them.
- REQ-4 [event] When the inventory runs, the system shall record every route of the mobile app, web app and backend in `docs/evidence/tribe/phase-001/route-matrix.md`.
- REQ-5 [event] When the inventory runs, the system shall record the build, start and test commands with their exit codes in `docs/evidence/tribe/phase-001/commands.md`.
- REQ-6 [unwanted] If a baseline command fails, then the system shall keep its output and exit code in `commands.md` marked "baseline failure".
- REQ-7 [always] The system shall label every inventory fact as "observed", "reported" or "inferred".
- REQ-8 [event] When the inventory runs, the system shall record secret and environment variable *names* only in `docs/evidence/tribe/phase-001/environment.md`.
- REQ-9 [unwanted] If a secret value, token or signed URL appears in any evidence file, then the system shall fail the phase check with the message "evidence contains a secret".
- REQ-10 [event] When the inventory finds no prior Tribe feature code, the system shall write "Greenfield: prior app contracts absent" in `baseline.md`.
- REQ-11 [event] When the inventory runs, the system shall map each book concept (five tabs, colleges, 12 Tribes, posts, feed, confessions, connections, dating, files, Drive, media, live, games, AItools link) to "present", "absent" or "partial" in `docs/evidence/tribe/phase-001/concept-map.md`.
- REQ-12 [event] When the inventory runs, the system shall check whether `/api/openapi.json` is reachable and record the HTTP status in `route-matrix.md`.
- REQ-13 [unwanted] If `/api/openapi.json` is not reachable, then the system shall list "expose OpenAPI at /api/openapi.json" as the first safe pocket in `next-pockets.md`. (interpreted)
- REQ-14 [event] When the inventory finishes, the system shall write `docs/evidence/tribe/phase-001/next-pockets.md` naming exactly three non-destructive first pockets with their file boundaries.
- REQ-15 [event] When the inventory finishes, the system shall write `docs/evidence/tribe/phase-001/unknowns.md` listing each unknown with the phase that will resolve it.
- REQ-16 [event] When the inventory finishes, the system shall capture one baseline screenshot of the mobile preview start screen into `docs/evidence/tribe/phase-001/`.

## Quality requirements
```
Q-1  Tag: Safety.NoChange
     Scale: count of application files whose content hash differs from the baseline commit
     Meter: git diff --stat against the baseline commit, 1 run
     Must: 0
     Plan: 0
Q-2  Tag: Privacy.EvidenceHygiene
     Scale: count of secret values, tokens or signed URLs found in docs/evidence/tribe/phase-001/
     Meter: pattern scan of the folder, 1 run
     Must: 0
     Plan: 0
Q-3  Tag: Honesty.Labelling
     Scale: % of inventory facts carrying an observed/reported/inferred label
     Meter: manual review of baseline.md, route-matrix.md, concept-map.md
     Must: 100%
     Plan: 100%
Q-4  Tag: Usability.OwnerReadable
     Scale: minutes for the owner to find the commit, the route list and the three next pockets
     Meter: human
     Must: 5 minutes (estimate)
     Plan: 2 minutes (estimate)
```
