// P001-A.CRUCIAL R1-R4, R6 (D-208; GODS-PLAN.md Rules 29 to 33, 50, 60): `node scripts/crucial.mjs check` keeps crucial paths
// with the head. Each test builds its own repository with git fast-import, then runs the check in it as the gate does.
import { after, afterEach, test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { appendFileSync, chmodSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, renameSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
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
// X20: the check reads HEAD, so a file it reads is committed on HEAD, by the head (no trailer).
const commit = (d, files, msg = "pin") => {
  for (const [p, v] of Object.entries(files)) { mkdirSync(join(d, p, ".."), { recursive: true }); writeFileSync(join(d, p), v); }
  git(d, ["add", "--", ...Object.keys(files)]);
  git(d, ["-c", "user.name=t", "-c", "user.email=t@x", "commit", "-q", "-m", msg]);
};
// X1: the anchor is pinned by its full id in plan/crucial-anchor.txt, which a head commit on HEAD writes.
const pin = (d, id) => commit(d, { [A]: `${id}\n` });
// A repository from a list of commits [name, parents, files, message]. files maps a path to its text, to null (deleted), to
// ["160000", id] (a gitlink) or to { mode, text }; a merge's files are its changes against its first parent. main is at the
// last commit or at head, and the anchor file, which names the first commit that writes the list, or anchor (a name; null for
// no anchor file and no pin commit), is committed on it; the working tree and the index hold HEAD.
function repo(commits, head = commits.at(-1)[0], anchor = commits.find(([, , files]) => typeof files[L] === "string")?.[0] ?? null) {
  const d = tmp(), mark = new Map(), data = (s) => `data ${Buffer.byteLength(s)}\n${s}\n`;
  let s = "";
  commits.forEach(([name, parents, files, msg = `${name}\n`], i) => {
    mark.set(name, `:${i + 1}`);
    if (!parents.length) s += "reset refs/heads/main\n";
    s += `commit refs/heads/main\nmark :${i + 1}\ncommitter t <> ${1700000000 + 60 * i} +0000\n${data(msg)}`;
    parents.forEach((p, k) => { s += `${k ? "merge" : "from"} ${mark.get(p)}\n`; });
    for (const [p, v] of Object.entries(files)) {
      s += v === null ? `D ${p}\n` : Array.isArray(v) ? `M ${v[0]} ${v[1]} ${p}\n` : typeof v === "object" ? `M ${v.mode} inline ${p}\n${data(v.text)}` : `M 100644 inline ${p}\n${data(v)}`;
    }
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
// X34: a hands commit judged where a merge brings it into a line
const via = (r, name, path, entry, m) => `${r.short(name)}: ${path} matches ${entry} (a hands commit, merged by ${r.short(m)})`;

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
  assert.equal(c.out, "crucial_ok true (3 commits judged, 0 task lines judged)");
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
  assert.equal(c.out, "crucial_ok true (3 commits judged, 0 task lines judged)");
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
  assert.equal(c.out, "crucial_ok false (2 commits judged, 0 task lines judged)");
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
  assert.equal(c.out, "crucial_ok false (2 commits judged, 8 task lines judged)");
});

test("crucial: a task line with two builder tags fails", () => {
  const now = "- [ ] T1 [head] [hands] `scripts/x.mjs`\n- [ ] T2 [head][head-band] `scripts/x.mjs`\n- [ ] T3 [overview] [overview] review\n- [ ] T4 [head] `scripts/x.mjs` and later [hands]\n";
  expect(check(tasks("", now).d), [1, 2, 3].map((n) => at(n, "carries 2 builder tags, not one")));
});

test("crucial: an old untagged task line is exempt", () => {
  const c = check(tasks("- [ ] T1 old untagged line\n", "- [ ] T1 old untagged line\n- [ ] T2 [head] `scripts/x.mjs`\n").d);
  expect(c, []);
  assert.equal(c.out, "crucial_ok true (2 commits judged, 1 task lines judged)");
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

// X20 (A2-1): the check judges HEAD; what the working tree or the index holds changes nothing.
test("crucial: an uncommitted edit of the anchor, the list or a tasks file changes nothing", () => {
  // h1 is a hands commit after now. The working tree's anchor names h1, its list docs/ only, its tasks file has a [hands] line
  // on docs/y.md in place of the committed untagged one, and a new tasks file git does not know has an untagged line.
  const r = repo([
    ["old", [], { [T]: "# Tasks\n", "scripts/x.mjs": "x\n", "docs/y.md": "y\n", Makefile: "m\n" }],
    ["anchor", ["old"], { [L]: "scripts/\nMakefile\n" }],
    ["now", ["anchor"], { [T]: "# Tasks\n- [ ] T1 untagged `scripts/x.mjs`\n- [ ] T2 [head] `scripts/x.mjs`\n" }],
    ["h1", ["now"], { "scripts/x.mjs": "1\n" }, hands("h1")],
  ]);
  writeFileSync(join(r.d, A), `${r.id("h1")}\n`);
  writeFileSync(join(r.d, L), "docs/\n");
  writeFileSync(join(r.d, T), "# Tasks\n- [ ] T1 [hands] `docs/y.md`\n");
  git(r.d, ["add", T]);
  mkdirSync(join(r.d, "specs", "V"));
  writeFileSync(join(r.d, "specs", "V", "tasks.md"), "# V\n- [ ] T1 new `scripts/x.mjs`\n");
  const c = check(r.d);
  expect(c, [by(r, "h1", "scripts/x.mjs", "scripts/"), untagged(2)]);
  assert.equal(c.out, "crucial_ok false (3 commits judged, 2 task lines judged)");
});

test("crucial: a sparse checkout without plan/ and specs/ changes nothing", () => {
  const r = tasks("# Tasks\n", "# Tasks\n- [ ] T1 untagged `scripts/x.mjs`\n");
  git(r.d, ["sparse-checkout", "set", "scripts"]);
  assert.deepEqual(readdirSync(r.d).sort(), [".git", "Makefile", "README", "scripts"]);
  const c = check(r.d);
  expect(c, [untagged(2)]);
  assert.equal(c.out, "crucial_ok false (2 commits judged, 1 task lines judged)");
});

test("crucial: a CRLF working tree and a clean filter change nothing", () => {
  // the tasks file is checked out with CRLF (eol=crlf), and a clean filter would hide its line from git
  const r = tasks("# Tasks\n", "# Tasks\n- [ ] T1 untagged `scripts/x.mjs`\n");
  writeFileSync(join(r.d, ".git", "info", "attributes"), `${T} text eol=crlf filter=hide\n`);
  git(r.d, ["config", "filter.hide.clean", "sed /T1/d"]);
  rmSync(join(r.d, T));
  git(r.d, ["checkout", "--", T]);
  assert.equal(readFileSync(join(r.d, T), "utf8"), "# Tasks\r\n- [ ] T1 untagged `scripts/x.mjs`\r\n");
  expect(check(r.d), [untagged(2)]);
});

// X13: a path the check reads that is not a regular file in HEAD fails, naming it.
test("crucial: a list, anchor or tasks path that is not a file fails, naming it", () => {
  const folder = repo([["anchor", [], { [L]: "a.txt\n", "a.txt": "0\n" }], ["c1", ["anchor"], { [L]: null, [`${L}/x`]: "x\n" }]]);
  const link = repo([["anchor", [], { [L]: "a.txt\n", "a.txt": "0\n" }], ["c1", ["anchor"], { [L]: { mode: "120000", text: "../a.txt" } }]]);
  for (const r of [folder, link]) {
    const c = check(r.d);
    expect(c, [`${L} is not a file`]);
    assert.equal(c.out, "crucial_ok false");
  }
  const anchorDir = repo([["anchor", [], { [L]: "a.txt\n", "a.txt": "0\n" }]], "anchor", null);
  commit(anchorDir.d, { [`${A}/x`]: "x\n" });
  const c = check(anchorDir.d);
  expect(c, [`${A} is not a file`]);
  assert.equal(c.out, "crucial_ok false (0 commits judged, 0 task lines judged)");
  const tasksBad = repo([
    ["anchor", [], { [L]: "a.txt\n", "a.txt": "0\n" }],
    ["c1", ["anchor"], { "specs/U/tasks.md/x": "- [ ] T1 untagged\n", "specs/V/tasks.md": { mode: "120000", text: "../U/tasks.md/x" }, "specs/W/tasks.md": ["160000", "1".repeat(40)] }],
  ]);
  expect(check(tasksBad.d), ["specs/U/tasks.md is not a file", "specs/V/tasks.md is not a file", "specs/W/tasks.md is not a file"]);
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
    ["u1", ["h1"], { [U]: "# U\n- [ ] T1 untagged `docs/a.md`\n", [W]: "# W\n- [ ] T1 [hands] `docs/a.md`\n- [ ] T2 [head] `crucial/a.txt`\n" }],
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
  // X20: V's uncommitted line is not read
  expect(check(r.d), [by(r, "h1", "crucial/a.txt", "crucial/"), "specs/U/tasks.md:2: carries 0 builder tags, not one"]);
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
  // Depths from the pin commit on m2: pin 1; m2 2; m1, s4 3; anchor, s3 4; p1, s2 5; r0, s1 6; q2 7; q1 8; q0 9 (git may
  // count r0 and the q commits one deeper, through s1). s1 to s4 fork before the anchor.
  const r = repo([
    ["q0", [], { "crucial/a.txt": "0\n" }], ["q1", ["q0"], { "q.txt": "1\n" }], ["q2", ["q1"], { "q.txt": "2\n" }],
    ["r0", ["q2"], { "plain.txt": "0\n" }],
    ["s1", ["r0"], { "side.txt": "1\n" }], ["s2", ["s1"], { "side.txt": "2\n" }], ["s3", ["s2"], { "side.txt": "3\n" }], ["s4", ["s3"], { "side.txt": "4\n" }],
    ["p1", ["r0"], { "plain.txt": "1\n" }],
    ["anchor", ["p1"], { [L]: "crucial/\n" }],
    ["m1", ["anchor"], { "plain.txt": "2\n" }],
    ["m2", ["m1", "s4"], { "side.txt": "4\n" }],
  ]);
  const clone = (depth, from = r) => { const d = join(tmp(), "c"); git(tmpdir(), ["clone", "-q", "--depth", String(depth), `file://${from.d}`, d]); return d; };
  const fetch = "run git fetch --unshallow";
  expect(check(clone(8)), []); // the boundary (q1 or q2) is older than the anchor
  expect(check(clone(5)), [`shallow clone: the history from the anchor ${r.short("anchor")} to HEAD is not all here (boundary ${r.short("s2")}); ${fetch}`]);
  const both = ["anchor", "s3"].map(r.id).sort().map((id) => id.slice(0, 7)).join(", ");  // the anchor itself, and s3
  expect(check(clone(4)), [`shallow clone: the history from the anchor ${r.short("anchor")} to HEAD is not all here (boundary ${both}); ${fetch}`]);
  // the anchor itself is older than the clone (X1: the pinned anchor q0 is not here)
  const q = repo([["q0", [], { [L]: "a.txt\n", "a.txt": "0\n" }], ["q1", ["q0"], { "a.txt": "1\n" }]]), d = clone(2, q);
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
  assert.equal(c.out, "crucial_ok false (2 commits judged, 2 task lines judged)");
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
  // depth 5 from the pin commit stops at r0, which is older than the anchor: merge-base answers in the clone, not in other
  const s = repo([["q0", [], { "a.txt": "0\n" }], ["r0", ["q0"], { "a.txt": "1\n" }], ["anchor", ["r0"], { [L]: "a.txt\n" }], ["d1", ["anchor"], { "b.txt": "1\n" }], ["d2", ["d1"], { "b.txt": "2\n" }]]);
  const d = join(tmp(), "c");
  git(tmpdir(), ["clone", "-q", "--depth", "5", `file://${s.d}`, d]);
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
    assert.equal(c.out, `crucial_ok false (${head === "h2" ? 4 : 5} commits judged, 0 task lines judged)`);
  }
});

test("crucial: a rebase that rewrites the anchor fails, naming the anchor", () => {
  // anchor2 and d2 are the anchor and its child rewritten (another time); HEAD is the pin commit on d2, and the file still
  // names the anchor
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
  // X18: a line ends in LF or CRLF, so a lone CR at the end is refused
  for (const bad of ["", "abc\n", `${r.id("anchor").slice(0, 39)}\n`, ` ${r.id("anchor")}\n`, `${r.id("anchor")}\r`, `${r.id("anchor")}\r\r\n`]) {
    commit(r.d, { [A]: bad });
    expect(check(r.d), [`${A} does not hold one full commit id`]);
  }
  commit(r.d, { [A]: `${r.id("anchor")}\r\n` });
  expect(check(r.d), []);
  commit(r.d, { [A]: r.id("anchor") });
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

test("crucial: task paths are judged against HEAD's list", () => {
  // the anchor lists scripts/ only; HEAD's list adds docs/ (X20: a list only in the working tree is not read)
  const r = tasks("", "- [ ] T1 [hands] `docs/y.md`\n- [ ] T2 [head] `docs/y.md`\n");
  writeFileSync(join(r.d, L), "scripts/\nMakefile\nREADME\n");
  expect(check(r.d), [at(2, "[head] names docs/y.md, which no entry matches")]);
  commit(r.d, { [L]: "scripts/\nMakefile\ndocs/\n" });
  expect(check(r.d), [at(1, "[hands] names docs/y.md, which matches docs/")]);
});

test("crucial: a linked worktree of a shallow clone reads the clone's shallow file", () => {
  const s = repo([["q0", [], { "a.txt": "0\n" }], ["r0", ["q0"], { "a.txt": "1\n" }], ["anchor", ["r0"], { [L]: "a.txt\n" }], ["d1", ["anchor"], { "b.txt": "1\n" }], ["d2", ["d1"], { "b.txt": "2\n" }]]);
  const d = join(tmp(), "c"), w = join(tmp(), "w");
  git(tmpdir(), ["clone", "-q", "--depth", "4", `file://${s.d}`, d]);
  git(d, ["worktree", "add", "-q", w]);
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
  assert.equal(c.out, "crucial_ok true (2 commits judged, 5 task lines judged)");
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

// The second fix pass (X11 to X27).
// X11: plan/crucial-anchor.txt may pin branches from before D-208; a commit a pin reaches is not judged.
const PIN = "before-D-208";
test("crucial: a pinned pre-D-208 branch is not judged, but a later change to its task line is", () => {
  // p1 and p2 are a hands branch from before the anchor: p1 changes a listed file, p2 adds the tasks file with an untagged
  // line; m1 merges it. With p2 pinned neither fails (m1 creates no tasks file: p2 has it); t1 then ticks the line.
  const line = "# Tasks\n- [ ] T1 old untagged `scripts/x.mjs`\n";
  const r = repo([
    ["old", [], { "scripts/x.mjs": "x\n", Makefile: "m\n" }],
    ["p1", ["old"], { "scripts/x.mjs": "p\n" }, hands("p1")],
    ["p2", ["p1"], { [T]: line }, hands("p2")],
    ["anchor", ["old"], { [L]: "scripts/\nMakefile\n" }],
    ["m1", ["anchor", "p2"], { "scripts/x.mjs": "p\n", [T]: line }],
  ]);
  expect(check(r.d), [by(r, "p1", "scripts/x.mjs", "scripts/"), untagged(2)]);
  commit(r.d, { [A]: `${r.anchor}\n${PIN} ${r.id("p2")}\n` });
  const c = check(r.d);
  expect(c, []);
  assert.equal(c.out, "crucial_ok true (3 commits judged, 0 task lines judged)");
  commit(r.d, { [T]: line.replace("[ ]", "[x]") }, "t1");
  expect(check(r.d), [untagged(2)]);
});

test("crucial: a pin that is malformed or names no commit fails, naming its line; one git does not have is skipped", () => {
  // side is off the anchor's line (X30): neither reaches the other
  const r = repo([["old", [], { "o.txt": "0\n" }], ["side", ["old"], { "s.txt": "1\n" }], ["anchor", ["old"], { [L]: "a.txt\n", "a.txt": "0\n" }], ["r1", ["anchor"], { "a.txt": "1\n" }]]);
  const tree = git(r.d, ["rev-parse", `${r.anchor}^{tree}`]).trim(), blob = git(r.d, ["rev-parse", `${r.anchor}:a.txt`]).trim();
  const bad = (n) => `${A} line ${n}: not "${PIN} <full commit id>"`, r1 = r.id("r1"), side = r.id("side");
  for (const [text, failures] of [
    [`${PIN} ${tree}\n`, [`${A} line 2: ${tree.slice(0, 7)} is not a commit`]],
    [`${PIN} ${blob}\n`, [`${A} line 2: ${blob.slice(0, 7)} is not a commit`]],
    [`${PIN} ${"e".repeat(40)}\n`, []],
    [`${r1}\n`, [bad(2)]],
    [`${PIN} ${r1.slice(0, 7)}\n`, [bad(2)]],
    [`before-d-208 ${r1}\n`, [bad(2)]],
    [`${PIN}  ${r1}\n`, [bad(2)]],
    [`${PIN} ${r1} x\n`, [bad(2)]],
    ["\n", [bad(2)]],
    [`${PIN} ${side}\r\n${PIN} ${side}\r`, [bad(3)]],
  ]) {
    commit(r.d, { [A]: `${r.anchor}\n${text}` });
    expect(check(r.d), failures);
  }
});

test("crucial: a hands commit that adds a pin fails, though the pin hides the commit before it", () => {
  const r = repo([
    ["old", [], { "crit/a.txt": "0\n" }],
    ["h0", ["old"], { "crit/a.txt": "1\n" }, hands("h0")],
    ["anchor", ["old"], { [L]: "crit/\n" }],
    ["m", ["anchor", "h0"], { "crit/a.txt": "1\n" }],
  ]);
  expect(check(r.d), [by(r, "h0", "crit/a.txt", "crit/")]);
  commit(r.d, { [A]: `${r.anchor}\n${PIN} ${r.id("h0")}\n` }, hands("h1").trim());
  const h1 = git(r.d, ["rev-parse", "--short=7", "HEAD"]).trim();
  expect(check(r.d), [`${h1}: ${A} matches ${A} (a hands commit)`]);
});

// X21 (A2-2): the check reads only UTF-8 commit messages, and looks for the trailer in a message's bytes too.
// A commit written byte for byte on HEAD: the files, an encoding header when enc is given, and the message's bytes.
function raw(d, files, enc, msg) {
  for (const [p, v] of Object.entries(files)) writeFileSync(join(d, p), v);
  git(d, ["add", "--", ...Object.keys(files)]);
  const tree = git(d, ["write-tree"]).trim(), parent = git(d, ["rev-parse", "HEAD"]).trim();
  const head = `tree ${tree}\nparent ${parent}\nauthor t <> 1700000600 +0000\ncommitter t <> 1700000600 +0000\n${enc ? `encoding ${enc}\n` : ""}\n`;
  const id = git(d, ["hash-object", "-t", "commit", "-w", "--stdin"], Buffer.concat([Buffer.from(head), msg])).trim();
  git(d, ["update-ref", "HEAD", id]);
  return id.slice(0, 7);
}
// IBM037 (EBCDIC) bytes of letters, digits and the signs a trailer holds
const ebcdic = (s) => Buffer.from([...s].map((ch) => {
  const sign = { " ": 0x40, ".": 0x4b, "<": 0x4c, ">": 0x6e, "-": 0x60, ":": 0x7a, "@": 0x7c, "\n": 0x25 }[ch];
  if (sign) return sign;
  if (/[0-9]/.test(ch)) return 0xf0 + Number(ch);
  const i = "abcdefghijklmnopqrstuvwxyz".indexOf(ch.toLowerCase()), upper = ch === ch.toLowerCase() ? 0 : 0x40;
  return upper + (i < 9 ? 0x81 + i : i < 18 ? 0x91 + i - 9 : 0xa2 + i - 18);
}));

test("crucial: a commit whose message is not UTF-8 fails, and its trailer is read from its bytes", () => {
  const r = repo([["anchor", [], { [L]: "crit/\n", "crit/a.txt": "0\n", "o.txt": "0\n" }]]);
  const enc = (id, e) => `${id}: the check reads only UTF-8 commit messages (encoding ${e})`, cr = (id) => `${id}: crit/a.txt matches crit/ (a hands commit)`;
  // UTF-8 bytes under a UTF-16 header: git shows no message, but the bytes hold the trailer
  const e1 = raw(r.d, { "crit/a.txt": "1\n" }, "UTF-16", Buffer.from(hands("e1")));
  // EBCDIC bytes under their own header: git re-encodes them, the trailer with them
  const e2 = raw(r.d, { "crit/a.txt": "2\n" }, "IBM037", ebcdic(hands("e2")));
  // a head commit to an ordinary path fails all the same; UTF-8 in any letter case, with or without the dash, passes
  const e3 = raw(r.d, { "o.txt": "3\n" }, "latin1", Buffer.from("e3\n"));
  raw(r.d, { "o.txt": "4\n" }, "utf8", Buffer.from("e4\n"));
  raw(r.d, { "o.txt": "5\n" }, "UTF-8", Buffer.from("e5\n"));
  const e6 = raw(r.d, { "crit/a.txt": "6\n" }, "Utf-8", Buffer.from(hands("e6")));
  const c = check(r.d);
  expect(c, [enc(e1, "UTF-16"), cr(e1), enc(e2, "IBM037"), cr(e2), enc(e3, "latin1"), cr(e6)]);
  assert.equal(c.out, "crucial_ok false (7 commits judged, 0 task lines judged)");
});

// X25 (A2-7): a hands merge keeps each listed path as a parent whose own list matches it has it.
test("crucial: a hands merge keeps a listed path only as a parent that lists it has it", () => {
  // h1 changes crit2/x.txt before main lists crit2/; m1 merges main into the branch and keeps h1's version
  const r = repo([
    ["base", [], { [L]: "crit/\n", "crit/a.txt": "0\n", "crit2/x.txt": "0\n", "o.txt": "0\n" }],
    ["h1", ["base"], { "crit2/x.txt": "evil\n" }, hands("h1")],
    ["l1", ["base"], { [L]: "crit/\ncrit2/\n", "crit/a.txt": "1\n" }],
    ["m1", ["h1", "l1"], { [L]: "crit/\ncrit2/\n", "crit/a.txt": "1\n" }, hands("m1")],
  ]);
  // X34: and h1 enters l1's line, which lists crit2/, through m1
  expect(check(r.d), [`${r.short("m1")}: crit2/x.txt matches crit2/ (a hands merge that does not keep the version of a parent that lists it)`, via(r, "h1", "crit2/x.txt", "crit2/", "m1")]);
  // a hands merge of main that takes main's change to a listed file passes; one that changes only the file's mode fails
  const main = (files) => repo([
    ["base", [], { [L]: "crit/\n", "crit/a.txt": "0\n", "o.txt": "0\n" }],
    ["h1", ["base"], { "o.txt": "1\n" }, hands("h1")],
    ["t1", ["base"], { "crit/a.txt": "1\n" }],
    ["m1", ["h1", "t1"], files, hands("m1")],
  ]);
  expect(check(main({ "crit/a.txt": "1\n" }).d), []);
  const mode = main({ "crit/a.txt": { mode: "100755", text: "1\n" } });
  expect(check(mode.d), [merged(mode, "m1", "crit/a.txt", "crit/")]);
});

// X26 (A2-8): entries match in any letter case, on task lines too; the evidence and specs exemption does not.
test("crucial: entries match in any letter case", () => {
  const r = repo([
    ["base", [], { [L]: "CLAUDE.md\ncrit/\n", "o.txt": "0\n" }],
    ["h1", ["base"], { "claude.md": "1\n", "Crit/a.txt": "1\n", "Plan/Crucial-Anchor.txt": "x\n", "o.txt": "1\n" }, hands("h1")],
    ["c", ["h1"], { [T]: "- [ ] T1 [hands] `Crit/a.txt`\n- [ ] T2 [head] `CRIT/b.txt`\n- [ ] T3 [head] `Evidence/u/r.txt`\n" }],
  ]);
  expect(check(r.d), [
    by(r, "h1", "claude.md", "CLAUDE.md"), by(r, "h1", "Crit/a.txt", "crit/"), by(r, "h1", "Plan/Crucial-Anchor.txt", A),
    at(1, "[hands] names Crit/a.txt, which matches crit/"), at(3, "[head] names Evidence/u/r.txt, which no entry matches"),
  ]);
});

// X24 (A2-6): a backticked word is a path when it holds a /, names a file in HEAD, or matches an entry.
test("crucial: a name that an entry matches is a path, though no file has it", () => {
  const r = repo([
    ["anchor", [], { [L]: "scripts/\n.mcp.json\n", "scripts/x.mjs": "x\n", "docs/y.md": "y\n", README: "r\n" }],
    ["c", ["anchor"], { [T]: "- [ ] T1 [hands] `.mcp.json`\n- [ ] T2 [head] `.mcp.json`\n- [ ] T3 [hands] `notes.txt` and `docs/y.md`\n- [ ] T4 [head] `README:3`\n" }],
  ]);
  // a file in HEAD named with a line number is a path too
  expect(check(r.d), [at(1, "[hands] names .mcp.json, which matches .mcp.json"), at(4, "[head] names README:3, which no entry matches")]);
});

// X23 (A2-5): a tasks file that a judged commit creates is judged whole, whatever blame gives its lines.
test("crucial: a tasks file moved into place after the anchor is judged whole", () => {
  const old = "# Notes\n- [ ] T1 old untagged `scripts/x.mjs`\n";
  const r = repo([
    ["old", [], { "specs/U/notes.md": old, "scripts/x.mjs": "x\n" }],
    ["anchor", ["old"], { [L]: "scripts/\n" }],
    ["mv", ["anchor"], { "specs/U/notes.md": null, [T]: old }],
  ]);
  const c = check(r.d);
  expect(c, [untagged(2)]);
  assert.equal(c.out, "crucial_ok false (2 commits judged, 1 task lines judged)");
});

// X15 (C2-2, A2-4): a tasks-file line that holds a lone CR, U+2028 or U+2029 fails, naming the line; an old line too.
// X31 (C3-4): and every other break Python's splitlines() knows.
const BREAK = "holds a line break other than LF (a lone CR, VT, FF, FS, GS, RS, U+0085, U+2028 or U+2029)";
test("crucial: a tasks-file line with a lone CR, U+2028 or U+2029 fails", () => {
  const old = "# Tasks\n- [ ] T1 old\u2029line\n";
  const now = `${old}- [ ] T2 untagged\u2028more \`scripts/x.mjs\`\n- [ ] T3 [hands] \`docs/y.md\`\r- [ ] T4 [hands] \`scripts/x.mjs\`\n# a note\u2028\n- [ ] T5 [head] \`scripts/x.mjs\`\r\n`;
  const c = check(tasks(old, now).d);
  const lone = (n) => at(n, BREAK);
  expect(c, [lone(2), lone(3), lone(4), lone(5)]);
  assert.equal(c.out, "crucial_ok false (2 commits judged, 1 task lines judged)");
});

// X19 (C2 plants TL-A, TL-B, TL-C, CR-B): readings the tests pin.
test("crucial: T7A has no tags, a tab separates tags, and two blanks after the dash make no task line", () => {
  const now = "- [ ] T7A [head] `scripts/x.mjs`\n- [ ] T8 [head]\t[US1] `scripts/x.mjs`\n-  [ ] T9 untagged\n- [ ] T10 [P]\t[head] `scripts/x.mjs`\n";
  const c = check(tasks("", now).d);
  expect(c, [untagged(1)]);
  assert.equal(c.out, "crucial_ok false (2 commits judged, 3 task lines judged)");
});

test("crucial: a tab before a # in an entry is refused like a blank", () => {
  const r = repo([["base", [], { [L]: "x.txt\t# note\nx.txt\n", "x.txt": "0\n" }]]);
  expect(check(r.d), [`${L} line 1: holds a # comment after the entry (a comment starts its line)`]);
});

// X14 (C2-1): tests for the C2 plants CR-C and CR-G (CR-E is the CRLF working-tree test of X20).
test("crucial: with two merge bases, a hands merge that keeps a crucial file one parent deleted fails", () => {
  const r = repo([
    ["base", [], { [L]: "crucial/\n", "crucial/a.txt": "0\n", "crucial/b.txt": "0\n", "crucial/c.txt": "0\n" }],
    ["x1", ["base"], { "crucial/a.txt": "1\n" }],
    ["y1", ["base"], { "crucial/b.txt": "1\n" }],
    ["x2", ["x1", "y1"], { "crucial/b.txt": "1\n" }],
    ["y2", ["y1", "x1"], { "crucial/a.txt": "1\n" }],
    ["x3", ["x2"], { "crucial/c.txt": null }],
    ["y3", ["y2"], { "plain.txt": "1\n" }],
    ["m1", ["y3", "x3"], {}, hands("m1")],
  ]);
  expect(check(r.d), [merged(r, "m1", "crucial/c.txt", "crucial/")]);
});

// X14 and X27 (A2 plants A and B): the trailer with a tab between its words, with none after the colon, and before another.
test("crucial: a trailer with a tab inside, none after the colon, or a line after it is the hands'", () => {
  const msgs = {
    h1: hands("h1", "Co-Authored-By: Claude\tSonnet 5.5"),
    h2: hands("h2", "Co-Authored-By:Claude Sonnet 5.5"),
    h3: `h3\n\n${SONNET}\nClaude-Session: s1\n`,
  };
  const names = Object.keys(msgs), r = repo([
    ["base", [], { [L]: "crucial/\n", ...Object.fromEntries(names.map((n) => [`crucial/${n}.txt`, "0\n"])) }],
    ...names.map((n, i) => [n, [i ? names[i - 1] : "base"], { [`crucial/${n}.txt`]: "1\n" }, msgs[n]]),
  ]);
  expect(check(r.d), names.map((n) => by(r, n, `crucial/${n}.txt`, "crucial/")));
});

// X27 (A2 plants F, G and I).
test("crucial: a path that holds a slash only before it is normalized is a path", () => {
  expect(check(tasks("", "- [ ] T1 [head] `./GNUmakefile`\n").d), [at(1, "[head] names ./GNUmakefile, which no entry matches")]);
});

test("crucial: a hands octopus merge is judged by its third parent's list", () => {
  const r = repo([
    ["base", [], { [L]: "crit/\n", "crit/a.txt": "0\n", "crit2/x.txt": "0\n", "o.txt": "0\n" }],
    ["p1", ["base"], { "o.txt": "1\n" }], ["p2", ["base"], { "p.txt": "1\n" }], ["p3", ["base"], { [L]: "crit/\ncrit2/\n" }],
    ["m", ["p1", "p2", "p3"], { "p.txt": "1\n", [L]: "crit/\ncrit2/\n", "crit2/x.txt": "evil\n" }, hands("m")],
  ]);
  expect(check(r.d), [merged(r, "m", "crit2/x.txt", "crit2/")]);
});

test("crucial: GIT_COMMON_DIR, GIT_INDEX_FILE and the caller's other GIT_ variables do not reach the check's git", () => {
  // other is a clean repository; with its refs, objects and index the check would judge it, not this one
  const r = repo([["anchor", [], { [L]: "CLAUDE.md\n", "o.txt": "0\n" }], ["c", ["anchor"], { [T]: "- [ ] T1 [hands] `CLAUDE.md`\n" }]]);
  const other = repo([["o1", [], { [L]: "CLAUDE.md\n", "o.txt": "0\n" }]]), g = join(other.d, ".git");
  const env = { GIT_COMMON_DIR: g, GIT_INDEX_FILE: join(g, "index"), GIT_OBJECT_DIRECTORY: join(g, "objects") };
  expect(check(r.d, env), [at(1, "[hands] names CLAUDE.md, which matches CLAUDE.md")]);
});

// The third fix pass (X28 to X33).
// X28 (C3-1): every cat-file batch is NUL-separated, and a judged commit that adds a path holding a LF or CR (a rename or a
// copy to it too) fails, naming it as git quotes it; such a path is named so in every other failure as well.
const quotedByGit = (d) => git(d, ["ls-tree", "-r", "--name-only", "HEAD"]).split("\n").filter((l) => l.startsWith('"'));
const adds = (id, p) => `${id.slice(0, 7)}: adds ${p}, a path that holds a LF or CR`;
const headId = (d) => git(d, ["rev-parse", "HEAD"]).trim();
test("crucial: a tasks path with a LF shifts no cat-file answer, and the commit that adds it fails", () => {
  // c1 moves an old notes file into specs/u/tasks.md (X23: judged whole) and adds specs/a<LF>b/tasks.md
  const r = repo([["anchor", [], { [L]: "crit/\n", "crit/a.txt": "0\n", "notes/old.md": "# Notes\n- [ ] T1 old untagged `crit/a.txt`\n" }]]);
  mkdirSync(join(r.d, "specs/u"), { recursive: true });
  git(r.d, ["mv", "notes/old.md", "specs/u/tasks.md"]);
  commit(r.d, { "specs/a\nb/tasks.md": "# Tasks\n- [ ] T1 untagged `crit/a.txt`\n" }, "c1");
  const c1 = headId(r.d), lf = '"specs/a\\nb/tasks.md"';
  assert.deepEqual(quotedByGit(r.d), [lf]);
  const c = check(r.d);
  expect(c, [adds(c1, lf), `${lf}:2: carries 0 builder tags, not one`, "specs/u/tasks.md:2: carries 0 builder tags, not one"]);
  assert.equal(c.out, "crucial_ok false (2 commits judged, 2 task lines judged)");
});

test("crucial: a commit that adds or renames to a path holding a LF or CR fails, naming it as git quotes it", () => {
  // h1 (hands) adds three such paths, one a gitlink that .gitmodules would hide; h2 renames docs/x.md to one; h3 deletes it
  const sub = '[submodule "g"]\n\tpath = "docs/g\\nh"\n\tignore = all\n';
  const r = repo([["anchor", [], { [L]: "crit/\n", "crit/a.txt": "0\n", "docs/x.md": "x\n", ".gitmodules": sub }]]);
  git(r.d, ["update-index", "--add", "--cacheinfo", `160000,${"1".repeat(40)},docs/g\nh`]);
  commit(r.d, { "docs/ä\nb.md": "a\n", "crit/c\nd.txt": "c\n" }, hands("h1").trim());
  const h1 = headId(r.d);
  git(r.d, ["rm", "-q", "docs/x.md"]);
  commit(r.d, { "docs/x\r.md": "x\n" }, "h2");
  const h2 = headId(r.d), [cd, gh, xr, ab] = ['"crit/c\\nd.txt"', '"docs/g\\nh"', '"docs/x\\r.md"', '"docs/\\303\\244\\nb.md"'];
  assert.deepEqual(quotedByGit(r.d), [cd, gh, xr, ab]);
  git(r.d, ["rm", "-q", "docs/x\r.md"]);
  commit(r.d, { "docs/y.md": "y\n" }, "h3");
  expect(check(r.d), [adds(h1, cd), adds(h1, gh), adds(h1, ab), `${h1.slice(0, 7)}: ${cd} matches crit/ (a hands commit)`, adds(h2, xr)]);
});

test("crucial: a judged root commit that adds a LF path fails, as does the merge that brings it in", () => {
  const lf = '"docs/r\\ns.md"', r = repo([
    ["anchor", [], { [L]: "crit/\n", "crit/a.txt": "0\n" }],
    ["r0", [], { [lf]: "r\n" }],
    ["m0", ["anchor", "r0"], { [lf]: "r\n" }],
  ]);
  expect(check(r.d), [adds(r.id("r0"), lf), adds(r.id("m0"), lf)]);
});

test("crucial: a merge that brings in a LF path from a pinned branch fails, whichever parent comes first", () => {
  const r = repo([
    ["old", [], { "o.txt": "0\n" }],
    ["p1", ["old"], { '"docs/p\\nq.md"': "p\n" }],
    ["anchor", ["old"], { [L]: "crit/\n", "crit/a.txt": "0\n" }],
  ], "anchor");
  const p1 = r.id("p1"), lf = '"docs/p\\nq.md"';
  commit(r.d, { [A]: `${r.anchor}\n${PIN} ${p1}\n` });
  const tip = headId(r.d);
  git(r.d, ["-c", "user.name=t", "-c", "user.email=t@x", "merge", "-q", "--no-edit", p1]);
  const m1 = headId(r.d);
  expect(check(r.d), [adds(m1, lf)]);
  const m2 = git(r.d, ["-c", "user.name=t", "-c", "user.email=t@x", "commit-tree", `${m1}^{tree}`, "-p", p1, "-p", tip, "-m", "m2"]).trim();
  git(r.d, ["reset", "-q", "--hard", m2]);
  expect(check(r.d), [adds(m2, lf)]);
});

// X29 (C3-2): X25 compares the mode too. k1, a hands chmod made before main listed x/, passes; k2, a hands merge of main,
// keeps k1's mode, which main, the parent that lists x/, does not have. The base rule passes it: only k1 changed the file.
test("crucial: a hands merge that keeps a mode change made before main listed the path fails on X25", () => {
  const r = repo([
    ["anchor", [], { [L]: "crit/\n", "crit/a.txt": "0\n", "x/a.sh": "s\n" }],
    ["k1", ["anchor"], { "x/a.sh": { mode: "100755", text: "s\n" } }, hands("k1")],
    ["m1", ["anchor"], { [L]: "crit/\nx/\n" }],
    ["k2", ["k1", "m1"], { [L]: "crit/\nx/\n" }, hands("k2")],
  ]);
  expect(check(r.d), [`${r.short("k2")}: x/a.sh matches x/ (a hands merge that does not keep the version of a parent that lists it)`, via(r, "k1", "x/a.sh", "x/", "k2")]);
});

// X30 (C3-3): a pin is from before D-208, off the anchor's line: one the anchor reaches, or one that reaches the anchor,
// fails, naming its line, and is not applied.
test("crucial: a pin on the anchor's line fails, naming its line, and is not applied", () => {
  const r = repo([
    ["old", [], { "crit/a.txt": "0\n" }],
    ["side", ["old"], { "o.txt": "1\n" }],
    ["anchor", ["old"], { [L]: "crit/\n" }],
    ["h1", ["anchor"], { "crit/a.txt": "1\n" }, hands("h1")],
  ]);
  const line = (n, name, why) => `${A} line ${n}: ${r.short(name)} is on the anchor's line (${why})`;
  commit(r.d, { [A]: `${r.anchor}\n${PIN} ${r.id("h1")}\n${PIN} ${r.id("old")}\n${PIN} ${r.anchor}\n${PIN} ${r.id("side")}\n` });
  expect(check(r.d), [line(2, "h1", "the anchor reaches it"), line(3, "old", "it reaches the anchor"), line(4, "anchor", "the anchor reaches it"), by(r, "h1", "crit/a.txt", "crit/")]);
});

// X31 (C3-4): VT, FF, FS, GS, RS and U+0085 break a line for Python's splitlines(); US (0x1f) does not.
test("crucial: a tasks-file line with VT, FF, FS, GS, RS or U+0085 fails, as Python's splitlines() breaks there", () => {
  const now = "# Tasks\n- [ ] T1 [head] `scripts/x.mjs`\v\n- [ ] T2 [head] `scripts/x.mjs`\f\n# \x1c\n# \x1d\n# \x1e\n# \x85\n# \x1f\n";
  const c = check(tasks("# Tasks\n", now).d);
  expect(c, [2, 3, 4, 5, 6, 7].map((n) => at(n, BREAK)));
});

// X32 (C3-5): with no HEAD commit the check fails with a message, not a stack trace.
test("crucial: a repository with no commit fails with a message", () => {
  const d = tmp();
  git(d, ["init", "-q", "-b", "main"]);
  const r = spawnSync(process.execPath, [SCRIPT, "check"], { cwd: d, env: process.env, encoding: "utf8" });
  assert.equal(r.status, 1);
  assert.equal(r.stdout, "crucial_ok false\n");
  assert.equal(r.stderr, "HEAD names no commit (the repository has none yet)\n");
});

// X33 (C3 plants): two pins both applied; X23's "created" needs the commit's own blob; a staged name changes nothing.
test("crucial: two pins in one file are both applied", () => {
  const r = repo([
    ["old", [], { "crit/a.txt": "0\n", "crit/b.txt": "0\n" }],
    ["p1", ["old"], { "crit/a.txt": "1\n" }, hands("p1")],
    ["p2", ["old"], { "crit/b.txt": "1\n" }, hands("p2")],
    ["anchor", ["old"], { [L]: "crit/\n" }],
    ["m1", ["anchor", "p1"], { "crit/a.txt": "1\n" }],
    ["m2", ["m1", "p2"], { "crit/b.txt": "1\n" }],
  ]);
  expect(check(r.d), [by(r, "p1", "crit/a.txt", "crit/"), by(r, "p2", "crit/b.txt", "crit/")]);
  commit(r.d, { [A]: `${r.anchor}\n${PIN} ${r.id("p1")}\n${PIN} ${r.id("p2")}\n` });
  expect(check(r.d), []);
});

test("crucial: a tasks file older than a side branch's fork is not created by the branch or its merge", () => {
  // s1 forks before the tasks file existed: neither s1 (which has no tasks file) nor m1 (whose first parent has it) creates it
  const r = repo([
    ["old", [], { "x.txt": "0\n" }],
    ["t0", ["old"], { [T]: "# Tasks\n- [ ] T1 old untagged `scripts/x.mjs`\n" }],
    ["anchor", ["t0"], { [L]: "scripts/\n", "scripts/x.mjs": "x\n" }],
    ["s1", ["old"], { "y.txt": "1\n" }],
    ["m1", ["anchor", "s1"], { "y.txt": "1\n" }],
  ]);
  const c = check(r.d);
  expect(c, []);
  assert.equal(c.out, "crucial_ok true (3 commits judged, 0 task lines judged)");
});

test("crucial: a name staged but not committed is no path", () => {
  const r = repo([["anchor", [], { [L]: "crit/\n", "crit/a.txt": "0\n" }], ["c1", ["anchor"], { [T]: "- [ ] T1 [head] `crit/a.txt` `foo`\n" }]]);
  expect(check(r.d), []);
  writeFileSync(join(r.d, "foo"), "f\n");
  git(r.d, ["add", "foo"]);
  expect(check(r.d), []);
});

// The fourth fix pass (X34 to X39).
// X34 (A3-1): a hands commit is judged where it enters a line too: for each judged merge, whoever signed it, and each of its
// parents, every judged hands commit the merge brings into that parent's line is judged against the list at that parent.
test("crucial: a hands commit on a pinned branch that a head merge brings into main is judged against main's list", () => {
  const r = repo([
    ["old", [], { "o.txt": "0\n" }],
    ["p", ["old"], { "p.txt": "1\n" }],
    ["anchor", ["old"], { [L]: "crit/\n", "crit/a.txt": "0\n" }],
    ["l1", ["anchor"], { [L]: "crit/\n.mcp.json\nscripts/*.py\n.claude/\n" }],
    ["h", ["p"], { ".mcp.json": "{}\n", "scripts/json.py": "x\n", ".claude/settings.json": "{}\n" }, hands("h")],
    ["m", ["l1", "h"], { ".mcp.json": "{}\n", "scripts/json.py": "x\n", ".claude/settings.json": "{}\n" }],
  ]);
  commit(r.d, { [A]: `${r.anchor}\n${PIN} ${r.id("p")}\n` });
  expect(check(r.d), [via(r, "h", ".mcp.json", ".mcp.json", "m"), via(r, "h", "scripts/json.py", "scripts/*.py", "m"), via(r, "h", ".claude/settings.json", ".claude/", "m")]);
});

test("crucial: a hands branch forked from an older list fails when a head merge brings it in, whichever parent comes first", () => {
  for (const parents of [["l1", "h"], ["h", "l1"]]) {
    const r = repo([
      ["anchor", [], { [L]: "crit/\n", "crit/a.txt": "0\n" }],
      ["h", ["anchor"], { ".mcp.json": "{}\n" }, hands("h")],
      ["l1", ["anchor"], { [L]: "crit/\n.mcp.json\n" }],
      ["m", parents, parents[0] === "l1" ? { ".mcp.json": "{}\n" } : { [L]: "crit/\n.mcp.json\n" }],
    ]);
    expect(check(r.d), [via(r, "h", ".mcp.json", ".mcp.json", "m")]);
  }
});

test("crucial: a head merge of a hands branch that touches only ordinary paths passes, and listing them later changes nothing", () => {
  const r = repo([
    ["anchor", [], { [L]: "crit/\n", "crit/a.txt": "0\n" }],
    ["h", ["anchor"], { "docs/x.md": "x\n" }, hands("h")],
    ["l1", ["anchor"], { [L]: "crit/\n.mcp.json\n" }],
    ["m", ["l1", "h"], { "docs/x.md": "x\n" }],
  ]);
  expect(check(r.d), []);
  commit(r.d, { [L]: "crit/\n.mcp.json\ndocs/\n" });
  expect(check(r.d), []);
});

test("crucial: a merge does not judge again a hands commit already in the line it enters", () => {
  // h1 is in l's line before the head lists docs/; M brings s into l's line, and s's history holds h1 too: h1 enters no line
  const r = repo([
    ["anchor", [], { [L]: "crit/\n", "o.txt": "0\n" }],
    ["h1", ["anchor"], { "docs/a.md": "a\n" }, hands("h1")],
    ["l", ["h1"], { [L]: "crit/\ndocs/\n" }],
    ["s", ["h1"], { "s.txt": "s\n" }],
    ["M", ["l", "s"], { [L]: "crit/\ndocs/\n", "s.txt": "s\n" }],
  ]);
  expect(check(r.d), []);
});

test("crucial: a hands merge that a head merge brings in is judged against the list where it enters", () => {
  // hm adds .mcp.json, which neither side has and neither side's list names; l1 lists it, then m brings hm in
  const r = repo([
    ["anchor", [], { [L]: "crit/\n", "crit/a.txt": "0\n" }],
    ["s1", ["anchor"], { "o.txt": "1\n" }, hands("s1")],
    ["s2", ["anchor"], { "p.txt": "1\n" }],
    ["hm", ["s1", "s2"], { "p.txt": "1\n", ".mcp.json": "{}\n" }, hands("hm")],
    ["l1", ["anchor"], { [L]: "crit/\n.mcp.json\n" }],
    ["m", ["l1", "hm"], { "o.txt": "1\n", "p.txt": "1\n", ".mcp.json": "{}\n" }],
  ]);
  expect(check(r.d), [`${r.short("hm")}: .mcp.json matches .mcp.json (a hands merge that does not keep each side's version, merged by ${r.short("m")})`]);
});

test("crucial: a hands merge with no merge base that a head merge brings in fails on the paths listed where it enters", () => {
  const r = repo([
    ["anchor", [], { [L]: "crit/\n", "crit/a.txt": "0\n" }],
    ["r0", [], { ".mcp.json": "{}\n" }],
    ["hm", ["anchor", "r0"], { ".mcp.json": "{}\n" }, hands("hm")],
    ["l1", ["anchor"], { [L]: "crit/\n.mcp.json\n" }],
    ["m", ["l1", "hm"], { ".mcp.json": "{}\n" }],
  ]);
  const none = (p, e, by = "") => `${r.short("hm")}: ${p} matches ${e} (a hands merge of histories with no merge base${by})`;
  expect(check(r.d), [none("crit/a.txt", "crit/"), none(L, L), none(".mcp.json", ".mcp.json", `, merged by ${r.short("m")}`)]);
});

test("crucial: a bad line in the list where a hands commit enters fails it", () => {
  const r = repo([
    ["anchor", [], { [L]: "crit/\n", "crit/a.txt": "0\n" }],
    ["h", ["anchor"], { "docs/x.md": "x\n" }, hands("h")],
    ["l1", ["anchor"], { [L]: "crit/\n/abs\n" }],
    ["m", ["l1", "h"], { "docs/x.md": "x\n" }],
    ["l2", ["m"], { [L]: "crit/\n" }],
  ]);
  expect(check(r.d), [`${r.short("h")}: ${L} at ${r.short("l1")} line 2: starts with /`]);
});

// X35 (A3-2): entries match under Unicode case folding: the long s (U+017F) folds to s, the Kelvin sign (U+212A) to k.
test("crucial: entries match under Unicode case folding", () => {
  const s = String.fromCodePoint(0x17f), k = String.fromCodePoint(0x212a);
  const r = repo([
    ["anchor", [], { [L]: "AGENTS.md\n.mcp.json\nMakefile\n", "o.txt": "0\n" }],
    ["h", ["anchor"], { [`AGENT${s}.md`]: "e\n", [`.mcp.j${s}on`]: "{}\n", [`Ma${k}efile`]: "m\n", MaKefile: "m\n", [`plan/crucial-path${s}.txt`]: "x\n" }, hands("h")],
  ]);
  expect(check(r.d), [by(r, "h", `AGENT${s}.md`, "AGENTS.md"), by(r, "h", `.mcp.j${s}on`, ".mcp.json"), by(r, "h", "MaKefile", "Makefile"), by(r, "h", `Ma${k}efile`, "Makefile"), by(r, "h", `plan/crucial-path${s}.txt`, L)]);
});

// X36 (A3-3): every specs/<name> in HEAD is a folder; a symlink, a file or a gitlink there fails, naming it, and so does a
// specs that is not a folder.
test("crucial: a specs entry that is not a folder fails, naming it", () => {
  const r = repo([
    ["anchor", [], { [L]: "crit/\n", "crit/a.txt": "0\n", "legacy/x/tasks.md": "- [x] T1 [hands] `crit/a.txt`\n" }],
    ["h", ["anchor"], { "specs/evil": { mode: "120000", text: "../legacy/x" }, "specs/note.md": "n\n", "specs/g": ["160000", "1".repeat(40)] }, hands("h")],
  ]);
  expect(check(r.d), ["specs/evil is not a folder", "specs/g is not a folder", "specs/note.md is not a folder"]);
  expect(check(repo([["anchor", [], { [L]: "crit/\n", specs: "x\n" }]]).d), ["specs is not a folder"]);
});

// X37 (A3-4), since X43 by blame's --no-follow: old lines a judged commit moves into a tasks file are judged.
test("crucial: old lines that a hands merge moves into an old tasks file by a rename are judged", () => {
  // a deletes specs/new/tasks.md; M, a hands merge of m1 and a, appends the old file's lines to it and deletes the old file:
  // blame, which follows no rename, gives them to M (the old file's name holds a LF and a non-ASCII letter)
  const old = "- [ ] T1 [hands] edit `scripts/gate.mjs`\n- [ ] T2 old untagged two\n- [ ] T3 old untagged three\n- [ ] T4 old untagged four\n- [ ] T5 old untagged five\n";
  const nw = "- [ ] T9 [head] `specs/new/spec.md`\n", N = "specs/new/tasks.md", O = '"specs/old\\n\\303\\244/tasks.md"';
  const r = repo([
    ["o0", [], { [O]: old, [N]: nw }],
    ["o", ["o0"], { [L]: "scripts/gate.mjs\n", "scripts/gate.mjs": "g\n" }],
    ["a", ["o"], { [N]: null, "a.txt": "x\n" }, hands("a")],
    ["m1", ["o"], { "b.txt": "y\n" }],
    ["M", ["m1", "a"], { [N]: nw + old, [O]: null, "a.txt": "x\n" }, hands("M")],
  ], "M", "o");
  expect(check(r.d), [`${N}:2: [hands] names scripts/gate.mjs, which matches scripts/gate.mjs`, ...[3, 4, 5, 6].map((n) => `${N}:${n}: carries 0 builder tags, not one`)]);
});

test("crucial: old lines a hands merge moves into a tasks file on both sides of a line of its own are judged", () => {
  // M writes N as two of O's lines, o1's line, then the rest of O, and deletes O: blame gives O's lines to M, in two groups
  // (X37's r14 test, renamed by X43: blame no longer names their old path)
  const O = "specs/old/tasks.md", N = "specs/new/tasks.md", nw = "- [ ] T9 [head] `specs/new/spec.md`\n";
  const old = ["one", "two", "three", "four", "five", "six"].map((w, i) => `- [ ] T${i + 1} old untagged ${w}\n`);
  const r = repo([
    ["o0", [], { [O]: old.join("") }],
    ["o1", ["o0"], { [N]: nw }],
    ["anchor", ["o1"], { [L]: "crit/\n" }],
    ["a", ["anchor"], { [N]: null, "a.txt": "x\n" }, hands("a")],
    ["m1", ["anchor"], { "b.txt": "y\n" }],
    ["M", ["m1", "a"], { [N]: [...old.slice(0, 2), nw, ...old.slice(2)].join(""), [O]: null, "a.txt": "x\n" }, hands("M")],
  ]);
  const at = (n) => `${N}:${n}: carries 0 builder tags, not one`;
  expect(check(r.d), [1, 2, 4, 5, 6, 7].map(at));
});

test("crucial: lines a rename before the anchor brought into a tasks file stay exempt", () => {
  const old = "# Tasks\n- [ ] T1 old untagged `scripts/x.mjs`\n";
  const r = repo([
    ["o0", [], { "specs/U/notes.md": old, "scripts/x.mjs": "x\n" }],
    ["o1", ["o0"], { "specs/U/notes.md": null, [T]: old }],
    ["anchor", ["o1"], { [L]: "scripts/\n" }],
    ["c1", ["anchor"], { "o.txt": "1\n" }],
  ]);
  const c = check(r.d);
  expect(c, []);
  assert.equal(c.out, "crucial_ok true (2 commits judged, 0 task lines judged)");
});

test("crucial: an old file moved where a folder stood at a tasks path before the anchor is judged", () => {
  const old = "- [ ] T1 old untagged one\n- [ ] T2 old untagged two\n";
  const r = repo([
    ["o0", [], { "specs/old/tasks.md": old, [`${T}/x.txt`]: "x\n" }],
    ["anchor", ["o0"], { [L]: "crit/\n" }],
    ["h", ["anchor"], { [`${T}/x.txt`]: null, "specs/old/tasks.md": null, [T]: old }, hands("h")],
  ]);
  expect(check(r.d), [untagged(1), untagged(2)]);
});

// X38 (A3-5): a task-line path drops a trailing #L<n> or #L<n>-L<m> and every trailing :<n> group before it is matched.
test("crucial: a path with #L or several :<n> groups after it is matched without them", () => {
  const c = check(tasks("", "- [ ] T1 [hands] tidy `scripts/x.mjs#L10`, `Makefile:10:5` and `Makefile#L1-L2`\n").d);
  expect(c, [at(1, "[hands] names scripts/x.mjs#L10, which matches scripts/"), at(1, "[hands] names Makefile:10:5, which matches Makefile"), at(1, "[hands] names Makefile#L1-L2, which matches Makefile")]);
});

// X39 (A3 plants Q11, Q12, Q13, Q14).
test("crucial: a tasks file a judged commit adds where its parent has a folder is created", () => {
  // f0, before the anchor (the anchor merges it), holds a folder at T's path; c1 replaces it with T's old text; m merges c1
  // into the anchor's line, whose T has that text, so blame gives the lines to o0 at T's own path: only X23 judges them,
  // and only if a folder at T in c1's parent counts as no tasks file
  const oldT = "# Tasks\n- [ ] T1 old untagged `scripts/x.mjs`\n";
  const r = repo([
    ["r0", [], { "x.txt": "0\n" }],
    ["o0", ["r0"], { [T]: oldT }],
    ["f0", ["r0"], { [`${T}/x.txt`]: "x\n" }],
    ["anchor", ["o0", "f0"], { [`${T}/x.txt`]: null, [T]: oldT, [L]: "scripts/\n", "scripts/x.mjs": "x\n" }],
    ["c1", ["f0"], { [`${T}/x.txt`]: null, [T]: oldT }],
    ["m", ["anchor", "c1"], {}],
  ]);
  expect(check(r.d), [untagged(2)]);
});

test("crucial: a commit that changes a LF path it did not add passes", () => {
  const lf = '"docs/p\\nq.md"', r = repo([["old", [], { [lf]: "p\n" }], ["anchor", ["old"], { [L]: "crit/\n" }], ["c", ["anchor"], { [lf]: "q\n" }]]);
  expect(check(r.d), []);
});

test("crucial: a failure quotes ESC and DEL in a path as git does", () => {
  const r = repo([["anchor", [], { [L]: "crit/\n", "crit/a.txt": "0\n" }], ["h", ["anchor"], { "crit/d\x7fe.txt": "d\n", "crit/e\x1bf.txt": "e\n" }, hands("h")]]);
  const [del, esc] = ['"crit/d\\177e.txt"', '"crit/e\\033f.txt"'];
  assert.deepEqual(quotedByGit(r.d), [del, esc]);
  expect(check(r.d), [`${r.short("h")}: ${del} matches crit/ (a hands commit)`, `${r.short("h")}: ${esc} matches crit/ (a hands commit)`]);
});

// The fifth fix pass (X43 to X50).
// X43 (C4-F1, A4-1, A4-2): blame does not follow a file's renames (--no-follow), so a line is given to the commit that put it
// at its path. A rename before the anchor keeps its lines with that exempt commit, whatever a merge brings in later; a judged
// commit that moves old lines into a tasks file, by a rename, a copy or a merge's side, owns them.
const O = "specs/old/tasks.md", oldLines = "# Tasks\n- [ ] T1 old untagged one\n- [ ] T2 old untagged two\n";
const cfg = ["-c", "user.name=t", "-c", "user.email=t@x"];
test("crucial: a head merge of a branch forked before a tasks file's rename passes, with -s ours and as a real merge", () => {
  // C4's P-J and origin/s4's shape: o1 renames O to T before the anchor; s, forked before it and judged, still holds O
  for (const how of [["-s", "ours"], []]) {
    const r = repo([
      ["o0", [], { [O]: oldLines, "x.txt": "0\n" }],
      ["s", ["o0"], { "s.txt": "s\n" }],
      ["o1", ["o0"], { [O]: null, [T]: oldLines }],
      ["anchor", ["o1"], { [L]: "crit/\n" }],
    ], "anchor");
    git(r.d, [...cfg, "merge", "-q", "--no-ff", "--no-edit", ...how, r.id("s")]);
    const c = check(r.d);
    expect(c, []);
    assert.equal(c.out, "crucial_ok true (3 commits judged, 0 task lines judged)");
  }
});

test("crucial: a head merge of a pinned branch forked before a tasks file's rename passes", () => {
  // A4-2: p is pinned and still holds O; M takes p in
  const r = repo([
    ["o0", [], { [O]: oldLines, "x.txt": "0\n" }],
    ["p", ["o0"], { "p.txt": "1\n" }],
    ["o1", ["o0"], { [O]: null, [T]: oldLines }],
    ["anchor", ["o1"], { [L]: "crit/\n" }],
    ["M", ["anchor", "p"], { "p.txt": "1\n" }],
  ], "M", "anchor");
  commit(r.d, { [A]: `${r.anchor}\n${PIN} ${r.id("p")}\n` });
  const c = check(r.d);
  expect(c, []);
  assert.equal(c.out, "crucial_ok true (3 commits judged, 0 task lines judged)");
});

test("crucial: old lines a hands merge moves into a tasks file are judged, after one or two renames before the anchor, or copied with their file kept", () => {
  // A4-1 (O was O1 before the anchor), C4-F2 and X44 (O2, then O1, then O) and A4's copy (M keeps O): M appends O's lines to N
  const old = "- [ ] T1 [hands] edit `scripts/gate.mjs`\n- [ ] T2 old untagged two\n- [ ] T3 old untagged three\n";
  const nw = "- [ ] T9 [head] `specs/new/spec.md`\n", N = "specs/new/tasks.md", O1 = "specs/older/tasks.md", O2 = "specs/oldest/tasks.md";
  const before = {
    "renamed once": [["o01", [], { [O1]: old, [N]: nw }], ["o0", ["o01"], { [O1]: null, [O]: old }]],
    "renamed twice": [["o00", [], { [O2]: old, [N]: nw }], ["o01", ["o00"], { [O2]: null, [O1]: old }], ["o0", ["o01"], { [O1]: null, [O]: old }]],
    copied: [["o0", [], { [O]: old, [N]: nw }]],
  };
  for (const [kind, first] of Object.entries(before)) {
    const r = repo([
      ...first,
      ["o", ["o0"], { [L]: "scripts/gate.mjs\n", "scripts/gate.mjs": "g\n" }],
      ["a", ["o"], { [N]: null, "a.txt": "x\n" }, hands("a")],
      ["m1", ["o"], { "b.txt": "y\n" }],
      ["M", ["m1", "a"], { [N]: nw + old, [O]: kind === "copied" ? old : null, "a.txt": "x\n" }, hands("M")],
    ], "M", "o");
    const c = check(r.d);
    assert.deepEqual(sorted(c.failures), sorted([`${N}:2: [hands] names scripts/gate.mjs, which matches scripts/gate.mjs`, `${N}:3: carries 0 builder tags, not one`, `${N}:4: carries 0 builder tags, not one`]), kind);
    assert.equal(c.status, 1, kind);
  }
});

// X47 (C4 plant P6): a parent with no list takes the anchor's, and a bad line there is named at the anchor.
test("crucial: a hands commit entering a parent with no list is judged by the anchor's list, named as the anchor's", () => {
  // M's first parent s has no list; h enters s's line, judged by the anchor's list, whose line 2 is bad; l fixes the list
  const r = repo([
    ["r0", [], { "o.txt": "0\n" }],
    ["anchor", ["r0"], { [L]: "crit/\n/abs\n" }],
    ["h", ["anchor"], { "docs/x.md": "x\n" }, hands("h")],
    ["l", ["h"], { [L]: "crit/\n" }],
    ["s", ["r0"], { "s.txt": "s\n" }],
    ["M", ["s", "l"], { [L]: "crit/\n", "docs/x.md": "x\n" }],
  ], "M", "anchor");
  expect(check(r.d), [`${r.short("h")}: ${L} at ${r.short("anchor")} line 2: starts with /`]);
});

// X48 (A4-3, C4-F3): a task-line path is matched as written, with X38's suffix groups dropped, and cut at the first # or :
// after its last slash with a trailing / or . dropped; any form that matches an entry counts.
test("crucial: a task-line path is matched as written, without its suffix groups, and cut at a # or : after its last slash", () => {
  const forms = [
    ["scripts/gate.mjs#L10-20", "scripts/gate.mjs"], ["scripts/gate.mjs#L10C5", "scripts/gate.mjs"], ["scripts/gate.mjs#L10C5-L12C1", "scripts/gate.mjs"],
    ["scripts/gate.mjs:L10", "scripts/gate.mjs"], ["CLAUDE.md#rules", "CLAUDE.md"], ["CLAUDE.md#L10-20", "CLAUDE.md"], ["scripts/gate.mjs/", "scripts/gate.mjs"],
    ["scripts/gate.mjs.", "scripts/gate.mjs"], ["scripts/gate.mjs:10-20", "scripts/gate.mjs"], ["scripts/gate.mjs#L10:5", "scripts/gate.mjs"], ["notes:1", "notes:1"],
    ["CLAUDE.md#rules/", "CLAUDE.md"], ["CLAUDE.md.#rules", "CLAUDE.md"],
  ];
  const text = forms.map(([f], i) => `- [ ] T${i + 1} [hands] tidy \`docs/y.md\` and \`${f}\`\n`).join("") + "- [ ] T20 [head] keep `CLAUDE.md#rules` and `scripts/gate.mjs/`\n";
  const r = repo([
    ["old", [], { "scripts/gate.mjs": "g\n", "CLAUDE.md": "c\n", "docs/y.md": "y\n", "notes:1": "n\n" }],
    ["anchor", ["old"], { [L]: "scripts/gate.mjs\nCLAUDE.md\nnotes:1\n" }],
    ["now", ["anchor"], { [T]: text }],
  ]);
  expect(check(r.d), forms.map(([f, e], i) => at(i + 1, `[hands] names ${f}, which matches ${e}`)));
});

// X49 (A4-4): a hands trailer counts with spaces or tabs before it, as a squash message indents it.
test("crucial: a squash of a hands branch committed with its message, or a trailer indented by a tab, is the hands'", () => {
  const r = repo([
    ["anchor", [], { [L]: "crit/\n", "crit/a.txt": "0\n" }],
    ["h", ["anchor"], { ".mcp.json": "{}\n" }, hands("h")],
    ["l1", ["anchor"], { [L]: "crit/\n.mcp.json\n" }],
  ], "l1", "anchor");
  git(r.d, ["branch", "hb", r.id("h")]);
  git(r.d, [...cfg, "merge", "-q", "--squash", "hb"]);
  git(r.d, [...cfg, "commit", "-q", "--no-edit"]);
  assert.match(git(r.d, ["log", "-1", "--format=%B"]), /^ +Co-Authored-By: Claude Sonnet/m);
  const sq = headId(r.d).slice(0, 7);
  commit(r.d, { "crit/a.txt": "1\n" }, "t\n\n\tco-authored-by: claude haiku 4.5");
  expect(check(r.d), [`${sq}: .mcp.json matches .mcp.json (a hands commit)`, `${headId(r.d).slice(0, 7)}: crit/a.txt matches crit/ (a hands commit)`]);
});

// X50 (A4-5): an octopus whose hands parent and listing parent come in any order.
test("crucial: a hands commit an octopus brings in is judged against the list of the parent it enters, in every parent order", () => {
  const M = ".mcp.json", list = "crit/\n.mcp.json\n";
  for (const parents of [["l1", "s", "h"], ["s", "h", "l1"], ["h", "s", "l1"]]) {
    const r = repo([
      ["anchor", [], { [L]: "crit/\n", "crit/a.txt": "0\n" }],
      ["l1", ["anchor"], { [L]: list }],
      ["s", ["anchor"], { "s.txt": "s\n" }],
      ["h", ["anchor"], { [M]: "{}\n" }, hands("h")],
      ["m", parents, { l1: { "s.txt": "s\n", [M]: "{}\n" }, s: { [L]: list, [M]: "{}\n" }, h: { [L]: list, "s.txt": "s\n" } }[parents[0]]],
    ]);
    expect(check(r.d), [via(r, "h", M, M, "m")]);
  }
});

test("crucial: a listed name that holds a # keeps it when its suffix groups are dropped", () => {
  // X48 with X38: the cut ends at c#d.txt's own #, so only the form without the suffix groups names the file
  const forms = ["c#d.txt#L10", "c#d.txt#L1-L2", "c#d.txt:10:5", "c#d.txt:3-4"];
  const text = forms.map((f, i) => `- [ ] T${i + 1} [hands] tidy \`docs/y.md\` and \`${f}\`\n`).join("");
  const r = repo([
    ["old", [], { "c#d.txt": "c\n", "docs/y.md": "y\n" }],
    ["anchor", ["old"], { [L]: "c#d.txt\n" }],
    ["now", ["anchor"], { [T]: text }],
  ]);
  expect(check(r.d), forms.map((f, i) => at(i + 1, `[hands] names ${f}, which matches c#d.txt`)));
});

// X28 with X43: since blame follows no rename, the git mv of the X28 test is judged without X23's answers, so this test keeps
// the batch NUL-separated: a LF path split in two would shift X23's answers and make HEAD's old tasks file look created.
test("crucial: a LF in a new tasks path shifts no answer of X23's question, so an old tasks file is not created", () => {
  const lf = '"specs/A\\nb/tasks.md"';
  const r = repo([
    ["old", [], { [T]: "# Tasks\n- [ ] T1 old untagged `scripts/x.mjs`\n", "scripts/x.mjs": "x\n" }],
    ["anchor", ["old"], { [L]: "scripts/\n" }],
    ["c2", ["anchor"], { [lf]: "# Tasks\n- [ ] T1 [head] `scripts/x.mjs`\n" }],
  ]);
  assert.deepEqual(quotedByGit(r.d), [lf]);
  expect(check(r.d), [adds(r.id("c2"), lf)]);
});

// X51 (T007 review E1): the check judges commits, so a change not yet committed passes it. It warns of each change a commit of
// the working tree would make on a path that HEAD's list or X2 matches: a file new (staged or untracked), changed or deleted
// (staged or not), or with its mode changed where core.fileMode is on. The paths are read as bytes, as the gate reads them (R50
// of P001-A.GP); ignored files, unchanged files and paths no entry matches are not named, and a warning fails nothing.
const pending = (p, e) => `warning: ${p} is not committed and matches ${e}; it is judged once committed`;
test("crucial: a change not committed on a listed path is a warning, and fails nothing", () => {
  const r = repo([["base", [], { [L]: "scripts/\nCLAUDE.md\n", "scripts/a.mjs": "a\n", "scripts/b.mjs": "b\n", "scripts/c.sh": "c\n", "scripts/d.mjs": "d\n",
    "scripts/run.sh": { mode: "100755", text: "r\n" }, "scripts/l": { mode: "120000", text: "a.mjs" }, "scripts/sub": ["160000", "0123456789abcdef0123456789abcdef01234567"], "CLAUDE.md": "rules\n", "src/x.ts": "x\n", ".gitignore": "*.log\n" }]]), d = r.d;
  // The user's excludes file (R62 of P001-A.GP) hides scripts/scratch.tmp, as git would; every run reads this home's config.
  const home = tmp(), env = { HOME: home };
  writeFileSync(join(home, ".gitconfig"), `[core]\n\texcludesFile = ${join(home, "ignore")}\n`); writeFileSync(join(home, "ignore"), "*.tmp\n");
  let c = check(d, env);
  expect(c, []); assert.deepEqual(c.warnings, []);
  writeFileSync(join(d, "scripts", "a2.mjs"), "n\n"); git(d, ["add", "scripts/a2.mjs"]);
  writeFileSync(join(d, "scripts", "untracked.mjs"), "u\n");
  writeFileSync(join(d, "scripts", "x\ny.mjs"), "q\n");
  writeFileSync(join(d, "scripts", "\u00e9.mjs"), "e\n");
  writeFileSync(Buffer.concat([Buffer.from(`${join(d, "scripts")}/`), Buffer.from([0xff, 0x2e, 0x6d, 0x6a, 0x73])]), "latin\n");
  writeFileSync(join(d, "scripts", "a.mjs"), "a2\n");
  rmSync(join(d, "scripts", "b.mjs"));
  chmodSync(join(d, "scripts", "c.sh"), 0o755);
  git(d, ["rm", "-q", "scripts/d.mjs"]);
  writeFileSync(join(d, "CLAUDE.md"), "rules2\n"); git(d, ["add", "CLAUDE.md"]);
  writeFileSync(join(d, A), `${"0".repeat(40)}\n`); git(d, ["add", A]);
  writeFileSync(join(d, "scripts", "run.log"), "ignored\n");
  writeFileSync(join(d, "scripts", "scratch.tmp"), "ignored by the user's excludes file\n");
  writeFileSync(join(d, "src", "x.ts"), "x2\n");
  writeFileSync(join(d, "notes.md"), "untracked, no entry\n");
  c = check(d, env);
  expect(c, []);
  assert.match(c.out, /^crucial_ok true /);
  // X2's paths first, then staged ones, then the rest (v3 review V3E3), each group in path order.
  const all = [pending(A, A), pending("CLAUDE.md", "CLAUDE.md"), pending("scripts/a2.mjs", "scripts/"), pending("scripts/d.mjs", "scripts/"), pending("scripts/a.mjs", "scripts/"),
    pending("scripts/b.mjs", "scripts/"), pending("scripts/c.sh", "scripts/"), pending("scripts/untracked.mjs", "scripts/"),
    pending('"scripts/x\\ny.mjs"', "scripts/"), pending("scripts/\u00e9.mjs", "scripts/"), pending("scripts/\uFFFD.mjs", "scripts/")];
  assert.deepEqual(c.warnings, all);
  // Where core.fileMode is off, a mode git would not record is no change: a tracked file keeps its index mode (scripts/run.sh
  // stays 100755) and a link stays a link (scripts/l); the bytes still count.
  git(d, ["config", "core.fileMode", "false"]);
  assert.deepEqual(check(d, env).warnings, all.filter((w) => w !== pending("scripts/c.sh", "scripts/")));
  // Back at HEAD (the untracked files gone, the ignored ones kept), nothing is named.
  git(d, ["reset", "-q", "--hard"]); git(d, ["clean", "-qf", "--", "scripts", "notes.md"]);
  c = check(d, env);
  expect(c, []); assert.deepEqual(c.warnings, []);
});

// X51, after the T007 fix check and its third review: X51 asks git what a commit would take (git status, with the user's
// excludes file). A change only the index holds, a path taken out of the index with its file kept, a gitlink replaced by a
// staged file, a socket where a tracked file was, an untracked nested repository, a folder replaced by a link, a link replaced
// by a file under core.fileMode off, and an unmerged path are each a change; an assume-unchanged entry and a skip-worktree
// entry are not, as a commit does not take them.
test("crucial: X51 takes git's view of what a commit would record", () => {
  const r = repo([["base", [], { [L]: "scripts/\n", "scripts/a.mjs": "a\n", "scripts/b.mjs": "b\n", "scripts/c.mjs": "c\n", "scripts/m.sh": "m\n",
    "scripts/q.mjs": "q\n", "scripts/r.mjs": "r\n", "scripts/p/x.sh": "x\n", "scripts/l": { mode: "120000", text: "a.mjs" }, "scripts/sub": ["160000", "0123456789abcdef0123456789abcdef01234567"] }],
  ["theirs", ["base"], { "scripts/m.sh": "t\n" }], ["ours", ["base"], { "scripts/m.sh": { mode: "100755", text: "o\n" } }]], "ours", "base"), d = r.d;
  let c = check(d);
  expect(c, []); assert.deepEqual(c.warnings, []);
  // An unmerged path, even put back to ours, is a change until it is resolved.
  const merge = spawnSync("git", ["-c", "user.name=t", "-c", "user.email=t@x", "merge", "-q", r.id("theirs")], { cwd: d, env: ENV, encoding: "utf8" });
  assert.equal(merge.status, 1, merge.stderr);
  git(d, ["checkout", "--ours", "--", "scripts/m.sh"]);
  writeFileSync(join(d, "scripts", "a.mjs"), "a3\n");
  c = check(d);
  // Unmerged ranks with staged, so it comes before scripts/a.mjs, changed but not staged (narrow check N4).
  expect(c, []); assert.deepEqual(c.warnings, [pending("scripts/m.sh", "scripts/"), pending("scripts/a.mjs", "scripts/")]);
  writeFileSync(join(d, "scripts", "a.mjs"), "a\n");
  git(d, ["merge", "--abort"]);
  writeFileSync(join(d, "scripts", "a.mjs"), "a2\n"); git(d, ["add", "scripts/a.mjs"]); git(d, ["restore", "--source=HEAD", "--worktree", "scripts/a.mjs"]);
  git(d, ["rm", "-q", "--cached", "scripts/c.mjs"]);
  git(d, ["mv", "scripts/r.mjs", "scripts/r2.mjs"]);
  git(d, ["rm", "-q", "--cached", "scripts/sub"]); rmSync(join(d, "scripts", "sub"), { recursive: true, force: true }); writeFileSync(join(d, "scripts", "sub"), "s\n"); git(d, ["add", "scripts/sub"]);
  rmSync(join(d, "scripts", "b.mjs"));
  const sock = spawnSync("python3", ["-c", "import socket, sys; socket.socket(socket.AF_UNIX).bind(sys.argv[1])", join(d, "scripts", "b.mjs")], { encoding: "utf8" });
  assert.equal(sock.status, 0, sock.stderr);
  git(d, ["init", "-q", join(d, "scripts", "emb")]);
  mkdirSync(join(d, "lib")); renameSync(join(d, "scripts", "p"), join(d, "lib", "p")); symlinkSync(join("..", "lib", "p"), join(d, "scripts", "p"));
  git(d, ["update-index", "--assume-unchanged", "scripts/q.mjs"]); writeFileSync(join(d, "scripts", "q.mjs"), "q2\n");
  git(d, ["config", "core.fileMode", "false"]); rmSync(join(d, "scripts", "l")); writeFileSync(join(d, "scripts", "l"), "a.mjs");
  c = check(d);
  expect(c, []); assert.match(c.out, /^crucial_ok true /);
  assert.deepEqual(c.warnings, [pending("scripts/a.mjs", "scripts/"), pending("scripts/c.mjs", "scripts/"), pending("scripts/r.mjs", "scripts/"), pending("scripts/r2.mjs", "scripts/"),
    pending("scripts/sub", "scripts/"), pending("scripts/b.mjs", "scripts/"), pending("scripts/emb/", "scripts/"), pending("scripts/l", "scripts/"), pending("scripts/p", "scripts/"),
    pending("scripts/p/x.sh", "scripts/")]);
  // Back at HEAD, then a sparse checkout without plan/: the list and the anchor file are skip-worktree entries, not deleted.
  rmSync(join(d, "scripts", "b.mjs")); rmSync(join(d, "scripts", "p")); git(d, ["update-index", "--no-assume-unchanged", "scripts/q.mjs"]);
  git(d, ["config", "core.fileMode", "true"]); git(d, ["reset", "-q", "--hard"]); git(d, ["clean", "-qffd", "--", "scripts", "lib"]);
  assert.deepEqual(check(d).warnings, []);
  git(d, ["sparse-checkout", "set", "--no-cone", "/*", "!/plan/"]);
  assert.ok(!readdirSync(d).includes("plan"));
  c = check(d);
  expect(c, []); assert.deepEqual(c.warnings, []);
});

// X51 (third review TC1): at most 50 changes are named, then one line counts the rest; a git status that fails is one warning,
// never a crash. The check ends by setting its exit code, so every line it wrote reaches the reader, however many.
test("crucial: X51 names at most 50 changes and never throws, and every failure line reaches the reader", () => {
  const r = repo([["base", [], { [L]: "scripts/\nlib/*\n", "scripts/a.mjs": "a\n", "lib/x": "x\n", "scripts/sub": ["160000", "0123456789abcdef0123456789abcdef01234567"] }]]), d = r.d;
  mkdirSync(join(d, "scripts", "many"));
  const file = (i) => `scripts/many/f${String(i).padStart(2, "0")}.mjs`;
  for (let i = 0; i < 50; i++) writeFileSync(join(d, file(i)), `${i}\n`);
  let c = check(d);
  expect(c, []); assert.deepEqual(c.warnings, Array.from({ length: 50 }, (_, i) => pending(file(i), "scripts/")));
  for (let i = 50; i < 60; i++) writeFileSync(join(d, file(i)), `${i}\n`);
  c = check(d);
  expect(c, []);
  assert.deepEqual(c.warnings, [...Array.from({ length: 50 }, (_, i) => pending(`scripts/many/f${String(i).padStart(2, "0")}.mjs`, "scripts/")),
    "warning: 10 more changes not committed on listed paths are not named"]);
  // The anchor file staged among 60 untracked files: X2's path is named first, whatever the cap leaves out (V3E3).
  writeFileSync(join(d, A), `${"0".repeat(40)}\n`); git(d, ["add", A]);
  c = check(d);
  assert.deepEqual(c.warnings, [pending(A, A), ...Array.from({ length: 49 }, (_, i) => pending(file(i), "scripts/")), "warning: 11 more changes not committed on listed paths are not named"]);
  git(d, ["checkout", "HEAD", "--", A]);
  // A submodule folder whose .git names no repository makes git status fail: one warning, and the check still judges.
  rmSync(join(d, "scripts", "many"), { recursive: true });
  writeFileSync(join(d, "scripts", "sub", ".git"), "gitdir: /nonexistent/caf\u00e9\n");
  c = check(d);
  expect(c, []); assert.match(c.out, /^crucial_ok true /);
  assert.deepEqual(c.warnings, ["warning: git status failed (fatal: not a git repository: /nonexistent/caf\u00e9); changes not committed are not named"]);
  rmSync(join(d, "scripts", "sub", ".git"));
  // A user config git cannot read: the excludes file is not known, so X51 names nothing, in one warning (v3 review V3C1).
  // A change is pending, so a git status run after the failure would name it (narrow check N4); the warning names the
  // file that failed, the user's git config (N5).
  const home = tmp(); writeFileSync(join(home, ".gitconfig"), "[core\n"); writeFileSync(join(d, "scripts", "pend.mjs"), "p\n");
  c = check(d, { HOME: home });
  expect(c, []); assert.match(c.out, /^crucial_ok true /);
  assert.equal(c.warnings.length, 1); assert.match(c.warnings[0], /^warning: the user's git config could not be read \(git config failed: fatal: bad config line 1 in file .*\); changes not committed are not named$/);
  rmSync(join(d, "scripts", "pend.mjs"));
  // A path of 2,000 bytes, which only the index can hold, is named cut at 1,000 characters, so 50 lines stay small (V3C2).
  const blob = git(d, ["hash-object", "-w", "--stdin"], "x\n").trim(), long = `scripts/${"a".repeat(2000)}`;
  git(d, ["update-index", "--add", "--index-info"], `100644 ${blob}\t${long}\n`);
  assert.deepEqual(check(d).warnings, [pending(`scripts/${"a".repeat(992)}... (cut, 2008 characters)`, "scripts/")]);
  git(d, ["rm", "-q", "--cached", "--", long]);
  // One character over is cut too, and a name with control bytes is cut after it is quoted, as it is printed (narrow check N1).
  const over = `scripts/${"a".repeat(993)}`;
  git(d, ["update-index", "--add", "--index-info"], `100644 ${blob}\t${over}\n`);
  assert.deepEqual(check(d).warnings, [pending(`scripts/${"a".repeat(992)}... (cut, 1001 characters)`, "scripts/")]);
  git(d, ["rm", "-q", "--cached", "--", over]);
  const ctl = `scripts/${"\x01".repeat(600)}`, q = `"scripts/${"\\001".repeat(600)}"`;
  git(d, ["update-index", "--add", "--index-info"], `100644 ${blob}\t${ctl}\n`);
  assert.deepEqual(check(d).warnings, [pending(`${q.slice(0, 1000)}... (cut, 2410 characters)`, "scripts/")]);
  git(d, ["rm", "-q", "--cached", "--", ctl]);
  // An untracked nested repository under a * entry: git names its folder with a final /, matched without it.
  git(d, ["init", "-q", join(d, "lib", "emb")]);
  assert.deepEqual(check(d).warnings, [pending("lib/emb/", "lib/*")]);
  rmSync(join(d, "lib", "emb"), { recursive: true });
  // 3,000 untagged task lines written since the anchor: 3,000 failure lines, all of them read (about 150 KB).
  commit(d, { "specs/PX/tasks.md": Array.from({ length: 3000 }, (_, i) => `- [ ] T${i} Write it\n`).join("") });
  c = check(d);
  assert.equal(c.status, 1); assert.equal(c.failures.length, 3000); assert.match(c.out, /^crucial_ok false /);
});

// X51, after the narrow check of the v3 fixes (N3, N4): an X2 path comes first even where HEAD's list names it too (the real
// list names both), and inside each group a staged or unmerged path comes before the others. X2 ignores letter case, so 50
// untracked case variants of the anchor file still leave a staged anchor file named first.
test("crucial: X51 puts X2's paths first however the list names them, and staged ones first in each group", () => {
  const r = repo([["base", [], { [L]: "plan/\nscripts/\n", "plan/x.md": "x\n", "scripts/a.mjs": "a\n" }]]), d = r.d;
  let c = check(d);
  expect(c, []); assert.deepEqual(c.warnings, []);
  writeFileSync(join(d, "plan", "a.md"), "n\n"); git(d, ["add", "plan/a.md"]);
  writeFileSync(join(d, A), `${"0".repeat(40)}\n`);
  c = check(d);
  expect(c, []); assert.deepEqual(c.warnings, [pending(A, "plan/"), pending("plan/a.md", "plan/")]);
  git(d, ["add", A]);
  const name = "crucial-anchor.txt", letters = [...name].map((ch, i) => (/[a-z]/.test(ch) ? i : -1)).filter((i) => i >= 0);
  const variant = (m) => `plan/${[...name].map((ch, i) => (letters.some((at, b) => at === i && m & (1 << b)) ? ch.toUpperCase() : ch)).join("")}`;
  const variants = Array.from({ length: 50 }, (_, i) => variant(i + 1));
  for (const v of variants) writeFileSync(join(d, v), "v\n");
  c = check(d);
  expect(c, []);
  assert.deepEqual(c.warnings, [pending(A, "plan/"), ...[...variants].sort().slice(0, 49).map((v) => pending(v, "plan/")),
    "warning: 2 more changes not committed on listed paths are not named"]);
});

// The check ends by setting its exit code, never by process.exit, so a reader that waits before it reads, and lets the pipe fill,
// still gets every line (the concurrent read above cannot tell the two apart: defect x51-exit-forced survived it).
test("crucial: every line reaches a reader that waits before it reads", () => {
  const d = repo([["base", [], { [L]: "scripts/\n", "scripts/a.mjs": "a\n" }]]).d;
  commit(d, { "specs/PX/tasks.md": Array.from({ length: 3000 }, (_, i) => `- [ ] T${i} Write it\n`).join("") });
  const r = spawnSync("bash", ["-c", '"$0" "$1" check 2>&1 >/dev/null | { sleep 3; wc -l; }', process.execPath, SCRIPT], { cwd: d, encoding: "utf8" });
  assert.equal(r.stdout.trim(), "3000");
});
