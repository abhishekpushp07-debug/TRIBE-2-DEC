// P001-A.E R2 to R6 (D-201): scripts/pg-bootstrap.sh and scripts/test-db.sh on PostgreSQL 18, as root, with 18 installed.
// Each test has its own folder under /var/tmp (the postgres user can reach it; it cannot reach the scratch folder), its own
// free port, data dir and env file (the bootstrap puts the env file beside the data dir), and a PATH whose first folder holds
// apt-get, apt, curl and wget stubs that log their call and fail: no test can install or fetch anything. A test stops only
// its own cluster and kills only the pids it read from its own postmaster.pid and /proc, never by pattern.
//   node --test --test-concurrency=1 scripts/test/pg/p001-pg-restart.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { chmodSync, copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { createServer } from "node:net";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../../..", import.meta.url));
const BIN = "/usr/lib/postgresql/18/bin";
const sleep = (ms) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
const freePort = () => new Promise((ok) => { const s = createServer().listen(0, "127.0.0.1", () => { const { port } = s.address(); s.close(() => ok(port)); }); });
const masked = (s) => s.replace(/(postgresql:\/\/[^:\s]+:)[^@\s]+@/g, "$1***@");  // no password in a failure message

async function world({ reachable = true } = {}) {
  const d = mkdtempSync("/var/tmp/p001-e-");
  if (reachable) chmodSync(d, 0o755);
  const stubs = join(d, "stubs"), calls = join(d, "calls.log");
  mkdirSync(stubs); writeFileSync(calls, "");
  for (const name of ["apt-get", "apt", "curl", "wget"]) {
    writeFileSync(join(stubs, name), `#!/bin/sh\necho "${name} $*" >> "${calls}"\nexit 1\n`); chmodSync(join(stubs, name), 0o755);
  }
  const data = join(d, "data"), port = await freePort();
  const env = { PATH: `${stubs}:/usr/sbin:/usr/bin:/sbin:/bin`, PGDATA: data, PGPORT: String(port), LANG: "C" };
  const run = (script, args = [], extra = {}) => {
    const r = spawnSync("bash", [join(root, "scripts", script), ...args], { cwd: root, encoding: "utf8", env: { ...env, ...extra } });
    return { status: r.status, out: r.stdout + r.stderr };
  };
  const sql = (q, db = "tribe_dev") => {
    const r = spawnSync("runuser", ["-u", "postgres", "--", `${BIN}/psql`, "-h", join(data, "run"), "-p", String(port), "-U", "postgres", "-d", db,
      "-qAt", "-v", "ON_ERROR_STOP=1", "-F", "|", "-c", q], { encoding: "utf8" });
    assert.equal(r.status, 0, `psql ${q}: ${r.stderr}`);
    return r.stdout.trim();
  };
  const running = () => spawnSync("runuser", ["-u", "postgres", "--", `${BIN}/pg_ctl`, "-D", data, "status"]).status === 0;
  const pmPid = () => Number(readFileSync(join(data, "postmaster.pid"), "utf8").split("\n")[0]);
  const envFile = join(d, ".pgdata-app.env");
  const close = () => {
    if (existsSync(join(data, "postmaster.pid")) && running()) spawnSync("runuser", ["-u", "postgres", "--", `${BIN}/pg_ctl`, "-D", data, "-m", "immediate", "-w", "stop"]);
    const log = readFileSync(calls, "utf8");
    rmSync(d, { recursive: true, force: true });
    return log;
  };
  return { d, data, port, env, run, boot: (...a) => run("pg-bootstrap.sh", a), sql, running, pmPid, envFile, close };
}

// A pid is gone when /proc has no entry for it. A zombie is not gone: pg_ctl and postgres take it for a running postmaster,
// and this container's PID 1 reaps one about 1.5 s after the kill (measured, evidence/P001-A.E/restarts.txt).
const alive = (pid) => existsSync(`/proc/${pid}`);
const children = (pid) => readdirSync("/proc").filter((p) => /^\d+$/.test(p)).filter((p) => {
  try { return Number(readFileSync(`/proc/${p}/stat`, "utf8").replace(/^.*\) /, "").split(" ")[1]) === pid; } catch { return false; }
}).map(Number);
function waitGone(pids) {
  for (let i = 0; i < 400 && pids.some(alive); i++) sleep(50);
  assert.deepEqual(pids.filter(alive), [], "processes still alive after 20 s");
}

