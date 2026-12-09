# P001-A.A · GUIDE Part 4 beside this machine

Written by hand (D-169) from `facts.txt`, one run of `bash scripts/p001/platform-facts.sh` at b24aeac, the script as committed in 3ca4490 (`facts.txt:1`), at 2026-12-09T14:43:44Z (`facts.txt:5`), and from GUIDE Part 4 (`memory/product/TRIBE-BUILD-GUIDE/GUIDE.md`, the line is given with each value).
Every value of this machine is measured and cites its line in `facts.txt`; "not measured" means the script prints no line for it, and "not verified" means no run here can check it. Units: GiB = bytes / 2^30, GB = bytes / 10^9, rounded to 2 decimals.

| Fact | GUIDE Part 4 (line) | This machine (`facts.txt` line) | Same? |
|---|---|---|---|
| CPU architecture | aarch64 (arm64) (440) | x86_64 (8) | no |
| CPUs that `nproc` shows | 16 (440) | 4 (11); `nproc --all`: 4 (14) | no |
| cgroup version | v2: the quota is read from `/sys/fs/cgroup/cpu.max` (440) | hybrid: v1 controllers at `/sys/fs/cgroup/<controller>`, cgroup2 only at `/sys/fs/cgroup/unified` (33-43) | no |
| CPU quota | 4 CPUs: `cpu.max` = `400000 100000` (440) | none: `cpu.cfs_quota_us` is -1, period 100000, in this process's cgroup, which is the mount's root (50-51). The kernel's CFS bandwidth documentation (https://docs.kernel.org/scheduler/sched-bwc.html, read 2026-12-09): "A value of -1 for cpu.cfs_quota_us indicates that the group does not have any bandwidth restriction in place". | no |
| Memory limit | 8 GiB (441) | 14338428928 bytes = 13.35 GiB, `memory.limit_in_bytes` in this process's own cgroup; the three levels above it, up to the mount, show 9223372036854771712 (49), which is 2^63 - 4096, read as no limit [inferred]. The machine's RAM: `MemTotal` 16473380 kB = 15.71 GiB (17). | no |
| What persists across a restart | only `/app`, `/root` and `/data/db` (442) | not verified: the script measures only this machine, and a session cannot replace its own container. D-157 quotes Claude Code on the web (documented, https://code.claude.com/docs/en/claude-code-on-the-web, "Environment expired", read 2026-12-09): "Cloud sessions stop after a period of inactivity and the session's VM is reclaimed", and a reopened session gets "a fresh VM"; that only work pushed to GitHub outlives it is inferred there. P001-A.E (kept by D-195) checks that PostgreSQL comes back after a stop, a kill or a new container. | not verified |
| Disk | `/app`: about 9.8 GB in total (443) | `/`: 270553174016 bytes = 270.55 GB in total, 34351329280 bytes = 34.35 GB available; `/home/user` and `/tmp` are on the same `/` (19-23) | no |
| PostgreSQL | 15, from the Debian bookworm apt repository (446) | 16.15, Ubuntu's package 16.15-0ubuntu0.24.04.1: client `psql` (78) and server `postgres` (86); the OS is Ubuntu 24.04.5 LTS (26) | no |
| Android emulator acceleration | no `/dev/kvm` (480) | no `/dev/kvm`: `ls -l /dev/kvm` exits 2 (28-29) | yes |
| Chromium for the UI runner (Playwright) | Expo web in Chromium, through Playwright (481) | Playwright's Chromium folder `chromium-1243/chrome-linux64` (144); its version is not run | yes (present on both sides; neither gives a version) |
| FFmpeg | 5.1.9 (488) | 6.1.1, Ubuntu's 6.1.1-3ubuntu5 (97) | no |
| LiveKit server | v1.13.11, runs on arm64 (490) | not measured: a service fact, for P001-A.O (D-195; spec, out of scope) | not measured |

The tool versions and the network probes that the decisions cite (D-157, D-158, D-159) are read from `facts.txt` itself: tools at lines 53-147, network at 149-199.
