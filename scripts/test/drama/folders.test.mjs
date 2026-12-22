// VD-103.05: a red test cannot hide in a new folder. `npm test` finds folders by itself below every place that holds tests, and
// a test in any other place, or one that the pipeline would not run, is named here.
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, matchesGlob } from "node:path";
import { test } from "node:test";
import { ROOT, read } from "./tree.ts";

test("VD-103.05 npm test names a failing test in a new folder of the API, the worker, a package, the builders and the contract", (t) => {
  const dir = mkdtempSync(join(tmpdir(), "folders-"));
  t.after(() => {
    rmSync(dir, { recursive: true, force: true });
  });
  for (const file of ["package.json", "Makefile"]) cpSync(join(ROOT, file), join(dir, file));
  const planted = [
    "apps/api/test/newer/deep/a.test.mjs",
    "apps/worker/test/newer/b.test.mjs",
    "packages/brand-new/test/newer/c.test.mjs",
    "scripts/test/builders/newer/d.test.mjs",
    "packages/contracts/test/newer/e.test.mjs",
  ];
  for (const path of planted) {
    mkdirSync(dirname(join(dir, path)), { recursive: true });
    const text = `import { test } from "node:test";\ntest("planted ${path}", () => { throw new Error("red"); });\n`;
    writeFileSync(join(dir, path), text);
  }
  execFileSync("git", ["init", "-q"], { cwd: dir });
  /** @type {NodeJS.ProcessEnv} */
  const env = { ...process.env, MAKEFLAGS: "", MAKELEVEL: "", NODE_TEST_CONTEXT: undefined };
  const r = spawnSync("npm", ["test"], { cwd: dir, env, encoding: "utf8" });
  assert.notEqual(r.status, 0);
  const log = readFileSync(join(dir, ".run/test-output.log"), "utf8");
  const [, ...failed] = log.split(/^✖ failing tests:$/mu);
  const named = planted.filter((path) => failed.join("").includes(`✖ planted ${path} (`));
  assert.deepEqual(named, planted);
});

/** The patterns of every `node --test` in these npm scripts. @param {string[]} layers */
function patterns(layers) {
  const lines = read("package.json").split("\n");
  const all = lines.filter((line) => layers.some((layer) => line.includes(`"${layer}": `)));
  return all
    .join(" ")
    .split(/[\s"']+/u)
    .filter((word) => /\.test\.[\w{},]+$/u.test(word));
}
/** Where the build puts a test that is written in TypeScript. @param {string} path */
const built = (path) =>
  path
    .replace(/^(apps\/[^/]+)\/test\/(.*)\.ts$/u, "$1/dist/test/$2.js")
    .replace(/^(packages\/[^/]+)\/src\/(.*)\.ts$/u, "$1/dist/$2.js");
/** Tests that `npm test`, the pipeline or both leave out, each with its reason. A new folder does not get here by itself. */
const ELSEWHERE = {
  "scripts/test/*.test.mjs": "npm run test:harness; in npm test, not in the pipeline",
  "scripts/test/lint/*.test.mjs": "the tests of the lint rules themselves; run by hand",
  "scripts/test/pg/p001-pg-restart.test.mjs": "starts clusters as root for over 100 s; run by hand",
  "scripts/test/s4/*.test.mjs": "the capture tool of P001; run by hand, 3 of its 50 tests are red",
};
/** Files that the lint rules are tried on. They are not tests. */
const PLANTED = "scripts/test/lint/planted/";

test("VD-103.05 every test file of the tree is run by npm test and by the pipeline, or has its reason here", () => {
  const args = ["ls-files", "-z", "--cached", "--others", "--exclude-standard"];
  const files = execFileSync("git", args, { cwd: ROOT, encoding: "utf8" })
    .split("\0")
    .filter((path) => /^(?:apps|db|packages|scripts)\/.*\.test\.(?:mjs|ts)$/u.test(path))
    .filter((path) => !path.startsWith(PLANTED));
  assert.ok(files.length > 100, "the tree was not read");
  const pipeline = [...read(".github/workflows/check.yml").matchAll(/npm run -s (test:[\w-]+)/gu)];
  const layers = {
    "npm test": ["test:api", "test:db", "test:worker", "test:api-unit"],
    "the pipeline": pipeline.map(([, name = ""]) => name),
  };
  for (const [who, names] of Object.entries(layers)) {
    const run = [...patterns(names), ...Object.keys(ELSEWHERE)];
    const hidden = files.filter((path) => !run.some((glob) => matchesGlob(built(path), glob)));
    assert.deepEqual(hidden, [], `${who} does not run these`);
  }
});
