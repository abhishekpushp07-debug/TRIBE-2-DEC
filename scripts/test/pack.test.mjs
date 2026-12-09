// R9, R10 (P001-A.GP-tools): scripts/pack.mjs builds one context pack from a JSON job.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, mkdirSync, rmSync, writeFileSync, readFileSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const PACK = resolve("scripts/pack.mjs");
const built = () => assert.ok(existsSync(PACK), "scripts/pack.mjs does not exist yet");
const PLAN = [
  "# Plan", "", "---", "",
  "**Rule 1 · First.** Alpha line.", "second line of one.", "",
  "**Rule 2 · Second.** Beta line.", "**Rule 3 · Third.** Gamma line.", "---", "after the rule",
  "**Rule 4 · Fourth.** Delta line.", "## A heading", "**Rule 5 · Fifth.** Last.", "",
].join("\n");
const DETAIL = [
  "# Detail", "intro", "## 1. One", "one body", "### 1.1 Sub", "sub body", "### 1.2 Sub two", "sub two body",
  "## 2. Two", "two body", "#### 2.0.1 deep", "deep body", "## 3. Three", "three body", "",
].join("\n");

function fixture() {
  const dir = mkdtempSync(join(tmpdir(), "pack-"));
  mkdirSync(join(dir, "docs")); mkdirSync(join(dir, "src"));
  writeFileSync(join(dir, "GODS-PLAN.md"), PLAN);
  writeFileSync(join(dir, "docs", "CLAUDE-DETAIL.md"), DETAIL);
  writeFileSync(join(dir, "card.md"), "CARD one\n");
  writeFileSync(join(dir, "src", "a.js"), "l1\nl2\nl3\nl4\nl5\n");
  writeFileSync(join(dir, "out.txt"), "TESTS ok\n");
  return dir;
}
function pack(dir, job, out = "pack.md") {
  built(); rmSync(join(dir, out), { force: true });
  writeFileSync(join(dir, "job.json"), JSON.stringify(job));
  const r = spawnSync("node", [PACK, "job.json", out], { cwd: dir, encoding: "utf8" });
  return { ...r, text: existsSync(join(dir, out)) ? readFileSync(join(dir, out), "utf8") : null };
}
const section = (text, name) => assert.notEqual(text, null, "the pack was not written") ?? text.split(new RegExp(`^# ${name}$`, "m"))[1]?.split(/^# (?:rules|detail|cards|task|files|diff|tests|lens)$/m)[0];

test("pack: a rule is cut exactly", () => {
  const d = fixture();
  const r = pack(d, { task: "t", rules: [1, 2, 3, 4, 5] });
  assert.equal(r.status, 0, r.stderr);
  const rules = section(r.text, "rules");
  assert.equal(rules.trim(), [
    "**Rule 1 · First.** Alpha line.\nsecond line of one.",
    "**Rule 2 · Second.** Beta line.",
    "**Rule 3 · Third.** Gamma line.",
    "**Rule 4 · Fourth.** Delta line.",
    "**Rule 5 · Fifth.** Last.",
  ].join("\n\n"));
  assert.doesNotMatch(rules, /after the rule|A heading|---/);
  // a rule is cut from its own line: only the asked one appears
  const one = section(pack(d, { task: "t", rules: [2] }).text, "rules");
  assert.match(one, /Beta line\./); assert.doesNotMatch(one, /Alpha|Gamma/);
  // unknown rule number: exit 2, naming it
  const bad = pack(d, { task: "t", rules: [99] });
  assert.equal(bad.status, 2); assert.match(bad.stderr, /99/); assert.equal(bad.text, null);
  // the real repository: rules 42 and 44 are in the pack byte for byte, and detail section 2
  const plan = readFileSync("GODS-PLAN.md", "utf8").split("\n");
  built();
  writeFileSync(join(d, "real.json"), JSON.stringify({ task: "t", rules: [42, 44], detail: ["2"] }));
  const real = spawnSync("node", [PACK, join(d, "real.json"), join(d, "real.md")], { encoding: "utf8" });
  assert.equal(real.status, 0, real.stderr);
  const text = readFileSync(join(d, "real.md"), "utf8");
  for (const n of [42, 44]) {
    const line = plan.find((l) => l.startsWith(`**Rule ${n} ·`));
    assert.ok(line); assert.ok(text.includes(line + "\n"), `rule ${n} byte for byte`);
  }
  assert.match(real.stdout, /\d+/);
  const detail = readFileSync("docs/CLAUDE-DETAIL.md", "utf8");
  const from = detail.indexOf("\n## 2. ") + 1;
  const expected = detail.slice(from, detail.indexOf("\n## 3. ")).trimEnd();
  assert.ok(text.includes(expected + "\n"), "detail section 2 byte for byte");
});

test("pack: a detail section is cut exactly", () => {
  const d = fixture();
  const get = (...detail) => pack(d, { task: "t", detail });
  const two = section(get("2").text, "detail");
  assert.equal(two.trim(), "## 2. Two\ntwo body\n#### 2.0.1 deep\ndeep body");
  // a subsection ends at the next heading of the same or a higher level
  assert.equal(section(get("1.1").text, "detail").trim(), "### 1.1 Sub\nsub body");
  // a higher level section holds its subsections
  assert.equal(section(get("1").text, "detail").trim(), "## 1. One\none body\n### 1.1 Sub\nsub body\n### 1.2 Sub two\nsub two body");
  // the section number must match whole: "1.1" is not "1.10", "2" is not "2.0.1"
  const r = get("9");
  assert.equal(r.status, 2); assert.match(r.stderr, /9/); assert.equal(r.text, null);
});

test("pack: the same job gives the same bytes", () => {
  const d = fixture();
  const job = {
    task: "do it", rules: [2, 1], detail: ["2"], cards: ["card.md"],
    files: [{ path: "src/a.js", lines: "2-3" }], tests: "out.txt", lens: "facts",
  };
  const a = pack(d, job, "a.md"), b = pack(d, job, "b.md");
  assert.equal(a.status, 0, a.stderr);
  assert.equal(a.text, b.text);
  // the order is fixed, whatever the key order of the job
  const shuffled = { lens: "facts", tests: "out.txt", files: job.files, cards: job.cards, detail: job.detail, rules: job.rules, task: job.task };
  assert.equal(pack(d, shuffled, "c.md").text, a.text);
  assert.match(a.text, /^# rules$[\s\S]*^# detail$[\s\S]*^# cards$[\s\S]*^# task$[\s\S]*^# files$[\s\S]*^# tests$[\s\S]*^# lens$/m);
  assert.ok(a.text.indexOf("Beta line.") < a.text.indexOf("Alpha line."), "rules in the job's order");
  assert.match(a.text, /^l2\nl3$/m); assert.doesNotMatch(a.text, /^l[145]$/m);
  assert.match(a.text, /CARD one/); assert.match(a.text, /TESTS ok/);
  // a missing file and a bad line range are errors that name the culprit
  for (const [files, name] of [[[{ path: "nope.js", lines: "1-2" }], /nope\.js/], [[{ path: "src/a.js", lines: "4-9" }], /4-9/], [[{ path: "src/a.js", lines: "3-2" }], /3-2/]]) {
    const r = pack(d, { task: "t", files }, "e.md");
    assert.equal(r.status, 2); assert.match(r.stderr, name); assert.equal(r.text, null);
  }
  assert.equal(pack(d, { task: "t", cards: ["gone.md"] }, "e.md").status, 2);
  assert.equal(pack(d, { task: "t", tests: "gone.txt" }, "e.md").status, 2);
  // a git range gives its diff
  const git = (...a) => spawnSync("git", ["-c", "user.name=t", "-c", "user.email=t@t", ...a], { cwd: d, encoding: "utf8" });
  git("init", "-q"); git("add", "src"); git("commit", "-qm", "one");
  writeFileSync(join(d, "src", "a.js"), "l1\nCHANGED\nl3\nl4\nl5\n"); git("commit", "-qam", "two");
  const df = pack(d, { task: "t", diff: "HEAD~1..HEAD" }, "d.md");
  assert.equal(df.status, 0, df.stderr);
  assert.match(section(df.text, "diff"), /^\+CHANGED$/m);
  assert.equal(pack(d, { task: "t", diff: "nope..nada" }, "e.md").status, 2);
});

test("pack: the lens is last", () => {
  const d = fixture();
  const base = { task: "t", rules: [1], detail: ["2"], cards: ["card.md"], tests: "out.txt" };
  const a = pack(d, { ...base, lens: "LENS-ALPHA" }, "a.md"), b = pack(d, { ...base, lens: "LENS-BETA" }, "b.md");
  assert.equal(a.status, 0, a.stderr);
  const cut = (t) => t.slice(0, t.lastIndexOf("# lens"));
  assert.ok(cut(a.text).length > 100);
  assert.equal(cut(a.text), cut(b.text), "the prefix is byte-identical");
  assert.match(a.text, /^# lens\nLENS-ALPHA\n$/m);
  assert.ok(a.text.endsWith("LENS-ALPHA\n"));
  assert.ok(a.text.lastIndexOf("# lens") > a.text.lastIndexOf("# tests"));
  assert.doesNotMatch(a.text, /LENS-BETA/);
  // no lens: no lens heading; no task: error
  assert.doesNotMatch(pack(d, base, "n.md").text, /^# lens$/m);
  assert.equal(pack(d, { rules: [1] }, "e.md").status, 2);
});

test("pack: an oversize pack is refused with its parts", () => {
  const d = fixture();
  writeFileSync(join(d, "big.txt"), "x".repeat(75001) + "\n");
  const r = pack(d, { task: "t", rules: [1], tests: "big.txt" }, "big.md");
  assert.equal(r.status, 2, r.stderr);
  assert.equal(r.text, null, "nothing is written");
  assert.match(r.stderr, /tests\D+25001\b/);
  assert.match(r.stderr, /rules\D+\d+/); assert.match(r.stderr, /task\D+\d+/);
  // exactly at the cap is written: 75000 bytes of the whole pack = 25000 tokens
  const ok = pack(d, { task: "t" }, "ok.md");
  assert.equal(ok.status, 0, ok.stderr);
  const size = Buffer.byteLength(ok.text);
  writeFileSync(join(d, "fill.txt"), "y".repeat(75000 - size - "# tests\n".length - 2));
  const edge = pack(d, { task: "t", tests: "fill.txt" }, "edge.md");
  assert.equal(edge.status, 0, edge.stderr);
  assert.notEqual(edge.text, null, "a pack of exactly 25,000 tokens is written");
  assert.equal(Math.ceil(Buffer.byteLength(edge.text) / 3), 25000);
  assert.equal(edge.status, 0, edge.stderr);
  assert.match(edge.stdout, /25000/);
});

test("pack: a detail number matches whole", () => {
  const d = fixture();
  writeFileSync(join(d, "docs", "CLAUDE-DETAIL.md"), "# D\n## 10. Ten\nten body\n## 1.5 Half\nhalf body\n## 1. One\none body\n");
  const one = section(pack(d, { task: "t", detail: ["1"] }).text, "detail");
  assert.equal(one.trim(), "## 1. One\none body");
});

test("pack: a one-line range is allowed", () => {
  const d = fixture();
  const r = pack(d, { task: "t", files: [{ path: "src/a.js", lines: "2-2" }] });
  assert.equal(r.status, 0, r.stderr);
  assert.ok(r.text.includes("## src/a.js 2-2\nl2\n"));
});

test("pack: a range past the last line is refused", () => {
  const d = fixture();
  const r = pack(d, { task: "t", files: [{ path: "src/a.js", lines: "1-6" }] });
  assert.equal(r.status, 2); assert.match(r.stderr, /1-6/); assert.equal(r.text, null);
});

test("pack: diff comes before tests", () => {
  const d = fixture();
  const git = (...a) => spawnSync("git", ["-c", "user.name=t", "-c", "user.email=t@t", ...a], { cwd: d, encoding: "utf8" });
  git("init", "-q"); git("add", "src"); git("commit", "-qm", "one");
  writeFileSync(join(d, "src", "a.js"), "l1\nCHANGED\nl3\nl4\nl5\n"); git("commit", "-qam", "two");
  const r = pack(d, { task: "t", diff: "HEAD~1..HEAD", tests: "out.txt" });
  assert.equal(r.status, 0, r.stderr);
  assert.ok(r.text.indexOf("# diff\n") > -1 && r.text.indexOf("# diff\n") < r.text.indexOf("# tests\n"));
});

test("pack: cards are separated by one blank line", () => {
  const d = fixture();
  writeFileSync(join(d, "card2.md"), "CARD two\n");
  const r = pack(d, { task: "t", cards: ["card.md", "card2.md"] });
  assert.equal(r.status, 0, r.stderr);
  assert.ok(r.text.includes("## card.md\nCARD one\n\n\n## card2.md\nCARD two\n"));
});

test("pack: parts are separated by one blank line", () => {
  const d = fixture();
  assert.equal(pack(d, { task: "t", lens: "L" }).text, "# task\nt\n\n# lens\nL\n");
});

test("pack: a file excerpt opens with its range", () => {
  const d = fixture();
  const r = pack(d, { task: "t", files: [{ path: "src/a.js", lines: "2-3" }] });
  assert.ok(r.text.includes("## src/a.js 2-3\nl2\nl3\n"));
});
