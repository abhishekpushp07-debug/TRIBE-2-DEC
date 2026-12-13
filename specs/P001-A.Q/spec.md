# P001-A.Q · Sign-in: the cost of hashing a PIN

Phase P001-A (Build), pocket Q, a doc pocket (D-167) with one throwaway measuring tool, run the way P001-A.F ran its spike: the
tool is committed alone under `evidence/P001-A.Q/`, then its output, then the tool is deleted in the closing commit (D-170,
register :250; D-195 :722). No production code, no tests. L3 under D-226 (register :1255): one agent, one Opus review. Guide
source: `memory/product/TRIBE-BUILD-GUIDE/phases/P001.md:69-71`, re-aimed. Changes a screen: no. Version 1, 13 Dec 2026;
the T007 fix pass answers the review (`evidence/P001-A.Q/review.md`).

## Restatement

The guide's Q spikes a local OIDC issuer double (P001.md:69-71). D-195 re-aims it (register :713): sign-in is a mobile number and
a PIN, so there is no issuer. Its proof is "argon2id and scrypt time per PIN check here, 10 runs; no issuer; at most 2 hashes in
flight: hashes a second and other thread-pool delay (D-196)" (`reports/P001-A.md:26`). D-196 (register :733) gives Q two of its
measurements, "10 runs each on the API's instance size if known" (:736), and its measured figures of 9 Dec are "not yet in the
repository; P001-A.Q and P007-A.PIN re-run it and commit it" (:738). The instance size is not chosen yet: V and P002-A.Q choose it
(D-221, register :1176). So Q measures on this machine, prints what the machine is, and labels every figure "here".

Q changes no code (D15, D16).

