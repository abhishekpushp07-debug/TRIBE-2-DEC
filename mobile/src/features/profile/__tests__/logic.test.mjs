// Tribe 17 P2: Edit profile logic (REQ-93, JRN-73) and the profile copy rule. Run: node --test "src/**/__tests__/*.test.mjs"
import assert from "node:assert/strict";
import { Buffer } from "node:buffer";
import { test } from "node:test";

import { strings } from "../../../i18n/strings.ts";
import { keysAvatar } from "../api-keys.mjs";
import { avatarId, changes, dataUri, kindAvailable, messageKey, onConflict, onReload, onSaved, photoMessageKey, start } from "../logic.ts";

const server = (rev, over = {}) => ({
  handle: "pf_x", public_eligible: false, profile_rev: rev, policy_epoch: rev,
  fields: { display_name: { value: "Ana", audience: "campus" }, headline: { value: null, audience: "owner" },
    pronouns: { value: null, audience: "owner" }, ...over },
});

test("only changed fields are sent, with the assent when a field ends up Public", () => {
  const s = start(server(3));
  s.draft.headline = { value: "Physics", audience: "owner" };
  assert.deepEqual(changes(s.draft, s.server, new Set()), { headline: { value: "Physics" } });
  s.draft.display_name = { value: "Ana", audience: "public" };
  assert.deepEqual(changes(s.draft, s.server, new Set(["display_name"])).display_name, { audience: "public", public_assent: true });
  assert.deepEqual(changes(s.draft, s.server, new Set()).display_name, { audience: "public", public_assent: false });
});

test("a 409 keeps every typed character; Reload takes the newer rev and still keeps the draft", () => {
  let s = start(server(3));
  s.draft.display_name = { value: "Ana Typed On Phone", audience: "owner" };
  s.draft.headline = { value: "Unsaved headline", audience: "campus" };
  const typed = JSON.parse(JSON.stringify(s.draft));
  s = onConflict(s);
  assert.equal(s.conflict, true);
  assert.deepEqual(s.draft, typed); // nothing is lost silently
  const newer = server(5, { display_name: { value: "Ana From Laptop", audience: "campus" },
    pronouns: { value: "she/her", audience: "owner" } }); // the other device also set pronouns
  s = onReload(s, newer);
  assert.equal(s.conflict, false);
  assert.equal(s.reloaded, true);
  assert.equal(s.server.profile_rev, 5); // the next save sends rev 5
  assert.deepEqual(s.draft.display_name, typed.display_name); // typed here: kept
  assert.deepEqual(s.draft.headline, typed.headline);
  assert.deepEqual(s.draft.pronouns, { value: "she/her", audience: "owner" }); // untouched here: the newer value
  assert.deepEqual(Object.keys(changes(s.draft, s.server, new Set())).sort(), ["display_name", "headline"]);
  s = onSaved(server(6, { display_name: { value: "Ana Typed On Phone", audience: "owner" } }));
  assert.equal(s.conflict, false);
  assert.equal(s.draft.display_name.value, "Ana Typed On Phone");
});

test("problem codes map to string keys and never to the value", () => {
  const typed = "ana@example.com";
  const cases = [
    [{ status: 409, code: "profile_conflict" }, "profile.conflict"],
    [{ status: 403, code: "profile_public_ineligible", field: "headline" }, "profile.publicIneligible"],
    [{ status: 422, code: "profile_public_assent_required", field: "headline" }, "profile.assentRequired"],
    [{ status: 422, code: "profile_audience_unavailable", field: "headline" }, "profile.audienceUnavailable"],
    [{ status: 422, code: "profile_invalid", field: "display_name", rule: "length" }, "profile.invalid.length.display_name"],
    [{ status: 422, code: "profile_invalid", field: "headline", rule: "no_links_or_emails", value: typed }, "profile.invalid.no_links_or_emails"],
    [{ status: 422, code: "profile_invalid", field: "pronouns", rule: "forbidden_character" }, "profile.invalid.forbidden_character"],
    [{ status: 422, code: "profile_invalid", field: "pronouns", rule: "something_new" }, "profile.invalid.other"],
    [{ status: 0 }, "auth.network"],
    [{ status: 503, busy: true }, "common.tryAgainMoment"],
    [{ status: 500 }, "profile.saveFailed"],
  ];
  for (const [p, key] of cases) {
    const m = messageKey(p);
    assert.equal(m.key, key, JSON.stringify(p));
    assert.ok(m.key in strings, m.key);
    assert.ok(!strings[m.key].en.includes(typed));
  }
});

