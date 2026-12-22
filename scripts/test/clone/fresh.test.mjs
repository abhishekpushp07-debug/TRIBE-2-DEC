// VD-101.02: what a new machine does with this repository: clone, install, build. The modules of the old Expo app are absent, and
// the backend builds without them. It reads the npm registry and takes a minute or more, so no layer runs it:
//   node --test scripts/test/clone/fresh.test.mjs
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { loadavg, tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

const ROOT = join(import.meta.dirname, "..", "..", "..");

test("VD-101.02 a new clone, npm ci and npm run build end with 0 while mobile/node_modules is absent", (t) => {
  const dir = mkdtempSync(join(tmpdir(), "fresh-"));
  t.after(() => {
    rmSync(dir, { recursive: true, force: true });
  });
  execFileSync("git", ["clone", "-q", ROOT, dir]);
  /** @param {string[]} args */
  const npm = (...args) => {
    const start = performance.now();
    const r = spawnSync("npm", args, { cwd: dir, encoding: "utf8" });
    assert.equal(r.status, 0, `npm ${args.join(" ")}: ${r.stdout}${r.stderr}`.slice(-900));
    return { said: r.stdout, seconds: Math.round((performance.now() - start) / 1000) };
  };
  const install = npm("ci", "--no-audit", "--no-fund");
  const build = npm("run", "build");
  assert.equal(existsSync(join(dir, "mobile/node_modules")), false);
  assert.match(build.said, /^build: mobile\/ is left out, its modules are not installed$/mu);
  const made = ["apps/api/dist/src/main.js", "apps/worker/dist/src/main.js"];
  assert.deepEqual(
    made.filter((file) => !existsSync(join(dir, file))),
    [],
  );
  const load = loadavg()[0]?.toFixed(1);
  const evidence = { install: install.seconds, build: build.seconds, load };
  console.log(JSON.stringify({ evidence: "a new clone, in seconds", ...evidence }));
});
