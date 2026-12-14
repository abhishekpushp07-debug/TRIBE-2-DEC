// P001-A.GP GP2 (spec R1-R8): scripts/cost-report.py prices and names a session's calls; scripts/budget.py logs, targets, caps, forecasts and shares.
import { after, afterEach, test } from "node:test";
import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const call = (id, model, usage, ts = "2026-12-09T10:00:00Z") =>
  JSON.stringify({ type: "assistant", timestamp: ts, message: { id, model, usage } });
// R46 (K8): every fixture of this file lies under one prefix of its own, with the pid, so no other run shares it; each is
// removed after its test, failed or not, and the last hook checks that none is left.
const PREFIX = `gp-budget-${process.pid}-`, made = [];
const tmp = () => { const d = mkdtempSync(join(tmpdir(), PREFIX)); made.push(d); return d; };
afterEach(() => { for (const d of made.splice(0)) rmSync(d, { recursive: true, force: true, maxRetries: 3 }); });
after(() => assert.deepEqual(readdirSync(tmpdir()).filter((n) => n.startsWith(PREFIX)), [], "the tool tests leave no temp folder"));
const put = (file, text) => { mkdirSync(join(file, ".."), { recursive: true }); writeFileSync(file, text); };

// A transcript folder named name: agents is a list of [name, description, call lines]; main is the session's own call lines.
function transcript(agents, main = [], name = "s1") {
  const base = tmp(), dir = join(base, name);
  mkdirSync(join(dir, "subagents"), { recursive: true });
  for (const [n, desc, lines] of agents) {
    put(join(dir, "subagents", `agent-${n}.jsonl`), lines.join("\n"));
    put(join(dir, "subagents", `agent-${n}.meta.json`), JSON.stringify({ description: desc }));
  }
  put(join(base, `${name}.jsonl`), main.join("\n"));
  return dir;
}
const py = (script, args, root) => spawnSync("python3", [script, ...args], { encoding: "utf8", env: { ...process.env, BUDGET_ROOT: root || "" } });
const report = (...a) => py("scripts/cost-report.py", a);
const budget = (root, ...a) => py("scripts/budget.py", a, root);
const rows = (dir, ...a) => {
  const r = report(dir, "--json", ...a);
  assert.equal(r.status, 0, r.stderr);
  return JSON.parse(r.stdout);
};

test("cost-report: a model with no price stops the report", () => {
  const out = { output_tokens: 1e6 };
  const bad = report(transcript([["a", "build x", [call("m1", "claude-opus-4-1", out)]]]));
  assert.equal(bad.status, 2);
  assert.match(bad.stderr, /claude-opus-4-1/);
  assert.equal(report(transcript([["a", "build x", [call("m1", "claude-unknown-9", out)]]])).status, 2);
  // an older Haiku has no price (R25); a call with only cache reads has tokens, so it is not skipped
  const old = report(transcript([["a", "build x", [call("m1", "claude-haiku-4-5", out)]]]));
  assert.equal(old.status, 2); assert.match(old.stderr, /claude-haiku-4-5/);
  const reads = report(transcript([["a", "build x", [call("m1", "claude-unknown-9", { cache_read_input_tokens: 1e6 })]]]));
  assert.equal(reads.status, 2); assert.match(reads.stderr, /claude-unknown-9/);
  // a zero-token entry is skipped, and the priced models are priced as themselves
  const dir = transcript([["a", "build x", [call("m1", "<synthetic>", { input_tokens: 0, output_tokens: 0 }), call("m2", "claude-fable-5-2", out), call("m3", "claude-sonnet-5-5", out), call("m4", "claude-opus-5-5", out)]]]);
  const r = rows(dir);
  const by = Object.fromEntries(r.map((x) => [x.model, x.dollars]));
  assert.deepEqual(by, { "claude-fable-5-2": 40, "claude-sonnet-5-5": 10, "claude-opus-5-5": 20 });
  // fable cache writes: 5-minute $10, 1-hour $16, cache read $0.20
  const f = rows(transcript([], [call("m6", "claude-fable-5-2", { cache_read_input_tokens: 1e6, cache_creation_input_tokens: 2e6, cache_creation: { ephemeral_1h_input_tokens: 1e6 } })]));
  assert.equal(f[0].dollars, 0.2 + 10 + 16);
});

test("cost-report: --since takes a time", () => {
  const dir = transcript([["a", "build x", [call("m1", "claude-sonnet-5-5", { output_tokens: 1e6 }, "2026-12-09T18:29:59Z"), call("m2", "claude-sonnet-5-5", { output_tokens: 2e6 }, "2026-12-09T18:30:00Z")]]]);
  const r = rows(dir, "--since", "2026-12-09T18:30:00Z");
  assert.equal(r.length, 1);
  assert.equal(r[0].dollars, 20);
  assert.equal(r[0].date, "2026-12-10"); // 18:30 UTC is midnight in India
  assert.equal(rows(dir, "--since", "2026-12-09").length, 2);
  assert.equal(rows(dir, "--since", "2026-12-09", "--until", "2026-12-09T18:30:00Z").length, 1);
  assert.match(report(dir, "--since", "2026-12-09T18:30:00Z").stdout, /^total \$20$/m);
});

