// R11-R15 (P001-A.GP-tools): scripts/summaries.mjs writes the map, the decisions index and the preview, and checks cards.
import { after, afterEach, test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, readdirSync, rmSync, existsSync, copyFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { pathToFileURL } from "node:url";

const SUM = resolve("scripts/summaries.mjs");
// R46 (K8): every fixture of this file lies under one prefix of its own, with the pid, so no other run shares it; each is
// removed after its test, failed or not, and the last hook checks that none is left.
const PREFIX = `gp-sum-${process.pid}-`, made = [];
const tmp = () => { const d = mkdtempSync(join(tmpdir(), PREFIX)); made.push(d); return d; };
afterEach(() => { for (const d of made.splice(0)) rmSync(d, { recursive: true, force: true, maxRetries: 3 }); });
after(() => assert.deepEqual(readdirSync(tmpdir()).filter((n) => n.startsWith(PREFIX)), [], "the tool tests leave no temp folder"));
const ROADMAP = "memory/product/TRIBE-BUILD-GUIDE/ROADMAP-100.md";
const built = () => assert.ok(existsSync(SUM), "scripts/summaries.mjs does not exist yet");
const run = (dir, ...args) => { built(); return spawnSync("node", [SUM, ...args], { cwd: dir, encoding: "utf8" }); };
const put = (dir, path, text) => { mkdirSync(dirname(join(dir, path)), { recursive: true }); writeFileSync(join(dir, path), text); };
const git = (dir, date, ...args) => spawnSync("git", args, { cwd: dir, encoding: "utf8", env: { ...process.env, GIT_AUTHOR_DATE: date, GIT_COMMITTER_DATE: date } });
function commit(dir, date, msg = "c") { git(dir, date, "add", "-A"); const r = git(dir, date, "commit", "-q", "-m", msg); assert.equal(r.status, 0, r.stderr); }
function repo() {
  const dir = tmp();
  for (const a of [["init", "-q"], ["config", "user.name", "t"], ["config", "user.email", "t@example.invalid"]]) git(dir, "2026-01-01T00:00:00Z", ...a);
  return dir;
}

const ROAD = [
  "# Roadmap", "", "| phase | wave | kind | what | pockets |", "|---|---|---|---|---|",
  "| [P001](phases/P001.md) | W0 Foundation | foundation | Preview proof | 26 |",
  "| [P006](phases/P006.md) | W0 Foundation | foundation | Android app shell | 52 |",
  "| [P007](phases/P007.md) | W1 Accounts | feature | A02 Sign-up | 26 |",
  "| [P010](phases/P010.md) | W1 Accounts | feature | A04 Profile + A06 Public profile | 52 |",
  "| [P019](phases/P019.md) | W1 Accounts | gate | Wave 1 gate | 26 |",
  "| [P100](phases/P100.md) | Launch | launch | Launch readiness | 26 |", "",
].join("\n");
const CRUCIAL = "unit,wave,crucial,reason\nP001,W0,no,\nP006-1,W0,no,\nP006-2,W0,no,\nA02,W1,yes,\"sign-in, and recovery\"\nA04,W1,no,\nA06,W1,yes,x\n";
const PROGRESS = [
  "id,phase,title,status,commit,evidence",
  "P001-A.A,P001-A,Read it,done,,", "P001-A.B,P001-A,\"Map, then measure\",todo,,",
  "P006-A.1A,P006-A,One,done,,", "P006-A.2A,P006-A,Two,todo,,", "P006-B.1,P006-B,Close,done,,",
  "P007-A.A,P007-A,\"Sign up,\nthen in\",done,,", "P007-A.B,P007-A,Next,blocked,,", "P007-B.1,P007-B,Close,done,,",
  "P010-A.1A,P010-A,Profile,done,,", "P010-A.2A,P010-A,Public,todo,,", "P010-B.1,P010-B,Close,done,,", "P100-A.A,P100-A,Ready,doing,,", "",
].join("\n");

function mapRepo() {
  const d = repo();
  put(d, ROADMAP, ROAD); put(d, "plan/crucial-units.csv", CRUCIAL); put(d, "plan/progress.csv", PROGRESS);
  put(d, "specs/P007-A02/CARD.md", "card\n"); put(d, "specs/P019/CARD.md", "card\n");
  return d;
}
const rows = (text) => text.trim().split("\n").slice(2).map((l) => l.split("|").slice(1, -1).map((c) => c.trim()));

test("summaries: map has one line per unit", () => {
  const d = mapRepo();
  const r = run(d, "map");
  assert.equal(r.status, 0, r.stderr);
  const text = readFileSync(join(d, "plan/MAP.md"), "utf8");
  assert.equal(text.split("\n")[0], "| unit | wave | crucial | status | card |");
  assert.deepEqual(rows(text).map((c) => c.slice(0, 3).join(" ")), [
    "P001 W0 no", "P006-1 W0 no", "P006-2 W0 no", "A02 W1 yes", "A04 W1 no", "A06 W1 yes", "P019 W1 gate", "P100 Launch launch",
  ]);
  assert.equal(rows(text).find((c) => c[0] === "A02")[4], "specs/P007-A02/CARD.md");
  assert.equal(rows(text).find((c) => c[0] === "P019")[4], "specs/P019/CARD.md");
  assert.equal(rows(text).find((c) => c[0] === "A04")[4], "-");
  // the real roadmap and CSVs (copied, so the repository is not touched): 128 lines
  const real = repo();
  for (const f of [ROADMAP, "plan/crucial-units.csv", "plan/progress.csv"]) { mkdirSync(dirname(join(real, f)), { recursive: true }); copyFileSync(f, join(real, f)); }
  assert.equal(run(real, "map").status, 0);
  const big = readFileSync(join(real, "plan/MAP.md"), "utf8");
  assert.equal(big.split("\n")[0], "| unit | wave | crucial | status | card |");
  assert.equal(rows(big).length, 128);
  assert.deepEqual(rows(big).slice(0, 8).map((c) => c[0]), ["P001", "P002", "P003", "P004", "P005", "P006-1", "P006-2", "A02"]);
  assert.equal(rows(big).at(-1)[0], "P100");
  // wrong usage exits 2 and writes nothing
  assert.equal(run(d, "nope").status, 2); assert.equal(run(d).status, 2); assert.equal(run(d, "map", "extra").status, 2);
});

test("summaries: map rolls up pocket status", () => {
  const d = mapRepo();
  assert.equal(run(d, "map").status, 0);
  const st = Object.fromEntries(rows(readFileSync(join(d, "plan/MAP.md"), "utf8")).map((c) => [c[0], c[3]]));
  assert.equal(st.P001, "doing");    // one done, one todo
  assert.equal(st["P006-1"], "done"); // its own pocket and the B pocket are done
  assert.equal(st["P006-2"], "doing"); // B pocket done, own pocket todo
  assert.equal(st.A02, "blocked");   // one pocket blocked wins over done
  assert.equal(st.A04, "done"); assert.equal(st.A06, "doing");
  assert.equal(st.P019, "todo"); // no pockets
  assert.equal(st.P100, "doing"); // its only pocket is doing
});

test("summaries: index has one line per decision", () => {
  const d = repo();
  const long = "x".repeat(200);
  put(d, "plan/02-decision-register.md", [
    "# Register", "", "## D-001 · First thing", "- **Status:** open", "- **Choice:** (b), do it.", "",
    "## D-002 · Second thing", "- **Choice:** " + long, "", "## D-003 · No choice yet", "text", "",
  ].join("\n"));
  const r = run(d, "index");
  assert.equal(r.status, 0, r.stderr);
  const lines = readFileSync(join(d, "plan/decisions-index.md"), "utf8").trim().split("\n").filter((l) => l.startsWith("- D-"));
  assert.equal(lines.length, 3);
  assert.equal(lines[0], "- D-001 · First thing · (b), do it.");
  assert.equal(lines[1], `- D-002 · Second thing · ${"x".repeat(120)}`);
  assert.equal(lines[2], "- D-003 · No choice yet · (no choice line)"); // R29
  assert.equal(run(d, "index", "x").status, 2);
});

test("summaries: check names each false item", () => {
  const d = repo();
  put(d, "plan/02-decision-register.md", "## D-001 · One\n- **Choice:** (a)\n");
  put(d, "plan/conflicts.md", "C-001 is here\n");
  put(d, "a.json", "{}\n"); put(d, "scripts/a.mjs", "x\n"); put(d, "scripts/test/a.test.mjs", 'test("real name", () => {});\n');
  const body = (extra) => ["# Card", "`scripts/a.mjs:3-4` and `a.json` and `a b/c` and `https://x/y`", 'Tests: "real name"', "D-001 C-001", ...extra, ""].join("\n");
  put(d, "specs/ok/CARD.md", body([]));
  assert.equal(run(d, "check").status, 0);
  assert.equal(run(d, "check", "specs/ok/CARD.md").status, 0);
  put(d, "specs/bad/CARD.md", body(["`src/gone.js` `docs/gone.md:7` `b.json`", 'Test: "no such test" "real name"', "D-999 and C-777"]));
  const r = run(d, "check");
  assert.equal(r.status, 1);
  const out = r.stdout + r.stderr;
  for (const item of ["src/gone.js", "docs/gone.md", "no such test", "D-999", "C-777", "b.json"]) assert.match(out, new RegExp(item.replace(".", "\\.")));
  assert.doesNotMatch(out, /scripts\/a\.mjs|real name|D-001|C-001|a b|https|a\.json/);
  assert.equal(run(d, "check", "specs/ok/CARD.md").status, 0); // named card only
  // length: 31 lines fails a card, 30 passes; 61 fails a brief, 60 passes
  const n = (k) => Array.from({ length: k }, (_, i) => `l${i}`).join("\n") + "\n";
  for (const [file, ok, over] of [["CARD.md", 30, 31], ["brief.md", 60, 61]]) {
    put(d, "specs/bad/CARD.md", "x\n"); put(d, "specs/bad/brief.md", "x\n");
    put(d, `specs/bad/${file}`, n(ok)); assert.equal(run(d, "check").status, 0, `${file} at ${ok}`);
    put(d, `specs/bad/${file}`, n(over)); const o = run(d, "check"); assert.equal(o.status, 1, `${file} at ${over}`);
    assert.match(o.stdout + o.stderr, new RegExp(file));
  }
  assert.equal(run(d, "check", "specs/missing/CARD.md").status, 1); // an unreadable card is a false item
});

test("summaries: a card older than its code is stale", () => {
  const d = repo();
  put(d, "scripts/a.mjs", "1\n"); put(d, "scripts/b.mjs", "1\n");
  commit(d, "2026-03-01T10:00:00Z");
  put(d, "specs/p/CARD.md", "# Card\n`scripts/a.mjs` `scripts/b.mjs`\n");
  commit(d, "2026-03-02T10:00:00Z");
  const fresh = run(d, "stale");
  assert.equal(fresh.status, 0, fresh.stdout + fresh.stderr);
  put(d, "scripts/b.mjs", "2\n");
  commit(d, "2026-03-03T10:00:00Z");
  const r = run(d, "stale");
  assert.equal(r.status, 1);
  assert.match(r.stdout + r.stderr, /specs\/p\/CARD\.md/); assert.match(r.stdout + r.stderr, /scripts\/b\.mjs/);
  assert.doesNotMatch(r.stdout + r.stderr, /scripts\/a\.mjs/);
  put(d, "specs/p/CARD.md", "# Card\n`scripts/a.mjs` `scripts/b.mjs` again\n");
  commit(d, "2026-03-04T10:00:00Z");
  assert.equal(run(d, "stale").status, 0);
  assert.equal(run(d, "stale", "x").status, 2);
});

test("summaries: preview lists the newest screens", () => {
  const empty = repo();
  put(empty, "README.md", "x\n"); commit(empty, "2026-01-02T00:00:00Z");
  assert.equal(run(empty, "preview").status, 0);
  const none = readFileSync(join(empty, "PREVIEW.md"), "utf8");
  assert.equal((none.match(/none yet/g) ?? []).length, 2);
  const d = repo();
  for (let i = 1; i <= 14; i++) {
    const n = String(i).padStart(2, "0");
    put(d, `previews/P0${n}-A.C/shot${n}.png`, `img${n}`);
    commit(d, `2026-02-${n}T10:00:00Z`);
  }
  put(d, "previews/notes.txt", "not an image"); commit(d, "2026-02-20T10:00:00Z");
  put(d, "previews/builds.csv", "date,phase,path_or_link\n2026-02-05,P005,old.apk\n2026-02-09,P009,\"https://example.invalid/b,9 \"\"q\"\"\"\n2026-02-07,P007,mid.apk\n");
  commit(d, "2026-02-21T10:00:00Z");
  assert.equal(run(d, "preview").status, 0);
  const text = readFileSync(join(d, "PREVIEW.md"), "utf8");
  const shots = text.split("\n").filter((l) => /^- previews\//.test(l));
  assert.equal(shots.length, 12);
  assert.equal(shots[0], "- previews/P014-A.C/shot14.png (pocket P014-A.C, 2026-02-14)");
  assert.match(shots[11], /shot03\.png/);
  assert.doesNotMatch(text, /shot01|shot02|notes\.txt/);
  assert.match(text, /^2026-02-09 · P009 · https:\/\/example\.invalid\/b,9 "q"$/m); assert.doesNotMatch(text, /old\.apk|mid\.apk/);
  assert.doesNotMatch(text, /none yet/);
  assert.equal(run(d, "preview", "x").status, 2);
});

test("summaries: map gives P006's units their own cards", () => {
  const d = mapRepo();
  put(d, "specs/P006-1/CARD.md", "card\n"); put(d, "specs/P006-2/CARD.md", "card\n");
  assert.equal(run(d, "map").status, 0);
  const r = rows(readFileSync(join(d, "plan/MAP.md"), "utf8"));
  assert.equal(r.find((c) => c[0] === "P006-1")[4], "specs/P006-1/CARD.md");
  assert.equal(r.find((c) => c[0] === "P006-2")[4], "specs/P006-2/CARD.md");
});

function oneCard(lines, register = "## D-001 · One\n- **Choice:** (a)\n") {
  const d = repo();
  put(d, "plan/02-decision-register.md", register); put(d, "specs/c/CARD.md", ["# Card", ...lines, ""].join("\n"));
  const r = run(d, "check", "specs/c/CARD.md");
  return { status: r.status, out: r.stdout + r.stderr };
}

test("summaries: check skips a glob in backticks", () => {
  assert.equal(oneCard(["`src/*.js` and `docs/**`"]).status, 0);
  assert.equal(oneCard(["`src/gone.js`"]).status, 1);
});

test("summaries: check reads an extension of one to five letters", () => {
  assert.equal(oneCard(["`x.abcdef`"]).status, 0); // six letters: not a path
  const one = oneCard(["`z.c`"]); assert.equal(one.status, 1); assert.match(one.out, /z\.c/);
  const five = oneCard(["`y.abcde`"]); assert.equal(five.status, 1); assert.match(five.out, /y\.abcde/);
});

test("summaries: check reads a Tests line", () => {
  const r = oneCard(['Tests: "no such plural test"']);
  assert.equal(r.status, 1); assert.match(r.out, /no such plural test/);
});

test("summaries: check matches a decision id as a whole word", () => {
  const r = oneCard(["D-001"], "## D-0011 · Other\n- **Choice:** (a)\n");
  assert.equal(r.status, 1); assert.match(r.out, /unknown D-001/);
});

test("summaries: a card committed with its file is not stale", () => {
  const d = repo();
  put(d, "scripts/a.mjs", "1\n"); put(d, "specs/p/CARD.md", "# Card\n`scripts/a.mjs`\n");
  commit(d, "2026-03-01T10:00:00Z");
  const r = run(d, "stale");
  assert.equal(r.status, 0, r.stdout + r.stderr);
});

// Fixes after the review of 10 Dec, slice O2 (R27 to R31), and the tests that kill the defects the reviewers planted (P2-5, P2-6).
test("summaries: a code fence does not hide a false path", () => {
  const r = oneCard(["```sh", "node `inside/fence.mjs` D-999", 'Test: "fenced test"', "```", "an odd ` backtick", "`src/gone.js` and `docs/gone.md`",
    "~~~", "`tilde/fence.js`", "~~~", "D-998", "````", "```", "`inside/four.js`", "````", "```", "~~~", "`inside/after-tilde.js`", "```"]);
  assert.equal(r.status, 1);
  assert.match(r.out, /^specs\/c\/CARD\.md: path does not exist: src\/gone\.js$/m);
  assert.match(r.out, /^specs\/c\/CARD\.md: path does not exist: docs\/gone\.md$/m);
  assert.match(r.out, /^specs\/c\/CARD\.md: unknown D-998$/m);
  assert.doesNotMatch(r.out, /inside|D-999|fenced test|tilde/); // a fence closes only with its own kind, at least as long
  // an unclosed fence runs to the end of the card
  assert.equal(oneCard(["```", "`src/gone.js`"]).status, 0);
  // stale does not read a fence either
  const d = repo();
  put(d, "scripts/a.mjs", "1\n"); put(d, "scripts/b.mjs", "1\n"); put(d, "specs/p/CARD.md", "# Card\n```\n`scripts/a.mjs`\n```\n`scripts/b.mjs`\n");
  commit(d, "2026-03-01T10:00:00Z");
  put(d, "scripts/a.mjs", "2\n"); commit(d, "2026-03-02T10:00:00Z");
  assert.equal(run(d, "stale").status, 0);
  put(d, "scripts/b.mjs", "2\n"); commit(d, "2026-03-03T10:00:00Z");
  assert.equal(run(d, "stale").status, 1);
});

test("summaries: check works from a subfolder", () => {
  const d = repo();
  put(d, "plan/02-decision-register.md", "## D-001 · One\n- **Choice:** (a)\n");
  put(d, "a.json", "{}\n"); put(d, "scripts/a.mjs", "x\n"); put(d, "scripts/test/a.test.mjs", 'test("real name", () => {});\n');
  put(d, "specs/c/CARD.md", '# Card\n`scripts/a.mjs` `a.json`\nTest: "real name"\nD-001\n');
  const sub = join(d, "scripts", "test");
  const ok = run(sub, "check");
  assert.equal(ok.status, 0, ok.stderr);
  assert.equal(run(sub, "check", "specs/c/CARD.md").status, 0); // a named card is a path from the root too
  put(d, "specs/c/CARD.md", "# Card\n`scripts/gone.mjs`\n");
  const bad = run(sub, "check");
  assert.equal(bad.status, 1);
  assert.equal(bad.stderr, "specs/c/CARD.md: path does not exist: scripts/gone.mjs\n");
});

test("summaries: a four-digit decision id is checked", () => {
  const r = oneCard(["D-1234 and C-12345"]);
  assert.equal(r.status, 1);
  assert.match(r.out, /unknown D-1234$/m); assert.match(r.out, /unknown C-12345$/m);
  assert.equal(oneCard(["D-1234"], "## D-1234 · Four digits\n- **Choice:** (a)\n").status, 0);
  assert.equal(oneCard(["D-12"], "## D-001 · One\n").status, 0); // two digits: not an id
});

test("summaries: a code commit in the same second is stale", () => {
  const d = repo(), T = "2026-03-01T10:00:00Z";
  put(d, "scripts/a.mjs", "1\n"); put(d, "specs/p/CARD.md", "# Card\n`scripts/a.mjs`\n");
  commit(d, T);
  assert.equal(run(d, "stale").status, 0);
  put(d, "scripts/a.mjs", "2\n"); commit(d, T);
  const r = run(d, "stale");
  assert.equal(r.status, 1);
  assert.equal(r.stderr, "specs/p/CARD.md: older than scripts/a.mjs\n");
});

test("summaries: a merged older branch is stale", () => {
  const d = repo();
  put(d, "scripts/a.mjs", "1\n"); commit(d, "2026-03-01T10:00:00Z");
  git(d, "2026-03-01T10:00:00Z", "branch", "side");
  put(d, "specs/p/CARD.md", "# Card\n`scripts/a.mjs`\n"); commit(d, "2026-03-03T10:00:00Z");
  assert.equal(git(d, "2026-03-03T10:00:00Z", "checkout", "-q", "side").status, 0);
  put(d, "scripts/a.mjs", "2\n"); commit(d, "2026-03-02T10:00:00Z"); // older than the card, but not in its history
  assert.equal(git(d, "2026-03-03T10:00:00Z", "checkout", "-q", "-").status, 0);
  const m = git(d, "2026-03-04T10:00:00Z", "merge", "-q", "--no-ff", "-m", "merge", "side");
  assert.equal(m.status, 0, m.stderr);
  const r = run(d, "stale");
  assert.equal(r.status, 1);
  assert.match(r.stderr, /^specs\/p\/CARD\.md: older than scripts\/a\.mjs$/m);
});

test("summaries: a choice in sub-bullets is indexed", () => {
  const d = repo();
  put(d, "plan/02-decision-register.md", [
    "# Register", "",
    "## D-005 · Empty", "- **Choice:**", "- **Reason:** none given", "  - a reason's sub-bullet", "",
    "## D-001 · Sub-bullets", "- **Status:** decided", "- **Choice:**", "  -   ", "", "  - Take   the\tfirst  one.", "    - a deeper one", "  - Not this one.", "- **Reason:** r", "",
    "## D-002 · No choice line", "- **Status:** open", "",
    "## D-003 · Spaced", "- **Choice:**   (a)   spaced   out  ", "",
    "## D-004 · Long", "- **Choice:**", "  1. a  " + "z".repeat(130), "",
    "## D-006 · Cut at a space", "- **Choice:** " + "y".repeat(119) + " yy", "",
  ].join("\n"));
  assert.equal(run(d, "index").status, 0);
  const lines = readFileSync(join(d, "plan/decisions-index.md"), "utf8").split("\n").filter((l) => l.startsWith("- D-"));
  assert.deepEqual(lines, [
    "- D-005 · Empty · (empty choice)",
    "- D-001 · Sub-bullets · Take the first one.",
    "- D-002 · No choice line · (no choice line)", // the next decision's choice is not this one's
    "- D-003 · Spaced · (a) spaced out",
    `- D-004 · Long · a ${"z".repeat(118)}`, // collapsed, then cut at 120
    `- D-006 · Cut at a space · ${"y".repeat(119)}`, // a space left at the cut goes
  ]);
});

test("summaries: preview lists only committed screens, any name", () => {
  const d = repo();
  put(d, "previews/P001-A.C/écran 1.png", "a"); commit(d, "2026-02-01T10:00:00Z");
  put(d, "previews/top.png", "b"); commit(d, "2026-02-02T10:00:00Z");
  put(d, "previews/P004-A.C/gone.png", "e"); commit(d, "2026-02-03T10:00:00Z");
  assert.equal(git(d, "2026-02-04T10:00:00Z", "rm", "-q", "previews/P004-A.C/gone.png").status, 0); commit(d, "2026-02-04T10:00:00Z");
  put(d, "previews/P002-A.C/staged.png", "c"); git(d, "2026-02-05T10:00:00Z", "add", "-A"); // staged, never committed
  put(d, "previews/P003-A.C/untracked.png", "d");
  const r = run(d, "preview");
  assert.equal(r.status, 0, r.stderr);
  assert.equal(r.stdout, "PREVIEW.md: 2 screens\n");
  assert.deepEqual(readFileSync(join(d, "PREVIEW.md"), "utf8").split("\n").filter((l) => l.startsWith("- ")), [
    "- previews/top.png (pocket -, 2026-02-02)", "- previews/P001-A.C/écran 1.png (pocket P001-A.C, 2026-02-01)"]);
});

test("summaries: an unknown command exits 2", () => {
  const d = mapRepo();
  for (const cmd of ["toString", "constructor", "hasOwnProperty", "__proto__", "valueOf", "nope"]) {
    const r = run(d, cmd);
    assert.equal(r.status, 2, cmd); assert.match(r.stderr, /^usage: /, cmd);
  }
  assert.ok(!existsSync(join(d, "plan/MAP.md")));
});

test("summaries: check reads test names from every test folder", () => {
  const d = repo();
  put(d, "plan/02-decision-register.md", "## D-001 · One\n");
  const held = { "scripts/test/a.test.mjs": "in scripts/test", "tests/b.test.ts": "in tests", "apps/api/c.test.ts": "in apps",
    "packages/p/d.test.ts": "in packages", "mobile/src/e.test.tsx": "in mobile", "tests/py/test_api.py": "in a test_ file" };
  const not = { "packages/p/node_modules/x/f.test.js": "in node_modules", "docs/g.test.md": "outside the folders", "tests/helper.js": "not a test file",
    "apps/node_modules/h.test.js": "in a top node_modules" };
  for (const [p, name] of Object.entries({ ...held, ...not })) put(d, p, `test("${name}")\n`);
  put(d, "specs/c/CARD.md", ["# Card", ...[...Object.values(held), ...Object.values(not)].map((n) => `Test: "${n}"`), ""].join("\n"));
  const r = run(d, "check");
  assert.equal(r.status, 1);
  assert.deepEqual(r.stderr.trim().split("\n"), Object.values(not).map((n) => `specs/c/CARD.md: no test named "${n}"`));
});

// Fixes after the fix-diff review of 10 Dec, round 2 (R37): fences as CommonMark has them, and the killing tests of ON4.
test("summaries: only a CommonMark fence opens or closes a code block", () => {
  // ON1: backticks after an opener's three make it no fence; text after a closer's makes it no closer. Four spaces in is no
  // fence, three is; a tilde fence's info may hold backticks; a closer may end in spaces.
  const r = oneCard(["```make test``` runs", "`src/one.js`", "```", "`inside/a.js`", "``` not a closer", "`inside/b.js`", "```   ", "`src/two.js`",
    "    ```", "`src/three.js`", "   ~~~ info with `backticks`", "`inside/c.js`", "   ~~~", "`src/four.js`", "```", "    ```", "`inside/d.js`", "```", "`src/five.js`"]);
  assert.equal(r.status, 1);
  assert.deepEqual(r.out.trim().split("\n"), ["one", "two", "three", "four", "five"].map((n) => `specs/c/CARD.md: path does not exist: src/${n}.js`));
  // R2t (K16): an opener's line, info string and all, is inside the block.
  for (const opener of ["~~~ `inside/e.js`", "```sh D-999"]) assert.equal(oneCard([opener, "x", opener.slice(0, 3)]).status, 0, opener);
});

test("summaries: a file changed only by a merge commit is stale", () => {
  // ON4 P4: no commit since the card's touches scripts/a.mjs but the merge commit itself, which changes it while merging.
  const d = repo(), T = "2026-03-02T10:00:00Z";
  put(d, "scripts/a.mjs", "1\n"); put(d, "specs/p/CARD.md", "# Card\n`scripts/a.mjs`\n"); commit(d, "2026-03-01T10:00:00Z");
  assert.equal(git(d, T, "branch", "side").status, 0);
  put(d, "main.txt", "main\n"); commit(d, T);
  assert.equal(git(d, T, "checkout", "-q", "side").status, 0);
  put(d, "side.txt", "side\n"); commit(d, T);
  assert.equal(git(d, T, "checkout", "-q", "-").status, 0);
  assert.equal(git(d, T, "merge", "-q", "--no-ff", "--no-commit", "side").status, 0);
  put(d, "scripts/a.mjs", "2\n"); commit(d, T, "merge");
  assert.equal(git(d, T, "rev-list", "--count", "--no-merges", "HEAD~1..HEAD", "--", "scripts/a.mjs").stdout.trim(), "0");
  const r = run(d, "stale");
  assert.equal(r.status, 1);
  assert.equal(r.stderr, "specs/p/CARD.md: older than scripts/a.mjs\n");
});

// Fixes after the Rule 70 review of round 2 (R44).
test("summaries: a CRLF card's fence closes", () => {
  // R2c K3: a card saved with CRLF line ends. Its closing fence ended in \r, so it never closed, and the false path, test name
  // and decision after it were hidden; the Tests line's name was not read either.
  const d = repo();
  put(d, "plan/02-decision-register.md", "## D-001 · One\n- **Choice:** (a)\n");
  put(d, "specs/c/CARD.md", ["# Card", "```sh", "`inside/fence.js` D-998", "```", "`src/gone.js` D-999", 'Test: "a test nobody wrote"', ""].join("\r\n"));
  const r = run(d, "check", "specs/c/CARD.md");
  assert.equal(r.status, 1);
  assert.deepEqual(r.stderr.trim().split("\n"), ["specs/c/CARD.md: path does not exist: src/gone.js", 'specs/c/CARD.md: no test named "a test nobody wrote"', "specs/c/CARD.md: unknown D-999"]);
});

// Fixes after the fix check of round 3 (R53).
test("summaries: a replace ref or a graft does not hide a stale card", () => {
  // R3 L1: HEAD with no parent seems to add every file, the card too, so the card's last commit looked newer than its file:
  // `git replace --graft HEAD` and a line in .git/info/grafts each made a stale card fresh.
  const d = repo(), T = "2026-03-03T10:00:00Z", want = [1, "specs/p/CARD.md: older than scripts/a.mjs\n"];
  put(d, "scripts/a.mjs", "1\n"); put(d, "specs/p/CARD.md", "# Card\n`scripts/a.mjs`\n"); commit(d, "2026-03-01T10:00:00Z");
  put(d, "scripts/a.mjs", "2\n"); commit(d, "2026-03-02T10:00:00Z");
  const stale = () => { const r = run(d, "stale"); return [r.status, r.stderr]; };
  assert.deepEqual(stale(), want);
  const head = git(d, T, "rev-parse", "HEAD").stdout.trim();
  assert.equal(git(d, T, "replace", "--graft", head).status, 0);
  assert.deepEqual(stale(), want, "git replace --graft");
  assert.equal(git(d, T, "replace", "-d", head).status, 0); writeFileSync(join(d, ".git", "info", "grafts"), `${head}\n`);
  assert.deepEqual(stale(), want, ".git/info/grafts");
});

// Fixes after the fix check of round 4 (R59, R65).
test("summaries: log settings and a failing git do not hide a stale card", () => {
  // R4 M1 (R59): with log.showSignature set, git log printed "No signature" before the card's commit, so stale read no commit
  // and passed a stale card. R65 (M7): i18n.logOutputEncoding made log print UTF-16. The preview's dates must not move either.
  const d = repo(), T = "2026-03-09T10:00:00Z";
  put(d, "scripts/a.mjs", "1\n"); put(d, "specs/p/CARD.md", "# Card\n`scripts/a.mjs`\n"); put(d, "previews/s/a.png", "1"); commit(d, "2026-03-01T10:00:00Z");
  put(d, "scripts/a.mjs", "2\n"); commit(d, "2026-03-02T10:00:00Z");
  const look = (dir) => { const r = run(dir, "stale"), p = run(dir, "preview"); return [r.status, r.stderr, p.status, readFileSync(join(dir, "PREVIEW.md"), "utf8")]; };
  const want = look(d);
  assert.deepEqual(want.slice(0, 3), [1, "specs/p/CARD.md: older than scripts/a.mjs\n", 0]); assert.match(want[3], /^- previews\/s\/a\.png \(pocket s, 2026-03-01\)$/m);
  for (const [k, v] of [["log.showSignature", "true"], ["i18n.logOutputEncoding", "UTF-16"]]) {
    git(d, T, "config", k, v); assert.deepEqual(look(d), want, k); git(d, T, "config", "--unset", k);
  }
  // R65: log.follow. The card and a screen were changed alike on a side branch (5 Mar) and on the main line (3 Mar), after
  // scripts/b.mjs (2 Mar); then the side branch was merged. The card's last commit is the main line's, so the card is not stale,
  // and the screen's day is 3 Mar; log.follow took the side branch's commit.
  const m = repo(), v2 = "# Card\n`scripts/b.mjs`\nv2\n";
  put(m, "scripts/b.mjs", "1\n"); put(m, "specs/q/CARD.md", "# Card\n`scripts/b.mjs`\n"); put(m, "previews/t/b.png", "1"); commit(m, "2026-03-01T10:00:00Z");
  assert.equal(git(m, T, "checkout", "-qb", "side").status, 0); put(m, "specs/q/CARD.md", v2); put(m, "previews/t/b.png", "2"); commit(m, "2026-03-05T10:00:00Z");
  assert.equal(git(m, T, "checkout", "-q", "-").status, 0); put(m, "scripts/b.mjs", "2\n"); commit(m, "2026-03-02T10:00:00Z");
  put(m, "specs/q/CARD.md", v2); put(m, "previews/t/b.png", "2"); commit(m, "2026-03-03T10:00:00Z");
  assert.equal(git(m, "2026-03-06T10:00:00Z", "merge", "-q", "--no-edit", "side").status, 0);
  const plain = look(m);
  assert.deepEqual(plain.slice(0, 3), [0, "", 0]); assert.match(plain[3], /^- previews\/t\/b\.png \(pocket t, 2026-03-03\)$/m);
  git(m, T, "config", "log.follow", "true"); assert.deepEqual(look(m), plain, "log.follow");
  // A git that fails stops the command: every rev-list fails here.
  const bin = tmp(), real = spawnSync("sh", ["-c", "command -v git"], { encoding: "utf8" }).stdout.trim();
  writeFileSync(join(bin, "git"), `#!/bin/sh\nfor a in "$@"; do [ "$a" = rev-list ] && { echo "fatal: injected" >&2; exit 128; }; done\nexec '${real}' "$@"\n`, { mode: 0o755 });
  const f = spawnSync("node", [SUM, "stale"], { cwd: d, encoding: "utf8", env: { ...process.env, PATH: `${bin}:${process.env.PATH}` } });
  assert.notEqual(f.status, 0, f.stderr); assert.match(f.stderr, /git rev-list failed: fatal: injected/);
});

// Follow-ups after the last check of round 5 (R67, R68).
test("summaries: a shallow clone refuses a card older than its boundary, and agrees with a full clone otherwise", () => {
  // R5 F1 (R67): a shallow clone's boundary commit seems to add every file it holds, so stale read it as the last commit of a card
  // last changed before it, and passed a stale card. A cloud session clones 50 commits: such a card is refused, with what to
  // fetch, and every other card gets the full clone's verdict.
  const d = repo(), T = "2026-03-09T10:00:00Z";
  put(d, "docs/p.md", "1\n"); put(d, "specs/p/CARD.md", "# Card\n`docs/p.md`\n"); commit(d, "2026-03-01T10:00:00Z");
  put(d, "docs/p.md", "2\n"); commit(d, "2026-03-02T10:00:00Z");
  put(d, "README.md", "x\n"); commit(d, "2026-03-03T10:00:00Z");
  for (const c of ["q", "r"]) { put(d, `docs/${c}.md`, "1\n"); put(d, `specs/${c}/CARD.md`, `# Card\n\`docs/${c}.md\`\n`); }
  commit(d, "2026-03-04T10:00:00Z"); put(d, "docs/r.md", "2\n"); commit(d, "2026-03-05T10:00:00Z");
  const stale = (dir) => { const r = run(dir, "stale"); return [r.status, r.stderr]; }, full = [1, "specs/p/CARD.md: older than docs/p.md\nspecs/r/CARD.md: older than docs/r.md\n"];
  assert.deepEqual(stale(d), full);
  const c = join(tmp(), "clone"); assert.equal(spawnSync("git", ["clone", "-q", "--depth=3", pathToFileURL(d).href, c]).status, 0);
  const boundary = git(c, T, "rev-parse", "HEAD~2").stdout.trim();
  assert.equal(readFileSync(join(c, ".git", "shallow"), "utf8"), `${boundary}\n`);
  assert.deepEqual(stale(c), [1, `specs/p/CARD.md: its last commit ${boundary.slice(0, 12)} is a boundary of this shallow clone, so its real last commit may be older: fetch more history (git fetch --deepen=<n>, or git fetch --unshallow)\nspecs/r/CARD.md: older than docs/r.md\n`]);
  assert.equal(git(c, T, "fetch", "-q", "--unshallow").status, 0); assert.deepEqual(stale(c), full);
});

test("summaries: a card that names /dev/null or ../x.md is not stale", () => {
  // R5 F2 (R68): stale ran git on every existing path a card names, also outside the repository, where git fails, so a card that
  // names /dev/null (as cards name /tmp, /proc or /dev/kvm) stopped stale and failed the gate. Only a path that lies inside the
  // root once ".." is resolved is checked, from the root, as before round 5.
  const top = tmp(), d = join(top, "r"), T = "2026-03-01T10:00:00Z"; mkdirSync(d);
  for (const a of [["init", "-q"], ["config", "user.name", "t"], ["config", "user.email", "t@example.invalid"]]) git(d, T, ...a);
  put(top, "x.md", "notes\n"); put(d, "scripts/a.mjs", "1\n");
  put(d, "specs/p/CARD.md", "# Card\nTools set `core.hooksPath` to `/dev/null`; notes in `../x.md` and `../`; code in `../r/scripts/a.mjs`.\n"); commit(d, T);
  const stale = () => { const r = run(d, "stale"); return [r.status, r.stderr]; };
  assert.deepEqual(stale(), [0, ""]);
  put(d, "scripts/a.mjs", "2\n"); commit(d, "2026-03-02T10:00:00Z");
  assert.deepEqual(stale(), [1, "specs/p/CARD.md: older than ../r/scripts/a.mjs\n"]);
});
