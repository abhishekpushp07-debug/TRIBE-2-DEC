import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";

const source = await readFile(
  new URL("../app/src/main/kotlin/dev/tribe/app/shell/SessionRoutes.kt", import.meta.url),
  "utf8",
);

test("P006 notification routing requires a delivery session and an eligibility check", () => {
  assert.match(
    source,
    /fun notification\(delivered: Session\?, fields: Map<String, String>\): Notice/u,
  );
  assert.match(source, /class Check\(val request: Request\) : Notice/u);
  assert.match(source, /data object Neutral : Notice/u);
});

test("P006 each tap supersedes both deferred and in-flight navigation before validation", () => {
  const discard = source.slice(source.indexOf("private fun discardNavigation()"));
  assert.match(
    discard,
    /^private fun discardNavigation\(\) \{\s*active = null\s*waiting = null\s*\}/u,
  );
  const route = source.slice(source.indexOf("fun request(id: String)"));
  assert.match(route, /^fun request\(id: String\): Request\? \{\s*discardNavigation\(\)/u);
  assert.match(source, /fun notification\(.*\): Notice \{\s*discardNavigation\(\)/u);
});
