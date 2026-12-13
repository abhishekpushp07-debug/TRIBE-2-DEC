// P001-A.F throwaway prototype (D-195, D-170): versions, cold starts, memory and the stopped-database answer of the built API.
// Run as root from a new clean worktree of this file's commit, with Node 24 first on PATH:
//   node <wt>/evidence/P001-A.F/spike.mjs <wt> [--dry] > <scratch>/spike.txt
// --dry: 1 start, N=50, 1 build, and a tool that differs from HEAD is allowed (ruling F4); the output is not committed.
import { execFileSync, spawn } from "node:child_process";
import { accessSync, chmodSync, constants, existsSync, mkdtempSync, readFileSync, realpathSync, rmSync } from "node:fs";
import net from "node:net";
import { dirname, join } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { fileURLToPath } from "node:url";

const WT = realpathSync(process.argv[2] ?? "."), DRY = process.argv.includes("--dry");
const STARTS = DRY ? 1 : 10, N = DRY ? 50 : 1000, BUILDS = DRY ? 1 : 10, PORT = 8002, BASE = `http://127.0.0.1:${PORT}`;
const TOOL = "evidence/P001-A.F/spike.mjs", SCR = dirname(WT), UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi;
let PGTMP = null; const live = new Set();
const mask = (s) => { s = String(s).split(SCR).join("<scratch>"); if (PGTMP) s = s.split(PGTMP).join("<pgtmp>"); return s.replace(/127\.0\.0\.1/g, "<loopback>").replace(UUID, "<uuid>"); };
const out = (s) => process.stdout.write(mask(s) + "\n");
const fail = (m) => { throw new Error(m); };
const line = (file, args) => [file, ...args].map((a) => (/^[\w@%+=:,./-]+$/.test(a) ? a : `'${a}'`)).join(" ");
const run = (file, args, env = process.env) => { try { return execFileSync(file, args, { cwd: WT, env, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim(); }
  catch (e) { throw Object.assign(new Error(`${line(file, args)}: exit ${e.status ?? e.signal ?? e.code}`), { status: e.status }); } };  // command and exit code only, never the child's output (F-E2)
const sh = (file, args) => { out(`$ ${line(file, args)}`); return run(file, args); };
const load = (part) => out(`# loadavg ${part}: ${readFileSync("/proc/loadavg", "utf8").split(" ").slice(0, 3).join(" ")}`);
const sec = (ms) => (ms / 1000).toFixed(3);
const median = (xs) => { const s = [...xs].sort((a, b) => a - b), h = s.length >> 1; return s.length % 2 ? s[h] : (s[h - 1] + s[h]) / 2; };
const spread = (name, xs, f = String) => out(`${name}: median ${f(median(xs))}, min ${f(Math.min(...xs))}, max ${f(Math.max(...xs))} (${xs.length} runs)`);
const status = (pid) => { const t = readFileSync(`/proc/${pid}/status`, "utf8"), f = (k) => Number(new RegExp(`^${k}:\\s+(\\d+) kB$`, "m").exec(t)[1]); return [f("VmRSS"), f("VmHWM")]; };
const refused = () => new Promise((r) => { const s = net.connect(PORT, "127.0.0.1"); s.once("connect", () => { s.destroy(); r(false); }); s.once("error", (e) => r(e.code === "ECONNREFUSED")); });
const urlFrom = (file) => (/^PG_APP_USER_URL=(.+)$/m.exec(readFileSync(file, "utf8")) ?? fail(`no app URL in ${file}`))[1].trim();
const bootEnv = (extra) => { const e = { ...process.env, ...extra }; if (!extra) for (const k of ["PGDATA", "PGPORT", "PGAPP_ENV"]) delete e[k]; return e; };
const bootstrap = (args, extra) => { const t0 = performance.now(); run("bash", ["scripts/pg-bootstrap.sh", ...args], bootEnv(extra)); return sec(performance.now() - t0); };
async function health() {
  const r = await fetch(`${BASE}/api/health`, { signal: AbortSignal.timeout(3000) }), text = await r.text();
  let body = {}; try { body = JSON.parse(text); } catch { /* not JSON: counted as unhealthy */ }
  return { status: r.status, type: r.headers.get("content-type"), retry: r.headers.get("retry-after"), body };
}
const healthy = (h) => h.status === 200 && h.body.db === true;
const apiLine = (which) => out(`$ env -i PATH="$PATH" DATABASE_URL="$URL" PORT=${PORT} ${process.execPath} apps/api/dist/src/main.js &   # $URL: the ${which} cluster's app URL, never printed`);
function startApi(url) {
  const env = { PATH: process.env.PATH, DATABASE_URL: url, PORT: String(PORT) };  // no NODE_OPTIONS, NODE_COMPILE_CACHE or test probe (R5)
  const c = spawn(process.execPath, ["apps/api/dist/src/main.js"], { cwd: WT, env, stdio: ["ignore", "pipe", "pipe"] });
  live.add(c); c.logs = []; c.listeningAt = null; let buf = "";
  c.stdout.on("data", (d) => { buf += d; for (let i; (i = buf.indexOf("\n")) >= 0; buf = buf.slice(i + 1)) {
    let j = {}; try { j = JSON.parse(buf.slice(0, i)); } catch { j = { msg: "unparsed" }; }
    c.logs.push(j.code ? `${j.msg}:${j.code}` : String(j.msg)); if (j.msg === "listening" && c.listeningAt === null) c.listeningAt = performance.now();
  } });
  c.stderr.resume(); c.exited = new Promise((r) => c.once("exit", (code) => { live.delete(c); r(code); }));
  return c;
}
async function firstHealthy(c, t0, what) {
  for (let prev = null, gap = 0; ;) {
    if (c.exitCode !== null) fail(`${what}: the API exited ${c.exitCode} before answering (${c.logs.join(",")})`);
    if (performance.now() - t0 > 30000) fail(`${what}: no healthy answer in 30 s`);
    const s = performance.now(); if (prev !== null) gap = Math.max(gap, s - prev); prev = s;  // the largest gap between two tries' starts (F-E3)
    let h = null; try { h = await health(); } catch { await sleep(2); continue; }
    if (!healthy(h)) fail(`${what}: first answer ${h.status}, db ${h.body.db}`);
    return [performance.now(), gap];
  }
}
async function burst(n) { let next = 0, bad = 0; const w = async () => { while (next++ < n) { try { if (!healthy(await health())) bad++; } catch { bad++; } } }; await Promise.all(Array.from({ length: 10 }, w)); return bad; }
async function stop(c, what) {
  process.kill(c.pid, "SIGTERM");
  const code = await Promise.race([c.exited, sleep(5000).then(() => "timeout")]);
  if (code !== 0) fail(`${what}: exit ${code} after SIGTERM, not 0`);
}
const curl = () => { try { return run("curl", ["-si", "--max-time", "5", `${BASE}/api/health`]).replace(/\r/g, ""); } catch (e) { return `curl failed: exit ${e.status}`; } };

async function main() {
  const st = run("git", ["status", "--porcelain"]).split("\n").filter(Boolean);  // the whole tree; under --dry only the tool may differ (F-E1)
  if (st.some((l) => !DRY || l.trim().replace(/^\S+\s+/, "") !== TOOL)) fail("the tree is not clean");
  if (realpathSync(fileURLToPath(import.meta.url)) !== join(WT, TOOL)) fail("run the tool from the worktree it measures");
  const commit = run("git", ["rev-parse", "--short", "HEAD"]), dirty = st.length > 0;
  out(`# P001-A.F spike at ${commit}${dirty ? " (tool not committed: dry run)" : ""}; the tool: git show ${commit}:${TOOL}`);
  out(`# ${new Date().toISOString()}, node ${process.version}, nproc ${run("nproc", [])}, starts ${STARTS}, N ${N}, builds ${BUILDS}${DRY ? ", DRY RUN" : ""}`);
  let w = "writable"; try { accessSync("/proc/sys/vm/drop_caches", constants.W_OK); } catch (e) { w = `not writable (${e.code})`; }
  out(`$ test -w /proc/sys/vm/drop_caches   # read only, never written (R5)\n${w}`);

  out("# R1 · versions"); load("start");
  let t0 = performance.now(); run("npm", ["ci", "--no-audit", "--no-fund"]); out(`$ npm ci --no-audit --no-fund\nexit 0, ${sec(performance.now() - t0)} s`);
  out("component\tinstalled\tpublished\tpublish date\tbehind");
  const behind = (a, b) => { const [x, y] = [a, b].map((v) => v.replace(/^v/, "").split(".").map(Number)); for (const [i, k] of ["major", "minor", "patch"].entries()) if (y[i] !== x[i]) return `${y[i] - x[i]} ${k}`; return "current"; };
  for (const p of ["@nestjs/core", "@nestjs/common", "@nestjs/platform-express", "express", "typescript", "pg"]) {
    const inst = JSON.parse(readFileSync(join(WT, "node_modules", p, "package.json"), "utf8")).version;
    try { const v = JSON.parse(sh("npm", ["view", p, "version", "time", "--json"])); out(`${p}\t${inst}\t${v.version}\t${v.time[v.version].slice(0, 10)}\t${behind(inst, v.version)}`); }
    catch (e) { out(`${p}\t${inst}\tunreachable (exit ${e.status})`); }
  }
  try {
    const idx = JSON.parse(sh("curl", ["-sS", "--max-time", "30", "https://nodejs.org/dist/index.json"]));
    const v24 = idx.find((r) => r.version.startsWith("v24.")), lts = idx.find((r) => r.lts);
    out(`node\t${process.version}\t${v24.version} (latest 24.x)\t${v24.date}\t${behind(process.version, v24.version)}`);
    out(`node\t${process.version}\t${lts.version} (latest LTS, ${lts.lts})\t${lts.date}\t${behind(process.version, lts.version)}`);
  } catch (e) { out(`node\t${process.version}\tunreachable (exit ${e.status ?? "parse"})`); }
  load("end");

  out("# R4 · build: tsc -b --clean, then tsc -b of apps/api (with its three references), peak RSS as ru_maxrss of RUSAGE_CHILDREN, KiB"); load("start");
  const py = "import resource,subprocess,sys; r=subprocess.run(sys.argv[1:],stdout=subprocess.DEVNULL); print(r.returncode, resource.getrusage(resource.RUSAGE_CHILDREN).ru_maxrss)";
  const tsc = [process.execPath, "node_modules/typescript/bin/tsc"], secs = [], peaks = [];
  out("run\tseconds\tpeak KiB");
  for (let i = 1; i <= BUILDS; i++) {
    const build = ["-I", "-c", py, ...tsc, "-b", "apps/api"]; sh(tsc[0], [tsc[1], "-b", "--clean", "apps/api"]); out(`$ ${line("python3", build)}`);
    t0 = performance.now(); const [rc, kib] = run("python3", build).split("\n").at(-1).split(" ").map(Number);
    if (rc !== 0) fail(`build ${i}: tsc exit ${rc}`);
    secs.push((performance.now() - t0) / 1000); peaks.push(kib); out(`${i}\t${secs.at(-1).toFixed(2)}\t${kib}`);
  }
  spread("build seconds", secs, (x) => x.toFixed(2)); spread("build peak KiB", peaks);
  out(`build median peak against C's headroom of 9303008 KiB (D-221): ${(100 * median(peaks) / 9303008).toFixed(2)}%`); load("end");

  out(`# R2, R4, R5 · ${STARTS} cold starts on :${PORT} against the shared cluster. Cold: a new Node process, no compile cache, a new pool, a warm disk cache.`);
  out(`$ bash scripts/pg-bootstrap.sh   # the shared cluster: a no-op when it runs\nexit 0, ${bootstrap([])} s`);
  const shared = urlFrom(join(run("git", ["rev-parse", "--path-format=absolute", "--git-common-dir"]), "..", ".pgdata-app.env"));
  load("start"); out(`sleep after a refused try 2 ms (a setting); N ${N}, 10 at a time; RSS and HWM read by name from /proc/<pid>/status, KiB`);
  out(`$ GET ${BASE}/api/health   # one try before the first spawn, so fetch's lazy load is not inside a run\n${await health().then((h) => `status ${h.status}`, (e) => `failed: ${e.cause?.code ?? e.name}`)}`);
  out("run\tto listening s\tto healthy s\tlargest gap ms\trss start\thwm start\trss N\thwm N\trss 2N\thwm 2N");
  const rows = [], gaps = [];
  for (let i = 1; i <= STARTS; i++) {
    if (!(await refused())) fail(`run ${i}: :${PORT} did not refuse a connection before the spawn`);
    apiLine("shared"); const t = performance.now(), c = startApi(shared), [ok, gap] = await firstHealthy(c, t, `run ${i}`);
    if (c.listeningAt === null || c.listeningAt > ok || c.exitCode !== null) fail(`run ${i}: the answer did not come from the spawned API`);
    const r0 = status(c.pid); if (await burst(N)) fail(`run ${i}: an answer in the first N was not 200 with db true`);
    const r1 = status(c.pid); if (await burst(N)) fail(`run ${i}: an answer in the second N was not 200 with db true`);
    const r2 = status(c.pid); await stop(c, `run ${i}`);
    rows.push([(c.listeningAt - t) / 1000, (ok - t) / 1000, ...r0, ...r1, ...r2]); gaps.push(gap); out([i, sec(c.listeningAt - t), sec(ok - t), gap.toFixed(2), ...r0, ...r1, ...r2].join("\t"));
  }
  ["to listening s", "to healthy s", "rss start", "hwm start", "rss N", "hwm N", "rss 2N", "hwm 2N"].forEach((k, j) => spread(k, rows.map((r) => r[j]), j < 2 ? (x) => x.toFixed(3) : String));
  out(`resolution of to healthy: the largest gap between the starts of two health tries, ${Math.max(...gaps).toFixed(2)} ms at most over the runs`);
  const [mN, m2N] = [4, 6].map((j) => median(rows.map((r) => r[j])));
  out(`rss 2N minus rss N at the medians: ${m2N - mN} KiB (${(100 * (m2N - mN) / mN).toFixed(1)}%)${m2N - mN > 0.05 * mN ? ", still growing" : ""}`); load("end");

  out("# R3 · PostgreSQL stopped: a private throwaway 18 cluster as E's restarts made it; the shared cluster never stops"); load("start");
  PGTMP = mkdtempSync("/var/tmp/p001-f-"); chmodSync(PGTMP, 0o755);
  const port = await new Promise((r) => { const s = net.createServer().listen(0, "127.0.0.1", () => { const p = s.address().port; s.close(() => r(p)); }); });
  const priv = { PGDATA: join(PGTMP, "data"), PGPORT: String(port), PGAPP_ENV: join(PGTMP, ".pgdata-app.env") };
  out(`$ PGDATA=<pgtmp>/data PGPORT=<free port> bash scripts/pg-bootstrap.sh\nexit 0, ${bootstrap([], priv)} s`);
  if (!(await refused())) fail(`R3: :${PORT} did not refuse a connection before the spawn`);
  apiLine("private"); const t = performance.now(), c = startApi(urlFrom(priv.PGAPP_ENV)); await firstHealthy(c, t, "R3");
  out(`$ curl -si ${BASE}/api/health   # database up\n${curl()}`);
  out(`$ PGDATA=<pgtmp>/data PGPORT=<free port> bash scripts/pg-bootstrap.sh stop\nexit 0, ${bootstrap(["stop"], priv)} s`);
  for (let k = 1; k <= 3; k++) {
    out(`$ GET ${BASE}/api/health`); const s = performance.now(), h = await health(), b = h.body;
    out(`stopped ${k}: status ${h.status}, content-type ${h.type}, retry-after ${h.retry}, keys ${Object.keys(h.body).sort().join(",")}, code ${h.body.code}, ${(performance.now() - s).toFixed(1)} ms`);
    if (h.status !== 503 || h.retry !== "5" || b.code !== "DB_UNAVAILABLE" || b.status !== 503 || !["type", "title", "correlationId"].every((x) => typeof b[x] === "string" && b[x] !== "") || !/^application\/problem\+json/.test(h.type ?? "")) fail(`R3: answer ${k} is not the problem response`);
  }
  out(`$ curl -si ${BASE}/api/health   # database stopped\n${curl()}`);
  if (c.exitCode !== null || !existsSync(`/proc/${c.pid}`)) fail("R3: the API died while the database was stopped");
  out(`$ PGDATA=<pgtmp>/data PGPORT=<free port> bash scripts/pg-bootstrap.sh   # start again\nexit 0, ${bootstrap([], priv)} s`);
  const back = performance.now(); let up = false;
  while (!up && performance.now() - back < 10000) { try { up = healthy(await health()); } catch { /* not yet */ } if (!up) await sleep(50); }
  if (!up || c.exitCode !== null) fail("R3: the same API did not answer 200 with db true within 10 s of the restart");
  out(`same pid alive throughout: yes; healthy again after ${sec(performance.now() - back)} s; db_idle_error lines: ${c.logs.filter((l) => l.startsWith("db_idle_error")).length}`);
  await stop(c, "R3"); out(`SIGTERM: exit 0; API log lines other than request: ${c.logs.filter((l) => l !== "request").join(", ")}`); load("end");
}

main().catch((e) => { out(`# STOPPED: ${e.message}`); process.exitCode = 1; }).finally(async () => {
  for (const c of live) { try { process.kill(c.pid, "SIGKILL"); } catch { /* gone */ } }
  if (PGTMP) { try { bootstrap(["stop"], { PGDATA: join(PGTMP, "data"), PGAPP_ENV: join(PGTMP, ".pgdata-app.env") }); } catch { /* not running */ } rmSync(PGTMP, { recursive: true, force: true }); out("# private cluster stopped and removed"); }
  load("end of run");
});