// test-db.sh's template step: a node stub, first on the test's PATH, logs its arguments and PGAPP_ENV
function stubNode(w) {
  const log = join(w.d, "node.log");
  writeFileSync(join(w.d, "stubs", "node"), `#!/bin/sh\necho "node $* PGAPP_ENV=$PGAPP_ENV" >> "${log}"\n`);
  chmodSync(join(w.d, "stubs", "node"), 0o755);
  return log;
}
const KEYS = [["PG_APP_USER_URL", "app_user"], ["PG_APP_WORKER_URL", "app_worker"], ["PG_MIGRATOR_URL", "owner_migrator"], ["PG_TEST_PROVISIONER_URL", "test_provisioner"]];

const urls = (file) => Object.fromEntries(readFileSync(file, "utf8").split("\n").filter((l) => l.includes("=")).map((l) => [l.slice(0, l.indexOf("=")), l.slice(l.indexOf("=") + 1)]));
const loginAs = (url) => spawnSync(`${BIN}/psql`, [url, "-qAt", "-c", "select current_user"], { encoding: "utf8", env: { PATH: "/usr/bin:/bin" } }).stdout.trim();
const major = (w) => Math.floor(Number(w.sql("show server_version_num")) / 10000);

// K1 to K3: a committed row written before the restart is read after the bootstrap, on 18. With down false, the bootstrap
// runs at once, while a killed postmaster may still be a zombie that pg_ctl takes for a running server (ruling E6).
function restart(kill, down = true) {
  return async () => {
    const w = await world();
    try {
      let r = w.boot();
      assert.equal(r.status, 0, masked(r.out));
      w.sql("create table e_probe (i int); insert into e_probe values (7)");
      const before = w.sql("select pg_postmaster_start_time()");
      kill(w);
      if (down) assert.equal(w.running(), false, "the server still runs after the restart's first half");
      r = w.boot();
      assert.equal(r.status, 0, masked(r.out));
      assert.deepEqual({ row: w.sql("select count(*) from e_probe where i = 7"), major: major(w), newStart: w.sql("select pg_postmaster_start_time()") !== before },
        { row: "1", major: 18, newStart: true });
    } finally { assert.equal(w.close(), "", "an apt, curl or wget stub was called"); }
  };
}

test("E2 bootstrap: an empty data dir and no env file become a running 18 with the roles, the database and an env file of mode 600, and no password in the output", async () => {
  const w = await world();
  try {
    const r = w.boot();
    assert.equal(r.status, 0, masked(r.out));
    const env = urls(w.envFile);
    assert.deepEqual(Object.keys(env).sort(), ["PG_APP_USER_URL", "PG_APP_WORKER_URL", "PG_MIGRATOR_URL"]);
    for (const url of Object.values(env)) assert.ok(!r.out.includes(url.replace(/^postgresql:\/\/[^:]+:([^@]+)@.*$/, "$1")), "a password appears in the bootstrap's output");
    assert.equal(statSync(w.envFile).mode & 0o777, 0o600);
    assert.equal(major(w), 18);
    assert.equal(w.sql("show listen_addresses"), "127.0.0.1");
    assert.match(w.sql("show shared_preload_libraries"), /pg_stat_statements/);
    assert.equal(w.sql("select count(*) from pg_extension where extname = 'pg_stat_statements'"), "1");
    assert.equal(w.sql("select pg_get_userbyid(datdba) from pg_database where datname = 'tribe_dev'"), "owner_migrator");
    assert.equal(w.sql("select string_agg(format('%s %s %s %s', rolname, rolcanlogin, rolsuper, rolbypassrls), ', ' order by rolname) from pg_roles where rolname !~ '^(pg_|postgres$)'"),
      "app_guest f f f, app_staff f f f, app_user t f f, app_worker t f f, auth_admin f f f, epoch_admin f f f, owner_migrator t f f");
    for (const [key, role] of [["PG_MIGRATOR_URL", "owner_migrator"], ["PG_APP_USER_URL", "app_user"], ["PG_APP_WORKER_URL", "app_worker"]]) {
      assert.ok(env[key].includes(`@127.0.0.1:${w.port}/tribe_dev`), `${key} names another host, port or database`);
      assert.equal(loginAs(env[key]), role, `${key} does not log in`);
    }
  } finally { assert.equal(w.close(), "", "an apt, curl or wget stub was called"); }
});

