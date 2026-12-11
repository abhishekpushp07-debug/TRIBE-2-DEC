// R11-R15, R27-R31, R59, R65, R67, R68 (P001-A.GP-tools): small summaries and card checks. Usage: node scripts/summaries.mjs map|index|check [card …]|stale|preview
// Every path, a named card's included, is a path from the repository root, wherever the command runs (R27).
import { existsSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { relative, resolve } from "node:path";
import { git as run, spawnGit } from "./hardened-git.mjs";

const usage = () => { console.error("usage: summaries.mjs map | index | check [card …] | stale | preview"); process.exit(2); };
const read = (p) => readFileSync(p, "utf8");
const lines = (text) => text.replace(/\n$/, "").split("\n");
// R48, R53: git runs only through the hardened runner, so no replace ref or graft changes what history says. R59 (M1): a git
// that fails throws, and the command stops with its error; its output is never read as nothing.
const git = (...a) => run(a);
const top = spawnGit(["rev-parse", "--show-toplevel"]);
if (top.status === 0) process.chdir(top.stdout.replace(/\n$/, ""));

function csv(path) { // real CSV: quoted fields may hold commas, quotes ("") and newlines; rows are objects by column name
  const recs = []; let rec = [], f = "", q = false, s = read(path);
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (q) { if (c !== '"') f += c; else if (s[i + 1] === '"') { f += '"'; i++; } else q = false; }
    else if (c === '"') q = true;
    else if (c === ",") { rec.push(f); f = ""; }
    else if (c === "\n" || c === "\r") { if (c === "\r" && s[i + 1] === "\n") i++; rec.push(f); f = ""; recs.push(rec); rec = []; }
    else f += c;
  }
  if (f || rec.length) { rec.push(f); recs.push(rec); }
  const [head, ...body] = recs.filter((r) => r.length > 1 || r[0] !== "");
  return body.map((r) => Object.fromEntries(head.map((h, i) => [h, r[i] ?? ""])));
}

function map() {
  const crucial = new Map(csv("plan/crucial-units.csv").map((r) => [r.unit, r]));
  const units = []; // { id, wave, crucial, phase }
  for (const l of read("memory/product/TRIBE-BUILD-GUIDE/ROADMAP-100.md").split("\n")) {
    const c = l.split("|").map((x) => x.trim());
    const phase = /^\[(P\d{3})\]/.exec(c[1] ?? "")?.[1];
    if (!phase) continue;
    const wave = /^(W\d+|Launch)/.exec(c[2])[1], kind = c[3];
    const ids = kind === "feature" ? [/^[A-G]\d\d/.exec(c[4])[0], ...(/ \+ ([A-G]\d\d)\b/.exec(c[4]) ?? []).slice(1)] : phase === "P006" ? ["P006-1", "P006-2"] : [phase];
    for (const id of ids) units.push({ id, phase, wave: crucial.get(id)?.wave ?? wave, crucial: kind === "gate" || kind === "launch" ? kind : crucial.get(id)?.crucial ?? "no" });
  }
  const pockets = new Map(units.map((u) => [u.id, []]));
  for (const p of csv("plan/progress.csv")) {
    const [, phase, part, rest] = /^(P\d{3})-([AB])\.(.*)$/.exec(p.id) ?? [];
    const own = units.filter((u) => u.phase === phase);
    const mine = part === "B" || own.length === 1 ? own : own.filter((u, i) => rest.startsWith(String(i + 1)));
    for (const u of mine) pockets.get(u.id).push(p.status);
  }
  const roll = (s) => s.includes("blocked") ? "blocked" : s.length && s.every((x) => x === "done") ? "done" : s.some((x) => x === "doing" || x === "done") ? "doing" : "todo";
  const card = (u) => { const p = `specs/${u.phase}${/^[A-G]/.test(u.id) ? "-" + u.id : u.id.startsWith("P006-") ? u.id.slice(4) : ""}/CARD.md`; return existsSync(p) ? p : "-"; };
  const rows = units.map((u) => `| ${u.id} | ${u.wave} | ${u.crucial} | ${roll(pockets.get(u.id))} | ${card(u)} |`);
  writeFileSync("plan/MAP.md", ["| unit | wave | crucial | status | card |", "|---|---|---|---|---|", ...rows, ""].join("\n"));
  console.log(`plan/MAP.md: ${rows.length} units`);
}

