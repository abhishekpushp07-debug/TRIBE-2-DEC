# Approvals

One file per approved operation that the code refuses to run without one (Tribe 10, REQ-21 and REQ-22):

- `<migration id>.md` approves a `contract` migration. The contraction gate also needs zero-usage proof and a declared archive retention.
- `<migration id>.restore.md` approves putting archived values back. Restoring from the archive is its own operation.

Each file names its migration ID, says who approved it and why, and must be committed. The gate checks that the file is tracked and has no uncommitted changes.

No real contraction has been approved yet. The Tribe 10 P5 proof used a synthetic field, with its approval kept in a temporary repository (`docs/evidence/tribe/phase-010/T10-P5/`).