**A person can:** quote what one PIN check costs with Argon2id at D-196's parameters, against scrypt at OWASP's, with the spread
(P007-A.PIN's builder); see how many PIN checks a second one Node process serves with at most 2 hashes in flight, and how long
other thread-pool work waits with and without that cap (the head; V and P002-A.Q, when they size the instance); re-run every
number from the tool's commit (a reviewer).

**Restatement for the owner (Hinglish, Rule 51; it goes into the next report, and work does not wait):** Sign-in mobile number
aur PIN se hoga (D-196). Server PIN ko seedha save nahi karta: uska hash banata hai, jo jaan-boojh kar dheema hai, taaki chori
hua data kisi kaam ka na ho. Ye pocket naapta hai ki is machine par ek PIN check mein kitna time lagta hai, ek second mein kitne
check hote hain jab ek saath sirf 2 chalein, aur us waqt server ka baaki kaam kitna rukta hai. App ka koi code nahi badalta. Asli
server ka size abhi tay nahi hai, isliye numbers isi machine ke hain.

## What is known (read at the tribe base 4ed1a81)

- [documented] D-196's choice (:761): a 6-digit PIN, Argon2id (m=19456, t=2, p=1), "with a pepper kept outside the database",
  "at most 2 hashes in flight per instance". Production exits 78 without `AUTH_PEPPER` (:763).
- [documented] OWASP's Password Storage Cheat Sheet (D-196 :742 cites it), read once for this aim on 13 Dec 2026 at 10:25 UTC
  from its source, `cheatsheets/Password_Storage_Cheat_Sheet.md` on the master branch of
  https://github.com/OWASP/CheatSheetSeries (published at https://cheatsheetseries.owasp.org):
  - Argon2id: "m=19456 (19 MiB), t=2, p=1 (Do not use with Argon2i)" (:113), one of five equal minimum settings.
  - scrypt: "If Argon2id is not available, use scrypt with a minimum CPU/memory cost parameter of (2^17), a minimum block size
    of 8 (1024 bytes), and a parallelization parameter of 1." (:12), listed as "N=2^17 (128 MiB), r=8 (1024 bytes), p=1" (:126),
    the first of five settings that "provide a similar minimal level of defense" (:132).
  - "Benchmark the chosen parameters on the target system" (:110), and a pepper added before hashing is "a random value
    generated securely" (:73).
- [measured, not in the repository] D-196 :748, one run on 9 Dec 2026 (Node v24.22.3, 4 CPUs): Argon2id "23.37 and 38.69 ms
  median per hash (40 runs each)"; "With 64 hashes queued and no cap, an unrelated dns.lookup took 580.4 ms median; with at most
  2 in flight, 0.21 ms, at 62.7 hashes a second." The register does not say what separates its two Argon2id series.
- [documented] `crypto.argon2` was "Added in: v24.7.0" (D-196 :747). [measured] `package.json:15` still allows ">=24 <25"; D-196
  says it becomes ">=24.7 <25", a change of P007-A.PIN, the first code that calls it. `/opt/node24/bin/node` here is v24.22.3,
  and `typeof crypto.argon2` is "function" (one check on 13 Dec, no timing); `nproc` is 4.
- [documented] Node's API pages, read once on 13 Dec 2026 at 10:31 UTC (each documents v26.15.0, the current line; here the
  run uses v24.22.3):
  - https://nodejs.org/api/crypto.html, `crypto.argon2`: "Added in: v24.7.0"; `memory` is "memory cost in 1KiB blocks",
    `passes` the "number of passes (iterations)", `parallelism` at least 1, `nonce` "must be at least 8 bytes long" ("random
    and at least 16 bytes long" recommended), `tagLength` at least 4, and `secret` "is known as pepper". `crypto.scrypt`'s
    `maxmem`: "It is an error when (approximately) 128 * N * r > maxmem. Default: 32 * 1024 * 1024." At N=2^17, r=8 that is
    128 MiB, so the tool sets `maxmem` to 256 MiB [inferred].
  - https://nodejs.org/api/cli.html, `UV_THREADPOOL_SIZE`: the pool's size, default "4 (its current default value)"; it names
    `crypto.scrypt()` and `dns.lookup()` among the APIs on the pool. `crypto.argon2` is not named there, so that it uses the
    same pool is [inferred] (D-196's no-cap delay agrees).
  - https://nodejs.org/api/dns.html, "Implementation considerations": `dns.lookup()` "is implemented as a synchronous call to
    getaddrinfo(3) that runs on libuv's threadpool".

## Requirements

- **R1. Time per hash** (`evidence/P001-A.Q/spike.txt`, section R1): Argon2id with `crypto.argon2("argon2id", ...)`, memory
  19456 KiB, passes 2, parallelism 1, a 16-byte random nonce per hash, a 32-byte tag, and as `secret` a 32-byte pepper made in
  memory by `crypto.randomBytes(32)` at the start of the run, never written or printed. scrypt with `crypto.scrypt` at the cheat
  sheet's N=2^17, r=8, p=1, a 16-byte random salt, a 32-byte key and a `maxmem` that fits; its input is HMAC-SHA-256 of the PIN
  under the same pepper (the cheat sheet's pre-hashing pepper, :71-73), timed with the hash. 10 runs of each, one hash in flight
  and nothing else running, each timed from the call to its callback. Success: the 10 values in ms, their median (10 runs:
  `docs/CLAUDE-DETAIL.md:160`; the median-only verdict is Q's own, the bands the head's [inferred]) and spread (minimum,
  maximum), and the first run named apart.
- **R2. PIN checks a second** (section R2): a PIN check is one Argon2id hash at R1's parameters, compared with
  `crypto.timingSafeEqual` to a stored hash made before the run. A limiter lets at most 2 hashes run and holds the rest in a queue
  of 64: each run puts 64 checks into it at once, 32 with the right test PIN and 32 with a wrong one, and times them to the last
  answer. 10 runs. A run counts only if the limiter's largest number in flight is exactly 2 and every check answers right; a run
  that fails a guard stops the tool (it is re-run, never edited). Success: per run the seconds and 64 divided by them; median
  and spread of checks a second; the first run named apart.
- **R3. Delay of other thread-pool work** (section R3): one `dns.lookup("localhost")`, timed from the call to its callback, in
  three series of 10 runs: idle (nothing else queued); no cap (64 Argon2id hashes handed to `crypto.argon2` at once just before
  it); and the cap (the same 64 through R2's limiter). Each run waits for its 64 hashes before the next. A lookup that fails or
  returns a non-loopback address stops the tool. `UV_THREADPOOL_SIZE` is left at Node's default: the tool refuses to run if it
  is set and prints that it is unset. Success: median and spread of each series in ms, the first run named apart.
- **R4. A quiet machine, honestly:** the run makes CPU load and is timed, so it runs only on the head's word when no other heavy
  job runs here. The tool prints `nproc`, the CPU model name from `/proc/cpuinfo` and `node --version`, and `/proc/loadavg` at
  the start and end of each part. Each series runs in a new child Node process with only `PATH` in its environment (no
  `NODE_OPTIONS`, no `UV_THREADPOOL_SIZE`), so each first run is a first in its process. Success: every part prints its load
  average at both ends, and the note labels every figure "here, not the instance" with the machine's CPU count.
- **R5. The prototype's life** (D-195 :722, D-170): the tool `evidence/P001-A.Q/spike.mjs` lands alone in the tool commit; the
  output's first line names that commit and `git show <commit>:evidence/P001-A.Q/spike.mjs`; a fix that changes the tool is a
  new tool commit and a full re-run, never an edit of the output. The closing commit deletes only the tool. Success: after it,
  `git ls-files evidence/P001-A.Q` lists only `spike.txt`, `review-rerun.txt` and `review.md`, and the `git show` on the
  output's first line prints the tool. No `record` step: a doc pocket has no test run to record.
- **R6. Labels and hygiene:** every claim labelled measured, documented or inferred (D-195); every command a `$ ` line followed
  by its output; the output masks scratch paths as `<scratch>`, loopback addresses as `<loopback>` and each UUID as `<uuid>`.
  The PINs are test values made from a counter; no PIN, pepper, salt, nonce or hash is ever printed or written. The plan's
  hygiene block prints clean on the staged files.
- **R7. Records at the fold:** Q's section in `reports/P001-A.md` of at most 5 lines, naming its evidence files and the simplify
  pass's numbers, ending "Next: " and the next pocket; its report line of at most 160 characters (D-177, register :376); one line
  for `HANDOFF.md` naming who re-runs at the instance size. Whether D-196's numbers hold, by these lines: Argon2id's median per
  hash inside 17.5 to 48.4 ms (0.75 times 23.37 to 1.25 times 38.69); R2's median within 25% of 62.7 a second (47.0 to 78.4);
  R3's median with the cap under 5 ms and with no cap over 100 ms. If all hold, no register entry, and the report line says
  "D-196's numbers hold here". If one does not, one entry (the next free id at the fold) gives the committed figures and says
  whether the cap of 2 still stands. If two runs at the tool commit split on a line, it is "not settled here": no entry, and
  the report line says so (the head's ruling on Q-C1). The engines finding goes to P001-A.X with its reason line: decided by D-196 :747, owned by
  P007-A.PIN.

## Out of scope (what Q must not do)

- Any code in `apps/` or `packages/`, `package.json`'s engines field included; no new production code in `scripts/`; no CI.
- The sign-in flow itself, its limiter, pepper and endpoints (P007-A.PIN); codes and SMS (P007-A.OTP, P100-A.SMS).
- Choosing or tuning the parameters, the cap or `UV_THREADPOOL_SIZE`; the instance size (V, P002-A.Q); bcrypt; load tests.

## Tests

None: a doc pocket (CLAUDE.md section 4; D-167). The tool is checked by the review (re-run, guard by guard), not by tests.

## How success is measured

A reviewer brings the tool back with the `git show` on the output's first line and re-runs it in a new worktree of that commit.
A re-run passes when every guard passes; its R7 verdicts stand beside the committed run's, a line they split on is not
settled (R7), and its medians move with the machine. `git diff --name-only tribe...`
lists only `specs/P001-A.Q/` and `evidence/P001-A.Q/` before the fold.

## Measured

From `evidence/P001-A.Q/spike.txt`, cited by line: one run at the tool commit 8197022 (:1, :3) on 13 Dec 2026 at 12:23 UTC
(:7), on the head's word with no other heavy job running. The reviewer's re-run at the same commit, every guard passed, is
`evidence/P001-A.Q/review-rerun.txt`, cited as rerun:N (rerun:1, :3; 12:45 UTC, rerun:7); the verdicts below give both runs.
The machine: Node v24.22.3 (:9), 4 CPUs by `nproc` (:11), "Intel(R) Xeon(R) Processor @ 2.10GHz" (:13), `UV_THREADPOOL_SIZE`
unset (:14); 4 vCPUs shared with other work [inferred: the generic model name and the spread]. Every figure is here, on this
machine, not the instance (not chosen yet, D-221), and [measured] unless labelled otherwise. The spread is wide: Argon2id's
slowest run took 2.3 times its fastest, scrypt's 1.8 times [inferred, from :31 and :46], so each series is judged by its median
of 10 runs (10 runs: `docs/CLAUDE-DETAIL.md:160`; the median-only verdict is Q's own, the bands the head's [inferred]).

- **Load [measured; here, not the instance]:** every part printed `/proc/loadavg` at both ends (:19 to :109). The 1-minute
  load was 0.42 at the start (:15) and rose to 1.10 at the end (:110), its highest; in the re-run, 0.18 (rerun:15) to 1.00
  (rerun:110). Its 5- and 15-minute loads, 1.36 and 1.74 (rerun:15), against 1.14 and 1.36 (:15), show the machine busier in
  the quarter hour before it [measured; the cause not known]. A stated limit (the review's Q-E1): `/proc/loadavg` counts only this guest's tasks, updates every 5 s and cannot
  show time the host takes (steal) [inferred; :15, :19, :32 and :34 all read 0.42 1.14 1.36]. Steal here is not zero: the
  reviewer saw 34,527 steal ticks in `/proc/stat` since boot [measured by the reviewer, not committed].
- **R1 time per hash, one in flight [measured; here, not the instance]:**
  - Argon2id: median 48.88 ms, spread 28.01 to 64.10 ms (:31). The first run, 47.77 ms (:21), is inside it.
  - scrypt, with the HMAC pre-hash: median 380.67 ms, spread 290.43 to 510.83 ms (:46). The first run is the slowest (:36).
  - scrypt's median is 7.8 times Argon2id's [inferred, from :31 and :46].
- **R2 PIN checks a second, at most 2 in flight [measured; here, not the instance]:** median 69.5, spread 60.9 to 73.9 (:62).
  In every run the largest number in flight was 2 and no check answered wrong (:52 to :61). The first run is the slowest (:52).
  At 69.5 a second each of the 2 slots ends a hash about every 28.8 ms [inferred: 2 / 69.5 s], faster than R1's median of
  48.88 ms for one hash alone. Why, by the review's reading [inferred]: R1 times one hash alone, its nonce made before the timer
  starts (lines 21-22 and 34 of the tool at 8197022); in both runs R1's fastest run is within about 1 ms of R2's interval per slot (28.01 against
  28.8 ms in the committed run, :31 and :62; 27.18 against 26.2 ms in the re-run, rerun:31 and rerun:62), so one hash costs about 26
  to 29 ms of compute here, and R1's median adds a delay from the machine that varies from run to run. The tool cannot tell idle
  pool threads from host steal.
- **R3 one `dns.lookup("localhost")` [measured; here, not the instance]:**
  - Idle: median 0.09 ms, spread 0.06 to 4.42 ms (:78). The first run is the slowest (:68).
  - No cap: median 423.43 ms, spread 376.07 to 475.38 ms (:93); first run 450.24 ms (:83).
  - The cap of 2: median 3.11 ms, spread 0.30 to 5.15 ms (:108); first run 4.89 ms (:98). One run in 10 is over 5 ms (:106).
  - With no cap the lookup waits 136 times as long as with the cap [inferred, from :93 and :108]: Argon2id's hashes hold up
    the pool `dns.lookup` uses, as inferred under What is known.

Whether D-196's numbers hold, by R7's lines (the head's [inferred] bands), in both runs [measured; here, not the instance]:

- **Argon2id time per hash: not settled here.** The committed run's median, 48.88 ms (:31), is 0.48 ms above the band's top of
  48.4 ms (1.25 times D-196's 38.69); the re-run's, 34.71 ms (27.18 to 39.24, rerun:31), is inside it. Two runs at one commit
  split on this line.
- **PIN checks a second: holds in both runs.** R2's medians, 69.5 (:62) and 76.2 (rerun:62), are inside 47.0 to 78.4; D-196
  had 62.7.
- **Thread-pool delay: holds in both runs.** R3's medians with the cap, 3.11 ms (:108) and 1.39 ms (rerun:108), are under 5 ms;
  with no cap, 423.43 ms (:93) and 368.46 ms (rerun:93), over 100 ms. D-196 had 0.21 and 580.4 ms.

The head's ruling (13 Dec 2026): R7's register entry is not due. R7 asks for one when a line does not hold, and a line that two
runs at the same commit split on has not failed. The cap of 2 and D-196's parameters stand; P007-A.PIN re-runs R1 to R3 at the
instance size.

## Open questions (each default applies unless the head rules otherwise)

- D-195 :722 names F, O and S as throwaway prototypes, not Q. Default: the head's brief for this aim asks for the exception (set
  C, TRY_02_Engineering_V3, p. 23), and Q's report section says so; no entry.
- R7's lines for "hold" (25%, 5 ms, 100 ms) are Q's own. Default: as written.
- The re-run at the instance size. Default: P007-A.PIN, once V and P002-A.Q choose it (D-196 :738; D-221 :1176). Its re-run
  should print the change in steal (`/proc/stat`) at both ends of each series (the head's ruling on the review's Q-E1).
- scrypt's setting. Default: N=2^17, r=8, p=1, the cheat sheet's summary line; its four other settings are not measured.

The head's rulings on the aim (13 Dec 2026): each open question takes its default. Q is a doc pocket whose measuring tool is
throwaway in the way D-195 :722 sets for F, O and S (the same reason: raw outputs committed, `scripts/` kept production-only); the
report section says so and no entry is written for it. The bands that say whether D-196's numbers hold are the head's [inferred].

## Assumptions

`/opt/node24/bin/node` stays at v24.7.0 or later; the machine is quiet when the head gives the word; `localhost` resolves from
`/etc/hosts` to a loopback address.
