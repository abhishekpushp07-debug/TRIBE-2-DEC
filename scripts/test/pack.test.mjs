// R9, R10 (P001-A.GP-tools): scripts/pack.mjs builds one context pack from a JSON job.
import { after, afterEach, test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, mkdirSync, readdirSync, rmSync, writeFileSync, readFileSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const PACK = resolve("scripts/pack.mjs");
// R46 (K8): every fixture of this file lies under one prefix of its own, with the pid, so no other run shares it; each is
// removed after its test, failed or not, and the last hook checks that none is left.
const PREFIX = `gp-pack-${process.pid}-`, made = [];
const tmp = () => { const d = mkdtempSync(join(tmpdir(), PREFIX)); made.push(d); return d; };
afterEach(() => { for (const d of made.splice(0)) rmSync(d, { recursive: true, force: true, maxRetries: 3 }); });
after(() => assert.deepEqual(readdirSync(tmpdir()).filter((n) => n.startsWith(PREFIX)), [], "the tool tests leave no temp folder"));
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
  const dir = tmp();
  mkdirSync(join(dir, "docs")); mkdirSync(join(dir, "src"));
  writeFileSync(join(dir, "GODS-PLAN.md"), PLAN);
  writeFileSync(join(dir, "docs", "CLAUDE-DETAIL.md"), DETAIL);
  writeFileSync(join(dir, "card.md"), "CARD one\n");
  writeFileSync(join(dir, "src", "a.js"), "l1\nl2\nl3\nl4\nl5\n");
  writeFileSync(join(dir, "out.txt"), "TESTS ok\n");
  return dir;
}
function pack(dir, job, out = "pack.md", env = process.env) {
  built(); rmSync(join(dir, out), { force: true });
  writeFileSync(join(dir, "job.json"), JSON.stringify(job));
  const r = spawnSync("node", [PACK, "job.json", out], { cwd: dir, encoding: "utf8", env, timeout: 15000 });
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

test("pack: cards are separated by two blank lines", () => {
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

// two commits in a fresh repository: src/a.js and src/b.js both change in the second
function repo(d) {
  const git = (...a) => spawnSync("git", ["-c", "user.name=t", "-c", "user.email=t@t", ...a], { cwd: d, encoding: "utf8" });
  writeFileSync(join(d, "src", "b.js"), "b1\nb2\n");
  git("init", "-q"); git("add", "src"); git("commit", "-qm", "one");
  writeFileSync(join(d, "src", "a.js"), "l1\nCHANGED\nl3\nl4\nl5\n");
  writeFileSync(join(d, "src", "b.js"), "b1\nBCHANGED\n");
  git("commit", "-qam", "two");
}

test("pack: a diff can be restricted to paths", () => {
  const d = fixture(); repo(d);
  const one = pack(d, { task: "t", diff: "HEAD~1..HEAD -- src/a.js" });
  assert.equal(one.status, 0, one.stderr);
  const diff = section(one.text, "diff");
  assert.match(diff, /^\+CHANGED$/m); assert.doesNotMatch(diff, /BCHANGED|b\.js/);
  const two = pack(d, { task: "t", diff: "HEAD~1..HEAD -- src/a.js src/b.js" });
  assert.match(section(two.text, "diff"), /^\+CHANGED$/m); assert.match(section(two.text, "diff"), /^\+BCHANGED$/m);
  const all = pack(d, { task: "t", diff: "HEAD~1..HEAD" });
  assert.match(section(all.text, "diff"), /^\+BCHANGED$/m);
});

test("pack: the diff ignores user git settings", () => {
  const d = fixture(); repo(d);
  const cfg = join(d, "gitconfig");
  writeFileSync(cfg, "[color]\n\tui = always\n\tdiff = always\n[diff]\n\tnoprefix = true\n\tmnemonicPrefix = true\n\texternal = echo EXTERNAL\n");
  const env = { ...process.env, GIT_CONFIG_GLOBAL: cfg, GIT_CONFIG_SYSTEM: "/dev/null", HOME: d, XDG_CONFIG_HOME: d };
  const r = pack(d, { task: "t", diff: "HEAD~1..HEAD -- src/a.js" }, "pack.md", env);
  assert.equal(r.status, 0, r.stderr);
  const diff = section(r.text, "diff");
  assert.doesNotMatch(diff, /\x1b/, "no colour codes");
  assert.doesNotMatch(diff, /EXTERNAL/, "no external diff tool");
  assert.match(diff, /^--- a\/src\/a\.js$/m); assert.match(diff, /^\+\+\+ b\/src\/a\.js$/m);
  // the same bytes as with no user settings at all
  const plain = pack(d, { task: "t", diff: "HEAD~1..HEAD -- src/a.js" }, "plain.md", { ...process.env, GIT_CONFIG_GLOBAL: "/dev/null", GIT_CONFIG_SYSTEM: "/dev/null" });
  assert.equal(r.text, plain.text);
  // an option is not a revision or a path: nothing is run, nothing is written
  for (const diff of ["--output=x", "--output=x HEAD~1..HEAD", "HEAD~1..HEAD --output=x", "HEAD~1..HEAD -- --output=x", "HEAD~1..HEAD -- src/a.js --output=x", "-x..HEAD", "HEAD~1..HEAD -- ", "HEAD~1..HEAD --", "HEAD~1", "", " HEAD~1..HEAD", "HEAD~1..HEAD  -- src/a.js"]) {
    const bad = pack(d, { task: "t", diff }, "bad.md");
    assert.equal(bad.status, 2, `${JSON.stringify(diff)}: ${bad.stderr}`); assert.equal(bad.text, null);
    assert.equal(existsSync(join(d, "x")), false, `${JSON.stringify(diff)} wrote a file`);
  }
});

test("pack: diff.context and orderFile do not change the bytes", () => {
  const d = fixture(); repo(d);
  const git = (...a) => spawnSync("git", ["-c", "user.name=t", "-c", "user.email=t@t", ...a], { cwd: d, encoding: "utf8" });
  // a long file changed in two places 8 lines apart, so context and inter-hunk settings show in the bytes; c.js is renamed
  const long = (x, y) => Array.from({ length: 30 }, (_, i) => (i === 9 ? x : i === 17 ? y : `n${i}`)).join("\n") + "\n";
  writeFileSync(join(d, "src", "long.js"), long("o9", "o17"));
  writeFileSync(join(d, "src", "c.js"), "c1\nc2\nc3\nc4\nc5\nc6\n");
  git("add", "src"); git("commit", "-qm", "three");
  writeFileSync(join(d, "src", "long.js"), long("N9", "N17"));
  writeFileSync(join(d, "src", "a.js"), "l1\nCHANGED\nl3\nl4\nl5\nl6\n");
  git("mv", "src/c.js", "src/e.js"); git("commit", "-qam", "four");
  const job = { task: "t", diff: "HEAD~1..HEAD" };
  const env = (more = {}) => { const e = { ...process.env, GIT_CONFIG_GLOBAL: "/dev/null", GIT_CONFIG_SYSTEM: "/dev/null", ...more }; delete e.GIT_CONFIG_NOSYSTEM; return e; };
  const want = pack(d, job, "clean.md", env());
  assert.equal(want.status, 0, want.stderr);
  const base = section(want.text, "diff");
  assert.equal(base.slice(base.indexOf("a/src/long.js")).match(/^@@ /gm).length, 2, "two hunks at three lines of context");
  assert.ok(base.indexOf("a/src/a.js") < base.indexOf("a/src/long.js"), "path order is git's own");
  assert.match(base, /^deleted file mode/m); assert.doesNotMatch(base, /rename from/, "no rename detection");
  assert.match(base, /^index [0-9a-f]{12}\.\.[0-9a-f]{12} /m, "twelve hex digits (R45)");
  // through the repository's own config, which GIT_CONFIG_GLOBAL does not reach
  const order = join(d, "order.txt"); writeFileSync(order, "src/long.js\nsrc/b.js\nsrc/a.js\n");
  for (const [k, v] of [["diff.context", "12"], ["diff.interHunkContext", "20"], ["diff.orderFile", order], ["diff.renames", "false"],
    ["color.diff", "always"], ["color.ui", "always"], ["diff.external", "echo EXTERNAL"], ["diff.noprefix", "true"], ["diff.mnemonicPrefix", "true"]]) git("config", k, v);
  const local = pack(d, job, "local.md", env());
  assert.equal(local.status, 0, local.stderr);
  assert.equal(local.text, want.text, "repository settings must not change the bytes");
  // through a global and a system config file, which the job must not read
  const cfg = join(d, "global.cfg"); writeFileSync(cfg, "[core]\n\tabbrev = 14\n[diff]\n\tcontext = 12\n\torderFile = " + order + "\n");
  const sys = join(d, "system.cfg"); writeFileSync(sys, "[core]\n\tabbrev = 13\n");
  git("config", "--remove-section", "diff"); git("config", "--remove-section", "color");
  const global = pack(d, job, "global.md", env({ GIT_CONFIG_GLOBAL: cfg, HOME: d, XDG_CONFIG_HOME: d }));
  assert.equal(global.text, want.text, "global settings must not change the bytes");
  const system = pack(d, job, "system.md", env({ GIT_CONFIG_SYSTEM: sys }));
  assert.equal(system.text, want.text, "system settings must not change the bytes");
});

// Fixes after the Rule 70 review of round 2 (R45).
test("pack: attributes, GIT_DIFF_OPTS and repository settings do not change the bytes", () => {
  // R2c K4, R2a K11: a diff driver named in the repository's attributes file, binary and textconv attributes in
  // .git/info/attributes, the repository's own settings, and GIT_DIFF_OPTS, GIT_CONFIG_COUNT and GIT_CONFIG_PARAMETERS.
  const d = fixture(); repo(d);
  const git = (...a) => spawnSync("git", ["-c", "user.name=t", "-c", "user.email=t@t", ...a], { cwd: d, encoding: "utf8" });
  const files = (v) => ({ "src/long.js": Array.from({ length: 30 }, (_, i) => (i === 15 ? `${v}15` : `n${i}`)).join("\n") + "\n",
    "src/blank.js": `x1\n\n${v}3\nx4\n`, "src/\u00e9.js": `${v}e\n`, "src/bin.js": `k1\n${v}k2\n`, "src/tc.js": `t1\n${v}t2\n` });
  for (const v of ["n", "N"]) { for (const [p, text] of Object.entries(files(v))) writeFileSync(join(d, p), text); git("add", "src"); git("commit", "-qm", v); }
  const job = { task: "t", diff: "HEAD~1..HEAD" }, clean = { ...process.env, GIT_CONFIG_GLOBAL: "/dev/null", GIT_CONFIG_NOSYSTEM: "1" };
  for (const k of Object.keys(clean)) if (/^GIT_CONFIG_(COUNT|KEY_|VALUE_|PARAMETERS)/.test(k)) delete clean[k];
  const want = pack(d, job, "clean.md", clean);
  assert.equal(want.status, 0, want.stderr);
  const diff = section(want.text, "diff");
  // The bytes as git gives them with no settings: quoted paths, a blank context line as one space, a text diff of every file.
  assert.match(diff, /^diff --git "a\/src\/\\303\\251\.js" "b\/src\/\\303\\251\.js"$/m);
  assert.match(diff, /^-n3\n\+N3\n \nx4|^ x1\n \n-n3$/m);
  assert.match(diff, /^-nk2\n\+Nk2$/m); assert.match(diff, /^-nt2\n\+Nt2$/m);
  assert.match(diff, /^@@ -13,7 \+13,7 @@ n11$/m); assert.match(diff, /^index [0-9a-f]{12}\.\.[0-9a-f]{12} /m);
  writeFileSync(join(d, "attrs"), "src/long.js diff=fn\n");
  writeFileSync(join(d, ".git", "info", "attributes"), "src/bin.js -diff\nsrc/tc.js diff=tc\n");
  for (const [k, v] of [["core.attributesFile", join(d, "attrs")], ["diff.fn.xfuncname", "^n[0-5]$"], ["diff.tc.textconv", "sed -e s/^/TC:/"],
    ["diff.suppressBlankEmpty", "true"], ["core.quotePath", "false"], ["core.abbrev", "20"]]) git("config", k, v);
  mkdirSync(join(d, "xdg", "git"), { recursive: true }); writeFileSync(join(d, "xdg", "git", "attributes"), "*.js -diff\n");
  const env = { ...clean, GIT_DIFF_OPTS: "-u0", GIT_CONFIG_COUNT: "1", GIT_CONFIG_KEY_0: "diff.context", GIT_CONFIG_VALUE_0: "0",
    GIT_CONFIG_PARAMETERS: "'diff.noprefix'='true'", HOME: d, XDG_CONFIG_HOME: join(d, "xdg") };
  const got = pack(d, job, "set.md", env);
  assert.equal(got.status, 0, got.stderr);
  assert.equal(got.text, want.text);
});

test("pack: git runs with only PATH, LC_ALL=C and the pack's own settings", () => {
  // R45 (K4, K11): a git first on PATH notes the environment it is given, then runs the real git with it. It notes only what
  // the check needs (how many other variables, the names of other GIT_ ones, and the values it expects), so that a failure
  // never prints the environment's values.
  const d = fixture(); repo(d);
  const real = spawnSync("sh", ["-c", "command -v git"], { encoding: "utf8" }).stdout.trim(), bin = join(d, "bin"), seen = join(d, "git-env.json");
  // R52 (R3 L1): the whitelist carries the five variables of the git runner, and git's first arguments are its three settings.
  const PATH = `${bin}:${process.env.PATH}`, want = { LC_ALL: "C", GIT_NO_REPLACE_OBJECTS: "1", GIT_GRAFT_FILE: "/dev/null", GIT_CONFIG_NOSYSTEM: "1", GIT_CONFIG_GLOBAL: "/dev/null", GIT_ATTR_NOSYSTEM: "1" };
  mkdirSync(bin);
  writeFileSync(join(bin, "git"), [`#!${process.execPath}`, `const e = process.env, mine = ["PATH", ...${JSON.stringify(Object.keys(want))}], others = Object.keys(e).filter((k) => !mine.includes(k));`,
    `require("node:fs").writeFileSync(${JSON.stringify(seen)}, JSON.stringify({ others: others.length, git: others.filter((k) => k.startsWith("GIT_")).sort(), path: e.PATH === ${JSON.stringify(PATH)}, args: process.argv.slice(2, 14),`,
    `  ...Object.fromEntries(mine.slice(1).map((k) => [k, e[k] ?? null])) }));`,
    `process.exitCode = require("node:child_process").spawnSync(${JSON.stringify(real)}, process.argv.slice(2), { stdio: "inherit" }).status ?? 1;`, ""].join("\n"), { mode: 0o755 });
  const r = pack(d, { task: "t", diff: "HEAD~1..HEAD" }, "pack.md", { ...process.env, PATH, GIT_DIFF_OPTS: "-u0", GIT_DIR: join(d, ".git"), HOME: d, LANG: "C.UTF-8" });
  assert.equal(r.status, 0, r.stderr);
  assert.ok(existsSync(seen), "the git first on PATH did not run: PATH did not reach git");
  // R59, R60: and no commit-graph or signature check; R68: and no graft advice before an error.
  const args = ["-c", "core.fsmonitor=false", "-c", "core.hooksPath=/dev/null", "-c", "core.attributesFile=/dev/null", "-c", "core.commitGraph=false", "-c", "log.showSignature=false",
    "-c", "advice.graftFileDeprecated=false"];
  assert.deepEqual(JSON.parse(readFileSync(seen, "utf8")), { others: 0, git: [], path: true, args, ...want });
});

test("pack: a replace ref does not change the bytes", () => {
  // R3 L1 (v), R52: `git replace HEAD~1 HEAD` made the range's first commit read as its last, so the diff was empty.
  const d = fixture(); repo(d);
  const job = { task: "t", diff: "HEAD~1..HEAD" }, want = pack(d, job, "want.md");
  assert.equal(want.status, 0, want.stderr); assert.match(section(want.text, "diff"), /^\+CHANGED$/m);
  const ids = spawnSync("git", ["rev-parse", "HEAD~1", "HEAD"], { cwd: d, encoding: "utf8" }).stdout.trim().split("\n");
  assert.equal(spawnSync("git", ["replace", ...ids], { cwd: d }).status, 0);
  const got = pack(d, job, "got.md");
  assert.equal(got.status, 0, got.stderr); assert.equal(got.text, want.text);
});

test("pack: a detail item that is not a number exits 2", () => {
  const d = fixture();
  for (const item of ["1.*", ".*", "1|2", "1.", ".1", "1..2", "a", "", " 1", "1 ", "1\n", "1.1x", "x1", "-1", 1, 1.5, null, true, ["1"], {}]) {
    const r = pack(d, { task: "t", detail: ["2", item] }, "bad.md");
    assert.equal(r.status, 2, `${JSON.stringify(item)}: ${r.stderr}`); assert.equal(r.text, null);
    assert.match(r.stderr, /^pack: detail item /, "a message, not a stack trace");
    assert.ok(r.stderr.includes(JSON.stringify(item)), `the message names ${JSON.stringify(item)}: ${r.stderr}`);
  }
  // literal section numbers still work
  const ok = pack(d, { task: "t", detail: ["1", "1.1", "2.0.1"] }, "ok.md");
  assert.equal(ok.status, 0, ok.stderr);
});

test("pack: a bad job exits 2", () => {
  const d = fixture(); repo(d);
  const bad = [
    null, [], "task", 7, true, {}, { task: "" }, { task: 5 }, { task: ["t"] },
    { task: "t", rules: 42 }, { task: "t", rules: "1" }, { task: "t", rules: [0] }, { task: "t", rules: [-1] },
    { task: "t", rules: [1.5] }, { task: "t", rules: ["1"] }, { task: "t", rules: [null] }, { task: "t", rules: null },
    { task: "t", detail: "2" }, { task: "t", detail: 2 }, { task: "t", detail: null },
    { task: "t", cards: "card.md" }, { task: "t", cards: [1] }, { task: "t", cards: [null] }, { task: "t", cards: null },
    { task: "t", files: "src/a.js" }, { task: "t", files: [{ path: "src/a.js" }] }, { task: "t", files: [{ lines: "1-2" }] },
    { task: "t", files: [{ path: "src/a.js", lines: 2 }] }, { task: "t", files: [{ path: "src/a.js", lines: ["2-3"] }] }, { task: "t", files: [{ path: 3, lines: "1-2" }] },
    { task: "t", files: ["src/a.js"] }, { task: "t", files: [null] }, { task: "t", files: null },
    { task: "t", diff: 5 }, { task: "t", diff: null }, { task: "t", tests: 5 }, { task: "t", lens: 5 },
  ];
  for (const job of bad) {
    const r = pack(d, job, "bad.md");
    assert.equal(r.status, 2, `${JSON.stringify(job)}: ${r.stderr}`); assert.equal(r.text, null);
    assert.match(r.stderr, /^pack: /, "a message, not a stack trace");
  }
  // a job that is not an object is named so, whatever it holds
  for (const job of [null, [], ["t"], "task", 7, true]) assert.match(pack(d, job, "bad.md").stderr, /^pack: the job must be an object/, JSON.stringify(job));
  // numbers the plan really has are still refused unless they are positive integers
  writeFileSync(join(d, "GODS-PLAN.md"), PLAN + "**Rule 0 · Zero.** Nothing.\n**Rule 1.5 · Half.** Half.\n");
  for (const rules of [[0], [1.5], [1, 0]]) {
    const r = pack(d, { task: "t", rules }, "bad.md");
    assert.equal(r.status, 2, `${JSON.stringify(rules)}: ${r.stderr}`); assert.equal(r.text, null); assert.match(r.stderr, /^pack: rules must be/);
  }
  writeFileSync(join(d, "GODS-PLAN.md"), PLAN);
  // the good forms of the same fields still work
  const ok = pack(d, { task: "t", rules: [1], detail: ["2"], cards: ["card.md"], files: [{ path: "src/a.js", lines: "1-2" }], diff: "HEAD~1..HEAD", tests: "out.txt", lens: "L" }, "ok.md");
  assert.equal(ok.status, 0, ok.stderr);
  assert.equal(pack(d, { task: "t", rules: [], detail: [], cards: [], files: [] }, "empty.md").text, "# task\nt\n");
  // a job that is not JSON
  writeFileSync(join(d, "job.json"), "{nope");
  const r = spawnSync("node", [PACK, "job.json", "x.md"], { cwd: d, encoding: "utf8" });
  assert.equal(r.status, 2);
});

test("pack: usage takes exactly two arguments", () => {
  const d = fixture();
  writeFileSync(join(d, "job.json"), JSON.stringify({ task: "t" }));
  for (const args of [[], ["job.json"], ["job.json", "a.md", "b.md"], ["job.json", "a.md", ""]]) {
    const r = spawnSync("node", [PACK, ...args], { cwd: d, encoding: "utf8" });
    assert.equal(r.status, 2, `${args.length} arguments: ${r.stderr}`); assert.match(r.stderr, /usage/);
    assert.equal(existsSync(join(d, "a.md")), false);
  }
  assert.equal(spawnSync("node", [PACK, "job.json", "a.md"], { cwd: d, encoding: "utf8" }).status, 0);
  // an empty argument is not a path
  assert.equal(spawnSync("node", [PACK, "job.json", ""], { cwd: d, encoding: "utf8" }).status, 2);
});

// a pack of exactly `bytes` bytes: the task part, then a tests part filled with `ch` (of `width` bytes each) and "x" to fit
function sized(d, bytes, ch = "x") {
  const base = Buffer.byteLength(pack(d, { task: "t" }, "base.md").text) + "\n# tests\n".length + 1;
  const width = Buffer.byteLength(ch), n = Math.floor((bytes - base) / width);
  writeFileSync(join(d, "fill.txt"), ch.repeat(n) + "x".repeat(bytes - base - n * width));
  return pack(d, { task: "t", tests: "fill.txt" }, "sized.md");
}

test("pack: a non-ASCII pack is counted in bytes", () => {
  const d = fixture();
  // 40,000 euro signs are 40,000 characters but 120,000 bytes: 40,000 tokens
  writeFileSync(join(d, "euro.txt"), "€".repeat(40000) + "\n");
  const r = pack(d, { task: "t", tests: "euro.txt" }, "euro.md");
  assert.equal(r.status, 2, r.stderr); assert.equal(r.text, null);
  assert.match(r.stderr, /tests: 40000\n/); assert.match(r.stderr, /over 25000/);
  // 26,667 tokens from 26,667 euro signs' worth of characters in 2-byte letters: é is 2 bytes
  writeFileSync(join(d, "e.txt"), "é".repeat(40000) + "\n");
  const e = pack(d, { task: "t", tests: "e.txt" }, "e.md");
  assert.equal(e.status, 2); assert.match(e.stderr, /tests: 26667\n/);
  // a pack just under the cap by characters and under by bytes is written, and its count is in bytes
  const ok = sized(d, 74997, "é");
  assert.equal(ok.status, 0, ok.stderr); assert.equal(Buffer.byteLength(ok.text), 74997);
  assert.ok(ok.text.length < 74997, "the fixture is non-ASCII");
  assert.match(ok.stdout, /: 24999 tokens\n/);
});

test("pack: a pack of 25,001 tokens is refused", () => {
  const d = fixture();
  for (const [bytes, status] of [[75000, 0], [75001, 2], [75002, 2], [75003, 2], [75004, 2]]) {
    const r = sized(d, bytes);
    assert.equal(Buffer.byteLength(r.text ?? "x".repeat(bytes)), bytes);
    assert.equal(r.status, status, `${bytes} bytes: ${r.stderr}`);
    if (status === 2) { assert.equal(r.text, null); assert.match(r.stderr, new RegExp(`${Math.ceil(bytes / 3)} tokens is over 25000`)); }
    else assert.match(r.stdout, /: 25000 tokens\n/);
  }
});

test("pack: trailing blank lines are trimmed from every part", () => {
  const d = fixture();
  writeFileSync(join(d, "card.md"), "CARD one\n\n\n"); writeFileSync(join(d, "out.txt"), "TESTS ok\n\n\n\n");
  repo(d);
  writeFileSync(join(d, "src", "blank.js"), "l1\nl2\n\n\nl5\n");
  const r = pack(d, {
    task: "t\n\n\n", lens: "L\n\n", rules: [1], detail: ["2"], cards: ["card.md"], tests: "out.txt",
    files: [{ path: "src/blank.js", lines: "2-4" }], diff: "HEAD~1..HEAD -- src/b.js",
  });
  assert.equal(r.status, 0, r.stderr);
  assert.doesNotMatch(r.text, /\n\n\n/, "no part leaves a blank run behind");
  assert.ok(r.text.includes("## src/blank.js 2-4\nl2\n\n# diff\n"), "the excerpt's trailing blank lines are trimmed");
  assert.match(section(r.text, "rules"), /^\n\*\*Rule 1 · First\.\*\* Alpha line\.\nsecond line of one\.\n\n$/);
  assert.ok(r.text.includes("CARD one\n\n# task\nt\n\n# files"), "card and task are trimmed");
  assert.ok(r.text.endsWith("# tests\nTESTS ok\n\n# lens\nL\n"));
});

test("pack: a range of 0 or with stray text is refused", () => {
  const d = fixture();
  for (const lines of ["0-2", "0-0", "00-2", "x2-3", "2-3x", " 2-3", "2-3 ", "2-3\n", "2--3", "-2-3", "2", "2-", "-3", "a-b", "", "2–3"]) {
    const r = pack(d, { task: "t", files: [{ path: "src/a.js", lines }] }, "r.md");
    assert.equal(r.status, 2, `${JSON.stringify(lines)}: ${r.stderr}`); assert.equal(r.text, null);
  }
  // the whole file, and each end of it, is allowed
  for (const lines of ["1-5", "1-1", "5-5", "01-02"]) {
    const r = pack(d, { task: "t", files: [{ path: "src/a.js", lines }] }, "r.md");
    assert.equal(r.status, 0, `${lines}: ${r.stderr}`);
  }
  // a file without a final newline: its last line counts
  writeFileSync(join(d, "src", "n.js"), "a\nb");
  assert.equal(pack(d, { task: "t", files: [{ path: "src/n.js", lines: "1-2" }] }).status, 0);
  assert.equal(pack(d, { task: "t", files: [{ path: "src/n.js", lines: "1-3" }] }).status, 2);
});

test("pack: the parts come in the fixed order", () => {
  const d = fixture(); repo(d);
  const r = pack(d, {
    lens: "L", tests: "out.txt", diff: "HEAD~1..HEAD", files: [{ path: "src/a.js", lines: "1-2" }], task: "T",
    cards: ["card.md"], detail: ["2"], rules: [1],
  });
  assert.equal(r.status, 0, r.stderr);
  assert.deepEqual([...r.text.matchAll(/^# (rules|detail|cards|task|files|diff|tests|lens)$/gm)].map((m) => m[1]),
    ["rules", "detail", "cards", "task", "files", "diff", "tests", "lens"]);
});

// Fixes after the fix check of round 4 (R65).
test("pack: diff settings and the worktree's attributes do not change the bytes", () => {
  // R65 (M7): the repository's diff.algorithm, diff.indentHeuristic, diff.relative (with pack run from a subfolder),
  // diff.ignoreSubmodules and diff.submodule, and a diff driver that the worktree's .gitattributes names, changed the bytes.
  const d = fixture(); repo(d);
  const git = (...a) => spawnSync("git", ["-c", "user.name=t", "-c", "user.email=t@t", ...a], { cwd: d, encoding: "utf8" });
  // Myers and histogram cut this change differently; so do the indent heuristic and its absence for i.txt.
  const frob = (fib) => ["#include <stdio.h>", "", ...(fib ? ["int fib(int n)", "{", "    if(n > 2)", "    {", "        return fib(n-1) + fib(n-2);", "    }", "    return 1;", "}", ""] : []),
    "// Frobs foo heartily", "int frobnitz(int foo)", "{", "    int i;", "    for(i = 0; i < 10; i++)", "    {", ...(fib ? [] : ['        printf("Your answer is: ");']), '        printf("%d\\n", foo);', "    }", "}", "",
    ...(fib ? [] : ["int fact(int n)", "{", "    if(n > 1)", "    {", "        return fact(n-1) * n;", "    }", "    return 1;", "}", ""]), "int main(int argc, char **argv)", "{", `    frobnitz(${fib ? "fib" : "fact"}(10));`, "}", ""].join("\n");
  const long = (x) => Array.from({ length: 30 }, (_, i) => (i === 20 ? x : `n${i}`)).join("\n") + "\n";
  const two = (v, files) => { for (const [p, t] of Object.entries(files)) writeFileSync(join(d, p), t); git("add", "src"); git("update-index", "--add", "--cacheinfo", `160000,${v.repeat(40)},mod`); git("commit", "-qm", v); };
  two("1", { "src/f.c": frob(false), "src/i.txt": "1\n2\na\n\nb\n3\n4\n", "src/long.js": long("n20") });
  two("2", { "src/f.c": frob(true), "src/i.txt": "1\n2\na\n\nb\na\n\nb\n3\n4\n", "src/long.js": long("N20") });
  const job = { task: "t", diff: "HEAD~1..HEAD" }, want = pack(d, job, "clean.md");
  assert.equal(want.status, 0, want.stderr);
  const diff = section(want.text, "diff");
  assert.match(diff, /^-Subproject commit 1{40}\n\+Subproject commit 2{40}$/m); assert.match(diff, /^@@ -18,7 \+18,7 @@ n16$/m);
  for (const [k, v] of [["diff.algorithm", "histogram"], ["diff.indentHeuristic", "false"], ["diff.relative", "true"], ["diff.ignoreSubmodules", "all"],
    ["diff.submodule", "log"], ["diff.fn.xfuncname", "^n1[0-2]$"]]) git("config", k, v);
  writeFileSync(join(d, ".gitattributes"), "*.js diff=fn\n"); mkdirSync(join(d, "sub")); writeFileSync(join(d, "sub", "job.json"), JSON.stringify(job));
  const r = spawnSync("node", [PACK, "job.json", "got.md"], { cwd: join(d, "sub"), encoding: "utf8" });
  assert.equal(r.status, 0, r.stderr); assert.equal(readFileSync(join(d, "sub", "got.md"), "utf8"), want.text);
});
