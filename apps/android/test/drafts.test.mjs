import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";

const root = new URL("../app/src/main/kotlin/dev/tribe/app/", import.meta.url);

test("P006 the app invalidates the old account before clearing its drafts", async () => {
  const routes = await readFile(new URL("shell/SessionRoutes.kt", root), "utf8");
  const revoke = routes.indexOf("session = null");
  assert.ok(revoke >= 0 && routes.indexOf("drafts.clear()") > revoke);
});

test("P006 reconnect uses the active session work and its own pending draft queue", async () => {
  const routes = await readFile(new URL("shell/SessionRoutes.kt", root), "utf8");
  assert.match(routes, /val uploads = DraftUploads\(drafts, work\)/u);
});

test("P006 unusable upload acknowledgements leave the pending version alone", async () => {
  const queue = await readFile(new URL("shell/DraftUploads.kt", root), "utf8");
  const store = await readFile(new URL("shell/DraftStore.kt", root), "utf8");
  assert.ok(store.includes("require(validVersion(ifMatch))"));
  assert.ok(queue.includes("put(draft)?.takeIf(::validVersion) ?: return@run Upload.WAITING"));
  assert.ok(queue.indexOf("put(draft)") < queue.indexOf("drafts.settle("));
});
