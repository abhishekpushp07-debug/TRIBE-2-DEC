// Tribe 18 P3c (CS-024): delete-account logic and copy. Run: node --import ./src/flags/__tests__/ts-resolve.mjs --test "src/**/__tests__/*.test.mjs"
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

import { requiredHindi, strings } from "../../../i18n/strings.ts";
import { closedNote, DELETED, deletionMessageKey, digits, dueDate, KEPT, stepFor } from "../logic.ts";

test("step: pending wins; otherwise explain, then the code step once a code is sent", () => {
  assert.equal(stepFor({ state: "pending", effective_at: "2027-01-01T00:00:00Z", rev: 1 }, false), "pending");
  assert.equal(stepFor({ state: "pending", effective_at: "2027-01-01T00:00:00Z", rev: 1 }, true), "pending");
  assert.equal(stepFor({ state: "none", effective_at: null, rev: 0 }, false), "explain");
  assert.equal(stepFor({ state: "cancelled", effective_at: null, rev: 2 }, true), "code");
  assert.equal(stepFor(undefined, false), "explain");
});

test("a 409 on cancel says the erase began, unless the server still says pending", () => {
  assert.equal(deletionMessageKey("cancel", { status: 409, state: "erasing" }), "account.delete.started");
  assert.equal(deletionMessageKey("cancel", { status: 409, state: "erased" }), "account.delete.started");
  assert.equal(deletionMessageKey("cancel", { status: 409 }), "account.delete.started");
  assert.equal(deletionMessageKey("cancel", { status: 409, state: "pending" }), "account.delete.changed");
});

test("request and code problems map to one string each", () => {
  assert.equal(deletionMessageKey("request", { status: 0 }), "auth.network");
  assert.equal(deletionMessageKey("request", { status: 400, reason: "code_wrong" }), "auth.code.wrong");
  assert.equal(deletionMessageKey("request", { status: 410, reason: "code_expired" }), "auth.code.expired");
  assert.equal(deletionMessageKey("request", { status: 403 }), "account.delete.proof");
  assert.equal(deletionMessageKey("code", { status: 429 }), "auth.tryAgainIn");
  assert.equal(deletionMessageKey("request", { status: 500 }), "account.delete.failed");
});

test("the date, the closed note and the code digits", () => {
  assert.match(dueDate("2027-01-15T10:00:00Z", "en-IN"), /2027/);
  assert.equal(dueDate(null, "en-IN"), "");
  assert.equal(dueDate("nonsense", "en-IN"), "");
  assert.equal(closedNote(null, Date.now()), false);
  assert.equal(closedNote("2000-01-01T00:00:00Z", Date.now()), true);
  assert.equal(closedNote("2999-01-01T00:00:00Z", Date.now()), false);
  assert.equal(digits("Code: 123 456 7"), "123456");
});

test("copy: what is deleted and kept, in English and Hindi, under the copy rule", () => {
  const keys = Object.keys(strings).filter((k) => k.startsWith("account."));
  assert.ok(keys.length >= 25);
  for (const k of [...DELETED, ...KEPT, ...keys]) {
    assert.ok(strings[k], k);
    assert.ok(strings[k].hi && strings[k].hi.trim(), `${k}: Hindi`);
    assert.ok(requiredHindi.includes(k), `${k}: required Hindi`);
  }
  assert.match(strings["account.delete.kept.security"].en, /400 days/);
  assert.match(strings["account.delete.intro"].en, /14 days/);
  assert.match(strings["account.delete.kept.security"].en, /IDs only/);
  assert.equal(strings["account.delete.started"].en, "Deletion has already started");
});

test("the screen and banner carry their testIDs and use the T11 client", () => {
  const screen = readFileSync(new URL("../delete-screen.tsx", import.meta.url), "utf8");
  const api = readFileSync(new URL("../api.ts", import.meta.url), "utf8");
  const banner = readFileSync(new URL("../banner.tsx", import.meta.url), "utf8");
  for (const id of ["delete-account-confirm-button", "delete-account-code-input", "delete-account-pending",
    "delete-account-cancel-button", "delete-account-error", "delete-account-pending-date"]) assert.ok(screen.includes(id), id);
  assert.ok(banner.includes("deletion-banner-cancel-button") && banner.includes("cancelDeletion(rev)"));
  assert.ok(api.includes('from "@/src/features/auth/session"') && !api.includes("fetch("));
  const use = JSON.parse(readFileSync(new URL("../../../contract/api-use.json", import.meta.url), "utf8"));
  const paths = use.uses.map((u) => `${u.method} ${u.path}`); // T19 H1: in `uses` now that T18-C1 is the N-1
  for (const r of ["GET /api/v1/account/deletion", "POST /api/v1/account/deletion", "DELETE /api/v1/account/deletion",
    "POST /api/v1/account/deletion/code"]) assert.ok(paths.includes(r), r);
});

test("T18-R2: the tabs banner is an inline safe-area slot, never an overlay, and stacks under a deprecation notice", () => {
  const layout = readFileSync(new URL("../../../../app/(tabs)/_layout.tsx", import.meta.url), "utf8");
  const banner = readFileSync(new URL("../banner.tsx", import.meta.url), "utf8");
  const deprecation = readFileSync(new URL("../../auth/client-build-ui.tsx", import.meta.url), "utf8");
  const root = readFileSync(new URL("../../../../app/_layout.tsx", import.meta.url), "utf8");
  assert.ok(layout.includes("<DeletionFrame>") && layout.includes("</DeletionFrame>"));
  assert.ok(!layout.includes('position: "absolute"') && !layout.includes("<DeletionBanner"));
  // the slot pads the top inset itself; everything under it gets top 0, so no title bar or content sits beneath it
  assert.ok(banner.includes("paddingTop: insets.top + space.s"));
  assert.ok(banner.includes("SafeAreaInsetsContext.Provider value={{ ...insets, top: pending ? 0 : insets.top }}"));
  assert.ok(!banner.includes('position: "absolute"'));
  // one stable tree: the tabs are always rendered under the same frame and provider (no remount when it appears)
  assert.ok(/<View style=\{styles\.frame\}>\{children\}<\/View>/.test(banner));
  // stacking: the deprecation frame is outside the stack (its children get top 0), the tabs frame is inside it
  assert.ok(deprecation.includes("value={{ ...insets, top: 0 }}") && root.includes("DeprecationFrame"));
});
