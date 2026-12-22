import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { promisify } from "node:util";

const run = promisify(execFile);
const makefile = await readFile(new URL("../../../Makefile", import.meta.url), "utf8");
const filters =
  ":app:testDebugUnitTest --tests dev.tribe.app.glass.ContrastTest --tests dev.tribe.app.glass.DirectionTest";

// Omit every unrelated prerequisite in this temporary tree. There is no real wrapper or gate here.
/** @param {string[]} args @param {number} status */
async function fixture(args, status) {
  const dir = await mkdtemp(join(tmpdir(), "tribe-contrast-"));
  try {
    const app = join(dir, "apps/android");
    await mkdir(app, { recursive: true });
    await mkdir(join(dir, "scripts"));
    await writeFile(join(dir, "Makefile"), makefile);
    await writeFile(join(dir, "android-contrast"), "");
    await writeFile(join(dir, "scripts/gate.mjs"), 'console.log("gate")');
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

test("P006 standalone contrast runs only the two named Android checks", async () => {
  assert.match(makefile, /^android-contrast:/mu);
  const { stdout } = await fixture(["android-contrast"], 0);
  assert.equal(stdout, filters + "\n");
});

test("P006 root verification waits for the gate and propagates contrast failure", async () => {
  const steps = /^verify: (.+)$/mu.exec(makefile)?.[1]?.split(/\s+/u) ?? [];
  assert.ok(steps.includes("gate"));
  assert.equal(steps[steps.indexOf("gate") + 1], "android-contrast");
  const omit = steps.filter((t) => t !== "gate" && t !== "android-contrast").map((t) => "-o" + t);
  const args = ["-k", "-j2", ...omit, "verify"];
  const expected = "gate\n" + filters + "\n";
  await assert.rejects(fixture(args, 7), { code: 2, stdout: expected });
  const { stdout } = await fixture(args, 0);
  assert.equal(stdout, expected + "verify: OK\n");
});