test("cost-report: a unit:job description names the unit and the job", () => {
  const u = { output_tokens: 1e6 };
  const dir = transcript([
    ["a", "A02:build slice one", [call("m1", "claude-sonnet-5-5", u)]],
    ["b", "W0-tools:review", [call("m2", "claude-sonnet-5-5", u)]],
    ["c", "review:facts:a", [call("m3", "claude-sonnet-5-5", u)]],
    ["d", "fix I3f", [call("m4", "claude-sonnet-5-5", u)]],
  ], [call("m5", "claude-opus-5-5", u)]);
  const r = rows(dir);
  const has = (unit, job) => r.some((x) => x.unit === unit && x.job === job && x.tokens === 1e6);
  assert.ok(has("A02", "build"));
  assert.ok(has("W0-tools", "review"));
  assert.ok(has("unassigned", "review"));
  assert.ok(has("unassigned", "build"));
  assert.ok(r.some((x) => x.unit === "orchestrator" && x.model === "claude-opus-5-5" && x.dollars === 20));
});

// A fixture repository root with the plan files the budget script reads.
const ROADMAP = `| Phase | Wave | Kind | What | Pockets |
|---|---|---|---|---|
| [P001](phases/P001.md) | W0 Foundation | foundation | Preview | 26 |
| [P019](phases/P019.md) | W1 Accounts | gate | Wave 1 gate | 26 |
| [P100](phases/P100.md) | Launch | launch | Launch | 26 |
`;
const CRUCIAL = "unit,wave,crucial,reason\nP001,W0,no,\nA02,W1,yes,money\nA03,W1,no,\n";
function repo(extra = {}) {
  const root = tmp();
  put(join(root, "memory/product/TRIBE-BUILD-GUIDE/ROADMAP-100.md"), ROADMAP);
  put(join(root, "plan/crucial-units.csv"), CRUCIAL);
  for (const [p, t] of Object.entries(extra)) put(join(root, p), t);
  return root;
}
const LEDGER_HEAD = "date,unit,model,job,tokens,dollars,note\n";
const OLD = "2026-12-08,all (session total),mixed,all,,1089,scripts/cost-report.py\n";

test("budget: log appends one row per unit, model and job", () => {
  const root = repo({ "plan/cost-ledger.csv": LEDGER_HEAD + OLD });
  const u = { output_tokens: 1e6 }, T = "2026-12-10T10:00:00Z";
  const dir = transcript([
    ["a", "A02:build one", [call("m1", "claude-sonnet-5-5", u, T), call("m2", "claude-sonnet-5-5", u, T), call("m9", "claude-sonnet-5-5", u, "2026-12-11T00:00:00Z")]],
    ["b", "A02:review", [call("m3", "claude-opus-5-5", u, T)]],
  ], [call("m4", "claude-opus-5-5", u, T)]);
  const r = budget(root, "log", "--dir", dir, "--since", "2026-12-09T18:30:00Z", "--until", "2026-12-11T00:00:00Z");
  assert.equal(r.status, 0, r.stderr);
  const lines = readFileSync(join(root, "plan/cost-ledger.csv"), "utf8").trim().split("\n");
  assert.equal(lines[0], "date,unit,model,job,tokens,dollars,note");
  assert.equal(lines[1], OLD.trim()); // older rows untouched, tokens empty
  assert.equal(lines.length, 5); // the call at --until is outside the window
  assert.ok(lines.some((l) => l.startsWith("2026-12-10,A02,claude-sonnet-5-5,build,2000000,20")));
  assert.ok(lines.some((l) => l.startsWith("2026-12-10,A02,claude-opus-5-5,review,1000000,20")));
  assert.ok(lines.some((l) => l.startsWith("2026-12-10,orchestrator,claude-opus-5-5,")));
  assert.equal(lines[2].split(",").at(-1), "window 2026-12-09T18:30:00Z..2026-12-11T00:00:00Z dir s1"); // the folder's base name only
  // a window that starts before the end of the logged one is refused, and nothing is added
  const again = budget(root, "log", "--dir", dir, "--since", "2026-12-10T00:00:00Z", "--until", "2026-12-12T00:00:00Z");
  assert.equal(again.status, 2);
  assert.equal(readFileSync(join(root, "plan/cost-ledger.csv"), "utf8").trim().split("\n").length, 5);
  assert.equal(budget(root, "log", "--dir", dir, "--since", "2026-12-11T00:00:00Z", "--until", "2026-12-12T00:00:00Z").status, 0);
});

const tasks = (hands, head, extra = "") => [...Array(hands)].map((_, i) => `- [ ] T${i + 1} [hands] work`).concat([...Array(head)].map((_, i) => `- [X] T${hands + i + 1} [head] work`)).join("\n") + "\n" + extra;
function unitDir(hands, head, slices, extra = "") {
  const d = join(tmp(), "P900-X"); put(join(d, "tasks.md"), "# Tasks\n" + tasks(hands, head, extra)); put(join(d, "plan.md"), `# Plan\n- Slices: ${slices}\n`); return d;
}

