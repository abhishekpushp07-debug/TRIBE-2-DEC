# Platform facts

Measured at 2026-12-08T09:11:19.816Z by `node scripts/p001/platform-facts.mjs` (Node v22.23.5); platform: Claude Code cloud session.

| Fact | Value | Label | Source |
|---|---|---|---|
| CPU architecture | x86_64 | measured | os.machine() |
| Logical CPUs online | 4 | measured | os.cpus() |
| CPUs this process can use (nproc) | 4 | measured | os.availableParallelism() |
| CPU model | Intel(R) Xeon(R) Processor @ 2.30GHz | measured | os.cpus() |
| Memory in the machine | 15.71 GiB | measured | os.totalmem() |
| Operating system | Ubuntu 24.04.5 LTS | measured | /etc/os-release |
| Kernel | 6.18.44-fc-v1362 | measured | os.release() |
| /dev/kvm (Android emulator acceleration) | absent | measured | /dev/kvm |
| Disk / | 251.97 GiB in total, 55.61 GiB free | measured | statfs |
| Disk /home/user | 251.97 GiB in total, 55.61 GiB free | measured | statfs |
| Disk /tmp | 251.97 GiB in total, 55.61 GiB free | measured | statfs |
| cgroup version | hybrid | measured | /proc/self/mountinfo and /proc/self/cgroup |
| Memory limit (cgroup) | 13.35 GiB (/sys/fs/cgroup/memory/process_api/01a25485-13a2-761d-8dc1-603269666848/claude-code-bash/memory.limit_in_bytes) | measured | /proc/self/mountinfo and /proc/self/cgroup |
| CPU quota (cgroup) | no limit (/sys/fs/cgroup/cpu/cpu.cfs_quota_us) | measured | /proc/self/mountinfo and /proc/self/cgroup |
| node | 22.23.5 at /opt/node22/bin/node | measured | ran /opt/node22/bin/node --version |
| node24 | 24.22.3 at /opt/node24/bin/node | measured | ran /opt/node24/bin/node --version |
| npm | 10.9.9 at /opt/node22/bin/npm | measured | read /opt/node22/lib/node_modules/npm/package.json (not run: it writes when started) |
| yarn | 1.22.22 at /opt/node22/bin/yarn | measured | read /opt/node-tools/node_modules/yarn/package.json (not run: it writes when started) |
| pnpm | 10.28.0 at /opt/node22/bin/pnpm | measured | read /opt/node-tools/node_modules/pnpm/package.json (not run: it writes when started) |
| java | 21.0.13.1 at /usr/bin/java | measured | read /usr/lib/jvm/java-21-openjdk-amd64/release (not run: it writes when started) |
| javac | 21.0.13.1 at /usr/bin/javac | measured | read /usr/lib/jvm/java-21-openjdk-amd64/release (not run: it writes when started) |
| gradle | 8.14.3 at /opt/gradle/bin/gradle | measured | read /opt/gradle-8.14.3/lib (not run: it writes when started) |
| maven | 3.9.11 at /opt/maven/bin/mvn | measured | read /opt/apache-maven-3.9.11/lib (not run: it writes when started) |
| kotlinc | absent | measured | not found |
| android-cmdline-tools | 24.0 at /root/android-sdk/cmdline-tools/latest/bin/sdkmanager | measured | read /root/android-sdk/cmdline-tools/latest/source.properties (not run: it writes when started) |
| android-platform-tools | 37.0.3 at /root/android-sdk/platform-tools/adb | measured | read /root/android-sdk/platform-tools/source.properties (not run: it writes when started) |
| psql | 16.15 at /usr/bin/psql | measured | ran /usr/bin/psql --version |
| postgres | 16.15 at /usr/lib/postgresql/16/bin/postgres | measured | ran /usr/lib/postgresql/16/bin/postgres --version |
| ffmpeg | 6.1.1 at /usr/bin/ffmpeg | measured | ran /usr/bin/ffmpeg -version |
| python3 | 3.13.18 at /usr/local/bin/python3 | measured | ran /usr/local/bin/python3 --version |
| curl | 8.5.0 at /usr/bin/curl | measured | ran /usr/bin/curl --version |
| docker | 29.9.3 at /usr/bin/docker | measured | ran /usr/bin/docker --version |
| docker-daemon | version unknown at /usr/bin/docker (exit code 1) | measured | ran /usr/bin/docker version --format {{.Server.Version}} |
| chromium | 158.0.8127.88 at /opt/pw-browsers/chromium-1243/chrome-linux64/chrome | measured | ran /opt/pw-browsers/chromium-1243/chrome-linux64/chrome --version |
| git | 2.43.0 at /usr/bin/git | measured | ran /usr/bin/git --version |
| gh | 2.89.0 at /usr/local/bin/gh | measured | ran /usr/local/bin/gh --version |
| ANDROID_HOME is set | not set | measured | the environment (whether set; values are never read into the output) |
| JAVA_HOME is set | set | measured | the environment (whether set; values are never read into the output) |
| GRADLE_USER_HOME is set | not set | measured | the environment (whether set; values are never read into the output) |
| HTTPS_PROXY is set | set | measured | the environment (whether set; values are never read into the output) |
| DATABASE_URL is set | not set | measured | the environment (whether set; values are never read into the output) |
| CI is set | not set | measured | the environment (whether set; values are never read into the output) |
| CLAUDE_CODE_REMOTE is set | set | measured | the environment (whether set; values are never read into the output) |
| HTTPS registry.npmjs.org: npm packages | 200, 200, 200 (3/3 answered, median 0.118739 s) | measured | curl, 3 attempts, first byte only, redirects followed |
| HTTPS repo.maven.apache.org: Maven Central | 206, 429, 429 (3/3 answered, median 0.257386 s) | measured | curl, 3 attempts, first byte only, redirects followed |
| HTTPS maven-central.storage-download.googleapis.com: Google's mirror of Maven Central (D-158) | 206, 206, 206 (3/3 answered, median 0.095931 s) | measured | curl, 3 attempts, first byte only, redirects followed |
| HTTPS maven.google.com: Google Maven (AndroidX, Android Gradle Plugin) | 206, 206, 206 (3/3 answered, median 0.13672 s) | measured | curl, 3 attempts, first byte only, redirects followed |
| HTTPS dl.google.com: Android SDK repository | 206, 206, 206 (3/3 answered, median 0.095379 s) | measured | curl, 3 attempts, first byte only, redirects followed |
| HTTPS services.gradle.org: Gradle distribution download | 206, 206, 206 (3/3 answered, median 0.321115 s) | measured | curl, 3 attempts, first byte only, redirects followed |
| HTTPS plugins.gradle.org: Gradle plugin portal | 206, 206, 206 (3/3 answered, median 0.100035 s) | measured | curl, 3 attempts, first byte only, redirects followed |
| HTTPS github.com: repository web pages, not needed by builds | 200, 200, 200 (3/3 answered, median 0.435224 s) | measured | curl, 3 attempts, first byte only, redirects followed |
| HTTPS github.com/releases: GitHub release downloads | 206, 206, 206 (3/3 answered, median 0.120254 s) | measured | curl, 3 attempts, first byte only, redirects followed |
| HTTPS api.github.com: GitHub API | 200, 200, 200 (3/3 answered, median 0.036035 s) | measured | curl, 3 attempts, first byte only, redirects followed |
| HTTPS registry-1.docker.io: Docker Hub registry (401 means it answered) | 401, 401, 401 (3/3 answered, median 0.114532 s) | measured | curl, 3 attempts, first byte only, redirects followed |
| HTTPS auth.docker.io: Docker Hub tokens | 200, 200, 200 (3/3 answered, median 0.107529 s) | measured | curl, 3 attempts, first byte only, redirects followed |
| HTTPS archive.ubuntu.com: Ubuntu packages | 206, 206, 206 (3/3 answered, median 0.43268 s) | measured | curl, 3 attempts, first byte only, redirects followed |
| HTTPS pypi.org: PyPI index | 206, 206, 206 (3/3 answered, median 0.060407 s) | measured | curl, 3 attempts, first byte only, redirects followed |
| HTTPS files.pythonhosted.org: PyPI downloads | 206, 206, 206 (3/3 answered, median 0.077834 s) | measured | curl, 3 attempts, first byte only, redirects followed |
| What persists | Nothing in the container: it is cloned fresh at the start and reclaimed after inactivity or at the end of the session. Only work pushed to GitHub survives. | documented | Claude Code cloud environment (code.claude.com/docs/en/claude-code-on-the-web), read 2026-12-08 |
| Network policy | Outbound access is unrestricted. GitHub pages and the GitHub API go through the session's GitHub proxy, which serves only the repositories attached to the session. | documented | this session's environment settings and instructions, read 2026-12-08 |

## GUIDE Part 4 next to this platform

| Fact | GUIDE Part 4 (line) | This platform | Same? |
|---|---|---|---|
| CPU architecture | aarch64 (arm64) (line 440) | x86_64 | no |
| CPUs shown by nproc | shows 16 CPUs (line 440) | 4 | no |
| cgroup version | `/sys/fs/cgroup/cpu.max` = `400000 100000` (line 440) | hybrid | no |
| CPU quota | cgroup quota is 4 CPUs (line 440) | no limit | no |
| Memory limit | an 8 GiB limit (line 441) | 13.35 GiB | no |
| What persists | only `/app`, `/root` and `/data/db` (line 442) | nothing in the container; only work pushed to GitHub (documented) | no |
| Disk | about 9.8 GB in total (line 443) | 270.6 GB in total (/) | no |
| PostgreSQL | PostgreSQL 15 from the Debian bookworm apt repository (line 446) | 16.15 | no |
| /dev/kvm | no `/dev/kvm` (line 480) | absent | yes |
| FFmpeg | FFmpeg 5.1.9 (line 488) | 6.1.1 | no |
