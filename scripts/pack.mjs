// R9, R10 (P001-A.GP-tools): build one context pack from a JSON job. Usage: node scripts/pack.mjs <job.json> <out.md>
import { readFileSync, writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";

const CAP = 25000;
const fail = (msg) => { console.error(`pack: ${msg}`); process.exit(2); };
const read = (path) => { try { return readFileSync(path, "utf8"); } catch { return fail(`cannot read ${path}`); } };
const lines = (path) => read(path).split("\n");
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
  const ls = lines(path);
  if (!a || +a < 1 || +a > +b || +b > ls.length - (ls.at(-1) === "" ? 1 : 0)) fail(`bad line range ${range} for ${path}`);
  return `## ${path} ${range}\n${ls.slice(a - 1, b).join("\n")}`;
};
const gitDiff = (range) => {
  const r = spawnSync("git", ["diff", range], { encoding: "utf8", maxBuffer: 1 << 28 });
  return r.status === 0 ? r.stdout.trimEnd() : fail(`git diff ${range} failed`);
};

const [jobPath, outPath] = process.argv.slice(2);
if (!jobPath || !outPath) fail("usage: pack.mjs <job.json> <out.md>");
let job;
try { job = JSON.parse(read(jobPath)); } catch { fail(`${jobPath} is not JSON`); }
if (typeof job.task !== "string") fail("the job needs a task");

const parts = [];
const add = (name, body) => { if (body) parts.push([name, body.trimEnd()]); };
if (job.rules) { const ls = lines("GODS-PLAN.md"); add("rules", job.rules.map((n) => rule(ls, n)).join("\n\n")); }
if (job.detail) { const ls = lines("docs/CLAUDE-DETAIL.md"); add("detail", job.detail.map((n) => detail(ls, n)).join("\n\n")); }
if (job.cards) add("cards", job.cards.map((p) => `## ${p}\n${read(p)}`).join("\n\n"));
add("task", job.task);
if (job.files) add("files", job.files.map(excerpt).join("\n\n"));
if (job.diff) add("diff", gitDiff(job.diff));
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