test("budget: a typical ordinary unit is $52", () => {
  const r = budget(repo(), "target", unitDir(17, 3, "5 ordinary, 0 crucial"));
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /\$52\.10$/m);
});
test("budget: a typical crucial unit is $80", () => {
  const r = budget(repo(), "target", unitDir(10, 10, "2 ordinary, 3 crucial"));
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /\$79\.50$/m);
});
test("budget: an untagged task line is refused", () => {
  const r = budget(repo(), "target", unitDir(17, 3, "5 ordinary, 0 crucial", "- [ ] T99 no tag here\n"));
  assert.equal(r.status, 2);
  assert.match(r.stderr, /T99/);
});

test("budget: caps match the plan's table", () => {
  const r = budget(repo(), "caps");
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /^wave 0 \$462$/m); // 1 ordinary + $410 tools
  assert.match(r.stdout, /^wave 1 \$202$/m); // 1 crucial + 1 ordinary + the gate
  assert.match(r.stdout, /^wave 2 \$0$/m);
  assert.match(r.stdout, /^launch \$150$/m);
  assert.match(r.stdout, /^total \$814$/m);
  assert.match(r.stdout, /^reserve \$9,186$/m);
  const real = spawnSync("python3", ["scripts/budget.py", "caps"], { encoding: "utf8" });
  assert.equal(real.status, 0, real.stderr);
  assert.match(real.stdout, /^wave 0 \$858$/m);
  assert.match(real.stdout, /^total \$8,922$/m);
  assert.match(real.stdout, /^reserve \$1,078$/m);
});

test("budget: the forecast scales remaining targets by the measured ratio", () => {
  const map = "| unit | wave | crucial | status | card |\n|---|---|---|---|---|\n| A02 | W1 | yes | done | specs/x/CARD.md |\n| A03 | W1 | no | todo | |\n| P019 | W1 | gate | todo | |\n";
  const ledger = LEDGER_HEAD + OLD + "2026-12-10,A02,claude-opus-5-5,build,100,30,w\n2026-12-11,A02,claude-opus-5-5,review,100,10,w\n";
  // A02 is done: measured 40 of its 80 target, ratio 0.5. Left: A03 52 + P019 70 + P100 150 + P001 52 = 324, and
  // W0-tools 410 - 0 spent, which the ratio never scales (R23).
  const r = budget(repo({ "plan/MAP.md": map, "plan/cost-ledger.csv": ledger }), "forecast");
  assert.equal(r.status, 0, r.stderr);
  assert.equal(r.stdout.trim().split("\n").length, 1);
  assert.match(r.stdout, /forecast \$612\b/); // 40 spent + 0.5 * 324 + 410 = 612
  assert.equal(r.stderr, ""); // every done unit has ledger rows: no note
  // no MAP.md: nothing done, ratio 1: 40 + 80 + 324 + 410 = 854
  assert.match(budget(repo({ "plan/cost-ledger.csv": ledger }), "forecast").stdout, /forecast \$854\b/);
  // a unit with tasks.md and plan.md is targeted by R5
  const withSpec = repo({ "plan/cost-ledger.csv": ledger, "specs/P020-A03/tasks.md": tasks(17, 3), "specs/P020-A03/plan.md": "- Slices: 5 ordinary, 0 crucial\n" });
  assert.match(budget(withSpec, "forecast").stdout, /forecast \$854\.10\b/);
  // over $10,000: exit 3
  const big = budget(repo({ "plan/cost-ledger.csv": LEDGER_HEAD + "2026-12-10,A02,claude-opus-5-5,build,1,9500,w\n" }), "forecast");
  assert.equal(big.status, 3);
});

test("budget: share counts checked head and hands tasks", () => {
  const root = repo({
    "specs/P001-X/tasks.md": "- [X] T1 [head] a\n- [X] T2 [hands] b\n- [ ] T3 [head] open\n",
    "specs/P002-Y/tasks.md": "- [X] T1 [hands] a\n- [X] T2 [hands] b\n- [X] T3 [head] c\n",
    "plan/cost-ledger.csv": LEDGER_HEAD + "2026-12-10,A02,claude-opus-5-5,build,300,30,w\n2026-12-10,A02,claude-sonnet-5-5,build,700,70,w\n2026-12-10,A02,claude-opus-5-5,review,9000,100,w\n",
  });
  const r = budget(root, "share");
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /built tasks: head 2 of 5 \(40%\) OUT/); // 40% is outside 28 to 32
  assert.match(r.stdout, /builder tokens: head 300 of 1,000 \(30%\)$/m); // inside the band: no mark
  assert.match(r.stdout, /claude-opus-5-5 \$130 \(65%\)/);
  assert.match(r.stdout, /claude-sonnet-5-5 \$70 \(35%\)/);
});

test("budget: log keeps cents", () => {
  const root = repo({ "plan/cost-ledger.csv": LEDGER_HEAD });
  const dir = transcript([["a", "A02:build one", [call("m1", "claude-sonnet-5-5", { output_tokens: 1230 }, "2026-12-10T10:00:00Z")]]]);
  const r = budget(root, "log", "--dir", dir, "--since", "2026-12-09T18:30:00Z", "--until", "2026-12-11T00:00:00Z");
  assert.equal(r.status, 0, r.stderr);
  const row = readFileSync(join(root, "plan/cost-ledger.csv"), "utf8").trim().split("\n")[1].split(",");
  assert.equal(row[5], "0.0123");
});

