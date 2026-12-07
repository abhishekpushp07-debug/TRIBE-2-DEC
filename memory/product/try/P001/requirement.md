# P001 Requirement: Preview proof and a safe freeze (POC)

- **Phase version:** try-P001
- **Overall goal:** without disturbing anything already built, prove with measured evidence that every runtime the TRY books need works in this pod. Then freeze the legacy app so it can always be restored:
  - NestJS API;
  - one worker;
  - PostgreSQL;
  - a fresh Expo Android build;
  - a private resumable media edge outside the API;
  - FFmpeg HLS packaging;
  - token-checked playback.
- **Context:**
  - product: `../../overview.md`;
  - rules: `../README.md`;
  - pocket list: `../phases/P001.md`;
  - architecture: `../ARCHITECTURE-VERDICT.md`.
- **Nature:** a throwaway prototype (the books' only allowed exception to tests-first). The spike code is deleted at the end. Only the findings, decision records and proven bootstrap/config scripts remain.

## Functional requirements
- REQ-1001 [event] When P001 starts, the system shall carry a git tag named `legacy/tribe-21-final` pointing at the pre-P001 HEAD.
- REQ-1002 [always] The system shall keep the legacy preview (FastAPI on :8001, CRA on :3000, Expo on :3001, MongoDB) serving exactly as before throughout P001.
- REQ-1003 [unwanted] If any spike needs a port, then the system shall use a side port other than 3000, 3001 and 8001.
- REQ-1004 [always] The system shall keep the 2 real legacy accounts and the 26 erasure tombstones in MongoDB unchanged (read-only counts recorded before and after).
- REQ-1005 [event] When PostgreSQL is installed, the system shall store its data directory under `/app`.
- REQ-1006 [event] When the PostgreSQL service is restarted, the system shall serve the previously written spike row again.
- REQ-1007 [unwanted] If PostgreSQL does not start automatically after a restart, then the system shall provide an idempotent bootstrap script that starts it (proven twice in a row).
- REQ-1008 [event] When the NestJS spike runs on a side port, the system shall answer `GET /health` with HTTP 200 inside the pod.
- REQ-1009 [event] When two worker spike processes run against one queue of 100 jobs, the system shall complete each job exactly once (count of completions = 100).
- REQ-1010 [event] When a chunked upload of a 60-second clip is interrupted mid-transfer, the system shall resume it from the server-reported offset (the final file digest equals the source digest).
- REQ-1011 [always] The system shall carry upload bytes through a process separate from the NestJS spike (API request body sizes stay under 64 KB, measured).
- REQ-1012 [event] When FFmpeg packages the clip, the system shall produce an HLS manifest with 2 renditions.
- REQ-1013 [event] When a playback request carries a valid short-lived token, the system shall serve the manifest and its segments.
- REQ-1014 [unwanted] If a playback request carries an expired token, then the system shall return zero protected bytes.
- REQ-1015 [unwanted] If a playback request carries another subject's token, then the system shall return zero protected bytes.
- REQ-1016 [event] When `expo export --platform android` runs on the fresh spike app, the system shall produce an Android bundle, with its size recorded.
- REQ-1017 [always] The system shall leave `/app/mobile`, `/app/backend` and `/app/frontend` byte-identical to their pre-P001 state at the end of P001 (git diff empty for those paths).
- REQ-1018 [event] When P001 ends, the system shall contain `memory/product/try/P001/findings.md`, with every claim labelled measured, inferred or guessed.
- REQ-1019 [event] When P001 ends, the system shall contain a switch-over ADR naming the method, the order, the verification and the rollback for moving the preview to the new stack.
- REQ-1020 [event] When P001 ends, the system shall have deleted all spike application code.
- REQ-1021 [unwanted] If a spike needs an outside account (LiveKit Cloud, Supabase, a payment provider, an identity provider), then the system shall record it in `VISIT-LIST.md` with a default and continue.
- REQ-1022 [always] The system shall keep secrets out of the repository, the logs and the findings (secret scan result: 0 hits).

## Quality requirements
```
Q-1001  Tag: Legacy.Availability
        Scale: legacy preview endpoints answering as before (/api/openapi.json 200, Expo bundle 200)
        Meter: curl via preview URL before, during (3 samples), after
        Must: 100%   Plan: 100%
Q-1002  Tag: Legacy.DataIntegrity
        Scale: count of changed legacy Mongo documents for real accounts
        Meter: read-only counts before/after
        Must: 0   Plan: 0
Q-1003  Tag: Media.Isolation
        Scale: protected bytes returned to rejected playback requests
        Meter: scripted requests (expired, foreign subject, missing token) x 20 each
        Must: 0   Plan: 0
Q-1004  Tag: Media.Resume
        Scale: resumed uploads whose final digest matches the source
        Meter: 5 interrupted uploads at random offsets
        Must: 5/5   Plan: 5/5
Q-1005  Tag: Jobs.ExactlyOnce
        Scale: duplicate completions across 2 workers / 100 jobs
        Meter: count query
        Must: 0   Plan: 0
Q-1006  Tag: Packaging.Speed
        Scale: seconds to package a 60 s 1080x1920 clip into 2 HLS renditions on this pod
        Meter: time, 3 runs, median
        Must: <= 120 s (estimate)   Plan: <= 45 s (estimate)
Q-1007  Tag: Disk.Budget
        Scale: GB free on /app after P001
        Meter: df -h /app
        Must: >= 3.5 GB   Plan: >= 4.5 GB
Q-1008  Tag: Honesty.Evidence
        Scale: numeric claims in findings.md lacking a command transcript
        Meter: E3 review
        Must: 0   Plan: 0
```
