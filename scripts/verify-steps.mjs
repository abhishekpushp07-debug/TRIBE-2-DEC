#!/usr/bin/env node
// P001-A.B (R4): run each prerequisite of `make verify`, then each `test:` script, on its own, so one failure does not
// hide the rest. Writes one log per step and verify-steps.json and verify-steps.md (exit code, seconds, node test counts).
import { spawnSync } from "node:child_process";
import { closeSync, existsSync, mkdirSync, openSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { parseArgs } from "node:util";

const USAGE = "usage: node scripts/verify-steps.mjs --dir <checkout> --out <folder> [--skip <step>=<reason> ...] [--timeout <seconds>]";
const KEYS = ["tests", "pass", "fail", "skipped", "todo", "cancelled"];
const SUMMARY = /^(?:ℹ|#) (tests|pass|fail|skipped|todo|cancelled) (\d+)$/gm; // node's spec reporter (ℹ) and TAP (#)

function refuse(why) {
  process.stderr.write(`verify-steps: ${why}\n${USAGE}\n`);
  process.exit(2);
}

function read(path, fallback) {
  return existsSync(path) ? readFileSync(path, "utf8") : fallback;
}

// Everything is checked before anything is written.
function plan() {
  let values;
  try {
    ({ values } = parseArgs({ options: {
      dir: { type: "string" }, out: { type: "string" },
      skip: { type: "string", multiple: true, default: [] }, timeout: { type: "string", default: "900" },
    } }));
  } catch (e) {
    refuse(e.message);
  }
  if (!values.dir || !values.out) refuse("--dir and --out are both needed");
  const timeout = Number(values.timeout);
  if (!(timeout > 0)) refuse(`--timeout must be a number of seconds above 0, not "${values.timeout}"`);
  const skips = new Map(values.skip.map((s) => {
    const m = s.match(/^([^=]+)=(.+)$/);
    if (!m) refuse(`--skip needs <step>=<reason>, not "${s}"`);
    return [m[1], m[2]];
  }));
  if (existsSync(values.out) && readdirSync(values.out).length) refuse(`the output folder ${values.out} is not empty`);
  const dir = resolve(values.dir);
  const rule = read(join(dir, "Makefile"), "").match(/^verify:(.*)$/m);
  if (!rule) refuse(`${join(dir, "Makefile")} has no verify: rule`);
  const scripts = JSON.parse(read(join(dir, "package.json"), "{}")).scripts ?? {};
  const steps = [
    ...rule[1].trim().split(/\s+/).filter(Boolean).map((t) => ["make", "-s", t]),
    ...Object.keys(scripts).filter((n) => n.startsWith("test:")).map((n) => ["npm", "run", "-s", n]),
  ].map((argv) => ({ step: argv.at(-1), argv }));
  for (const name of skips.keys()) if (!steps.some((s) => s.step === name)) refuse(`--skip names no step: ${name}`);
  return { dir, out: values.out, timeout, skips, steps };
}

function counts(text) {
  const matches = [...text.matchAll(SUMMARY)];
  if (!matches.some((m) => m[1] === "tests")) return null;
  const sum = Object.fromEntries(KEYS.map((k) => [k, 0]));
  for (const [, key, n] of matches) sum[key] += Number(n);
  return sum;
}

// `timeout` signals its whole process group, so make, npm and the test processes they start all stop.
function runStep({ step, argv }, i, { dir, out, timeout, skips }) {
  const row = { step, command: argv.join(" "), status: "not run", reason: skips.get(step), exit_code: null, seconds: null,
    log: null, picked_up_lines: 0, tests: null };
  if (skips.has(step)) return row;
  const log = `${String(i + 1).padStart(2, "0")}-${step.replaceAll(":", "-")}.log`;
  const fd = openSync(join(out, log), "w");
  const started = process.hrtime.bigint();
  const r = spawnSync("timeout", ["-k", "10", String(timeout), ...argv], { cwd: dir, stdio: ["ignore", fd, fd] });
  const seconds = Number(process.hrtime.bigint() - started) / 1e9;
  closeSync(fd);
  if (r.error) throw r.error;
  const lines = readFileSync(join(out, log), "utf8").split("\n");
  const kept = lines.filter((l) => !l.startsWith("Picked up ")); // the JVM's proxy settings, never a result
  writeFileSync(join(out, log), kept.join("\n"));
  const timedOut = (r.status === 124 || r.status === 137) && seconds >= timeout;
  return {
    ...row, status: timedOut ? "timed out" : r.status === 0 ? "passed" : "failed", exit_code: r.status,
    seconds: Math.round(seconds * 100) / 100, log, picked_up_lines: lines.length - kept.length, tests: counts(kept.join("\n")),
  };
}

function markdown(r) {
  const tests = (t) => (t ? `${t.tests} tests: ${t.pass} pass, ${t.fail} fail, ${t.skipped} skipped, ${t.todo} todo, ${t.cancelled} cancelled` : "");
  const rows = r.steps.map((s, i) => [
    String(i + 1).padStart(2, "0"), s.step, `\`${s.command}\``, s.reason ? `not run: ${s.reason}` : s.status,
    s.exit_code ?? "", s.seconds === null ? "" : s.seconds.toFixed(1), tests(s.tests), s.log ? `\`${s.log}\`` : "",
  ]);
  const clean = { true: "yes", false: "no", null: "unknown" }[r.clean];
  return [
    "# `make verify`, step by step",
    "",
    `Checkout ${r.checkout} at commit ${r.commit ?? "(not a git checkout)"}; working tree clean before the first step: ${clean}.`,
    `Node ${r.node}. Each step is stopped after ${r.timeout_seconds} s.`,
    "",
    "| # | Step | Command | Result | Exit | Seconds | Tests | Log |",
    "|---|---|---|---|---|---|---|---|",
    ...rows.map((cells) => `| ${cells.join(" | ")} |`),
    "",
  ].join("\n");
}

const p = plan();
const git = (...args) => spawnSync("git", ["-C", p.dir, ...args], { encoding: "utf8" });
const head = git("rev-parse", "HEAD");
const commit = head.status === 0 ? head.stdout.trim() : null;
const report = {
  checkout: p.dir, commit, clean: commit ? git("status", "--porcelain").stdout === "" : null,
  node: spawnSync("node", ["--version"], { cwd: p.dir, encoding: "utf8" }).stdout.trim(), timeout_seconds: p.timeout, steps: [],
};
mkdirSync(p.out, { recursive: true });
report.steps = p.steps.map((s, i) => runStep(s, i, p));
writeFileSync(join(p.out, "verify-steps.json"), JSON.stringify(report, null, 2) + "\n");
writeFileSync(join(p.out, "verify-steps.md"), markdown(report));
process.exitCode = report.steps.some((s) => s.status === "failed" || s.status === "timed out") ? 1 : 0;
