// P001-A.CRUCIAL R1-R4, R6 (D-208; GODS-PLAN.md Rules 29 to 33, 50, 60): crucial paths stay with the head.
//   node scripts/crucial.mjs check      (from the repository root; the gate runs it, R5)
// Exit 1, with each failure on its own stderr line, when plan/crucial-paths.txt is missing or holds a bad line (R1); when a
// commit signed by the hands that the anchor does not reach changes a path in the list in force, a merge included (R2, R3);
// when a task line written or changed since the anchor, or not committed yet, lacks exactly one builder tag that agrees with
// the list (R4); or when a shallow clone lacks the history from the anchor to HEAD (R6). An entry that matches no tracked file
// is a "warning: " line and fails nothing. The last line on stdout is crucial_ok true or false, with what was judged.
// Every git call goes through scripts/hardened-git.mjs; spec.md's "Git calls and their inputs" lists each with its guards.
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { posix } from "node:path";
import { git, spawnGit } from "./hardened-git.mjs";
import { taskLine } from "./task-lines.mjs";

const LIST = "plan/crucial-paths.txt", ANCHOR = "plan/crucial-anchor.txt";
// R3: a hands commit has a message line that starts with this trailer, in any letter case (spaces or tabs between its words).
const HANDS = /^co-authored-by:[ \t]*claude[ \t]+(sonnet|haiku)/im;
const z = (...a) => git(a).split("\0").filter(Boolean);
const short = (id) => id.slice(0, 7);
// git's exit 0 or 1 (merge-base answers no with 1); any other end is an error.
function asks(args) {
  const r = spawnGit(args);
  if (r.status !== 0 && r.status !== 1) throw new Error(`git ${args[0]} failed: ${r.stderr?.split("\n").find(Boolean) ?? r.error?.message ?? `ended by ${r.signal}`}`);
  return r;
}
// The object each spec names ("<commit>:<path>", or an id), as { id, type }, or null where there is none (one cat-file call).
const objects = (specs) => git(["cat-file", "--batch-check"], { input: specs.map((s) => `${s}\n`).join("") }).split("\n").slice(0, specs.length)
  .map((l) => /^([0-9a-f]{40}|[0-9a-f]{64}) ([a-z]+) \d+$/.exec(l)).map((m) => (m ? { id: m[1], type: m[2] } : null));
// The blob id at each "<commit>:<path>", or null where there is none.
const blobsAt = (specs) => objects(specs).map((o) => (o?.type === "blob" ? o.id : null));

