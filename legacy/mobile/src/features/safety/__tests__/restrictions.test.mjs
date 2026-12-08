// Tribe 21 P4b (CS-139, REQ-198, REQ-199, JRN-135): the restrict picker, the lead's Lift and the member's inline
// restriction notice: pickers from the server vocab only, lead-only Lift, IST until, copy rules and the 403 mapping.
// Run: node --import ./src/flags/__tests__/ts-resolve.mjs --test "src/**/__tests__/*.test.mjs"
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

import { requiredHindi, strings } from "../../../i18n/strings.ts";
import { actionBody, keepChoice, ready } from "../console-logic.ts";
import { activeFor, canLift, liftOutcome, noticeFor, refusalFrom, restrictChoices, untilShown } from "../restriction-logic.ts";

const src = (f) => readFileSync(new URL(f, import.meta.url), "utf8");
const vocab = { reason_codes: ["harassment", "no_violation"], actions: ["dismiss", "restrict_account"], clearable_fields: [],
  escalate_lanes: [], restrict_capabilities: ["profile.edit", "relationships.block_mute"], restrict_durations: ["24h", "7d", "30d"] };
const kase = { case_id: "case_1", rev: 4, subject: { fields: {}, profile_rev: 9 } };

test("the picker is built from the server vocab only (an older server sends none: no choices)", () => {
  assert.deepEqual(restrictChoices(vocab), { capabilities: ["profile.edit", "relationships.block_mute"], durations: ["24h", "7d", "30d"] });
  assert.deepEqual(restrictChoices({ reason_codes: [], actions: [] }), { capabilities: [], durations: [] });
  assert.deepEqual(restrictChoices(undefined), { capabilities: [], durations: [] });
  const screen = src("../case-screen.tsx");
  assert.ok(screen.includes("rc.capabilities.map") && screen.includes("rc.durations.map"), "chips come from the vocab");
  assert.ok(!/["']profile\.avatar["']/.test(screen) && !/["']24h["']/.test(screen), "no client list of capabilities or durations");
});

test("restrict_account needs a capability, a duration and a reason; the body carries them with both revs", () => {
  const ch = { action: "restrict_account", reason: "harassment", lane: null, fields: [], note: "", capabilities: [], duration: null };
  assert.equal(ready(ch, 0, 1000), false);
  assert.equal(ready({ ...ch, capabilities: ["profile.edit"] }, 0, 1000), false);
  const full = { ...ch, capabilities: ["profile.edit"], duration: "7d" };
  assert.equal(ready(full, 0, 1000), true);
  assert.equal(ready({ ...full, reason: null }, 0, 1000), false);
  assert.deepEqual(actionBody(kase, full), { action: "restrict_account", reason_code: "harassment", expected_rev: 4,
    expected_profile_rev: 9, capabilities: ["profile.edit"], duration: "7d" });
  assert.equal("capabilities" in actionBody(kase, { ...full, action: "dismiss" }), false);
  // after a 409 reload the choice keeps only what the server still offers
  const kept = keepChoice({ ...full, capabilities: ["profile.edit", "gone.cap"], duration: "90d" }, vocab);
  assert.deepEqual([kept.capabilities, kept.duration], [["profile.edit"], null]);
});

test("Lift is for a lead only, and its answers map to a reload with their own message", () => {
  assert.equal(canLift("lead"), true);
  for (const r of ["moderator", "", null, undefined]) assert.equal(canLift(r), false);
  assert.deepEqual(liftOutcome(true, 200), { kind: "done" });
  assert.deepEqual(liftOutcome(false, 409), { kind: "refresh", key: "safety.console.err.lift_not_active" });
  assert.deepEqual(liftOutcome(false, 404), { kind: "refresh", key: "safety.console.err.lift_gone" });
  assert.deepEqual(liftOutcome(false, 422), { kind: "failed", key: "safety.console.err.invalid" });
  assert.deepEqual(liftOutcome(false, 0), { kind: "failed", key: "safety.console.err.failed" });
  const screen = src("../case-screen.tsx");
  assert.ok(screen.includes("if (!canLift(role)"), "the panel renders nothing for a moderator");
});

test("a 403 restricted answer maps to the notice; anything else, and safety.report, never does", () => {
  const until = "2026-12-08T10:00:00+00:00";
  assert.deepEqual(refusalFrom({ status: 403, code: "restricted", capability: "profile.edit", until }), { capability: "profile.edit", until });
  assert.equal(refusalFrom({ status: 403, code: "publication_not_allowed", reason: "identity_closing" }), null);
  assert.equal(refusalFrom({ status: 409, code: "restricted", capability: "profile.edit", until }), null);
  assert.equal(refusalFrom({ status: 403, code: "restricted", capability: "safety.report", until }), null);
  assert.equal(refusalFrom({ status: 403, code: "restricted" }), null);
  assert.equal(refusalFrom(null), null);
});

test("before the attempt: my active restriction for the capability from my notices (latest end), never safety.report", () => {
  const now = Date.parse("2026-12-07T12:00:00Z");
  const n = (caps, until, state = "active") => ({ restriction: { capabilities: caps, until, state } });
  const rows = [n(["profile.edit"], "2026-12-08T12:00:00Z"), n(["profile.edit", "safety.appeal"], "2026-12-14T12:00:00Z"),
    n(["profile.edit"], "2027-01-01T00:00:00Z", "lifted"), n(["profile.edit"], "2026-12-07T11:00:00Z"), { decision_id: "x" }];
  assert.deepEqual(activeFor(rows, "profile.edit", now), { capability: "profile.edit", until: "2026-12-14T12:00:00Z" });
  assert.equal(activeFor(rows, "relationships.block_mute", now), null);
  assert.equal(activeFor([n(["safety.report"], "2027-01-01T00:00:00Z")], "safety.report", now), null);
  const refused = { capability: "profile.edit", until: "2026-12-09T00:00:00Z" };
  assert.deepEqual(noticeFor(refused, activeFor(rows, "profile.edit", now)), refused); // the server's answer wins
  assert.deepEqual(noticeFor(null, null), null);
});

test("until shows in IST as the last minute before the end, whatever the device zone", () => {
  // 2026-12-08 04:30 UTC = 10:00 IST; the last minute before the end is 09:59 IST
  const en = untilShown("2026-12-08T04:30:00Z", "en-IN");
  assert.match(en, /8 Dec 2026/);
  assert.match(en, /9:59/);
  assert.ok(!/10:00/.test(en));
  const hi = untilShown("2026-12-08T04:30:00+00:00", "hi-IN");
  assert.match(hi, /9:59/);
  assert.equal(untilShown("not a date", "en-IN"), "");
});

test("copy: EN and HI for every new key, no final period or danda, placeholders kept", () => {
  const keys = Object.keys(strings).filter((k) => k.startsWith("safety.capability.") || k.startsWith("safety.restricted.")
    || ["safety.console.capsPick", "safety.console.durationPick", "safety.console.restrictions", "safety.console.restrictionUntil",
      "safety.console.lift", "safety.console.liftReason", "safety.console.lifted", "safety.console.err.lift_not_active",
      "safety.console.err.lift_gone", "safety.console.action.restrict_account"].includes(k) || k.startsWith("safety.console.duration."));
  assert.equal(keys.length, 19);
  for (const k of keys) {
    const { en, hi } = strings[k];
    assert.ok(en && hi, `${k}: both languages`);
    assert.ok(!/[.।]$/.test(en) && !/[.।]$/.test(hi), `${k}: no final period`);
    assert.ok(requiredHindi.includes(k), `${k}: Hindi required`);
    for (const ph of en.match(/\{\w+\}/g) ?? []) assert.ok(hi.includes(ph), `${k}: ${ph} in Hindi`);
  }
  assert.ok(!("safety.capability.safety.report" in strings), "report is never a restrictable capability");
});

test("the notice is on every blocked write screen, links to Account notices, and never on report", () => {
  assert.ok(src("../../profile/edit-screen.tsx").includes('capability="profile.edit"'));
  assert.ok(src("../../profile/photo-row.tsx").includes('capability="profile.avatar"'));
  assert.ok(src("../../relationships/card-screen.tsx").includes('capability="relationships.block_mute"'));
  assert.ok(src("../notices-screen.tsx").includes('"safety.appeal"'));
  assert.ok(src("../restriction-banner.tsx").includes('"/account-notices"'));
  assert.ok(!src("../report-sheet.tsx").includes("Restriction"), "no notice on the report sheet");
});

// T21 P4c (D-109)
import { reasonsFor } from "../console-logic.ts";
import { goneAfter, rowsShown } from "../restriction-logic.ts";

test("P4c: the HI notice reads right with all 4 capability labels, no final ।", () => {
  const body = strings["safety.restricted.body"].hi;
  const date = untilShown("2026-12-14T09:11:06.209Z", "hi-IN");
  const out = ["profile.edit", "profile.avatar", "safety.appeal", "relationships.block_mute"].map((k) =>
    body.replace("{capability}", strings[`safety.capability.${k}`].hi).replace("{date}", date));
  assert.deepEqual(out, [
    `प्रोफ़ाइल बदलना ${date} IST तक बंद है`,
    `प्रोफ़ाइल फ़ोटो बदलना ${date} IST तक बंद है`,
    `अपील करना ${date} IST तक बंद है`,
    `ब्लॉक और म्यूट करना ${date} IST तक बंद है`,
  ]);
  for (const s of out) assert.ok(!/[।.]\s*$/.test(s) && !s.includes(" पर "), s);
});

test("P4c: reason chips come from the server's per-action list as sent", () => {
  const v = { reason_codes: ["no_violation", "harassment", "legal"], actions: ["dismiss", "restrict_account"], clearable_fields: [],
    escalate_lanes: [], action_reasons: { dismiss: ["no_violation", "harassment", "legal"], restrict_account: ["harassment"] } };
  assert.deepEqual(reasonsFor(v, "restrict_account"), ["harassment"]);
  assert.deepEqual(reasonsFor(v, "dismiss"), ["no_violation", "harassment", "legal"]);
  assert.equal(reasonsFor(v, "restrict_account"), v.action_reasons.restrict_account, "the same list, not a client copy");
  const kept = keepChoice({ action: "restrict_account", reason: "no_violation", lane: null, fields: [], note: "", capabilities: [], duration: null }, v);
  assert.equal(kept.reason, null, "a reason the action no longer allows is dropped");
  const screen = src("../case-screen.tsx");
  assert.ok(screen.includes("reasonsFor(v, choice.action).map("), "the action picker renders the per-action list");
  assert.ok(!/reasonsFor\([^)]*\)\.filter\(/.test(screen) && !screen.includes("NOT_REASONS"), "no client-side filtering");
});

test("P4c: a lifted row leaves at once after the 200, never before; 409/404 keep it for the reload", () => {
  const rows = [{ restriction_id: "a", capabilities: ["profile.edit"], until: "2026-12-14T09:11:06Z" },
    { restriction_id: "b", capabilities: ["safety.appeal"], until: "2026-12-14T09:11:06Z" }];
  assert.deepEqual(rowsShown(rows, []).map((r) => r.restriction_id), ["a", "b"], "before any answer: all rows");
  const done = goneAfter([], "a", liftOutcome(true, 200));
  assert.deepEqual(rowsShown(rows, done).map((r) => r.restriction_id), ["b"]);
  for (const st of [409, 404, 422, 500]) {
    assert.deepEqual(goneAfter([], "a", liftOutcome(false, st)), [], String(st));
  }
  const screen = src("../case-screen.tsx");
  const i = screen.indexOf("await liftRestriction("), j = screen.indexOf("goneAfter(g, r.restriction_id, o)");
  assert.ok(i > 0 && j > i, "the row is removed only after the lift answer");
});