test("budget: one crucial slice adds the fix-diff reviews", () => {
  const r = budget(repo(), "target", unitDir(0, 0, "0 ordinary, 1 crucial"));
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /\$34\.50$/m); // 21 + 1.5 * (6 + 3)
});

test("budget: caps prints wave 9", () => {
  const r = budget(repo(), "caps");
  assert.match(r.stdout, /^wave 9 \$0$/m);
  assert.match(spawnSync("python3", ["scripts/budget.py", "caps"], { encoding: "utf8" }).stdout, /^wave 9 \$[\d,]+$/m);
});

test("budget: a forecast of exactly $10,000 exits 0", () => {
  // targets with nothing done: P001 52 + A02 80 + A03 52 + P019 70 + P100 150 + W0-tools 410 = 814
  const at = (spent) => budget(repo({ "plan/cost-ledger.csv": LEDGER_HEAD + `2026-12-10,A02,claude-opus-5-5,build,1,${spent},w\n` }), "forecast");
  const edge = at("9186");
  assert.match(edge.stdout, /forecast \$10,000 /);
  assert.equal(edge.status, 0);
  assert.equal(at("9186.01").status, 3);
});

test("budget: share band edges", () => {
  const at = (heads, tok) => budget(repo({
    "specs/P001-X/tasks.md": [...Array(heads)].map((_, i) => `- [X] T${i} [head] a`).concat([...Array(25 - heads)].map((_, i) => `- [X] T${i + 99} [hands] b`)).join("\n") + "\n",
    "plan/cost-ledger.csv": LEDGER_HEAD + `2026-12-10,A02,claude-opus-5-5,build,${tok},30,w\n2026-12-10,A02,claude-sonnet-5-5,build,${1000 - tok},70,w\n`,
  }), "share").stdout;
  for (const [heads, tok, pct] of [[7, 280, 28], [8, 320, 32]]) {
    const out = at(heads, tok);
    assert.match(out, new RegExp(`built tasks: head ${heads} of 25 \\(${pct}%\\)$`, "m"));
    assert.match(out, new RegExp(`builder tokens: head ${tok} of 1,000 \\(${pct}%\\)$`, "m"));
  }
});

// Fixes after the review of 10 Dec, slice O1 (R23 to R26), and the tests that kill the defects the reviewers planted (B2-9).
const MAP_HEAD = "| unit | wave | crucial | status | card |\n|---|---|---|---|---|\n";
const mapOf = (rows) => MAP_HEAD + rows.map(([u, s]) => `| ${u} | W1 | no | ${s} | - |\n`).join("");

test("budget: a done unit without ledger rows stays out of the ratio", () => {
  // A02 is done with 40 of its 80 target: ratio 0.5. P001 is done with no rows: out of both sides, so the ratio is not 40 / 132.
  // Left: A03 52 + P019 70 + P100 150 = 272 at the ratio, and W0-tools 410.
  const ledger = LEDGER_HEAD + "2026-12-10,A02,claude-opus-5-5,build,100,40,w\n";
  const r = budget(repo({ "plan/MAP.md": mapOf([["P001", "done"], ["A02", "done"], ["P002", "done"]]), "plan/cost-ledger.csv": ledger }), "forecast");
  assert.equal(r.status, 0, r.stderr);
  assert.equal(r.stdout, "forecast $586 (spent $40, left $682 at target)\n"); // 40 + 0.5 * 272 + 410
  assert.equal(r.stderr, "no ledger rows: P001\n"); // P002 is no unit of this plan
  // the only done unit has no rows: the ratio is 1, not 0
  const only = budget(repo({ "plan/MAP.md": mapOf([["P001", "done"]]), "plan/cost-ledger.csv": LEDGER_HEAD }), "forecast");
  assert.equal(only.stdout, "forecast $762 (spent $0, left $762 at target)\n"); // A02 80 + A03 52 + P019 70 + P100 150 + W0-tools 410
  assert.equal(only.stderr, "no ledger rows: P001\n");
  const two = budget(repo({ "plan/MAP.md": mapOf([["P001", "done"], ["A03", "done"]]), "plan/cost-ledger.csv": LEDGER_HEAD }), "forecast");
  assert.equal(two.stderr, "no ledger rows: P001, A03\n"); // one note line
  assert.match(two.stdout, /^forecast \$710 /); // A02 80 + P019 70 + P100 150 + W0-tools 410
});

test("budget: W0-tools spend reduces what is left", () => {
  // A02 is done with 40 of its 80 target: ratio 0.5 over P001 52 + A03 52 + P019 70 + P100 150 = 324, giving 162.
  // W0-tools is left at $410 less its logged spend, never below 0 and never scaled by the ratio.
  const at = (w0, map = mapOf([["A02", "done"]])) => budget(repo({ "plan/MAP.md": map,
    "plan/cost-ledger.csv": LEDGER_HEAD + `2026-12-10,A02,claude-opus-5-5,build,1,40,w\n2026-12-10,W0-tools,claude-opus-5-5,build,1,${w0},w\n` }), "forecast");
  assert.equal(at(400).stdout, "forecast $612 (spent $440, left $334 at target)\n"); // 440 + 162 + 10
  assert.equal(at(500).stdout, "forecast $702 (spent $540, left $324 at target)\n"); // 540 + 162 + 0
  // W0-tools never enters the ratio, even when a map marks it done
  assert.equal(at(400, mapOf([["A02", "done"], ["W0-tools", "done"]])).stdout, "forecast $612 (spent $440, left $334 at target)\n");
  assert.equal(at(0, mapOf([["W0-tools", "done"]])).stdout, "forecast $854 (spent $40, left $814 at target)\n"); // ratio 1: 40 + 404 + 410
});

