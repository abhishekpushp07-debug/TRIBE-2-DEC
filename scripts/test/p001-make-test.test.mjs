// @ts-check
// P001-A.B R8: `make test` runs every layer, even after one failed, keeps the whole output in .run/test-output.log, and fails
// when any layer failed. Each test copies the real Makefile into a throwaway git repository whose stub package.json defines
// the five layers: each prints its name on stderr and a test summary line on stdout, and exits with the code the test chooses.
// No real layer, build, network or database is reached.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { copyFileSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const MAKEFILE = join(import.meta.dirname, "..", "..", "Makefile");
// The layers of the test recipe, sorted: they run at the same time, so their order in the log is their order of ending.
const LAYERS = ["api-integration", "api-unit", "harness", "mobile-unit", "worker"];
// No variable of git, of the test runner or of a make that runs this suite reaches the copy; npm looks for no update.
const env = {
  ...Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^(GIT_|NODE_TEST_CONTEXT$|MAKEFLAGS$|MFLAGS$|MAKELEVEL$)/.test(k))),
  npm_config_update_notifier: "false",
};

/** Runs `make -s test` in a throwaway copy where the layer `failing`, if any, exits 1. Returns make's exit code and the
 * layers that .run/test-output.log shows. @param {string} [failing] @param {string} [body] what a layer does first */
function makeTest(failing, body = "") {
  const dir = mkdtempSync(join(tmpdir(), "p001-make-test-"));
  try {
    assert.equal(spawnSync("git", ["init", "-q"], { cwd: dir, env }).status, 0, "git init");
    copyFileSync(MAKEFILE, join(dir, "Makefile"));
    const scripts = Object.fromEntries(LAYERS.map((l) =>
      [`test:${l}`, `node -e "${body.replaceAll("LAYER", l)}console.error('layer ${l}'); console.log('ℹ tests 1'); process.exit(${l === failing ? 1 : 0})"`]));
    writeFileSync(join(dir, "package.json"), JSON.stringify({ name: "stub", private: true, scripts }));
    const r = spawnSync("make", ["-s", "test"], { cwd: dir, env, encoding: "utf8", timeout: 60_000 });
    const log = join(dir, ".run", "test-output.log"), text = existsSync(log) ? readFileSync(log, "utf8") : "";
    return { status: r.status, layers: [...text.matchAll(/^layer (\S+)$/gm)].map((m) => m[1]).sort() };
  } finally { rmSync(dir, { recursive: true, force: true }); }
}

test("R8 make test runs every layer after a failing one, keeps the whole output in .run/test-output.log and exits non-zero", () => {
  // Each layer fails in turn; make exits 2 when a recipe failed.
  for (const l of LAYERS) assert.deepEqual(makeTest(l), { status: 2, layers: LAYERS }, `test:${l} fails`);
});

test("R8 make test exits 0 when every layer passes", () => {
  assert.deepEqual(makeTest(), { status: 0, layers: LAYERS });
});

test("VD-103 the layers run at the same time: two that wait for each other both end", () => {
  const meet = "const fs = require('node:fs'); fs.writeFileSync('LAYER.on', ''); const other = { harness: 'worker', worker: 'harness' }['LAYER'];"
    + " const end = Date.now() + 9000; while (other && !fs.existsSync(other + '.on')) if (Date.now() > end) process.exit(1); ";
  assert.deepEqual(makeTest(undefined, meet), { status: 0, layers: LAYERS });
});

test("VD-103 npm test is make test, it runs every folder of tests, and no node --test runs without a timeout", () => {
  const root = join(import.meta.dirname, "..", ".."), mk = readFileSync(MAKEFILE, "utf8");
  /** @type {Record<string, string>} */
  const scripts = JSON.parse(readFileSync(join(root, "package.json"), "utf8")).scripts, all = Object.values(scripts).join("\n");
  assert.equal(scripts.test, "make -s test");
  for (const l of LAYERS) assert.ok(scripts[`test:${l}`], `test:${l}`);
  // VD-103.05: scripts/test/drama/folders.test.mjs plants a red test in a new folder and compares these with every file of the tree.
  for (const p of ["apps/api/{dist/test,test}/**/*.test.{js,mjs}", "apps/worker/{dist/test,test}/**/*.test.{js,mjs}", "packages/*/{scripts,test}/**/*.test.mjs", "scripts/test/{builders,drama}/**/*.test.mjs", "db/test/**/*.test.mjs"])
    assert.ok(all.includes(` '${p}'`), `no layer runs ${p}`);
  const runs = `${all}\n${mk}\n${readFileSync(join(root, "scripts/suite.mjs"), "utf8")}`.match(/(node|"--test",).*--test\b.*/g) ?? [];
  assert.ok(runs.length >= 4);
  for (const l of runs) for (const c of l.split("&&")) if (/--test(\s|")/.test(c)) assert.match(c, /--test-timeout=\d+/);
});

test("VD-103 make verify runs no Android build", () => {
  const dir = mkdtempSync(join(tmpdir(), "p001-make-test-"));
  try {
    copyFileSync(MAKEFILE, join(dir, "Makefile"));
    writeFileSync(join(dir, "lint.mk"), "lint:\n\t@true\n");
    const r = spawnSync("make", ["-n", "-k", "verify"], { cwd: dir, env, encoding: "utf8" });
    // Every step is printed, the last one too (the test recipe really runs its pipe, and here its grep finds nothing).
    for (const step of [/node scripts\/gate\.mjs check/, /npm run -s contract:check/]) assert.match(r.stdout, step);
    assert.doesNotMatch(r.stdout, /gradlew/);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
