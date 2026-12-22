import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";

const app = new URL("../app/src/main/kotlin/dev/tribe/app/", import.meta.url);
const owner = await readFile(new URL("TribeApplication.kt", app), "utf8");

test("P006 quality starts once per process without authorizing unmeasured effects", () => {
  assert.ok(owner.includes("internal val quality = QualitySession()"));
  assert.equal(owner.match(/quality\.start\(/gu)?.length, 1);
  assert.match(
    owner,
    /super\.onCreate\(\)\s+quality\.start\(FrameProof\(\)\) \{ phoneSignals\(this\) \}/u,
  );
});

test("P006 display hints are local, optional and do not start any watchers", async () => {
  const read = async (/** @type {string} */ name) =>
    readFile(new URL("design/" + name + ".kt", app), "utf8").catch((/** @type {unknown} */ e) => {
      if (e instanceof Error && "code" in e && e.code === "ENOENT") return "";
      throw e;
    });
  const signals = await read("PhoneSignals");
  const policy = await read("QualitySession");
  assert.ok(signals.includes("Build.VERSION.SDK_INT"));
  assert.ok(signals.includes("isLowRamDevice"));
  assert.ok(signals.includes("Display.DEFAULT_DISPLAY"));
  assert.ok(signals.includes("refreshRate"));
  assert.ok(policy.includes("displayOption"));
  assert.doesNotMatch(
    signals + policy,
    /register|SharedPreferences|java\.io|android\.net|Build\.MODEL|Build\.FINGERPRINT|Settings\.|Log\./u,
  );
});