const ledgerOf = (root) => readFileSync(join(root, "plan/cost-ledger.csv"), "utf8");
const logAsync = (root, ...a) => new Promise((done) => {
  const c = spawn("python3", ["scripts/budget.py", "log", ...a], { env: { ...process.env, BUDGET_ROOT: root }, stdio: "ignore" });
  c.on("exit", (code) => done(code));
});

test("budget: two logs at once append one row", async () => {
  const root = repo({ "plan/cost-ledger.csv": LEDGER_HEAD }), lock = join(root, "plan/.cost-ledger.lock");
  const dir = transcript([["a", "A02:build one", [call("m1", "claude-sonnet-5-5", { output_tokens: 1e6 }, "2026-12-10T10:00:00Z")]]]);
  const win = ["--dir", dir, "--since", "2026-12-09T18:30:00Z", "--until", "2026-12-11T00:00:00Z"];
  // a log that finds the lock held exits 2, appends nothing and leaves the lock to its holder
  writeFileSync(lock, "");
  const held = budget(root, "log", ...win);
  assert.equal(held.status, 2);
  assert.match(held.stderr, /plan\/\.cost-ledger\.lock/);
  assert.equal(ledgerOf(root), LEDGER_HEAD);
  assert.ok(existsSync(lock));
  rmSync(lock);
  // two logs of the same window at once: one appends, the other exits 2 (the lock is held, or the window is logged)
  assert.deepEqual((await Promise.all([logAsync(root, ...win), logAsync(root, ...win)])).sort(), [0, 2]);
  assert.equal(ledgerOf(root).trim().split("\n").length, 2);
  assert.ok(!existsSync(lock)); // given back after the log
  assert.equal(budget(root, "log", ...win).status, 2); // refused: the window is logged
  assert.ok(!existsSync(lock)); // given back after a refusal too
  assert.equal(ledgerOf(root).trim().split("\n").length, 2);
});

test("budget: the same window from another folder is logged", () => {
  const root = repo({ "plan/cost-ledger.csv": LEDGER_HEAD });
  const u = { output_tokens: 1e6 };
  const one = transcript([["a", "A02:build one", [call("m1", "claude-sonnet-5-5", u, "2026-12-10T10:00:00Z")]]], [], "s1");
  const two = transcript([["a", "A03:build two", [call("m2", "claude-sonnet-5-5", u, "2026-12-10T10:00:00Z"), call("m3", "claude-sonnet-5-5", u, "2026-12-08T10:00:00Z")]]], [], "s2");
  const log = (dir, since, until) => budget(root, "log", "--dir", dir, "--since", since, "--until", until);
  assert.equal(log(one, "2026-12-09T18:30:00Z", "2026-12-11T00:00:00Z").status, 0);
  const r = log(two, "2026-12-09T18:30:00Z", "2026-12-11T00:00:00Z");
  assert.equal(r.status, 0, r.stderr);
  const rows = ledgerOf(root).trim().split("\n").slice(1);
  assert.deepEqual(rows.map((l) => l.split(",").slice(1, 2).concat(l.split(",").at(-1))), [
    ["A02", "window 2026-12-09T18:30:00Z..2026-12-11T00:00:00Z dir s1"], ["A03", "window 2026-12-09T18:30:00Z..2026-12-11T00:00:00Z dir s2"]]);
  assert.doesNotMatch(ledgerOf(root), new RegExp(tmpdir().replace(/[.*+?^${}()|[\]\\/]/g, "\\$&"))); // no full path
  // the same folder: a window that overlaps a logged one is refused; one that only touches it, or ends before it, is logged
  assert.equal(log(one, "2026-12-10T23:59:59Z", "2026-12-12T00:00:00Z").status, 2);
  assert.equal(log(one, "2026-12-08T00:00:00Z", "2026-12-09T18:30:01Z").status, 2);
  assert.equal(log(`${one}/`, "2026-12-10T00:00:00Z", "2026-12-10T01:00:00Z").status, 2); // the same folder, named with a slash
  assert.equal(log(two, "2026-12-08T00:00:00Z", "2026-12-09T18:30:00Z").status, 0);
  assert.equal(log(one, "2026-12-11T00:00:00Z", "2026-12-12T00:00:00Z").status, 0);
  assert.equal(ledgerOf(root).trim().split("\n").length, 4); // header, s1, s2 and s2's earlier call
});

test("budget: a failed report logs nothing", () => {
  const root = repo({ "plan/cost-ledger.csv": LEDGER_HEAD });
  const dir = transcript([["a", "A02:build one", [call("m1", "claude-unknown-9", { output_tokens: 1 }, "2026-12-10T10:00:00Z")]]]);
  const r = budget(root, "log", "--dir", dir, "--since", "2026-12-09T18:30:00Z", "--until", "2026-12-11T00:00:00Z");
  assert.equal(r.status, 2);
  assert.match(r.stderr, /no price for model claude-unknown-9/);
  assert.equal(ledgerOf(root), LEDGER_HEAD);
});

