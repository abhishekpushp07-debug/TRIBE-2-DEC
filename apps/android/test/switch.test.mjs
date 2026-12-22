import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";

const root = new URL("../app/src/main/kotlin/dev/tribe/app/", import.meta.url);

test("P006 the identity verifier has no production default and precedes session activation", async () => {
  const source = await readFile(new URL("shell/SessionRoutes.kt", root), "utf8");
  assert.match(source, /verify: suspend \(\) -> String\?,?\s*\)/u);
  const check = source.indexOf("verify()");
  assert.ok(check > source.indexOf("reset(keepLink = true)"));
  assert.ok(source.indexOf("session = Session(") > check);
});
