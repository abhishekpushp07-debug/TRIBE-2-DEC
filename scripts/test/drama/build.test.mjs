// VD-101.02: a fresh clone has no modules of the old Expo app, and the backend builds without them. The script runs in an empty
// folder with a compiler that only writes down what it was asked for.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { chmodSync, cpSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { ROOT } from "./tree.ts";

test("VD-101.02 npm run build leaves the old app out when its modules are absent, and says so in one line", (t) => {
  const dir = mkdtempSync(join(tmpdir(), "build-"));
  t.after(() => {
    rmSync(dir, { recursive: true, force: true });
  });
  cpSync(join(ROOT, "package.json"), join(dir, "package.json"));
  mkdirSync(join(dir, "node_modules/.bin"), { recursive: true });
  writeFileSync(join(dir, "node_modules/.bin/tsc"), '#!/bin/sh\necho "tsc $*"\n');
  chmodSync(join(dir, "node_modules/.bin/tsc"), 0o755);
  const build = () => {
    const r = spawnSync("npm", ["run", "-s", "build"], { cwd: dir, encoding: "utf8" });
    return { status: r.status, said: r.stdout.trim().split("\n") };
  };
  const without = build();
  assert.equal(without.status, 0);
  assert.equal(without.said.length, 2);
  assert.match(without.said[0] ?? "", /^tsc -b .*apps\/api apps\/worker/u);
  assert.equal(without.said[1], "build: mobile/ is left out, its modules are not installed");
  assert.ok(!without.said.join("").includes("mobile/tsconfig"));

  mkdirSync(join(dir, "mobile/node_modules"), { recursive: true });
  const complete = build();
  assert.match(complete.said.join("\n"), /mobile\/tsconfig\.core\.json/u);
});