test("cost-report: an unknown unit id is unassigned", () => {
  const u = { output_tokens: 1e6 };
  // plan/crucial-units.csv holds A02, P002 and P006-1; the roadmap's gates and launch include P019 and P100
  const known = ["A02", "P002", "P006-1", "P019", "P100", "W0-tools"], unknown = ["Z99", "P050", "P006-3", "A02-1", "W1-tools"];
  const r = rows(transcript([...known, ...unknown].map((id, i) => [`a${i}`, `${id}:build`, [call(`m${i}`, "claude-sonnet-5-5", u)]])));
  assert.deepEqual(r.map((x) => x.unit).sort(), [...known, "unassigned"].sort());
  assert.equal(r.find((x) => x.unit === "unassigned").tokens, unknown.length * 1e6);
  assert.ok(r.every((x) => x.job === "build"));
  // a fixture root names its own units
  const root = repo({ "plan/cost-ledger.csv": LEDGER_HEAD });
  const dir = transcript([["a", "A02:build", [call("m1", "claude-sonnet-5-5", u, "2026-12-10T10:00:00Z")]], ["b", "P002:build", [call("m2", "claude-sonnet-5-5", u, "2026-12-10T10:00:00Z")]]]);
  assert.equal(budget(root, "log", "--dir", dir, "--since", "2026-12-09T18:30:00Z", "--until", "2026-12-11T00:00:00Z").status, 0);
  assert.deepEqual(ledgerOf(root).trim().split("\n").slice(1).map((l) => l.split(",")[1]), ["A02", "unassigned"]);
});

test("cost-report: each current model has its exact price", () => {
  // The claude-api skill's shared/models.md: $ per million tokens, input, output and cache read; a 5-minute cache write is
  // 1.25x input and a 1-hour write 2x. The current Haiku costs $0.50 and $2.50 when the prompt passes 100,000 tokens.
  const cases = [ // [model, usage, dollars, output tokens]; each call on its own day, so each is its own row
    ["claude-opus-5-5", { input_tokens: 2e5 }, 0.8], ["claude-opus-5-5", { output_tokens: 1e6, input_tokens: 1e5 }, 20.4, 1e6],
    ["claude-opus-5-5", { cache_read_input_tokens: 1e6 }, 0.2], ["claude-opus-5-5", { cache_creation_input_tokens: 1e6 }, 5],
    ["claude-sonnet-5-5", { input_tokens: 1e6, output_tokens: 1e6 }, 12, 1e6], ["claude-sonnet-5-5", { cache_read_input_tokens: 1e6 }, 0.1],
    ["claude-sonnet-5-5", { cache_creation_input_tokens: 1e6, cache_creation: { ephemeral_1h_input_tokens: 1e6 } }, 4],
    ["claude-fable-5-2", { input_tokens: 1e6, output_tokens: 1e6 }, 48, 1e6], ["claude-fable-5-2", { cache_read_input_tokens: 1e6 }, 0.2],
    ["claude-haiku-5-5", { input_tokens: 1e5, output_tokens: 1e6 }, 0.51, 1e6], ["claude-haiku-5-5", { input_tokens: 1e5, cache_read_input_tokens: 1, output_tokens: 1e6 }, 2.55, 1e6],
    ["claude-haiku-5-5", { cache_read_input_tokens: 1e5 }, 0.001], ["claude-haiku-5-5", { cache_read_input_tokens: 2e5 }, 0.01],
    ["claude-haiku-5-5", { cache_creation_input_tokens: 8e4 }, 0.01], ["claude-haiku-5-5", { input_tokens: 9e4, cache_creation_input_tokens: 2e4 }, 0.0575],
  ];
  const day = (i) => `2026-11-${String(i + 1).padStart(2, "0")}`;
  const r = rows(transcript([], cases.map(([model, usage], i) => call(`m${i}`, model, usage, `${day(i)}T10:00:00Z`))));
  assert.deepEqual(r.map((x) => [x.date, x.model, Math.round(x.dollars * 1e6) / 1e6, x.tokens]),
    cases.map(([model, , dollars, out = 0], i) => [day(i), model, dollars, out]));
  // an id that only starts with, or only contains, a priced id is another model: exit 2
  for (const model of ["claude-opus-5-5-x", "x-claude-opus-5-5", "claude-haiku-5", "claude-haiku"]) {
    const bad = report(transcript([["a", "build x", [call("m1", model, { output_tokens: 1 })]]]));
    assert.equal(bad.status, 2, model); assert.match(bad.stderr, new RegExp(`no price for model ${model}$`, "m"));
  }
});

