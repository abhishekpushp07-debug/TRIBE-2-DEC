// SKETCH (untested, for measuring the simplify proposal): the one planted-defect runner for every pocket, replacing the
// four copies of evidence/*/mutations.py. A pocket keeps only its data: evidence/<id>/mutations.json, a list of
// { "file", "name", "old", "new" } (old must occur exactly once in file). Each defect is planted alone in a throwaway
// checkout, the whole test command runs, the file is restored. A defect is caught when a test fails.
//   git worktree add --detach <dir> <commit>; node scripts/mutate.mjs <dir> <id> -- <test command...> > evidence/<id>/mutations.txt
import { spawnSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const [dir, id, sep, ...command] = process.argv.slice(2);
if (!dir || !id || sep !== "--" || !command.length) {
  process.stderr.write("usage: node scripts/mutate.mjs <throwaway checkout> <pocket id> -- <test command...>\n");
  process.exit(2);
}
const run = () => {
  const out = spawnSync(command[0], command.slice(1), { cwd: dir, encoding: "utf8", maxBuffer: 2 ** 30 }).stdout;
  const n = (k) => Number(out.match(new RegExp(`^ℹ ${k} (\\d+)$`, "m"))?.[1] ?? -1);
  return { pass: n("pass"), fail: n("fail"), failing: [...out.matchAll(/^✖ (.+?) \(\d[\d.]*m?s\)$/gm)].map((m) => m[1].slice(0, 48)) };
};
const defects = JSON.parse(readFileSync(join(dir, "evidence", id, "mutations.json"), "utf8"));
const lines = defects.map(({ file, name, old, new: planted }) => {
  const path = join(dir, file);
  const text = readFileSync(path, "utf8");
  if (text.split(old).length !== 2) throw new Error(`not found once in ${file}: ${name}`);
  writeFileSync(path, text.replace(old, () => planted));
  try {
    const r = run();
    return `${r.fail > 0 ? "CAUGHT  " : "SURVIVED"} pass ${r.pass} fail ${r.fail}  ${file}: ${name}  <- ${r.failing.join("; ")}`;
  } finally {
    writeFileSync(path, text);
  }
});
const restored = run();
const caught = lines.filter((l) => l.startsWith("CAUGHT")).length;
console.log([`# ${id} planted defects: ${caught} of ${defects.length} caught, each alone, \`${command.join(" ")}\` run whole, then restored.`,
  ...lines, `restored: pass ${restored.pass} fail ${restored.fail}`].join("\n"));
process.exitCode = caught === defects.length && restored.fail === 0 ? 0 : 1;
