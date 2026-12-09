# Benchmark metrics: Tribe vs YouTube and Instagram

This table is CLAUDE.md section 2 (the Benchmark Law), kept complete. "Better" without a measured number breaks Diamond Rule 5.

## How a number is made
- **Rivals:** YouTube (including Shorts) and Instagram (including Reels), the latest Play Store versions, on the same phones, the same network and the same day as Tribe.
- **Phones:** three tiers, with exact models in `benchmarks/devices.md`: budget (₹10,000 to ₹15,000, 4 GB RAM), mid-range (₹20,000 to ₹30,000), upper (₹40,000 and above).
- **Networks:** Wi-Fi; good 4G; weak 4G (1.5 Mbps down, 300 ms round trip, 1% packet loss); 3G-like.
- **Runs:** at least 10 per metric, per phone, per network.
- **Win rule:** Tribe wins a metric only if its median beats the best rival's median **and** its 90th percentile is not worse than the best rival's 90th percentile.
- **Sources:** device numbers come only from real phones, through `benchmarks/run_android.sh` (adb) and `benchmarks/report.py`, committed as CSV under `benchmarks/runs/`. An emulator number is labelled `emulator` and is never compared with a rival.

## Gates
- **Every B phase:** no metric regresses by more than 5% against the previous B phase, and every metric the phase owns beats both rivals. A gap that cannot close inside the phase needs a numbered plan in `plan/02-decision-register.md` and a named later phase.
- **Before any public release:** every comparable metric beats both rivals on the budget phone, and the owner signs the release gate sheet.

## The metrics

| # | Metric | Better is | How to measure | Owning phases | Tribe | YouTube | Instagram | Status |
|---|---|---|---|---|---|---|---|---|
| 1 | Cold start to first usable frame | lower ms | `adb shell am start -W`; Macrobenchmark `StartupTimingMetric` | P006 onward | not measured | not measured | not measured | no app yet |
| 2 | Warm start | lower ms | same as 1 | P006 onward | not measured | not measured | not measured | no app yet |
| 3 | Tap to first video frame | lower ms | player events, plus a 60 fps screen recording counted frame by frame | P017 onward | not measured | not measured | not measured | no app yet |
| 4 | Swipe to next video playing | lower ms | same as 3 | P014, P017 onward | not measured | not measured | not measured | no app yet |
| 5 | Stall time while watching (10 min, weak 4G) | lower % | player stall events | P016, P017 onward | not measured | not measured | not measured | no app yet |
| 6 | Janky and frozen frames in a 2-minute feed scroll | lower % (frozen = 0) | `dumpsys gfxinfo <package> framestats`; `FrameTimingMetric` | P006 onward | not measured | not measured | not measured | no app yet |
| 7 | Tap to visible response | under 100 ms | screen recording | P006 onward | not measured | not measured | not measured | no app yet |
| 8 | 60-second 1080p upload on 4G, to published | lower s; resumes after a drop without restarting | stopwatch plus server log | P013 onward | not measured | not measured | not measured | no app yet |
| 9 | Download size and installed size | lower MB | Play size report; `pm` | P006 onward | not measured | not measured | not measured | no app yet |
| 10 | Memory after a 10-minute scroll | lower MB | `dumpsys meminfo` | P006 onward | not measured | not measured | not measured | no app yet |
| 11 | Battery drain per 30 minutes of playback (fixed brightness) | lower % | `batterystats` | P017 onward | not measured | not measured | not measured | no app yet |
| 12 | Data used per 10 minutes of video at equal quality | lower MB | `dumpsys netstats` | P016, P017 onward | not measured | not measured | not measured | no app yet |
| 13 | Crash-free sessions; ANR rate | at least 99.9%; under 0.1% | Play vitals, crash reporting | release phases | not measured | not measured | not measured | no app yet |
| 14 | Weak-network and offline behaviour | every failure shows words and a next step | scripted test | every screen phase | not measured | not measured | not measured | no app yet |
| 15 | Accessibility | full flows with TalkBack, 200% font size, WCAG 2.2 AA contrast | manual plus automated | every screen phase | not measured | not measured | not measured | no app yet |
| 16 | Language coverage | 100% of strings in Hindi and English | string audit | every screen phase | not measured | not measured | not measured | no app yet |
| 17 | Privacy | fewer permissions, zero third-party trackers | manifest audit, Exodus scan | P006 onward | not measured | not measured | not measured | no app yet |
| 18 | API speed and correctness | p95 and p99 latency at the target load of 1 million concurrent users (D-194); zero double charges under chaos tests | load test, chaos test | P002 onward; the full target in P084 (G20) | not measured | not comparable | not comparable | engine phases |
| 19 | Live class: join time; audio and video delay | lower | room events, clap test | live-class phases | not measured | not measured | not measured | no app yet |

"Owning phases" is a first reading of the guide's roadmap; the complete ownership table comes from `plan/maps/guide/phase-plan-200.md` at bab9f46 once it is checked, and this column is updated then.
