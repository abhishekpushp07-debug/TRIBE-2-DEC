// P001-A.CRUCIAL R1-R4, R6 (D-208; GODS-PLAN.md Rules 29 to 33, 50, 60): crucial paths stay with the head.
//   node scripts/crucial.mjs check      (from the repository root; the gate runs it, R5)
// It judges HEAD (X20; D-211: the tools trust HEAD's bytes): the list, the anchor file and the tasks files are read from HEAD's
// tree, never from the working tree or the index. Exit 1, with each failure on its own stderr line, when
// plan/crucial-paths.txt is missing, not a file or holds a bad line (R1); when a commit signed by the hands that neither the
// anchor nor a pin reaches changes a path in the list in force, a merge included, or a commit there has a message that is not
// UTF-8 (R2, R3); when a task line written or changed since the anchor lacks exactly one builder tag that agrees with the
// list, or any tasks-file line holds a lone CR, U+2028 or U+2029 (R4); or when a shallow clone lacks the history from the
// anchor to HEAD (R6). An entry that matches no file in HEAD is a "warning: " line and fails nothing, and so is each change not
// yet committed on a listed path (X51), the one thing read beyond HEAD. The last line on stdout is crucial_ok true or false,
// with what was judged.
// Every git call goes through scripts/hardened-git.mjs; spec.md's "Git calls and their inputs" lists each with its guards.
import { existsSync, readFileSync } from "node:fs";
import { posix } from "node:path";
import { excludesFile, git, spawnGit } from "./hardened-git.mjs";
import { taskLine } from "./task-lines.mjs";

const LIST = "plan/crucial-paths.txt", ANCHOR = "plan/crucial-anchor.txt", PIN = "before-D-208", ID = "([0-9a-f]{40}|[0-9a-f]{64})";
// R3: a hands commit has a message line that starts with this trailer, in any letter case (spaces or tabs between its words),
// after any spaces or tabs (X49: a squash message indents the trailers of the commits it takes).
const HANDS = /^[ \t]*co-authored-by:[ \t]*claude[ \t]+(sonnet|haiku)/im;
const z = (...a) => git(a).split("\0").filter(Boolean);
const short = (id) => id.slice(0, 7);
// X28: a path as git quotes it (core.quotePath on): in double quotes, with \a \b \t \n \v \f \r \" \\, and octal for every other
// control byte and every byte from 0x7f. A failure names a path that holds a control character so, and others as they are.
const ESC = { 7: "a", 8: "b", 9: "t", 10: "n", 11: "v", 12: "f", 13: "r", 34: '"', 92: "\\" };
const quoted = (p) => `"${[...Buffer.from(p)].map((c) => (ESC[c] ? `\\${ESC[c]}` : c < 0x20 || c >= 0x7f ? `\\${c.toString(8).padStart(3, "0")}` : String.fromCharCode(c))).join("")}"`;
const named = (p) => (/[\x00-\x1f\x7f]/.test(p) ? quoted(p) : p);
// git's exit 0 or 1 (merge-base answers no with 1); any other end is an error.
function asks(args) {
  const r = spawnGit(args);
  if (r.status !== 0 && r.status !== 1) throw new Error(`git ${args[0]} failed: ${r.stderr?.split("\n").find(Boolean) ?? r.error?.message ?? `ended by ${r.signal}`}`);
  return r;
}
// The object each spec names ("<commit>:<path>", or an id), as { id, type }, or null where there is none (one cat-file call).
// X28: questions and answers are NUL-separated, so a path that holds a LF or CR is one question.
const objects = (specs) => git(["cat-file", "--batch-check", "-Z"], { input: specs.map((s) => `${s}\0`).join("") }).split("\0")
  .map((l) => /^([0-9a-f]{40}|[0-9a-f]{64}) ([a-z]+) \d+$/.exec(l)).map((m) => (m ? { id: m[1], type: m[2] } : null));
// The blob id at each "<commit>:<path>", or null where there is none.
const blobsAt = (specs) => objects(specs).map((o) => (o?.type === "blob" ? o.id : null));

