import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";

test("P006 notification routing requires a delivery session and an eligibility check", async () => {
  const source = await readFile(
    new URL("../app/src/main/kotlin/dev/tribe/app/shell/SessionRoutes.kt", import.meta.url),
    "utf8",
  );
  assert.match(
    source,
    /fun notification\(delivered: Session\?, fields: Map<String, String>\): Notice/u,
  );
  assert.match(source, /class Check\(val request: Request\) : Notice/u);
  assert.match(source, /data object Neutral : Notice/u);
});
