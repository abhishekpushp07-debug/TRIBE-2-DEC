import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { promisify } from "node:util";

const run = promisify(execFile);
const makefile = await readFile(new URL("../../../Makefile", import.meta.url), "utf8");

// The real Makefile with a stub Gradle wrapper in a temporary tree.
/** @param {string[]} args @param {number} status */
async function fixture(args, status) {
  const dir = await mkdtemp(join(tmpdir(), "tribe-contrast-"));
  try {
    const app = join(dir, "apps/android");
    await mkdir(app, { recursive: true });
    await writeFile(join(dir, "Makefile"), makefile);
    await writeFile(join(app, "gradlew"), '#!/bin/sh\necho "$*"\nexit ' + String(status) + "\n", {
      mode: 0o700,
    });
    return await run("make", ["-s", ...args], {
      cwd: dir,
      env: { PATH: process.env.PATH },
      timeout: 10000,
    });
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

test("VD-103 make verify-android runs every Android unit test, contrast included, and fails with them", async () => {
  const { stdout } = await fixture(["verify-android"], 0);
  assert.equal(stdout, ":app:testDebugUnitTest\n");
  await assert.rejects(fixture(["verify-android"], 7), { code: 2 });
});