// R1: one entry per line; a \r at its end is dropped, # starts a comment line and blank lines are ignored. An entry is
// normalized first (X3: // and /./ collapse, a leading ./ goes, .. resolves inside the root). An exact path, a folder ending
// in / (the bare path and everything below it), or a pattern: * is any characters but /, a **/ segment is zero or more whole
// segments, a final ** everything below its folder. The entry becomes an anchored regular expression that ignores letter case
// (X26), Unicode case folding included (X35: the long s matches s, the Kelvin sign k); every other character is literal.
const literal = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
function compile(entry) {
  const parts = entry.split("/"), folder = parts.at(-1) === "";
  if (folder) parts.pop();
  const last = parts.length - 1;
  const body = parts.map((p, i) => (p === "**" ? (i === last ? ".*" : "(?:[^/]+/)*") : p.split("*").map(literal).join("[^/]*") + (i === last ? "" : "/")));
  return new RegExp(`^${body.join("")}${folder ? "(/|$)" : "$"}`, "iu");
}
const outsideRoot = (p) => p === ".." || p.startsWith("../") || p.startsWith("/");
function parse(text) {
  const entries = [], errors = [];
  text.split("\n").forEach((raw, i) => {
    const line = raw.replace(/\r$/, ""), n = i + 1, norm = posix.normalize(line);
    if (line === "" || line.startsWith("#")) return;
    const why = line.startsWith("/") ? "starts with /" : line.includes("\\") ? "holds a backslash" : /^\s|\s$/.test(line) ? "has a space at either end"
      : /\s#/.test(line) ? "holds a # comment after the entry (a comment starts its line)" : outsideRoot(norm) ? "leaves the repository"
      : norm === "." || norm === "./" ? "names the whole tree" : norm === "**" || norm === "**/" ? "is ** alone" : null;
    if (why) errors.push({ n, why }); else entries.push({ n, entry: line, re: compile(norm) });
  });
  return { entries, errors };
}
const hit = (entries, path) => entries.find((e) => e.re.test(path));
// X48: a task-line path cut at the first # or : after its last /, with every trailing / and . dropped before and after the cut
// (`CLAUDE.md#rules`, `scripts/gate.mjs:L10` and `scripts/gate.mjs/` name the file).
const cut = (path) => {
  const s = path.replace(/[/.]+$/, ""), k = s.lastIndexOf("/") + 1, m = s.slice(k).search(/[#:]/);
  return (m < 0 ? s : s.slice(0, k + m)).replace(/[/.]+$/, "");
};
// The list and the anchor file are crucial paths whatever the lists say (X2), in any letter case (X26, X35): the entry that
// matches p, or undefined.
const ALWAYS = [LIST, ANCHOR].map((entry) => ({ entry, re: compile(entry) }));
const always = (p) => hit(ALWAYS, p);
// A commit's tree: path to "<mode> <type> <id>".
const tree = (id) => new Map(z("ls-tree", "-r", "-z", id).map((e) => { const t = e.indexOf("\t"); return [e.slice(t + 1), e.slice(0, t)]; }));

if (process.argv.length !== 3 || process.argv[2] !== "check") { console.error("usage: node scripts/crucial.mjs check"); process.exit(2); }
// X20: every file the check reads is read from HEAD. X13: the blob id of the regular file at p in HEAD; undefined where HEAD
// has nothing at p, null where it has something else there (a folder, a symlink or a gitlink).
// X32: with no commit at HEAD there is nothing to judge, and the check fails.
if (objects(["HEAD"])[0]?.type !== "commit") { console.error("HEAD names no commit (the repository has none yet)"); console.log("crucial_ok false"); process.exit(1); }
const head = tree("HEAD"), files = [...head.keys()];
function fileAt(p) {
  const v = head.get(p);
  if (v === undefined) return files.some((k) => k.startsWith(`${p}/`)) ? null : undefined;
  return /^100(644|755) blob /.test(v) ? v.slice(v.lastIndexOf(" ") + 1) : null;
}
const read = (blob) => git(["cat-file", "blob", blob]);
const listBlob = fileAt(LIST);
if (!listBlob) { console.error(`${LIST} is ${listBlob === null ? "not a file" : "missing"}`); console.log("crucial_ok false"); process.exit(1); }
const failures = [], warnings = [], list = parse(read(listBlob));
failures.push(...list.errors.map((e) => `${LIST} line ${e.n}: ${e.why}`));
for (const e of list.entries) if (!files.some((p) => e.re.test(p))) warnings.push(`warning: ${LIST} line ${e.n}: ${e.entry} matches no tracked file`);

// R2 (X1, X11, X18): plan/crucial-anchor.txt holds on line 1 the full id of the commit that added the list, and on each
// further line "before-D-208 <full id>", a pin of a branch from before D-208. A line ends in LF or CRLF (the last may end in
// neither). HEAD must reach the anchor and the anchor must hold the list; a pin git does not have is skipped. Every commit
// HEAD reaches and neither the anchor nor a pin reaches is judged.
// R6: in a shallow clone the anchor must be here, and every boundary commit must be older than it (the anchor reaches it).
const shallow = git(["rev-parse", "--git-path", "shallow"]).replace(/\n$/, "");
const bounds = existsSync(shallow) ? readFileSync(shallow, "utf8").split("\n").filter(Boolean) : [];
const fetch = "run git fetch --unshallow";
const anchorBlob = fileAt(ANCHOR), pinLines = [], pins = [];
let pinned = null, anchor = null, anchorList = null;
if (!anchorBlob) failures.push(`${ANCHOR} is ${anchorBlob === null ? "not a file" : "missing"}`);
else {
  const rows = read(anchorBlob).split("\n"), end = rows.pop(), lines = [...rows.map((l) => l.replace(/\r$/, "")), ...(end ? [end] : [])];
  pinned = new RegExp(`^${ID}$`).exec(lines[0] ?? "")?.[1] ?? null;
  if (!pinned) failures.push(`${ANCHOR} does not hold one full commit id`);
  const given = lines.slice(1).map((l, i) => ({ n: i + 2, id: new RegExp(`^${PIN} ${ID}$`).exec(l)?.[1] }));
  for (const g of given.filter((g) => !g.id)) failures.push(`${ANCHOR} line ${g.n}: not "${PIN} <full commit id>"`);
  const ids = given.filter((g) => g.id), types = objects(ids.map((g) => g.id));
  ids.forEach((g, i) => { if (types[i]?.type === "commit") pinLines.push(g); else if (types[i]) failures.push(`${ANCHOR} line ${g.n}: ${short(g.id)} is not a commit`); });
}
if (pinned) {  // else the file is missing, not a file or malformed, which failed above, and nothing is judged
  if (objects([pinned])[0]?.type !== "commit") failures.push(bounds.length ? `shallow clone: the anchor ${short(pinned)} is not here; ${fetch}` : `${ANCHOR}: the anchor ${short(pinned)} is not a commit in this repository`);
  else if (asks(["merge-base", "--is-ancestor", pinned, "HEAD"]).status !== 0) failures.push(`${ANCHOR}: HEAD does not reach the anchor ${short(pinned)} (a rebase or an amend rewrote it, or HEAD is on another history)`);
  else if (!(anchorList = blobsAt([`${pinned}:${LIST}`])[0])) failures.push(`${ANCHOR}: the anchor ${short(pinned)} holds no ${LIST}`);
  else anchor = pinned;
}
const outside = anchor ? bounds.filter((b) => b === anchor || asks(["merge-base", "--is-ancestor", b, anchor]).status !== 0).sort() : [];
// X30: a pin is off the anchor's line: one that the anchor reaches, or that reaches the anchor, fails and is not applied.
for (const g of anchor ? pinLines : []) {
  const why = asks(["merge-base", "--is-ancestor", anchor, g.id]).status === 0 ? "the anchor reaches it" : asks(["merge-base", "--is-ancestor", g.id, anchor]).status === 0 ? "it reaches the anchor" : null;
  if (why) failures.push(`${ANCHOR} line ${g.n}: ${short(g.id)} is on the anchor's line (${why})`); else pins.push(g.id);
}
if (outside.length) failures.push(`shallow clone: the history from the anchor ${short(anchor)} to HEAD is not all here (boundary ${outside.map(short).join(", ")}); ${fetch}`);

// R2, R3: every commit HEAD reaches and neither the anchor nor a pin reaches is judged. X21: its message must be UTF-8 (no
// encoding header, or UTF-8 in any letter case), and the trailer is looked for in the message git shows and, under an encoding
// header, in the commit's bytes too. A hands commit is judged against the list at its first parent, a hands merge against the
// lists at all its parents (X2); a parent without a list, or a root, takes the anchor's.
const commits = [];
const log = anchor ? git(["rev-list", "--no-commit-header", "--encoding=UTF-8", "--format=%x00%H %P%x00%e%x00%B", `${anchor}..HEAD`, ...pins.map((p) => `^${p}`)]).split("\0") : [];
for (let i = 1; i < log.length; i += 3) {
  const [id, ...parents] = log[i].split(" ").filter(Boolean), enc = log[i + 1];
  if (enc !== "" && !/^utf-?8$/i.test(enc)) failures.push(`${short(id)}: the check reads only UTF-8 commit messages (encoding ${enc})`);
  const hands = HANDS.test(log[i + 2]) || (enc !== "" && HANDS.test(git(["cat-file", "commit", id])));
  commits.push({ id, parents, hands });
}
// X28: a judged commit that adds a path holding a LF or CR against any of its parents (a root against nothing; renames are
// off, so a rename or a copy to the path adds it) fails, naming the path as git quotes it. One diff-tree reads them all.
const pairs = commits.flatMap((c) => (c.parents.length ? c.parents.map((p) => `${c.id} ${p}\n`) : [`${c.id}\n`])), bad = new Set();
const added = pairs.length ? git(["diff-tree", "--stdin", "-r", "-z", "--root", "--no-renames", "--no-ext-diff", "--ignore-submodules=none", "--name-status", "--diff-filter=A"], { input: pairs.join("") }).split("\0") : [];
for (let i = 0, id = null; i < added.length; i++) {
  if (/^[A-Z]$/.test(added[i])) { const p = added[++i]; if (/[\n\r]/.test(p)) bad.add(`${short(id)}: adds ${quoted(p)}, a path that holds a LF or CR`); } else if (added[i]) id = added[i];
}
failures.push(...bad);
const judged = new Set(commits.map((c) => c.id)), hands = commits.filter((c) => c.hands), lists = new Map();
const listOf = (blob) => { if (!lists.has(blob)) lists.set(blob, parse(read(blob))); return lists.get(blob); };
const matches = (c, p, e, why) => `${short(c.id)}: ${named(p)} matches ${e.entry} (${why})`;
const fromOf = (c) => (c.parents.length < 2 ? [c.parents[0] ?? anchor] : c.parents);
const inForce = blobsAt(hands.flatMap((c) => fromOf(c).map((p) => `${p}:${LIST}`)));
let at = 0;
for (const c of hands) {
  // each parent's own entries, in the order of its parents
  const own = fromOf(c).map((p) => {
    const blob = inForce[at++], { entries, errors } = listOf(blob ?? anchorList);
    failures.push(...errors.map((e) => `${short(c.id)}: ${LIST} at ${short(blob ? p : anchor)} line ${e.n}: ${e.why}`));
    return entries;
  });
  const match = (p) => hit(own.flat(), p) ?? always(p);
  c.failed = new Set();
  if (c.parents.length < 2) {
    // every path it adds, changes or deletes against its first parent (a root against nothing), renames off
    c.paths = z("diff-tree", "-r", "-z", "--root", "--no-commit-id", "--name-only", "--no-renames", "--no-ext-diff", "--ignore-submodules=none", c.id);
    for (const p of c.paths) {
      const e = match(p);
      if (e) { failures.push(matches(c, p, e, "a hands commit")); c.failed.add(p); }
    }
    continue;
  }
  // A merge: for each crucial path, the merge keeps the version of every parent that changed it from the merge base, and the
  // base's where none did (spec assumption). With several merge bases it equals every parent's; with none it fails (X7).
  // X25: and its version (mode, type and id) is that of a parent whose own list matches the path.
  const bases = asks(["merge-base", "--all", "--octopus", ...c.parents]).stdout.split("\n").filter(Boolean);
  const mine = tree(c.id), sides = c.parents.map(tree), base = bases.length === 1 ? tree(bases[0]) : null;
  Object.assign(c, { bases, mine, sides, base, paths: [...new Set([...mine.keys(), ...sides.flatMap((s) => [...s.keys()])])] });
  for (const p of c.paths) {
    const e = match(p), fail = (why) => { failures.push(matches(c, p, e, `a hands merge ${why}`)); c.failed.add(p); };
    if (!e) continue;
    if (!bases.length) { fail("of histories with no merge base"); continue; }
    const want = sides.map((s) => s.get(p)).filter((v) => !base || v !== base.get(p));
    if (!(want.length ? want : [base.get(p)]).every((v) => v === mine.get(p))) fail("that does not keep each side's version");
    else if (!sides.some((s, k) => s.get(p) === mine.get(p) && (always(p) || hit(own[k], p)))) fail("that does not keep the version of a parent that lists it");
  }
}

// X34: a hands commit is judged where it enters a line too. For each judged merge, whoever signed it, and each of its
// parents, every judged hands commit in the merge's history and not in that parent's (the merge excluded) is judged against
// the list at that parent (the anchor's where it has none), under R3's rules; a path its own lists already failed is not
// named again. The judged set holds every judged ancestor of a judged commit, so the walk stays inside it.
const byId = new Map(commits.map((c) => [c.id, c]));
function reach(starts, stop = new Set()) {
  const seen = new Set(), todo = [...starts];
  while (todo.length) { const x = todo.pop(); if (!seen.has(x) && !stop.has(x) && byId.has(x)) { seen.add(x); todo.push(...byId.get(x).parents); } }
  return seen;
}
const entering = commits.filter((m) => m.parents.length > 1).flatMap((m) => m.parents.flatMap((pi, i) =>
  [...reach(m.parents.filter((_, k) => k !== i), reach([pi]))].map((id) => byId.get(id)).filter((h) => h.hands).map((h) => ({ h, m, pi }))));
const atEntry = blobsAt(entering.map((x) => `${x.pi}:${LIST}`));
entering.forEach(({ h, m, pi }, i) => {
  const { entries, errors } = listOf(atEntry[i] ?? anchorList), by = `merged by ${short(m.id)}`;
  failures.push(...errors.map((e) => `${short(h.id)}: ${LIST} at ${short(atEntry[i] ? pi : anchor)} line ${e.n}: ${e.why}`));
  for (const p of h.paths) {
    const e = hit(entries, p), fail = (why) => failures.push(matches(h, p, e, `${why}, ${by}`));
    if (!e || h.failed.has(p)) continue;
    if (h.parents.length < 2) { fail("a hands commit"); continue; }
    if (!h.bases.length) { fail("a hands merge of histories with no merge base"); continue; }
    const want = h.sides.map((s) => s.get(p)).filter((v) => !h.base || v !== h.base.get(p));
    if (!(want.length ? want : [h.base.get(p)]).every((v) => v === h.mine.get(p))) fail("a hands merge that does not keep each side's version");
  }
});

// R4: the tasks files are the paths specs/<unit>/tasks.md in HEAD (X20); one that is not a regular file fails (X13). A task
// line whose last change (git blame of HEAD, which follows no rename: X43) is in a judged commit, or that is in a tasks file a
// judged commit created (added, or renamed or copied there: X23), carries exactly one builder tag; a builder line names a path
// in backticks and none outside them, and its paths agree with its tag. X15, X31: any line that holds a line break other than
// LF (one Python's splitlines() knows) fails, whoever wrote it.
// X36: every specs/<name> in HEAD is a folder, and so is specs: a symlink, a file or a gitlink there fails, named.
for (const p of files.filter((p) => p === "specs" || /^specs\/[^/]+$/.test(p))) failures.push(`${named(p)} is not a folder`);
const isTracked = new Set(files), tasks = [...new Set(files.map((p) => /^specs\/[^/]+\/tasks\.md(?=\/|$)/.exec(p)?.[0]).filter(Boolean))].sort();
// X23: a judged commit creates a tasks file when it has a blob there and none of its parents does (a root has no parents)
const owners = commits.map((c) => [c.id, ...c.parents]), found = objects(owners.flat().flatMap((x) => tasks.map((f) => `${x}:${f}`)));
const created = new Set();
let n = 0;
for (const o of owners) {
  const has = o.map(() => tasks.map(() => found[n++]?.type === "blob"));
  tasks.forEach((f, i) => { if (has[0][i] && !has.slice(1).some((h) => h[i])) created.add(f); });
}
// X43: blame follows no rename (--no-follow), so a line belongs to the commit that put it at this path: a rename before the
// anchor keeps its lines with that exempt commit whatever a later merge brings in, and a judged commit that moves old lines
// into a tasks file (a rename, a copy, or a merge's side that lacks the path) owns them.
let lines = 0;
for (const f of tasks) {
  if (!fileAt(f)) { failures.push(`${named(f)} is not a file`); continue; }
  const who = [], rows = [];
  let at = null;
  // git keeps blame.ignoreRevsFile's values sorted, so the empty -c value is read first and clears nothing (git 2.43,
  // measured); the empty --ignore-revs-file= comes after every config value and clears the list.
  for (const l of git(["-c", "blame.ignoreRevsFile=", "blame", "--ignore-revs-file=", "--porcelain", "--no-follow", "--no-textconv", "HEAD", "--", f]).split("\n")) {
    if (l.startsWith("\t")) { who.push(at); rows.push(l.slice(1)); } else if (/^[0-9a-f]{40}([0-9a-f]{24})? \d+ \d+/.test(l)) at = l.slice(0, l.indexOf(" "));
  }
  rows.forEach((row, k) => {
    const fail = (why) => failures.push(`${named(f)}:${k + 1}: ${why}`);
    // a line ends at LF (a CR before it is dropped); a reader that also ends a line where Python's splitlines() does sees
    // others (X15, X31)
    if (/[\r\v\f\x1c-\x1e\x85\u2028\u2029]/.test(row.replace(/\r$/, ""))) return fail("holds a line break other than LF (a lone CR, VT, FF, FS, GS, RS, U+0085, U+2028 or U+2029)");
    // X5: scripts/task-lines.mjs reads the line, as scripts/budget.py does
    const t = taskLine(row);
    if (!t || (!created.has(f) && !judged.has(who[k]))) return;
    lines++;
    const { rest, tags } = t, tag = tags[0];
    if (tags.length !== 1) return fail(`carries ${tags.length} builder tags, not one`);
    if (tag === "[overview]") return;
    // X3, X38: a path in backticks, p, loses every trailing :<line>, :<line>-<line>, #L<line> or #L<line>-L<line> group and
    // is normalized. X48: it is matched in three forms, as written (normalized), as p, and cut; the first form an entry
    // matches names the entry. X24: a word is a path when it holds a /, names a file in HEAD or a form matches an entry.
    const paths = [...rest.matchAll(/`([^`]*)`/g)].map((x) => x[1]).filter((s) => !/\s/.test(s)).map((raw) => {
      const all = posix.normalize(raw), p = posix.normalize(raw.replace(/(?:#L\d+(?:-L\d+)?|:\d+(?:-\d+)?)+$/, ""));
      return { raw, p, e: [all, p, cut(all)].map((x) => hit(list.entries, x)).find(Boolean) };
    }).filter(({ raw, p, e }) => raw.includes("/") || isTracked.has(p) || e);
    if (!paths.length) fail("names no path in backticks");
    for (const w of rest.replace(/`[^`]*`/g, " ").split(/\s+/)) if (w.includes("/")) fail(`${w} is a path outside backticks`);
    for (const { raw, p, e } of paths) {
      if (outsideRoot(p)) { fail(`${raw} leaves the repository`); continue; }
      if (tag === "[head]" && !e && !/^(evidence|specs)\//.test(p)) fail(`[head] names ${raw}, which no entry matches`);
      if (tag !== "[head]" && e) fail(`${tag} names ${raw}, which matches ${e.entry}`);
    }
  });
}

// X51 (T007 review E1; re-made after its third review): the check judges commits, so a change not yet committed passes it. X51
// asks git what a commit would take: each path git status names (staged, changed, untracked, unmerged; a nested repository or a
// submodule included) that HEAD's list or X2 matches is a "warning: " line, and fails nothing. git's view is the right one here,
// unlike the gate's tests-first check (R50 of P001-A.GP): what it leaves out (assume-unchanged and skip-worktree entries, a
// filter's or an eol rule's no-op) a commit does not take either, and every commit is judged once made. Paths are bytes; X2's
// paths come first, then the others; in each group staged or unmerged ones come first, each part in path order (v3 review
// V3E3; narrow check N3); at most 50 are named, each cut at 1,000 characters once quoted, then one line counts the rest, so the
// gate's buffer holds them (V3C2, V3E1). A user config git cannot read or a git status that fails is one warning (V3C1).
// X51 never throws.
const MAX = 50, pending = new Map();
const shown = (p) => { const n = named(p); return n.length > 1000 ? `${n.slice(0, 1000)}... (cut, ${n.length} characters)` : n; };
let excludes;
try { excludes = excludesFile(process.cwd()); } catch (err) { warnings.push(`warning: the user's git config could not be read (${err.message}); changes not committed are not named`); }
const status = excludes === undefined ? null : spawnGit([...(excludes ? ["-c", `core.excludesFile=${excludes}`] : []), "--no-optional-locks", "status", "--porcelain=v1", "-z", "--untracked-files=all", "--ignore-submodules=none", "--no-renames"], { encoding: "latin1" });
const said = status ? Buffer.from(status.stderr ?? "", "latin1").toString().split("\n").filter(Boolean) : [];
if (status && status.status !== 0) warnings.push(`warning: git status failed (${said.find((l) => /^(fatal|error):/.test(l)) ?? said[0] ?? `exit ${status.status ?? status.signal}`}); changes not committed are not named`);
else if (status) for (const e of status.stdout.split("\0").filter(Boolean)) {
  const b = e.slice(3), p = Buffer.from(b, "latin1").toString(), x2 = always(p), at = hit(list.entries, p.replace(/\/$/, "")) ?? x2;
  if (!at) continue;
  const staged = e[0] !== " " && e[0] !== "?", rank = (x2 ? 0 : 2) + (staged ? 0 : 1);
  if (!pending.has(b) || rank < pending.get(b).rank) pending.set(b, { rank, line: `warning: ${shown(p)} is not committed and matches ${at.entry}; it is judged once committed` });
}
const notCommitted = [...pending].sort(([a, x], [b, y]) => x.rank - y.rank || (a < b ? -1 : a > b ? 1 : 0)).map(([, v]) => v.line);
warnings.push(...notCommitted.slice(0, MAX));
if (notCommitted.length > MAX) warnings.push(`warning: ${notCommitted.length - MAX} more changes not committed on listed paths are not named`);

for (const l of [...new Set(failures), ...warnings]) console.error(l);
console.log(`crucial_ok ${!failures.length} (${commits.length} commits judged, ${lines} task lines judged)`);
// The exit code is set, not forced: process.exit would drop stderr lines still queued for a pipe (third review TC1).
process.exitCode = failures.length ? 1 : 0;
