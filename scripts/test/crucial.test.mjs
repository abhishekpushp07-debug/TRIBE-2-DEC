// P001-A.CRUCIAL R1-R4, R6 (D-208; GODS-PLAN.md Rules 29 to 33, 50, 60): `node scripts/crucial.mjs check` keeps crucial paths
// with the head. Each test builds its own repository with git fast-import, then runs the check in it as the gate does.
import { after, afterEach, test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { appendFileSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { withoutGit } from "../hardened-git.mjs";

// R46 of P001-A.GP (K8): every fixture lies under one prefix of its own, with the pid; each is removed after its test.
const PREFIX = `crucial-${process.pid}-`, made = [];
const tmp = () => { const d = mkdtempSync(join(tmpdir(), PREFIX)); made.push(d); return d; };
afterEach(() => { for (const d of made.splice(0)) rmSync(d, { recursive: true, force: true, maxRetries: 3 }); });
after(() => assert.deepEqual(readdirSync(tmpdir()).filter((n) => n.startsWith(PREFIX)), [], "the tests leave no temp folder"));

// The fixtures' own git: no user or system config (no signing, no filter) and none of the caller's GIT_ variables.
const ENV = { ...withoutGit(process.env), GIT_CONFIG_GLOBAL: "/dev/null", GIT_CONFIG_NOSYSTEM: "1" };
const git = (d, args, input) => {
  const r = spawnSync("git", args, { cwd: d, env: ENV, encoding: "utf8", input });
  assert.equal(r.status, 0, `fixture git ${args[0]} failed: ${JSON.stringify(r.stderr)}`);
  return r.stdout;
};
const L = "plan/crucial-paths.txt";
const SONNET = "Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>";
const hands = (name, trailer = SONNET) => `${name}\n\n${trailer}\n`;
const lines100 = Array.from({ length: 100 }, (_, i) => `line ${i}\n`).join("");

const A = "plan/crucial-anchor.txt";
// X1: the anchor is pinned by its full id in plan/crucial-anchor.txt, written here into the working tree only.
const pin = (d, id) => { mkdirSync(join(d, "plan"), { recursive: true }); writeFileSync(join(d, A), `${id}\n`); };
// A repository from a list of commits [name, parents, files, message]. files maps a path to its text, to null (deleted) or to
// ["160000", id] (a gitlink); a merge's files are its changes against its first parent. HEAD is main, at the last commit or at
// head, and the working tree and the index hold it. The anchor file names the first commit that writes the list, or anchor
// (a name; null for no anchor file).
function repo(commits, head = commits.at(-1)[0], anchor = commits.find(([, , files]) => typeof files[L] === "string")?.[0] ?? null) {
  const d = tmp(), mark = new Map(), data = (s) => `data ${Buffer.byteLength(s)}\n${s}\n`;
  let s = "";
  commits.forEach(([name, parents, files, msg = `${name}\n`], i) => {
    mark.set(name, `:${i + 1}`);
    if (!parents.length) s += "reset refs/heads/main\n";
    s += `commit refs/heads/main\nmark :${i + 1}\ncommitter t <> ${1700000000 + 60 * i} +0000\n${data(msg)}`;
    parents.forEach((p, k) => { s += `${k ? "merge" : "from"} ${mark.get(p)}\n`; });
    for (const [p, v] of Object.entries(files)) s += v === null ? `D ${p}\n` : Array.isArray(v) ? `M ${v[0]} ${v[1]} ${p}\n` : `M 100644 inline ${p}\n${data(v)}`;
  });
  s += `reset refs/heads/main\nfrom ${mark.get(head)}\n`;
  git(d, ["init", "-q", "-b", "main"]);
  git(d, ["fast-import", "--quiet", `--export-marks=${join(d, ".git", "marks")}`], s);
  git(d, ["reset", "-q", "--hard"]);
  const ids = new Map(readFileSync(join(d, ".git", "marks"), "utf8").trim().split("\n").map((l) => l.split(" ")));
  const id = (n) => ids.get(mark.get(n));
  if (anchor) pin(d, id(anchor));
  return { d, id, short: (n) => id(n).slice(0, 7), anchor: anchor && id(anchor) };
}

const SCRIPT = join(import.meta.dirname, "..", "crucial.mjs");
// Runs the check in d with the caller's environment and env over it. Its failures are the stderr lines that are not warnings.
function check(d, env = {}) {
  const r = spawnSync(process.execPath, [SCRIPT, "check"], { cwd: d, env: { ...process.env, ...env }, encoding: "utf8" });
  const lines = r.stderr.split("\n").filter(Boolean);
  return { status: r.status, out: r.stdout.trim(), failures: lines.filter((l) => !l.startsWith("warning: ")), warnings: lines.filter((l) => l.startsWith("warning: ")) };
}
const sorted = (a) => [...a].sort();
// The failures, in any order, then the exit code: 1 when there is a failure, else 0.
function expect(c, failures) {
  assert.deepEqual(sorted(c.failures), sorted(failures));
  assert.equal(c.status, failures.length ? 1 : 0);
}
const by = (r, name, path, entry) => `${r.short(name)}: ${path} matches ${entry} (a hands commit)`;
const merged = (r, name, path, entry) => `${r.short(name)}: ${path} matches ${entry} (a hands merge that does not keep each side's version)`;

// R1 The list.
test("crucial: a bad list line fails the check", () => {
  // X3: a .. inside the root is resolved, so only one that leaves it is refused, and a/.. names the whole tree
  const list = ["# a comment", "", "/abs/x.txt", "../b.txt", "a\\b.txt", " lead.txt", "trail.txt ", "tab.txt\t", "**", "..x/y.txt", "ok.txt", "   ", "a/.."].join("\n") + "\n";
  const r = repo([["base", [], { [L]: list, "ok.txt": "1\n", "..x/y.txt": "1\n" }]]);
  const c = check(r.d);
  expect(c, [
    `${L} line 3: starts with /`, `${L} line 4: leaves the repository`, `${L} line 5: holds a backslash`, `${L} line 6: has a space at either end`,
    `${L} line 7: has a space at either end`, `${L} line 8: has a space at either end`, `${L} line 9: is ** alone`,
    `${L} line 12: has a space at either end`, `${L} line 13: names the whole tree`,
  ]);
  assert.deepEqual(c.warnings, []); // "..x" is no .. segment: line 10 is an entry, and it matches
});

test("crucial: exact, folder and pattern entries match as written", () => {
  const paths = ["exact/a.txt", "exact/a.txt.bak", "sub/exact/a.txt", "folder/x/y.txt", "folderx/y.txt", "pat/x.js", "pat/sub/x.js", "pat/x.jsx", "x/pat/y.js", "dot.txt", "dotxtxt"];
  const r = repo([
    ["base", [], { [L]: "exact/a.txt\nfolder/\npat/*.js\ndot.txt\n", ...Object.fromEntries(paths.map((p) => [p, "0\n"])) }],
    ["h1", ["base"], Object.fromEntries(paths.map((p) => [p, "1\n"])), hands("h1")],
  ]);
  expect(check(r.d), [by(r, "h1", "exact/a.txt", "exact/a.txt"), by(r, "h1", "folder/x/y.txt", "folder/"), by(r, "h1", "pat/x.js", "pat/*.js"), by(r, "h1", "dot.txt", "dot.txt")]);
});

test("crucial: a/**/b matches a/b and a/x/y/b, and apps/** matches below apps", () => {
  const paths = ["a/b", "a/x/y/b", "a/x/bb", "ab", "xa/b", "apps/w", "apps/x/y", "appsx/y", "z.txt", "q/r/z.txt", "q/xz.txt"];
  const r = repo([
    ["base", [], { [L]: "a/**/b\napps/**\n**/z.txt\n", ...Object.fromEntries(paths.map((p) => [p, "0\n"])) }],
    ["h1", ["base"], Object.fromEntries(paths.map((p) => [p, "1\n"])), hands("h1")],
  ]);
  expect(check(r.d), [
    by(r, "h1", "a/b", "a/**/b"), by(r, "h1", "a/x/y/b", "a/**/b"), by(r, "h1", "apps/w", "apps/**"), by(r, "h1", "apps/x/y", "apps/**"),
    by(r, "h1", "z.txt", "**/z.txt"), by(r, "h1", "q/r/z.txt", "**/z.txt"),
  ]);
});

test("crucial: CRLF entries match and unmatched entries warn", () => {
  const list = "crucial/a.txt\r\n# a note\r\n\r\nnone/*.md\r\nfolder/\r\n";
  const r = repo([
    ["base", [], { [L]: list, "crucial/a.txt": "0\n" }],
    ["h1", ["base"], { "crucial/a.txt": "1\n" }, hands("h1")],
  ]);
  const c = check(r.d);
  expect(c, [by(r, "h1", "crucial/a.txt", "crucial/a.txt")]);
  assert.deepEqual(c.warnings, [`warning: ${L} line 4: none/*.md matches no tracked file`, `warning: ${L} line 5: folder/ matches no tracked file`]);
  // a warning alone does not fail the check
  const w = check(repo([["base", [], { [L]: list, "crucial/a.txt": "0\n" }]]).d);
  expect(w, []);
  assert.equal(w.warnings.length, 2);
});

test("crucial: a missing list fails the check", () => {
  const c = check(repo([["base", [], { "a.txt": "0\n" }]]).d);
  expect(c, [`${L} is missing`]);
  assert.equal(c.out, "crucial_ok false");
});

// R2 The anchor.
test("crucial: commits the anchor reaches are not judged", () => {
  const r = repo([
    ["r0", [], { "crucial/a.txt": "0\n" }],
    ["h0", ["r0"], { "crucial/a.txt": "1\n" }, hands("h0")],
    ["anchor", ["h0"], { [L]: "crucial/\n" }],
    ["d1", ["anchor"], { "plain.txt": "1\n" }],
    ["h1", ["d1"], { "plain.txt": "2\n" }, hands("h1")],
  ]);
  const c = check(r.d);
  expect(c, []);
  assert.equal(c.out, "crucial_ok true (2 commits judged, 0 task lines judged)");
});

test("crucial: a hands commit on a branch forked before the anchor fails", () => {
  // s1 forks before the anchor, and o1 is a root of its own; both come in through head merges after the anchor. Neither's first
  // parent holds the list, so the anchor's applies.
  const r = repo([
    ["r0", [], { "crucial/a.txt": "0\n", "plain.txt": "0\n" }],
    ["s1", ["r0"], { "crucial/a.txt": "1\n" }, hands("s1")],
    ["o1", [], { "crucial/b.txt": "1\n" }, hands("o1")],
    ["anchor", ["r0"], { [L]: "crucial/\n" }],
    ["m1", ["anchor", "s1"], { "crucial/a.txt": "1\n" }],
    ["m2", ["m1", "o1"], { "crucial/b.txt": "1\n" }],
  ]);
  expect(check(r.d), [by(r, "s1", "crucial/a.txt", "crucial/"), by(r, "o1", "crucial/b.txt", "crucial/")]);
});

test("crucial: a list added on a side branch does not move the anchor", () => {
  // s1 adds the list before the anchor does, on a side branch. h0 is older than the pinned anchor (X1), so the anchor reaches
  // it; s1 would not.
  const r = repo([
    ["r0", [], { "crucial/a.txt": "0\n" }],
    ["h0", ["r0"], { "crucial/a.txt": "1\n" }, hands("h0")],
    ["s1", ["r0"], { [L]: "crucial/\n" }],
    ["anchor", ["h0"], { [L]: "crucial/\n" }],
    ["m1", ["anchor", "s1"], {}],
  ], "m1", "anchor");
  const c = check(r.d);
  expect(c, []);
  assert.equal(c.out, "crucial_ok true (2 commits judged, 0 task lines judged)");
});

test("crucial: the list in force at the parent is used", () => {
  // c1's parent lists b.txt only; c1 itself lists c.txt, HEAD lists c.txt, and the anchor a.txt. f1's parent lists a.txt and a
  // bad line, which fails f1 too.
  const r = repo([
    ["anchor", [], { [L]: "a.txt\n", "a.txt": "0\n", "b.txt": "0\n", "c.txt": "0\n" }],
    ["b1", ["anchor"], { [L]: "b.txt\n" }],
    ["c1", ["b1"], { [L]: "c.txt\n", "a.txt": "1\n", "b.txt": "1\n" }, hands("c1")],
    ["d1", ["c1"], { [L]: "a.txt\n/bad\n" }],
    ["f1", ["d1"], { "a.txt": "2\n", "c.txt": "2\n" }, hands("f1")],
    ["g1", ["f1"], { [L]: "c.txt\n" }],
  ]);
  // c1's change to the list is a change to a crucial path too (X2), though no list names the list
  expect(check(r.d), [by(r, "c1", "b.txt", "b.txt"), by(r, "c1", L, L), `${r.short("f1")}: ${L} at ${r.short("d1")} line 2: starts with /`, by(r, "f1", "a.txt", "a.txt")]);
});

// R3 Hands commits.
const one = (msg, files = { "crucial/a.txt": "1\n" }) => repo([
  ["base", [], { [L]: "crucial/\n", "crucial/a.txt": lines100, "crucial/b.txt": "0\n", "plain.txt": "0\n" }],
  ["c1", ["base"], files, msg],
]);

test("crucial: a hands commit to a crucial path fails", () => {
  const r = one(hands("c1"));
  expect(check(r.d), [by(r, "c1", "crucial/a.txt", "crucial/")]);
});

test("crucial: the failure names the commit, the path and the entry", () => {
  // the first entry that matches is named
  const r = repo([
    ["base", [], { [L]: "docs/\nscripts/**/*.mjs\nscripts/x/\n", "scripts/x/y.mjs": "0\n", "scripts/x/z.txt": "0\n" }],
    ["h1", ["base"], { "scripts/x/y.mjs": "1\n", "scripts/x/z.txt": "1\n" }, hands("h1")],
  ]);
  const c = check(r.d);
  assert.deepEqual(c.failures, [`${r.id("h1").slice(0, 7)}: scripts/x/y.mjs matches scripts/**/*.mjs (a hands commit)`, `${r.id("h1").slice(0, 7)}: scripts/x/z.txt matches scripts/x/ (a hands commit)`]);
  assert.equal(c.status, 1);
  assert.equal(c.out, "crucial_ok false (1 commits judged, 0 task lines judged)");
});

test("crucial: all failures are reported", () => {
  const r = repo([
    ["base", [], { [L]: "crucial/\n", "crucial/a.txt": "0\n", "crucial/b.txt": "0\n" }],
    ["h1", ["base"], { "crucial/a.txt": "1\n", "crucial/b.txt": "1\n" }, hands("h1")],
    ["h2", ["h1"], { "crucial/a.txt": "2\n", "crucial/b.txt": "2\n" }, hands("h2")],
  ]);
  expect(check(r.d), ["h1", "h2"].flatMap((h) => ["a", "b"].map((x) => by(r, h, `crucial/${x}.txt`, "crucial/"))));
});

test("crucial: a head commit to a crucial path passes", () => {
  expect(check(one("c1\n").d), []);
  expect(check(one(hands("c1", "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>")).d), []);
});

test("crucial: a hands commit to an ordinary path passes", () => {
  expect(check(one(hands("c1"), { "plain.txt": "1\n", "docs/new.md": "1\n" }).d), []);
});

test("crucial: a hands delete of a crucial path fails", () => {
  const r = one(hands("c1"), { "crucial/b.txt": null });
  expect(check(r.d), [by(r, "c1", "crucial/b.txt", "crucial/")]);
});

test("crucial: a hands rename out of a crucial path fails", () => {
  const r = one(hands("c1"), { "crucial/a.txt": null, "plain/a.txt": lines100 });
  expect(check(r.d), [by(r, "c1", "crucial/a.txt", "crucial/")]);
});

test("crucial: a hands change to the list itself fails", () => {
  const r = repo([
    ["base", [], { [L]: `${L}\ncrucial/\n`, "crucial/a.txt": "0\n" }],
    ["h1", ["base"], { [L]: `${L}\n` }, hands("h1")],
  ]);
  expect(check(r.d), [by(r, "h1", L, L)]);
});

test("crucial: trailers in any letter case, Sonnet or Haiku, are hands", () => {
  const msgs = {
    h1: hands("h1", "co-authored-by: claude sonnet 4.5 <noreply@anthropic.com>"),
    h2: hands("h2", "CO-AUTHORED-BY: CLAUDE HAIKU 4.5"),
    h3: hands("h3", "Co-Authored-By:\tClaude  Sonnet 5.5"),
    o1: hands("o1", "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"),
    o2: "o2\n\nSee: Co-Authored-By: Claude Sonnet 5.5\n",
    o3: "o3 by Claude Sonnet\n\nCo-Authored-By: A Person\n",
  };
  const names = Object.keys(msgs), r = repo([
    ["base", [], { [L]: "crucial/\n", ...Object.fromEntries(names.map((n) => [`crucial/${n}.txt`, "0\n"])) }],
    ...names.map((n, i) => [n, [i ? names[i - 1] : "base"], { [`crucial/${n}.txt`]: "1\n" }, msgs[n]]),
  ]);
  expect(check(r.d), ["h1", "h2", "h3"].map((n) => by(r, n, `crucial/${n}.txt`, "crucial/")));
});

// t1 is tribe's change to three crucial files (a changed, b deleted, c added); h1 is the hands' own work; m1 merges tribe.
const tribe = (files, msg = hands("m1")) => repo([
  ["base", [], { [L]: "crucial/\n", "crucial/a.txt": "0\n", "crucial/b.txt": "0\n", "crucial/d.txt": "0\n", "plain.txt": "0\n" }],
  ["t1", ["base"], { "crucial/a.txt": "1\n", "crucial/b.txt": null, "crucial/c.txt": "1\n" }],
  ["h1", ["base"], { "plain.txt": "1\n" }, hands("h1")],
  ["m1", ["h1", "t1"], files, msg],
]);

test("crucial: a hands merge of tribe that brings crucial changes passes", () => {
  expect(check(tribe({ "crucial/a.txt": "1\n", "crucial/b.txt": null, "crucial/c.txt": "1\n" }).d), []);
});

test("crucial: a hands merge that keeps an old crucial file fails", () => {
  const r = tribe({ "crucial/c.txt": "1\n" });  // a and b as the hands branch had them
  expect(check(r.d), [merged(r, "m1", "crucial/a.txt", "crucial/"), merged(r, "m1", "crucial/b.txt", "crucial/")]);
  const r2 = tribe({ "crucial/a.txt": "1\n", "crucial/b.txt": null });  // c left out
  expect(check(r2.d), [merged(r2, "m1", "crucial/c.txt", "crucial/")]);
});

test("crucial: a hands merge that changes a crucial file neither side changed fails", () => {
  // Stricter reading (spec assumption): where no parent changed a listed path, the merge keeps the base's version.
  const files = { "crucial/a.txt": "1\n", "crucial/b.txt": null, "crucial/c.txt": "1\n", "crucial/d.txt": "9\n" };
  const r = tribe(files);
  expect(check(r.d), [merged(r, "m1", "crucial/d.txt", "crucial/")]);
  expect(check(tribe(files, "m1\n").d), []); // the head may
});

test("crucial: a hands merge with two merge bases fails on a crucial path that differs from any parent", () => {
  // x1 and y1 are merged both ways (x2, y2), so x3 and y3 have two merge bases. m1 takes x3's c.txt, which either base alone
  // would pass, since only x3 changed it.
  const r = repo([
    ["base", [], { [L]: "crucial/\n", "crucial/a.txt": "0\n", "crucial/b.txt": "0\n", "crucial/c.txt": "0\n" }],
    ["x1", ["base"], { "crucial/a.txt": "1\n" }],
    ["y1", ["base"], { "crucial/b.txt": "1\n" }],
    ["x2", ["x1", "y1"], { "crucial/b.txt": "1\n" }],
    ["y2", ["y1", "x1"], { "crucial/a.txt": "1\n" }],
    ["x3", ["x2"], { "crucial/c.txt": "3\n" }],
    ["y3", ["y2"], { "plain.txt": "1\n" }],
    ["m1", ["y3", "x3"], { "crucial/c.txt": "3\n" }, hands("m1")],
  ]);
  expect(check(r.d), [merged(r, "m1", "crucial/c.txt", "crucial/")]);
});

// R4 Task lines. The anchor lists scripts/ and Makefile; old is the tasks file before the anchor, now after it.
const T = "specs/U/tasks.md";
const tasks = (old, now) => repo([
  ["old", [], { [T]: old, "scripts/x.mjs": "x\n", "docs/y.md": "y\n", Makefile: "m\n", README: "r\n" }],
  ["anchor", ["old"], { [L]: "scripts/\nMakefile\n" }],
  ["now", ["anchor"], { [T]: now }],
]);
const at = (n, why) => `${T}:${n}: ${why}`;
const untagged = (n) => at(n, "carries 0 builder tags, not one");

test("crucial: an untagged new task line fails", () => {
  const now = [
    "# Tasks", "- [ ] T1 build `scripts/x.mjs`", "- [ ] T2 work [head] on `scripts/x.mjs`", "- [ ] T3: [head] `scripts/x.mjs`",
    "  - [ ] T4 indented `scripts/x.mjs`", "- [X] T5 done `scripts/x.mjs`", "- [x] T6 done `scripts/x.mjs`", "- [ ] T7 [P] [head] `scripts/x.mjs`",
    "- [ ] TODO not a task line", "* [ ] T8 not a dash", "- [-] T9 not a box", "\t- [ ] T10 indented by a tab `scripts/x.mjs`",
  ].join("\n") + "\n";
  const c = check(tasks("# Tasks\n", now).d);
  expect(c, [2, 3, 4, 5, 6, 7, 12].map(untagged));
  assert.equal(c.out, "crucial_ok false (1 commits judged, 8 task lines judged)");
});

test("crucial: a task line with two builder tags fails", () => {
  const now = "- [ ] T1 [head] [hands] `scripts/x.mjs`\n- [ ] T2 [head][head-band] `scripts/x.mjs`\n- [ ] T3 [overview] [overview] review\n- [ ] T4 [head] `scripts/x.mjs` and later [hands]\n";
  expect(check(tasks("", now).d), [1, 2, 3].map((n) => at(n, "carries 2 builder tags, not one")));
});

test("crucial: an old untagged task line is exempt", () => {
  const c = check(tasks("- [ ] T1 old untagged line\n", "- [ ] T1 old untagged line\n- [ ] T2 [head] `scripts/x.mjs`\n").d);
  expect(c, []);
  assert.equal(c.out, "crucial_ok true (1 commits judged, 1 task lines judged)");
});

test("crucial: an old untagged line fails once its box is ticked", () => {
  const old = "- [ ] T1 old untagged line\n- [ ] T2 old untagged too\n";
  expect(check(tasks(old, "- [X] T1 old untagged line\n- [ ] T2 old untagged too\n").d), [untagged(1)]);
});

test("crucial: an untagged line from a branch forked before the anchor fails", () => {
  const side = "# Tasks\n- [ ] T9 side work `scripts/x.mjs`\n";
  const r = repo([
    ["old", [], { [T]: "# Tasks\n", "scripts/x.mjs": "x\n" }],
    ["s1", ["old"], { [T]: side }],
    ["anchor", ["old"], { [L]: "scripts/\n" }],
    ["m1", ["anchor", "s1"], { [T]: side }],
  ]);
  expect(check(r.d), [untagged(2)]);
});

test("crucial: an uncommitted untagged task line fails", () => {
  // in a tracked tasks file, and in a new one that git does not know yet
  const r = tasks("# Tasks\n", "# Tasks\n- [ ] T1 [head] `scripts/x.mjs`\n");
  appendFileSync(join(r.d, T), "- [ ] T2 uncommitted `scripts/x.mjs`\n");
  mkdirSync(join(r.d, "specs", "V"));
  writeFileSync(join(r.d, "specs", "V", "tasks.md"), "# V\n- [ ] T1 new `scripts/x.mjs`\n");
  const c = check(r.d);
  expect(c, [untagged(3), "specs/V/tasks.md:2: carries 0 builder tags, not one"]);
  assert.equal(c.out, "crucial_ok false (1 commits judged, 3 task lines judged)");
});

test("crucial: a [head] task naming an unlisted path fails, except under evidence/ and specs/", () => {
  const now = "- [ ] T1 [head] `scripts/x.mjs` and `docs/y.md`\n- [ ] T2 [head] `evidence/U/r.txt`, `specs/U/plan.md` and `scripts/x.mjs`\n- [ ] T3 [head] `Makefile`\n- [ ] T4 [head] `xevidence/a.txt`\n";
  expect(check(tasks("", now).d), [at(1, "[head] names docs/y.md, which no entry matches"), at(4, "[head] names xevidence/a.txt, which no entry matches")]);
});

test("crucial: a [hands] task naming a crucial path fails", () => {
  const now = "- [ ] T1 [hands] `scripts/x.mjs`\n- [ ] T2 [head-band] `docs/y.md` and `Makefile`\n- [ ] T3 [hands] `docs/y.md`\n";
  expect(check(tasks("", now).d), [at(1, "[hands] names scripts/x.mjs, which matches scripts/"), at(2, "[head-band] names Makefile, which matches Makefile")]);
});

test("crucial: a builder line with no path fails", () => {
  // README.md is not tracked (README is), so it is no path; an [overview] line needs none
  const now = "- [ ] T1 [head] no path here\n- [ ] T2 [hands] `README.md` only\n- [ ] T3 [overview] card and review\n- [ ] T4 [head-band] ``\n- [ ] T5 [hands] `README`\n";
  expect(check(tasks("", now).d), [1, 2, 4].map((n) => at(n, "names no path in backticks")));
});

test("crucial: a path outside backticks fails", () => {
  const now = "- [ ] T1 [hands] `docs/y.md` and docs/z.md\n- [ ] T2 [overview] review of scripts/x.mjs\n";
  expect(check(tasks("", now).d), [at(1, "docs/z.md is a path outside backticks")]);
});

test("crucial: a backticked command is not a path", () => {
  const now = "- [ ] T1 [hands] run `node scripts/x.mjs check` on `docs/y.md`\n- [ ] T2 [hands] run `node scripts/x.mjs check`\n";
  expect(check(tasks("", now).d), [at(2, "names no path in backticks")]);
});

// R6 Git cannot be fooled.
test("crucial: user diff settings do not hide a path", () => {
  // The user's config, the caller's GIT_CONFIG_* and the repository's .gitmodules would hide the gitlink and rename a.txt; a
  // path with a space and a non-ASCII letter is read whole; GIT_DIR, GIT_WORK_TREE and GIT_INDEX_FILE name a clean repository.
  const sub = '[submodule "m"]\n\tpath = crucial/m\n\tignore = all\n';
  const r = repo([
    ["base", [], { [L]: "crucial/\n", ".gitmodules": sub, "crucial/m": ["160000", "1".repeat(40)], "crucial/a.txt": lines100, "crucial/naïve file.txt": "0\n" }],
    ["h1", ["base"], { "crucial/m": ["160000", "2".repeat(40)], "crucial/a.txt": null, "plain/a.txt": lines100, "crucial/naïve file.txt": "1\n" }, hands("h1")],
  ]);
  const other = repo([["o1", [], { [L]: "crucial/\n", "crucial/a.txt": "0\n" }]]), home = tmp();
  writeFileSync(join(home, ".gitconfig"), "[diff]\n\trenames = copies\n\tignoreSubmodules = all\n\tnoprefix = true\n\trelative = true\n[core]\n\tquotePath = true\n");
  const c = check(r.d, {
    HOME: home, XDG_CONFIG_HOME: home, GIT_CONFIG_GLOBAL: join(home, ".gitconfig"), GIT_CONFIG_NOSYSTEM: "", GIT_CONFIG_COUNT: "1",
    GIT_CONFIG_KEY_0: "diff.ignoreSubmodules", GIT_CONFIG_VALUE_0: "all", GIT_DIR: join(other.d, ".git"), GIT_WORK_TREE: other.d, GIT_INDEX_FILE: join(other.d, ".git", "index"),
  });
  expect(c, [by(r, "h1", "crucial/a.txt", "crucial/"), by(r, "h1", "crucial/m", "crucial/"), by(r, "h1", "crucial/naïve file.txt", "crucial/")]);
});

test("crucial: repo settings and replace refs do not hide a change", () => {
  // .git/config: blame.ignoreRevsFile names u1, the output encoding is UTF-16, a clean filter drops V's new line from what
  // blame reads, and a textconv changes what it reads of W; a replace ref swaps h1 for a copy without its trailer.
  const U = "specs/U/tasks.md", V = "specs/V/tasks.md", W = "specs/W/tasks.md";
  const r = repo([
    ["base", [], { [L]: "crucial/\n", "crucial/a.txt": "0\n", "docs/a.md": "a\n", [U]: "# U\n", [V]: "# V\n", [W]: "# W\n- [ ] T1 [hands] `docs/a.md`\n" }],
    ["h1", ["base"], { "crucial/a.txt": "1\n" }, hands("h1")],
    ["u1", ["h1"], { [U]: "# U\n- [ ] T1 untagged `docs/a.md`\n" }],
  ]);
  const cfg = (k, v) => git(r.d, ["config", k, v]);
  writeFileSync(join(r.d, ".git", "ignore-revs"), `${r.id("u1")}\n`);
  cfg("blame.ignoreRevsFile", ".git/ignore-revs");
  cfg("i18n.logOutputEncoding", "UTF-16");
  writeFileSync(join(r.d, ".git", "info", "attributes"), `${V} filter=hide\n${W} diff=up\n`);
  cfg("filter.hide.clean", "sed /T9/d");
  cfg("diff.up.textconv", "sed s/a/A/");
  appendFileSync(join(r.d, V), "- [ ] T9 untagged `docs/a.md`\n");
  const tree = git(r.d, ["rev-parse", `${r.id("h1")}^{tree}`]).trim();
  const copy = git(r.d, ["hash-object", "-t", "commit", "-w", "--stdin"], `tree ${tree}\nparent ${r.id("base")}\nauthor t <> 1700000060 +0000\ncommitter t <> 1700000060 +0000\n\nh1\n`).trim();
  git(r.d, ["replace", r.id("h1"), copy]);
  expect(check(r.d), [by(r, "h1", "crucial/a.txt", "crucial/"), "specs/U/tasks.md:2: carries 0 builder tags, not one", `${V}: git blame does not read the file's bytes (a filter or an attribute changes them)`]);
});

test("crucial: a graft file does not hide a commit", () => {
  const r = repo([
    ["base", [], { [L]: "crucial/\n", "crucial/a.txt": "0\n" }],
    ["h1", ["base"], { "crucial/a.txt": "1\n" }, hands("h1")],
    ["d1", ["h1"], { "plain.txt": "1\n" }],
  ]);
  const grafts = join(r.d, ".git", "info", "grafts");
  writeFileSync(grafts, `${r.id("d1")} ${r.id("base")}\n`);
  expect(check(r.d), [by(r, "h1", "crucial/a.txt", "crucial/")]);
  expect(check(r.d, { GIT_GRAFT_FILE: grafts }), [by(r, "h1", "crucial/a.txt", "crucial/")]);
});

test("crucial: a shallow clone that holds the anchor's history passes, and one that does not fails, naming the fetch", () => {
  // Depths from m2: m2 1; m1, s4 2; anchor, s3 3; p1, s2 4; r0, s1 5; q2 6; q1 7; q0 8 (git may count r0 and the q commits
  // one deeper, through s1). s1 to s4 fork before the anchor.
  const r = repo([
    ["q0", [], { "crucial/a.txt": "0\n" }], ["q1", ["q0"], { "q.txt": "1\n" }], ["q2", ["q1"], { "q.txt": "2\n" }],
    ["r0", ["q2"], { "plain.txt": "0\n" }],
    ["s1", ["r0"], { "side.txt": "1\n" }], ["s2", ["s1"], { "side.txt": "2\n" }], ["s3", ["s2"], { "side.txt": "3\n" }], ["s4", ["s3"], { "side.txt": "4\n" }],
    ["p1", ["r0"], { "plain.txt": "1\n" }],
    ["anchor", ["p1"], { [L]: "crucial/\n" }],
    ["m1", ["anchor"], { "plain.txt": "2\n" }],
    ["m2", ["m1", "s4"], { "side.txt": "4\n" }],
  ]);
  const clone = (depth, from = r) => { const d = join(tmp(), "c"); git(tmpdir(), ["clone", "-q", "--depth", String(depth), `file://${from.d}`, d]); if (from.anchor) pin(d, from.anchor); return d; };
  const fetch = "run git fetch --unshallow";
  expect(check(clone(7)), []); // the boundary (q1 or q2) is older than the anchor
  expect(check(clone(4)), [`shallow clone: the history from the anchor ${r.short("anchor")} to HEAD is not all here (boundary ${r.short("s2")}); ${fetch}`]);
  const both = ["anchor", "s3"].map(r.id).sort().map((id) => id.slice(0, 7)).join(", ");  // the anchor itself, and s3
  expect(check(clone(3)), [`shallow clone: the history from the anchor ${r.short("anchor")} to HEAD is not all here (boundary ${both}); ${fetch}`]);
  // the anchor itself is older than the clone (X1: the pinned anchor q0 is not here)
  const q = repo([["q0", [], { [L]: "a.txt\n", "a.txt": "0\n" }], ["q1", ["q0"], { "a.txt": "1\n" }]]), d = clone(1, q);
  expect(check(d), [`shallow clone: the anchor ${q.short("q0")} is not here; ${fetch}`]);
  expect(check(repo([["q0", [], { "a.txt": "0\n" }]]).d), [`${L} is missing`]);
});

// T005: tests that kill the defects of specs/P001-A.CRUCIAL/defects/crucial.json the tests above let live.
test("crucial: the anchor's list judges a commit whose first parent holds none", () => {
  // s1 forks before the anchor. The anchor's list (a.txt and a bad line, named at the anchor) applies to it, not HEAD's (b.txt).
  const r = repo([
    ["r0", [], { "a.txt": "0\n", "b.txt": "0\n" }],
    ["s1", ["r0"], { "a.txt": "1\n", "b.txt": "1\n" }, hands("s1")],
    ["anchor", ["r0"], { [L]: "a.txt\n/bad\n" }],
    ["m1", ["anchor", "s1"], { "a.txt": "1\n", "b.txt": "1\n" }],
    ["l1", ["m1"], { [L]: "b.txt\n" }],
  ]);
  expect(check(r.d), [`${r.short("s1")}: ${L} at ${r.short("anchor")} line 2: starts with /`, by(r, "s1", "a.txt", "a.txt")]);
});

test("crucial: a folder at the list's path in a parent holds no list, so the anchor's applies", () => {
  // c1 (the head) puts a folder where the list was; h1, a hands commit on it, is judged by the anchor's list; h2 restores it
  const r = repo([
    ["anchor", [], { [L]: "a.txt\n", "a.txt": "0\n" }],
    ["c1", ["anchor"], { [L]: null, [`${L}/x`]: "x\n" }],
    ["h1", ["c1"], { "a.txt": "1\n" }, hands("h1")],
    ["h2", ["h1"], { [`${L}/x`]: null, [L]: "a.txt\n" }],
  ]);
  expect(check(r.d), [by(r, "h1", "a.txt", "a.txt")]);
});

test("crucial: a hands merge where both sides changed a crucial file differently fails", () => {
  const r = repo([
    ["base", [], { [L]: "crucial/\n", "crucial/a.txt": "0\n" }],
    ["x1", ["base"], { "crucial/a.txt": "1\n" }],
    ["y1", ["base"], { "crucial/a.txt": "2\n" }],
    ["m1", ["x1", "y1"], {}, hands("m1")],
  ]);
  expect(check(r.d), [merged(r, "m1", "crucial/a.txt", "crucial/")]);
});

test("crucial: a hands octopus merge is judged against the base of all its parents", () => {
  // p1 changes f.txt; a1 and b1 grow from p1, c1 from base. The base of all three is base, so a1 and b1 changed f.txt and the
  // merge keeps their version; the base of a1 with b1 and c1 merged would be p1, where only c1 changed it.
  const commits = (keep) => [
    ["base", [], { [L]: "crucial/\n", "crucial/f.txt": "0\n" }],
    ["p1", ["base"], { "crucial/f.txt": "1\n" }],
    ["a1", ["p1"], { "a.txt": "1\n" }],
    ["b1", ["p1"], { "b.txt": "1\n" }],
    ["c1", ["base"], { "c.txt": "1\n" }],
    ["m1", ["a1", "b1", "c1"], { "b.txt": "1\n", "c.txt": "1\n", "crucial/f.txt": keep }, hands("m1")],
  ];
  expect(check(repo(commits("1\n")).d), []);
  const r = repo(commits("0\n"));
  expect(check(r.d), [merged(r, "m1", "crucial/f.txt", "crucial/")]);
});

test("crucial: a CRLF task line is judged", () => {
  const c = check(tasks("", "- [ ] T1 untagged `scripts/x.mjs`\r\n- [ ] T2 [head] `scripts/x.mjs`\r\n").d);
  expect(c, [untagged(1)]);
  assert.equal(c.out, "crucial_ok false (1 commits judged, 2 task lines judged)");
});

test("crucial: a git error stops the check", () => {
  // a shallow file that names a commit git does not have: merge-base exits 128, which is no answer
  const r = repo([["anchor", [], { [L]: "a.txt\n", "a.txt": "0\n" }], ["d1", ["anchor"], { "a.txt": "1\n" }]]);
  writeFileSync(join(r.d, ".git", "shallow"), `${"e".repeat(40)}\n`);
  const c = check(r.d);
  assert.equal(c.status, 1);
  assert.equal(c.out, "");
  assert.match(c.failures.join("\n"), /git merge-base failed: fatal: /);
});

test("crucial: any command but check is refused", () => {
  const d = repo([["anchor", [], { [L]: "a.txt\n", "a.txt": "0\n" }]]).d;
  for (const args of [[], ["run"], ["check", "extra"]]) {
    const r = spawnSync(process.execPath, [SCRIPT, ...args], { cwd: d, encoding: "utf8" });
    assert.equal(r.status, 2);
    assert.equal(r.stderr, "usage: node scripts/crucial.mjs check\n");
  }
});

test("crucial: tags are case-sensitive, and a word with more than tags ends them", () => {
  const now = "- [ ] T1 [Head] `scripts/x.mjs`\n- [ ] T2 [head]x [hands] `docs/y.md`\n- [ ] T3 [P][head] `scripts/x.mjs`\n";
  expect(check(tasks("", now).d), [untagged(1), untagged(2)]);
});

test("crucial: the caller's GIT_ variables reach neither a merge nor the shallow check", () => {
  const other = repo([["o1", [], { [L]: "crucial/\n", "crucial/a.txt": "0\n" }]]);
  const env = { GIT_DIR: join(other.d, ".git"), GIT_WORK_TREE: other.d };
  const r = tribe({ "crucial/c.txt": "1\n" });
  expect(check(r.d, env), [merged(r, "m1", "crucial/a.txt", "crucial/"), merged(r, "m1", "crucial/b.txt", "crucial/")]);
  // depth 4 from d2 stops at r0, which is older than the anchor: merge-base answers in the clone, not in other
  const s = repo([["q0", [], { "a.txt": "0\n" }], ["r0", ["q0"], { "a.txt": "1\n" }], ["anchor", ["r0"], { [L]: "a.txt\n" }], ["d1", ["anchor"], { "b.txt": "1\n" }], ["d2", ["d1"], { "b.txt": "2\n" }]]);
  const d = join(tmp(), "c");
  git(tmpdir(), ["clone", "-q", "--depth", "4", `file://${s.d}`, d]);
  pin(d, s.anchor);
  assert.equal(readFileSync(join(d, ".git", "shallow"), "utf8"), `${s.id("r0")}\n`);
  expect(check(d, env), []);
});

test("crucial: blame.ignoreRevsFile does not give a changed line to an older commit", () => {
  // now ticks an old untagged line; with now ignored, blame would give the line to old, which the anchor reaches
  const r = tasks("- [ ] T1 old untagged line\n", "- [X] T1 old untagged line\n");
  writeFileSync(join(r.d, ".git", "ignore-revs"), `${r.id("now")}\n`);
  git(r.d, ["config", "blame.ignoreRevsFile", ".git/ignore-revs"]);
  expect(check(r.d), [untagged(1)]);
});

// X1 (review of part 1, A1-1): the anchor is pinned; every commit HEAD reaches and the anchor does not is judged.
test("crucial: a pre-anchor hands branch that merges main and then changes a crucial file fails, on the branch and after main fast-forwards to it", () => {
  // h1 changes a.txt before the list exists; hm merges main (the anchor) into the branch, so hm is the oldest commit on the
  // branch's first-parent chain that holds the list; h2 changes a.txt again. m3 is main's next commit after it fast-forwards.
  const commits = [
    ["r0", [], { "crit/a.txt": "0\n", "o.txt": "0\n" }],
    ["h1", ["r0"], { "crit/a.txt": "1\n" }, hands("h1")],
    ["anchor", ["r0"], { [L]: "crit/\n" }],
    ["hm", ["h1", "anchor"], { [L]: "crit/\n" }, hands("hm")],
    ["h2", ["hm"], { "crit/a.txt": "2\n" }, hands("h2")],
    ["m3", ["h2"], { "o.txt": "3\n" }],
  ];
  for (const head of ["h2", "m3"]) {
    const r = repo(commits, head);
    const c = check(r.d);
    expect(c, [by(r, "h1", "crit/a.txt", "crit/"), by(r, "h2", "crit/a.txt", "crit/")]);
    assert.equal(c.out, `crucial_ok false (${head === "h2" ? 3 : 4} commits judged, 0 task lines judged)`);
  }
});

test("crucial: a rebase that rewrites the anchor fails, naming the anchor", () => {
  // anchor2 and d2 are the anchor and its child rewritten (another time); HEAD is d2, and the file still names the anchor
  const r = repo([
    ["r0", [], { "a.txt": "0\n" }],
    ["anchor", ["r0"], { [L]: "a.txt\n" }],
    ["d1", ["anchor"], { "a.txt": "1\n" }],
    ["anchor2", ["r0"], { [L]: "a.txt\n" }],
    ["d2", ["anchor2"], { "a.txt": "1\n" }, hands("d2")],
  ], "d2", "anchor");
  const c = check(r.d);
  expect(c, [`${A}: HEAD does not reach the anchor ${r.short("anchor")} (a rebase or an amend rewrote it, or HEAD is on another history)`]);
  assert.equal(c.out, "crucial_ok false (0 commits judged, 0 task lines judged)");
  // an id that names no commit here
  pin(r.d, "e".repeat(40));
  expect(check(r.d), [`${A}: the anchor eeeeeee is not a commit in this repository`]);
});

test("crucial: an anchor id that names a tree or a file, not a commit, fails", () => {
  const r = repo([["anchor", [], { [L]: "a.txt\n", "a.txt": "0\n" }], ["r1", ["anchor"], { "a.txt": "1\n" }]]);
  const of = (spec) => git(r.d, ["rev-parse", spec]).trim();
  for (const id of [of(`${r.id("anchor")}^{tree}`), of(`${r.id("anchor")}:${L}`)]) {
    pin(r.d, id);
    expect(check(r.d), [`${A}: the anchor ${id.slice(0, 7)} is not a commit in this repository`]);
  }
});

test("crucial: a missing or malformed anchor file fails the check", () => {
  const r = repo([["anchor", [], { [L]: "a.txt\n", "a.txt": "0\n" }], ["r1", ["anchor"], { "a.txt": "1\n" }]], "r1", null);
  expect(check(r.d), [`${A} is missing`]);
  for (const bad of ["", "abc\n", `${r.id("anchor").slice(0, 39)}\n`, `${r.id("anchor")}\n${r.id("r1")}\n`, ` ${r.id("anchor")}\n`]) {
    writeFileSync(join(r.d, A), bad);
    expect(check(r.d), [`${A} does not hold one full commit id`]);
  }
  writeFileSync(join(r.d, A), `${r.id("anchor")}\r\n`);
  expect(check(r.d), []);
  // the anchor must hold the list
  const q = repo([["r0", [], { "a.txt": "0\n" }], ["anchor", ["r0"], { [L]: "a.txt\n" }]], "anchor", "r0");
  expect(check(q.d), [`${A}: the anchor ${q.short("r0")} holds no ${L}`]);
});

test("crucial: a hands commit that adds or changes the list fails", () => {
  // s1 adds a list without crit/ on a branch forked before the anchor; h2 changes the list after it
  const r = repo([
    ["r0", [], { "crit/a.txt": "0\n" }],
    ["anchor", ["r0"], { [L]: `${L}\ncrit/\n` }],
    ["s1", ["r0"], { [L]: "other/\n", "crit/a.txt": "1\n" }, hands("s1")],
    ["m1", ["anchor", "s1"], { "crit/a.txt": "1\n" }],
    ["h2", ["m1"], { [L]: `${L}\ncrit/\nmore/\n` }, hands("h2")],
  ], "h2", "anchor");
  expect(check(r.d), [by(r, "s1", L, L), by(r, "s1", "crit/a.txt", "crit/"), by(r, "h2", L, L)]);
});

// X2 (A1-2, C1-3), X7 (C1-8): a hands merge is judged against every parent's list, the list itself is always crucial, and a
// merge of histories with no merge base fails on every crucial path.
test("crucial: a hands merge keeps a path main newly listed only as main changed it", () => {
  // l1 (the head, on main) lists new/ and changes p.txt; the hands branch h1 does not list new/. m1 takes main's list but
  // keeps the branch's p.txt.
  const r = repo([
    ["base", [], { [L]: "crit/\n", "crit/a.txt": "0\n", "new/p.txt": "0\n", "o.txt": "0\n" }],
    ["h1", ["base"], { "o.txt": "1\n" }, hands("h1")],
    ["l1", ["base"], { [L]: "crit/\nnew/\n", "new/p.txt": "1\n" }],
    ["m1", ["h1", "l1"], { [L]: "crit/\nnew/\n" }, hands("m1")],
  ]);
  expect(check(r.d), [merged(r, "m1", "new/p.txt", "new/")]);
});

test("crucial: a hands merge is judged against every parent's list", () => {
  // l lists crit2/, s does not; each merge changes crit2/x.txt, with l as its first parent and then as its second
  const commits = (order) => [
    ["base", [], { [L]: "crit/\n", "crit/a.txt": "0\n", "crit2/x.txt": "0\n", "o.txt": "0\n" }],
    ["s", ["base"], { "o.txt": "s\n" }],
    ["l", ["base"], { [L]: "crit/\ncrit2/\n" }],
    ["m", order, { "o.txt": "s\n", [L]: "crit/\ncrit2/\n", "crit2/x.txt": "evil\n" }, hands("m")],
  ];
  for (const order of [["l", "s"], ["s", "l"]]) {
    const r = repo(commits(order));
    expect(check(r.d), [merged(r, "m", "crit2/x.txt", "crit2/")]);
  }
});

test("crucial: a hands merge's own change to the list fails", () => {
  // no list names the list; neither side changed it, and the merge drops an entry
  const r = repo([
    ["base", [], { [L]: "crit/\nmore/\n", "crit/a.txt": "0\n", "o.txt": "0\n" }],
    ["s", ["base"], { "o.txt": "s\n" }],
    ["t", ["base"], { "p.txt": "t\n" }],
    ["m", ["t", "s"], { "o.txt": "s\n", [L]: "crit/\n" }, hands("m")],
  ]);
  expect(check(r.d), [merged(r, "m", L, L)]);
});

test("crucial: a hands merge with no merge base fails on every crucial path", () => {
  // o is a history of its own that holds the same crit/a.txt; the merge keeps every version as it is
  const r = repo([
    ["base", [], { [L]: "crit/\n", "crit/a.txt": "0\n" }],
    ["o", [], { "crit/a.txt": "0\n", "other.txt": "1\n" }],
    ["m", ["base", "o"], { "other.txt": "1\n" }, hands("m")],
  ], "m", "base");
  const none = (p, e) => `${r.short("m")}: ${p} matches ${e} (a hands merge of histories with no merge base)`;
  expect(check(r.d), [none("crit/a.txt", "crit/"), none(L, L)]);
  // the head may merge them
  expect(check(repo([
    ["base", [], { [L]: "crit/\n", "crit/a.txt": "0\n" }],
    ["o", [], { "crit/a.txt": "0\n", "other.txt": "1\n" }],
    ["m", ["base", "o"], { "other.txt": "1\n" }],
  ], "m", "base").d), []);
});

test("crucial: a hands octopus merge that drops a third parent's crucial change fails", () => {
  const B = { [L]: "crit/\n", "crit/a.txt": "base\n", "crit/b.txt": "base\n", "o.txt": "base\n" };
  const r = repo([
    ["base", [], B], ["s1", ["base"], { "crit/a.txt": "s1\n" }], ["s2", ["base"], { "crit/b.txt": "s2\n" }], ["m1", ["base"], { "o.txt": "x\n" }],
    ["m", ["m1", "s1", "s2"], { "crit/a.txt": "s1\n" }, hands("m")],
  ]);
  expect(check(r.d), [merged(r, "m", "crit/b.txt", "crit/")]);
});

test("crucial: a hands merge that adds a crucial file neither parent has fails", () => {
  const B = { [L]: "crit/\n", "crit/a.txt": "base\n", "o.txt": "base\n" };
  const r = repo([["base", [], B], ["s", ["base"], { "o.txt": "s\n" }], ["m1", ["base"], { "p.txt": "m\n" }], ["m", ["m1", "s"], { "o.txt": "s\n", "crit/new.txt": "evil\n" }, hands("m")]]);
  expect(check(r.d), [merged(r, "m", "crit/new.txt", "crit/")]);
});

// X3 (A1-3, C1-1, C1-4, C1-6, C1 P1, P4, P6), X6 (C1 P7): paths are normalized on both sides before matching.
test("crucial: a/**/ matches every path below a", () => {
  const paths = ["a/x.txt", "a/b/y.txt", "ab/z.txt", "b/a/x.txt"];
  const r = repo([
    ["base", [], { [L]: "a/**/\n", ...Object.fromEntries(paths.map((p) => [p, "0\n"])) }],
    ["h1", ["base"], Object.fromEntries(paths.map((p) => [p, "1\n"])), hands("h1")],
  ]);
  expect(check(r.d), [by(r, "h1", "a/x.txt", "a/**/"), by(r, "h1", "a/b/y.txt", "a/**/")]);
});

test("crucial: a folder entry matches the bare path, as a symlink would be", () => {
  // crit/ is listed while empty; h1 adds a file (a symlink in the attack) at the bare path crit
  const r = repo([
    ["base", [], { [L]: "crit/\n", "o.txt": "0\n" }],
    ["h1", ["base"], { crit: "elsewhere\n", critx: "1\n" }, hands("h1")],
  ]);
  expect(check(r.d), [by(r, "h1", "crit", "crit/")]);
});

test("crucial: a final ** matches its folder written with a slash", () => {
  const T = "specs/u/tasks.md";
  const r = repo([
    ["anchor", [], { [L]: "crit/**\n", "crit/a.txt": "0\n", "o.txt": "0\n" }],
    ["c", ["anchor"], { [T]: "- [ ] T1 [hands] Fix `crit/`\n- [ ] T2 [head] Fix `crit/`\n" }],
  ]);
  expect(check(r.d), [`${T}:1: [hands] names crit/, which matches crit/**`]);
});

test("crucial: * matches zero characters", () => {
  const r = repo([["base", [], { [L]: "a*.txt\n", "a.txt": "0\n", "b.txt": "0\n" }], ["h", ["base"], { "a.txt": "1\n", "b.txt": "1\n" }, hands("h")]]);
  expect(check(r.d), [by(r, "h", "a.txt", "a*.txt")]);
});

test("crucial: list entries are normalized, and one that leaves the repository is refused", () => {
  const list = ["./crit/a.txt", "crit//b.txt", "crit/./c.txt", "x/../crit/d.txt", "../out.txt", "crit/../../out.txt", "./", ".", "**/", "x/../", "x/../.."].join("\n") + "\n";
  const files = ["crit/a.txt", "crit/b.txt", "crit/c.txt", "crit/d.txt", "crit/e.txt"];
  const r = repo([
    ["base", [], { [L]: list, ...Object.fromEntries(files.map((p) => [p, "0\n"])) }],
    ["h1", ["base"], Object.fromEntries(files.map((p) => [p, "1\n"])), hands("h1")],
  ]);
  const bad = [[5, "leaves the repository"], [6, "leaves the repository"], [7, "names the whole tree"], [8, "names the whole tree"], [9, "is ** alone"], [10, "names the whole tree"], [11, "leaves the repository"]];
  expect(check(r.d), [
    ...bad.map(([n, why]) => `${L} line ${n}: ${why}`), ...bad.map(([n, why]) => `${r.short("h1")}: ${L} at ${r.short("base")} line ${n}: ${why}`),
    by(r, "h1", "crit/a.txt", "./crit/a.txt"), by(r, "h1", "crit/b.txt", "crit//b.txt"), by(r, "h1", "crit/c.txt", "crit/./c.txt"), by(r, "h1", "crit/d.txt", "x/../crit/d.txt"),
  ]);
});

test("crucial: task-line paths are normalized before matching", () => {
  const T = "specs/u/tasks.md";
  const now = [
    "- [ ] T1 [hands] Fix `./scripts/gate.mjs`", "- [ ] T2 [hands] Fix `scripts//gate.mjs`", "- [ ] T3 [hands] Fix `scripts/./gate.mjs`",
    "- [ ] T4 [hands] Fix `scripts/gate.mjs:12`", "- [ ] T5 [hands] Fix `scripts/gate.mjs:12-14`", "- [ ] T6 [hands] Fix `apps/api`",
    "- [ ] T7 [head] Fix `scripts/gate.mjs:12` and `./Makefile:3`", "- [ ] T8 [hands] Fix `../scripts/gate.mjs`", "- [ ] T9 [hands] Fix `scripts/../scripts/gate.mjs`",
    "- [ ] T10 [hands] Fix `Makefile:3`", "- [ ] T11 [hands] Fix `docs/y.md` and `node:path`",
  ].join("\n") + "\n";
  const r = repo([
    ["anchor", [], { [L]: "scripts/gate.mjs\napps/api/\nMakefile\n", "scripts/gate.mjs": "0\n", "apps/api/a.ts": "0\n", Makefile: "m\n", "docs/y.md": "y\n" }],
    ["c", ["anchor"], { [T]: now }],
  ]);
  const names = (n, p, e) => `${T}:${n}: [hands] names ${p}, which matches ${e}`;
  expect(check(r.d), [
    names(1, "./scripts/gate.mjs", "scripts/gate.mjs"), names(2, "scripts//gate.mjs", "scripts/gate.mjs"), names(3, "scripts/./gate.mjs", "scripts/gate.mjs"),
    names(4, "scripts/gate.mjs:12", "scripts/gate.mjs"), names(5, "scripts/gate.mjs:12-14", "scripts/gate.mjs"), names(6, "apps/api", "apps/api/"),
    `${T}:8: ../scripts/gate.mjs leaves the repository`, names(9, "scripts/../scripts/gate.mjs", "scripts/gate.mjs"), names(10, "Makefile:3", "Makefile"),
  ]);
});

test("crucial: the evidence and specs exemption needs the slash", () => {
  const now = "- [ ] T1 [head] `specs-old/y.txt`\n- [ ] T2 [head] `specs/u/plan.md` and `./evidence/u/r.txt`\n- [ ] T3 [head] `specs/../docs/y.md`\n";
  const r = repo([
    ["anchor", [], { [L]: "x.txt\n", "x.txt": "0\n", "specs-old/y.txt": "0\n", "docs/y.md": "0\n" }],
    ["c", ["anchor"], { [T]: now }],
  ]);
  expect(check(r.d), [at(1, "[head] names specs-old/y.txt, which no entry matches"), at(3, "[head] names specs/../docs/y.md, which no entry matches")]);
});

test("crucial: a tab inside backticks is not a path", () => {
  const now = "- [ ] T1 [hands] run `scripts/x.mjs\t--check`\n- [ ] T2 [hands] run `node\tscripts/x.mjs` on `docs/y.md`\n";
  expect(check(tasks("", now).d), [at(1, "names no path in backticks")]);
});

test("crucial: a comment after an entry, or an indented one, is refused", () => {
  // a # inside a name is part of it: c#d.txt is an entry, and it matches
  const r = repo([["base", [], { [L]: "x.txt # note\n # note\nx.txt\n#ok\nc#d.txt\n", "x.txt": "0\n", "c#d.txt": "0\n" }]]);
  const c = check(r.d);
  expect(c, [`${L} line 1: holds a # comment after the entry (a comment starts its line)`, `${L} line 2: has a space at either end`]);
  assert.deepEqual(c.warnings, []);
});

test("crucial: task paths are judged against the working-tree list", () => {
  // the anchor lists scripts/ only; the working tree's list adds docs/
  const r = tasks("", "- [ ] T1 [hands] `docs/y.md`\n- [ ] T2 [head] `docs/y.md`\n");
  writeFileSync(join(r.d, L), "scripts/\nMakefile\ndocs/\n");
  expect(check(r.d), [at(1, "[hands] names docs/y.md, which matches docs/")]);
});

test("crucial: a linked worktree of a shallow clone reads the clone's shallow file", () => {
  const s = repo([["q0", [], { "a.txt": "0\n" }], ["r0", ["q0"], { "a.txt": "1\n" }], ["anchor", ["r0"], { [L]: "a.txt\n" }], ["d1", ["anchor"], { "b.txt": "1\n" }], ["d2", ["d1"], { "b.txt": "2\n" }]]);
  const d = join(tmp(), "c"), w = join(tmp(), "w");
  git(tmpdir(), ["clone", "-q", "--depth", "3", `file://${s.d}`, d]);
  git(d, ["worktree", "add", "-q", w]);
  pin(w, s.anchor);
  expect(check(w), [`shallow clone: the history from the anchor ${s.short("anchor")} to HEAD is not all here (boundary ${s.short("anchor")}); run git fetch --unshallow`]);
});

// X5 (C1-5, A1-5): one task-line reader, scripts/task-lines.mjs, for this check and scripts/budget.py: an id is T, digits and
// lower-case letters, and the tags are the bracket words right after it.
test("crucial: SUITE's T7a to T7e task lines pass", () => {
  // the five lines and the list as the repository holds them, written after the anchor
  const real = (p) => readFileSync(join(import.meta.dirname, "..", "..", p), "utf8");
  const lines = real("specs/P001-A.SUITE/tasks.md").split("\n").filter((l) => /^- \[[ xX]\] T7[a-e] /.test(l));
  assert.equal(lines.length, 5);
  const r = repo([
    ["anchor", [], { [L]: real(L), Makefile: "m\n" }],
    ["c", ["anchor"], { "specs/P001-A.SUITE/tasks.md": `# Tasks\n${lines.join("\n")}\n` }],
  ]);
  const c = check(r.d);
  assert.deepEqual(c.failures, []);
  assert.equal(c.out, "crucial_ok true (1 commits judged, 5 task lines judged)");
  // an id with letters is still one id: untagged, it fails as itself
  expect(check(tasks("", "- [ ] T7a untagged `scripts/x.mjs`\n- [ ] T7b [head] `scripts/x.mjs`\n").d), [untagged(1)]);
});

// X6: tests that kill the plants of the review and of the fix pass the tests above let live.
test("crucial: a hands commit that changes the anchor file fails", () => {
  // no list names the anchor file; it is crucial all the same
  const r = repo([["anchor", [], { [L]: "x.txt\n", "x.txt": "0\n" }], ["h1", ["anchor"], { [A]: "0".repeat(40) + "\n" }, hands("h1")]]);
  expect(check(r.d), [by(r, "h1", A, A)]);
});

test("crucial: an absolute path on a task line leaves the repository", () => {
  const now = "- [ ] T1 [hands] Fix `/etc/hosts` and `docs/y.md`\n- [ ] T2 [head] Fix `/etc/hosts` and `scripts/x.mjs`\n";
  expect(check(tasks("", now).d), [at(1, "/etc/hosts leaves the repository"), at(2, "/etc/hosts leaves the repository")]);
});

test("crucial: task-lines.mjs refuses no file, and a file it cannot read", () => {
  const reader = join(import.meta.dirname, "..", "task-lines.mjs");
  const none = spawnSync(process.execPath, [reader], { encoding: "utf8" });
  assert.equal(none.status, 2);
  assert.equal(none.stderr, "usage: node scripts/task-lines.mjs <tasks file>…\n");
  const d = tmp(), f = join(d, "tasks.md");
  writeFileSync(f, "- [x] T1 [head] `a/b`\n- [ ] T2a [P][hands] c\nT3 no box\n");
  const ok = spawnSync(process.execPath, [reader, f, join(d, "missing.md")], { encoding: "utf8" });
  assert.equal(ok.status, 2);
  assert.equal(ok.stdout, "");
  assert.equal(ok.stderr, `${join(d, "missing.md")}: ENOENT\n`);
  const two = spawnSync(process.execPath, [reader, f, f], { encoding: "utf8" });
  assert.equal(two.status, 0);
  const rows = ['{"id":"T1","done":true,"tags":["[head]"]}', '{"id":"T2a","done":false,"tags":["[hands]"]}'];
  assert.equal(two.stdout, [...rows, ...rows].join("\n") + "\n");
});
