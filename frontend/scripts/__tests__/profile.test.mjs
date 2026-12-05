// Tribe 17w parity: web features/profile/logic.js equals mobile logic.ts on every case; every profile string exists in
// en and hi with no final "." or "।"; each web screen uses the same string keys and (at least) the same test IDs as its
// Expo screen, minus the native photo-permission prompt (a file input needs no OS permission).
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { pathToFileURL } from "node:url";

import { strings } from "../../src/generated/strings.js";
import { FRONTEND, MOBILE } from "../gen-shared.mjs";

const w = await import(pathToFileURL(join(FRONTEND, "src/features/profile/logic.js")).href);
const m = await import(pathToFileURL(join(MOBILE, "src/features/profile/logic.ts")).href);
const NATIVE_ONLY = /permission|openSettings|open-settings/i;

const prof = (rev, vals, aud = {}) => ({ handle: null, public_eligible: false, profile_rev: rev, policy_epoch: 1,
  fields: Object.fromEntries(m.FIELDS.map((f) => [f, { value: f === "avatar" ? (vals.avatar ?? null) : (vals[f] ?? null), audience: aud[f] ?? (f === "avatar" ? "campus" : "owner") }])) });

test("constants equal mobile", () => {
  for (const k of ["FIELDS", "TEXT_FIELDS", "KINDS"]) assert.deepEqual(w[k], m[k]);
  assert.deepEqual(w.MAX, m.MAX);
});

test("changes, onConflict, onReload, onSaved and kindAvailable equal mobile", () => {
  const servers = [prof(1, {}), prof(2, { display_name: "Asha", headline: "Hi" }, { headline: "campus" }), prof(3, { pronouns: "she/her", avatar: { asset_id: "a1" } }, { avatar: "owner" })];
  const edits = [{}, { display_name: { value: "Asha K" } }, { headline: { audience: "public" } }, { pronouns: { value: "" }, avatar: { audience: "owner" } }];
  let n = 0;
  for (const s of servers) for (const e of edits) for (const assent of [new Set(), new Set(["headline"])]) {
    const draft = m.draftFrom(s);
    for (const [f, p] of Object.entries(e)) draft[f] = { ...draft[f], ...p };
    assert.deepEqual(w.changes(draft, s, assent), m.changes(draft, s, assent));
    const st = { server: s, draft, conflict: false, reloaded: false };
    for (const latest of servers) assert.deepEqual(w.onReload(w.onConflict(st), latest), m.onReload(m.onConflict(st), latest));
    n++;
  }
  assert.equal(n, 24);
  for (const k of m.KINDS) for (const el of [true, false]) assert.equal(w.kindAvailable(k, el), m.kindAvailable(k, el));
  assert.deepEqual(w.onSaved(servers[1]), m.onSaved(servers[1]));
  for (const v of [null, "x", { asset_id: "a" }, { asset_id: 1 }]) assert.equal(w.avatarId(v), m.avatarId(v));
});

test("messageKey and photoMessageKey equal mobile, and every key they return exists in en and hi", () => {
  const codes = [undefined, "profile_conflict", "profile_public_ineligible", "profile_public_assent_required", "profile_audience_unavailable",
    "profile_invalid", "avatar_corrupt", "avatar_too_large_image", "avatar_type_mismatch", "type_mismatch", "type_not_allowed", "too_large",
    "storage_quota", "storage_unavailable", "storage_paused", "avatar_upload_invalid", "other"];
  for (const status of [0, 400, 409, 422, 503]) for (const code of codes) for (const field of [undefined, ...m.FIELDS, "x"])
    for (const rule of [undefined, "length", "forbidden_character", "no_links_or_emails", "x"]) for (const busy of [false, true]) {
      const p = { status, code, field, rule, busy };
      assert.deepEqual(w.messageKey(p), m.messageKey(p));
      assert.equal(w.photoMessageKey(p), m.photoMessageKey(p));
      for (const k of [w.messageKey(p).key, w.photoMessageKey(p)]) assert.ok(strings[k]?.en && strings[k]?.hi, k);
    }
});

test("every profile.* string exists in en and hi without a final period", () => {
  const keys = Object.keys(strings).filter((k) => k.startsWith("profile."));
  assert.ok(keys.length > 40);
  for (const k of keys) for (const l of ["en", "hi"]) {
    assert.ok(strings[k][l], `${k}.${l}`);
    assert.ok(!/[.।]$/.test(strings[k][l].trim()), `${k}.${l} ends with a period`);
  }
});

const src = (root, f) => readFileSync(join(root, "src/features/profile", f), "utf8");
const PAIRS = [["edit-screen.tsx", "edit.jsx"], ["photo-row.tsx", "photo.jsx"], ["preview-screen.tsx", "preview.jsx"], ["rows.tsx", "rows.jsx"]];
function keys(s) {
  return new Set([...[...s.matchAll(/\bt\("([\w.]+)"\)/g)].map((x) => x[1]), ...[...s.matchAll(/\bt\(`([\w.]+)\$\{/g)].map((x) => `${x[1]}*`),
    ...[...s.matchAll(/"(profile\.[\w.]+)"/g)].map((x) => x[1])].filter((k) => !NATIVE_ONLY.test(k)));
}
function ids(s) {
  return new Set([...s.matchAll(/(?:testID|testId|data-testid)=(?:"([^"]+)"|\{`([^`]+)`\})/g)].map((x) => (x[1] ?? x[2]).replace(/\$\{[^}]+\}/g, "*")).filter((i) => !NATIVE_ONLY.test(i)));
}

test("each web screen uses the Expo screen's string keys and test IDs", () => {
  for (const [mf, wf] of PAIRS) {
    assert.deepEqual([...keys(src(FRONTEND, wf))].sort(), [...keys(src(MOBILE, mf))].sort(), `${wf} vs ${mf}`);
    const missing = [...ids(src(MOBILE, mf))].filter((i) => !ids(src(FRONTEND, wf)).has(i));
    assert.deepEqual(missing, [], `${wf} lacks ${missing}`);
  }
});