test("E3 bootstrap: a second run changes nothing", async () => {
  const w = await world();
  try {
    let r = w.boot();
    assert.equal(r.status, 0, masked(r.out));
    const state = () => ({
      env: readFileSync(w.envFile, "utf8"),
      conf: readFileSync(join(w.data, "postgresql.conf"), "utf8"),
      hba: readFileSync(join(w.data, "pg_hba.conf"), "utf8"),
      started: w.sql("select pg_postmaster_start_time()"),
      roles: w.sql("select string_agg(format('%s %s %s %s %s %s %s %s', rolname, rolsuper, rolinherit, rolcreaterole, rolcreatedb, rolcanlogin, rolbypassrls, rolconfig), ', ' order by rolname) from pg_roles"),
      members: w.sql("select string_agg(format('%s>%s', pg_get_userbyid(roleid), pg_get_userbyid(member)), ', ' order by 1) from pg_auth_members"),
      databases: w.sql("select string_agg(format('%s %s', datname, pg_get_userbyid(datdba)), ', ' order by datname) from pg_database"),
      extensions: w.sql("select string_agg(extname, ', ' order by extname) from pg_extension"),
    });
    const first = state();
    r = w.boot();
    assert.equal(r.status, 0, masked(r.out));
    const second = state();
    assert.ok(first.env === second.env, "the env file changed");
    assert.deepEqual({ ...second, env: "" }, { ...first, env: "" });
  } finally { assert.equal(w.close(), "", "an apt, curl or wget stub was called"); }
});

test("E4 bootstrap: after a fast stop it comes back with the committed row", restart((w) => {
  const r = w.boot("stop");
  assert.equal(r.status, 0, masked(r.out));
}));

test("E5 bootstrap: after the postmaster is killed it comes back with the committed row", restart((w) => {
  const pm = w.pmPid();
  process.kill(pm, "SIGKILL");
  waitGone([pm]);
}));

test("E6 bootstrap: after every server process is killed at once it comes back with the committed row", restart((w) => {
  const pm = w.pmPid(), all = [pm, ...children(pm)];
  assert.ok(all.length > 1, "the postmaster has no children");
  // a child may end between the listing and the signal (ESRCH); every pid listed gets SIGKILL, even if a SIGSTOP fails
  const each = (sig) => { for (const pid of all) try { process.kill(pid, sig); } catch (e) { if (e.code !== "ESRCH") throw e; } };
  try { each("SIGSTOP"); } finally { each("SIGKILL"); }
  waitGone(all);
}));

test("E7 bootstrap: with no 18 binaries, or a data dir the postgres user cannot reach, it exits non-zero, names the fix and calls no apt", async () => {
  const w = await world();
  try {
    mkdirSync(join(w.d, "empty"));
    const r = w.run("pg-bootstrap.sh", [], { PGBIN: join(w.d, "empty") });
    assert.notEqual(r.status, 0, masked(r.out));
    assert.match(r.out, /scripts\/pg-install\.sh/);
  } finally { assert.equal(w.close(), "", "an apt, curl or wget stub was called"); }
  const u = await world({ reachable: false });
  try {
    const r = u.boot();
    assert.notEqual(r.status, 0, masked(r.out));
    assert.match(r.out, /PGDATA/);
  } finally { assert.equal(u.close(), "", "an apt, curl or wget stub was called"); }
});