// R29: a choice is collapsed to single spaces and cut at 120 characters (a space left at the cut goes). An empty Choice line's
// choice is the first non-empty sub-bullet under it: the indented (or blank) lines up to the next unindented one.
const clean = (s) => s.replace(/\s+/g, " ").trim().slice(0, 120).trimEnd();
function subBullet(ls, j) {
  for (let k = j + 1; k < ls.length && (/^\s/.test(ls[k]) || ls[k] === ""); k++) {
    const b = /^\s+(?:[-*+]|\d+[.)])\s+(.*)$/.exec(ls[k]);
    if (b && clean(b[1])) return clean(b[1]);
  }
  return "";
}

function index() {
  const out = [], ls = lines(read("plan/02-decision-register.md"));
  ls.forEach((l, i) => {
    const h = /^## (D-\d+)\s*[·:-]?\s*(.*)$/.exec(l);
    if (!h) return;
    let choice = "(no choice line)";
    for (let j = i + 1; j < ls.length && !ls[j].startsWith("## "); j++) {
      const c = /^[-*\s]*\*\*Choice:\*\*\s*(.*)$/.exec(ls[j]);
      if (c) { choice = clean(c[1]) || subBullet(ls, j) || "(empty choice)"; break; }
    }
    out.push(`- ${h[1]} · ${h[2].trim()} · ${choice}`);
  });
  writeFileSync("plan/decisions-index.md", ["# Decisions index", "", ...out, ""].join("\n"));
  console.log(`plan/decisions-index.md: ${out.length} decisions`);
}

