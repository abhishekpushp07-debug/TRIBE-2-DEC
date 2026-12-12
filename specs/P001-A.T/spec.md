# P001-A.T · Baseline numbers: retired

The guide's pocket T, "Baseline numbers" (memory/product/TRIBE-BUILD-GUIDE/phases/P001.md:74): the cold start and memory of each spike process, labelled measured.
Retired by D-195 (plan/02-decision-register.md:711, :719, :723): start time and memory are measured where each process is built (P001.md:38, :74); device numbers come only from real phones (docs/CLAUDE-DETAIL.md:192); every metric takes at least 10 runs (docs/CLAUDE-DETAIL.md:160). The note is that pointer (D-222, register :1189) and hands on no number of its own.
Lines are cited at 4b03d7c; "register" is plan/02-decision-register.md.

## Requirements

- **R1.** The API process: F measures its start and memory, 10 cold starts and RSS (P001.md:38; row F, reports/P001-A.md:16).
- **R2.** PostgreSQL: E's restart times are committed, 10 runs for each kind of restart (reports/P001-A.md:131; evidence/P001-A.E/restarts.txt) [measured there]; T copies none of them. The managed host's memory is in C's budget table, to be read by R (specs/P001-A.C/spec.md:49).
- **R3.** The other spike processes: the worker and the shim are gone (specs/P001-A.G/spec.md, specs/P001-A.H/spec.md); O's row names no start time or memory for its LiveKit dev server (reports/P001-A.md:24), and T adds none (a note does not design the receiving pocket).
- **R4.** On the phone, cold start and memory are Benchmark Law metrics 1 and 10 (docs/CLAUDE-DETAIL.md:167, :176; benchmarks/metrics.md:21, :30, owned from P006). Who measures them, and on which phones, J's and L's notes already hand on (specs/P001-A.J/spec.md R2: P006-B, OA-02, OA-03; specs/P001-A.L/spec.md R2: real phones only).
- **R5.** No number, test or documented fact is handed on, and T's depends-on cell stays "-" (reports/P001-A.md:29).

Skills (D1, docs/CLAUDE-DETAIL.md:60): lean-context (cited lines read by range). No other saved skill fits a note that builds nothing.
