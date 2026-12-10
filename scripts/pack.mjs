// R9, R10, R65 (P001-A.GP-tools): build one context pack from a JSON job. Usage: node scripts/pack.mjs <job.json> <out.md>
import { readFileSync, writeFileSync } from "node:fs";
import { spawnGit } from "./hardened-git.mjs";

const CAP = 25000;
const fail = (msg) => { console.error(`pack: ${msg}`); process.exit(2); };
const read = (path) => { try { return readFileSync(path, "utf8"); } catch { return fail(`cannot read ${path}`); } };
const cut = (ls, from, stop) => { let to = from + 1; while (to < ls.length && !stop(ls[to])) to++; return ls.slice(from, to).join("\n").trimEnd(); };

const rule = (ls, n) => {
  const i = ls.findIndex((l) => l.startsWith(`**Rule ${n} ·`));
  return i < 0 ? fail(`unknown rule ${n}`) : cut(ls, i, (l) => l.startsWith("**Rule ") || l.startsWith("#") || l === "---");
};
const detail = (ls, n) => {
  const head = new RegExp(`^(#+) ${String(n).replaceAll(".", "\\.")}\\.?(\\s|$)`);
  const i = ls.findIndex((l) => head.test(l));
  if (i < 0) return fail(`missing detail section ${n}`);
  const level = ls[i].match(/^#+/)[0].length;
  return cut(ls, i, (l) => /^#+ /.test(l) && l.match(/^#+/)[0].length <= level);
};
const excerpt = ({ path, lines: range }) => {
  const [, a, b] = /^(\d+)-(\d+)$/.exec(range ?? "") ?? [];
  const ls = read(path).split("\n");
  if (!a || +a < 1 || +a > +b || +b > ls.length - (ls.at(-1) === "" ? 1 : 0)) fail(`bad line range ${range} for ${path}`);
  return `## ${path} ${range}\n${ls.slice(a - 1, b).join("\n")}`;
};
// "<rev>..<rev>" or "<rev>..<rev> -- <path> …"; no argument may start with "-" (it would be an option).
const DIFF = /^(\S+\.\.\S+)(?: -- (\S+(?: \S+)*))?$/;
// R45: attributes (a diff driver, a funcname, -diff, a textconv) and the repository's own settings must not change the bytes:
// every file is diffed as text, with no textconv, and fixed blank-line, path-quoting and abbreviation output. The hardened
// runner (R48) adds no attributes file, no hook, no fsmonitor and no replaced object. R65 (M7): attributes come from HEAD's
// .gitattributes, not the worktree's, and the algorithm, indent heuristic, relative paths and submodule output are fixed.
const GIT = ["--attr-source=HEAD", "-c", "diff.suppressBlankEmpty=false", "-c", "core.quotePath=true", "-c", "core.abbrev=12",
  "-c", "color.ui=never", "diff", "--no-ext-diff", "--no-color", "--text", "--no-textconv", "--src-prefix=a/", "--dst-prefix=b/", "-U3", "--inter-hunk-context=0", "--no-renames", "-O/dev/null",
  "--diff-algorithm=myers", "--indent-heuristic", "--no-relative", "--ignore-submodules=none", "--submodule=short"];
// user and system git settings must not change the bytes (R39); git sees only PATH, LC_ALL=C and the runner's five variables
// (R48, R52), so no other GIT_* variable (GIT_DIFF_OPTS, GIT_CONFIG_COUNT, GIT_CONFIG_PARAMETERS) and no locale reaches it (R45)
const ENV = { ...(process.env.PATH === undefined ? {} : { PATH: process.env.PATH }), LC_ALL: "C" };
const gitDiff = (arg) => {
  const m = typeof arg === "string" ? DIFF.exec(arg) : null;
  const args = m && [m[1], ...(m[2]?.split(" ") ?? [])];
  if (!args || args.some((a) => a.startsWith("-"))) fail(`bad diff ${JSON.stringify(arg)}: want <rev>..<rev> [-- <path> …]`);
  const r = spawnGit([...GIT, args[0], "--", ...args.slice(1)], { env: ENV });
  return r.status === 0 ? r.stdout : fail(`git diff ${arg} failed`);
};

const args = process.argv.slice(2);
if (args.length !== 2 || !args[0] || !args[1]) fail("usage: pack.mjs <job.json> <out.md>");
const [jobPath, outPath] = args;
let job;
try { job = JSON.parse(read(jobPath)); } catch { fail(`${jobPath} is not JSON`); }
const list = (v, ok) => Array.isArray(v) && v.every(ok);
const isStr = (v) => typeof v === "string";
if (typeof job !== "object" || job === null || Array.isArray(job)) fail("the job must be an object");
if (typeof job.task !== "string" || job.task === "") fail("the job needs a task");
const shape = {
  rules: [(v) => list(v, (n) => Number.isInteger(n) && n > 0), "an array of positive integers"],
  detail: [(v) => Array.isArray(v), "an array"],
  cards: [(v) => list(v, isStr), "an array of strings"],
  files: [(v) => list(v, (f) => typeof f === "object" && f !== null && isStr(f.path) && isStr(f.lines)), "an array of {path, lines}"],
  diff: [isStr, "a string"], tests: [isStr, "a string"], lens: [isStr, "a string"],
};
for (const [key, [ok, want]] of Object.entries(shape)) if (key in job && !ok(job[key])) fail(`${key} must be ${want}`);
// a detail item is a literal section number, never a pattern (R39)
for (const n of job.detail ?? []) if (typeof n !== "string" || !/^\d+(\.\d+)*$/.test(n)) fail(`detail item ${JSON.stringify(n)} must be a section number like "2" or "1.1"`);

const parts = [];
const add = (name, body) => body && parts.push([name, body.trimEnd()]);
if (job.rules) { const ls = read("GODS-PLAN.md").split("\n"); add("rules", job.rules.map((n) => rule(ls, n)).join("\n\n")); }
if (job.detail) { const ls = read("docs/CLAUDE-DETAIL.md").split("\n"); add("detail", job.detail.map((n) => detail(ls, n)).join("\n\n")); }
if (job.cards) add("cards", job.cards.map((p) => `## ${p}\n${read(p)}`).join("\n\n"));
add("task", job.task);
if (job.files) add("files", job.files.map(excerpt).join("\n\n"));
if (job.diff !== undefined) add("diff", gitDiff(job.diff));
if (job.tests) add("tests", read(job.tests));
add("lens", job.lens);

const text = parts.map(([name, body]) => `# ${name}\n${body}\n`).join("\n");
const tokens = (s) => Math.ceil(Buffer.byteLength(s) / 3);
const total = tokens(text);
if (total > CAP) {
  for (const [name, body] of parts) console.error(`${name}: ${tokens(body)}`);
  fail(`${total} tokens is over ${CAP}; not written`);
}
writeFileSync(outPath, text);
console.log(`${outPath}: ${total} tokens`);