test("cost-report: a bare date is midnight in India", () => {
  const u = (n) => ({ output_tokens: n });
  const dir = transcript([], [call("m1", "claude-sonnet-5-5", u(1), "2026-12-08T18:29:59Z"), call("m2", "claude-sonnet-5-5", u(2), "2026-12-08T18:30:00Z"),
    call("m3", "claude-sonnet-5-5", u(4), "2026-12-09T18:30:00Z")]);
  const tok = (...a) => rows(dir, ...a).map((x) => x.tokens);
  assert.deepEqual(tok("--since", "2026-12-09"), [2, 4]); // 18:30 UTC on 8 Dec is midnight on 9 Dec in India
  assert.deepEqual(tok("--until", "2026-12-09"), [1]);
  assert.deepEqual(tok("--since", "2026-12-09", "--until", "2026-12-10"), [2]);
  assert.deepEqual(tok("--since", "2026-12-08T18:30:00"), [2, 4]); // a time without a zone is UTC (R2)
  // the log compares windows the same way: a bare window ends at 18:30 UTC, so the next one may start there
  const root = repo({ "plan/cost-ledger.csv": LEDGER_HEAD });
  const log = (since, until) => budget(root, "log", "--dir", dir, "--since", since, "--until", until).status;
  assert.equal(log("2026-12-09", "2026-12-10"), 0);
  assert.equal(log("2026-12-09T18:30:00Z", "2026-12-11T00:00:00Z"), 0);
  assert.equal(log("2026-12-08T18:29:00Z", "2026-12-08T18:30:01Z"), 2); // overlaps the bare window's first second
});

test("budget: target and share read the same tag", () => {
  const line = "T1 [head] check the [hands] work";
  const r = budget(repo({ "specs/P001-X/tasks.md": `- [X] ${line}\n- [X] T2 [hands] b\n`, "plan/cost-ledger.csv": LEDGER_HEAD }), "share");
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /^built tasks: head 1 of 2 \(50%\) OUT$/m);
  const d = join(tmp(), "P900-X"); put(join(d, "tasks.md"), `- [ ] ${line}\n`); put(join(d, "plan.md"), "Slices: 0 ordinary, 0 crucial\n");
  assert.match(budget(repo(), "target", d).stdout, /^target \$22\.40$/m); // 21 + one head task at 1.40
});

test("budget: a lowercase x is done", () => {
  const r = budget(repo({ "specs/P001-X/tasks.md": "- [x] T1 [head] a\n- [X] T2 [hands] b\n- [ ] T3 [head] c\n- [x] T4 [hands] d\n", "plan/cost-ledger.csv": LEDGER_HEAD }), "share");
  assert.match(r.stdout, /^built tasks: head 1 of 3 \(33%\) OUT$/m);
  const d = join(tmp(), "P900-X"); put(join(d, "plan.md"), "Slices: 0 ordinary, 0 crucial\n");
  put(join(d, "tasks.md"), "- [x] T1 [head] a\n- [X] T2 [hands] b\n- [ ] T3 [hands] c\n");
  assert.match(budget(repo(), "target", d).stdout, /^target \$23\.80$/m); // 21 + 1.40 + 2 * 0.70
  put(join(d, "tasks.md"), "- [x] T1 [head] a\n- [x] T9 untagged\n");
  const bad = budget(repo(), "target", d);
  assert.equal(bad.status, 2); assert.match(bad.stderr, /T9/);
});

// Killing tests of the fix check of 10 Dec (R38, ON4).
test("budget: a time without a zone is UTC in a logged window", () => {
  // Only a bare date is midnight in India: a window that ends at 2026-12-10T12:00:00 ends at noon UTC, not at 06:30 UTC.
  const root = repo({ "plan/cost-ledger.csv": LEDGER_HEAD });
  const dir = transcript([], [call("m1", "claude-sonnet-5-5", { output_tokens: 1 }, "2026-12-10T10:00:00Z")]);
  const log = (since, until) => budget(root, "log", "--dir", dir, "--since", since, "--until", until).status;
  assert.equal(log("2026-12-10", "2026-12-10T12:00:00"), 0);
  assert.equal(log("2026-12-10T08:00:00Z", "2026-12-10T09:00:00Z"), 2); // inside the logged window
  assert.equal(log("2026-12-10T12:00:00Z", "2026-12-10T13:00:00Z"), 0); // just after it
  assert.equal(ledgerOf(root).trim().split("\n").length, 2);
});

test("cost-report: the current Haiku's higher price covers 1-hour writes", () => {
  // Past 100,000 prompt tokens the current Haiku's input costs $0.50 a million, so a 1-hour cache write costs 2 x $0.50.
  const u = { input_tokens: 1e5, cache_creation_input_tokens: 1e5, cache_creation: { ephemeral_1h_input_tokens: 1e5 } };
  const r = rows(transcript([], [call("m1", "claude-haiku-5-5", u)]));
  assert.deepEqual(r.map((x) => Math.round(x.dollars * 1e6) / 1e6), [0.15]); // $0.05 of input and $0.10 of 1-hour writes
});

