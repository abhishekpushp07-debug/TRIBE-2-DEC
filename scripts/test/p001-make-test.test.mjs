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
// Today's order of the layers in the test recipe.
const LAYERS = ["harness", "api-unit", "mobile-unit", "worker", "api-integration"];
// No variable of git, of the test runner or of a make that runs this suite reaches the copy; npm looks for no update.
const env = {
  ...Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^(GIT_|NODE_TEST_CONTEXT$|MAKEFLAGS$|MFLAGS$|MAKELEVEL$)/.test(k))),
  npm_config_update_notifier: "false",
};

/** Runs `make -s test` in a throwaway copy where the layer `failing`, if any, exits 1. Returns make's exit code and the
 * layers that .run/test-output.log shows, in their order. @param {string} [failing] */
function makeTest(failing) {
  const dir = mkdtempSync(join(tmpdir(), "p001-make-test-"));
  try {
    assert.equal(spawnSync("git", ["init", "-q"], { cwd: dir, env }).status, 0, "git init");
    copyFileSync(MAKEFILE, join(dir, "Makefile"));
    const scripts = Object.fromEntries(LAYERS.map((l) =>
      [`test:${l}`, `node -e "console.error('layer ${l}'); console.log('ℹ tests 1'); process.exit(${l === failing ? 1 : 0})"`]));
    writeFileSync(join(dir, "package.json"), JSON.stringify({ name: "stub", private: true, scripts }));
    const r = spawnSync("make", ["-s", "test"], { cwd: dir, env, encoding: "utf8", timeout: 60_000 });
    const log = join(dir, ".run", "test-output.log"), text = existsSync(log) ? readFileSync(log, "utf8") : "";
    return { status: r.status, layers: [...text.matchAll(/^layer (\S+)$/gm)].map((m) => m[1]) };
  } finally { rmSync(dir, { recursive: true, force: true }); }
}

test("R8 make test runs every layer after a failing one, keeps the whole output in .run/test-output.log and exits non-zero", () => {
  // Each layer fails in turn; make exits 2 when a recipe failed.
  for (const l of LAYERS) assert.deepEqual(makeTest(l), { status: 2, layers: LAYERS }, `test:${l} fails`);
});

test("R8 make test exits 0 when every layer passes", () => {
  assert.deepEqual(makeTest(), { status: 0, layers: LAYERS });
});
