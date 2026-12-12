# P001-A.L · FFmpeg spike: retired

The guide's pocket L, "FFmpeg spike" (memory/product/TRIBE-BUILD-GUIDE/phases/P001.md:56-59): install or verify FFmpeg, package a 60-second vertical clip into HLS with 2 renditions and a manifest, and record the time on 16 cores and the output sizes.
Retired by D-195 (plan/02-decision-register.md:700, :709, :713): Mux converts and packages video (CLAUDE.md:250, :263; D-186, register :546); no FFmpeg worker is built (C-011 at plan/conflicts.md:25; D-188, register :579, :584).
Lines are cited at 479408d; "register" is plan/02-decision-register.md, and PNNN.md is memory/product/TRIBE-BUILD-GUIDE/phases/PNNN.md.

## Requirements

- **R1.** Renditions and manifests: P016-A.B records ED03 p202's decision with Mux as the supplier (P016.md:76; D-195, register :700); the first build's packaging settings and times, made with FFmpeg 5.1.9, are at memory/product/try/P001/findings.md:148-159.
- **R2.** The time and the sizes: with Mux converting, our numbers for them are Benchmark Law metric 8, a 60-second 1080p upload to published, and metric 12, data per 10 minutes of video, from real phones only (CLAUDE.md:174, :178, :192; owned from P013 and P016: benchmarks/metrics.md:28, :32) [inferred from CLAUDE.md:250].
- **R3.** FFmpeg 6.1.1, in this container (D-157, register :41), stays a fixture tool for P013 and P016, never a production step (C-011) [inferred: P013-A.B's confirmation test needs a test clip (CLAUDE.md:260), and the first build made its clip with FFmpeg (memory/product/try/P001/findings.md:135); P016-A.B's recorded option names FFmpeg and ffprobe (P016.md:76)].
- **R4.** No test and no documented fact is handed on, nor FFmpeg's build flags: no committed file records them.