test("E8 test-db: on the bootstrap's data dir and port it adds test_provisioner once, writes its URL with that port and hands the env file to the template step", async () => {
  const w = await world();
  try {
    let r = w.boot();
    assert.equal(r.status, 0, masked(r.out));
    const nodeLog = stubNode(w);
    r = w.run("test-db.sh");
    assert.equal(r.status, 0, masked(r.out));
    const once = readFileSync(w.envFile, "utf8");
    r = w.run("test-db.sh");
    assert.equal(r.status, 0, masked(r.out));
    assert.ok(readFileSync(w.envFile, "utf8") === once, "the second run changed the env file");
    const url = urls(w.envFile).PG_TEST_PROVISIONER_URL ?? "";
    assert.equal(once.split("\n").filter((l) => l.startsWith("PG_TEST_PROVISIONER_URL=")).length, 1);
    assert.ok(url.includes(`@127.0.0.1:${w.port}/postgres`), "the provisioner's URL names another host, port or database");
    assert.equal(loginAs(url), "test_provisioner");
    assert.equal(statSync(w.envFile).mode & 0o777, 0o600);
    assert.equal(w.sql("select format('%s %s %s %s', rolcanlogin, rolcreatedb, rolsuper, rolbypassrls) from pg_roles where rolname = 'test_provisioner'"), "t t f f");
    assert.deepEqual(readFileSync(nodeLog, "utf8").trim().split("\n"), Array(2).fill(`node db/testdb.mjs template PGAPP_ENV=${w.envFile}`));
  } finally { assert.equal(w.close(), "", "an apt, curl or wget stub was called"); }
});

test("E9 bootstrap: run at once after the postmaster is killed, it waits for the zombie to be reaped and comes back with the committed row", restart((w) => {
  process.kill(w.pmPid(), "SIGKILL");
}, false));

test("E10 bootstrap: a postmaster pid that stays a zombie stops it non-zero within 15 s, naming the zombie", async () => {
  const w = await world();
  // a zombie owned by postgres, as a killed postmaster is: its parent (this sleep, started here) never reaps it
  const parent = spawn("setpriv", ["--reuid=postgres", "--regid=postgres", "--clear-groups", "bash", "-c", "sleep 0 & echo $!; exec sleep 120"], { stdio: ["ignore", "pipe", "ignore"] });
  try {
    const zombie = Number(await new Promise((ok) => parent.stdout.once("data", (b) => ok(String(b).trim()))));
    for (let i = 0; i < 250 && !/^\d+ \(.*\) Z /.test(readFileSync(`/proc/${zombie}/stat`, "utf8")); i++) sleep(20);
    let r = w.boot();
    assert.equal(r.status, 0, masked(r.out));
    r = w.boot("stop");
    assert.equal(r.status, 0, masked(r.out));
    writeFileSync(join(w.data, "postmaster.pid"), `${zombie}\n${w.data}\n`);
    const t0 = Date.now();
    r = w.boot();
    const took = Date.now() - t0;
    assert.notEqual(r.status, 0, "the bootstrap went on over a zombie postmaster");
    assert.ok(took < 15000, `it took ${took} ms`);
    assert.match(r.out, /zombie/);
  } finally {
    parent.kill("SIGKILL");
    rmSync(join(w.data, "postmaster.pid"), { force: true });
    assert.equal(w.close(), "", "an apt, curl or wget stub was called");
  }
});

test("E13 bootstrap and test-db: after the data dir is lost and the env file kept, a run makes every URL log in again", async () => {
  const w = await world();
  try {
    stubNode(w);
    for (const [script, args] of [["pg-bootstrap.sh", []], ["test-db.sh", []], ["pg-bootstrap.sh", ["stop"]]]) {
      const r = w.run(script, args);
      assert.equal(r.status, 0, masked(r.out));
    }
    rmSync(w.data, { recursive: true, force: true });  // K5: the data dir is lost, the env file beside it is kept
    for (const script of ["pg-bootstrap.sh", "test-db.sh"]) {
      const r = w.run(script);
      assert.equal(r.status, 0, masked(r.out));
    }
    const env = urls(w.envFile);
    assert.deepEqual(Object.keys(env).sort(), KEYS.map(([k]) => k));
    for (const [key, role] of KEYS) assert.equal(loginAs(env[key]), role, `${key} does not log in`);
    assert.equal(statSync(w.envFile).mode & 0o777, 0o600);
  } finally { assert.equal(w.close(), "", "an apt, curl or wget stub was called"); }
});

