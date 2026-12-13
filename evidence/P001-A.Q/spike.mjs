// P001-A.Q throwaway prototype (D-195, D-170): the cost of hashing a PIN here, R1 to R4 of specs/P001-A.Q/spec.md.
// Run from a new clean worktree of this file's commit, with Node 24.7 or later first on PATH and no other heavy job running:
//   node <wt>/evidence/P001-A.Q/spike.mjs <wt> [--dry] > <scratch>/spike.txt
// --dry: 2 runs per series, and a tool that differs from HEAD is allowed; the output is not committed.
// Each series runs in a new child of the same node (--series <name>, only PATH in its environment). A child exits 3 when the
// limiter's largest number in flight is not 2, 4 on a wrong check answer, 5 on a failed or non-loopback lookup.
import { execFileSync, spawn } from "node:child_process";
import crypto from "node:crypto";
import dns from "node:dns";
import { readFileSync, realpathSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ARGS = process.argv.slice(2), DRY = ARGS.includes("--dry"), SI = ARGS.indexOf("--series"), SERIES = SI < 0 ? null : ARGS[SI + 1];
const RUNS = DRY ? 2 : 10, CAP = 2, N = 64, TOOL = "evidence/P001-A.Q/spike.mjs", SELF = realpathSync(fileURLToPath(import.meta.url));
const A2 = { memory: 19456, passes: 2, parallelism: 1, tagLength: 32 }, SC = { N: 2 ** 17, r: 8, p: 1, maxmem: 2 ** 28 };
const median = (xs) => { const s = [...xs].sort((a, b) => a - b), h = s.length >> 1; return s.length % 2 ? s[h] : (s[h - 1] + s[h]) / 2; };

// The child: one series. Its pepper, PINs, nonces, salts and hashes stay in memory; only times and counts are printed.
const pin = (i) => String(i).padStart(6, "0");  // test PINs from a counter
const timed = (f) => new Promise((ok, no) => { const t0 = performance.now(); f((e, ...r) => (e ? no(e) : ok([performance.now() - t0, ...r]))); });
const hash = (secret, message, nonce = crypto.randomBytes(16)) => (cb) => crypto.argon2("argon2id", { ...A2, message, nonce, secret }, cb);
function limiter() {  // a counter and a FIFO array: at most CAP hashes run, the rest wait
  let n = 0, max = 0; const q = [];
  const next = () => { while (n < CAP && q.length) { n++; max = Math.max(max, n); q.shift()(); } };
  return { max: () => max, run: (f) => new Promise((ok, no) => { q.push(() => f((e, r) => { n--; next(); e ? no(e) : ok(r); })); next(); }) };
}
async function series(name) {
  const pepper = crypto.randomBytes(32), rows = [], say = (s) => process.stdout.write(s + "\n"), ms = (x) => x.toFixed(2);
  if (name === "argon2id" || name === "scrypt") {
    say("run\tms");
    for (let i = 1; i <= RUNS; i++) {
      const salt = crypto.randomBytes(16), pre = (cb) => crypto.scrypt(crypto.createHmac("sha256", pepper).update(pin(i)).digest(), salt, 32, SC, cb);
      const [t] = await timed(name === "scrypt" ? pre : hash(pepper, pin(i))); rows.push(t); say(`${i}\t${ms(t)}`);
    }
  } else if (name === "checks") {
    const nonce = crypto.randomBytes(16), [, stored] = await timed(hash(pepper, pin(1), nonce));  // the stored hash, before the first run
    say("run\tseconds\tchecks a second\tlargest in flight\twrong answers");
    for (let i = 1; i <= RUNS; i++) {
      const lim = limiter(), t0 = performance.now(), right = (j) => j < N / 2;
      const answers = await Promise.all(Array.from({ length: N }, (_, j) => lim.run(hash(pepper, pin(right(j) ? 1 : 2 + j), nonce)).then((k) => crypto.timingSafeEqual(k, stored) === right(j))));
      const s = (performance.now() - t0) / 1000, wrong = answers.filter((a) => !a).length;
      rows.push(N / s); say(`${i}\t${s.toFixed(3)}\t${(N / s).toFixed(1)}\t${lim.max()}\t${wrong}`);
      if (lim.max() !== 2) process.exit(3);
      if (wrong) process.exit(4);
    }
  } else {  // idle, nocap, cap
    say("run\tlookup ms");
    for (let i = 1; i <= RUNS; i++) {
      const lim = limiter(), work = name === "idle" ? [] : Array.from({ length: N }, (_, j) => (name === "cap" ? lim.run : timed)(hash(pepper, pin(1000 + j))));
      let t, addr; try { [t, addr] = await timed((cb) => dns.lookup("localhost", cb)); } catch { process.exit(5); }
      if (!/^(127\.|::1$)/.test(addr)) process.exit(5);
      await Promise.all(work);
      if (name === "cap" && lim.max() !== 2) process.exit(3);
      rows.push(t); say(`${i}\t${ms(t)}`);
    }
  }
  const f = name === "checks" ? (x) => x.toFixed(1) : ms, unit = name === "checks" ? "checks a second" : "ms";
  say(`${name}: median ${f(median(rows))}, min ${f(Math.min(...rows))}, max ${f(Math.max(...rows))} ${unit} (${rows.length} runs); first run ${f(rows[0])}`);
}

// The parent: the guards, the header, one child per series, the masks.
const WT = SERIES ? "" : realpathSync(process.argv[2] ?? "."), SCR = dirname(WT), live = new Set();
const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi, LOOP = /127\.0\.0\.1|(?<![\w:])::1(?![\w:])/g;
const mask = (s) => String(s).split(SCR).join("<scratch>").replace(LOOP, "<loopback>").replace(UUID, "<uuid>");
const out = (s) => process.stdout.write(mask(s) + "\n");
const fail = (m) => { throw new Error(m); };
const line = (file, args) => [file, ...args].map((a) => (/^[\w@%+=:,./-]+$/.test(a) ? a : `'${a}'`)).join(" ");
const run = (file, args) => { try { return execFileSync(file, args, { cwd: WT, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trimEnd(); }
  catch (e) { throw new Error(`${line(file, args)}: exit ${e.status ?? e.signal ?? e.code}`); } };  // command and exit code only
const sh = (file, args) => { out(`$ ${line(file, args)}`); const r = run(file, args); if (r) out(r); return r; };
const load = (part) => out(`# loadavg ${part}: ${readFileSync("/proc/loadavg", "utf8").trim()}`);
function child(name) {
  const args = [SELF, "--series", name, ...(DRY ? ["--dry"] : [])], cmd = `env -i PATH="$PATH" ${line(process.execPath, args)}`;
  out(`$ ${cmd}`); load(`${name} start`);
  return new Promise((ok, no) => {
    const c = spawn(process.execPath, args, { cwd: WT, env: { PATH: process.env.PATH }, stdio: ["ignore", "pipe", "ignore"] });
    let buf = ""; live.add(c); c.stdout.on("data", (d) => (buf += d));
    const timer = setTimeout(() => no(new Error(`${cmd}: no exit in 300 s`)), 300000);
    c.once("close", (code, sig) => { live.delete(c); clearTimeout(timer); code === 0 ? ok(buf) : no(new Error(`${cmd}: exit ${code ?? sig}`)); });
  }).then((rows) => { out(rows.trimEnd()); load(`${name} end`); });  // a failed child's rows are never printed
}
async function main() {
  const commit = run("git", ["rev-parse", "--short", "HEAD"]);
  out(`# P001-A.Q spike at ${commit}; the tool: git show ${commit}:${TOOL}`);
  out(`$ git rev-parse --short HEAD\n${commit}`);
  if (sh("git", ["rev-parse", "--show-toplevel"]) !== WT || SELF !== join(WT, TOOL)) fail("run the tool from the worktree it measures");
  const st = sh("git", ["status", "--porcelain", "-uall"]).split("\n").filter(Boolean);  // the whole tree; under --dry only the tool may differ
  if (st.some((l) => !DRY || l.trim().replace(/^\S+\s+/, "") !== TOOL)) fail("the tree is not clean");
  if (process.env.UV_THREADPOOL_SIZE !== undefined || process.env.NODE_OPTIONS !== undefined) fail("UV_THREADPOOL_SIZE or NODE_OPTIONS is set");
  if (typeof crypto.argon2 !== "function") fail("this node has no crypto.argon2");
  out(`# ${new Date().toISOString()}, ${RUNS} runs per series${DRY ? ", DRY RUN (output not committed)" : ""}`);
  sh(process.execPath, ["--version"]); sh("nproc", []); sh("grep", ["-m1", "model name", "/proc/cpuinfo"]);
  out("UV_THREADPOOL_SIZE: unset (Node's default)"); load("start");
  out("# R1 · time per hash, one at a time, from the call to its callback. argon2id: memory 19456 KiB, passes 2, parallelism 1, 16-byte nonce,");
  out("# 32-byte tag, a 32-byte pepper as secret. scrypt: N=2^17, r=8, p=1, maxmem 256 MiB, 16-byte salt, 32-byte key, input HMAC-SHA-256 of the PIN under the pepper");
  await child("argon2id"); await child("scrypt");
  out(`# R2 · PIN checks a second: ${N} argon2id checks at once (half right, half wrong PINs) through the limiter, at most ${CAP} in flight`);
  await child("checks");
  out(`# R3 · dns.lookup("localhost") from the call to its callback: idle; just after ${N} argon2id hashes with no cap; just after ${N} through the limiter`);
  for (const s of ["idle", "nocap", "cap"]) await child(s);
}

if (SERIES) series(SERIES).catch(() => process.exit(1));
else main().catch((e) => { out(`# STOPPED: ${e.message}`); process.exitCode = 1; }).finally(() => {
  for (const c of live) { try { process.kill(c.pid, "SIGKILL"); } catch { /* gone */ } }  // the live child, by its pid
  load("end of run");
});
