# P001-A.A · GUIDE Part 4 beside this machine

Written by hand (D-169) from `facts.txt`, one run of `bash scripts/p001/platform-facts.sh` at 83cc3ad (`facts.txt:1`), at 2026-12-09T09:12:09Z (`facts.txt:5`), and from GUIDE Part 4 (`memory/product/TRIBE-BUILD-GUIDE/GUIDE.md`, the line is given with each value).
Every value of this machine is measured and cites its line in `facts.txt`; "not measured" means the script prints no line for it. Units: GiB = bytes / 2^30, GB = bytes / 10^9, rounded to 2 decimals.

| Fact | GUIDE Part 4 (line) | This machine (`facts.txt` line) | Same? |
|---|---|---|---|
| CPU architecture | aarch64 (arm64) (440) | x86_64 (8) | no |
| CPUs that `nproc` shows | 16 (440) | 4 (11); `nproc --all`: 4 (14) | no |
| cgroup version | v2: the quota is read from `/sys/fs/cgroup/cpu.max` (440) | hybrid: v1 controllers at `/sys/fs/cgroup/<controller>`, cgroup2 only at `/sys/fs/cgroup/unified` (37-46) | no |
| CPU quota | 4 CPUs: `cpu.max` = `400000 100000` (440) | none: `cpu.cfs_quota_us` is -1, period 100000, in this process's cgroup, which is the mount's root (53-54). The kernel's CFS bandwidth documentation (https://docs.kernel.org/scheduler/sched-bwc.html, read 2026-12-09): "A value of -1 for cpu.cfs_quota_us indicates that the group does not have any bandwidth restriction in place". | no |
| Memory limit | 8 GiB (441) | 14338428928 bytes = 13.35 GiB, `memory.limit_in_bytes` in this process's own cgroup; the three levels above it, up to the mount, show 9223372036854771712 (52), which is 2^63 - 4096, read as no limit [inferred]. The machine's RAM: `MemTotal` 16473380 kB = 15.71 GiB (20). | no |
| What persists across a restart | only `/app`, `/root` and `/data/db` (442) | not measured: the script measures only this machine, and a session cannot restart its own container (spec, out of scope) | not measured |
| Disk | `/app`: about 9.8 GB in total (443) | `/`: 270553174016 bytes = 270.55 GB in total, 42845245440 bytes = 42.85 GB available; `/home/user` and `/tmp` are on the same `/` (23-26) | no |
| PostgreSQL | 15, from the Debian bookworm apt repository (446) | 16.15, Ubuntu's package 16.15-0ubuntu0.24.04.1: client `psql` (81) and server `postgres` (89); the OS is Ubuntu 24.04.5 LTS (29) | no |
| Android emulator acceleration | no `/dev/kvm` (480) | no `/dev/kvm`: `ls -l /dev/kvm` exits 2 (31-32) | yes |
| Chromium for the UI runner (Playwright) | Expo web in Chromium, through Playwright (481) | Playwright's Chromium folder `chromium-1243/chrome-linux64` (150); its version is not run | not measured (the guide gives no version) |
| FFmpeg | 5.1.9 (488) | 6.1.1, Ubuntu's 6.1.1-3ubuntu5 (100) | no |
| LiveKit server | v1.13.11, runs on arm64 (490) | not measured: a service fact, for its own pocket (spec, out of scope) | not measured |

The tool versions, the environment rows and the network probes that the decisions cite (D-157, D-158, D-159) are read from `facts.txt` itself: tools at lines 56-153, environment at 155-161, network at 163-219.