const cards = (name) => readdirSync("specs", { withFileTypes: true }).filter((d) => d.isDirectory() && existsSync(`specs/${d.name}/${name}`)).map((d) => `specs/${d.name}/${name}`).sort();
// R27, R37: the lines check and stale read: a fenced code block is left out, as CommonMark fences it. It opens with up to 3
// spaces, then 3 or more backticks with no backtick after them, or 3 or more tildes; it closes with up to 3 spaces, the same
// character at least as many times, and only spaces after; else it runs to the card's end. A card's lines may end in CRLF (R44).
function prose(text) {
  let fence = null;
  return text.split(/\r?\n/).filter((l) => {
    if (fence) {
      const f = /^ {0,3}(`{3,}|~{3,}) *$/.exec(l)?.[1];
      if (f && f[0] === fence[0] && f.length >= fence.length) fence = null;
      return false;
    }
    fence = /^ {0,3}(`{3,}(?!.*`)|~{3,})/.exec(l)?.[1] ?? null;
    return !fence;
  });
}
// A backtick span is paired within one line (R27).
const pathsOf = (ls) => ls.flatMap((l) => [...l.matchAll(/`([^`]+)`/g)]).map((m) => m[1].replace(/:\d+(-\d+)?$/, "")).filter((s) => !/\s/.test(s) && !s.includes("://") && !s.includes("*") && (s.includes("/") || /\.[A-Za-z]{1,5}$/.test(s)));
const testFiles = (dir) => !existsSync(dir) ? [] : readdirSync(dir, { recursive: true, withFileTypes: true }).filter((e) => e.isFile() && !e.parentPath.split("/").includes("node_modules") && (e.name.includes(".test.") || e.name.startsWith("test_"))).map((e) => `${e.parentPath}/${e.name}`);

function check(args) {
  const files = args.length ? args : [...cards("CARD.md"), ...cards("brief.md")];
  const register = ["plan/02-decision-register.md", "plan/conflicts.md"].map((p) => (existsSync(p) ? read(p) : "")).join("\n");
  const corpus = ["scripts/test", "tests", "apps", "packages", "mobile"].flatMap(testFiles).map(read).join("\n");
  const bad = [];
  for (const f of files) {
    if (!existsSync(f)) { bad.push(`${f}: card not found`); continue; }
    const text = read(f), max = f.endsWith("brief.md") ? 60 : 30, body = prose(text);
    if (lines(text).length > max) bad.push(`${f}: ${lines(text).length} lines, more than ${max}`);
    for (const p of pathsOf(body)) if (!existsSync(p)) bad.push(`${f}: path does not exist: ${p}`);
    for (const l of body) for (const t of /\bTests?:(.*)$/.exec(l)?.[1].matchAll(/"([^"]+)"/g) ?? []) if (!corpus.includes(t[1])) bad.push(`${f}: no test named "${t[1]}"`);
    for (const id of new Set(body.join("\n").match(/\b[DC]-\d{3,}\b/g) ?? [])) if (!new RegExp(`\\b${id}\\b`).test(register)) bad.push(`${f}: unknown ${id}`);
  }
  bad.forEach((b) => console.error(b));
  process.exit(bad.length ? 1 : 0);
}

// R68 (N2): a path a card names, from the root, when it lies inside the root once ".." is resolved; else null, which names no file:
// git fails on a path outside the repository (/dev/null, ../x.md), so such a path is not checked, as before round 5.
const inRoot = (p) => { const r = relative(process.cwd(), resolve(p)); return r === ".." || r.startsWith("../") ? null : r; };
// R67 (N1): the boundary commits of a shallow clone, which the file `rev-parse --git-path shallow` names; none in a full clone.
const boundaries = () => { const f = git("rev-parse", "--git-path", "shallow").replace(/\n$/, ""); return new Set(existsSync(f) ? read(f).split("\n").filter(Boolean) : []); };
// R28: a card is stale when a commit that is not in the history of the card's last commit touches one of its files.
function stale() {
  const bad = [];
  let cut = null;  // read at the first card that has a commit
  for (const card of cards("CARD.md")) {
    // R65 (M7): log.follow and i18n.logOutputEncoding must not change which commit is read, or how it is printed.
    const at = git("log", "-1", "--no-follow", "--encoding=UTF-8", "--format=%H", "--", card).trim();
    if (!at) continue;
    // R67: a boundary commit seems to add every file it holds, so it may stand for an older last commit: the card is refused.
    if ((cut ??= boundaries()).has(at)) { bad.push(`${card}: its last commit ${at.slice(0, 12)} is a boundary of this shallow clone, so its real last commit may be older: fetch more history (git fetch --deepen=<n>, or git fetch --unshallow)`); continue; }
    for (const p of pathsOf(prose(read(card)))) { const q = inRoot(p); if (existsSync(q) && git("rev-list", "-1", `${at}..HEAD`, "--", q).trim()) bad.push(`${card}: older than ${p}`); }
  }
  bad.forEach((b) => console.error(b));
  process.exit(bad.length ? 1 : 0);
}

// R15, R30: the committed images (HEAD's tree, read with -z so no name is quoted), each dated by its last commit.
function preview() {
  const shots = git("ls-tree", "-r", "-z", "--name-only", "HEAD", "--", "previews/").split("\0").filter((p) => /\.(png|jpe?g|gif|webp)$/i.test(p))
    .map((p) => { const [t, day] = git("log", "-1", "--no-follow", "--encoding=UTF-8", "--format=%ct %cs", "--", p).trim().split(" "); return { p, t: +t, day }; })
    .sort((a, b) => b.t - a.t || a.p.localeCompare(b.p)).slice(0, 12)
    .map(({ p, day }) => `- ${p} (pocket ${p.split("/").length > 2 ? p.split("/")[1] : "-"}, ${day})`);
  const builds = existsSync("previews/builds.csv") ? csv("previews/builds.csv").sort((a, b) => b.date.localeCompare(a.date)) : [];
  const b = builds[0];
  writeFileSync("PREVIEW.md", ["# Preview", "", "## Newest screens", "", ...(shots.length ? shots : ["none yet"]), "", "## Newest demo build", "", b ? `${b.date} · ${b.phase} · ${b.path_or_link}` : "none yet", ""].join("\n"));
  console.log(`PREVIEW.md: ${shots.length} screens`);
}

const commands = { map, index, stale, preview }, [cmd, ...rest] = process.argv.slice(2);
if (cmd === "check") check(rest);
else if (rest.length || !Object.hasOwn(commands, cmd)) usage(); // R31: never a name from the prototype
else commands[cmd]();
