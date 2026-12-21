import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";

const root = new URL("../app/src/main/kotlin/dev/tribe/app/", import.meta.url);

test("P006 the app drops the personal login off the UI thread without deleting the phone", async () => {
  const owner = await readFile(new URL("TribeApplication.kt", root), "utf8");
  assert.match(owner, /withContext\(Dispatchers\.IO\)/u);
  assert.match(owner, /PhoneStore\.update\([^)]*\) \{ it\.signOut\(\) \}/u);
  const record = await readFile(new URL("shell/PhoneRecord.kt", root), "utf8");
  assert.match(record, /if \(login == null\) this else PhoneRecord\(secret, numbers, null\)/u);
});

test("P006 the identity verifier has no production default and precedes session activation", async () => {
  const source = await readFile(new URL("shell/SessionRoutes.kt", root), "utf8");
  assert.match(source, /verify: suspend \(\) -> String\?,?\s*\)/u);
  const check = source.indexOf("verify()");
  assert.ok(check > source.indexOf("reset(keepLink = true)"));
  assert.ok(source.indexOf("session = Session(") > check);
});
