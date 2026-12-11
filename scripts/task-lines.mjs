// P001-A.CRUCIAL X5 (R4, R7; D-208, D-210): the one reader of task lines. scripts/crucial.mjs imports it; scripts/budget.py
// runs it:
//   node scripts/task-lines.mjs <tasks file>…   one JSON line per task line: { id, done, tags }
// A task line is "- [ ] " (or "[x]", "[X]"), maybe after spaces or tabs, then its id: T, digits, then lower-case letters (T7a).
// A line ends at LF only (X15): a lone CR, U+2028 or U+2029 inside it is part of it. Its tags are the bracket words right after
// the id, up to the first other word (any white space, those three included, separates words); a word may hold several groups
// ([P][head]).
// tags lists the builder tags among them, in their order. Exit 2 on a usage error or a file it cannot read.
import { readFileSync, realpathSync } from "node:fs";
import { fileURLToPath } from "node:url";

export const TAGS = ["[head]", "[head-band]", "[hands]", "[overview]"];

// The task line in row, or null: { id, done, rest (the text after the id), tags }. A \r at its end stays in rest, where it
// separates words like any white space.
export function taskLine(row) {
  const m = /^[ \t]*- \[([ xX])\] (T\d+[a-z]*)([^]*)$/.exec(row);
  if (!m) return null;
  const groups = [];
  for (const w of m[3].split(/\s+/).filter(Boolean)) {
    if (!/^(\[[^\]]*\])+$/.test(w)) break;
    groups.push(...w.match(/\[[^\]]*\]/g));
  }
  return { id: m[2], done: m[1] !== " ", rest: m[3], tags: groups.filter((g) => TAGS.includes(g)) };
}

// Run as a script (not imported): the same check node 22 and node 24 both answer.
if (process.argv[1] && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))) {
  const files = process.argv.slice(2);
  if (!files.length) { console.error("usage: node scripts/task-lines.mjs <tasks file>…"); process.exit(2); }
  const out = [];
  for (const file of files) {
    let text;
    try { text = readFileSync(file, "utf8"); } catch (e) { console.error(`${file}: ${e.code}`); process.exit(2); }
    for (const row of text.split("\n")) {
      const t = taskLine(row);
      if (t) out.push(JSON.stringify({ id: t.id, done: t.done, tags: t.tags }));
    }
  }
  process.stdout.write(out.map((l) => `${l}\n`).join(""));
}
