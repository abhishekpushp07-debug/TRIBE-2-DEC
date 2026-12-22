import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";

const shell = new URL("../app/src/main/kotlin/dev/tribe/app/shell/", import.meta.url);
test("P006 query records use evictable app storage and their own Keystore alias", async () => {
  const phone = await readFile(new URL("PhoneStore.kt", shell), "utf8");
  assert.match(phone, /context\.cacheDir/u);
  assert.match(phone, /"tribe\.queries\.v1"/u);
  assert.match(phone, /"tribe\.phone\.v1"/u);
});

test("P006 a switch invalidates the active account before clearing its disk data", async () => {
  const routes = await readFile(new URL("SessionRoutes.kt", shell), "utf8");
  const invalidate = routes.indexOf("session = null");
  assert.ok(invalidate >= 0);
  assert.ok(routes.indexOf("queries.clear()") > invalidate);
  assert.match(routes, /personal: Boolean = false/u);
});

test("P006 binds one session owner to the app across activity recreation", async () => {
  const manifest = await readFile(
    new URL("../app/src/main/AndroidManifest.xml", import.meta.url),
    "utf8",
  );
  assert.match(manifest, /android:name="\.TribeApplication"/u);
  const owner = await readFile(new URL("../TribeApplication.kt", shell), "utf8");
  assert.match(owner, /val sessions by lazy/u);
  assert.match(owner, /SessionRoutes\(PhoneStore\.queryFiles\(this\)/u);
});
