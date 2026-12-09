// P001-A.GP GP2 (spec R1-R8): scripts/cost-report.py prices and names a session's calls; scripts/budget.py logs, targets, caps, forecasts and shares.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const call = (id, model, usage, ts = "2026-12-09T10:00:00Z") =>
  JSON.stringify({ type: "assistant", timestamp: ts, message: { id, model, usage } });
const tmp = () => mkdtempSync(join(tmpdir(), "budget-"));
const put = (file, text) => { mkdirSync(join(file, ".."), { recursive: true }); writeFileSync(file, text); };

// A transcript folder: agents is a list of [name, description, call lines]; main is the session's own call lines.
function transcript(agents, main = []) {
  const base = tmp(), dir = join(base, "s1");
  mkdirSync(join(dir, "subagents"), { recursive: true });
  for (const [n, desc, lines] of agents) {
    put(join(dir, "subagents", `agent-${n}.jsonl`), lines.join("\n"));
    put(join(dir, "subagents", `agent-${n}.meta.json`), JSON.stringify({ description: desc }));
  }
  put(join(base, "s1.jsonl"), main.join("\n"));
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
  // a zero-token entry is skipped, and the priced models are priced as themselves
  const dir = transcript([["a", "build x", [call("m1", "<synthetic>", { input_tokens: 0, output_tokens: 0 }), call("m2", "claude-fable-5-2", out), call("m3", "claude-sonnet-5-5", out), call("m4", "claude-opus-5-5", out), call("m5", "claude-haiku-4-5", out)]]]);
  const r = rows(dir);
  const by = Object.fromEntries(r.map((x) => [x.model, x.dollars]));
  assert.deepEqual(by, { "claude-fable-5-2": 40, "claude-sonnet-5-5": 10, "claude-opus-5-5": 20, "claude-haiku": 5 });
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
    ["a", "A02:build one", [call("m1", "claude-sonnet-5-5", u, T), call("m2", "claude-sonnet-5-5", u, T)]],
    ["b", "A02:review", [call("m3", "claude-opus-5-5", u, T)]],
  ], [call("m4", "claude-opus-5-5", u, T)]);
  const r = budget(root, "log", "--dir", dir, "--since", "2026-12-09T18:30:00Z", "--until", "2026-12-11T00:00:00Z");
  assert.equal(r.status, 0, r.stderr);
  const lines = readFileSync(join(root, "plan/cost-ledger.csv"), "utf8").trim().split("\n");
  assert.equal(lines[0], "date,unit,model,job,tokens,dollars,note");
  assert.equal(lines[1], OLD.trim()); // older rows untouched, tokens empty
  assert.equal(lines.length, 5);
  assert.ok(lines.some((l) => l.startsWith("2026-12-10,A02,claude-sonnet-5-5,build,2000000,20")));
  assert.ok(lines.some((l) => l.startsWith("2026-12-10,A02,claude-opus-5-5,review,1000000,20")));
  assert.ok(lines.some((l) => l.startsWith("2026-12-10,orchestrator,claude-opus-5-5,")));
  assert.match(lines[2], /2026-12-09T18:30:00Z/);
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
  // A02 is done: measured 40 of its 80 target, ratio 0.5. Left: A03 52 + P019 70 + P100 150 + W0-tools 410 + P001 52 = 734.
  const r = budget(repo({ "plan/MAP.md": map, "plan/cost-ledger.csv": ledger }), "forecast");
  assert.equal(r.status, 0, r.stderr);
  assert.equal(r.stdout.trim().split("\n").length, 1);
  assert.match(r.stdout, /forecast \$407\b/); // 40 spent + 0.5 * 734 = 407
  // no MAP.md: nothing done, ratio 1: 40 + 80 + 734 = 854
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