test("Public is unavailable while the account isn't eligible", () => {
  assert.equal(kindAvailable("public", false), false);
  assert.equal(kindAvailable("public", true), true);
  assert.equal(kindAvailable("campus", false), true);
});

test("profile copy: English and Hindi, no final punctuation, campus says after verification", () => {
  const keys = Object.keys(strings).filter((k) => k.startsWith("profile."));
  assert.ok(keys.length >= 30);
  for (const k of keys) {
    for (const s of [strings[k].en, strings[k].hi]) {
      assert.ok(s, `${k}: needs English and Hindi`);
      assert.ok(!/[.।!?]$/.test(s), `${k}: final punctuation`);
    }
  }
  assert.equal(strings["profile.audience.campus"].en, "Your campus (after verification)");
  assert.equal(strings["profile.audience.owner"].en, "Only me");
});

// ---- T17 P3: the avatar

test("avatar bytes become an in-memory data URI identical to base64", () => {
  for (const n of [0, 1, 2, 3, 4, 5, 255, 1000]) {
    const b = Uint8Array.from({ length: n }, (_, i) => (i * 37 + 11) & 255);
    assert.equal(dataUri(b.buffer), `data:image/webp;base64,${Buffer.from(b).toString("base64")}`);
  }
});

test("the avatar's audience can change; its value is never sent by Save", () => {
  const s = start(server(2, { avatar: { value: { asset_id: "ast_1" }, audience: "campus" } }));
  assert.equal(avatarId(s.server.fields.avatar.value), "ast_1");
  assert.equal(s.draft.avatar.value, "");
  assert.deepEqual(changes(s.draft, s.server, new Set()), {});
  s.draft.avatar = { value: "x", audience: "owner" };
  assert.deepEqual(changes(s.draft, s.server, new Set()), { avatar: { audience: "owner" } });
});

test("photo problems map to messages that keep the current photo, never values", () => {
  const cases = { avatar_corrupt: "profile.photo.corrupt", avatar_too_large_image: "profile.photo.tooLarge",
    avatar_type_mismatch: "profile.photo.type", type_mismatch: "profile.photo.type", too_large: "profile.photo.tooBig",
    storage_quota: "profile.photo.quota", storage_unavailable: "profile.photo.unavailable", profile_conflict: "profile.photo.conflict",
    avatar_upload_invalid: "profile.photo.uploadInvalid" };
  for (const [code, key] of Object.entries(cases)) assert.equal(photoMessageKey({ status: 422, code }), key);
  assert.equal(photoMessageKey({ status: 500 }), "profile.photo.failed");
  assert.match(strings["profile.photo.failed"].en, /current photo stays/);
});

test("JRN-77: avatar cache keys carry the account, so another account never reads this one's entry", () => {
  assert.notDeepEqual(keysAvatar("acc_A", "ast_1"), keysAvatar("acc_B", "ast_1"));
  assert.equal(keysAvatar("acc_A", "ast_1")[0], "profile");
});

test("T17-R1 (REQ-97): every avatar failure says the current photo stays, in English and Hindi", () => {
  const codes = ["avatar_corrupt", "avatar_type_mismatch", "avatar_too_large_image", "avatar_upload_invalid",
    "storage_unavailable", "profile_conflict", "type_mismatch", "type_not_allowed", "too_large", "storage_quota",
    "storage_paused", "something_else"];
  const problems = [...codes.map((code) => ({ status: 422, code })), { status: 0 }, { status: 500 }];
  for (const p of problems) {
    const k = photoMessageKey(p);
    assert.match(strings[k].en, /current photo stays/, `${p.code ?? p.status}: ${k}`);
    assert.match(strings[k].hi, /मौजूदा फ़ोटो बनी रहेगी/, `${p.code ?? p.status}: ${k} (hi)`);
    assert.ok(!/[.।!?]$/.test(strings[k].en) && !/[.।!?]$/.test(strings[k].hi), k);
  }
});
