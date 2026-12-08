# Platform facts

Measured at 2026-12-08T11:40:27.814Z by `node scripts/p001/platform-facts.mjs` (Node v22.23.5); platform: Claude Code cloud session.

| Fact | Value | Label | Source |
|---|---|---|---|
| CPU architecture | x86_64 | measured | os.machine() |
| Logical CPUs online | 4 | measured | os.cpus() |
| CPUs this process may run on (what nproc shows) | 4 | measured | /proc/self/status (Cpus_allowed_list) |
| CPU model | Intel(R) Xeon(R) Processor @ 2.30GHz | measured | os.cpus() |
| Memory in the machine | 15.71 GiB | measured | os.totalmem() |
| Operating system | Ubuntu 24.04.5 LTS | measured | /etc/os-release |
| Kernel | 6.18.44-fc-v1362 | measured | os.release() |
| /dev/kvm (Android emulator acceleration) | absent | measured | /dev/kvm |
| Disk / | 251.97 GiB in total, 42.70 GiB free | measured | statfs |
| Disk /home/user | 251.97 GiB in total, 42.70 GiB free | measured | statfs |
| Disk /tmp | 251.97 GiB in total, 42.70 GiB free | measured | statfs |
| cgroup version | hybrid | measured | /proc/self/mountinfo |
| Memory limit (cgroup) | 13.35 GiB (memory.limit_in_bytes, level 0) | measured | /proc/self/mountinfo and /proc/self/cgroup, then the limit files from the process's own cgroup up to its mount |
| CPU quota (cgroup) | no limit (cpu.cfs_quota_us, level 0) | measured | /proc/self/mountinfo and /proc/self/cgroup, then the limit files from the process's own cgroup up to its mount |
| node | 22.23.5 at /opt/node22/bin/node | measured | --version, standard output only |
| node24 | 24.22.3 at /opt/node24/bin/node | measured | --version, standard output only |
| npm | 10.9.9 at /opt/node22/bin/npm (read from /opt/node22/lib/node_modules/npm/package.json; not run) | measured | its installed files (never run: it writes caches or state when started) |
| yarn | 1.22.22 at /opt/node22/bin/yarn (read from /opt/node-tools/node_modules/yarn/package.json; not run) | measured | its installed files (never run: it writes caches or state when started) |
| pnpm | 10.28.0 at /opt/node22/bin/pnpm (read from /opt/node-tools/node_modules/pnpm/package.json; not run) | measured | its installed files (never run: it writes caches or state when started) |
| java | 21.0.13.1 at /usr/bin/java (read from /usr/lib/jvm/java-21-openjdk-amd64/release; not run) | measured | its installed files (never run: it writes caches or state when started) |
| javac | 21.0.13.1 at /usr/bin/javac (read from /usr/lib/jvm/java-21-openjdk-amd64/release; not run) | measured | its installed files (never run: it writes caches or state when started) |
| gradle | 8.14.3 at /opt/gradle/bin/gradle (read from /opt/gradle-8.14.3/lib; not run) | measured | its installed files (never run: it writes caches or state when started) |
| maven | 3.9.11 at /opt/maven/bin/mvn (read from /opt/apache-maven-3.9.11/lib; not run) | measured | its installed files (never run: it writes caches or state when started) |
| kotlinc | absent | measured | not found |
| android-cmdline-tools | 24.0 at /root/android-sdk/cmdline-tools/latest/bin/sdkmanager (read from /root/android-sdk/cmdline-tools/latest/source.properties; not run) | measured | its installed files (never run: it writes caches or state when started) |
| android-platform-tools | 37.0.3 at /root/android-sdk/platform-tools/adb (read from /root/android-sdk/platform-tools/source.properties; not run) | measured | its installed files (never run: it writes caches or state when started) |
| psql | 16.15 at /usr/bin/psql | measured | --version, standard output only |
| postgres | 16.15 at /usr/lib/postgresql/16/bin/postgres | measured | --version, standard output only |
| ffmpeg | 6.1.1 at /usr/bin/ffmpeg | measured | -version, standard output only |
| python3 | 3.13.18 at /usr/local/bin/python3 | measured | --version, standard output only |
| curl | 8.5.0 at /usr/bin/curl | measured | --version, standard output only |
| docker | 29.9.3 at /usr/bin/docker | measured | --version, standard output only |
| docker-daemon | version unknown at /usr/bin/dockerd (exit code 1) | measured | docker version --format {{.Server.Version}}, standard output only |
| chromium | 158.0.8127.88 at /opt/pw-browsers/chromium-1243/chrome-linux64/chrome | measured | --version, standard output only |
| git | 2.43.0 at /usr/bin/git | measured | --version, standard output only |
| gh | 2.89.0 at /usr/local/bin/gh | measured | --version, standard output only |
| Environment variable ANDROID_HOME | not set | measured | the environment (whether the variable is set) |
| Environment variable JAVA_HOME | set | measured | the environment (whether the variable is set) |
| Environment variable GRADLE_USER_HOME | not set | measured | the environment (whether the variable is set) |
| Environment variable DATABASE_URL | not set | measured | the environment (whether the variable is set) |
| Environment variable CI | not set | measured | the environment (whether the variable is set) |
| Environment variable CLAUDE_CODE_REMOTE | set | measured | the environment (whether the variable is set) |
| HTTPS registry.npmjs.org: npm packages | 200, 200, 200 (3/3 answered, median 0.119207 s) | measured | curl -q, 3 attempts, first byte only, redirects followed |
| HTTPS repo.maven.apache.org: Maven Central | 206, 429, 429 (3/3 answered, median 0.280691 s) | measured | curl -q, 3 attempts, first byte only, redirects followed |
| HTTPS maven-central.storage-download.googleapis.com: Google's mirror of Maven Central (D-158) | 206, 206, 206 (3/3 answered, median 0.082689 s) | measured | curl -q, 3 attempts, first byte only, redirects followed |
| HTTPS maven.google.com: Google Maven (AndroidX, Android Gradle Plugin) | 206, 206, 206 (3/3 answered, median 0.154584 s) | measured | curl -q, 3 attempts, first byte only, redirects followed |
| HTTPS dl.google.com: Android SDK repository | 206, 206, 206 (3/3 answered, median 0.107697 s) | measured | curl -q, 3 attempts, first byte only, redirects followed |
| HTTPS services.gradle.org: Gradle distribution download | 206, 206, 206 (3/3 answered, median 0.222727 s) | measured | curl -q, 3 attempts, first byte only, redirects followed |
| HTTPS plugins.gradle.org: Gradle plugin portal | 206, 206, 206 (3/3 answered, median 0.096867 s) | measured | curl -q, 3 attempts, first byte only, redirects followed |
| HTTPS github.com: GitHub web pages, not needed by builds | 400, 400, 400 (3/3 answered, median 0.037386 s) | measured | curl -q, 3 attempts, first byte only, redirects followed |
| HTTPS github.com/releases: GitHub release downloads | 206, 206, 206 (3/3 answered, median 0.147716 s) | measured | curl -q, 3 attempts, first byte only, redirects followed |
| HTTPS api.github.com: GitHub API | 200, 200, 200 (3/3 answered, median 0.042892 s) | measured | curl -q, 3 attempts, first byte only, redirects followed |
| HTTPS registry-1.docker.io: Docker Hub registry (401 means it answered) | 401, 401, 401 (3/3 answered, median 0.199329 s) | measured | curl -q, 3 attempts, first byte only, redirects followed |
| HTTPS auth.docker.io: Docker Hub tokens | 200, 200, 200 (3/3 answered, median 0.106614 s) | measured | curl -q, 3 attempts, first byte only, redirects followed |
| HTTPS archive.ubuntu.com: Ubuntu packages | 206, 206, 206 (3/3 answered, median 0.333707 s) | measured | curl -q, 3 attempts, first byte only, redirects followed |
| HTTPS pypi.org: PyPI index | 206, 206, 206 (3/3 answered, median 0.062249 s) | measured | curl -q, 3 attempts, first byte only, redirects followed |
| HTTPS files.pythonhosted.org: PyPI downloads | 206, 206, 206 (3/3 answered, median 0.082413 s) | measured | curl -q, 3 attempts, first byte only, redirects followed |
| What persists | Nothing in the VM: a session's VM is reclaimed after a period of inactivity, and a reopened session gets a fresh VM, with its conversation history restored and its code cloned from GitHub. Only work pushed to GitHub reaches it. | documented | Claude Code on the web documentation (https://code.claude.com/docs/en/claude-code-on-the-web: the introduction and "Environment expired"), read 2026-12-08 |

## GUIDE Part 4 next to this platform

| Fact | GUIDE Part 4 (line) | This platform | Same? |
|---|---|---|---|
| CPU architecture | aarch64 (arm64) (line 440) | x86_64 | no |
| CPUs shown by nproc | shows 16 CPUs (line 440) | 4 | no |
| cgroup version | `/sys/fs/cgroup/cpu.max` = `400000 100000` (line 440) | hybrid | no |
| CPU quota | cgroup quota is 4 CPUs (line 440) | no limit (cpu.cfs_quota_us, level 0) | no |
| Memory limit | an 8 GiB limit (line 441) | 13.35 GiB (memory.limit_in_bytes, level 0) | no |
| What persists | only `/app`, `/root` and `/data/db` (line 442) | nothing in the VM; only work pushed to GitHub (documented) | no |
| Disk | about 9.8 GB in total (line 443) | 270.6 GB in total (/) | no |
| PostgreSQL | PostgreSQL 15 from the Debian bookworm apt repository (line 446) | 16.15 | no |
| /dev/kvm | no `/dev/kvm` (line 480) | absent | yes |
| FFmpeg | FFmpeg 5.1.9 (line 488) | 6.1.1 | no |