test("E14 bootstrap, test-db and the secret scan, run from a second worktree, use the main checkout's data dir and env file", async () => {
  const w = await world();
  const main = join(w.d, "main"), wt = join(w.d, "wt");
  const git = (...a) => assert.equal(spawnSync("git", a, { encoding: "utf8" }).status, 0, `git ${a.join(" ")}`);
  try {
    mkdirSync(join(main, "scripts"), { recursive: true });
    chmodSync(main, 0o755);
    for (const f of ["pg-bootstrap.sh", "test-db.sh", "secret-scan.sh"]) copyFileSync(join(root, "scripts", f), join(main, "scripts", f));
    git("init", "-q", main);
    git("-C", main, "add", "scripts");
    git("-C", main, "-c", "user.name=e", "-c", "user.email=e@localhost", "commit", "-q", "-m", "the three scripts");
    git("-C", main, "worktree", "add", "-q", wt);
    const nodeLog = stubNode(w);
    const env = { PATH: w.env.PATH, PGPORT: w.env.PGPORT, LANG: "C" };  // no PGDATA, no PGAPP_ENV: the defaults
    const run = (s) => { const r = spawnSync("bash", [join(wt, "scripts", s)], { cwd: wt, encoding: "utf8", env }); return { status: r.status, out: r.stdout + r.stderr }; };
    for (const s of ["pg-bootstrap.sh", "test-db.sh"]) { const r = run(s); assert.equal(r.status, 0, masked(r.out)); }
    const scan = run("secret-scan.sh");
    assert.deepEqual({ data: existsSync(join(main, ".pgdata", "PG_VERSION")), env: existsSync(join(main, ".pgdata-app.env")), wtData: existsSync(join(wt, ".pgdata")), wtEnv: existsSync(join(wt, ".pgdata-app.env")) },
      { data: true, env: true, wtData: false, wtEnv: false });
    assert.equal(readFileSync(nodeLog, "utf8").trim(), `node db/testdb.mjs template PGAPP_ENV=${join(main, ".pgdata-app.env")}`);
    assert.match(scan.out, /^role passwords: 4 of 4 checked$/m);
  } finally {
    if (existsSync(join(main, ".pgdata", "postmaster.pid"))) spawnSync("runuser", ["-u", "postgres", "--", `${BIN}/pg_ctl`, "-D", join(main, ".pgdata"), "-m", "immediate", "-w", "stop"]);
    assert.equal(w.close(), "", "an apt, curl or wget stub was called");
  }
});

test("E15 bootstrap: two runs started together both exit 0 and the committed row is kept", async () => {
  const w = await world();
  const one = () => new Promise((ok) => {
    const c = spawn("bash", [join(root, "scripts/pg-bootstrap.sh")], { cwd: root, env: w.env });
    let out = "";
    c.stdout.on("data", (b) => { out += b; }); c.stderr.on("data", (b) => { out += b; });
    c.on("close", (status) => ok({ status, out }));
  });
  const together = async (what) => {
    const both = await Promise.all([one(), one()]);
    assert.deepEqual(both.map((x) => x.status), [0, 0], `${what}: ${masked(both.map((x) => x.out).join("\n"))}`);
  };
  try {
    await together("a new data dir");
    w.sql("create table e_probe (i int); insert into e_probe values (7)");
    for (const round of [1, 2, 3]) {
      const r = w.boot("stop");
      assert.equal(r.status, 0, masked(r.out));
      await together(`a stopped server, round ${round}`);
    }
    assert.equal(w.sql("select count(*) from e_probe where i = 7"), "1");
  } finally { assert.equal(w.close(), "", "an apt, curl or wget stub was called"); }
});