// P001-A.CRUCIAL R7 (D-208): the band reads the four builder tags. [head-band] is the head's work; [overview] is not a
// builder's task, so share and target skip it, even when its text names another tag.
const unitOf = (lines) => {
  const d = join(tmp(), "P900-X"); put(join(d, "tasks.md"), `# Tasks\n${lines}`); put(join(d, "plan.md"), "Slices: 0 ordinary, 0 crucial\n"); return d;
};
test("budget: share skips overview lines and counts head-band as head", () => {
  const r = budget(repo({
    "specs/P001-X/tasks.md": "- [X] T1 [head] a\n- [X] T2 [head-band] b\n- [X] T3 [hands] c\n- [X] T4 [overview] review the [hands] work\n",
    "specs/P002-Y/tasks.md": "- [X] T1 [hands] a\n- [x] T2 [overview] the card\n- [ ] T3 [head-band] open\n",
    "plan/cost-ledger.csv": LEDGER_HEAD,
  }), "share");
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /^built tasks: head 2 of 4 \(50%\) OUT$/m);
});
test("budget: target skips overview lines", () => {
  const r = budget(repo(), "target", unitOf("- [ ] T1 [head] a\n- [ ] T2 [overview] check the [hands] work\n- [X] T3 [overview] the card\n"));
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /^target \$22\.40$/m); // 21 + one head task at 1.40
});
test("budget: target prices head-band at the head's rate", () => {
  const r = budget(repo(), "target", unitOf("- [ ] T1 [head-band] a\n- [x] T2 [hands] b\n- [ ] T3 [head-band] check the [hands] work\n"));
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /^target \$24\.50$/m); // 21 + 2 * 1.40 + 0.70
});

// P001-A.CRUCIAL X5 (C1-5, A1-5): share and target read task lines with scripts/task-lines.mjs, as the crucial check does.
test("budget: share counts only task lines whose tags follow the id", () => {
  const r = budget(repo({
    "specs/P001-X/tasks.md": "- [x] T7a [head] a\n- [x] T7b [hands] b\n- [x] note about [head] work\n- [x] T8 see [head]\n- [X] T9 [P] [hands] c\n- [x] T10 [head] [hands] two\n",
    "plan/cost-ledger.csv": LEDGER_HEAD,
  }), "share");
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /^built tasks: head 1 of 3 \(33%\) OUT$/m);
});
test("budget: target reads task lines as the crucial check does", () => {
  const ok = budget(repo(), "target", unitOf("- [ ] T7a [head] a\n- [ ] T7b [head-band] b\n- [ ] T8 [hands] c\n"));
  assert.equal(ok.status, 0, ok.stderr);
  assert.match(ok.stdout, /^target \$24\.50$/m); // 21 + 2 * 1.40 + 0.70
  for (const [line, why] of [["- [ ] T9 see [head] later\n", /untagged task line: T9$/m], ["- [ ] T7a untagged\n", /untagged task line: T7a$/m], ["- [ ] T5 [head] [hands] x\n", /task line T5 carries 2 builder tags, not one/]]) {
    const bad = budget(repo(), "target", unitOf(line));
    assert.equal(bad.status, 2, line);
    assert.match(bad.stderr, why);
  }
});
test("budget: target without a tasks file stops, and share with none counts nothing", () => {
  const d = join(tmp(), "P900-X"); put(join(d, "plan.md"), "Slices: 0 ordinary, 0 crucial\n");
  const r = budget(repo(), "target", d);
  assert.equal(r.status, 2);
  assert.match(r.stderr, /tasks\.md: ENOENT/);
  const s = budget(repo({ "plan/cost-ledger.csv": LEDGER_HEAD }), "share");
  assert.equal(s.status, 0, s.stderr);
  assert.match(s.stdout, /^built tasks: head 0 of 0 \(0%\) OUT$/m);
});

// P001-A.CRUCIAL X15 (C2-2): a task line that holds a lone CR, U+2028 or U+2029 is still one task line, so share and target
// count it (the crucial check fails it); X19: two blanks after the dash make no task line, for either reader.
test("budget: share and target count a task line that holds a lone CR, U+2028 or U+2029", () => {
  const lines = "- [x] T1 [hands] a\u2028b\n- [x] T2 [hands] c\rd\n- [x] T3 [head] e\u2029f\n-  [x] T4 [head] two blanks\n";
  const s = budget(repo({ "specs/P001-X/tasks.md": lines, "plan/cost-ledger.csv": LEDGER_HEAD }), "share");
  assert.equal(s.status, 0, s.stderr);
  assert.match(s.stdout, /^built tasks: head 1 of 3 \(33%\) OUT$/m);
  const t = budget(repo(), "target", unitOf(lines));
  assert.equal(t.status, 0, t.stderr);
  assert.match(t.stdout, /^target \$23\.80$/m); // 21 + 2 * 0.70 + 1.40
  const bad = budget(repo(), "target", unitOf("- [ ] T5 untagged\u2028[head] later\n"));
  assert.equal(bad.status, 2);
  assert.match(bad.stderr, /untagged task line: T5$/m);
});

// P001-A.CRUCIAL X17 (C2-4): without node on PATH, target and share stop with exit 2 and a message, not a traceback.
test("budget: without node on PATH, target and share stop with exit 2", () => {
  const python = spawnSync("python3", ["-c", "import sys; print(sys.executable)"], { encoding: "utf8" }).stdout.trim();
  const run = (root, ...a) => spawnSync(python, ["scripts/budget.py", ...a], { encoding: "utf8", env: { PATH: tmp(), BUDGET_ROOT: root } });
  for (const r of [run(repo(), "target", unitOf("- [ ] T1 [head] a\n")), run(repo({ "specs/P001-X/tasks.md": "- [x] T1 [head] a\n", "plan/cost-ledger.csv": LEDGER_HEAD }), "share")]) {
    assert.equal(r.status, 2);
    assert.equal(r.stderr, "budget.py: node is not on PATH, and scripts/task-lines.mjs needs it to read the task lines\n");
  }
});
