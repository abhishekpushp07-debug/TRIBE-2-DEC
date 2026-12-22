import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";

const root = new URL("../app/src/main/kotlin/dev/tribe/app/", import.meta.url);

test("P006 draft storage has its own disposable AndroidKeyStore key and no backup", async () => {
  const file = await readFile(new URL("shell/PhoneStore.kt", root), "utf8");
  assert.match(file, /DRAFT_ALIAS = "tribe\.drafts\.v1"/u);
  assert.match(file, /File\(context\.noBackupFilesDir, "drafts"\)/u);
  assert.match(file, /deleteEntry\(DRAFT_ALIAS\)/u);
  assert.match(file, /key\(create, DRAFT_ALIAS\)/u);
});

test("P006 the app invalidates the old account before clearing its drafts", async () => {
  const owner = await readFile(new URL("TribeApplication.kt", root), "utf8");
  assert.match(owner, /PhoneStore\.draftFiles\(this\)/u);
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