// R1: one entry per line; a \r at its end is dropped, # starts a comment line and blank lines are ignored. An entry is
// normalized first (X3: // and /./ collapse, a leading ./ goes, .. resolves inside the root). An exact path, a folder ending
// in / (the bare path and everything below it), or a pattern: * is any characters but /, a **/ segment is zero or more whole
// segments, a final ** everything below its folder. The entry becomes an anchored regular expression; every other character
// is literal.
const literal = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
function compile(entry) {
  const parts = entry.split("/"), folder = parts.at(-1) === "";
  if (folder) parts.pop();
  const last = parts.length - 1;
  const body = parts.map((p, i) => (p === "**" ? (i === last ? ".*" : "(?:[^/]+/)*") : p.split("*").map(literal).join("[^/]*") + (i === last ? "" : "/")));
  return new RegExp(`^${body.join("")}${folder ? "(/|$)" : "$"}`);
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

if (process.argv.length !== 3 || process.argv[2] !== "check") { console.error("usage: node scripts/crucial.mjs check"); process.exit(2); }
if (!existsSync(LIST)) { console.error(`${LIST} is missing`); console.log("crucial_ok false"); process.exit(1); }
const failures = [], warnings = [], list = parse(readFileSync(LIST, "utf8"));
failures.push(...list.errors.map((e) => `${LIST} line ${e.n}: ${e.why}`));
const tracked = z("ls-files", "-z");
for (const e of list.entries) if (!tracked.some((p) => e.re.test(p))) warnings.push(`warning: ${LIST} line ${e.n}: ${e.entry} matches no tracked file`);

// R2 (X1): the anchor is pinned: plan/crucial-anchor.txt holds the full id of the commit that added the list. HEAD must reach
// it and it must hold the list; then every commit HEAD reaches and the anchor does not is judged.
// R6: in a shallow clone the anchor must be here, and every boundary commit must be older than it (the anchor reaches it).
const shallow = git(["rev-parse", "--git-path", "shallow"]).replace(/\n$/, "");
const bounds = existsSync(shallow) ? readFileSync(shallow, "utf8").split("\n").filter(Boolean) : [];
const fetch = "run git fetch --unshallow";
const pinned = existsSync(ANCHOR) ? (/^([0-9a-f]{40}|[0-9a-f]{64})\r?\n?$/.exec(readFileSync(ANCHOR, "utf8"))?.[1] ?? null) : undefined;
let anchor = null, anchorList = null;
if (pinned === undefined) failures.push(`${ANCHOR} is missing`);
else if (pinned === null) failures.push(`${ANCHOR} does not hold one full commit id`);
else if (objects([pinned])[0]?.type !== "commit") failures.push(bounds.length ? `shallow clone: the anchor ${short(pinned)} is not here; ${fetch}` : `${ANCHOR}: the anchor ${short(pinned)} is not a commit in this repository`);
else if (asks(["merge-base", "--is-ancestor", pinned, "HEAD"]).status !== 0) failures.push(`${ANCHOR}: HEAD does not reach the anchor ${short(pinned)} (a rebase or an amend rewrote it, or HEAD is on another history)`);
else if (!(anchorList = blobsAt([`${pinned}:${LIST}`])[0])) failures.push(`${ANCHOR}: the anchor ${short(pinned)} holds no ${LIST}`);
else anchor = pinned;
const outside = anchor ? bounds.filter((b) => b === anchor || asks(["merge-base", "--is-ancestor", b, anchor]).status !== 0).sort() : [];
if (outside.length) failures.push(`shallow clone: the history from the anchor ${short(anchor)} to HEAD is not all here (boundary ${outside.map(short).join(", ")}); ${fetch}`);

// R2, R3: every commit HEAD reaches and the anchor does not is judged. A hands commit is judged against the list at its first
// parent, a hands merge against the lists at all its parents (X2); a parent without a list, or a root, takes the anchor's.
// The list and the anchor file are crucial paths whatever the lists say (X2).
const log = anchor ? git(["rev-list", "--no-commit-header", "--encoding=UTF-8", "--format=%x00%H %P%x00%B", `${anchor}..HEAD`]).split("\0") : [];
const commits = [];
for (let i = 1; i < log.length; i += 2) { const [id, ...parents] = log[i].split(" ").filter(Boolean); commits.push({ id, parents, hands: HANDS.test(log[i + 1]) }); }
const judged = new Set(commits.map((c) => c.id)), hands = commits.filter((c) => c.hands), lists = new Map();
const listOf = (blob) => { if (!lists.has(blob)) lists.set(blob, parse(git(["cat-file", "blob", blob]))); return lists.get(blob); };
const tree = (id) => new Map(z("ls-tree", "-r", "-z", id).map((e) => { const t = e.indexOf("\t"); return [e.slice(t + 1), e.slice(0, t)]; }));
const fromOf = (c) => (c.parents.length < 2 ? [c.parents[0] ?? anchor] : c.parents);
const inForce = blobsAt(hands.flatMap((c) => fromOf(c).map((p) => `${p}:${LIST}`)));
let at = 0;
for (const c of hands) {
  const entries = [];
  for (const p of fromOf(c)) {
    const blob = inForce[at++], { entries: own, errors } = listOf(blob ?? anchorList);
    failures.push(...errors.map((e) => `${short(c.id)}: ${LIST} at ${short(blob ? p : anchor)} line ${e.n}: ${e.why}`));
    entries.push(...own);
  }
  const match = (p) => hit(entries, p) ?? (p === LIST || p === ANCHOR ? { entry: p } : null);
  if (c.parents.length < 2) {
    // every path it adds, changes or deletes against its first parent (a root against nothing), renames off
    for (const p of z("diff-tree", "-r", "-z", "--root", "--no-commit-id", "--name-only", "--no-renames", "--no-ext-diff", "--ignore-submodules=none", c.id)) {
      const e = match(p);
      if (e) failures.push(`${short(c.id)}: ${p} matches ${e.entry} (a hands commit)`);
    }
    continue;
  }
  // A merge: for each crucial path, the merge keeps the version of every parent that changed it from the merge base, and the
  // base's where none did (spec assumption). With several merge bases it equals every parent's; with none it fails (X7).
  const bases = asks(["merge-base", "--all", "--octopus", ...c.parents]).stdout.split("\n").filter(Boolean);
  const mine = tree(c.id), sides = c.parents.map(tree), base = bases.length === 1 ? tree(bases[0]) : null;
  for (const p of new Set([...mine.keys(), ...sides.flatMap((s) => [...s.keys()])])) {
    const e = match(p);
    if (!e) continue;
    if (!bases.length) { failures.push(`${short(c.id)}: ${p} matches ${e.entry} (a hands merge of histories with no merge base)`); continue; }
    const want = sides.map((s) => s.get(p)).filter((v) => !base || v !== base.get(p));
    if (!(want.length ? want : [base.get(p)]).every((v) => v === mine.get(p))) failures.push(`${short(c.id)}: ${p} matches ${e.entry} (a hands merge that does not keep each side's version)`);
  }
}

// R4: a task line whose last change (git blame on the working tree) is uncommitted or in a judged commit carries exactly one
// builder tag; a builder line names a path in backticks and none outside them, and its paths agree with its tag.
const isTracked = new Set(tracked), files = existsSync("specs") ? readdirSync("specs").sort().map((d) => `specs/${d}/tasks.md`).filter((f) => existsSync(f)) : [];
let lines = 0;
blobsAt(files.map((f) => `HEAD:${f}`)).forEach((inHead, i) => {
  const f = files[i], text = readFileSync(f, "utf8"), rows = text === "" ? [] : text.replace(/\n$/, "").split("\n");
  let who = rows.map(() => null);  // null: not committed
  if (inHead) {
    const ids = [], seen = [];
    let at = null;
    // git keeps blame.ignoreRevsFile's values sorted, so the empty -c value is read first and clears nothing (git 2.43,
    // measured); the empty --ignore-revs-file= comes after every config value and clears the list.
    for (const l of git(["-c", "blame.ignoreRevsFile=", "blame", "--ignore-revs-file=", "--porcelain", "--no-textconv", "--", f]).split("\n")) {
      if (l.startsWith("\t")) { ids.push(at); seen.push(l.slice(1)); } else if (/^[0-9a-f]{40}([0-9a-f]{24})? \d+ \d+/.test(l)) at = l.slice(0, l.indexOf(" "));
    }
    // a clean filter, an eol rule or a work tree elsewhere would make blame read other lines than these bytes
    if (seen.join("\n") !== rows.join("\n")) return failures.push(`${f}: git blame does not read the file's bytes (a filter or an attribute changes them)`);
    who = ids.map((id) => (/^0+$/.test(id) ? null : id));
  }
  rows.forEach((row, k) => {
    // X5: scripts/task-lines.mjs reads the line, as scripts/budget.py does
    const t = taskLine(row);
    if (!t || (who[k] !== null && !judged.has(who[k]))) return;
    lines++;
    const fail = (why) => failures.push(`${f}:${k + 1}: ${why}`), { rest, tags } = t, tag = tags[0];
    if (tags.length !== 1) return fail(`carries ${tags.length} builder tags, not one`);
    if (tag === "[overview]") return;
    // X3: a path in backticks loses a trailing :<line> or :<line>-<line> and is normalized before it is matched
    const paths = [...rest.matchAll(/`([^`]*)`/g)].map((x) => x[1]).filter((s) => !/\s/.test(s))
      .map((raw) => ({ raw, p: posix.normalize(raw.replace(/:\d+(-\d+)?$/, "")) })).filter(({ raw, p }) => raw.includes("/") || isTracked.has(p));
    if (!paths.length) fail("names no path in backticks");
    for (const w of rest.replace(/`[^`]*`/g, " ").split(/\s+/)) if (w.includes("/")) fail(`${w} is a path outside backticks`);
    for (const { raw, p } of paths) {
      if (outsideRoot(p)) { fail(`${raw} leaves the repository`); continue; }
      const e = hit(list.entries, p);
      if (tag === "[head]" && !e && !/^(evidence|specs)\//.test(p)) fail(`[head] names ${raw}, which no entry matches`);
      if (tag !== "[head]" && e) fail(`${tag} names ${raw}, which matches ${e.entry}`);
    }
  });
});

for (const l of [...failures, ...warnings]) console.error(l);
console.log(`crucial_ok ${!failures.length} (${commits.length} commits judged, ${lines} task lines judged)`);
process.exit(failures.length ? 1 : 0);
