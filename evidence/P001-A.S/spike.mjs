// P001-A.S throwaway prototype (D-195, D-170): a release App Bundle with R8, its peak memory and times, R1 to R5 of specs/P001-A.S/spec.md.
// Run as root from a new clean worktree of this file's commit, with Node 24 first on PATH and no other heavy or Gradle job running:
//   env -u NODE_OPTIONS node <wt>/evidence/P001-A.S/spike.mjs <wt> [--dry] > <scratch>/spike.txt
// --dry: one cold and one warm build, and a tool that differs from HEAD is allowed; the output is not committed.
// Every child gets only PATH, HOME, JAVA_HOME and its own variables, so the JVM option variables reach none; Gradle goes through the
// proxy by their -D options, written as systemProp lines into the run's new Gradle home (mode 600, removed at the end) and never
// printed. A line of output that would carry a part of their values stops the tool unprinted. Memory is read in the builds' own
// cgroup, found through /proc/self/cgroup as P001-A.C's plan.md:29 does (its path is never printed), and printed in KiB.
import { spawn, spawnSync } from "node:child_process";
import crypto from "node:crypto";
import { chmodSync, closeSync, existsSync, openSync, readFileSync, readdirSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { homedir, userInfo } from "node:os";
import { dirname, join } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { fileURLToPath } from "node:url";

const WT = realpathSync(process.argv[2] ?? "."), DRY = process.argv.includes("--dry"), WARM = DRY ? 1 : 3, HEADROOM = 9303008;
const TOOL = "evidence/P001-A.S/spike.mjs", SCR = dirname(WT), RUN = `${WT}.run`, SDK = join(RUN, "sdk"), PRJ = join(RUN, "project");
const GUH = join(RUN, "guh"), MARK = join(RUN, "marker"), HOME = homedir(), I = join(WT, "evidence/P001-A.I/spike-project");
const SECRETS = ["JAVA_TOOL_OPTIONS", "_JAVA_OPTIONS", "JDK_JAVA_OPTIONS"].flatMap((k) => (process.env[k] ?? "").split(/[\s:/@=,;|]+/)).filter((p) => p.length >= 8);
const BASE = Object.fromEntries(["PATH", "HOME", "JAVA_HOME"].filter((k) => process.env[k] !== undefined).map((k) => [k, process.env[k]]));
const D = `-Duser.home=${RUN}/uhome -Djava.io.tmpdir=${RUN}/jtmp`, CGROOT = "/sys/fs/cgroup/memory", PROPS = join(GUH, "gradle.properties");
const CGP = /^\d+:memory:(.*)$/m.exec(readFileSync("/proc/self/cgroup", "utf8"))?.[1], MEM = CGROOT + (CGP === "/" ? "" : CGP);  // the builds' own
if (CGP === undefined) throw new Error("no memory line in /proc/self/cgroup");
const KD = join(HOME, ".local/share/kotlin/daemon"), HSP = `/tmp/hsperfdata_${userInfo().username}`;  // where daemons leave run files
const GENV = { ...BASE, GRADLE_USER_HOME: GUH, ANDROID_HOME: SDK, ANDROID_USER_HOME: join(RUN, "android-user"), GRADLE_OPTS: D };
const GLINE = `cd ${PRJ} && env -i ${Object.entries(GENV).map(([k, v]) => (BASE[k] === v ? `${k}="$${k}"` : `${k}='${v}'`)).join(" ")}`;
const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi, LOOP = /127\.0\.0\.1|(?<![\w:])::1(?![\w:])/g, live = new Set();
const HOMERE = new RegExp(HOME.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "(?![\\w.-])", "g");
const mask = (s) => (MEM === CGROOT ? s : s.split(MEM).join("$MEM")).split(SDK).join("<sdk>").split(SCR).join("<scratch>").replace(HOMERE, "~").replace(LOOP, "<loopback>").replace(UUID, "<uuid>");
const out = (s) => {
  s = String(s);
  if (SECRETS.some((p) => s.includes(p)) || /Picked up|proxy(Host|Port)|nonProxyHosts/i.test(s)) throw new Error("a line of output would carry a JVM option variable (not printed)");
  process.stdout.write(mask(s) + "\n");
};
const fail = (m) => { throw new Error(m); };
const line = (file, args) => [file, ...args].map((a) => (/^[\w@%+=:,./-]+$/.test(a) ? a : `'${a.replace(/\t/g, "\\t").replace(/\n/g, "\\n")}'`)).join(" ");
const run = (file, args, { env = BASE, cwd = WT, err = false } = {}) => {
  const r = spawnSync(file, args, { cwd, env, encoding: "utf8", maxBuffer: 2 ** 30, stdio: ["ignore", "pipe", "pipe"] });
  if (r.status !== 0) throw new Error(`${line(file, args)}: exit ${r.status ?? r.signal ?? r.error?.code}`);  // command and exit code only
  return (r.stdout + (err ? r.stderr : "")).trimEnd();
};
const sh = (file, args, o) => { out(`$ ${line(file, args)}`); const r = run(file, args, o); if (r) out(r); return r; };
const load = (when) => out(`# loadavg ${when}: ${readFileSync("/proc/loadavg", "utf8").trim()}`);
const part = async (name, f) => { out(`# ${name}`); load("start"); await f(); load("end"); };
const procs = () => readdirSync("/proc").filter((d) => /^\d+$/.test(d) && d !== String(process.pid)).flatMap((pid) => {
  try {  // every process whose command line holds the run folder: [pid, VmRSS, VmHWM] in KiB, read by name
    if (!readFileSync(`/proc/${pid}/cmdline`, "utf8").includes(RUN)) return [];
    const t = readFileSync(`/proc/${pid}/status`, "utf8"), f = (k) => Number(new RegExp(`^${k}:\\s+(\\d+) kB$`, "m").exec(t)?.[1] ?? 0);
    return [[Number(pid), f("VmRSS"), f("VmHWM")]];
  } catch { return []; }
});
const kib = (b) => `${BigInt(b) / 1024n} KiB`;  // cgroup byte counts in KiB: a 10-digit count can read as a phone number to scan-logs
const ctx = () => {
  out(`$ cat $MEM/memory.usage_in_bytes $MEM/memory.max_usage_in_bytes $MEM/memory.limit_in_bytes; grep hierarchical_memory_limit $MEM/memory.stat; cat ${CGROOT}/memory.limit_in_bytes; grep -E '^Mem(Total|Available):' /proc/meminfo   # $MEM: the builds' own memory cgroup from /proc/self/cgroup, path not printed; bytes divided by 1024 in the tool`);
  const r = (f) => readFileSync(f, "utf8").trim(), m = {}, mi = r("/proc/meminfo"), k = (n) => Number(new RegExp(`^${n}:\\s+(\\d+) kB$`, "m").exec(mi)[1]);
  for (const f of ["usage", "max_usage", "limit"]) m[f] = BigInt(r(`${MEM}/memory.${f}_in_bytes`));
  m.hier = BigInt(/^hierarchical_memory_limit (\d+)$/m.exec(r(`${MEM}/memory.stat`))?.[1] ?? fail("no hierarchical_memory_limit in $MEM/memory.stat"));
  m.root = BigInt(r(`${CGROOT}/memory.limit_in_bytes`)); m.total = k("MemTotal");
  out(`own cgroup: usage ${kib(m.usage)}, max_usage ${kib(m.max_usage)}, limit ${kib(m.limit)}, hierarchical_memory_limit ${kib(m.hier)}`);
  out(`mount root: limit ${kib(m.root)}`); out(`MemTotal ${m.total} kB, MemAvailable ${k("MemAvailable")} kB`);
  return m;
};
const avail = () => Number(sh("df", ["-B1", "--output=avail", RUN]).split("\n")[1]);
const listing = (dir) => {
  out(`$ find ${dir} -printf '%P\\t%y\\t%s\\t%T@\\n' | LC_ALL=C sort | sha256sum`);
  const l = run("find", [dir, "-printf", "%P\t%y\t%s\t%T@\n"]).split("\n").sort(), h = crypto.createHash("sha256").update(l.join("\n") + "\n").digest("hex");
  out(`${h}  -   (${l.length} entries)`); return h;
};
function gradle(log, args) {  // ./gradlew with its log in the run folder; the sampler sums VmRSS every 200 ms
  out(`$ ${GLINE} ./gradlew ${args.join(" ")} > ${log} 2>&1`);
  const fd = openSync(log, "w"), t0 = performance.now(), hwm = new Map(); let peak = 0;
  const tick = () => { let sum = 0; for (const [pid, rss, h] of procs()) { sum += rss; hwm.set(pid, h); } peak = Math.max(peak, sum); };
  const c = spawn("./gradlew", args, { cwd: PRJ, env: GENV, stdio: ["ignore", fd, fd] }), iv = setInterval(tick, 200); live.add(c); tick();
  return new Promise((ok) => c.once("exit", (code, sig) => {
    clearInterval(iv); tick(); live.delete(c); closeSync(fd);
    ok({ code: code ?? sig, ms: performance.now() - t0, peak, hwm: [...hwm.values()].reduce((a, b) => a + b, 0), text: readFileSync(log, "utf8") });
  }));
}

const MIRROR = "https://maven-central.storage-download.googleapis.com/maven2/";
const FILES = {
  "settings.gradle.kts": `// P001-A.S throwaway project (D-195). Maven Central through Google's mirror first (D-158), as P001-A.I's spike.
pluginManagement { repositories { google(); maven("${MIRROR}"); mavenCentral(); gradlePluginPortal() } }
dependencyResolutionManagement {
    repositoriesMode.set(RepositoriesMode.FAIL_ON_PROJECT_REPOS)
    repositories { google(); maven("${MIRROR}"); mavenCentral() }
}
rootProject.name = "tribe-spike-s"
include(":app")
`,
  "build.gradle.kts": `plugins {
    alias(libs.plugins.android.application) apply false
    alias(libs.plugins.kotlin.compose) apply false
    alias(libs.plugins.kotlin.multiplatform) apply false  // Kotlin's Gradle plugin 2.5.0, as in I's build; AGP alone asks 2.2.10, not in I's metadata
}
`,
  "app/build.gradle.kts": `plugins {
    alias(libs.plugins.android.application)
    alias(libs.plugins.kotlin.compose)
}
android {
    namespace = "dev.tribe.spike"  // a placeholder, not the final id (OA-04)
    compileSdk = 37
    compileSdkMinor = 2
    defaultConfig {
        applicationId = "dev.tribe.spike"
        minSdk = 26
        targetSdk = 37
        versionCode = 1
        versionName = "0.0.1-spike"
    }
    buildTypes {
        release {  // P001-A.I's release block as it is
            isMinifyEnabled = true
            isShrinkResources = true
            proguardFiles(getDefaultProguardFile("proguard-android-optimize.txt"))
            signingConfig = signingConfigs.getByName("debug") // spike only, never distributed
        }
    }
    buildFeatures { compose = true }
}
dependencies {
${["platform(libs.compose.bom)", ...["compose.ui", "compose.material3", "activity.compose", "lifecycle.runtime.compose", "media3.exoplayer", "media3.exoplayer.hls", "media3.ui.compose", "kotlinx.coroutines.core"].map((d) => `libs.${d}`)].map((d) => `    implementation(${d})`).join("\n")}
    // Compose's transitive profileinstaller at I's 1.4.1 (I's direct dependency raised it; I's metadata lacks 1.4.0), not a dependency
    constraints { implementation("androidx.profileinstaller:profileinstaller:\${libs.versions.profileinstaller.get()}") }
}
`,
  "app/src/main/AndroidManifest.xml": `<?xml version="1.0" encoding="utf-8"?>
<manifest xmlns:android="http://schemas.android.com/apk/res/android">
    <application android:label="Tribe spike" android:theme="@android:style/Theme.Material.NoActionBar">
        <activity android:name=".MainActivity" android:exported="true">
            <intent-filter>
                <action android:name="android.intent.action.MAIN" />
                <category android:name="android.intent.category.LAUNCHER" />
            </intent-filter>
        </activity>
    </application>
</manifest>
`,
  "app/src/main/kotlin/dev/tribe/spike/MainActivity.kt": `package dev.tribe.spike

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.media3.exoplayer.ExoPlayer

class MainActivity : ComponentActivity() {
    private var player: ExoPlayer? = null

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        player = ExoPlayer.Builder(this).build()
        setContent { MaterialTheme { Text("Tribe spike") } }
    }

    override fun onDestroy() {
        player?.release()
        player = null
        super.onDestroy()
    }
}
`,
  "app/src/main/kotlin/dev/tribe/spike/UnusedProbe.kt": "package dev.tribe.spike\n\n// Nothing references this class: R8 must remove it (R2).\nclass UnusedProbe {\n    fun probe(): String = \"unused\"\n}\n",
};

async function build(label, rows) {
  await part(`R1 to R3 · ${label} build`, async () => {
    ctx();
    if (label !== "cold") { const c = await gradle(join(RUN, `${label}-clean.log`), ["--console=plain", "clean"]); out(`exit ${c.code}`); if (c.code !== 0) fail(`clean: exit ${c.code}; log ${RUN}/${label}-clean.log`); }
    const log = join(RUN, `${label}.log`), b = await gradle(log, ["--console=plain", "--no-build-cache", ":app:bundleRelease"]);
    for (const l of b.text.split("\n")) if (/^> Task :app:(minifyReleaseWithR8|bundleRelease)\b|^BUILD |actionable tasks|Installing|License/.test(l)) out(l);
    out(`wall clock ${(b.ms / 1000).toFixed(1)} s, exit ${b.code}, peak of summed VmRSS ${b.peak} KiB, summed last VmHWM ${b.hwm} KiB`);
    if (b.code !== 0) fail(`${label} build: exit ${b.code}; log ${log}`);
    if (!/^> Task :app:minifyReleaseWithR8$/m.test(b.text)) fail("R2(a): :app:minifyReleaseWithR8 did not execute");
    const g = /BUILD SUCCESSFUL in (?:(\d+)h )?(?:(\d+)m )?(\d+)s/.exec(b.text), a = /\d+ actionable tasks?: (.*)/.exec(b.text)?.[1] ?? "";
    const n = (re, t) => Number(re.exec(t)?.[1] ?? 0);
    rows.push([label, (b.ms / 1000).toFixed(1), g ? (+(g[1] ?? 0)) * 3600 + (+(g[2] ?? 0)) * 60 + +g[3] : "?", n(/(\d+) executed/, a), n(/(\d+) up-to-date/, a), b.peak, b.hwm]);
    ctx();
    const aab = join(PRJ, "app/build/outputs/bundle/release/app-release.aab"), map = join(PRJ, "app/build/outputs/mapping/release/mapping.txt"), dx = join(RUN, `dex-${label}`);
    sh("unzip", ["-l", aab, "base/dex/classes*.dex"]);  // exit 11 when the bundle holds no such dex
    sh("unzip", ["-o", "-d", dx, aab, "base/dex/classes*.dex"]);
    const dexes = readdirSync(join(dx, "base/dex")).map((f) => join(dx, "base/dex", f)), dd = join(SDK, "build-tools/36.0.0/dexdump");
    out(`$ ${line(dd, dexes)}   # its "Class descriptor" lines of UnusedProbe and of MainActivity, counted in the tool`);
    const dump = run(dd, dexes), cnt = (c) => (dump.match(new RegExp(`Class descriptor\\s*: 'Ldev/tribe/spike/${c};'`, "g")) ?? []).length;
    out(`UnusedProbe ${cnt("UnusedProbe")}, MainActivity ${cnt("MainActivity")}`);
    const [lines, bytes] = sh("wc", ["-l", "-c", map]).trim().split(/\s+/).map(Number), use = join(PRJ, "app/build/outputs/mapping/release/usage.txt");
    out(`$ grep -c 'dev\\.tribe\\.spike\\.UnusedProbe\\b' ${map}   # counted in the tool: any line naming the class`);
    const probe = readFileSync(map, "utf8").split("\n").filter((l) => /dev\.tribe\.spike\.UnusedProbe\b/.test(l)).length; out(probe);
    out(`$ grep -cx 'dev\\.tribe\\.spike\\.UnusedProbe' ${use}   # counted in the tool: R8's list of removed code names the whole class`);
    const gone = readFileSync(use, "utf8").split("\n").filter((l) => l.trimEnd() === "dev.tribe.spike.UnusedProbe").length; out(gone);
    const bad = [cnt("UnusedProbe") && "a dex names UnusedProbe", !cnt("MainActivity") && "no dex names MainActivity", !(lines && bytes) && "mapping.txt is empty",
      probe && "a mapping.txt line names UnusedProbe", gone !== 1 && "usage.txt does not list UnusedProbe as removed"].filter(Boolean);
    if (bad.length) fail(`R2(b), R2(c): ${bad.join("; ")}`);
    if (!sh("find", ["app/build", "-name", "UnusedProbe.class", "-not", "-path", "app/build/outputs/*"], { cwd: PRJ })) fail("R2(c): UnusedProbe was not compiled");
    out(`$ keytool -printcert -jarfile ${aab}   # only the Owner line`);
    const owner = run("keytool", ["-printcert", "-jarfile", aab]).split("\n").map((l) => l.trim()).filter((l) => l.startsWith("Owner:"));
    owner.forEach(out); if (!owner.length || owner.some((l) => !/[ ,]CN=Android Debug(,|$)/.test(l))) fail("R1: the bundle is not debug-signed");
    sh("du", ["-sb", GUH]);
  });
}

async function main() {
  if (process.env.NODE_OPTIONS !== undefined) fail("NODE_OPTIONS is set: run the tool with env -u NODE_OPTIONS");
  const commit = run("git", ["rev-parse", "--short", "HEAD"]), st = run("git", ["status", "--porcelain", "-uall"]).split("\n").filter(Boolean);
  out(`# P001-A.S spike at ${commit}${DRY && st.length ? " (tool not committed: dry run)" : ""}; the tool: git show ${commit}:${TOOL}`);
  if (sh("git", ["rev-parse", "--show-toplevel"]) !== WT || realpathSync(fileURLToPath(import.meta.url)) !== join(WT, TOOL)) fail("run the tool from the worktree it measures");
  sh("git", ["status", "--porcelain", "-uall"]);  // the whole tree; under --dry only the tool may differ
  if (st.some((l) => !DRY || l.slice(3) !== TOOL)) fail("the tree is not clean");
  if (!DRY) sh("git", ["cat-file", "-e", `HEAD:${TOOL}`]);  // the tool is committed
  const rows = []; let a0, mem;  // kd0 (module level): the Kotlin daemon folder's names before the first build
  await part(`header: ${new Date().toISOString()}, 1 cold and ${WARM} warm builds${DRY ? ", DRY RUN (output not committed)" : ""}`, async () => {
    sh("mkdir", [RUN]);  // refused if it exists
    sh("mkdir", ["-p", GUH, `${RUN}/uhome`, `${RUN}/jtmp`, `${RUN}/android-user`, `${PRJ}/app/src/main/kotlin/dev/tribe/spike`]);
    sh("nproc", []);
    if ((a0 = avail()) < 8 * 2 ** 30) fail(`Avail ${a0} bytes is under 8 GiB`);
    mem = ctx(); sh("java", ["-version"], { err: true });
  });
  let sums;
  await part("R4 · the SDK: a copy in the run folder", async () => {
    sh("cp", ["-a", join(HOME, "android-sdk"), SDK]);
    sh("grep", ["-H", "^Pkg.Revision=", `${SDK}/platforms/android-37.2/source.properties`, `${SDK}/build-tools/36.0.0/source.properties`]);
    sums = [SDK, join(HOME, "android-sdk")].map(listing); sh("touch", [MARK]); kd0 = new Set(existsSync(KD) ? readdirSync(KD) : []);
  });
  await part("R1 · the project", async () => {
    sh("cp", ["-a", join(I, "gradlew"), join(I, "gradle"), PRJ]);  // the wrapper, libs.versions.toml and verification-metadata.xml, unchanged
    FILES["gradle.properties"] = readFileSync(join(I, "gradle.properties"), "utf8").replace(/^org\.gradle\.jvmargs=.*$/m, `$& ${D}`) + `kotlin.daemon.jvmargs=${D}\nandroid.builder.sdkDownload=false\n`;
    for (const [f, t] of Object.entries(FILES)) writeFileSync(join(PRJ, f), t);
    out(`# written from the tool's text: ${Object.keys(FILES).join(", ")}`);
    sh("wc", ["-l", ...Object.keys(FILES), "gradlew", "gradle/wrapper/gradle-wrapper.properties", "gradle/libs.versions.toml", "gradle/verification-metadata.xml"], { cwd: PRJ });
    const props = (process.env.JAVA_TOOL_OPTIONS ?? "").split(/\s+/).filter((o) => o.startsWith("-D")).map((o) => `systemProp.${o.slice(2)}\n`);
    writeFileSync(PROPS, props.join(""), { mode: 0o600 }); chmodSync(PROPS, 0o600);
    out(`# ${PROPS}: ${props.length} systemProp lines, the -D options of JAVA_TOOL_OPTIONS (Gradle's way through the proxy; never printed; removed at the end)`);
    if (sh("stat", ["-c", "%a", PROPS]) !== "600") fail("the Gradle home's gradle.properties is not mode 600");
  });
  await build("cold", rows);
  for (let i = 1; i <= WARM; i++) await build(`warm${i}`, rows);
  await part("stop", async () => {
    out(`$ ${GLINE} ./gradlew --stop`); out(run("./gradlew", ["--stop"], { env: GENV, cwd: PRJ }));
    const pids = procs().map(([p]) => p); out(`$ kill -TERM ${pids.join(" ")}   # every process whose command line holds the run folder`);
    for (const p of pids) { try { process.kill(p, "SIGTERM"); } catch { /* gone */ } }
    for (let t = 0; t < 50 && procs().length; t++) await sleep(200);
    const left = procs().map(([p]) => p); out(left.length ? `left after 10 s: ${left.join(" ")}` : "none left after 10 s");
    if (left.length) fail("a process outlived SIGTERM");
    sh("rm", [PROPS]);  // the proxy's -D values
  });
  await part("R4 · where the builds wrote", async () => {
    if (sh("find", [...["android-sdk", ".android", ".gradle"].map((d) => join(HOME, d)), "-newer", MARK])) fail("R4: the builds wrote under ~/android-sdk, ~/.android or ~/.gradle");
    out("none newer than the marker under ~/android-sdk, ~/.android, ~/.gradle");
    const other = [".kotlin", ".m2", ".java", ".local/share/kotlin"].map((d) => join(HOME, d)), here = other.filter((d) => existsSync(d));
    out(`absent: ${other.filter((d) => !here.includes(d)).join(" ") || "none"}`);
    out(`$ ${line("find", [...here, "-newer", MARK])}`); const w = here.length ? run("find", [...here, "-newer", MARK]) : ""; if (w) out(w);
    const tf = ["/tmp", "-mindepth", "1", "-maxdepth", "1", "-newer", MARK, "(", ...["kotlin", "gradle", "hsperf", "android"].flatMap((k) => ["-o", "-iname", `*${k}*`]).slice(1), ")", "-printf", "%P\n"];
    out(`$ ${line("find", tf)}`);  // other jobs' temp files can vanish between find's read and its stat: exit 1, tolerated only for that
    const fr = spawnSync("find", tf, { cwd: WT, env: BASE, encoding: "utf8" }), van = (fr.stderr.match(/^find: '[^'\n]*': No such file or directory$/gm) ?? []).length;
    if (!(fr.status === 0 || (fr.status === 1 && van && van === fr.stderr.trim().split("\n").length))) fail(`${line("find", tf)}: exit ${fr.status ?? fr.signal}`);
    const t = fr.stdout.trimEnd(); if (t) out(t);
    if (van) out(`(find exit 1: ${van} entries of /tmp vanished between its read and its stat, each "No such file or directory"; tolerated)`);
    out(`newer than the marker: ${w ? w.split("\n").length : 0} under the other folders, ${t ? t.split("\n").length : 0} names in /tmp`);
    if (listing(SDK) !== sums[0] || listing(join(HOME, "android-sdk")) !== sums[1]) fail("R4: an SDK listing changed during the builds");
  });
  await part("R3 · summary", async () => {
    const cg = Number((mem.limit < mem.hier ? mem.limit : mem.hier) / 1024n), pct = (x) => `${(100 * x).toFixed(1)}%`;  // the header's reading
    const [lim, what] = cg < mem.total ? [cg, "the builds' own cgroup limit"] : [mem.total, "MemTotal (the builds' own cgroup sets no lower limit)"];
    out("label\twall clock s\tGradle s\texecuted\tup-to-date\tpeak of summed VmRSS KiB\tsummed last VmHWM KiB\tpeak of C's headroom\tpeak of the limit");
    rows.forEach((r) => out([...r, pct(r[5] / HEADROOM), pct(r[5] / lim)].join("\t")));
    const top = Math.max(...rows.map((r) => r[5]));
    out(`largest peak ${top} KiB: ${pct(top / HEADROOM)} of C's headroom of ${HEADROOM} KiB (D-221), ${pct(top / lim)} of ${what}, ${lim} KiB (the mount root's limit: ${kib(mem.root)})`);
    out(`Avail at the start ${a0} bytes, at the end ${avail()} bytes`);
  });
}

let kd0 = null;
main().catch(async (e) => {
  try { out(`# STOPPED: ${e.message}`); } catch { process.stdout.write("# STOPPED: a line of output would carry a JVM option variable (not printed)\n"); }
  process.exitCode = 1;
  const mine = () => [...new Set([...[...live].map((c) => c.pid), ...procs().map(([p]) => p)])], pids = mine(), kill = (ps, s) => ps.forEach((p) => { try { process.kill(p, s); } catch { /* gone */ } });
  if (pids.length && existsSync(join(PRJ, "gradlew"))) spawnSync("./gradlew", ["--stop"], { cwd: PRJ, env: GENV, stdio: "ignore", timeout: 60000 });
  kill(pids, "SIGTERM");  // what it started, by pid; a daemon that exits on SIGTERM removes its own run files
  for (let t = 0; t < 50 && mine().length; t++) await sleep(200);
  const left = mine(); kill(left, "SIGKILL"); await sleep(500);
  const kd = kd0 && existsSync(KD) ? readdirSync(KD).filter((f) => !kd0.has(f) && /^kotlin-daemon\..*\.run$/.test(f)).map((f) => join(KD, f)) : [];
  const hs = left.map((p) => join(HSP, String(p))).filter((f) => existsSync(f)), gone = [...kd, ...hs, ...(existsSync(PROPS) ? [PROPS] : [])];
  gone.forEach((f) => rmSync(f, { force: true }));
  out(`# stopped by pid: ./gradlew --stop${pids.length ? "" : " (not needed)"}, SIGTERM to ${pids.join(" ") || "none"}, after 10 s SIGKILL to ${left.join(" ") || "none"}`);
  out(`# removed: ${kd.length} Kotlin daemon run files this run made under ${KD}, ${hs.length} hsperfdata files of killed JVMs, ${gone.includes(PROPS) ? PROPS : "no Gradle home gradle.properties (none left)"}`);
}).finally(() => load("end of run"));
