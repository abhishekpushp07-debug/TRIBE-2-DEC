// VD-516.14: the command that scores the filter on comments which people marked.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";

const SHEET = "tests/drama/comments-marked.tsv";
const folder = mkdtempSync(join(tmpdir(), "score-"));
after(() => {
  rmSync(folder, { recursive: true });
});
/** The command on a sheet: how it ended, and its lines. @param {string} sheet */
function score(sheet) {
  const run = spawnSync(process.execPath, ["scripts/drama/filter-score.ts", sheet], {
    encoding: "utf8",
  });
  return { status: run.status, lines: run.stdout.trim().split("\n"), problem: run.stderr };
}
/** @param {string} name @param {string} text */
function written(name, text) {
  const file = join(folder, name);
  writeFileSync(file, text);
  return file;
}

test("one command scores 400 marked comments and tells both shares for each kind of writing", () => {
  const { status, lines, problem } = score(SHEET);
  assert.equal(status, 0, problem);
  /** @type {{ writing: string; bad: number; caught: number; clean: number; held: number }[]} */
  const shares = lines.slice(0, 4).map((line) => JSON.parse(line));
  console.log(JSON.stringify({ evidence: "VD-516.14", shares }));
  assert.deepEqual(
    shares.map(({ writing, bad, clean }) => [writing, bad, clean]),
    [
      ["roman", 70, 70],
      ["hindi", 70, 70],
      ["english", 60, 60],
      ["all", 200, 200],
    ],
  );
});

test("a filter that misses too much, holds too much, or gets a sheet of another shape fails", () => {
  const good = readFileSync(SHEET, "utf8");
  const turned = good.replace(/^(bad|clean)/gmu, (mark) => (mark === "bad" ? "clean" : "bad"));
  assert.equal(score(written("turned.tsv", turned)).status, 1);
  const loud = `${good}${"clean\troman\tKutta ghar aaya\n".repeat(12)}`;
  assert.equal(score(written("loud.tsv", loud)).status, 1, "6 of 100 clean ones held");
  const broken = score(written("broken.tsv", `${good}maybe\troman\tKya baat\n`));
  assert.equal(broken.status, 2);
  assert.match(broken.problem, /line 401/u);
  assert.doesNotMatch(broken.problem, /Kya baat/u, "the text is not told");
});
